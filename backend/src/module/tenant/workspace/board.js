import {z} from 'zod';
export const STATUSES=['TODO','IN_PROGRESS','BLOCKED','IN_REVIEW','COMPLETED','CANCELLED'];
export const PRIORITIES=['LOW','MEDIUM','HIGH','CRITICAL'];
export const transitions={
 TODO:['IN_PROGRESS','BLOCKED','CANCELLED'], IN_PROGRESS:['TODO','BLOCKED','IN_REVIEW','CANCELLED'],
 BLOCKED:['TODO','IN_PROGRESS','CANCELLED'], IN_REVIEW:['IN_PROGRESS','COMPLETED','BLOCKED','CANCELLED'],
 COMPLETED:['TODO'], CANCELLED:['TODO'],
};
export function canTransition(from,to){return from===to||Boolean(transitions[from]?.includes(to))}
const uuid=z.string().uuid();
const date=z.string().datetime({offset:true}).transform(v=>new Date(v));
export const createTaskInput=z.object({title:z.string().trim().min(2).max(200),description:z.string().trim().max(4000).optional(),priority:z.enum(PRIORITIES).default('MEDIUM'),sprintId:uuid.nullable().default(null),storyPoints:z.number().int().min(0).max(100).nullable().default(null),assignedToId:uuid.nullable().default(null),dueDate:date.nullable().default(null)}).strict();
export const updateTaskInput=z.object({title:z.string().trim().min(2).max(200).optional(),description:z.string().trim().max(4000).nullable().optional(),assignedToId:uuid.nullable().optional(),dueDate:date.nullable().optional(),estimatedMinutes:z.number().int().min(0).max(100000).nullable().optional(),actualMinutes:z.number().int().min(0).max(100000).nullable().optional(),status:z.enum(STATUSES).optional(),priority:z.enum(PRIORITIES).optional(),sprintId:uuid.nullable().optional(),storyPoints:z.number().int().min(0).max(100).nullable().optional(),expectedUpdatedAt:date}).strict().refine(v=>Object.keys(v).length>1);
export const sprintInput=z.object({name:z.string().trim().min(2).max(100),goal:z.string().trim().max(1000).optional(),startsAt:date,endsAt:date}).strict().refine(v=>v.endsAt>v.startsAt&&v.endsAt-v.startsAt<=90*86400000,{message:'Sprint must last between 0 and 90 days'});
export const sprintStatusInput=z.object({status:z.enum(['ACTIVE','COMPLETED'])}).strict();
export function boardMetrics(tasks,now=new Date()){
 const active=tasks.filter(t=>t.status!=='CANCELLED'),done=active.filter(t=>t.status==='COMPLETED');
 return {total:active.length,done:done.length,blocked:active.filter(t=>t.status==='BLOCKED').length,overdue:active.filter(t=>t.status!=='COMPLETED'&&t.dueDate&&new Date(t.dueDate)<now).length,points:active.reduce((s,t)=>s+(t.storyPoints||0),0),completedPoints:done.reduce((s,t)=>s+(t.storyPoints||0),0)};
}

// Retry only a database-reported rolled-back serialization conflict. A stale CAS
// or business-rule conflict is never replayed, and all effects stay inside the tx.
export async function serializableTransaction(db,fn,{maxAttempts=5,maxBackoffMs=160,retryBudgetMs=Infinity,now=Date.now,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),random=Math.random}={}){
 const started=now();
 for(let attempt=0;;attempt++){
  try{return await db.$transaction(fn,{isolationLevel:'Serializable'})}
  catch(error){
   if(error?.code!=='P2034'||attempt+1>=maxAttempts)throw error;
   const delay=Math.round(Math.min(maxBackoffMs,10*(2**attempt))*(0.5+random()));
   if(now()-started+delay>=retryBudgetMs)throw error;
   await wait(delay);
  }
 }
}
