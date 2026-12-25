import {z} from 'zod';
import {Prisma} from '@prisma/client';
import {prisma} from '../../../config/prisma.js';
import {successResponse,errorResponse} from '../../../utils/response.js';
import {requireTenantPermission,createTenantAuditLog} from '../shared/tenant.helpers.js';
import {isUuid} from '../workspace/access.js';
import {serializableTransaction} from '../workspace/board.js';
const kinds=['INVOICE','PAYMENT','EXPENSE'];
export const ledgerInput=z.object({requestId:z.string().uuid(),projectId:z.string().uuid(),kind:z.enum(kinds),reference:z.string().trim().min(2).max(80),title:z.string().trim().min(2).max(200),currency:z.enum(['INR','USD','EUR','GBP']),amount:z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/).refine(v=>new Prisma.Decimal(v).gt(0)),effectiveAt:z.string().datetime({offset:true}).transform(v=>new Date(v)),invoiceId:z.string().uuid().nullable().default(null)}).strict().refine(v=>(v.kind==='PAYMENT')===Boolean(v.invoiceId));
const scoped=(user,codes)=>({companyId:user.companyId,deletedAt:null,permissions:{none:{companyId:user.companyId,userId:user.id,effect:'DENY',permission:{code:{in:codes}}}}});
const projectForLedger=user=>scoped(user,['finance.read','finance.manage']);
const select={id:true,kind:true,reference:true,title:true,currency:true,amount:true,effectiveAt:true,projectId:true,invoiceId:true,requestId:true,project:{select:{id:true,name:true,code:true}}};
const err=(status,message)=>Object.assign(Error(message),{statusCode:status});
const send=(reply,e)=>reply.code(e.statusCode||(e.code==='P2002'||e.code==='P2034'?409:500)).send(errorResponse('LEDGER_ERROR',e.statusCode?e.message:e.code==='P2002'?'Reference or request already exists':e.code==='P2034'?'Ledger changed; retry with the same request ID':'Ledger operation failed'));
const same=(old,value)=>old.projectId===value.projectId&&old.kind===value.kind&&old.reference===value.reference&&old.title===value.title&&old.currency===value.currency&&new Prisma.Decimal(old.amount).eq(value.amount)&&new Date(old.effectiveAt).getTime()===value.effectiveAt.getTime()&&old.invoiceId===value.invoiceId;
export async function recordLedger(db,user,input){
 return serializableTransaction(db,async tx=>{
  const project=await tx.project.findFirst({where:{...projectForLedger(user),id:input.projectId,status:{not:'ARCHIVED'}},select:{id:true,clientId:true,client:{select:{companyId:true,status:true,deletedAt:true}}}});
  if(!project)throw err(404,'Project unavailable for ledger entries');
  const where={companyId:user.companyId,projectId:project.id};
  const existing=await tx.projectLedgerEntry.findUnique({where:{companyId_requestId:{companyId:user.companyId,requestId:input.requestId}},select});
  if(existing){if(!same(existing,input))throw err(409,'Request ID already used for different content');return {entry:existing,replayed:true}}
  if(input.kind!=='EXPENSE'&&(!project.clientId||project.client?.companyId!==user.companyId||project.client.deletedAt||project.client.status!=='ACTIVE'))throw err(409,'Associate an active customer with the project before recording an invoice or receipt');
  if(input.kind==='PAYMENT'){
   const invoice=await tx.projectLedgerEntry.findFirst({where:{...where,id:input.invoiceId,clientId:project.clientId,kind:'INVOICE',currency:input.currency},select:{id:true,amount:true}});
   if(!invoice)throw err(404,'Invoice unavailable for this project/currency');
   const receipts=await tx.projectLedgerEntry.aggregate({where:{...where,invoiceId:invoice.id,clientId:project.clientId,kind:'PAYMENT',currency:input.currency},_sum:{amount:true}});
   const balance=new Prisma.Decimal(invoice.amount).minus(receipts._sum.amount||0);
   if(new Prisma.Decimal(input.amount).gt(balance))throw err(409,'Receipt exceeds invoice outstanding balance');
  }
  const entry=await tx.projectLedgerEntry.create({data:{...input,clientId:input.kind==='EXPENSE'?null:project.clientId,amount:new Prisma.Decimal(input.amount),companyId:user.companyId,createdById:user.id},select});
  await createTenantAuditLog({companyId:user.companyId,actorUserId:user.id,action:'PROJECT_LEDGER_ENTRY_CREATED',entityType:'ProjectLedgerEntry',entityId:entry.id,newValues:{kind:entry.kind,reference:entry.reference,currency:entry.currency,amount:entry.amount.toString()}},tx);
  return {entry,replayed:false};
 });
}
export default async function financeRoutes(app){
 const read={preHandler:[app.authenticate,requireTenantPermission('finance.read')]};
 const manage={preHandler:[app.authenticate,requireTenantPermission('finance.read'),requireTenantPermission('finance.manage')]};
 app.get('/',read,async(req,reply)=>{
  const {after,projectId,kind}=req.query||{};
  if((after&&!isUuid(after))||(projectId&&!isUuid(projectId))||(kind&&!kinds.includes(kind)))return reply.code(400).send(errorResponse('VALIDATION','Invalid ledger filters'));
  const {user}=req,project= scoped(user,['finance.read']);
  const where={companyId:user.companyId,project,...(projectId?{projectId}:{})};
  try{
   const [entries,totals,projects,invoices]=await Promise.all([
    prisma.projectLedgerEntry.findMany({where:{...where,...(kind?{kind}:{}),...(after?{id:{gt:after}}:{})},orderBy:{id:'asc'},take:51,select}),
    prisma.projectLedgerEntry.groupBy({by:['kind','currency'],where,_sum:{amount:true}}),
    prisma.project.findMany({where:{...project,status:{not:'ARCHIVED'}},select:{id:true,name:true,code:true},orderBy:{id:'asc'},take:100}),
    prisma.projectLedgerEntry.findMany({where:{...where,kind:'INVOICE'},select:{id:true,projectId:true,currency:true,reference:true,amount:true},orderBy:[{createdAt:'desc'},{id:'asc'}],take:100})
   ]);
   return successResponse({entries:entries.slice(0,50),nextCursor:entries.length>50?entries[49].id:null,totals,projects,invoices,limitedOptions:projects.length===100||invoices.length===100});
  }catch(e){return send(reply,e)}
 });
 app.post('/',manage,async(req,reply)=>{
  const parsed=ledgerInput.safeParse(req.body);
  if(!parsed.success)return reply.code(400).send(errorResponse('VALIDATION','Valid project, reference, positive decimal amount, currency, date and matching invoice required'));
  try{const result=await recordLedger(prisma,req.user,parsed.data);return reply.code(result.replayed?200:201).send(successResponse(result))}
  catch(e){return send(reply,e)}
 });
}
