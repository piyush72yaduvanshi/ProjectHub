/**
 * Company Archive & Restore Modal
 * Reusable confirmation dialog for archiving ACTIVE companies and restoring ARCHIVED companies (Super Admin only)
 */

import React, { useState, useEffect } from 'react';
import { adminCompanyService } from '../../api/adminApi';
import {
  Archive,
  ArchiveRestore,
  AlertTriangle,
  X,
  AlertCircle,
  Loader2,
  ArrowRight,
} from 'lucide-react';

const STATUS_BADGE_COLORS = {
  PENDING: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  ACTIVE: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  SUSPENDED: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  TRIAL: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  ARCHIVED: 'bg-slate-500/10 text-slate-400 border-slate-500/20',
  CANCELLED: 'bg-gray-500/10 text-gray-400 border-gray-500/20',
};

export default function CompanyArchiveModal({
  isOpen,
  mode = 'archive',
  company = null,
  onClose,
  onSuccess,
}) {
  const isRestore = mode === 'restore';
  const targetStatus = isRestore ? 'ACTIVE' : 'ARCHIVED';

  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setReason('');
    setSubmitError(null);
  }, [isOpen, mode, company?.id]);

  if (!isOpen || !company) {
    return null;
  }

  const handleClose = () => {
    if (submitting) return;
    setReason('');
    setSubmitError(null);
    onClose();
  };

  const handleConfirm = async (e) => {
    e.preventDefault();
    if (submitting) return;

    if (reason.trim().length > 500) {
      setSubmitError('Reason must not exceed 500 characters');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    try {
      const response = isRestore
        ? await adminCompanyService.restore(company.id, reason)
        : await adminCompanyService.archive(company.id, reason);

      if (response.success && response.data?.company) {
        setReason('');
        setSubmitError(null);
        onSuccess(response.data.company, mode);
      } else {
        setSubmitError(
          response.message || `Failed to ${isRestore ? 'restore' : 'archive'} company`
        );
      }
    } catch (err) {
      setSubmitError(
        typeof err === 'string'
          ? err
          : err?.message ||
              `Unable to ${isRestore ? 'restore' : 'archive'} company. Please try again.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="company-archive-modal-title"
    >
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-lg border flex items-center justify-center ${
                isRestore
                  ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                  : 'bg-amber-500/10 border-amber-500/20 text-amber-400'
              }`}
            >
              {isRestore ? (
                <ArchiveRestore className="w-5 h-5" />
              ) : (
                <Archive className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2
                id="company-archive-modal-title"
                className="text-lg font-semibold text-slate-100"
              >
                {isRestore ? 'Restore Company' : 'Archive Company'}
              </h2>
              <p className="text-xs text-slate-400">{company.name}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleConfirm}>
          <div className="p-6 space-y-4">
            {submitError && (
              <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-3.5 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-rose-300">{submitError}</p>
              </div>
            )}

            {/* Status transition preview */}
            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500 mb-1">Current Status</p>
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium border ${
                    STATUS_BADGE_COLORS[company.status] ||
                    'bg-slate-500/10 text-slate-400 border-slate-500/20'
                  }`}
                >
                  {company.status}
                </span>
              </div>

              <ArrowRight className="w-4 h-4 text-slate-500 flex-shrink-0" />

              <div className="text-right">
                <p className="text-xs text-slate-500 mb-1">New Status</p>
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium border ${
                    STATUS_BADGE_COLORS[targetStatus]
                  }`}
                >
                  {targetStatus}
                </span>
              </div>
            </div>

            {/* Consequences / Warning */}
            <div className="flex items-start gap-2.5 text-xs text-slate-300 bg-slate-800/40 border border-slate-800 rounded-lg p-3.5 leading-relaxed">
              <AlertTriangle
                className={`w-4 h-4 flex-shrink-0 mt-0.5 ${
                  isRestore ? 'text-emerald-400' : 'text-amber-400'
                }`}
              />
              {isRestore ? (
                <p>
                  Restoring this company returns its status to <strong>ACTIVE</strong>.
                  Existing subscriptions, invoices, and project states will remain untouched
                  and will not be reactivated automatically.
                </p>
              ) : (
                <p>
                  Archiving sets the company status to <strong>ARCHIVED</strong> while
                  preserving all historical records. Archival is blocked if the company
                  still has active/trialing subscriptions or ongoing projects.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="archive-reason"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Reason <span className="text-slate-500">(optional)</span>
              </label>
              <textarea
                id="archive-reason"
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={submitting}
                placeholder={`Enter reason for ${isRestore ? 'restoring' : 'archiving'}...`}
                className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-50 resize-none"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-slate-800 bg-slate-900/80 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                isRestore
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-amber-600 hover:bg-amber-500 text-white'
              }`}
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isRestore ? 'Restoring...' : 'Archiving...'}</span>
                </>
              ) : (
                <span>{isRestore ? 'Restore Company' : 'Archive Company'}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
