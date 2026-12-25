import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Prisma} from '@prisma/client';
import {ledgerInput,recordLedger} from '../src/module/tenant/finance/finance.routes.js';
const user={id:randomUUID(),companyId:randomUUID()},project= randomUUID(),client=randomUUID(),invoice=randomUUID();
const base={requestId:randomUUID(),projectId:project,kind:'PAYMENT',reference:'Receipt',title:'Receipt',amount:'0.30',currency:'INR',effectiveAt:new Date().toISOString(),invoiceId:invoice};
test('ledger input rejects floating number amounts, negative or more than two decimals, forged tenant and unlinked receipts',()=>{
 for(const amount of [0.1,'-1.00','0.00','1.001','1e3','01'])assert.equal(ledgerInput.safeParse({...base,amount}).success,false);
 assert.equal(ledgerInput.safeParse({...base,companyId:user.companyId}).success,false);
 assert.equal(ledgerInput.safeParse({...base,invoiceId:null}).success,false);
 assert.equal(ledgerInput.safeParse(base).success,true);
});
test('receipts enforce exact decimal balance and tenant/project/client/invoice scope before audited mutation',async()=>{
 let writes=0,logs=0;
 const tx={project:{findFirst:async({where})=>{assert.equal(where.companyId,user.companyId);assert.equal(where.id,project);return{id:project,clientId:client,client:{companyId:user.companyId,status:'ACTIVE',deletedAt:null}}}},
 projectLedgerEntry:{findUnique:async()=>null,findFirst:async({where})=>{assert.equal(where.companyId,user.companyId);assert.equal(where.clientId,client);assert.equal(where.projectId,project);assert.equal(where.id,invoice);return{id:invoice,amount:new Prisma.Decimal('1.00')}},aggregate:async()=>({_sum:{amount:new Prisma.Decimal('0.70')}}),create:async({data})=>{writes++;assert.equal(data.amount.toString(),'0.3');assert.equal(data.clientId,client);return{id:randomUUID(),...data}}},auditLog:{create:async()=>{logs++;return {id:'audit'}}}};
 const db={$transaction:fn=>fn(tx)};
 await assert.rejects(recordLedger(db,user,ledgerInput.parse({...base,amount:'0.31'})),{statusCode:409});
 assert.equal(writes,0);
 const result=await recordLedger(db,user,ledgerInput.parse(base));assert.equal(result.replayed,false);assert.equal(writes,1);assert.equal(logs,1);
});
