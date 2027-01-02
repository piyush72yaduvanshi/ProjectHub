import {z} from 'zod';
const minute=60000,day=86400000;
export const workPatternInput=z.object({
 weekdays:z.array(z.number().int().min(0).max(6)).min(1).max(7).refine(v=>new Set(v).size===v.length),
 startMinute:z.number().int().min(0).max(1439),endMinute:z.number().int().min(1).max(1440),
 utcOffsetMinutes:z.number().int().min(-720).max(840)
}).strict().refine(v=>v.endMinute>v.startMinute);
// Explicit fixed-offset work schedule. Includes clipped first/last day, weekends,
// and union of busy intervals. Never expose event titles or attendance details.
export function forecastCalendar({startsAt,endsAt,pattern,memberIds,events}){
 const a=+new Date(startsAt),b=+new Date(endsAt),offset=pattern.utcOffsetMinutes*minute;
 if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a||b-a>93*day)throw Object.assign(Error('Calendar forecast supports a maximum 93-day sprint'),{statusCode:400});
 const windows=[];
 for(let t=Math.floor((a+offset)/day)*day;t<b+offset;t+=day){
  if(!pattern.weekdays.includes(new Date(t).getUTCDay()))continue;
  const start=Math.max(a,t-offset+pattern.startMinute*minute),end=Math.min(b,t-offset+pattern.endMinute*minute);
  if(end>start)windows.push([start,end]);
 }
 const minutes=ms=>Math.floor(ms/minute);
 const baseMs=windows.reduce((n,[s,e])=>n+e-s,0),byUser=new Map(memberIds.map(id=>[id,[]]));
 for(const event of events){
  const s=+new Date(event.startAt),e=+new Date(event.endAt);
  if(!Number.isFinite(s)||!Number.isFinite(e)||s>=e||event.isCancelled||event.eventType==='TASK_DEADLINE')continue;
  const users=new Set([event.ownerId,...(event.participants||[]).filter(p=>p.status==='ACCEPTED').map(p=>p.userId)]);
  for(const id of users){
   const list=byUser.get(id);if(!list)continue;
   for(const [ws,we] of windows){const start=Math.max(ws,s),end=Math.min(we,e);if(end>start)list.push([start,end])}
  }
 }
 return [...byUser].map(([userId,intervals])=>{
  intervals.sort((x,y)=>x[0]-y[0]||x[1]-y[1]);let busy=0,start=null,end=null;
  for(const [s,e] of intervals){if(start===null){start=s;end=e}else if(s<=end){end=Math.max(e,end)}else{busy+=end-start;start=s;end=e}}
  if(start!==null)busy+=end-start;
  const availableMinutes=minutes(baseMs-busy);
  return {userId,workMinutes:minutes(baseMs),busyMinutes:minutes(busy),availableMinutes};
 });
}
