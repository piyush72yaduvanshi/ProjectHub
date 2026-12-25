import React, { useEffect, useState } from 'react';
import { Sparkles, ShieldCheck, Clipboard, ArrowRight, FileText, ListTodo, Activity, MessageSquare, Layers, Bug, FileSpreadsheet, Users } from 'lucide-react';
import { tenantCopilotService } from '../../api/tenantApi';

const tools = [
 ['requirements','Discovery','Requirements & acceptance',Users],
 ['quotation','Quotation','Scope and estimate outline',FileSpreadsheet],
 ['architecture','Architecture','Modules, data and APIs',Layers],
 ['documentation','Documentation','Technical specification',FileText],
 ['tasks','Sprint planner','Prioritized work breakdown',ListTodo],
 ['qa','QA scenarios','Tests and edge cases',Bug],
 ['risk','Risk radar','Explainable delivery signals',Activity],
 ['customer','Client update','Draft for manager review',MessageSquare],
 ['ask','Project Q&A','Answers from project facts',Sparkles],
];
export default function ProjectCopilot({ projectId, onUseDocument, onUseStudy }) {
 const [action,setAction]=useState('requirements');
 const [notes,setNotes]=useState('');
 const [external,setExternal]=useState(false);
 const [capability,setCapability]=useState(null);
 const [draft,setDraft]=useState(null);
 const [history,setHistory]=useState([]);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [copied,setCopied]=useState(false);
 useEffect(()=>{
   let active=true;
   tenantCopilotService.capabilities().then(r=>{if(active)setCapability(r.data)}).catch(()=>{if(active)setError('Copilot settings unavailable.')});
   tenantCopilotService.history(projectId).then(r=>{if(active)setHistory(r.data.history||[])}).catch(()=>{});
   return ()=>{active=false};
 },[projectId]);
 async function generate(){
   setBusy(true);setError('');setDraft(null);setCopied(false);
   try{
     const res=await tenantCopilotService.generate(projectId,{action,notes,useExternal:external&&action!=='risk'});
     setDraft(res.data);
     tenantCopilotService.history(projectId).then(r=>setHistory(r.data.history||[])).catch(()=>{});
   }catch(e){setError(e?.message||'Could not generate draft. Project owner or tenant admin access is required.')}
   finally{setBusy(false)}
 }
 const activeTool=tools.find(t=>t[0]===action);
 const useText=async()=>{try{await navigator.clipboard.writeText(draft.text);setCopied(true)}catch{setError('Clipboard unavailable; select and copy the draft manually.')}};
 return <section className="overflow-hidden rounded-2xl border border-indigo-400/20 bg-[#101827]">
   <div className="bg-gradient-to-r from-indigo-950 via-[#131d35] to-[#101827] p-5 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="rounded-xl bg-indigo-400/15 p-3 text-indigo-300"><Sparkles size={23}/></span><div><h2 className="text-lg font-bold text-white">ProjectHub Copilot</h2><p className="text-sm text-slate-300">From project context to a review-ready draft</p></div></div>
    <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-300 flex items-center gap-2"><ShieldCheck size={14}/> Human approval required</span></div>
   </div>
   <div className="grid lg:grid-cols-[minmax(240px,1fr)_minmax(0,1.65fr)] gap-0">
    <div className="p-4 border-b lg:border-b-0 lg:border-r border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 content-start">
      {tools.map(([key,name,desc,Icon])=><button type="button" key={key} disabled={busy} onClick={()=>{setAction(key);setDraft(null);setError('')}} aria-pressed={action===key} className={'flex gap-3 items-center rounded-xl border p-3 text-left transition '+(action===key?'border-indigo-500/60 bg-indigo-500/10':'border-transparent hover:bg-slate-800/60')}>
       <Icon size={19} className={action===key?'text-indigo-300':'text-slate-500'}/><span><span className="block font-semibold text-sm text-slate-100">{name}</span><span className="block text-xs text-slate-400">{desc}</span></span>{action===key&&<ArrowRight className="ml-auto text-indigo-400" size={15}/>}
      </button>)}
    </div>
    <div className="p-5 sm:p-6 space-y-4 min-w-0">
     <div><h3 className="text-xl font-semibold text-white">{activeTool?.[1]}</h3><p className="text-sm text-slate-400">{activeTool?.[2]}</p></div>
     <label className="block text-sm font-medium text-slate-200" htmlFor="ai-notes">{action==='ask'?'Your question':'Additional context (optional)'}</label>
     <textarea id="ai-notes" className="w-full resize-y rounded-xl bg-[#0b111e] border border-slate-700 text-slate-100 p-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none" rows={4} maxLength={4000} placeholder={action==='ask'?'What is blocking this project?':'Add customer needs, constraints, or acceptance criteria…'} value={notes} onChange={e=>setNotes(e.target.value)} disabled={busy}/>
     <div className="flex flex-wrap justify-between items-center gap-3"><span className="text-xs text-slate-400">{notes.length}/4000 · Project context is loaded server-side</span><span className="text-xs font-semibold text-indigo-300">{external&&action!=='risk'?'External model':'Local rules'}</span></div>
     {capability?.externalAvailable&&action!=='risk'&&<label className="flex gap-2 items-start text-xs text-slate-300"><input type="checkbox" checked={external} onChange={e=>setExternal(e.target.checked)} disabled={busy}/> Send authorized context to configured external model. Enable only when permitted.</label>}
     <button disabled={busy||(action==='ask'&&!notes.trim())} onClick={generate} className="w-full rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 py-3 text-white font-semibold text-sm flex items-center gap-2 justify-center"><Sparkles size={17}/>{busy?'Generating draft…':'Generate draft'}</button>
     {error&&<div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</div>}
     {draft&&<div className="rounded-xl border border-slate-700 bg-[#0b111e] p-4 space-y-3" aria-live="polite">
       <div className="flex justify-between items-center"><h4 className="font-semibold text-slate-100">{draft.title}</h4><span className="text-xs text-indigo-300">{draft.mode==='openai'?'Model draft':'Rule-based draft'}</span></div>
       {draft.action==='risk'&&<div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{[['Risk',draft.metrics.score+'/100'],['Overdue',draft.metrics.overdue],['Blocked',draft.metrics.blocked],['Defects',draft.metrics.critical]].map(([k,v])=><div key={k} className="p-2 rounded-lg bg-slate-800"><div className="text-xs text-slate-400">{k}</div><div className="font-bold text-slate-100">{v}</div></div>)}</div>}
       <pre className="font-sans text-sm text-slate-200 whitespace-pre-wrap break-words leading-relaxed max-h-80 overflow-auto">{draft.text}</pre>
       <div className="flex flex-wrap gap-2">
        <button type="button" onClick={useText} className="px-3 py-2 rounded-lg bg-slate-800 text-xs text-white flex gap-1 items-center"><Clipboard size={14}/>{copied?'Copied':'Copy draft'}</button>
        {draft.action==='documentation'&&onUseDocument&&<button onClick={()=>onUseDocument(draft.text)} className="px-3 py-2 rounded-lg bg-indigo-600 text-xs text-white">Use in document editor</button>}
        {draft.action==='requirements'&&onUseStudy&&<button onClick={()=>onUseStudy(draft.text)} className="px-3 py-2 rounded-lg bg-indigo-600 text-xs text-white">Use in study editor</button>}
       </div>
       <p className="text-xs text-slate-400">Source: {draft.source} Verify all output before saving or sharing. Nothing was approved or sent.</p>
     </div>}
     {!!history.length&&<details className="text-sm text-slate-300"><summary className="cursor-pointer">Recent request history</summary><ul className="mt-2 space-y-2">{history.slice(0,6).map(h=><li key={h.id} className="flex justify-between border-b border-slate-800 pb-2 text-xs"><span>{h.action} · {h.provider}</span><span>{h.status}</span></li>)}</ul></details>}
    </div>
   </div>
 </section>
}
