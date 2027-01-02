import {z} from 'zod';
import {Prisma} from '@prisma/client';
import {prisma} from '../../../config/prisma.js';
import {successResponse,errorResponse} from '../../../utils/response.js';
import {requireTenantPermission,createTenantAuditLog} from '../shared/tenant.helpers.js';
import {isUuid} from '../workspace/access.js';
import {serializableTransaction} from '../workspace/board.js';
const kinds=['INVOICE','PAYMENT','EXPENSE','CREDIT_NOTE','REFUND'];
const linked=['PAYMENT','CREDIT_NOTE','REFUND'];
const cash=['PAYMENT','REFUND'];
const currencies=['INR','USD','EUR','GBP'];
const amount=z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/).refine(v=>new Prisma.Decimal(v).gt(0));
export const ledgerInput=z.object({requestId:z.string().uuid(),projectId:z.string().uuid(),kind:z.enum(kinds),reference:z.string().trim().min(2).max(80),title:z.string().trim().min(2).max(200),currency:z.enum(currencies),amount,effectiveAt:z.string().datetime({offset:true}).transform(v=>new Date(v)),invoiceId:z.string().uuid().nullable().default(null),receiptId:z.string().uuid().nullable().default(null)}).strict().refine(v=>linked.includes(v.kind)===Boolean(v.invoiceId)&&(v.kind==='REFUND')===Boolean(v.receiptId));
export const reconciliationInput=z.object({statementReference:z.string().trim().min(2).max(120),amount,currency:z.enum(currencies)}).strict();
const scoped=(user,codes)=>({companyId:user.companyId,deletedAt:null,permissions:{none:{companyId:user.companyId,userId:user.id,effect:'DENY',permission:{code:{in:codes}}}}});
const projectForLedger=user=>scoped(user,['finance.read','finance.manage']);
const select={id:true,kind:true,reference:true,title:true,currency:true,amount:true,effectiveAt:true,projectId:true,invoiceId:true,receiptId:true,requestId:true,statementReference:true,reconciledAt:true,reconciledById:true,project:{select:{id:true,name:true,code:true}}};
const err=(status,message)=>Object.assign(Error(message),{statusCode:status});
const send=(reply,e)=>reply.code(e.statusCode||(e.code==='P2002'||e.code==='P2034'?409:500)).send(errorResponse('LEDGER_ERROR',e.statusCode?e.message:e.code==='P2002'?'Reference or request already exists':e.code==='P2034'?'Ledger changed; retry with the same request':'Ledger operation failed'));
const same=(old,value)=>old.projectId===value.projectId&&old.kind===value.kind&&old.reference===value.reference&&old.title===value.title&&old.currency===value.currency&&new Prisma.Decimal(old.amount).eq(value.amount)&&new Date(old.effectiveAt).getTime()===value.effectiveAt.getTime()&&old.invoiceId===value.invoiceId&&old.receiptId===value.receiptId;
// Immutable principal amounts; net receipts = payments - refunds. A credit may
// only reduce unpaid principal. Refund a receipt first when principal was paid.
export function invoiceTotals(principal,rows){
 const total=k=>rows.filter(r=>r.kind===k).reduce((n,r)=>n.plus(r._sum.amount||0),new Prisma.Decimal(0));
 const credited=total('CREDIT_NOTE'),refunded=total('REFUND'),received=total('PAYMENT').minus(refunded);
 return {credited,refunded,received,outstanding:new Prisma.Decimal(principal).minus(credited).minus(received)};
}
export async function recordLedger(db,user,input){
 return serializableTransaction(db,async tx=>{
  const project=await tx.project.findFirst({where:{...projectForLedger(user),id:input.projectId,status:{not:'ARCHIVED'}},select:{id:true,clientId:true,client:{select:{companyId:true,status:true,deletedAt:true}}}});
  if(!project)throw err(404,'Project unavailable for ledger entries');
  const where={companyId:user.companyId,projectId:project.id};
  const existing=await tx.projectLedgerEntry.findUnique({where:{companyId_requestId:{companyId:user.companyId,requestId:input.requestId}},select});
  if(existing){if(!same(existing,input))throw err(409,'Request ID already used for different content');return {entry:existing,replayed:true}}
  if(input.kind!=='EXPENSE'&&(!project.clientId||project.client?.companyId!==user.companyId||project.client.deletedAt||project.client.status!=='ACTIVE'))throw err(409,'Associate an active customer with the project before recording a customer entry');
  if(linked.includes(input.kind)){
   const scope={...where,clientId:project.clientId,currency:input.currency};
   const invoice=await tx.projectLedgerEntry.findFirst({where:{...scope,id:input.invoiceId,kind:'INVOICE'},select:{id:true,amount:true,effectiveAt:true}});
   if(!invoice)throw err(404,'Invoice unavailable for this project/currency');
   if(input.effectiveAt.toISOString().slice(0,10)<invoice.effectiveAt.toISOString().slice(0,10))throw err(409,'Entry cannot predate the invoice');
   const value=new Prisma.Decimal(input.amount);
   if(input.kind==='REFUND'){
    const receipt=await tx.projectLedgerEntry.findFirst({where:{...scope,id:input.receiptId,kind:'PAYMENT',invoiceId:invoice.id},select:{id:true,amount:true,effectiveAt:true}});
    if(!receipt)throw err(404,'Receipt unavailable for this invoice');
    if(input.effectiveAt.toISOString().slice(0,10)<receipt.effectiveAt.toISOString().slice(0,10))throw err(409,'Refund cannot predate the receipt');
    const refunds=await tx.projectLedgerEntry.aggregate({where:{...scope,receiptId:receipt.id,invoiceId:invoice.id,kind:'REFUND'},_sum:{amount:true}});
    if(value.gt(new Prisma.Decimal(receipt.amount).minus(refunds._sum.amount||0)))throw err(409,'Refund exceeds remaining receipt amount');
   }else{
    const rows=await tx.projectLedgerEntry.groupBy({by:['kind'],where:{...scope,invoiceId:invoice.id,kind:{in:linked}},_sum:{amount:true}});
    if(value.gt(invoiceTotals(invoice.amount,rows).outstanding))throw err(409,'Entry exceeds invoice outstanding balance');
   }
  }
  const entry=await tx.projectLedgerEntry.create({data:{...input,clientId:input.kind==='EXPENSE'?null:project.clientId,amount:new Prisma.Decimal(input.amount),companyId:user.companyId,createdById:user.id},select});
  await createTenantAuditLog({companyId:user.companyId,actorUserId:user.id,action:'PROJECT_LEDGER_ENTRY_CREATED',entityType:'ProjectLedgerEntry',entityId:entry.id,newValues:{kind:entry.kind,reference:entry.reference,currency:entry.currency,amount:entry.amount.toString(),invoiceId:entry.invoiceId,receiptId:entry.receiptId}},tx);
  return {entry,replayed:false};
 });
}
// Manual statement matching records evidence supplied by an authorized finance
// user, not confirmation by a bank. A statement line cannot be reused.
export async function reconcileLedger(db,user,id,input){
 return serializableTransaction(db,async tx=>{
  const entry=await tx.projectLedgerEntry.findFirst({where:{id,companyId:user.companyId,kind:{in:cash},project:projectForLedger(user)},select});
  if(!entry)throw err(404,'Cash entry unavailable');
  if(entry.currency!==input.currency||!new Prisma.Decimal(entry.amount).eq(input.amount))throw err(409,'Statement amount or currency does not match');
  if(entry.reconciledAt){
   if(entry.statementReference!==input.statementReference)throw err(409,'Entry already reconciled');
   return {entry,replayed:true};
  }
  const result=await tx.projectLedgerEntry.update({where:{id:entry.id,companyId:user.companyId,reconciledAt:null},data:{statementReference:input.statementReference,reconciledAt:new Date(),reconciledById:user.id},select});
  await createTenantAuditLog({companyId:user.companyId,actorUserId:user.id,action:'PROJECT_LEDGER_RECONCILED',entityType:'ProjectLedgerEntry',entityId:entry.id,newValues:{statementReference:input.statementReference,currency:entry.currency,amount:entry.amount.toString()}},tx);
  return {entry:result,replayed:false};
 });
}
const statementLine=z.object({statementReference:z.string().trim().min(2).max(120),ledgerReference:z.string().trim().min(2).max(80),kind:z.enum(cash),currency:z.enum(currencies),amount,bookedDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v})}).strict();
export const batchStatementInput=z.object({projectId:z.string().uuid(),rows:z.array(statementLine).min(1).max(100)}).strict().superRefine((v,ctx)=>{
 const refs=new Set(),ledger=new Set();
 for(const [i,row] of v.rows.entries()){
  const key=row.kind+'|'+row.ledgerReference;
  if(refs.has(row.statementReference)||ledger.has(key))ctx.addIssue({code:'custom',path:['rows',i],message:'Duplicate statement or ledger reference'});
  refs.add(row.statementReference);ledger.add(key);
 }
});
export async function matchStatementBatch(db,user,input,{apply=false}={}){
 return serializableTransaction(db,async tx=>{
  const project=await tx.project.findFirst({where:{...projectForLedger(user),id:input.projectId},select:{id:true}});
  if(!project)throw err(404,'Project unavailable for statement matching');
  const where={companyId:user.companyId,projectId:project.id};
  const candidates=await tx.projectLedgerEntry.findMany({where:{...where,OR:input.rows.map(r=>({kind:r.kind,reference:r.ledgerReference}))},select:{id:true,kind:true,reference:true,currency:true,amount:true,effectiveAt:true,statementReference:true,reconciledAt:true}});
  // Only check whether supplied statement references are used. Never return other-project data.
  const reused=await tx.projectLedgerEntry.findMany({where:{companyId:user.companyId,statementReference:{in:input.rows.map(r=>r.statementReference)}},select:{statementReference:true,id:true}});
  const byRef=new Map(candidates.map(r=>[r.kind+'|'+r.reference,r])),byStatement=new Map(reused.map(r=>[r.statementReference,r.id]));
  const matched=input.rows.map(line=>{
   const entry=byRef.get(line.kind+'|'+line.ledgerReference);
   const booked=+new Date(line.bookedDate+'T00:00:00Z'),effective=entry?+new Date(new Date(entry.effectiveAt).toISOString().slice(0,10)+'T00:00:00Z'):0;
   let status='MATCH';
   if(!entry)status='NO_MATCH';
   else if(entry.currency!==line.currency||!new Prisma.Decimal(entry.amount).eq(line.amount)||booked<effective||booked-effective>7*86400000)status='MISMATCH';
   else if(entry.reconciledAt)status=entry.statementReference===line.statementReference?'ALREADY_MATCHED':'CONFLICT';
   else if(byStatement.has(line.statementReference))status='CONFLICT';
   return {statementReference:line.statementReference,ledgerReference:line.ledgerReference,kind:line.kind,status,entryId:entry?.id??null};
  });
  if(!apply)return {rows:matched,applied:0};
  if(matched.some(r=>!['MATCH','ALREADY_MATCHED'].includes(r.status)))throw err(409,'Batch has unmatched or conflicting rows; preview and submit only exact matches');
  let applied=0;
  for(const [i,m] of matched.entries()){
   if(m.status==='ALREADY_MATCHED')continue;
   const line=input.rows[i],entry=await tx.projectLedgerEntry.update({where:{...where,id:m.entryId,reconciledAt:null},data:{statementReference:line.statementReference,reconciledAt:new Date(),reconciledById:user.id},select:{id:true}});
   await createTenantAuditLog({companyId:user.companyId,actorUserId:user.id,action:'PROJECT_LEDGER_BATCH_RECONCILED',entityType:'ProjectLedgerEntry',entityId:entry.id,newValues:{statementReference:line.statementReference,amount:line.amount,currency:line.currency,bookedDate:line.bookedDate}},tx);
   applied++;
  }
  return {rows:matched,applied};
 });
}
export default async function financeRoutes(app){
 const read={preHandler:[app.authenticate,requireTenantPermission('finance.read')]};
 const manage={preHandler:[app.authenticate,requireTenantPermission('finance.read'),requireTenantPermission('finance.manage')]};
 app.get('/',read,async(req,reply)=>{
  const {after,projectId,kind}=req.query||{};
  if((after&&!isUuid(after))||(projectId&&!isUuid(projectId))||(kind&&!kinds.includes(kind)))return reply.code(400).send(errorResponse('VALIDATION','Invalid ledger filters'));
  const {user}=req,project=scoped(user,['finance.read']);
  const where={companyId:user.companyId,project,...(projectId?{projectId}:{})};
  try{
   const [entries,totals,projects,invoices,receipts]=await Promise.all([
    prisma.projectLedgerEntry.findMany({where:{...where,...(kind?{kind}:{}),...(after?{id:{gt:after}}:{})},orderBy:{id:'asc'},take:51,select}),
    prisma.projectLedgerEntry.groupBy({by:['kind','currency'],where,_sum:{amount:true}}),
    prisma.project.findMany({where:{...project,status:{not:'ARCHIVED'}},select:{id:true,name:true,code:true},orderBy:{id:'asc'},take:100}),
    prisma.projectLedgerEntry.findMany({where:{...where,kind:'INVOICE'},select:{id:true,projectId:true,currency:true,reference:true,amount:true},orderBy:[{createdAt:'desc'},{id:'asc'}],take:100}),
    prisma.projectLedgerEntry.findMany({where:{...where,kind:'PAYMENT'},select:{id:true,projectId:true,invoiceId:true,currency:true,reference:true,amount:true},orderBy:[{createdAt:'desc'},{id:'asc'}],take:100})
   ]);
   return successResponse({entries:entries.slice(0,50),nextCursor:entries.length>50?entries[49].id:null,totals,projects,invoices,receipts,limitedOptions:[projects,invoices,receipts].some(v=>v.length===100)});
  }catch(e){return send(reply,e)}
 });
 app.post('/',manage,async(req,reply)=>{
  const parsed=ledgerInput.safeParse(req.body);
  if(!parsed.success)return reply.code(400).send(errorResponse('VALIDATION','Valid project, reference, positive decimal amount, currency, date and matching invoice/receipt required'));
  try{const result=await recordLedger(prisma,req.user,parsed.data);return reply.code(result.replayed?200:201).send(successResponse(result))}
  catch(e){return send(reply,e)}
 });
 for(const [path,apply] of [['/statement/preview',false],['/statement/apply',true]])app.post(path,manage,async(req,reply)=>{
  const parsed=batchStatementInput.safeParse(req.body);
  if(!parsed.success)return reply.code(400).send(errorResponse('VALIDATION','Supply one project and 1–100 distinct normalized statement lines'));
  try{return reply.send(successResponse(await matchStatementBatch(prisma,req.user,parsed.data,{apply})))}catch(e){return send(reply,e)}
 });
 app.post('/:id/reconcile',manage,async(req,reply)=>{
  const parsed=reconciliationInput.safeParse(req.body);
  if(!isUuid(req.params.id)||!parsed.success)return reply.code(400).send(errorResponse('VALIDATION','Valid entry and exact statement reference, amount and currency required'));
  try{return reply.send(successResponse(await reconcileLedger(prisma,req.user,req.params.id,parsed.data)))}catch(e){return send(reply,e)}
 });
}
