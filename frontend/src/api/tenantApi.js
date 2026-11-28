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
