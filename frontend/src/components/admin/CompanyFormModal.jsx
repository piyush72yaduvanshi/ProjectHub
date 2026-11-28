/**
 * Company Form Modal
 * Reusable modal for creating and editing companies (Super Admin only)
 */

import React, { useState, useEffect } from 'react';
import { adminCompanyService } from '../../api/adminApi';
import {
  Building2,
  X,
  AlertCircle,
  Loader2,
} from 'lucide-react';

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

const NULLABLE_OPTIONAL_FIELDS = [
  'legalName',
  'website',
  'address',
  'city',
  'state',
  'country',
  'pincode',
];

function mapCompanyToFormData(company) {
  if (!company) return INITIAL_FORM_DATA;
  return {
    name: company.name || '',
    legalName: company.legalName || '',
    email: company.email || '',
    phone: company.phone || '',
    website: company.website || '',
    address: company.address || '',
    city: company.city || '',
    state: company.state || '',
    country: company.country || '',
    pincode: company.pincode || '',
    timezone: company.timezone || 'Asia/Kolkata',
    currency: company.currency || 'INR',
  };
}

export default function CompanyFormModal({
  isOpen,
  mode = 'create',
  initialCompany = null,
  loadingDetails = false,
  detailsError = null,
  onClose,
  onSuccess,
}) {
  const isEdit = mode === 'edit';
  const [formData, setFormData] = useState(INITIAL_FORM_DATA);
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormErrors({});
    setSubmitError(null);
    if (isEdit && initialCompany) {
      setFormData(mapCompanyToFormData(initialCompany));
    } else if (!isEdit) {
      setFormData(INITIAL_FORM_DATA);
    }
  }, [isOpen, isEdit, initialCompany]);

  if (!isOpen) {
    return null;
  }

  const handleClose = () => {
    if (submitting) return;
    setFormErrors({});
    setSubmitError(null);
    onClose();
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || loadingDetails) return;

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

    NULLABLE_OPTIONAL_FIELDS.forEach((field) => {
      const value = formData[field]?.trim();
      if (value) {
        payload[field] = value;
      } else if (isEdit && initialCompany?.[field]) {
        // Explicitly clear previously populated nullable field
        payload[field] = null;
      }
    });

    setSubmitting(true);
    setSubmitError(null);

    try {
      const response = isEdit
        ? await adminCompanyService.update(initialCompany.id, payload)
        : await adminCompanyService.create(payload);

      if (response.success && response.data?.company) {
        const savedCompany = response.data.company;
        setFormErrors({});
        setSubmitError(null);
        if (!isEdit) {
          setFormData(INITIAL_FORM_DATA);
        }
        onSuccess(savedCompany, mode);
      } else {
        setSubmitError(
          response.message || `Failed to ${isEdit ? 'update' : 'create'} company`
        );
      }
    } catch (err) {
      setSubmitError(
        typeof err === 'string'
          ? err
          : err?.message ||
              `Unable to ${isEdit ? 'update' : 'create'} company. Please check your input and try again.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const disabled = submitting || loadingDetails;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="company-form-modal-title"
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
                id="company-form-modal-title"
                className="text-lg font-semibold text-slate-100"
              >
                {isEdit ? 'Edit Company' : 'Create Company'}
              </h2>
              <p className="text-xs text-slate-400">
                {isEdit
                  ? 'Update company profile and regional settings'
                  : 'Add a new tenant company to the platform'}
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

        {/* Modal Body */}
        {loadingDetails ? (
          <div className="p-10 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-7 h-7 text-indigo-400 animate-spin" />
            <p className="text-sm text-slate-400">Loading company details...</p>
          </div>
        ) : detailsError ? (
          <div className="p-6">
            <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-rose-300">{detailsError}</p>
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="flex flex-col flex-1 overflow-hidden">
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
                    disabled={disabled}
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
                    disabled={disabled}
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
                    disabled={disabled}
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
                    disabled={disabled}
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
                    disabled={disabled}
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
                      disabled={disabled}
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
                      disabled={disabled}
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
                      disabled={disabled}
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
                      disabled={disabled}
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
                      disabled={disabled}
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
                      disabled={disabled}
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
                      disabled={disabled}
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
                onClick={handleClose}
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={disabled}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isEdit ? 'Saving...' : 'Creating...'}</span>
                  </>
                ) : (
                  <span>{isEdit ? 'Save Changes' : 'Create Company'}</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
