/**
 * Unified 10-Stage Project Lifecycle Workspace (/workspace/projects/:id)
 * Connects: INTAKE -> QUOTATION -> STUDY -> DOCUMENTATION -> DESIGN -> VERIFICATION -> PUBLISHED -> EXECUTION -> QA -> DELIVERED
 */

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
import { ArrowRight, CheckCircle2, FileText, Palette, ShieldCheck, ListTodo, Bug, PackageCheck } from 'lucide-react';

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
  const [study, setStudy] = useState({ requirementsSummary: '', technicalFeasibility: '', risks: '', timelineEstimate: '' });
  const [doc, setDoc] = useState(null);
  const [docForm, setDocForm] = useState({ title: 'Technical Specification', content: '' });
  const [designs, setDesigns] = useState([]);
  const [designName, setDesignName] = useState('');
  const [tasks, setTasks] = useState([]);
  const [taskTitle, setTaskTitle] = useState('');
  const [qa, setQa] = useState({ testCases: [], testRuns: [], defects: [], signoffs: [] });
  const [tcTitle, setTcTitle] = useState('');
  const [defectTitle, setDefectTitle] = useState('');
  const [closureNotes, setClosureNotes] = useState('');
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [pRes, sRes, dRes, desRes, tRes, qRes] = await Promise.all([
        tenantProjectsService.get(id),
        tenantLifecycleService.getStudy(id),
        tenantLifecycleService.getDocuments(id),
        tenantLifecycleService.listDesigns(id),
        tenantExecutionService.listTasks(id),
        tenantQaService.getOverview(id),
      ]);
      setProject(pRes.data?.project || null);
      setMetrics(pRes.data?.metrics || {});
      if (sRes.data?.study) setStudy((prev) => ({ ...prev, ...sRes.data.study }));
      setDoc(dRes.data?.document || null);
      setDesigns(desRes.data?.designs || []);
      setTasks(tRes.data?.tasks || []);
      setQa(qRes.data || { testCases: [], testRuns: [], defects: [], signoffs: [] });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load project workspace');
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
        await tenantProjectsService.deliver(id, { closureNotes, customerAcknowledgement: true });
      } else {
        await tenantProjectsService.transition(id, { toStage: nextStage, reason: `Advanced to ${nextStage}` });
      }
      setNotice(`Project advanced to ${nextStage}.`);
      await loadWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || `Cannot advance to ${nextStage}`);
    }
  };

  return (
    <TenantLayout>
      <div className="space-y-6 max-w-[1440px] mx-auto">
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
              {nextStage && (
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
              ].map(([key, label]) => (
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

            {tab === 'copilot' && <ProjectCopilot key={id} projectId={id} onUseDocument={(text)=>{ setDocForm(prev=>({...prev,content:text})); setTab('docs'); }} onUseStudy={(text)=>{setStudy(prev=>({...prev,requirementsSummary:text})); setTab('study');}} />}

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
                      placeholder="Add project comment..."
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                    <button
                      onClick={async () => {
                        if (!comment.trim()) return;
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

            {tab === 'study' && (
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
                    onClick={async () => {
                      await tenantLifecycleService.saveStudy(id, study);
                      setNotice('Study saved.');
                      await loadWorkspace();
                    }}
                    className="px-4 py-2 rounded-lg bg-slate-800 text-slate-200 text-xs"
                  >
                    Save Study
                  </button>
                  <button
                    onClick={async () => {
                      await tenantLifecycleService.approveStudy(id, 'Study approved');
                      setNotice('Study approved.');
                      await loadWorkspace();
                    }}
                    className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs"
                  >
                    Approve Study
                  </button>
                </div>
              </div>
            )}

            {tab === 'docs' && (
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
                    onClick={async () => {
                      await tenantLifecycleService.createDocumentVersion(id, docForm);
                      setNotice('New document version created.');
                      await loadWorkspace();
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
                      {v.status === 'DRAFT' && (
                        <button
                          onClick={async () => {
                            await tenantLifecycleService.verifyDocumentVersion(id, v.id, 'APPROVED');
                            await loadWorkspace();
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

            {tab === 'design' && (
              <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-4">
                <div className="flex flex-wrap gap-2 justify-between items-center">
                  <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <Palette className="w-4 h-4 text-indigo-400" /> Designs & Verification
                  </h2>
                  <button
                    onClick={async () => {
                      const rev = await tenantLifecycleService.requestReview(id, { reason: 'Verification sign-off' });
                      await tenantLifecycleService.decideReview(rev.data.review.id, { status: 'APPROVED' });
                      setNotice('Verification review approved.');
                      await loadWorkspace();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> Record Verification Approval
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    value={designName}
                    onChange={(e) => setDesignName(e.target.value)}
                    placeholder="Design title (e.g., System Architecture)"
                    className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                  <button
                    onClick={async () => {
                      if (!designName.trim()) return;
                      await tenantLifecycleService.createDesign(id, { name: designName });
                      setDesignName('');
                      await loadWorkspace();
                    }}
                    className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs"
                  >
                    Add Design
                  </button>
                </div>
                <div className="space-y-2">
                  {designs.map((d) => (
                    <div key={d.id} className="flex items-center justify-between p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                      <div>
                        <strong className="text-slate-100">{d.name}</strong> — {d.status}
                      </div>
                      {d.status !== 'APPROVED' && (
                        <button
                          onClick={async () => {
                            await tenantLifecycleService.reviewDesign(d.id, { status: 'APPROVED', comment: 'Approved' });
                            await loadWorkspace();
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-600/20 text-emerald-300"
                        >
                          Approve Design
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'tasks' && (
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
                      if (!taskTitle.trim()) return;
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

            {tab === 'qa' && (
              <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-4">
                <div className="flex justify-between items-center">
                  <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <Bug className="w-4 h-4 text-indigo-400" /> QA Test Cases & Defects
                  </h2>
                  <button
                    onClick={async () => {
                      await tenantQaService.signoff(id, { status: 'APPROVED', comments: 'QA verified' });
                      setNotice('QA Signoff approved.');
                      await loadWorkspace();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs"
                  >
                    Approve QA Signoff
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex gap-2">
                    <input
                      value={tcTitle}
                      onChange={(e) => setTcTitle(e.target.value)}
                      placeholder="New test case..."
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                    <button
                      onClick={async () => {
                        if (!tcTitle.trim()) return;
                        await tenantQaService.createTestCase(id, { title: tcTitle });
                        setTcTitle('');
                        await loadWorkspace();
                      }}
                      className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs"
                    >
                      Add TC
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={defectTitle}
                      onChange={(e) => setDefectTitle(e.target.value)}
                      placeholder="Report defect..."
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                    />
                    <button
                      onClick={async () => {
                        if (!defectTitle.trim()) return;
                        await tenantQaService.createDefect(id, { title: defectTitle });
                        setDefectTitle('');
                        await loadWorkspace();
                      }}
                      className="px-3 py-2 rounded-lg bg-red-600 text-white text-xs"
                    >
                      Report Bug
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  {qa.defects?.map((d) => (
                    <div key={d.id} className="flex items-center justify-between p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                      <span className="text-slate-100">{d.title} ({d.severity})</span>
                      <select
                        value={d.status}
                        onChange={async (e) => {
                          await tenantQaService.updateDefect(d.id, { status: e.target.value });
                          await loadWorkspace();
                        }}
                        className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-200"
                      >
                        {['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'FIXED', 'READY_FOR_RETEST', 'VERIFIED', 'REOPENED', 'CLOSED'].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'delivery' && (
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
                <button
                  onClick={async () => {
                    await tenantProjectsService.deliver(id, { closureNotes, customerAcknowledgement: true });
                    setNotice('Project delivered and closed.');
                    await loadWorkspace();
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
