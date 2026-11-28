/**
 * Admin Company Users Page
 * Read-only directory of users belonging to a specific company (Super Admin only)
 */

import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import AdminLayout from '../../components/admin/AdminLayout';
import CompanyUserDetailsModal from '../../components/admin/CompanyUserDetailsModal';
import CompanyUserStatusModal from '../../components/admin/CompanyUserStatusModal';
import CompanyUserRoleModal from '../../components/admin/CompanyUserRoleModal';
import { adminCompanyService } from '../../api/adminApi';
import { useAdminAuth } from '../../context/AdminAuthContext';
import {
  ArrowLeft,
  Search,
  Filter,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  RefreshCw,
  Users,
  Eye,
  ArrowUpDown,
  PauseCircle,
  UserX,
  RotateCcw,
  Shield,
  CheckCircle2,
  X,
} from 'lucide-react';

const USER_STATUSES = ['ACTIVE', 'INVITED', 'SUSPENDED', 'INACTIVE', 'DELETED'];

const SORT_FIELDS = [
  { value: 'createdAt', label: 'Created Date' },
  { value: 'name', label: 'Name' },
  { value: 'email', label: 'Email' },
  { value: 'status', label: 'Status' },
  { value: 'lastLoginAt', label: 'Last Login' },
];

const USER_STATUS_COLORS = {
  ACTIVE: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  INVITED: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  SUSPENDED: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  INACTIVE: 'bg-slate-500/10 text-slate-400 border-slate-500/20',
  DELETED: 'bg-gray-500/10 text-gray-400 border-gray-500/20',
};

