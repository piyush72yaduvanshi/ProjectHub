import React,{useState,useEffect,useCallback,useRef} from 'react';
import TenantLayout from '../../components/tenant/TenantLayout';
import {tenantChatService} from '../../api/tenantApi';
import {useAuth} from '../../context/AuthContext';
import {connectWorkspaceChanges} from '../../utils/wsClient';
import {MessageSquare,Plus,Send,Smile,Trash2} from 'lucide-react';
const messageError=e=>e?.response?.data?.message||e?.message||'Request failed';
export default function TenantChatPage(){
 const {user,hasPermission}=useAuth(),canSend=hasPermission('chat.send');
 const [conversations,setConversations]=useState([]),[activeId,setActiveId]=useState(null),[messages,setMessages]=useState([]),[before,setBefore]=useState(null),[nextBefore,setNextBefore]=useState(null);
 const [text,setText]=useState(''),[newName,setNewName]=useState(''),[kind,setKind]=useState('GROUP'),[directory,setDirectory]=useState([]),[chosen,setChosen]=useState([]),[search,setSearch]=useState(''),[nextAfter,setNextAfter]=useState(null);
 const [showCreate,setShowCreate]=useState(false),[wsConnected,setWsConnected]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const selection=useRef(null),convVersion=useRef(0),messageVersion=useRef(0),directoryVersion=useRef(0);
 const active=conversations.find(c=>c.id===activeId);
 const visibleMessages=messages.filter(m=>m.conversationId===activeId);
 const loadConversations=useCallback(async()=>{
  const version=++convVersion.current;
  try{const res=await tenantChatService.listConversations();if(version!==convVersion.current)return;const list=res.data?.conversations||[];setConversations(list);if(!list.some(c=>c.id===selection.current)){selection.current=list[0]?.id||null;messageVersion.current++;setMessages([]);setNextBefore(null);setBefore(null);setActiveId(selection.current)}}
  catch(e){if(version===convVersion.current){setConversations([]);selection.current=null;setActiveId(null);setBefore(null);setMessages([]);setError(messageError(e))}}
  finally{if(version===convVersion.current)setLoading(false)}
 },[]);
 const loadMessages=useCallback(async()=>{
  const version=++messageVersion.current;
  if(!activeId){setMessages([]);setNextBefore(null);return}
  try{const res=await tenantChatService.listMessages(activeId,before?{before}:{});if(version!==messageVersion.current)return;setMessages(res.data?.messages||[]);setNextBefore(res.data?.nextBefore||null)}
  catch(e){if(version===messageVersion.current){setMessages([]);setNextBefore(null);setError(messageError(e))}}
 },[activeId,before]);
 useEffect(()=>{void loadConversations();return()=>{convVersion.current++}},[loadConversations]);
 useEffect(()=>{void loadMessages();return()=>{messageVersion.current++}},[loadMessages]);
 useEffect(()=>connectWorkspaceChanges({onStatus:setWsConnected,onChange:async()=>{await loadConversations();await loadMessages()}}),[loadConversations,loadMessages]);
 const loadDirectory=useCallback(async(after=null)=>{
  const version=++directoryVersion.current;
  try{const res=await tenantChatService.directory({search,...(after?{after}:{})});if(version!==directoryVersion.current)return;setDirectory(old=>after?[...old,...(res.data?.users||[])]:res.data?.users||[]);setNextAfter(res.data?.nextAfter||null)}
  catch(e){if(version===directoryVersion.current){setDirectory([]);setError(messageError(e))}}
 },[search]);
 useEffect(()=>{if(showCreate&&canSend){const t=setTimeout(()=>void loadDirectory(),250);return()=>{clearTimeout(t);directoryVersion.current++}}},[showCreate,canSend,loadDirectory]);
 const select=id=>{if(id===selection.current)return;selection.current=id;messageVersion.current++;setMessages([]);setNextBefore(null);setBefore(null);setText('');setActiveId(id);setError('')};
 const page=cursor=>{messageVersion.current++;setMessages([]);setNextBefore(null);setBefore(cursor)};
 const create=async e=>{e.preventDefault();if(busy||!canSend||!chosen.length)return;setBusy(true);setError('');
  try{const res=await tenantChatService.createConversation({type:kind,name:newName.trim()||null,participantIds:chosen.map(x=>x.id)});setShowCreate(false);setChosen([]);setNewName('');await loadConversations();select(res.data?.conversation?.id)}
  catch(e){setError(messageError(e))}finally{setBusy(false)}
 };
 const send=async e=>{e.preventDefault();if(!active||!text.trim()||busy||!canSend)return;setBusy(true);setError('');
  try{await tenantChatService.sendMessage(active.id,{body:text.trim()});setText('');if(before)page(null);else await loadMessages();await loadConversations()}
  catch(e){setError(messageError(e))}finally{setBusy(false)}
 };
 const mutate=async fn=>{if(busy)return;setBusy(true);setError('');try{await fn();await loadMessages()}catch(e){setError(messageError(e))}finally{setBusy(false)}};
 return <TenantLayout><div className="max-w-6xl space-y-4">
  <div className="flex items-center justify-between gap-3 flex-wrap"><h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2"><MessageSquare className="w-6 h-6 text-indigo-400"/>Team Chat</h1><span className={`px-3 py-1 rounded-full text-xs ${wsConnected?'bg-emerald-500/15 text-emerald-300':'bg-slate-800 text-slate-400'}`}>{wsConnected?'Live refresh connected':'Periodic refresh'}</span></div>
  {error&&<div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{error}</div>}
  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-h-[520px]">
   <aside className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
    {canSend&&<button onClick={()=>setShowCreate(x=>!x)} className="flex gap-2 items-center w-full rounded-lg bg-indigo-600 text-white py-2 px-3 text-sm"><Plus className="w-4 h-4"/>{showCreate?'Close new conversation':'New conversation'}</button>}
    {showCreate&&canSend&&<form onSubmit={create} className="space-y-2 rounded-lg border border-slate-700 p-3">
     <label className="block text-xs text-slate-300">Conversation type<select value={kind} onChange={e=>{setKind(e.target.value);setChosen([])}} className="block w-full bg-slate-950 rounded p-2 text-slate-100"><option value="GROUP">Group</option><option value="DIRECT">Direct</option></select></label>
     <input value={newName} onChange={e=>setNewName(e.target.value)} maxLength={160} placeholder="Conversation name (optional)" className="w-full bg-slate-950 rounded p-2 text-xs text-slate-100"/>
     <label className="block text-xs text-slate-300">Choose participants<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by name" className="block w-full bg-slate-950 rounded p-2 text-slate-100"/></label>
     <div className="max-h-40 overflow-y-auto space-y-1">{directory.map(p=><label key={p.id} className="flex gap-2 text-xs text-slate-200 items-center"><input type="checkbox" checked={chosen.some(c=>c.id===p.id)} onChange={e=>setChosen(old=>e.target.checked?(kind==='DIRECT'?[p]:old.length<49?[...old,p]:old):old.filter(x=>x.id!==p.id))}/>{p.name}</label>)}</div>
     {nextAfter&&<button type="button" onClick={()=>loadDirectory(nextAfter)} className="text-indigo-300 text-xs">More people</button>}
     <div className="text-xs text-slate-400">{chosen.length?chosen.map(p=>p.name).join(', '):'No participants selected'}</div>
     <button disabled={busy||chosen.length===0} className="w-full bg-indigo-600 disabled:opacity-40 text-white px-2 py-1.5 rounded text-xs">Create</button>
    </form>}
    {loading?<div className="text-slate-400 text-xs">Loading…</div>:conversations.length===0?<div className="text-xs text-slate-400">No conversations yet.</div>:conversations.map(c=><button key={c.id} onClick={()=>select(c.id)} className={`w-full text-left p-2.5 rounded-lg text-xs flex items-center justify-between ${c.id===activeId?'bg-indigo-600/20 border border-indigo-500/40 text-slate-100':'bg-slate-950 text-slate-300'}`}><span className="truncate font-medium">{c.displayName||c.name}</span>{c.unreadCount>0&&<span className="rounded-full bg-indigo-600 px-2 py-0.5 text-white">{c.unreadCount}</span>}</button>)}
   </aside>
   <section className="lg:col-span-2 p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-col">
    {!active?<div className="m-auto text-sm text-slate-400">Select a conversation.</div>:<>
     <div className="pb-3 border-b border-slate-800 font-semibold text-slate-100">{active.displayName||active.name}</div>
     <div className="flex gap-3 mt-2 text-xs text-indigo-300">{nextBefore&&<button onClick={()=>page(nextBefore)}>Older messages</button>}{before&&<button onClick={()=>page(null)}>Latest messages</button>}</div>
     <div className="flex-1 py-4 space-y-2 max-h-96 overflow-y-auto">{visibleMessages.length===0?<div className="text-xs text-slate-500">No messages on this page.</div>:visibleMessages.map(m=><article key={m.id} className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs space-y-1"><div className="flex items-center justify-between text-slate-400"><strong className="text-slate-200">{m.sender?.name||'Member'}</strong><div className="flex gap-2 items-center"><span>{new Date(m.createdAt).toLocaleString()}</span><button aria-label="Toggle thumbs up" disabled={busy} onClick={()=>mutate(()=>tenantChatService.toggleReaction(m.id,'👍'))}><Smile className="w-4 h-4"/></button>{canSend&&m.senderId===user?.id&&<button aria-label="Delete own message" disabled={busy} onClick={()=>mutate(()=>tenantChatService.deleteMessage(m.id))}><Trash2 className="w-4 h-4"/></button>}</div></div><p className="text-slate-200 whitespace-pre-wrap break-words">{m.body}</p>{m.reactions?.['👍']?.length>0&&<span className="text-slate-300">👍 {m.reactions['👍'].length}</span>}</article>)}</div>
     {canSend?<form onSubmit={send} className="pt-3 border-t border-slate-800 flex gap-2"><input maxLength={8000} value={text} onChange={e=>setText(e.target.value)} placeholder="Type a message…" className="flex-1 min-w-0 rounded bg-slate-950 border border-slate-700 p-2 text-sm text-slate-100"/><button aria-label="Send message" disabled={busy||!text.trim()} className="bg-indigo-600 disabled:opacity-40 rounded px-4 text-white"><Send className="w-4 h-4"/></button></form>:<p className="text-xs text-slate-400">Read-only access</p>}
    </>}
   </section>
  </div>
 </div></TenantLayout>
}
