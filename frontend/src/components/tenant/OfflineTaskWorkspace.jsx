import React,{useState} from 'react';
import {tenantWorkspaceService as api} from '../../api/tenantApi';
import {MAX_PACKET_BYTES,encryptPacket,decryptPacket,assertContext,syncDisposition} from '../../lib/offline-packet.mjs';
const btn='rounded-lg bg-indigo-600 px-4 py-2 text-sm text-white disabled:opacity-40';
const input='block w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-slate-100';
const context=(data,id)=>data.offlineContext&&({...data.offlineContext,projectId:id,origin:window.location.origin});
const eligible=(data,t)=>t&&data.offlineContext&&(data.capabilities.canManageTasks||(data.capabilities.canUpdateOwnTasks&&t.assignedToId===data.offlineContext.actorId))&&!data.sprints.some(s=>s.id===t.sprintId&&s.status==='COMPLETED');
function disposition(draft,data){const live=data.tasks.find(t=>t.id===draft.id);return syncDisposition(draft,eligible(data,live)?live:null)}
export default function OfflineTaskWorkspace({projectId,data,onSynced}){
 const [selected,setSelected]=useState([]),[exportPass,setExportPass]=useState(''),[importPass,setImportPass]=useState(''),[file,setFile]=useState(null),[packet,setPacket]=useState(null),[results,setResults]=useState({}),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const candidates=data.tasks.filter(t=>eligible(data,t));
 async function perform(fn){if(busy)return;setBusy(true);setMessage('');try{await fn()}catch(e){setMessage(e.message||'Operation failed')}finally{setBusy(false)}}
 async function exportWork(){await perform(async()=>{
  const fresh=(await api.get(projectId)).data,ctx=context(fresh,projectId);
  if(!ctx)throw Error('Offline task access is no longer available');
  const tasks=fresh.tasks.filter(t=>selected.includes(t.id)&&eligible(fresh,t)).map(t=>({id:t.id,title:t.title,baseStatus:t.status,desiredStatus:t.status,updatedAt:new Date(t.updatedAt).toISOString()}));
  if(tasks.length!==selected.length)throw Error('Task access changed. Refresh the selection.');
  const encrypted=await encryptPacket({version:1,...ctx,createdAt:new Date().toISOString(),tasks},exportPass);
  const url=URL.createObjectURL(new Blob([encrypted],{type:'application/octet-stream'}));
  try{const a=document.createElement('a');a.href=url;a.download='projecthub-work.phwork';a.click()}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);setExportPass('')}
  setMessage('Encrypted export prepared. Keep the passphrase separate from the file.');
 })}
 async function inspect(){setPacket(null);setResults({});await perform(async()=>{
  if(!file||file.size>MAX_PACKET_BYTES)throw Error('Choose a valid encrypted work packet');
  try{
   const draft=await decryptPacket(await file.text(),importPass),fresh=(await api.get(projectId)).data;
   assertContext(draft,context(fresh,projectId));setPacket(draft);
   setResults(Object.fromEntries(draft.tasks.map(t=>[t.id,disposition(t,fresh)])));
  }finally{setImportPass('')}
 })}
 async function sync(){await perform(async()=>{
  const fresh=(await api.get(projectId)).data;assertContext(packet,context(fresh,projectId));
  const next={};
  for(const draft of packet.tasks){
   const state=disposition(draft,fresh);next[draft.id]=state;
   if(state==='READY'){try{await api.updateTask(projectId,draft.id,{status:draft.desiredStatus,expectedUpdatedAt:draft.updatedAt});next[draft.id]='APPLIED'}catch{next[draft.id]='NOT_APPLIED — refresh before retrying'}}
   setResults({...next});
  }
  setMessage('Sync attempt finished. Review each result; conflicts are never overwritten.');
  await onSynced();
 })}
 return <section className="space-y-5 rounded-xl border border-slate-800 bg-slate-900 p-5">
  <h2 className="text-lg font-semibold text-white">Encrypted offline task work</h2>
  <p className="text-sm text-slate-400">Export up to 20 editable tasks to an encrypted file. Open the file in the desktop launcher, edit task statuses offline, then import it after signing in. Packets expire after seven days. Changes are re-authorized online; conflicts require a fresh export. Do not use your account password.</p>
  <div className="grid gap-5 lg:grid-cols-2">
   <div className="space-y-3">
    <h3 className="font-medium text-white">Export authorized tasks ({selected.length}/20)</h3>
    <div className="max-h-64 overflow-auto rounded border border-slate-700 p-2 space-y-2">{candidates.map(t=><label key={t.id} className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" disabled={busy||(!selected.includes(t.id)&&selected.length>=20)} checked={selected.includes(t.id)} onChange={e=>setSelected(s=>e.target.checked?[...s,t.id]:s.filter(id=>id!==t.id))}/>{t.title} · {t.status}</label>)}{!candidates.length&&<p className="text-sm text-slate-400">No editable tasks.</p>}</div>
    <label className="text-sm text-slate-300">Separate export passphrase<input className={input} type="password" autoComplete="new-password" maxLength={256} value={exportPass} disabled={busy} onChange={e=>setExportPass(e.target.value)}/></label>
    <button className={btn} disabled={busy||!selected.length||exportPass.length<12} onClick={exportWork}>Export encrypted work</button>
   </div>
   <div className="space-y-3">
    <h3 className="font-medium text-white">Review offline changes</h3>
    <label className="text-sm text-slate-300">Encrypted work file<input className={input} type="file" accept=".phwork" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]||null);setPacket(null);setResults({})}}/></label>
    <label className="text-sm text-slate-300">Import passphrase<input className={input} type="password" autoComplete="off" maxLength={256} value={importPass} disabled={busy} onChange={e=>setImportPass(e.target.value)}/></label>
    <button className={btn} disabled={busy||!file||importPass.length<12} onClick={inspect}>Review encrypted work</button>
    {packet&&<div className="space-y-3"><ul className="space-y-2">{packet.tasks.map(t=><li key={t.id} className="rounded border border-slate-700 p-2 text-sm text-slate-300">{t.title} · {t.baseStatus} → {t.desiredStatus}<div className="font-medium text-indigo-300">{results[t.id]}</div></li>)}</ul><button className={btn} disabled={busy||!Object.values(results).includes('READY')} onClick={sync}>Sync ready changes</button><button disabled={busy} className="ml-3 text-sm text-slate-400" onClick={()=>{setPacket(null);setResults({});setImportPass('')}}>Close packet</button></div>}
   </div>
  </div>
  {message&&<p role="status" className="text-sm text-slate-300">{message}</p>}
 </section>
}
