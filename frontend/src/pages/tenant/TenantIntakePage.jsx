/**
 * Tenant Clients & Intake Requests (/workspace/intake)
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {useAuth} from '../../context/AuthContext';
import TenantLayout from '../../components/tenant/TenantLayout';
import { tenantIntakeService } from '../../api/tenantApi';
import { Inbox, Plus, CheckCircle2, XCircle, ArrowRight } from 'lucide-react';

export default function TenantIntakePage() {
  const navigate = useNavigate();
  const {hasPermission}=useAuth();
  const [activityForm,setActivityForm]=useState(null),[saving,setSaving]=useState(false);
  const [clients, setClients] = useState([]);
  const [intakes, setIntakes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [clientForm, setClientForm] = useState({ name: '', email: '', industry: '' });
  const [intakeForm, setIntakeForm] = useState({ title: '', description: '', clientId: '', estimatedValue: '' });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [cRes, iRes] = await Promise.all([
        tenantIntakeService.listClients(),
        tenantIntakeService.list(),
      ]);
      setClients(cRes.data?.clients || []);
      setIntakes(iRes.data?.intakes || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load intake data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateClient = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await tenantIntakeService.createClient(clientForm);
      setClientForm({ name: '', email: '', industry: '' });
      setNotice('Client added.');
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add client');
    }
  };

  const handleCreateIntake = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await tenantIntakeService.create({
        ...intakeForm,
        estimatedValue: intakeForm.estimatedValue ? Number(intakeForm.estimatedValue) : undefined,
      });
      setIntakeForm({ title: '', description: '', clientId: '', estimatedValue: '' });
      setNotice('Intake request submitted.');
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create intake');
    }
  };

  const handleReview = async (id, status) => {
    setError('');
    try {
      await tenantIntakeService.review(id, { status });
      setNotice(`Intake marked ${status}.`);
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Review failed');
    }
  };

  const handleConvert = async (id) => {
    setError('');
    try {
      const res = await tenantIntakeService.convert(id);
      const projectId = res.data?.project?.id;
      if (projectId) navigate(`/workspace/projects/${projectId}`);
      else await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Conversion failed');
    }
  };

  const submitActivity=async e=>{
    e.preventDefault();setSaving(true);setError('');
    try{const {id,activityAt,...body}=activityForm;await tenantIntakeService.activity(id,{...body,...(activityAt?{activityAt:new Date(activityAt).toISOString()}:{})});setActivityForm(null);setNotice('Lead activity recorded.');await loadAll()}
    catch(err){setError(err?.message||'Unable to record activity')}finally{setSaving(false)}
  };
  return (
    <TenantLayout>
      <div className="space-y-6 max-w-6xl">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <Inbox className="w-6 h-6 text-indigo-400" />
            Project Intake & Clients
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Capture client requests, review feasibility, and convert approved intakes into projects.
          </p>
        </div>

        {error && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{error}</div>}
        {notice && <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">{notice}</div>}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form onSubmit={handleCreateClient} className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
            <h2 className="text-sm font-semibold text-slate-200">Add Client</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                required
                placeholder="Client Name"
                value={clientForm.name}
                onChange={(e) => setClientForm({ ...clientForm, name: e.target.value })}
                className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
              />
              <input
                type="email"
                placeholder="Email"
                value={clientForm.email}
                onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })}
                className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
              />
              <input
                placeholder="Industry"
                value={clientForm.industry}
                onChange={(e) => setClientForm({ ...clientForm, industry: e.target.value })}
                className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
              />
            </div>
            <button type="submit" className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium">
              <Plus className="w-3.5 h-3.5" /> Save Client
            </button>
          </form>

          <form onSubmit={handleCreateIntake} className="p-5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
            <h2 className="text-sm font-semibold text-slate-200">New Project Intake Request</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                required
                placeholder="Request Title"
                value={intakeForm.title}
                onChange={(e) => setIntakeForm({ ...intakeForm, title: e.target.value })}
                className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
              />
              <select
                value={intakeForm.clientId}
                onChange={(e) => setIntakeForm({ ...intakeForm, clientId: e.target.value })}
                className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
              >
                <option value="">Select Client (Optional)</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <input
              placeholder="Scope / Requirements summary"
              value={intakeForm.description}
              onChange={(e) => setIntakeForm({ ...intakeForm, description: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
            />
            <button type="submit" className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium">
              <Plus className="w-3.5 h-3.5" /> Submit Intake
            </button>
          </form>
        </div>

        <div className="bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Loading intakes...</div>
          ) : intakes.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">No intake requests yet.</div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-900/80 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-medium">Request</th>
                  <th className="px-4 py-3 font-medium">Client</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {intakes.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-100">{item.title}</div>
                      <div className="text-xs text-slate-500">{item.description}</div>
                      <details className="mt-2 text-xs text-slate-300"><summary className="cursor-pointer text-indigo-300">Recent activity</summary>{item.activities?.length?item.activities.map(a=><p key={a.id} className="mt-2">{a.activityType} · {a.subject||'Activity'} · {new Date(a.activityAt).toLocaleString()}</p>):<p className="mt-2">No activity yet.</p>}</details>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{item.client?.name || '-'}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full text-xs bg-slate-800 text-slate-200">{item.status}</span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {hasPermission('intake.manage')&&<button onClick={()=>setActivityForm({id:item.id,activityType:'FOLLOW_UP',subject:'',notes:'',activityAt:''})} className="px-2 py-1 text-xs rounded border border-indigo-400/40 text-indigo-200">Add activity</button>}
                      {item.status === 'NEW' && (
                        <>
                          <button
                            onClick={() => handleReview(item.id, 'QUALIFIED')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600/20 text-emerald-300 text-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button
                            onClick={() => handleReview(item.id, 'LOST')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-600/20 text-red-300 text-xs"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </>
                      )}
                      {['QUALIFIED', 'PROPOSAL', 'WON'].includes(item.status) && (
                        <button
                          onClick={() => handleConvert(item.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-600 text-white text-xs"
                        >
                          Convert to Project <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {activityForm&&<form onSubmit={submitActivity} className="bg-slate-900 border border-indigo-500/40 rounded-xl p-4 space-y-3"><h2 className="font-semibold text-slate-100">Record lead activity</h2><label className="block text-xs text-slate-400">Type<select className="block w-full bg-slate-950 border border-slate-700 p-2 rounded" value={activityForm.activityType} onChange={e=>setActivityForm({...activityForm,activityType:e.target.value})}>{['FOLLOW_UP','NOTE','CALL','EMAIL','MEETING'].map(t=><option key={t}>{t}</option>)}</select></label><label className="block text-xs text-slate-400">Subject<input required minLength={2} maxLength={160} className="block w-full bg-slate-950 border border-slate-700 p-2 rounded" value={activityForm.subject} onChange={e=>setActivityForm({...activityForm,subject:e.target.value})}/></label><label className="block text-xs text-slate-400">Date and time<input type="datetime-local" required={activityForm.activityType==='FOLLOW_UP'} className="block w-full bg-slate-950 border border-slate-700 p-2 rounded" value={activityForm.activityAt} onChange={e=>setActivityForm({...activityForm,activityAt:e.target.value})}/></label><label className="block text-xs text-slate-400">Notes<textarea className="block w-full bg-slate-950 border border-slate-700 p-2 rounded" maxLength={2000} value={activityForm.notes} onChange={e=>setActivityForm({...activityForm,notes:e.target.value})}/></label><div className="flex gap-3"><button disabled={saving} className="rounded bg-indigo-600 px-4 py-2 text-white text-sm">Save activity</button><button type="button" onClick={()=>setActivityForm(null)} className="text-sm text-slate-300">Cancel</button></div></form>}
      </div>
    </TenantLayout>
  );
}
