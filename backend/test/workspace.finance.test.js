import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Prisma} from '@prisma/client';
import {ledgerInput,recordLedger,invoiceTotals,reconcileLedger,reconciliationInput} from '../src/module/tenant/finance/finance.routes.js';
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
 projectLedgerEntry:{findUnique:async()=>null,findFirst:async({where})=>{assert.equal(where.companyId,user.companyId);assert.equal(where.clientId,client);assert.equal(where.projectId,project);assert.equal(where.id,invoice);return{id:invoice,amount:new Prisma.Decimal('1.00'),effectiveAt:new Date('2020-01-01')}},groupBy:async()=>[{kind:'PAYMENT',_sum:{amount:new Prisma.Decimal('0.70')}}],create:async({data})=>{writes++;assert.equal(data.amount.toString(),'0.3');assert.equal(data.clientId,client);return{id:randomUUID(),...data}}},auditLog:{create:async()=>{logs++;return {id:'audit'}}}};
 const db={$transaction:fn=>fn(tx)};
 await assert.rejects(recordLedger(db,user,ledgerInput.parse({...base,amount:'0.31'})),{statusCode:409});
 assert.equal(writes,0);
 const result=await recordLedger(db,user,ledgerInput.parse(base));assert.equal(result.replayed,false);assert.equal(writes,1);assert.equal(logs,1);
});

test('adjustment totals are exact, linked refunds require a receipt, credit notes do not',()=>{
 const row=(kind,amount)=>({kind,_sum:{amount}});
 const t=invoiceTotals('100.00',[row('PAYMENT','40.00'),row('CREDIT_NOTE','20.50'),row('REFUND','10.25')]);
 assert.deepEqual(Object.fromEntries(Object.entries(t).map(([k,v])=>[k,String(v)])),{credited:'20.5',refunded:'10.25',received:'29.75',outstanding:'49.75'});
 assert.equal(ledgerInput.safeParse({...base,kind:'REFUND'}).success,false);
 assert.equal(ledgerInput.safeParse({...base,kind:'REFUND',receiptId:randomUUID()}).success,true);
 assert.equal(ledgerInput.safeParse({...base,kind:'CREDIT_NOTE',receiptId:randomUUID()}).success,false);
 assert.equal(ledgerInput.safeParse({...base,kind:'CREDIT_NOTE'}).success,true);
});
test('manual reconciliation denies unavailable entries, wrong amount/currency and replacement; exact replay is safe',async()=>{
 let entry={id:randomUUID(),kind:'PAYMENT',currency:'INR',amount:new Prisma.Decimal('3.20'),reconciledAt:null},writes=0,logs=0;
 const tx={projectLedgerEntry:{findFirst:async({where})=>{assert.equal(where.companyId,user.companyId);assert.equal(where.project.companyId,user.companyId);return where.id===entry.id?entry:null},update:async({data})=>{writes++;entry={...entry,...data};return entry}},auditLog:{create:async()=>{logs++}}};
 const db={$transaction:fn=>fn(tx)},input=reconciliationInput.parse({statementReference:'BANK-1',currency:'INR',amount:'3.20'});
 await assert.rejects(reconcileLedger(db,user,randomUUID(),input),{statusCode:404});
 await assert.rejects(reconcileLedger(db,user,entry.id,{...input,amount:'3.21'}),{statusCode:409});
 await assert.rejects(reconcileLedger(db,user,entry.id,{...input,currency:'USD'}),{statusCode:409});
 assert.equal((await reconcileLedger(db,user,entry.id,input)).replayed,false);
 assert.equal((await reconcileLedger(db,user,entry.id,input)).replayed,true);
 await assert.rejects(reconcileLedger(db,user,entry.id,{...input,statementReference:'BANK-2'}),{statusCode:409});
 assert.equal(writes,1);assert.equal(logs,1);
});
