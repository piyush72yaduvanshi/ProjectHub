import React,{useEffect,useState} from 'react';
import {tenantQualityLearningService as api} from '../../api/tenantApi';
const box='rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3';
const input='w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-sm text-slate-100';
const button='rounded-lg px-3 py-2 bg-indigo-600 text-white text-sm font-medium disabled:opacity-40';
const secondary='rounded-lg px-3 py-2 border border-slate-700 text-slate-200 text-sm disabled:opacity-40';
const field='text-sm text-slate-300';
const localTime=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
const newReport=()=>({requestId:crypto.randomUUID(),environmentId:'',suite:'',commitSha:'',startedAt:localTime(),finishedAt:localTime(),passed:'0',failed:'0',skipped:'0',coveredLines:'',totalLines:''});
const newEnvironment={name:'',kind:'QA',description:''};
export default function QualityAutomationWorkspace({projectId}){
 const [data,setData]=useState(null),[filter,setFilter]=useState(''),[env,setEnv]=useState(newEnvironment),[report,setReport]=useState(newReport),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function load(environmentId='',after=null){
  const r=await api.quality(projectId,{...(environmentId?{environmentId}:{}),...(after?{after}:{})});
  setData(previous=>({...r.data,reports:after?[...(previous?.reports||[]),...r.data.reports]:r.data.reports}));
 }
 useEffect(()=>{let live=true;api.quality(projectId).then(r=>{if(live)setData(r.data)}).catch(e=>{if(live)setError(e.message||'Unable to load reports')}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[projectId]);
 async function act(fn,message){if(busy||loading)return false;setBusy(true);setError('');setNotice('');try{await fn();if(message)setNotice(message);return true}catch(e){setError(e.message||'Operation failed');return false}finally{setBusy(false)}}
 async function createEnvironment(e){e.preventDefault();await act(async()=>{await api.createEnvironment(projectId,{name:env.name,kind:env.kind,...(env.description.trim()?{description:env.description}:{})});setEnv(newEnvironment);await load(filter)},'Environment created');}
 async function importReport(e){e.preventDefault();await act(async()=>{
  const p={...report,startedAt:new Date(report.startedAt).toISOString(),finishedAt:new Date(report.finishedAt).toISOString(),passed:Number(report.passed),failed:Number(report.failed),skipped:Number(report.skipped),coveredLines:report.coveredLines===''?null:Number(report.coveredLines),totalLines:report.totalLines===''?null:Number(report.totalLines)};
  await api.importReport(projectId,p);setReport(newReport());await load(filter);
 },'Automation report recorded');}
 async function readJson(e){
  const file=e.target.files?.[0];e.target.value='';if(!file)return;
  if(file.size>16000){setError('Report JSON must be under 16 KB');return}
  try{
   const p=JSON.parse(await file.text());
   if(!p||Array.isArray(p)||typeof p!=='object')throw Error('Expected a report object');
   await act(async()=>{await api.importReport(projectId,p);await load(filter)},'Automation report imported');
  }catch(e){setError(e.message||'Invalid report JSON')}
 }
 const active=(data?.environments||[]).filter(e=>!e.retired);
 const change=(key,value)=>setReport(r=>({...r,[key]:value}));
 return <section className="space-y-4">
  <header className="flex flex-wrap justify-between gap-3"><div><h2 className="text-lg font-semibold text-white">QA automation & environments</h2><p className="text-sm text-slate-400">Record structured test summaries and line coverage. Reports are manual or authenticated runner submissions; they do not independently verify tests or monitor uptime.</p></div><button className={secondary} disabled={busy||loading} onClick={()=>act(()=>load(filter),'Refreshed')}>Refresh reports</button></header>
  {error&&<p role="alert" className="text-sm text-rose-300">{error}</p>}{notice&&<p role="status" className="text-sm text-emerald-300">{notice}</p>}
  {loading&&<p className="text-slate-400">Loading quality records…</p>}
  {data&&<>
   <div className="grid md:grid-cols-2 gap-3">
    <section className={box}><h3 className="font-semibold text-white">Environment inventory</h3>{data.environments.map(e=><article className="flex flex-wrap justify-between gap-2 border-b border-slate-800 pb-3" key={e.id}><div><p className="text-slate-100 break-words">{e.name}</p><p className="text-xs text-slate-400">{e.kind} · {e.retired?'Retired':'Active'} {e.description?'· '+e.description:''}</p></div>{data.capabilities.manage&&!e.retired&&<button className={secondary} disabled={busy} onClick={()=>act(async()=>{await api.retireEnvironment(projectId,e.id,{expectedUpdatedAt:e.updatedAt});await load(filter)},'Environment retired')}>Retire {e.name}</button>}</article>)}{!data.environments.length&&<p className="text-sm text-slate-400">No environments registered.</p>}</section>
    {data.capabilities.manage&&<form className={box} onSubmit={createEnvironment}><h3 className="font-semibold text-white">Register environment</h3><label className={field}>Environment name<input className={input} minLength={2} maxLength={80} required value={env.name} onChange={e=>setEnv({...env,name:e.target.value})}/></label><label className={field}>Environment type<select className={input} value={env.kind} onChange={e=>setEnv({...env,kind:e.target.value})}>{['DEVELOPMENT','QA','STAGING','PRODUCTION'].map(k=><option key={k}>{k}</option>)}</select></label><label className={field}>Description (optional)<input className={input} maxLength={500} value={env.description} onChange={e=>setEnv({...env,description:e.target.value})}/></label><button className={button} disabled={busy}>Register environment</button></form>}
   </div>
   {data.capabilities.manage&&active.length>0&&<form className={box} onSubmit={importReport}><h3 className="font-semibold text-white">Record automation report</h3>
    <div className="grid md:grid-cols-3 gap-3">
     <label className={field}>Report environment<select className={input} required value={report.environmentId} onChange={e=>change('environmentId',e.target.value)}><option value="">Select environment</option>{active.map(e=><option value={e.id} key={e.id}>{e.name}</option>)}</select></label>
     <label className={field}>Suite name<input className={input} required minLength={2} maxLength={120} value={report.suite} onChange={e=>change('suite',e.target.value)}/></label>
     <label className={field}>Commit SHA<input className={input} required pattern="[0-9a-f]{40}" maxLength={40} value={report.commitSha} onChange={e=>change('commitSha',e.target.value)}/></label>
     {[['startedAt','Started at'],['finishedAt','Finished at']].map(([key,label])=><label key={key} className={field}>{label}<input type="datetime-local" className={input} required value={report[key]} onChange={e=>change(key,e.target.value)}/></label>)}
     {[['passed','Passed tests',0],['failed','Failed tests',0],['skipped','Skipped tests',0],['coveredLines','Covered lines (optional)',0],['totalLines','Total lines (optional)',1]].map(([key,label,min])=><label key={key} className={field}>{label}<input className={input} type="number" required={!key.endsWith('Lines')} min={min} max={10000000} step={1} value={report[key]} onChange={e=>change(key,e.target.value)}/></label>)}
    </div><div className="flex flex-wrap gap-3"><button className={button} disabled={busy}>Record report</button><button type="button" className={secondary} disabled={busy} onClick={()=>setReport(newReport())}>New draft</button></div>
    <details className="text-sm text-slate-400"><summary className="cursor-pointer">Import structured report JSON</summary><p className="my-2">Supply the request ID, environment ID, suite, full commit SHA, ISO timestamp range, test counts and optional coverage line counts. Repeated identical request IDs are replay-safe.</p><p className="break-all">Environment IDs: {active.map(e=>e.name+': '+e.id).join(' · ')}</p><label className={field}>Report JSON<input aria-label="Report JSON" className={input} type="file" accept=".json,application/json" disabled={busy} onChange={readJson}/></label></details>
   </form>}
   <section className={box}><div className="flex flex-wrap items-center gap-3 justify-between"><h3 className="font-semibold text-white">Automation report history</h3><select aria-label="Filter report environment" className={input+' sm:w-64'} disabled={busy} value={filter} onChange={e=>{const id=e.target.value;act(async()=>{await load(id);setFilter(id)})}}><option value="">All environments</option>{data.environments.map(e=><option value={e.id} key={e.id}>{e.name}</option>)}</select></div>
    <div className="overflow-auto"><table className="w-full text-sm text-left text-slate-300"><thead className="text-xs text-slate-400"><tr>{['Suite / commit','Environment','Result','Passed / failed / skipped','Line coverage','Completed'].map(h=><th className="p-2" key={h}>{h}</th>)}</tr></thead><tbody>{data.reports.map(r=><tr key={r.id} className="border-t border-slate-800"><td className="p-2"><div className="font-medium text-white">{r.suite}</div><p className="text-xs text-slate-400">{r.source==='SIGNED_RUNNER'?'Authenticated runner':'Manual import'}</p><code title={r.commitSha} className="text-xs">{r.commitSha.slice(0,12)}</code></td><td className="p-2">{r.environment.name}</td><td className={'p-2 font-medium '+(r.result==='FAILED'?'text-rose-300':r.result==='PASSED'?'text-emerald-300':'text-amber-300')}>{r.result}</td><td className="p-2">{r.passed} / {r.failed} / {r.skipped}</td><td className="p-2">{r.totalLines==null?'Not reported':(r.coveredLines/r.totalLines*100).toFixed(1)+'%'}</td><td className="p-2 whitespace-nowrap">{new Date(r.finishedAt).toLocaleString()}</td></tr>)}</tbody></table></div>
    {!data.reports.length&&<p className="text-sm text-slate-400">No automation reports recorded.</p>}{data.next&&<button className={secondary} disabled={busy} onClick={()=>act(()=>load(filter,data.next))}>Load older reports</button>}
   </section>
  </>}
 </section>
}
