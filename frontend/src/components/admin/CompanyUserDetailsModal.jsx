/**
 * Company User Details Modal
 * Read-only view of an individual tenant user within a company (Super Admin only)
 */

import React, { useState, useEffect } from 'react';
import { adminCompanyService } from '../../api/adminApi';
import { useAdminAuth } from '../../context/AdminAuthContext';
import CompanyUserStatusModal from './CompanyUserStatusModal';
import CompanyUserRoleModal from './CompanyUserRoleModal';
import {
  X,
  ArrowLeft,
  Mail,
  Phone,
  Building2,
  Shield,
  Users,
  Calendar,
  Clock,
  FolderKanban,
  AlertCircle,
  RefreshCw,
  Loader2,
  UserCheck,
  PauseCircle,
  UserX,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';

const USER_STATUS_COLORS = {
  ACTIVE: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  INVITED: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  SUSPENDED: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  INACTIVE: 'bg-slate-500/10 text-slate-400 border-slate-500/20',
  DELETED: 'bg-gray-500/10 text-gray-400 border-gray-500/20',
};

export default function CompanyUserDetailsModal({
  isOpen,
  companyId,
  userId,
  availableRoles = [],
  onClose,
  onStatusUpdated,
}) {
  const { admin } = useAdminAuth();
  const isSuperAdmin = admin?.role === 'SUPER_ADMIN';

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [statusModalState, setStatusModalState] = useState({
    isOpen: false,
    targetStatus: null,
  });
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState(null);

  const fetchUserDetails = async () => {
    if (!companyId || !userId) return;
    setLoading(true);
    setError(null);

    try {
      const response = await adminCompanyService.getUserDetails(companyId, userId);
      if (response.success && response.data?.user) {
        setUser(response.data.user);
      } else {
        setError(response.message || 'Failed to load user details');
      }
    } catch (err) {
      setError(
        typeof err === 'string'
          ? err
          : err?.message || 'Unable to load user details'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && companyId && userId) {
      setSuccessMessage(null);
      fetchUserDetails();
    } else if (!isOpen) {
      setUser(null);
      setError(null);
      setSuccessMessage(null);
      setStatusModalState({ isOpen: false, targetStatus: null });
    }
  }, [isOpen, companyId, userId]);

  if (!isOpen) {
    return null;
  }

  const getEligibleUserActions = (status) => {
    if (status === 'ACTIVE') {
      return [
        {
          label: 'Suspend',
          targetStatus: 'SUSPENDED',
          Icon: PauseCircle,
          className:
            'text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/30',
        },
        {
          label: 'Deactivate',
          targetStatus: 'INACTIVE',
          Icon: UserX,
          className:
            'text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/30',
        },
      ];
    }
    if (status === 'SUSPENDED' || status === 'INACTIVE') {
      return [
        {
          label: 'Reactivate',
          targetStatus: 'ACTIVE',
          Icon: RotateCcw,
          className:
            'text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30',
        },
      ];
    }
    return [];
  };

  const handleStatusSuccess = async (updatedUser) => {
    setStatusModalState({ isOpen: false, targetStatus: null });
    setSuccessMessage(`Account status updated to ${updatedUser.status}.`);
    await fetchUserDetails();
    if (onStatusUpdated) {
      await onStatusUpdated();
    }
  };

  const handleRoleSuccess = async () => {
    setIsRoleModalOpen(false);
    setSuccessMessage('Tenant roles updated successfully.');
    await fetchUserDetails();
    if (onStatusUpdated) {
      await onStatusUpdated();
    }
  };

  const formatDateTime = (dateString) => {
    if (!dateString) return 'Never';
    return new Date(dateString).toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="company-user-details-title"
    >
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition cursor-pointer"
              aria-label="Back to users directory"
              title="Back to users directory"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h2
                id="company-user-details-title"
                className="text-lg font-semibold text-slate-100"
              >
                User Details
              </h2>
              <p className="text-xs text-slate-400">Read-only user profile</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-7 h-7 text-indigo-400 animate-spin" />
              <p className="text-sm text-slate-400">Loading user details...</p>
            </div>
          ) : error ? (
            <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-5 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-rose-300 mb-2">
                  Unable to load user details
                </p>
                <p className="text-xs text-rose-300/80 mb-4">{error}</p>
                <button
                  type="button"
                  onClick={fetchUserDetails}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-lg transition cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            </div>
          ) : user ? (
            <>
              {successMessage && (
                <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                    <p className="text-xs text-emerald-300">{successMessage}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSuccessMessage(null)}
                    className="text-emerald-400 hover:text-emerald-300 p-1 rounded transition"
                    aria-label="Dismiss notification"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Profile Header */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-950/50 border border-slate-800 rounded-xl p-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 font-bold text-lg flex-shrink-0">
                    {user.name?.charAt(0).toUpperCase() || 'U'}
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-slate-100">
                      {user.name}
                    </h3>
                    <p className="text-xs text-slate-400 font-mono">{user.id}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium border ${
                      USER_STATUS_COLORS[user.status] ||
                      'bg-slate-500/10 text-slate-400 border-slate-500/20'
                    }`}
                  >
                    {user.status}
                  </span>

                  {isSuperAdmin &&
                    getEligibleUserActions(user.status).map(
                      ({ label, targetStatus, Icon, className }) => (
                        <button
                          key={targetStatus}
                          type="button"
                          onClick={() =>
                            setStatusModalState({ isOpen: true, targetStatus })
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-lg transition cursor-pointer ${className}`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{label}</span>
                        </button>
                      )
                    )}
                </div>
              </div>

              {/* Contact & Association */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-950/40 border border-slate-800 rounded-xl p-4">
                <div className="flex items-start gap-2.5">
                  <Mail className="w-4 h-4 text-slate-500 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-slate-500">Email</p>
                    <p className="text-sm text-slate-200 break-all">{user.email}</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Phone className="w-4 h-4 text-slate-500 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-slate-500">Phone</p>
                    <p className="text-sm text-slate-200">{user.phone || '—'}</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Building2 className="w-4 h-4 text-slate-500 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-slate-500">Company</p>
                    <p className="text-sm text-slate-200">
                      {user.company?.name || '—'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <UserCheck className="w-4 h-4 text-slate-500 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-slate-500">Scope / Manager</p>
                    <p className="text-sm text-slate-200">
                      {user.scope}
                      {user.manager ? ` · Reports to ${user.manager.name}` : ''}
                    </p>
                  </div>
                </div>
              </div>

              {/* Roles & Teams */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-slate-950/40 border border-slate-800 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      <Shield className="w-4 h-4 text-indigo-400" />
                      <span>Roles</span>
                    </div>
                    {isSuperAdmin && (
                      <button
                        type="button"
                        onClick={() => setIsRoleModalOpen(true)}
                        className="text-xs font-medium text-indigo-400 hover:text-indigo-300 transition cursor-pointer"
                      >
                        Assign Roles
                      </button>
                    )}
                  </div>
                  {user.roles && user.roles.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {user.roles.map((role) => (
                        <span
                          key={role.id}
                          className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-indigo-500/10 text-indigo-300 border border-indigo-500/20"
                        >
                          {role.name}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">No roles assigned</p>
                  )}
                </div>

                <div className="bg-slate-950/40 border border-slate-800 rounded-xl p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                    <Users className="w-4 h-4 text-purple-400" />
                    <span>Departments & Teams</span>
                  </div>
                  {user.teams && user.teams.length > 0 ? (
                    <div className="space-y-1.5">
                      {user.teams.map((team) => (
                        <div key={team.id} className="text-xs text-slate-200">
                          <span className="font-medium">{team.name}</span>
                          {team.department?.name && (
                            <span className="text-slate-400">
                              {' '}
                              ({team.department.name})
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">No team memberships</p>
                  )}
                </div>
              </div>

              {/* Activity Timestamps & Project Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-950/40 border border-slate-800 rounded-xl p-4">
                <div className="flex items-start gap-2.5">
                  <Calendar className="w-4 h-4 text-slate-500 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-slate-500">Account Created</p>
                    <p className="text-sm text-slate-200">
                      {formatDateTime(user.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-slate-500 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-slate-500">Last Login</p>
                    <p className="text-sm text-slate-200">
                      {formatDateTime(user.lastLoginAt)}
                    </p>
                  </div>
                </div>
              </div>

              {user.projectSummary && (
                <div className="bg-slate-950/40 border border-slate-800 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      <FolderKanban className="w-4 h-4 text-emerald-400" />
                      <span>Project Assignments</span>
                    </div>
                    <span className="text-xs text-slate-400">
                      Total: {user.projectSummary.totalProjects}
                    </span>
                  </div>

                  {user.projectSummary.recentProjects?.length > 0 ? (
                    <div className="space-y-2">
                      {user.projectSummary.recentProjects.map((proj) => (
                        <div
                          key={proj.id}
                          className="flex items-center justify-between text-xs bg-slate-900/60 border border-slate-800 rounded-lg px-3 py-2"
                        >
                          <div>
                            <span className="text-slate-200 font-medium">
                              {proj.name}
                            </span>
                            <span className="text-slate-500 ml-2 font-mono">
                              {proj.code}
                            </span>
                          </div>
                          <span className="text-slate-400">
                            {proj.access} · {proj.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">No project assignments</p>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-900/80 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Users Directory</span>
          </button>
        </div>
      </div>

      <CompanyUserStatusModal
        isOpen={statusModalState.isOpen}
        companyId={companyId}
        user={user}
        targetStatus={statusModalState.targetStatus}
        onClose={() => setStatusModalState({ isOpen: false, targetStatus: null })}
        onSuccess={handleStatusSuccess}
      />

      <CompanyUserRoleModal
        isOpen={isRoleModalOpen}
        companyId={companyId}
        user={user}
        availableRoles={availableRoles}
        onClose={() => setIsRoleModalOpen(false)}
        onSuccess={handleRoleSuccess}
      />
    </div>
  );
}
