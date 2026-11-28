/**
 * Admin Companies Page
 * List and manage companies
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '../../components/admin/AdminLayout';
import CompanyFormModal from '../../components/admin/CompanyFormModal';
import CompanyStatusModal from '../../components/admin/CompanyStatusModal';
import CompanyArchiveModal from '../../components/admin/CompanyArchiveModal';
import { adminCompanyService } from '../../api/adminApi';
import { useAdminAuth } from '../../context/AdminAuthContext';
import {
  Search,
  Filter,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  RefreshCw,
  Building2,
  ExternalLink,
  Plus,
  Pencil,
  PauseCircle,
  RotateCcw,
  Archive,
  ArchiveRestore,
  X,
  CheckCircle2,
} from 'lucide-react';

// CompanyStatus enum values from backend
const COMPANY_STATUSES = ['PENDING', 'ACTIVE', 'SUSPENDED', 'TRIAL', 'ARCHIVED', 'CANCELLED'];

export default function AdminCompaniesPage() {
  const navigate = useNavigate();
  const { admin } = useAdminAuth();
  const isSuperAdmin = admin?.role === 'SUPER_ADMIN';

  const [companies, setCompanies] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // Create / Edit modal states
  const [modalState, setModalState] = useState({
    isOpen: false,
    mode: 'create',
    company: null,
    loadingDetails: false,
    detailsError: null,
  });
  // Status change modal state
  const [statusModalState, setStatusModalState] = useState({
    isOpen: false,
    company: null,
    targetStatus: null,
  });

  // Archive / Restore modal state
  const [archiveModalState, setArchiveModalState] = useState({
    isOpen: false,
    mode: 'archive',
    company: null,
  });
  const [successMessage, setSuccessMessage] = useState(null);

  // Fetch companies
  useEffect(() => {
    // Debounce search - only trigger after 500ms of no typing
    const timer = setTimeout(() => {
      fetchCompanies();
    }, searchQuery ? 500 : 0); // Immediate fetch if no search query

    return () => clearTimeout(timer);
  }, [currentPage, statusFilter]); // Remove searchQuery from dependencies

  // Separate effect for search with debounce
  useEffect(() => {
    if (searchQuery !== '') {
      const timer = setTimeout(() => {
        setCurrentPage(1);
        fetchCompanies();
      }, 500);

      return () => clearTimeout(timer);
    }
  }, [searchQuery]);

  const fetchCompanies = async () => {
    setLoading(true);
    setError(null);

    try {
      const params = {
        page: currentPage,
        limit: 10,
      };

      if (searchQuery) {
        params.search = searchQuery;
      }

      if (statusFilter) {
        params.status = statusFilter;
      }

      const response = await adminCompanyService.list(params);

      if (response.success && response.data) {
        setCompanies(response.data.companies);
        setPagination(response.data.pagination);
      } else {
        setError('Failed to load companies');
      }
    } catch (err) {
      console.error('Companies API error:', err);
      setError(err.message || 'Unable to load companies');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    // Just reset page to 1 - debounced effect will trigger fetch
    setCurrentPage(1);
  };

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
  };

  const handleStatusChange = (e) => {
    setStatusFilter(e.target.value);
    setCurrentPage(1); // Reset to first page
  };

  const handleRetry = () => {
    fetchCompanies();
  };

  const handlePreviousPage = () => {
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1);
    }
  };

  const handleNextPage = () => {
    if (currentPage < pagination.totalPages) {
      setCurrentPage(currentPage + 1);
    }
  };

  const openCreateModal = () => {
    setModalState({
      isOpen: true,
      mode: 'create',
      company: null,
      loadingDetails: false,
      detailsError: null,
    });
  };

  const openEditModal = async (companyId) => {
    setModalState({
      isOpen: true,
      mode: 'edit',
      company: null,
      loadingDetails: true,
      detailsError: null,
    });

    try {
      const response = await adminCompanyService.getDetails(companyId);
      if (response.success && response.data?.company) {
        setModalState((prev) => ({
          ...prev,
          company: response.data.company,
          loadingDetails: false,
        }));
      } else {
        setModalState((prev) => ({
          ...prev,
          loadingDetails: false,
          detailsError: response.message || 'Failed to load company details',
        }));
      }
    } catch (err) {
      setModalState((prev) => ({
        ...prev,
        loadingDetails: false,
        detailsError:
          typeof err === 'string'
            ? err
            : err?.message || 'Unable to load company details',
      }));
    }
  };

  const closeModal = () => {
    setModalState({
      isOpen: false,
      mode: 'create',
      company: null,
      loadingDetails: false,
      detailsError: null,
    });
  };

  const handleModalSuccess = async (savedCompany, mode) => {
    closeModal();
    setSuccessMessage(
      mode === 'edit'
        ? `Company "${savedCompany.name}" updated successfully.`
        : `Company "${savedCompany.name}" created successfully with status ${savedCompany.status}.`
    );
    await fetchCompanies();
  };

  const getEligibleStatusAction = (status) => {
    if (status === 'PENDING' || status === 'TRIAL') {
      return {
        label: 'Activate',
        targetStatus: 'ACTIVE',
        Icon: CheckCircle2,
        className:
          'text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/20',
      };
    }
    if (status === 'ACTIVE') {
      return {
        label: 'Suspend',
        targetStatus: 'SUSPENDED',
        Icon: PauseCircle,
        className:
          'text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/20',
      };
    }
    if (status === 'SUSPENDED') {
      return {
        label: 'Reactivate',
        targetStatus: 'ACTIVE',
        Icon: RotateCcw,
        className:
          'text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/20',
      };
    }
    return null;
  };

  const openStatusModal = (company, targetStatus) => {
    setStatusModalState({
      isOpen: true,
      company,
      targetStatus,
    });
  };

  const closeStatusModal = () => {
    setStatusModalState({
      isOpen: false,
      company: null,
      targetStatus: null,
    });
  };

  const handleStatusSuccess = async (updatedCompany) => {
    closeStatusModal();
    setSuccessMessage(
      `Company "${updatedCompany.name}" status updated to ${updatedCompany.status}.`
    );
    await fetchCompanies();
  };

  const openArchiveModal = (company, mode) => {
    setArchiveModalState({
      isOpen: true,
      mode,
      company,
    });
  };

  const closeArchiveModal = () => {
    setArchiveModalState({
      isOpen: false,
      mode: 'archive',
      company: null,
    });
  };

  const handleArchiveSuccess = async (updatedCompany, mode) => {
    closeArchiveModal();
    setSuccessMessage(
      mode === 'restore'
        ? `Company "${updatedCompany.name}" restored to ${updatedCompany.status}.`
        : `Company "${updatedCompany.name}" archived successfully.`
    );
    await fetchCompanies();
  };

  // Format date
  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  // Status badge color
  const getStatusColor = (status) => {
    const colors = {
      PENDING: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
      ACTIVE: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
      SUSPENDED: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
      TRIAL: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
      ARCHIVED: 'bg-slate-500/10 text-slate-400 border-slate-500/20',
      CANCELLED: 'bg-gray-500/10 text-gray-400 border-gray-500/20',
    };
    return colors[status] || 'bg-slate-500/10 text-slate-400 border-slate-500/20';
  };

  return (
    <AdminLayout>
      <div className="p-6 max-w-7xl mx-auto">
        {/* Page Header */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-100 mb-2">Companies</h1>
            <p className="text-sm text-slate-400">
              Manage platform companies
            </p>
          </div>

          {isSuperAdmin && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Company</span>
            </button>
          )}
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

        {/* Filters */}
        <div className="mb-6 flex flex-col sm:flex-row gap-4">
          {/* Search */}
          <form onSubmit={handleSearch} className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={handleSearchChange}
                placeholder="Search by name, email, or slug..."
                className="w-full pl-10 pr-4 py-2.5 bg-slate-900/50 border border-slate-800 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>
          </form>

          {/* Status Filter */}
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 pointer-events-none" />
            <select
              value={statusFilter}
              onChange={handleStatusChange}
              className="pl-10 pr-10 py-2.5 bg-slate-900/50 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent appearance-none cursor-pointer"
            >
              <option value="">All Status</option>
              {COMPANY_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Error State */}
        {error && (
          <div className="mb-6 bg-rose-500/10 border border-rose-500/20 rounded-xl p-6">
            <div className="flex items-start gap-4">
              <AlertCircle className="w-6 h-6 text-rose-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-rose-400 mb-2">
                  Unable to load companies
                </h3>
                <p className="text-sm text-rose-400/80 mb-4">{error}</p>
                <button
                  onClick={handleRetry}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-lg transition"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Retry</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Table */}
        <div className="bg-slate-900/50 border border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-800">
                  <th className="px-6 py-4 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">
                    Company
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">
                    Email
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
                  // Loading skeleton
                  Array.from({ length: 5 }).map((_, index) => (
                    <tr key={index}>
                      <td className="px-6 py-4">
                        <div className="h-4 bg-slate-800 animate-pulse rounded w-32" />
                      </td>
                      <td className="px-6 py-4">
                        <div className="h-4 bg-slate-800 animate-pulse rounded w-40" />
                      </td>
                      <td className="px-6 py-4">
                        <div className="h-6 bg-slate-800 animate-pulse rounded w-20" />
                      </td>
                      <td className="px-6 py-4">
                        <div className="h-4 bg-slate-800 animate-pulse rounded w-24" />
                      </td>
                      <td className="px-6 py-4">
                        <div className="h-8 bg-slate-800 animate-pulse rounded w-16" />
                      </td>
                    </tr>
                  ))
                ) : companies.length === 0 ? (
                  // Empty state
                  <tr>
                    <td colSpan="5" className="px-6 py-12 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <div className="w-16 h-16 rounded-2xl bg-slate-800/50 border border-slate-700 flex items-center justify-center">
                          <Building2 className="w-8 h-8 text-slate-500" />
                        </div>
                        <div>
                          <p className="text-slate-300 font-medium mb-1">
                            No companies found
                          </p>
                          <p className="text-sm text-slate-500">
                            {searchQuery || statusFilter
                              ? 'Try adjusting your search or filters'
                              : 'Companies will appear here once created'}
                          </p>
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  // Data rows
                  companies.map((company) => (
                    <tr
                      key={company.id}
                      className="hover:bg-slate-800/30 transition"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 font-semibold text-sm flex-shrink-0">
                            {company.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-slate-200">
                              {company.name}
                            </p>
                            <p className="text-xs text-slate-500">
                              {company.slug}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm text-slate-300">{company.email}</p>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium border ${getStatusColor(
                            company.status
                          )}`}
                        >
                          {company.status}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm text-slate-400">
                          {formatDate(company.createdAt)}
                        </p>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {isSuperAdmin && (() => {
                            const statusAction = getEligibleStatusAction(company.status);
                            if (!statusAction) return null;
                            const { label, targetStatus, Icon, className } = statusAction;
                            return (
                              <button
                                type="button"
                                onClick={() => openStatusModal(company, targetStatus)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-lg transition cursor-pointer ${className}`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                                <span>{label}</span>
                              </button>
                            );
                          })()}
                          {isSuperAdmin && company.status === 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => openArchiveModal(company, 'archive')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-lg transition cursor-pointer"
                            >
                              <Archive className="w-3.5 h-3.5" />
                              <span>Archive</span>
                            </button>
                          )}
                          {isSuperAdmin && company.status === 'ARCHIVED' && (
                            <button
                              type="button"
                              onClick={() => openArchiveModal(company, 'restore')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 rounded-lg transition cursor-pointer"
                            >
                              <ArchiveRestore className="w-3.5 h-3.5" />
                              <span>Restore</span>
                            </button>
                          )}
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => openEditModal(company.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/companies/${company.id}`)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-400 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 rounded-lg transition cursor-pointer"
                          >
                            <span>View</span>
                            <ExternalLink className="w-3.5 h-3.5" />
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
          {!loading && companies.length > 0 && (
            <div className="px-6 py-4 border-t border-slate-800 flex items-center justify-between">
              <div className="text-sm text-slate-400">
                Showing {(currentPage - 1) * pagination.limit + 1} to{' '}
                {Math.min(currentPage * pagination.limit, pagination.total)} of{' '}
                {pagination.total} companies
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handlePreviousPage}
                  disabled={currentPage === 1}
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                  title="Previous page"
                >
                  <ChevronLeft className="w-5 h-5 text-slate-300" />
                </button>

                <span className="px-4 py-2 text-sm font-medium text-slate-300">
                  Page {currentPage} of {pagination.totalPages}
                </span>

                <button
                  onClick={handleNextPage}
                  disabled={currentPage === pagination.totalPages}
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

      <CompanyFormModal
        isOpen={modalState.isOpen}
        mode={modalState.mode}
        initialCompany={modalState.company}
        loadingDetails={modalState.loadingDetails}
        detailsError={modalState.detailsError}
        onClose={closeModal}
        onSuccess={handleModalSuccess}
      />

      <CompanyStatusModal
        isOpen={statusModalState.isOpen}
        company={statusModalState.company}
        targetStatus={statusModalState.targetStatus}
        onClose={closeStatusModal}
        onSuccess={handleStatusSuccess}
      />

      <CompanyArchiveModal
        isOpen={archiveModalState.isOpen}
        mode={archiveModalState.mode}
        company={archiveModalState.company}
        onClose={closeArchiveModal}
        onSuccess={handleArchiveSuccess}
      />
    </AdminLayout>
  );
}
