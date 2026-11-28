/**
 * Company User Role Assignment Modal
 * Assign or update tenant-scoped roles for a company user (Super Admin only)
 */

import React, { useState, useEffect } from 'react';
import { adminCompanyService } from '../../api/adminApi';
import {
  Shield,
  X,
  AlertCircle,
  Loader2,
  Check,
  AlertTriangle,
} from 'lucide-react';

export default function CompanyUserRoleModal({
  isOpen,
  companyId,
  user = null,
  availableRoles = [],
  onClose,
  onSuccess,
}) {
  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  useEffect(() => {
    if (!isOpen || !user) return;
    setSelectedRoleIds((user.roles || []).map((r) => r.id));
    setReason('');
    setConfirming(false);
    setSubmitError(null);
  }, [isOpen, user?.id]);

  if (!isOpen || !user) {
    return null;
  }

  const currentRoles = user.roles || [];
  const currentRoleIds = currentRoles.map((r) => r.id).sort();
  const nextRoleIds = [...selectedRoleIds].sort();
  const hasChanges =
    currentRoleIds.length !== nextRoleIds.length ||
    currentRoleIds.some((id, idx) => id !== nextRoleIds[idx]);

  const toggleRole = (roleId) => {
    if (submitting) return;
    setSubmitError(null);
    setConfirming(false);
    setSelectedRoleIds((prev) =>
      prev.includes(roleId)
        ? prev.filter((id) => id !== roleId)
        : [...prev, roleId]
    );
  };

  const handleClose = () => {
    if (submitting) return;
    setConfirming(false);
    setSubmitError(null);
    onClose();
  };

  const handleSaveClick = (e) => {
    e.preventDefault();
    if (submitting) return;

    if (selectedRoleIds.length === 0) {
      setSubmitError('At least one tenant role must be selected');
      return;
    }

    if (!hasChanges) {
      setSubmitError('Selected roles are identical to the user’s current roles');
      return;
    }

    if (!confirming) {
      setConfirming(true);
      return;
    }

    submitRoles();
  };

  const submitRoles = async () => {
    if (submitting) return;
    if (reason.trim().length > 500) {
      setSubmitError('Reason must not exceed 500 characters');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    try {
      const response = await adminCompanyService.updateUserRoles(
        companyId,
        user.id,
        selectedRoleIds,
        reason
      );

      if (response.success && response.data?.user) {
        setConfirming(false);
        setReason('');
        setSubmitError(null);
        onSuccess(response.data.user);
      } else {
        setSubmitError(response.message || 'Failed to update user roles');
      }
    } catch (err) {
      setConfirming(false);
      setSubmitError(
        typeof err === 'string'
          ? err
          : err?.message || 'Unable to update user roles. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const selectedRoleNames = availableRoles
    .filter((r) => selectedRoleIds.includes(r.id))
    .map((r) => r.name);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="company-user-role-modal-title"
    >
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="company-user-role-modal-title"
                className="text-lg font-semibold text-slate-100"
              >
                Assign Tenant Roles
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

        {/* Form */}
        <form onSubmit={handleSaveClick} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-6 overflow-y-auto space-y-5">
            {submitError && (
              <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-3.5 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-rose-300">{submitError}</p>
              </div>
            )}

            {/* Current Roles */}
            <div className="bg-slate-950/50 border border-slate-800 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-400 mb-2">
                Current Assigned Roles
              </p>
              {currentRoles.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {currentRoles.map((r) => (
                    <span
                      key={r.id}
                      className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-slate-800 text-slate-200 border border-slate-700"
                    >
                      {r.name}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No roles currently assigned</p>
              )}
            </div>

            {/* Available Tenant Roles */}
            <div>
              <p className="text-xs font-medium text-slate-300 mb-2">
                Available Company Roles <span className="text-rose-400">*</span>
              </p>
              {availableRoles.length === 0 ? (
                <div className="bg-slate-950/40 border border-slate-800 rounded-xl p-4 text-xs text-slate-400">
                  No active tenant roles found for this company.
                </div>
              ) : (
                <div className="space-y-2">
                  {availableRoles.map((role) => {
                    const checked = selectedRoleIds.includes(role.id);
                    return (
                      <label
                        key={role.id}
                        className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition ${
                          checked
                            ? 'bg-indigo-500/10 border-indigo-500/30 text-slate-100'
                            : 'bg-slate-950/40 border-slate-800 text-slate-300 hover:bg-slate-800/40'
                        } ${submitting ? 'opacity-50 pointer-events-none' : ''}`}
                      >
                        <div>
                          <p className="text-sm font-medium">{role.name}</p>
                          <p className="text-xs text-slate-500 font-mono">{role.slug}</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRole(role.id)}
                          disabled={submitting}
                          className="sr-only"
                        />
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                            checked
                              ? 'bg-indigo-600 border-indigo-500 text-white'
                              : 'border-slate-700 bg-slate-900'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="role-change-reason"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Reason <span className="text-slate-500">(optional)</span>
              </label>
              <textarea
                id="role-change-reason"
                rows={2}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={submitting}
                placeholder="Enter reason for audit log..."
                className="w-full px-3.5 py-2 bg-slate-950/60 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-50 resize-none"
              />
            </div>

            {confirming && (
              <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                <p>
                  Confirm role update for <strong>{user.name}</strong> to:{' '}
                  <strong>{selectedRoleNames.join(', ')}</strong>. Click{' '}
                  <strong>Confirm &amp; Save</strong> to apply.
                </p>
              </div>
            )}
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
              disabled={submitting || availableRoles.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : confirming ? (
                <span>Confirm &amp; Save</span>
              ) : (
                <span>Review &amp; Save</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
