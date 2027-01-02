import CalendarCapacityForecast from './CalendarCapacityForecast.jsx';
import React,{useEffect,useState} from 'react';
import {tenantCapacityService as api} from '../../api/tenantApi';
const input='w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-sm text-slate-100';
const hours=m=>m==null?'Not planned':(m/60).toFixed(2)+' h';
export default function CapacityWorkspace({projectId,sprints}){
 const [sprintId,setSprint]=useState(sprints.find(s=>s.status==='ACTIVE')?.id||sprints[0]?.id||'');
 const [data,setData]=useState(null),[draft,setDraft]=useState({}),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[refresh,setRefresh]=useState(0);
 useEffect(()=>{
  let cancelled=false;setData(null);setError('');setDraft({});
  if(sprintId)api.get(projectId,sprintId).then(r=>{if(!cancelled)setData(r.data)}).catch(e=>{if(!cancelled)setError(e.message||'Capacity unavailable')});
  return()=>{cancelled=true};
 },[projectId,sprintId,refresh]);
 const save=async row=>{
  const v=draft[row.userId];if(v==null||v==='')return;
  setBusy(true);setError('');setNotice('');
  try{await api.save(projectId,sprintId,{userId:row.userId,availableMinutes:Number(v),expectedUpdatedAt:row.updatedAt});setNotice('Capacity saved');setRefresh(x=>x+1)}catch(e){setError(e.message||'Unable to save; refresh before retrying')}finally{setBusy(false)}
 };
 const rows=data?.members||[];
 return <section className="space-y-4"><div className="flex flex-wrap gap-3 items-end justify-between"><div><h2 className="text-lg font-semibold text-slate-100">Sprint capacity planning</h2><p className="text-sm text-slate-400">Compare explicitly planned availability with unfinished task estimates. Missing estimates are flagged, not treated as free capacity.</p></div><label className="text-xs text-slate-400">Sprint<select className={input} value={sprintId} disabled={busy} onChange={e=>{setSprint(e.target.value);setNotice('')}}><option value="">Select sprint</option>{sprints.map(s=><option key={s.id} value={s.id}>{s.name} · {s.status}</option>)}</select></label><button className="text-indigo-300 text-sm" disabled={busy} onClick={()=>setRefresh(x=>x+1)}>Refresh capacity</button></div>
 {error&&<p role="alert" className="text-rose-300">{error}</p>}{notice&&<p role="status" className="text-emerald-300">{notice}</p>}
 {!sprintId?<p className="text-slate-400">Create a sprint to plan capacity.</p>:!data&&!error?<p className="text-slate-400">Loading capacity…</p>:null}
 {data&&<><div className="grid sm:grid-cols-3 gap-3">{[['Explicitly planned',rows.filter(r=>r.availableMinutes!=null).length+'/'+rows.length],['Over allocated',rows.filter(r=>r.overCapacity).length],['Unallocated estimates',hours(data.unallocated.estimatedMinutes)]].map(([name,value])=><div key={name} className="p-4 bg-slate-900 border border-slate-800 rounded-xl"><p className="text-sm text-slate-400">{name}</p><p className="text-xl font-semibold mt-2">{value}</p></div>)}</div>
 <p className="text-sm text-slate-400">Unallocated or inactive assignee: {data.unallocated.taskCount} open tasks, {data.unallocated.unestimatedCount} without estimate. Capacity is project/sprint only, not organization-wide availability.</p>
 <div className="overflow-x-auto border border-slate-800 rounded-xl"><table className="min-w-[690px] w-full text-sm text-left"><thead className="bg-slate-900 text-slate-400"><tr>{['Member','Available','Estimated','Remaining','Unestimated','Set minutes'].map(x=><th key={x} className="p-3">{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.userId} className="border-t border-slate-800"><td className="p-3">{r.name}</td><td className="p-3">{hours(r.availableMinutes)}</td><td className="p-3">{hours(r.estimatedMinutes)}</td><td className={'p-3 '+(r.overCapacity?'text-rose-300':'text-slate-300')}>{hours(r.remainingMinutes)}</td><td className="p-3">{r.unestimatedCount}</td><td className="p-3">{data.canEdit?<form className="flex items-center gap-2" onSubmit={e=>{e.preventDefault();save(r)}}><input aria-label={'Capacity minutes for '+r.name} className={input} type="number" required min={0} max={43200} step={1} value={draft[r.userId]??r.availableMinutes??''} onChange={e=>setDraft({...draft,[r.userId]:e.target.value})}/><button disabled={busy||draft[r.userId]==null} className="px-3 py-2 rounded-lg bg-indigo-600 disabled:opacity-50">Save</button></form>:'Read only'}</td></tr>)}</tbody></table></div></>}
 {data&&data.sprint.status!=='COMPLETED'&&<CalendarCapacityForecast key={sprintId+refresh} projectId={projectId} sprintId={sprintId} canEdit={data.canEdit} onApplied={()=>setRefresh(v=>v+1)}/>}
 </section>;
}
