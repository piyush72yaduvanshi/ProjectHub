/**
 * Admin Companies Page
 * List and manage companies
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '../../components/admin/AdminLayout';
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
  X,
  CheckCircle2,
  Loader2,
} from 'lucide-react';

// CompanyStatus enum values from backend
const COMPANY_STATUSES = ['PENDING', 'ACTIVE', 'SUSPENDED', 'TRIAL', 'ARCHIVED', 'CANCELLED'];

const INITIAL_FORM_DATA = {
  name: '',
  legalName: '',
  email: '',
  phone: '',
  website: '',
  address: '',
  city: '',
  state: '',
  country: '',
  pincode: '',
  timezone: 'Asia/Kolkata',
  currency: 'INR',
};

const TIMEZONE_OPTIONS = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

const CURRENCY_OPTIONS = ['INR', 'USD', 'EUR', 'GBP', 'SGD', 'AUD', 'CAD'];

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

  // Create Company modal states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [formData, setFormData] = useState(INITIAL_FORM_DATA);
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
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
    setFormData(INITIAL_FORM_DATA);
    setFormErrors({});
    setSubmitError(null);
    setIsCreateModalOpen(true);
  };

  const closeCreateModal = () => {
    if (submitting) return;
    setIsCreateModalOpen(false);
    setFormData(INITIAL_FORM_DATA);
    setFormErrors({});
    setSubmitError(null);
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
    if (submitError) {
      setSubmitError(null);
    }
  };

  const validateForm = (data) => {
    const errors = {};
    const trimmedName = data.name.trim();
    const trimmedEmail = data.email.trim();
    const trimmedPhone = data.phone.trim();
    const trimmedLegalName = data.legalName.trim();
    const trimmedWebsite = data.website.trim();

    if (!trimmedName) {
      errors.name = 'Company name is required';
    } else if (trimmedName.length < 2) {
      errors.name = 'Company name must be at least 2 characters';
    } else if (trimmedName.length > 100) {
      errors.name = 'Company name must not exceed 100 characters';
    }

    if (trimmedLegalName && trimmedLegalName.length < 2) {
      errors.legalName = 'Legal name must be at least 2 characters';
    } else if (trimmedLegalName.length > 200) {
      errors.legalName = 'Legal name must not exceed 200 characters';
    }

    if (!trimmedEmail) {
      errors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = 'Invalid email format';
    }

    if (!trimmedPhone) {
      errors.phone = 'Phone number is required';
    } else if (trimmedPhone.length < 10) {
      errors.phone = 'Phone number must be at least 10 characters';
    } else if (trimmedPhone.length > 20) {
      errors.phone = 'Phone number must not exceed 20 characters';
    } else if (!/^[+]?[\d\s\-()]{10,20}$/.test(trimmedPhone)) {
      errors.phone = 'Invalid phone number format';
    }

    if (trimmedWebsite) {
      try {
        new URL(trimmedWebsite);
      } catch {
        errors.website = 'Invalid website URL (include https:// or http://)';
      }
    }

    if (data.address.trim().length > 500) {
      errors.address = 'Address must not exceed 500 characters';
    }
    if (data.city.trim().length > 100) {
      errors.city = 'City must not exceed 100 characters';
    }
    if (data.state.trim().length > 100) {
      errors.state = 'State must not exceed 100 characters';
    }
    if (data.country.trim().length > 100) {
      errors.country = 'Country must not exceed 100 characters';
    }
    if (data.pincode.trim().length > 20) {
      errors.pincode = 'Pincode must not exceed 20 characters';
    }

    return errors;
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const errors = validateForm(formData);
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    const payload = {
      name: formData.name.trim(),
      email: formData.email.trim(),
      phone: formData.phone.trim(),
      timezone: formData.timezone || 'Asia/Kolkata',
      currency: formData.currency || 'INR',
    };

    const optionalFields = [
      'legalName',
      'website',
      'address',
      'city',
      'state',
      'country',
      'pincode',
    ];
    optionalFields.forEach((field) => {
      const value = formData[field]?.trim();
      if (value) {
        payload[field] = value;
      }
    });

    setSubmitting(true);
    setSubmitError(null);

    try {
      const response = await adminCompanyService.create(payload);

      if (response.success && response.data?.company) {
        const createdCompany = response.data.company;
        setIsCreateModalOpen(false);
        setFormData(INITIAL_FORM_DATA);
        setFormErrors({});
        setSubmitError(null);
        setSuccessMessage(
          `Company "${createdCompany.name}" created successfully with status ${createdCompany.status}.`
        );
        await fetchCompanies();
      } else {
        setSubmitError(response.message || 'Failed to create company');
      }
    } catch (err) {
      setSubmitError(
        typeof err === 'string'
          ? err
          : err?.message || 'Unable to create company. Please check your input and try again.'
      );
    } finally {
      setSubmitting(false);
    }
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
                        <button
                          onClick={() => navigate(`/admin/companies/${company.id}`)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-400 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 rounded-lg transition"
                        >
                          <span>View</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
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

      {/* Create Company Modal */}
      {isCreateModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-company-modal-title"
        >
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h2
                    id="create-company-modal-title"
                    className="text-lg font-semibold text-slate-100"
                  >
                    Create Company
                  </h2>
                  <p className="text-xs text-slate-400">
                    Add a new tenant company to the platform
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeCreateModal}
                disabled={submitting}
                className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition disabled:opacity-50"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleCreateSubmit} noValidate className="flex flex-col flex-1 overflow-hidden">
              <div className="p-6 overflow-y-auto space-y-5">
                {submitError && (
                  <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-4 flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-rose-300">{submitError}</p>
                  </div>
                )}

                {/* Basic Info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="company-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Company Name <span className="text-rose-400">*</span>
                    </label>
                    <input
                      id="company-name"
                      name="name"
                      type="text"
                      value={formData.name}
                      onChange={handleFormChange}
                      disabled={submitting}
                      placeholder="Acme Corporation"
                      className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-50"
                    />
                    {formErrors.name && (
                      <p className="mt-1 text-xs text-rose-400">{formErrors.name}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="company-legalName" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Legal Name
                    </label>
                    <input
                      id="company-legalName"
                      name="legalName"
                      type="text"
                      value={formData.legalName}
                      onChange={handleFormChange}
                      disabled={submitting}
                      placeholder="Acme Corporation Pvt. Ltd."
                      className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-50"
                    />
                    {formErrors.legalName && (
                      <p className="mt-1 text-xs text-rose-400">{formErrors.legalName}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="company-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Email <span className="text-rose-400">*</span>
                    </label>
                    <input
                      id="company-email"
                      name="email"
                      type="email"
                      value={formData.email}
                      onChange={handleFormChange}
                      disabled={submitting}
                      placeholder="contact@acme.com"
                      className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-50"
                    />
                    {formErrors.email && (
                      <p className="mt-1 text-xs text-rose-400">{formErrors.email}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="company-phone" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Phone <span className="text-rose-400">*</span>
                    </label>
                    <input
                      id="company-phone"
                      name="phone"
                      type="tel"
                      value={formData.phone}
                      onChange={handleFormChange}
                      disabled={submitting}
                      placeholder="+91 9876543210"
                      className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-50"
                    />
                    {formErrors.phone && (
                      <p className="mt-1 text-xs text-rose-400">{formErrors.phone}</p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="company-website" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Website
                    </label>
                    <input
                      id="company-website"
                      name="website"
                      type="url"
                      value={formData.website}
                      onChange={handleFormChange}
                      disabled={submitting}
                      placeholder="https://acme.com"
                      className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-50"
                    />
                    {formErrors.website && (
                      <p className="mt-1 text-xs text-rose-400">{formErrors.website}</p>
                    )}
                  </div>
                </div>

                {/* Address Info */}
                <div className="pt-2 border-t border-slate-800/80">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                    Location & Regional Settings
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label htmlFor="company-address" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Address
                      </label>
                      <input
                        id="company-address"
                        name="address"
                        type="text"
                        value={formData.address}
                        onChange={handleFormChange}
                        disabled={submitting}
                        placeholder="123 Business Park, Suite 400"
                        className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-50"
                      />
                      {formErrors.address && (
                        <p className="mt-1 text-xs text-rose-400">{formErrors.address}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="company-city" className="block text-xs font-medium text-slate-300 mb-1.5">
                        City
                      </label>
                      <input
                        id="company-city"
                        name="city"
                        type="text"
                        value={formData.city}
                        onChange={handleFormChange}
                        disabled={submitting}
                        placeholder="Bengaluru"
                        className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-50"
                      />
                      {formErrors.city && (
                        <p className="mt-1 text-xs text-rose-400">{formErrors.city}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="company-state" className="block text-xs font-medium text-slate-300 mb-1.5">
                        State
                      </label>
                      <input
                        id="company-state"
                        name="state"
                        type="text"
                        value={formData.state}
                        onChange={handleFormChange}
                        disabled={submitting}
                        placeholder="Karnataka"
                        className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-50"
                      />
                      {formErrors.state && (
                        <p className="mt-1 text-xs text-rose-400">{formErrors.state}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="company-country" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Country
                      </label>
                      <input
                        id="company-country"
                        name="country"
                        type="text"
                        value={formData.country}
                        onChange={handleFormChange}
                        disabled={submitting}
                        placeholder="India"
                        className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-50"
                      />
                      {formErrors.country && (
                        <p className="mt-1 text-xs text-rose-400">{formErrors.country}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="company-pincode" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Pincode
                      </label>
                      <input
                        id="company-pincode"
                        name="pincode"
                        type="text"
                        value={formData.pincode}
                        onChange={handleFormChange}
                        disabled={submitting}
                        placeholder="560001"
                        className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-50"
                      />
                      {formErrors.pincode && (
                        <p className="mt-1 text-xs text-rose-400">{formErrors.pincode}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="company-timezone" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Timezone
                      </label>
                      <select
                        id="company-timezone"
                        name="timezone"
                        value={formData.timezone}
                        onChange={handleFormChange}
                        disabled={submitting}
                        className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-800 rounded-lg text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-50"
                      >
                        {TIMEZONE_OPTIONS.map((tz) => (
                          <option key={tz} value={tz}>
                            {tz}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="company-currency" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Currency
                      </label>
                      <select
                        id="company-currency"
                        name="currency"
                        value={formData.currency}
                        onChange={handleFormChange}
                        disabled={submitting}
                        className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-800 rounded-lg text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-50"
                      >
                        {CURRENCY_OPTIONS.map((curr) => (
                          <option key={curr} value={curr}>
                            {curr}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 border-t border-slate-800 bg-slate-900/80 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={closeCreateModal}
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <span>Create Company</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
