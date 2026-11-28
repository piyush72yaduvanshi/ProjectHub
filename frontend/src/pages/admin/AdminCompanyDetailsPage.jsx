/**
 * Admin Company Details Page
 * Read-only view of company information
 */

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import AdminLayout from '../../components/admin/AdminLayout';
import CompanyFormModal from '../../components/admin/CompanyFormModal';
import CompanyStatusModal from '../../components/admin/CompanyStatusModal';
import CompanyArchiveModal from '../../components/admin/CompanyArchiveModal';
import { adminCompanyService } from '../../api/adminApi';
import { useAdminAuth } from '../../context/AdminAuthContext';
import {
  ArrowLeft,
  Building2,
  Mail,
  Phone,
  Globe,
  MapPin,
  Calendar,
  Users,
  FolderKanban,
  CreditCard,
  AlertCircle,
  RefreshCw,
  Pencil,
  PauseCircle,
  RotateCcw,
  Archive,
  ArchiveRestore,
  CheckCircle2,
  X,
} from 'lucide-react';

export default function AdminCompanyDetailsPage() {
  const { companyId } = useParams();
  const navigate = useNavigate();
  const { admin } = useAdminAuth();
  const isSuperAdmin = admin?.role === 'SUPER_ADMIN';

  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [statusModalState, setStatusModalState] = useState({
    isOpen: false,
    targetStatus: null,
  });
  const [archiveModalState, setArchiveModalState] = useState({
    isOpen: false,
    mode: 'archive',
  });
  const [successMessage, setSuccessMessage] = useState(null);

  useEffect(() => {
    fetchCompanyDetails();
  }, [companyId]);

  const fetchCompanyDetails = async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);

    try {
      const response = await adminCompanyService.getDetails(companyId);

      if (response.success && response.data.company) {
        setCompany(response.data.company);
      } else {
        setError('Failed to load company details');
      }
    } catch (err) {
      console.error('Company details API error:', err);

      if (err.code === 'COMPANY_NOT_FOUND') {
        setNotFound(true);
      } else {
        setError(err.message || 'Unable to load company details');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = () => {
    fetchCompanyDetails();
  };

  const handleBackToList = () => {
    navigate('/admin/companies');
  };

  const handleEditSuccess = async (updatedCompany) => {
    setIsEditModalOpen(false);
    setSuccessMessage(`Company "${updatedCompany.name}" updated successfully.`);
    await fetchCompanyDetails();
  };

  const handleStatusSuccess = async (updatedCompany) => {
    setStatusModalState({ isOpen: false, targetStatus: null });
    setSuccessMessage(
      `Company "${updatedCompany.name}" status updated to ${updatedCompany.status}.`
    );
    await fetchCompanyDetails();
  };

  const handleArchiveSuccess = async (updatedCompany, mode) => {
    setArchiveModalState({ isOpen: false, mode: 'archive' });
    setSuccessMessage(
      mode === 'restore'
        ? `Company "${updatedCompany.name}" restored to ${updatedCompany.status}.`
        : `Company "${updatedCompany.name}" archived successfully.`
    );
    await fetchCompanyDetails();
  };

  const getEligibleStatusAction = (status) => {
    if (status === 'PENDING' || status === 'TRIAL') {
      return {
        label: 'Activate',
        targetStatus: 'ACTIVE',
        Icon: CheckCircle2,
        className:
          'text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30',
      };
    }
    if (status === 'ACTIVE') {
      return {
        label: 'Suspend',
        targetStatus: 'SUSPENDED',
        Icon: PauseCircle,
        className:
          'text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30',
      };
    }
    if (status === 'SUSPENDED') {
      return {
        label: 'Reactivate',
        targetStatus: 'ACTIVE',
        Icon: RotateCcw,
        className:
          'text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30',
      };
    }
    return null;
  };

  // Format date
  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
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

  // Loading State
  if (loading) {
    return (
      <AdminLayout>
        <div className="p-6 max-w-5xl mx-auto">
          <div className="mb-6">
            <div className="h-6 w-32 bg-slate-800 animate-pulse rounded mb-4" />
            <div className="h-8 w-64 bg-slate-800 animate-pulse rounded" />
          </div>

          <div className="space-y-6">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="bg-slate-900/50 border border-slate-800 rounded-xl p-6">
                <div className="h-6 w-48 bg-slate-800 animate-pulse rounded mb-4" />
                <div className="space-y-3">
                  <div className="h-4 w-full bg-slate-800 animate-pulse rounded" />
                  <div className="h-4 w-3/4 bg-slate-800 animate-pulse rounded" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </AdminLayout>
    );
  }

  // Not Found State
  if (notFound) {
    return (
      <AdminLayout>
        <div className="p-6 max-w-5xl mx-auto">
          <div className="flex flex-col items-center justify-center min-h-[60vh]">
            <div className="w-20 h-20 rounded-2xl bg-slate-800/50 border border-slate-700 flex items-center justify-center mb-6">
              <Building2 className="w-10 h-10 text-slate-500" />
            </div>
            <h2 className="text-2xl font-bold text-slate-100 mb-2">
              Company Not Found
            </h2>
            <p className="text-slate-400 mb-6 text-center max-w-md">
              The company you're looking for doesn't exist or has been removed.
            </p>
            <button
              onClick={handleBackToList}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Companies</span>
            </button>
          </div>
        </div>
      </AdminLayout>
    );
  }

  // Error State
  if (error) {
    return (
      <AdminLayout>
        <div className="p-6 max-w-5xl mx-auto">
          <div className="mb-6">
            <Link
              to="/admin/companies"
              className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-slate-300 mb-4"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Companies</span>
            </Link>
          </div>

          <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-6">
            <div className="flex items-start gap-4">
              <AlertCircle className="w-6 h-6 text-rose-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-rose-400 mb-2">
                  Unable to load company details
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
        </div>
      </AdminLayout>
    );
  }

  // Success State
  return (
    <AdminLayout>
      <div className="p-6 max-w-5xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <Link
            to="/admin/companies"
            className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-slate-300 mb-4 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Companies</span>
          </Link>

          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 font-bold text-2xl">
                {company.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <h1 className="text-2xl font-bold text-slate-100 mb-1">
                  {company.name}
                </h1>
                <p className="text-sm text-slate-400">@{company.slug}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`inline-flex items-center px-3 py-1.5 rounded-lg text-sm font-medium border ${getStatusColor(
                  company.status
                )}`}
              >
                {company.status}
              </span>

              {isSuperAdmin && (() => {
                const statusAction = getEligibleStatusAction(company.status);
                if (!statusAction) return null;
                const { label, targetStatus, Icon, className } = statusAction;
                return (
                  <button
                    type="button"
                    onClick={() => setStatusModalState({ isOpen: true, targetStatus })}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition cursor-pointer ${className}`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </button>
                );
              })()}

              {isSuperAdmin && company.status === 'ACTIVE' && (
                <button
                  type="button"
                  onClick={() => setArchiveModalState({ isOpen: true, mode: 'archive' })}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 rounded-lg transition cursor-pointer"
                >
                  <Archive className="w-4 h-4" />
                  <span>Archive Company</span>
                </button>
              )}

              {isSuperAdmin && company.status === 'ARCHIVED' && (
                <button
                  type="button"
                  onClick={() => setArchiveModalState({ isOpen: true, mode: 'restore' })}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded-lg transition cursor-pointer"
                >
                  <ArchiveRestore className="w-4 h-4" />
                  <span>Restore Company</span>
                </button>
              )}

              {isSuperAdmin && (
                <Link
                  to={`/admin/companies/${company.id}/users`}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition"
                >
                  <Users className="w-4 h-4" />
                  <span>View Users</span>
                </Link>
              )}

              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition shadow-sm cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                  <span>Edit Company</span>
                </button>
              )}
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

        {/* Summary Cards */}
        {company.summary && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-slate-100">
                    {company.summary.totalUsers}
                  </p>
                  <p className="text-xs text-slate-400">Total Users</p>
                </div>
              </div>
            </div>

            <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
                  <FolderKanban className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-slate-100">
                    {company.summary.totalProjects}
                  </p>
                  <p className="text-xs text-slate-400">Total Projects</p>
                </div>
              </div>
            </div>

            <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-slate-100">
                    {company.summary.totalSubscriptions}
                  </p>
                  <p className="text-xs text-slate-400">Subscriptions</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Company Information */}
        <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-6 mb-6">
          <h2 className="text-lg font-semibold text-slate-100 mb-4">
            Company Information
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs text-slate-500 mb-1">
                Company Name
              </label>
              <p className="text-sm text-slate-200">{company.name}</p>
            </div>

            {company.legalName && (
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  Legal Name
                </label>
                <p className="text-sm text-slate-200">{company.legalName}</p>
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-500 mb-1">Slug</label>
              <p className="text-sm text-slate-200 font-mono">{company.slug}</p>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">
                Onboarding
              </label>
              <p className="text-sm text-slate-200">
                {company.onboardingCompleted ? '✓ Completed' : '○ Pending'}
              </p>
            </div>
          </div>
        </div>

        {/* Contact Information */}
        <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-6 mb-6">
          <h2 className="text-lg font-semibold text-slate-100 mb-4">
            Contact Information
          </h2>

          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Mail className="w-5 h-5 text-slate-500" />
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  Email
                </label>
                <p className="text-sm text-slate-200">{company.email}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Phone className="w-5 h-5 text-slate-500" />
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  Phone
                </label>
                <p className="text-sm text-slate-200">{company.phone}</p>
              </div>
            </div>

            {company.website && (
              <div className="flex items-center gap-3">
                <Globe className="w-5 h-5 text-slate-500" />
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    Website
                  </label>
                  <a
                    href={company.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-indigo-400 hover:text-indigo-300 transition"
                  >
                    {company.website}
                  </a>
                </div>
              </div>
            )}

            {(company.address || company.city || company.country) && (
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-slate-500 mt-0.5" />
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    Address
                  </label>
                  <div className="text-sm text-slate-200">
                    {company.address && <p>{company.address}</p>}
                    <p>
                      {[company.city, company.state, company.country]
                        .filter(Boolean)
                        .join(', ')}
                      {company.pincode && ` - ${company.pincode}`}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* System Information */}
        <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-slate-100 mb-4">
            System Information
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs text-slate-500 mb-1">
                Company ID
              </label>
              <p className="text-sm text-slate-200 font-mono">{company.id}</p>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">
                Timezone
              </label>
              <p className="text-sm text-slate-200">{company.timezone}</p>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">
                Currency
              </label>
              <p className="text-sm text-slate-200">{company.currency}</p>
            </div>

            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-slate-500" />
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  Created At
                </label>
                <p className="text-sm text-slate-200">
                  {formatDate(company.createdAt)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-slate-500" />
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  Updated At
                </label>
                <p className="text-sm text-slate-200">
                  {formatDate(company.updatedAt)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <CompanyFormModal
        isOpen={isEditModalOpen}
        mode="edit"
        initialCompany={company}
        onClose={() => setIsEditModalOpen(false)}
        onSuccess={handleEditSuccess}
      />

      <CompanyStatusModal
        isOpen={statusModalState.isOpen}
        company={company}
        targetStatus={statusModalState.targetStatus}
        onClose={() => setStatusModalState({ isOpen: false, targetStatus: null })}
        onSuccess={handleStatusSuccess}
      />

      <CompanyArchiveModal
        isOpen={archiveModalState.isOpen}
        mode={archiveModalState.mode}
        company={company}
        onClose={() => setArchiveModalState({ isOpen: false, mode: 'archive' })}
        onSuccess={handleArchiveSuccess}
      />
    </AdminLayout>
  );
}
