import {createHash} from 'node:crypto';
const priority={CRITICAL:0,HIGH:1,MEDIUM:2,LOW:3};
const date=v=>v?+new Date(v):Infinity;
// Preserve existing assignments, never count unestimated work as zero capacity.
// A deterministic whole-task allocation within an explicitly selected sprint.
export function proposeAllocation(members,tasks){
 const available=members.map(m=>({userId:m.userId,name:m.name,budgetMinutes:Math.max(0,Math.min(m.availableMinutes,m.plannedMinutes??Infinity)-m.estimatedMinutes),unknown:m.unestimatedCount>0,remainingMinutes:0}));
 for(const m of available)m.remainingMinutes=m.unknown?0:m.budgetMinutes;
 available.sort((x,y)=>x.userId.localeCompare(y.userId));
 const candidates=[...tasks].sort((a,b)=>(priority[a.priority]??9)-(priority[b.priority]??9)||date(a.dueDate)-date(b.dueDate)||a.id.localeCompare(b.id));
 const assignments=[],unassigned=[];
 for(const task of candidates){
  if(task.estimatedMinutes==null||task.estimatedMinutes<=0){unassigned.push({taskId:task.id,title:task.title,reason:'ESTIMATE_REQUIRED'});continue}
  const candidates=available.filter(m=>!m.unknown&&m.remainingMinutes>=task.estimatedMinutes).sort((a,b)=>b.remainingMinutes-a.remainingMinutes||a.userId.localeCompare(b.userId));
  const member=candidates[0];
  if(!member){unassigned.push({taskId:task.id,title:task.title,reason:'NO_CAPACITY'});continue}
  member.remainingMinutes-=task.estimatedMinutes;
  assignments.push({taskId:task.id,title:task.title,userId:member.userId,name:member.name,estimatedMinutes:task.estimatedMinutes,expectedUpdatedAt:new Date(task.updatedAt).toISOString()});
 }
 return {assignments,unassigned,members:available};
}
// Digest commits to all visible plan inputs and resulting assignment pairs.
// Apply recalculates from the database under serializable isolation.
export function allocationDigest(scope,pattern,members,tasks,plan){
 const normalized=[scope,pattern,
  [...members].sort((a,b)=>a.userId.localeCompare(b.userId)).map(v=>[v.userId,v.availableMinutes,v.plannedMinutes,v.estimatedMinutes,v.unestimatedCount]),
  [...tasks].sort((a,b)=>a.id.localeCompare(b.id)).map(v=>[v.id,v.estimatedMinutes,v.priority,v.dueDate,v.updatedAt]),
  plan.assignments.map(v=>[v.taskId,v.userId,v.expectedUpdatedAt])];
 return createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
}
