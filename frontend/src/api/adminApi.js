/**
 * Admin API Client
 * Dedicated Axios instance for Platform Admin APIs
 * Completely separate from tenant authentication
 */

import axios from 'axios';

const adminApi = axios.create({
  baseURL: (import.meta.env.VITE_API_URL||import.meta.env.VITE_API_BASE_URL||(import.meta.env.PROD?'/api/v1':'http://localhost:5000/api/v1')),
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// Request Interceptor: Attach Admin JWT Token
adminApi.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('projecthub_admin_access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Handle errors
adminApi.interceptors.response.use(
  (response) => response.data,
  (error) => {
    return Promise.reject(error.response?.data || error.message);
  }
);

/**
 * Admin Authentication APIs
 */

export const adminAuthService = {
  /**
   * Login with admin credentials
   * @param {string} email
   * @param {string} password
   * @returns {Promise<Object>}
   */
  login: async (email, password) => {
    const response = await adminApi.post('/admin/auth/login', { email, password });
    return response;
  },

  /**
   * Get current admin profile
   * @returns {Promise<Object>}
   */
  getMe: async () => {
    const response = await adminApi.get('/admin/auth/me');
    return response;
  },

  /**
   * Refresh access token using refresh token
   * @param {string} refreshToken
   * @returns {Promise<Object>}
   */
  refresh: async (refreshToken) => {
    const response = await adminApi.post('/admin/auth/refresh', { refreshToken });
    return response;
  },

  /**
   * Logout admin session
   * @param {string} refreshToken
   * @returns {Promise<Object>}
   */
  logout: async (refreshToken) => {
    const response = await adminApi.post('/admin/auth/logout', { refreshToken });
    return response;
  },
};

/**
 * Admin Dashboard APIs
 */

export const adminDashboardService = {
  /**
   * Get dashboard summary statistics
   * @returns {Promise<Object>}
   */
  getSummary: async () => {
    const response = await adminApi.get('/admin/dashboard/summary');
    return response;
  },
};

/**
 * Admin Company APIs
 */

export const adminCompanyService = {
  /**
   * Get list of companies with pagination, search, filter, and sorting
   * @param {Object} params - Query parameters
   * @returns {Promise<Object>}
   */
  list: async (params = {}) => {
    const queryString = new URLSearchParams(params).toString();
    const url = `/admin/companies${queryString ? `?${queryString}` : ''}`;
    const response = await adminApi.get(url);
    return response;
  },

  /**
   * Get company details by ID
   * @param {string} companyId - Company UUID
   * @returns {Promise<Object>}
   */
  getDetails: async (companyId) => {
    const response = await adminApi.get(`/admin/companies/${companyId}`);
    return response;
  },

  /**
   * Create a new company (Super Admin only)
   * @param {Object} companyData - Company payload
   * @returns {Promise<Object>}
   */
  create: async (companyData) => {
    const response = await adminApi.post('/admin/companies', companyData);
    return response;
  },

  /**
   * Update company details (Super Admin only)
   * @param {string} companyId - Company UUID
   * @param {Object} companyData - Partial or full editable company payload
   * @returns {Promise<Object>}
   */
  update: async (companyId, companyData) => {
    const response = await adminApi.patch(`/admin/companies/${companyId}`, companyData);
    return response;
  },

  /**
   * Change company status (Super Admin only)
   * @param {string} companyId - Company UUID
   * @param {string} status - Target status (ACTIVE, SUSPENDED, etc.)
   * @param {string} [reason] - Optional reason for audit trail
   * @returns {Promise<Object>}
   */
  changeStatus: async (companyId, status, reason) => {
    const payload = { status };
    if (reason && reason.trim()) {
      payload.reason = reason.trim();
    }
    const response = await adminApi.patch(`/admin/companies/${companyId}/status`, payload);
    return response;
  },

  /**
   * Archive an eligible company (Super Admin only)
   * @param {string} companyId - Company UUID
   * @param {string} [reason] - Optional reason for audit trail
   * @returns {Promise<Object>}
   */
  archive: async (companyId, reason) => {
    const payload = reason && reason.trim() ? { reason: reason.trim() } : {};
    const response = await adminApi.post(`/admin/companies/${companyId}/archive`, payload);
    return response;
  },

  /**
   * Restore an archived company (Super Admin only)
   * @param {string} companyId - Company UUID
   * @param {string} [reason] - Optional reason for audit trail
   * @returns {Promise<Object>}
   */
  restore: async (companyId, reason) => {
    const payload = reason && reason.trim() ? { reason: reason.trim() } : {};
    const response = await adminApi.post(`/admin/companies/${companyId}/restore`, payload);
    return response;
  },

  /**
   * Get paginated read-only users directory for a company (Super Admin only)
   * @param {string} companyId - Company UUID
   * @param {Object} [params] - { page, limit, search, role, status, sortBy, sortOrder }
   * @returns {Promise<Object>}
   */
  listUsers: async (companyId, params = {}) => {
    const queryString = new URLSearchParams(params).toString();
    const url = `/admin/companies/${companyId}/users${queryString ? `?${queryString}` : ''}`;
    const response = await adminApi.get(url);
    return response;
  },

  /**
   * Get individual company user details (Super Admin only)
   * @param {string} companyId - Company UUID
   * @param {string} userId - User UUID
   * @returns {Promise<Object>}
   */
  getUserDetails: async (companyId, userId) => {
    const response = await adminApi.get(`/admin/companies/${companyId}/users/${userId}`);
    return response;
  },

  /**
   * Change a company user's account status (Super Admin only)
   * @param {string} companyId - Company UUID
   * @param {string} userId - User UUID
   * @param {string} status - Target status (SUSPENDED, INACTIVE, ACTIVE)
   * @param {string} [reason] - Optional reason for audit log
   * @returns {Promise<Object>}
   */
  changeUserStatus: async (companyId, userId, status, reason) => {
    const payload = { status };
    if (reason && reason.trim()) {
      payload.reason = reason.trim();
    }
    const response = await adminApi.patch(
      `/admin/companies/${companyId}/users/${userId}/status`,
      payload
    );
    return response;
  },

  /**
   * Assign / update tenant roles for a company user (Super Admin only)
   * @param {string} companyId - Company UUID
   * @param {string} userId - User UUID
   * @param {string[]} roleIds - Array of tenant Role UUIDs
   * @param {string} [reason] - Optional reason for audit log
   * @returns {Promise<Object>}
   */
  updateUserRoles: async (companyId, userId, roleIds, reason) => {
    const payload = { roleIds };
    if (reason && reason.trim()) {
      payload.reason = reason.trim();
    }
    const response = await adminApi.patch(
      `/admin/companies/${companyId}/users/${userId}/role`,
      payload
    );
    return response;
  },
};

export const adminPlanService = {
  list: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return adminApi.get(`/admin/plans${q ? `?${q}` : ''}`);
  },
  getDetails: (id) => adminApi.get(`/admin/plans/${id}`),
  create: (data) => adminApi.post('/admin/plans', data),
  update: (id, data) => adminApi.patch(`/admin/plans/${id}`, data),
  changeStatus: (id, status) => adminApi.patch(`/admin/plans/${id}/status`, { status }),
  delete: (id) => adminApi.delete(`/admin/plans/${id}`),
  getLimits: (id) => adminApi.get(`/admin/plans/${id}/limits`),
  createLimit: (id, data) => adminApi.post(`/admin/plans/${id}/limits`, data),
};

export const adminSubscriptionService = {
  list: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return adminApi.get(`/admin/subscriptions${q ? `?${q}` : ''}`);
  },
  expiring: (withinDays = 7) => adminApi.get(`/admin/subscriptions/expiring?withinDays=${withinDays}`),
  getDetails: (id) => adminApi.get(`/admin/subscriptions/${id}`),
  create: (data) => adminApi.post('/admin/subscriptions', data),
  changeStatus: (id, status) => adminApi.patch(`/admin/subscriptions/${id}/status`, { status }),
  renew: (id) => adminApi.post(`/admin/subscriptions/${id}/renew`),
};

export const adminBillingService = {
  listInvoices: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return adminApi.get(`/admin/billing/invoices${q ? `?${q}` : ''}`);
  },
  outstandingInvoices: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return adminApi.get(`/admin/billing/invoices/outstanding${q ? `?${q}` : ''}`);
  },
  updateInvoiceStatus: (id, status) => adminApi.patch(`/admin/billing/invoices/${id}/status`, { status }),
  downloadInvoiceHtml: (id) =>
    adminApi.get(`/admin/billing/invoices/${id}/download`, { responseType: 'text' }),
  listPayments: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return adminApi.get(`/admin/billing/payments${q ? `?${q}` : ''}`);
  },
  refundPayment: (id, data) => adminApi.post(`/admin/billing/payments/${id}/refund`, data),
  revenueAnalytics: (dateFrom, dateTo, groupBy = 'day') =>
    adminApi.get(
      `/admin/billing/revenue?dateFrom=${encodeURIComponent(dateFrom)}&dateTo=${encodeURIComponent(dateTo)}&groupBy=${groupBy}`
    ),
  runJobs: () => adminApi.post('/admin/billing/jobs/run'),
};