export default function AdminCompanyUsersPage() {
  const { companyId } = useParams();
  const { admin } = useAdminAuth();
  const isSuperAdmin = admin?.role === 'SUPER_ADMIN';

  const [company, setCompany] = useState(null);
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filter & sort states
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);

  // Individual user details modal
  const [selectedUserId, setSelectedUserId] = useState(null);

  // User status change modal
  const [statusModalState, setStatusModalState] = useState({
    isOpen: false,
    user: null,
    targetStatus: null,
  });

  // User role assignment modal
  const [roleModalUser, setRoleModalUser] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchCompanyUsers = async () => {
    setLoading(true);
    setError(null);

    try {
      const params = {
        page: currentPage,
        limit: 10,
        sortBy,
        sortOrder,
      };

      if (debouncedSearch.trim()) {
        params.search = debouncedSearch.trim();
      }
      if (roleFilter) {
        params.role = roleFilter;
      }
      if (statusFilter) {
        params.status = statusFilter;
      }

      const response = await adminCompanyService.listUsers(companyId, params);

      if (response.success && response.data) {
        setCompany(response.data.company || null);
        setUsers(response.data.users || []);
        setRoles(response.data.roles || []);
        setPagination(
          response.data.pagination || {
            page: 1,
            limit: 10,
            total: 0,
            totalPages: 0,
          }
        );
      } else {
        setError(response.message || 'Failed to load company users');
      }
    } catch (err) {
      setError(
        typeof err === 'string'
          ? err
          : err?.message || 'Unable to load company users'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCompanyUsers();
  }, [companyId, currentPage, debouncedSearch, roleFilter, statusFilter, sortBy, sortOrder]);

  const formatDate = (dateString) => {
    if (!dateString) return '—';
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const toggleSortOrder = () => {
    setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    setCurrentPage(1);
  };

  const getEligibleUserActions = (status) => {
    if (status === 'ACTIVE') {
      return [
        {
          label: 'Suspend',
          targetStatus: 'SUSPENDED',
          Icon: PauseCircle,
          className:
            'text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/20',
        },
        {
          label: 'Deactivate',
          targetStatus: 'INACTIVE',
          Icon: UserX,
          className:
            'text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/20',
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
            'text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/20',
        },
      ];
    }
    return [];
  };

  const handleStatusSuccess = async (updatedUser) => {
    setStatusModalState({ isOpen: false, user: null, targetStatus: null });
    setSuccessMessage(
      `User "${updatedUser.name}" status updated to ${updatedUser.status}.`
    );
    await fetchCompanyUsers();
  };

  const handleRoleSuccess = async (updatedUser) => {
    setRoleModalUser(null);
    setSuccessMessage(
      `Roles updated for "${updatedUser.name}".`
    );
    await fetchCompanyUsers();
  };

  return (
    <AdminLayout>
      <div className="p-6 max-w-7xl mx-auto">
        {/* Header & Company Context */}
        <div className="mb-6">
          <Link
            to={`/admin/companies/${companyId}`}
            className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-slate-300 mb-4 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Company Details</span>
          </Link>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-100 mb-1">
                {company ? `${company.name} — Users` : 'Company Users'}
              </h1>
              <p className="text-sm text-slate-400">
                Directory of tenant users
                {company?.slug ? ` · @${company.slug}` : ''}
              </p>
            </div>
          </div>
        </div>

        {/* Success Feedback */}
        {successMessage && (
          <div className="mb-6 bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
              <p className="text-sm text-emerald-300">{successMessage}</p>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMessage(null)}
              className="text-emerald-400 hover:text-emerald-300 p-1 rounded-lg transition"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Search, Filters & Sorting */}
        <div className="mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Search */}
          <div className="relative sm:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by user name or email..."
              className="w-full pl-9 pr-4 py-2.5 bg-slate-900/50 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            />
          </div>

          {/* Role Filter */}
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Filter by role"
              className="w-full pl-9 pr-8 py-2.5 bg-slate-900/50 border border-slate-800 rounded-lg text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent appearance-none cursor-pointer"
            >
              <option value="">All Roles</option>
              {roles.map((r) => (
                <option key={r.id} value={r.slug}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Filter by status"
              className="w-full pl-9 pr-8 py-2.5 bg-slate-900/50 border border-slate-800 rounded-lg text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent appearance-none cursor-pointer"
            >
              <option value="">All Status</option>
              {USER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Sort By + Order */}
          <div className="flex gap-2">
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Sort by"
              className="flex-1 px-3 py-2.5 bg-slate-900/50 border border-slate-800 rounded-lg text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent cursor-pointer"
            >
              {SORT_FIELDS.map((f) => (
                <option key={f.value} value={f.value}>
                  Sort: {f.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={toggleSortOrder}
              title={`Order: ${sortOrder.toUpperCase()}`}
              className="px-3 py-2.5 bg-slate-900/50 border border-slate-800 hover:bg-slate-800 rounded-lg text-slate-300 transition cursor-pointer"
            >
              <ArrowUpDown className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Error State */}
        {error && (
          <div className="mb-6 bg-rose-500/10 border border-rose-500/20 rounded-xl p-6">
            <div className="flex items-start gap-4">
              <AlertCircle className="w-6 h-6 text-rose-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-rose-400 mb-2">
                  Unable to load company users
                </h3>
                <p className="text-sm text-rose-400/80 mb-4">{error}</p>
                <button
                  type="button"
                  onClick={fetchCompanyUsers}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-lg transition cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Retry</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Users Table */}
        <div className="bg-slate-900/50 border border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-800">
                  <th className="px-6 py-4 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">
                    User
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">
                    Roles
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">
                    Department / Team
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">
                    Created
                  </th>
                  <th className="px-6 py-4 text-right text-xs font-medium text-slate-400 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {loading ? (
                  Array.from({ length: 5 }).map((_, idx) => (
                    <tr key={idx}>
                      <td className="px-6 py-4">
                        <div className="h-4 bg-slate-800 animate-pulse rounded w-40" />
                      </td>
                      <td className="px-6 py-4">
                        <div className="h-4 bg-slate-800 animate-pulse rounded w-24" />
                      </td>
                      <td className="px-6 py-4">
                        <div className="h-4 bg-slate-800 animate-pulse rounded w-28" />
                      </td>
                      <td className="px-6 py-4">
                        <div className="h-6 bg-slate-800 animate-pulse rounded w-20" />
                      </td>
                      <td className="px-6 py-4">
                        <div className="h-4 bg-slate-800 animate-pulse rounded w-24" />
                      </td>
                      <td className="px-6 py-4">
                        <div className="h-8 bg-slate-800 animate-pulse rounded w-16 ml-auto" />
                      </td>
                    </tr>
                  ))
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="px-6 py-12 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <div className="w-16 h-16 rounded-2xl bg-slate-800/50 border border-slate-700 flex items-center justify-center">
                          <Users className="w-8 h-8 text-slate-500" />
                        </div>
                        <div>
                          <p className="text-slate-300 font-medium mb-1">
                            No users found
                          </p>
                          <p className="text-sm text-slate-500">
                            {debouncedSearch || roleFilter || statusFilter
                              ? 'Try adjusting your search or filters'
                              : 'This company has no users yet'}
                          </p>
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  users.map((user) => (
                    <tr key={user.id} className="hover:bg-slate-800/30 transition">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 font-semibold text-sm flex-shrink-0">
                            {user.name?.charAt(0).toUpperCase() || 'U'}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-slate-200">
                              {user.name}
                            </p>
                            <p className="text-xs text-slate-400">{user.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {user.roles?.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {user.roles.map((r) => (
                              <span
                                key={r.id}
                                className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-indigo-500/10 text-indigo-300 border border-indigo-500/20"
                              >
                                {r.name}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {user.teams?.length > 0 ? (
                          <div className="text-xs text-slate-300">
                            {user.teams
                              .map((t) =>
                                t.department?.name
                                  ? `${t.department.name} / ${t.name}`
                                  : t.name
                              )
                              .join(', ')}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium border ${
                            USER_STATUS_COLORS[user.status] ||
                            'bg-slate-500/10 text-slate-400 border-slate-500/20'
                          }`}
                        >
                          {user.status}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm text-slate-400">
                          {formatDate(user.createdAt)}
                        </p>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => setRoleModalUser(user)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition cursor-pointer"
                            >
                              <Shield className="w-3.5 h-3.5" />
                              <span>Roles</span>
                            </button>
                          )}
                          {isSuperAdmin &&
                            getEligibleUserActions(user.status).map(
                              ({ label, targetStatus, Icon, className }) => (
                                <button
                                  key={targetStatus}
                                  type="button"
                                  onClick={() =>
                                    setStatusModalState({
                                      isOpen: true,
                                      user,
                                      targetStatus,
                                    })
                                  }
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-lg transition cursor-pointer ${className}`}
                                >
                                  <Icon className="w-3.5 h-3.5" />
                                  <span>{label}</span>
                                </button>
                              )
                            )}
                          <button
                            type="button"
                            onClick={() => setSelectedUserId(user.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-400 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 rounded-lg transition cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Details</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {!loading && users.length > 0 && (
            <div className="px-6 py-4 border-t border-slate-800 flex items-center justify-between">
              <div className="text-sm text-slate-400">
                Showing {(currentPage - 1) * pagination.limit + 1} to{' '}
                {Math.min(currentPage * pagination.limit, pagination.total)} of{' '}
                {pagination.total} users
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => currentPage > 1 && setCurrentPage(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                  title="Previous page"
                >
                  <ChevronLeft className="w-5 h-5 text-slate-300" />
                </button>

                <span className="px-4 py-2 text-sm font-medium text-slate-300">
                  Page {currentPage} of {pagination.totalPages || 1}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    currentPage < pagination.totalPages && setCurrentPage(currentPage + 1)
                  }
                  disabled={currentPage >= pagination.totalPages}
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                  title="Next page"
                >
                  <ChevronRight className="w-5 h-5 text-slate-300" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <CompanyUserDetailsModal
        isOpen={Boolean(selectedUserId)}
        companyId={companyId}
        userId={selectedUserId}
        availableRoles={roles}
        onClose={() => setSelectedUserId(null)}
        onStatusUpdated={fetchCompanyUsers}
      />

      <CompanyUserStatusModal
        isOpen={statusModalState.isOpen}
        companyId={companyId}
        user={statusModalState.user}
        targetStatus={statusModalState.targetStatus}
        onClose={() =>
          setStatusModalState({ isOpen: false, user: null, targetStatus: null })
        }
        onSuccess={handleStatusSuccess}
      />

      <CompanyUserRoleModal
        isOpen={Boolean(roleModalUser)}
        companyId={companyId}
        user={roleModalUser}
        availableRoles={roles}
        onClose={() => setRoleModalUser(null)}
        onSuccess={handleRoleSuccess}
      />
    </AdminLayout>
  );
}
