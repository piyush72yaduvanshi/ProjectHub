/**
 * Unified 10-Stage Project Lifecycle Workspace (/workspace/projects/:id)
 * Connects: INTAKE -> QUOTATION -> STUDY -> DOCUMENTATION -> DESIGN -> VERIFICATION -> PUBLISHED -> EXECUTION -> QA -> DELIVERED
 */

import { useAuth } from '../../context/AuthContext';
import React, { useState, useEffect, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import TenantLayout from '../../components/tenant/TenantLayout';
import ProjectCopilot from '../../components/tenant/ProjectCopilot';
import {
  tenantProjectsService,
  tenantLifecycleService,
  tenantExecutionService,
  tenantQaService,
} from '../../api/tenantApi';
import DesignWorkspace from '../../components/tenant/DesignWorkspace';
import QualityWorkspace from '../../components/tenant/QualityWorkspace';
import { ArrowRight, CheckCircle2, FileText, ListTodo, PackageCheck } from 'lucide-react';

const STAGES = [
  'INTAKE',
  'QUOTATION',
  'STUDY',
  'DOCUMENTATION',
  'DESIGN',
  'VERIFICATION',
  'PUBLISHED',
  'EXECUTION',
  'QA',
  'DELIVERED',
];

export default function TenantProjectWorkspacePage() {
  const { id } = useParams();
  const [project, setProject] = useState(null);
  const [metrics, setMetrics] = useState({});
  const [tab, setTab] = useState('overview');
  const {user}=useAuth();
  const [cap,setCap]=useState({});
  const [reviewers,setReviewers]=useState([]);
  const [reviewerId,setReviewerId]=useState('');
  const [studyActor,setStudyActor]=useState(null);
  const [moduleErrors,setModuleErrors]=useState([]);
  const [study, setStudy] = useState({ requirementsSummary: '', technicalFeasibility: '', risks: '', timelineEstimate: '' });
  const [doc, setDoc] = useState(null);
  const [docForm, setDocForm] = useState({ title: 'Technical Specification', content: '' });
  const [tasks, setTasks] = useState([]);
  const [taskTitle, setTaskTitle] = useState('');
  const [qa, setQa] = useState({ testCases: [], testRuns: [], defects: [], signoffs: [] });
  const [closureNotes, setClosureNotes] = useState('');
  const [customerAcknowledgement,setCustomerAcknowledgement]=useState(false);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');
    setModuleErrors([]);
    try {
      const pRes=await tenantProjectsService.get(id);
      const c=pRes.data?.capabilities||{};
      setCap(c);
      setProject(pRes.data?.project||null);
      setMetrics(pRes.data?.metrics||{});
      const failures=[];
      const safe=async(label,enabled,fn)=>{if(!enabled)return null;try{return await fn()}catch(e){failures.push(label+': '+(e.message||'Unable to load'));return null;}};
      const [sRes,dRes,tRes,qRes,rRes]=await Promise.all([
        safe('Study',c.canReadStudy,()=>tenantLifecycleService.getStudy(id)),
        safe('Documentation',c.canReadDocs,()=>tenantLifecycleService.getDocuments(id)),
        safe('Tasks',c.canReadTasks,()=>tenantExecutionService.listTasks(id)),
        safe('QA',c.canReadQa,()=>tenantQaService.getOverview(id)),
        safe('Reviewers',c.canRequestReview&&pRes.data?.project?.stage==='VERIFICATION',()=>tenantLifecycleService.listReviewers(id)),
      ]);
      setStudy(prev=>({...prev,requirementsSummary:'',technicalFeasibility:'',risks:'',timelineEstimate:'',...(sRes?.data?.study||{})}));
      setStudyActor(sRes?.data?.history?.find(e=>e.eventType==='STUDY_SAVED')?.actorId||null);
      setDoc(dRes?.data?.document||null);
      setTasks(tRes?.data?.tasks||[]);
      setQa(qRes?.data||{testCases:[],testRuns:[],defects:[],signoffs:[]});
      setReviewers(rRes?.data?.reviewers||[]);
      setModuleErrors(failures);
    } catch (err) {
      setError(err.message || err.response?.data?.message || 'Failed to load project workspace');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const currentStageIdx = STAGES.indexOf(project?.stage || 'INTAKE');
  const nextStage = currentStageIdx >= 0 && currentStageIdx < STAGES.length - 1 ? STAGES[currentStageIdx + 1] : null;

  const handleAdvanceStage = async () => {
    if (!nextStage) return;
    setError('');
    setNotice('');
    try {
      if (nextStage === 'PUBLISHED') {
        await tenantLifecycleService.publishProject(id, 'Published from workspace');
      } else if (nextStage === 'DELIVERED') {
        setTab('delivery');return;
      } else {
        await tenantProjectsService.transition(id, { toStage: nextStage, reason: `Advanced to ${nextStage}` });
      }
      setNotice(`Project advanced to ${nextStage}.`);
      await loadWorkspace();
    } catch (err) {
      setError(err.message || err.response?.data?.message || `Cannot advance to ${nextStage}`);
    }
  };

  return (
    <TenantLayout>
      <div className="space-y-6 max-w-[1440px] mx-auto">
        {moduleErrors.length>0&&<div className="p-3 rounded-lg bg-amber-500/10 text-amber-300 text-sm" role="status">{moduleErrors.join(' • ')}</div>}
        {error && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{error}</div>}
        {notice && <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">{notice}</div>}

        {loading || !project ? (
          <div className="p-8 text-center text-slate-400 text-sm">{loading ? 'Loading workspace...' : 'Project not found.'}</div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-700/70 bg-gradient-to-br from-[#182341] via-slate-900 to-slate-900 p-5 sm:p-7">
              <div>
                <div className="text-xs font-mono text-indigo-400">{project.code}</div>
                <h1 className="text-2xl font-bold text-slate-100">{project.name}</h1>
                <p className="text-xs text-slate-400 mt-1">
                  Stage: <strong>{project.stage}</strong> • Status: <strong>{project.status}</strong> • Task Progress:{' '}
                  <strong>{metrics.progressPercent || 0}%</strong>
                </p>
              </div>
              <Link to={`/workspace/projects/${id}/agile`} className="px-4 py-2 rounded-lg border border-indigo-400/40 text-indigo-200 text-sm">Agile board & AI chat</Link>
              {nextStage && (nextStage==='PUBLISHED'?cap.canPublish:nextStage==='DELIVERED'?cap.canManageDelivery:cap.canTransition) && (
                <button
                  onClick={handleAdvanceStage}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
                >
                  Advance to {nextStage} <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* 10-Stage Stepper */}
            <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2 rounded-2xl bg-slate-900/60 border border-slate-800 p-3">
              {STAGES.map((st, idx) => (
                <div
                  key={st}
                  className={`p-2 rounded-lg text-center text-[10px] font-semibold border ${
                    idx < currentStageIdx
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : idx === currentStageIdx
                        ? 'bg-indigo-600/25 border-indigo-500 text-indigo-200'
                        : 'bg-slate-900/50 border-slate-800 text-slate-500'
                  }`}
                >
                  {st}
                </div>
              ))}
            </div>

            {/* Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-2">
              {[
                ['overview', 'Overview & History'],
                ['copilot', '✦ AI Copilot'],
                ['study', 'Study'],
                ['docs', 'Documentation'],
                ['design', 'Design & Verify'],
                ['tasks', `Tasks (${tasks.length})`],
                ['qa', `QA & Defects (${qa.defects?.length || 0})`],
                ['delivery', 'Delivery'],
                ['verification','Verification'],
              ].filter(([k])=>({overview:true,copilot:true,study:cap.canReadStudy,docs:cap.canReadDocs,design:cap.canReadDesigns,tasks:cap.canReadTasks,qa:cap.canReadQa,delivery:cap.canReadDelivery,verification:cap.canRequestReview&&project.stage==='VERIFICATION'})[k]).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                    tab === key ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === 'copilot' && <ProjectCopilot key={id} projectId={id} onUseDocument={(text)=>{ if(!cap.canManageDocs)return;setDocForm(prev=>({...prev,content:text})); setTab('docs'); }} onUseStudy={(text)=>{if(!cap.canManageStudy)return;setStudy(prev=>({...prev,requirementsSummary:text})); setTab('study');}} />}

            {tab === 'overview' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-200">Stage Transition History</h2>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {project.stageHistory?.map((h) => (
                      <div key={h.id} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                        <div className="text-slate-100 font-medium">
                          {h.fromStage || 'START'} → {h.toStage}
                        </div>
                        <div className="text-slate-500">
                          {h.changedBy?.name} • {new Date(h.changedAt).toLocaleString()} {h.reason ? `• ${h.reason}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-200">Project Comments</h2>
                  <div className="flex gap-2">
                    <input
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      disabled={!cap.canComment} placeholder="Add project comment..."
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                    <button
                      onClick={async () => {
                        if (!cap.canComment||!comment.trim()) return;
                        await tenantProjectsService.addComment(id, comment);
                        setComment('');
                        await loadWorkspace();
                      }}
                      className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs"
                    >
                      Post
                    </button>
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {project.projectEvents?.filter((e) => e.eventType === 'PROJECT_COMMENT').map((c) => (
                      <div key={c.id} className="p-2 rounded bg-slate-950 border border-slate-800 text-xs text-slate-300">
                        <strong>{c.actor?.name}:</strong> {c.metadata?.message || c.description}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'study' && cap.canReadStudy && (
              <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                <h2 className="text-sm font-semibold text-slate-200">Study & Requirement Analysis</h2>
                <textarea
                  rows={3}
                  placeholder="Requirements summary"
                  value={study.requirementsSummary}
                  onChange={(e) => setStudy({ ...study, requirementsSummary: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    placeholder="Technical Feasibility"
                    value={study.technicalFeasibility}
                    onChange={(e) => setStudy({ ...study, technicalFeasibility: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                  <input
                    placeholder="Risks & Dependencies"
                    value={study.risks}
                    onChange={(e) => setStudy({ ...study, risks: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    disabled={!cap.canManageStudy||project.stage!=='STUDY'} onClick={async () => {
                      try{await tenantLifecycleService.saveStudy(id, study);
                      setNotice('Study saved.');
                      await loadWorkspace();}catch(e){setError(e.message||'Study save failed')}
                    }}
                    className="px-4 py-2 rounded-lg bg-slate-800 text-slate-200 text-xs"
                  >
                    Save Study
                  </button>
                  <button
                    disabled={!cap.canApproveStudy||!studyActor||studyActor===user?.id||project.stage!=='STUDY'} onClick={async () => {
                      try{await tenantLifecycleService.approveStudy(id, 'Study approved');
                      setNotice('Study approved.');
                      await loadWorkspace();}catch(e){setError(e.message||'Study approval failed')}
                    }}
                    className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs"
                  >
                    Approve Study
                  </button>
                </div>
              </div>
            )}

            {tab === 'docs' && cap.canReadDocs && (
              <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-4">
                <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-indigo-400" /> Document Versions ({doc?.status || 'NONE'})
                </h2>
                <div className="grid grid-cols-1 gap-2">
                  <input
                    value={docForm.title}
                    onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                  <textarea
                    rows={3}
                    placeholder="Specification content..."
                    value={docForm.content}
                    onChange={(e) => setDocForm({ ...docForm, content: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                  <button
                    disabled={!cap.canManageDocs||['PUBLISHED','LOCKED'].includes(doc?.status)} onClick={async () => {
                      try{await tenantLifecycleService.createDocumentVersion(id, docForm);
                      setNotice('New document version created.');
                      await loadWorkspace();}catch(e){setError(e.message||'Document version failed')}
                    }}
                    className="w-fit px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs"
                  >
                    Create New Version
                  </button>
                </div>
                <div className="space-y-2">
                  {doc?.versions?.map((v) => (
                    <div key={v.id} className="flex items-center justify-between p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                      <div>
                        <strong className="text-slate-100">v{v.versionNumber}</strong> — {v.status} ({v.changeSummary})
                      </div>
                      {cap.canApproveDocs&&v.createdById!==user?.id&&v.versionNumber===doc.currentVersionNumber&&v.status === 'DRAFT' && (
                        <button
                          onClick={async () => {
                            try{await tenantLifecycleService.verifyDocumentVersion(id, v.id, 'APPROVED');
                            await loadWorkspace();}catch(e){setError(e.message||'Verification failed')}
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-600/20 text-emerald-300"
                        >
                          Verify & Approve
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab==='verification'&&cap.canRequestReview&&project.stage==='VERIFICATION'&&(
              <section className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                <h2 className="text-sm font-semibold text-slate-100">Independent final verification</h2>
                <p className="text-xs text-slate-400">Select an eligible reviewer. Approval applies only to the current verified document version.</p>
                <label className="block text-xs text-slate-300">Reviewer
                  <select className="mt-1 w-full rounded bg-slate-950 border border-slate-700 p-2" value={reviewerId} onChange={e=>setReviewerId(e.target.value)}><option value="">Choose a reviewer</option>{reviewers.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select>
                </label>
                <button disabled={!reviewerId||doc?.status!=='VERIFIED'} className="px-4 py-2 rounded bg-indigo-600 text-white text-sm disabled:opacity-50" onClick={async()=>{try{await tenantLifecycleService.requestReview(id,{reviewerId,type:'FINAL_VERIFICATION'});setReviewerId('');setNotice('Verification requested.');await loadWorkspace()}catch(e){setError(e.message||'Review request failed')}}}>Request verification</button>
                {project.reviews?.map(r=><div key={r.id} className="flex justify-between text-xs rounded bg-slate-950 p-3"><span>{r.reviewer?.name} · {r.type}</span><span>{r.status}</span></div>)}
              </section>
            )}
            {tab === 'design' && cap.canReadDesigns && <DesignWorkspace key={id} projectId={id}/>}

            {tab === 'tasks' && cap.canReadTasks && (
              <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-4">
                <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <ListTodo className="w-4 h-4 text-indigo-400" /> Execution Tasks
                </h2>
                <div className="flex gap-2">
                  <input
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="New task title..."
                    className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                  <button
                    onClick={async () => {
                      if (!cap.canManageTasks||!taskTitle.trim()) return;
                      await tenantExecutionService.createTask(id, { title: taskTitle });
                      setTaskTitle('');
                      await loadWorkspace();
                    }}
                    className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs"
                  >
                    Add Task
                  </button>
                </div>
                <div className="space-y-2">
                  {tasks.map((t) => (
                    <div key={t.id} className="flex items-center justify-between p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                      <span className="text-slate-100 font-medium">{t.title}</span>
                      <select
                        value={t.status}
                        disabled={!cap.canManageTasks&&!cap.canUpdateOwnTasks}
                        onChange={async (e) => {
                          await tenantExecutionService.updateTask(t.id, { status: e.target.value });
                          await loadWorkspace();
                        }}
                        className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-200"
                      >
                        {['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'COMPLETED', 'CANCELLED'].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'qa' && cap.canReadQa && <QualityWorkspace key={id} projectId={id}/>}

            {tab === 'delivery' && cap.canReadDelivery && (
              <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <PackageCheck className="w-4 h-4 text-emerald-400" /> Final Delivery & Closure
                </h2>
                <textarea
                  rows={3}
                  placeholder="Handover summary & closure notes..."
                  value={closureNotes}
                  onChange={(e) => setClosureNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                />
                <p className="text-xs text-slate-400">Requires a released plan with current QA/review evidence and no unfinished work.</p>
                <label className="block text-sm text-slate-300"><input type="checkbox" checked={customerAcknowledgement} onChange={e=>setCustomerAcknowledgement(e.target.checked)} className="mr-2"/> Customer acknowledgement received (manually recorded)</label>
                <button
                  onClick={async () => {
                    try{await tenantProjectsService.deliver(id, { closureNotes, customerAcknowledgement });
                    setNotice('Project delivered and closed.');
                    await loadWorkspace();}catch(e){setError(e.message||'Delivery requirements not met')}
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                >
                  <CheckCircle2 className="w-4 h-4" /> Complete Delivery
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </TenantLayout>
  );
}
