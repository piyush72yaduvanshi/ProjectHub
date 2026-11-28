/**
 * Admin API Client
 * Dedicated Axios instance for Platform Admin APIs
 * Completely separate from tenant authentication
 */

import axios from 'axios';

const adminApi = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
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
};

export default adminApi;
