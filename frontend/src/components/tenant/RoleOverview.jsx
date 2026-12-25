import React from 'react';
import {Link} from 'react-router-dom';
import {ArrowUpRight,BriefcaseBusiness,ClipboardCheck,FileText,FolderKanban,Palette,Timer,Users,Wallet} from 'lucide-react';
const groups=[
 ['projects','Project portfolio',FolderKanban],['tasks','Visible work',ClipboardCheck],['myTasks','My assigned work',Timer],
 ['testCases','QA test cases',ClipboardCheck],['defects','Defect triage',ClipboardCheck],['designs','Design reviews',Palette],
 ['documents','Documentation',FileText],['leads','Sales pipeline',BriefcaseBusiness],['quotations','Quotations',Wallet],['users','Company users',Users]
];
const label=value=>value.replaceAll('_',' ').toLowerCase().replace(/^./,x=>x.toUpperCase());
const sum=values=>Object.values(values).reduce((total,n)=>total+n,0);
const statusColor=value=>['COMPLETED','APPROVED','WON','CONVERTED','PASSED','ACTIVE','VERIFIED','PUBLISHED','CLOSED'].includes(value)?'bg-emerald-400':['BLOCKED','FAILED','LOST','REJECTED','CANCELLED'].includes(value)?'bg-rose-400':'bg-indigo-400';
export default function RoleOverview({summary}){
 const data=summary?.groups||{};
 const visible=groups.filter(([key])=>Object.hasOwn(data,key));
 return <section aria-label="Role dashboard" className="space-y-4">
  <div className="flex flex-wrap justify-between gap-2 items-end"><div><h2 className="text-xl font-semibold text-slate-100">Your work at a glance</h2><p className="text-xs text-slate-400 mt-1">Live totals for records permitted by your current roles.</p></div>{typeof data.overdue==='number'&&<span className="text-sm px-3 py-1.5 rounded-md border border-amber-500/30 text-amber-200">{data.overdue} overdue work items</span>}</div>
  <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{visible.map(([key,title,Icon])=>{
   const values=data[key],total=sum(values),entries=Object.entries(values).sort(([a],[b])=>a.localeCompare(b));
   return <article data-testid={'role-metric-'+key} key={key} className="rounded-xl bg-[#121e32] p-4 border border-slate-700/70 min-w-0">
    <div className="flex items-start gap-3"><span className="rounded-lg p-2 bg-indigo-500/15 text-indigo-300"><Icon size={18}/></span><div className="flex-1"><h3 className="text-sm text-slate-300">{title}</h3><p className="text-2xl font-bold tabular-nums mt-1 text-white">{total}</p></div></div>
    {total>0?<><div aria-hidden="true" className="h-2 mt-4 overflow-hidden flex rounded-full bg-slate-800">{entries.map(([status,n])=><span key={status} className={statusColor(status)} style={{width:(n/total*100)+'%'}}/>)}</div><dl className="grid grid-cols-2 gap-2 mt-3">{entries.map(([status,n])=><div key={status} className="flex flex-wrap justify-between gap-1 text-xs"><dt className="text-slate-400">{label(status)}</dt><dd className="text-slate-200 tabular-nums">{n}</dd></div>)}</dl></>:<p className="mt-3 text-xs text-slate-400">No records yet.</p>}
   </article>;
  })}{typeof data.teams==='number'&&<article className="border border-slate-700 rounded-xl p-4 bg-[#121e32]"><h3 className="text-sm text-slate-300">Active teams</h3><p className="text-2xl font-bold text-white tabular-nums mt-2">{data.teams}</p></article>}</div>
  {Array.isArray(data.ledger)&&<div className="rounded-xl border border-slate-800 bg-slate-900 p-4"><h3 className="font-semibold text-slate-100">Project finance</h3><div className="grid sm:grid-cols-3 gap-2 mt-3">{data.ledger.map(item=><div key={item.currency+item.kind} className="border border-slate-700 rounded-lg p-3"><p className="text-xs text-slate-400">{label(item.kind)} · {item.currency}</p><p className="font-semibold text-lg">{item.currency} {item._sum.amount}</p></div>)}</div><Link className="mt-3 block text-indigo-300 text-sm" to="/workspace/finance">Open project ledger</Link></div>}
  {Array.isArray(data.nextTasks)&&<div className="rounded-xl bg-slate-900 border border-slate-800 p-4"><h3 className="font-semibold text-slate-100 mb-3">My next work items</h3>{data.nextTasks.length?data.nextTasks.map(task=><Link key={task.id} to={'/workspace/projects/'+task.project.id+'/agile'} className="flex gap-3 items-start px-2 py-3 border-b border-slate-800 last:border-0 hover:bg-slate-800 rounded"><div className="min-w-0 flex-1"><p className="text-sm text-slate-100 break-words">{task.title}</p><p className="text-xs text-slate-400">{task.project.name} · {label(task.status)} · {task.dueDate?new Date(task.dueDate).toLocaleDateString():'No deadline'}</p></div><ArrowUpRight size={17} className="text-indigo-400 shrink-0"/></Link>):<p className="text-xs text-slate-400">No assigned open work.</p>}</div>}
  {Array.isArray(data.leadFollowups)&&<div className="rounded-xl bg-slate-900 border border-slate-800 p-4"><div className="flex items-center justify-between"><h3 className="font-semibold text-slate-100">Upcoming lead follow-ups</h3><Link to="/workspace/intake" className="text-indigo-300 text-xs">Open pipeline</Link></div>{data.leadFollowups.length?data.leadFollowups.map(item=><div key={item.id} className="py-3 border-b border-slate-800 last:border-0"><p className="text-sm text-slate-200">{item.subject||'Follow-up'} · {item.lead.title}</p><p className="text-xs text-slate-400">{new Date(item.activityAt).toLocaleString()}</p></div>):<p className="text-xs text-slate-400 mt-3">No upcoming follow-ups.</p>}</div>}
  {!visible.length&&typeof data.teams!=='number'&&<p className="text-sm text-slate-400">Your current role has no metric-bearing modules. Contact your company administrator to request relevant access.</p>}
 </section>
}
