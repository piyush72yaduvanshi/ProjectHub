import React,{useCallback,useEffect,useState} from 'react';
import {tenantAdvancedService as api,tenantQualityLearningService as resourceApi} from '../../api/tenantApi';
import {BookOpen,GitPullRequest,Palette,RefreshCw} from 'lucide-react';
const box='rounded-xl border border-slate-800 bg-slate-900/70 p-4';
const input='w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-sm text-slate-100';
const button='rounded-lg px-3 py-2 bg-indigo-600 text-white text-sm font-medium disabled:opacity-40';
const secondary='rounded-lg px-3 py-2 border border-slate-700 text-slate-200 text-sm disabled:opacity-40';
const labels={learning:'Learning & mentorship', 'design-tokens':'Design system & brand tokens','github-activity':'GitHub activity'};
const initialGoal={title:'',objective:'',learnerId:'',dueAt:''};
const initialToken={name:'',kind:'COLOR',value:'',description:''};
const fmt=v=>v?new Date(v).toLocaleString():'—';
export default function AdvancedWorkspace({projectId,kind,members=[]}){
 const [data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[goal,setGoal]=useState(initialGoal),[token,setToken]=useState(initialToken),[decision,setDecision]=useState(null),[linkedResource,setLinkedResource]=useState(null);
 const load=useCallback(async()=>{const r=await api.get(projectId,kind);setData(r.data);return r.data},[projectId,kind]);
 useEffect(()=>{let live=true;api.get(projectId,kind).then(r=>{if(live)setData(r.data)}).catch(e=>{if(live)setError(e.message||'Unable to load workspace')});return()=>{live=false}},[projectId,kind]);
 async function act(fn,message){if(busy)return false;setBusy(true);setError('');setNotice('');try{await fn();await load();setNotice(message);return true}catch(e){setError(e.message||'Operation failed; refresh and retry.');return false}finally{setBusy(false)}}
 async function submitGoal(e){e.preventDefault();const values={title:goal.title,objective:goal.objective,...(goal.learnerId?{learnerId:goal.learnerId}:{}),...(goal.dueAt?{dueAt:new Date(goal.dueAt).toISOString()}:{})};if(await act(()=>api.create(projectId,kind,values),'Learning goal created'))setGoal(initialGoal)}
 async function submitToken(e){e.preventDefault();const values={name:token.name,kind:token.kind,value:token.value,...(token.description.trim()?{description:token.description}:{})};if(await act(()=>api.create(projectId,kind,values),'Token version submitted'))setToken(initialToken)}
 async function decide(e){e.preventDefault();const {row,action,note}=decision;if(await act(()=>api.decide(projectId,kind,row.id,{action,expectedUpdatedAt:row.updatedAt,...(note.trim()?{note}:{})}),'Decision recorded'))setDecision(null)}
 function exportTokens(){
  const approved=data.tokens.filter(t=>t.status==='APPROVED').map(({name,kind,value,version})=>({name,kind,value,version}));
  const url=URL.createObjectURL(new Blob([JSON.stringify({tokens:approved},null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='project-design-tokens.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 const Icon=kind==='learning'?BookOpen:kind==='design-tokens'?Palette:GitPullRequest;
 const start=(row,action)=>setDecision({row,action,note:''});
 return <section className="space-y-4">
  <header className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold text-slate-100 flex gap-2 items-center"><Icon size={21} className="text-indigo-300"/>{labels[kind]}</h2><button aria-label="Refresh module" className={secondary} onClick={()=>act(async()=>{},'Refreshed')} disabled={busy}><RefreshCw size={16}/></button></header>
  {error&&<p role="alert" className="text-rose-300 text-sm">{error}</p>}{notice&&<p role="status" className="text-emerald-300 text-sm">{notice}</p>}
  {!data&&!error&&<p className="text-slate-400">Loading records…</p>}
  {data?.limited&&<p className="text-amber-300 text-xs">Showing a bounded recent list; additional historical records exist.</p>}
  {data&&kind==='learning'&&<>
   <p className="text-sm text-slate-400">Set goals, submit evidence, and receive an independent mentor review.</p>
   {data.capabilities.create&&<form onSubmit={submitGoal} className={box+' grid sm:grid-cols-2 gap-3'}>
    <label className="text-sm text-slate-300">Goal<input className={input} required minLength={2} maxLength={160} value={goal.title} onChange={e=>setGoal({...goal,title:e.target.value})}/></label>
    <label className="text-sm text-slate-300">Due date and time (optional)<input type="datetime-local" className={input} value={goal.dueAt} onChange={e=>setGoal({...goal,dueAt:e.target.value})}/></label>
    {data.capabilities.review&&<label className="text-sm text-slate-300">Learner<select className={input} value={goal.learnerId} onChange={e=>setGoal({...goal,learnerId:e.target.value})}><option value="">Myself</option>{members.filter(m=>m.id!==data.actorId).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
    <label className="text-sm text-slate-300 sm:col-span-2">Objective<textarea className={input} required maxLength={2000} value={goal.objective} onChange={e=>setGoal({...goal,objective:e.target.value})}/></label>
    <div><button className={button} disabled={busy}>Create learning goal</button></div>
   </form>}
   <div className="grid md:grid-cols-2 gap-3">{data.goals.map(row=><article className={box+' space-y-3'} key={row.id}><div className="flex justify-between gap-2"><h3 className="font-medium text-white break-words">{row.title}</h3><span className="text-xs text-indigo-300">{row.status.replaceAll('_',' ')}</span></div><p className="text-xs text-slate-400">{row.learner?.name} · Due {fmt(row.dueAt)}</p><p className="text-sm text-slate-300 whitespace-pre-wrap break-words">{row.objective}</p>{row.resourceId&&<div><button className={secondary} disabled={busy} onClick={async()=>{try{setError('');setLinkedResource(linkedResource?.goalId===row.id?null:{goalId:row.id,...(await resourceApi.resource(projectId,row.resourceId)).data.resource})}catch(e){setError(e.message||'Resource unavailable')}}}>Resource: {row.resource?.title||'Linked resource'}</button>{linkedResource?.goalId===row.id&&<p className="text-sm text-slate-300 whitespace-pre-wrap break-words mt-2">{linkedResource.content}</p>}</div>}{row.evidence&&<p className="text-sm text-slate-400 whitespace-pre-wrap break-words">Evidence: {row.evidence}</p>}{row.feedback&&<p className="text-sm text-emerald-300 whitespace-pre-wrap break-words">Review: {row.feedback}</p>}<div className="flex flex-wrap gap-2">{data.capabilities.create&&row.learnerId===data.actorId&&['OPEN','CHANGES_REQUESTED'].includes(row.status)&&<button className={secondary} onClick={()=>start(row,'SUBMIT')}>Submit evidence</button>}{data.capabilities.review&&row.learnerId!==data.actorId&&row.status==='SUBMITTED'&&<><button className={button} onClick={()=>start(row,'COMPLETE')}>Complete goal</button><button className={secondary} onClick={()=>start(row,'REQUEST_CHANGES')}>Request changes</button></>}</div></article>)}</div>
   {!data.goals.length&&<p className="text-sm text-slate-400">No authorized learning goals yet.</p>}
  </>}
  {data&&kind==='design-tokens'&&<>
   <p className="text-sm text-slate-400">A versioned project palette, spacing, radius and typography catalog. Only approved values are exported.</p>
   {data.capabilities.create&&<form className={box+' grid sm:grid-cols-2 xl:grid-cols-4 gap-3'} onSubmit={submitToken}>
    <label className="text-sm text-slate-300">Token name<input className={input} required maxLength={96} placeholder="color.primary" value={token.name} onChange={e=>setToken({...token,name:e.target.value})}/></label>
    <label className="text-sm text-slate-300">Type<select className={input} value={token.kind} onChange={e=>setToken({...token,kind:e.target.value,value:''})}>{['COLOR','SPACING','RADIUS','FONT_FAMILY','FONT_SIZE'].map(t=><option key={t}>{t}</option>)}</select></label>
    <label className="text-sm text-slate-300">Value<input className={input} required maxLength={120} placeholder={token.kind==='COLOR'?'#6366f1':token.kind==='FONT_FAMILY'?'Inter':'16px'} value={token.value} onChange={e=>setToken({...token,value:e.target.value})}/></label>
    <label className="text-sm text-slate-300">Description<input className={input} maxLength={500} value={token.description} onChange={e=>setToken({...token,description:e.target.value})}/></label>
    <div><button className={button} disabled={busy}>Submit token version</button></div>
   </form>}
   <button className={secondary} disabled={data.limited||!data.tokens.some(t=>t.status==='APPROVED')} onClick={exportTokens}>Export approved tokens (JSON)</button>
   <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{data.tokens.map(row=><article className={box+' space-y-2'} key={row.id}><div className="flex justify-between gap-2"><h3 className="font-medium text-white break-all">{row.name}</h3><span className="text-xs text-indigo-300">v{row.version} · {row.status}</span></div>{row.kind==='COLOR'&&/^#[0-9a-f]{6}$/i.test(row.value)&&<div className="h-12 rounded-lg border border-white/10" style={{backgroundColor:row.value}}/>}<p className="font-mono text-sm text-slate-200">{row.value}</p><p className="text-xs text-slate-400">{row.kind} · {row.description}</p>{row.feedback&&<p className="text-sm text-slate-400 break-words">{row.feedback}</p>}{data.capabilities.review&&row.createdById!==data.actorId&&row.status==='IN_REVIEW'&&<div className="flex gap-2"><button className={button} onClick={()=>start(row,'APPROVE')}>Approve</button><button className={secondary} onClick={()=>start(row,'REJECT')}>Reject</button></div>}</article>)}</div>
   {!data.tokens.length&&<p className="text-sm text-slate-400">No authorized design tokens yet.</p>}
  </>}
  {decision&&<form className={box+' space-y-3 border-indigo-500/40'} onSubmit={decide}><h3 className="font-medium text-white">{decision.action.replaceAll('_',' ')} · {decision.row.title||decision.row.name}</h3><label className="block text-sm text-slate-300">{decision.action==='SUBMIT'?'Evidence':'Review feedback'}<textarea className={input} required={kind==='learning'||decision.action==='REJECT'} maxLength={kind==='learning'?2000:500} value={decision.note} onChange={e=>setDecision({...decision,note:e.target.value})}/></label><div className="flex gap-2"><button className={button} disabled={busy}>Confirm decision</button><button type="button" className={secondary} onClick={()=>setDecision(null)}>Cancel</button></div></form>}
  {data&&kind==='github-activity'&&<>
   <p className="text-sm text-slate-400">{data.configured?'Signed repository webhook configured.':'No repository webhook is configured for this project. Contact the deployment administrator.'} Events reflect provider-reported history, not an independent production health check.</p>
   <div className="overflow-x-auto rounded-xl border border-slate-800"><table className="w-full text-left text-sm min-w-[540px]"><thead className="bg-slate-900 text-xs text-slate-400"><tr>{['Repository','Event','Status','Provider timestamp'].map(t=><th className="p-3" key={t}>{t}</th>)}</tr></thead><tbody>{data.events.map(row=><tr key={row.id} className="border-t border-slate-800 text-slate-300"><td className="p-3">{row.repositoryName}</td><td className="p-3">{row.label}</td><td className="p-3">{row.status}</td><td className="p-3">{fmt(row.providerAt)}</td></tr>)}</tbody></table>{!data.events.length&&<p className="p-5 text-slate-400 text-sm">No verified webhook deliveries yet.</p>}</div>
  </>}
 </section>
}
