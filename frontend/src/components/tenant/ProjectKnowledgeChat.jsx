import React,{useEffect,useRef,useState} from 'react';
import {BookOpen,ShieldCheck,Sparkles,Send,RotateCcw,User,MessageSquare,ChevronDown} from 'lucide-react';
import {tenantWorkspaceService} from '../../api/tenantApi';
const examples=['What is the project status and deadline?','What work is blocked or overdue?','What is the task progress?','Which defects are open?'];
export default function ProjectKnowledgeChat({projectId}){
 const [cap,setCap]=useState(null),[question,setQuestion]=useState(''),[messages,setMessages]=useState([]),[busy,setBusy]=useState(false),[external,setExternal]=useState(false),[semantic,setSemantic]=useState(false),[persistent,setPersistent]=useState(false),[error,setError]=useState('');
 const bottom=useRef(null),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;tenantWorkspaceService.assistantCapabilities(projectId).then(r=>{if(mounted.current)setCap(r.data)}).catch(e=>{if(mounted.current)setError(e.message||'Assistant unavailable')});return()=>{mounted.current=false}},[projectId]);
 useEffect(()=>{bottom.current?.scrollIntoView({block:'nearest',behavior:'smooth'})},[messages,busy]);
 async function send(value=question){
  const q=value.trim(); if(q.length<3||busy||!cap)return;
  setQuestion('');setError('');setBusy(true);setMessages(prev=>[...prev,{role:'user',text:q}]);
  try{const r=await tenantWorkspaceService.ask(projectId,{question:q,useExternal:external,useSemantic:external&&semantic,usePersistent:external&&semantic&&persistent});if(mounted.current)setMessages(prev=>[...prev,{role:'assistant',...r.data}])}
  catch(e){if(mounted.current){setError(e?.message||'Request failed');setQuestion(q)}}finally{if(mounted.current)setBusy(false)}
 }
 return <section className="grid lg:grid-cols-[minmax(0,1fr)_280px] gap-4">
  <div className="rounded-2xl border border-slate-800 bg-[#101827] overflow-hidden">
   <header className="flex items-center justify-between gap-3 p-5 border-b border-slate-800 bg-gradient-to-r from-indigo-950/80 to-slate-900">
    <div className="flex gap-3 items-center"><span className="p-3 rounded-xl bg-indigo-500/20 text-indigo-300"><Sparkles size={22}/></span><div><h2 className="font-semibold text-lg text-white">Project knowledge assistant</h2><p className="text-xs text-slate-400">Answers from records you are permitted to read</p></div></div>
    <button type="button" disabled={busy} onClick={()=>{setMessages([]);setError('')}} className="p-2 text-slate-300 hover:bg-slate-800 rounded-lg" title="Clear conversation" aria-label="Clear conversation"><RotateCcw size={18}/></button>
   </header>
   <div className="min-h-[360px] max-h-[58vh] overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
    {!messages.length&&<div className="py-8 text-center max-w-md mx-auto"><MessageSquare className="mx-auto text-indigo-400 mb-3" size={35}/><h3 className="text-xl font-semibold text-slate-100">Ask about this project</h3><p className="text-sm text-slate-400 mt-2">Get source-backed answers about milestones, work items and published knowledge.</p><div className="grid sm:grid-cols-2 gap-2 mt-6">{examples.map(q=><button type="button" key={q} disabled={!cap||busy} onClick={()=>send(q)} className="text-left text-sm p-3 rounded-xl border border-slate-700 hover:border-indigo-400 text-slate-200 bg-slate-900 disabled:opacity-50">{q}</button>)}</div></div>}
    {messages.map((m,i)=>m.role==='user'?<div key={i} className="flex gap-2 justify-end"><div className="rounded-2xl rounded-tr-sm bg-indigo-600/25 border border-indigo-500/30 max-w-[85%] px-4 py-3 text-sm text-slate-100 whitespace-pre-wrap break-words">{m.text}</div><User size={18} className="mt-2 text-indigo-300 shrink-0"/></div>:<article key={i} data-testid="assistant-response" className="flex items-start gap-3"><span className="rounded-lg p-2 bg-indigo-500/15 text-indigo-300"><Sparkles size={17}/></span><div className="min-w-0 flex-1 space-y-3">
      <div className="text-xs text-slate-400">{m.mode==='model-rag'?'AI synthesis · verify before use':m.mode==='extractive-rag'?'Evidence retrieval':m.mode==='blocked'?'Restricted request':'No relevant evidence'}</div>
      <p className="text-sm whitespace-pre-wrap break-words leading-relaxed text-slate-200">{m.answer}</p>
      {m.sampled&&<p className="text-xs text-amber-300">Bounded evidence sample; not a complete project inventory.</p>}{m.retrieval==='hybrid-vector'&&<p className="text-xs text-emerald-300">Hybrid semantic and keyword retrieval</p>}{m.persistentVector&&<p className="text-xs text-emerald-300">Scoped pgvector evidence retrieval</p>}{m.semanticFallback&&<p className="text-xs text-amber-300">Semantic provider unavailable; keyword evidence used instead.</p>}{m.providerFallback&&<p className="text-xs text-amber-300">Model unavailable or response unverified; showing evidence instead.</p>}
      {!!m.citations?.length&&<details className="rounded-lg border border-slate-700 bg-slate-950/50 p-3"><summary className="cursor-pointer text-sm text-indigo-200 flex items-center gap-2"><BookOpen size={15}/>{m.citations.length} evidence passages<ChevronDown size={14}/></summary><div className="mt-3 grid gap-2">{m.citations.map(c=><div key={c.ref} className="p-3 border border-slate-800 rounded-lg"><div className="flex items-center gap-2 text-xs"><span className="px-2 py-1 rounded bg-indigo-500/15 text-indigo-200">{c.ref}</span><span className="text-slate-400">{c.type}</span></div><p className="text-sm text-slate-200 mt-2 font-medium break-words">{c.title}</p><p className="text-xs text-slate-400 mt-1 whitespace-pre-wrap break-words">{c.excerpt}</p></div>)}</div></details>}
     </div></article>)}
    {busy&&<p role="status" className="text-sm text-indigo-300 animate-pulse">Retrieving permitted evidence…</p>}<div ref={bottom}/>
   </div>
   <form onSubmit={e=>{e.preventDefault();send()}} className="border-t border-slate-800 p-4 space-y-2">
    {error&&<p role="alert" className="text-sm text-rose-300">{error}</p>}
    {cap&&<div className="flex flex-wrap gap-2">{[['metrics','Task progress and blockers'],['defect','Open defect severity and status'],['design','Design review status'],['published-document','Published document requirements'],['project','Project status and deadline']].filter(([type])=>cap.referenceTypes?.includes(type)).map(([type,prompt])=><button type="button" key={type} disabled={busy} onClick={()=>setQuestion(prompt)} className="text-xs rounded border border-slate-700 px-2 py-1 text-indigo-200 hover:bg-slate-800">{prompt}</button>)}</div>}
    <label htmlFor="knowledge-question" className="sr-only">Ask a project question</label>
    <div className="flex items-end gap-2"><textarea id="knowledge-question" rows={2} maxLength={1200} value={question} onChange={e=>setQuestion(e.target.value)} disabled={busy} className="resize-y min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-slate-100 focus:outline-indigo-500" placeholder="Ask a specific project question…"/><button type="submit" disabled={!cap||busy||question.trim().length<3} className="bg-indigo-600 hover:bg-indigo-500 text-white p-3 rounded-xl disabled:opacity-40" aria-label="Send question"><Send size={20}/></button></div>
    <div className="flex justify-between gap-2 text-xs text-slate-400"><span>{question.length}/1200</span><span>Questions are independent; clarify follow-ups.</span></div>
   </form>
  </div>
  <aside className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 self-start space-y-4">
   <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2"><ShieldCheck size={19} className="text-emerald-400"/> Access & safety</h3>
   <p className="text-xs text-slate-400">Read-only · no automated mutations · source permissions checked on every request.</p>
   <div className="border-t border-slate-800 pt-3"><p className="text-xs font-medium text-slate-300 mb-2">Authorized sources</p>{cap?.referenceTypes?.map(type=><div key={type} className="py-1 text-sm text-slate-400 flex items-center gap-2"><BookOpen size={14} className="text-indigo-400"/>{type.replaceAll('-',' ')}</div>)}</div>
   {cap?.externalAvailable?<label className="flex items-start gap-2 text-xs text-slate-300 border-t border-slate-800 pt-3"><input type="checkbox" checked={external} onChange={e=>setExternal(e.target.checked)} disabled={busy}/> Permit sending sanitized evidence to the configured external model for this chat.</label>:<p className="border-t border-slate-800 pt-3 text-xs text-slate-400">Local evidence retrieval; external AI unavailable for this account or configuration.</p>}
   {cap?.semanticAvailable&&<label className="flex items-start gap-2 text-xs text-slate-300"><input type="checkbox" checked={semantic} onChange={e=>setSemantic(e.target.checked)} disabled={busy||!external}/> Hybrid semantic search (sends a bounded sample of authorized excerpts to the embedding provider).</label>}
   {cap?.persistentAvailable&&<label className="flex items-start gap-2 text-xs text-slate-300"><input type="checkbox" checked={persistent} onChange={e=>setPersistent(e.target.checked)} disabled={busy||!external||!semantic}/> Permit server-side caching of evidence embeddings for up to 24 hours of reuse (question and excerpt text are not cached).</label>}
   {cap?.persistentAvailable&&<button type="button" disabled={busy} className="text-xs text-indigo-300 underline" onClick={async()=>{setBusy(true);setError('');try{await tenantWorkspaceService.clearVectorCache(projectId);setPersistent(false);setMessages(prev=>[...prev,{role:'assistant',answer:'Your stored evidence embeddings for this project have been cleared.',mode:'no-evidence',citations:[]}])}catch(e){setError(e.message||'Unable to clear cache')}finally{setBusy(false)}}}>Clear my cached evidence embeddings</button>}
   <p className="text-xs text-slate-500">Conversation kept in this browser view only. Request metadata is recorded for auditing.</p>
  </aside>
 </section>
}
