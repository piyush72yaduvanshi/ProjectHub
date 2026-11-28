/**
 * Tenant API Service
 * Uses the existing tenant Axios instance in config/api.js
 */

import api from '../config/api';

export const tenantAuthService = {
  signup: (payload) => api.post('/auth/signup', payload),
  login: (email, password) => api.post('/auth/login', { email, password }),
  logout: () => api.post('/auth/logout'),
  getMe: () => api.get('/auth/me'),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (token, newPassword) => api.post('/auth/reset-password', { token, newPassword }),
  changePassword: (currentPassword, newPassword) =>
    api.post('/auth/change-password', { currentPassword, newPassword }),
  acceptInvitation: (token, name, password) =>
    api.post('/invitations/accept', { token, name, password }),
};

export const tenantUsersService = {
  getProfile: () => api.get('/tenant/users/me'),
  updateProfile: (data) => api.patch('/tenant/users/me', data),
  list: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/tenant/users${q ? `?${q}` : ''}`);
  },
  updateUser: (userId, data) => api.patch(`/tenant/users/${userId}`, data),
  changeStatus: (userId, status, reason) =>
    api.patch(`/tenant/users/${userId}/status`, { status, reason }),
};

export const tenantInvitationsService = {
  list: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/tenant/invitations${q ? `?${q}` : ''}`);
  },
  invite: (data) => api.post('/tenant/invitations', data),
  bulkInvite: (invitations) => api.post('/tenant/invitations/bulk', { invitations }),
  resend: (id) => api.post(`/tenant/invitations/${id}/resend`),
  revoke: (id) => api.delete(`/tenant/invitations/${id}`),
};

export const tenantRolesService = {
  listPermissions: () => api.get('/tenant/roles/permissions'),
  list: () => api.get('/tenant/roles'),
  create: (data) => api.post('/tenant/roles', data),
  update: (roleId, data) => api.patch(`/tenant/roles/${roleId}`, data),
  assignUserRoles: (userId, roleIds) => api.patch(`/tenant/roles/assign/${userId}`, { roleIds }),
};

export const tenantTeamsService = {
  listDepartments: () => api.get('/tenant/teams/departments'),
  createDepartment: (data) => api.post('/tenant/teams/departments', data),
  listTeams: () => api.get('/tenant/teams'),
  createTeam: (data) => api.post('/tenant/teams', data),
  addMember: (teamId, userId) => api.post(`/tenant/teams/${teamId}/members`, { userId }),
  removeMember: (teamId, userId) => api.delete(`/tenant/teams/${teamId}/members/${userId}`),
};

export const tenantSessionsService = {
  list: () => api.get('/tenant/sessions'),
  revoke: (sessionId) => api.delete(`/tenant/sessions/${sessionId}`),
  revokeOthers: () => api.post('/tenant/sessions/revoke-others'),
  listNotifications: () => api.get('/tenant/notifications'),
  markNotificationRead: (id) => api.patch(`/tenant/notifications/${id}/read`),
};

export const tenantBillingService = {
  listPlans: () => api.get('/tenant/billing/plans'),
  getOverview: () => api.get('/tenant/billing/overview'),
  updateProfile: (data) => api.patch('/tenant/billing/profile', data),
  subscribe: (data) => api.post('/tenant/billing/subscribe', data),
  changePlan: (data) => api.post('/tenant/billing/change-plan', data),
  verifyCheckout: (data) => api.post('/tenant/billing/checkout/verify', data),
  sandboxSign: (orderId) => api.post('/tenant/billing/checkout/sandbox-sign', { orderId }),
  cancel: (immediate = false) => api.post('/tenant/billing/cancel', { immediate }),
  reactivate: () => api.post('/tenant/billing/reactivate'),
  listInvoices: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/tenant/billing/invoices${q ? `?${q}` : ''}`);
  },
  downloadInvoiceHtml: (invoiceId) =>
    api.get(`/tenant/billing/invoices/${invoiceId}/download`, { responseType: 'text' }),
};

export const tenantProjectsService = {
  dashboard: () => api.get('/tenant/projects/dashboard'),
  list: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/tenant/projects${q ? `?${q}` : ''}`);
  },
  get: (id) => api.get(`/tenant/projects/${id}`),
  create: (data) => api.post('/tenant/projects', data),
  update: (id, data) => api.patch(`/tenant/projects/${id}`, data),
  archive: (id) => api.post(`/tenant/projects/${id}/archive`),
  restore: (id) => api.post(`/tenant/projects/${id}/restore`),
  addMember: (id, data) => api.post(`/tenant/projects/${id}/members`, data),
  transition: (id, data) => api.post(`/tenant/projects/${id}/transition`, data),
  deliver: (id, data) => api.post(`/tenant/projects/${id}/delivery`, data),
  addComment: (id, message) => api.post(`/tenant/projects/${id}/comments`, { message }),
};

