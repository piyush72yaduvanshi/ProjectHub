import React,{useCallback,useEffect,useState} from 'react';
import {tenantTaskRuleService as api} from '../../api/tenantApi';
const labels={BLOCKED:'Task becomes blocked',IN_REVIEW:'Task moves to review',COMPLETED:'Task is completed'};
export default function TaskRuleWorkspace({projectId}){
 const [rules,setRules]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const load=useCallback(async()=>{setRules((await api.get(projectId)).data.rules)},[projectId]);
 useEffect(()=>{load().catch(e=>setError(e.message||'Rules unavailable'))},[load]);
 function edit(status,key,value){setRules(items=>items.map(r=>r.status===status?{...r,[key]:value}:r));setNotice('')}
 async function save(rule){
  setBusy(true);setError('');setNotice('');
  try{const r=await api.save(projectId,{status:rule.status,notifyOwner:rule.notifyOwner,notifyAssignee:rule.notifyAssignee,expectedVersion:rule.version});setRules(items=>items.map(x=>x.status===rule.status?r.data.rule:x));setNotice('Rule saved: '+labels[rule.status])}
  catch(e){setError(e.message||'Unable to save rule. Refresh and retry.')}
  finally{setBusy(false)}
 }
 return <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4">
  <div className="flex justify-between gap-3 flex-wrap"><div><h2 className="text-lg font-semibold text-slate-100">Task notification rules</h2><p className="text-sm text-slate-400">Automatically notify authorized project members after a task status change. Off by default; no external actions.</p></div><button disabled={busy} onClick={()=>{setBusy(true);setNotice('');setError('');load().catch(e=>setError(e.message||'Unable to refresh')).finally(()=>setBusy(false))}} className="px-3 py-2 border border-slate-700 rounded-lg text-sm text-slate-200 disabled:opacity-50">Refresh rules</button></div>
  {error&&<p role="alert" className="text-rose-300 text-sm">{error}</p>}{notice&&<p role="status" className="text-emerald-300 text-sm">{notice}</p>}
  {!rules?<p className="text-sm text-slate-400">{error?'Rules could not be loaded.':'Loading rules…'}</p>:rules.map(r=><div key={r.status} className="rounded-lg border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-4"><div className="min-w-[160px]"><h3 className="text-sm font-medium text-slate-100">{labels[r.status]}</h3><p className="text-xs text-slate-400 mt-1">{r.version?'Version '+r.version:'Not configured'}</p></div><label className="flex items-center gap-2 text-sm text-slate-200"><input type="checkbox" disabled={busy} checked={r.notifyOwner} onChange={e=>edit(r.status,'notifyOwner',e.target.checked)}/> Notify project owner</label><label className="flex items-center gap-2 text-sm text-slate-200"><input type="checkbox" disabled={busy} checked={r.notifyAssignee} onChange={e=>edit(r.status,'notifyAssignee',e.target.checked)}/> Notify task assignee</label><button type="button" disabled={busy} onClick={()=>save(r)} aria-label={'Save '+labels[r.status]} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm text-white disabled:opacity-50">Save rule</button></div>)}
 </section>
}