export const adminOperationsService = {
  getOverview: () => adminApi.get('/admin/operations/overview'),
  listJobs: () => adminApi.get('/admin/operations/jobs'),
  runJob: (jobName) => adminApi.post(`/admin/operations/jobs/${jobName}/run`),
};

export const adminAnalyticsService = {
  getOverview: (range = '30d') => adminApi.get(`/admin/analytics/overview?range=${range}`),
  exportCsv: (range = '30d') =>
    adminApi.get(`/admin/analytics/export?range=${range}`, { responseType: 'text' }),
};

export default adminApi;

export const adminSiteConfigService = {
  get: () => adminApi.get('/admin/site-config'),
  update: (config) => adminApi.put('/admin/site-config', config),
  createCoupon: (data) => adminApi.post('/admin/site-config/coupons', data),
  updateCoupon: (id, data) => adminApi.patch(`/admin/site-config/coupons/${id}`, data),
  deleteCoupon: (id) => adminApi.delete(`/admin/site-config/coupons/${id}`),
  updateReferral: (data) => adminApi.put('/admin/site-config/referral', data),
};

export const adminSupportService = {
  getSummary: () => adminApi.get('/admin/support/summary'),
  listTickets: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return adminApi.get(`/admin/support/tickets${q ? `?${q}` : ''}`);
  },
  updateTicket: (id, data) => adminApi.patch(`/admin/support/tickets/${id}`, data),
  addComment: (id, data) => adminApi.post(`/admin/support/tickets/${id}/comments`, data),
};