export const tenantIntakeService = {
  listClients: () => api.get('/tenant/clients'),
  createClient: (data) => api.post('/tenant/clients', data),
  list: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/tenant/intake${q ? `?${q}` : ''}`);
  },
  create: (data) => api.post('/tenant/intake', data),
  review: (id, data) => api.patch(`/tenant/intake/${id}/review`, data),
  convert: (id, data = {}) => api.post(`/tenant/intake/${id}/convert`, data),
};

export const tenantQuotationsService = {
  list: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/tenant/quotations${q ? `?${q}` : ''}`);
  },
  create: (data) => api.post('/tenant/quotations', data),
  update: (id, data) => api.patch(`/tenant/quotations/${id}`, data),
  submit: (id) => api.post(`/tenant/quotations/${id}/submit`),
  approve: (id) => api.post(`/tenant/quotations/${id}/approve`),
  reject: (id, reason) => api.post(`/tenant/quotations/${id}/reject`, { reason }),
  revise: (id) => api.post(`/tenant/quotations/${id}/revise`),
  downloadHtml: (id) => api.get(`/tenant/quotations/${id}/pdf`, { responseType: 'text' }),
};

export const tenantLifecycleService = {
  getStudy: (projectId) => api.get(`/tenant/projects/${projectId}/study`),
  saveStudy: (projectId, data) => api.put(`/tenant/projects/${projectId}/study`, data),
  approveStudy: (projectId, notes) => api.post(`/tenant/projects/${projectId}/study/approve`, { notes }),
  getDocuments: (projectId) => api.get(`/tenant/projects/${projectId}/documents`),
  createDocumentVersion: (projectId, data) =>
    api.post(`/tenant/projects/${projectId}/documents/versions`, data),
  verifyDocumentVersion: (projectId, versionId, decision) =>
    api.post(`/tenant/projects/${projectId}/documents/versions/${versionId}/verify`, { decision }),
  listDesigns: (projectId) => api.get(`/tenant/projects/${projectId}/designs`),
  createDesign: (projectId, data) => api.post(`/tenant/projects/${projectId}/designs`, data),
  reviewDesign: (designId, data) => api.post(`/tenant/designs/${designId}/review`, data),
  listApprovals: () => api.get('/tenant/approvals'),
  requestReview: (projectId, data) => api.post(`/tenant/projects/${projectId}/reviews`, data),
  decideReview: (reviewId, data) => api.patch(`/tenant/reviews/${reviewId}`, data),
  publishProject: (projectId, reason) => api.post(`/tenant/projects/${projectId}/publish`, { reason }),
};

export const tenantExecutionService = {
  listTasks: (projectId, params = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/tenant/projects/${projectId}/tasks${q ? `?${q}` : ''}`);
  },
  createTask: (projectId, data) => api.post(`/tenant/projects/${projectId}/tasks`, data),
  updateTask: (taskId, data) => api.patch(`/tenant/tasks/${taskId}`, data),
  addComment: (taskId, message) => api.post(`/tenant/tasks/${taskId}/comments`, { message }),
};

export const tenantQaService = {
  getOverview: (projectId) => api.get(`/tenant/projects/${projectId}/qa`),
  createTestCase: (projectId, data) => api.post(`/tenant/projects/${projectId}/test-cases`, data),
  createTestRun: (projectId, data) => api.post(`/tenant/projects/${projectId}/test-runs`, data),
  executeTestCase: (runId, data) => api.post(`/tenant/test-runs/${runId}/execute`, data),
  createDefect: (projectId, data) => api.post(`/tenant/projects/${projectId}/defects`, data),
  updateDefect: (defectId, data) => api.patch(`/tenant/defects/${defectId}`, data),
  signoff: (projectId, data) => api.post(`/tenant/projects/${projectId}/qa-signoff`, data),
};

export const tenantFilesService = {
  list: () => api.get('/tenant/files'),
  upload: (data) => api.post('/tenant/files/upload', data),
  downloadBlob: (fileId) => api.get(`/tenant/files/${fileId}/download`, { responseType: 'blob' }),
  delete: (fileId) => api.delete(`/tenant/files/${fileId}`),
};
