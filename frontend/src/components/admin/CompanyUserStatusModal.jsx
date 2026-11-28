/**
 * Company User Account Status Confirmation Modal
 * Reusable confirmation dialog for suspending, deactivating, or reactivating a company user (Super Admin only)
 */

import React, { useState, useEffect } from 'react';
import { adminCompanyService } from '../../api/adminApi';
import {
  PauseCircle,
  UserX,
  RotateCcw,
  AlertTriangle,
  X,
  AlertCircle,
  Loader2,
  ArrowRight,
} from 'lucide-react';

const USER_STATUS_COLORS = {
  ACTIVE: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  INVITED: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  SUSPENDED: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  INACTIVE: 'bg-slate-500/10 text-slate-400 border-slate-500/20',
  DELETED: 'bg-gray-500/10 text-gray-400 border-gray-500/20',
};

function getActionMeta(targetStatus) {
  if (targetStatus === 'SUSPENDED') {
    return {
      title: 'Suspend User Account',
      confirmLabel: 'Suspend User',
      description:
        'Suspending this user marks their account as SUSPENDED and immediately revokes all active refresh sessions. This action is recorded in the platform audit log.',
      tone: 'rose',
      Icon: PauseCircle,
    };
  }
  if (targetStatus === 'INACTIVE') {
    return {
      title: 'Deactivate User Account',
      confirmLabel: 'Deactivate User',
      description:
        'Deactivating this user marks their account as INACTIVE and immediately revokes all active refresh sessions. This action is recorded in the platform audit log.',
      tone: 'amber',
      Icon: UserX,
    };
  }
  return {
    title: 'Reactivate User Account',
    confirmLabel: 'Reactivate User',
    description:
      'Reactivating this user restores their account status to ACTIVE. This action is recorded in the platform audit log.',
    tone: 'emerald',
    Icon: RotateCcw,
  };
}

export default function CompanyUserStatusModal({
  isOpen,
  companyId,
  user = null,
  targetStatus = null,
  onClose,
  onSuccess,
}) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setReason('');
    setSubmitError(null);
  }, [isOpen, user?.id, targetStatus]);

  if (!isOpen || !user || !targetStatus) {
    return null;
  }

  const meta = getActionMeta(targetStatus);
  const { Icon, tone } = meta;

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
      const response = await adminCompanyService.changeUserStatus(
        companyId,
        user.id,
        targetStatus,
        reason
      );

      if (response.success && response.data?.user) {
        setReason('');
        setSubmitError(null);
        onSuccess(response.data.user);
      } else {
        setSubmitError(response.message || 'Failed to update user account status');
      }
    } catch (err) {
      setSubmitError(
        typeof err === 'string'
          ? err
          : err?.message || 'Unable to update user status. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const iconWrapperClass =
    tone === 'rose'
      ? 'bg-rose-500/10 border-rose-500/20 text-rose-400'
      : tone === 'amber'
        ? 'bg-amber-500/10 border-amber-500/20 text-amber-400'
        : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400';

  const confirmBtnClass =
    tone === 'rose'
      ? 'bg-rose-600 hover:bg-rose-500 text-white'
      : tone === 'amber'
        ? 'bg-amber-600 hover:bg-amber-500 text-white'
        : 'bg-emerald-600 hover:bg-emerald-500 text-white';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="company-user-status-modal-title"
    >
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-lg border flex items-center justify-center ${iconWrapperClass}`}
            >
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="company-user-status-modal-title"
                className="text-lg font-semibold text-slate-100"
              >
                {meta.title}
              </h2>
              <p className="text-xs text-slate-400">
                {user.name} ({user.email})
              </p>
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

            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500 mb-1">Current Status</p>
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium border ${
                    USER_STATUS_COLORS[user.status] ||
                    'bg-slate-500/10 text-slate-400 border-slate-500/20'
                  }`}
                >
                  {user.status}
                </span>
              </div>

              <ArrowRight className="w-4 h-4 text-slate-500 flex-shrink-0" />

              <div className="text-right">
                <p className="text-xs text-slate-500 mb-1">New Status</p>
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium border ${
                    USER_STATUS_COLORS[targetStatus]
                  }`}
                >
                  {targetStatus}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2.5 text-xs text-slate-300 bg-slate-800/40 border border-slate-800 rounded-lg p-3 leading-relaxed">
              <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
              <p>{meta.description}</p>
            </div>

            <div>
              <label
                htmlFor="user-status-reason"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Reason <span className="text-slate-500">(optional)</span>
              </label>
              <textarea
                id="user-status-reason"
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={submitting}
                placeholder="Enter reason for audit log..."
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
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${confirmBtnClass}`}
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Updating...</span>
                </>
              ) : (
                <span>{meta.confirmLabel}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
