/**
 * Tenant API Service
 * Uses the existing tenant Axios instance in config/api.js
 */

import api from '../config/api';
import axios from 'axios';
const customerApi=axios.create({baseURL:(import.meta.env.VITE_API_URL||import.meta.env.VITE_API_BASE_URL||(import.meta.env.PROD?'/api/v1':'http://localhost:5000/api/v1')),timeout:15000});
customerApi.interceptors.response.use(r=>r.data,e=>Promise.reject(e.response?.data||e));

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
  activity: (id,data) => api.post(`/tenant/intake/${id}/activities`,data),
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
  designActivity: (projectId) => api.get(`/tenant/workspaces/${projectId}/design-activity`),
  listDesigns: (projectId) => api.get(`/tenant/projects/${projectId}/designs`),
  createDesign: (projectId, data) => api.post(`/tenant/projects/${projectId}/designs`, data),
  createDesignVersion: (designId,data) => api.post(`/tenant/designs/${designId}/versions`,data),
  reviewDesign: (designId, data) => api.post(`/tenant/designs/${designId}/review`, data),
  listApprovals: () => api.get('/tenant/approvals'),
  listReviewers: (projectId) => api.get(`/tenant/projects/${projectId}/reviewers`),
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
  completeRun: (runId) => api.post(`/tenant/test-runs/${runId}/complete`, {}),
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

export const tenantChatService = {
  directory: (params = {}) => api.get('/tenant/chat/directory?' + new URLSearchParams(params).toString()),
  listConversations: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/tenant/chat/conversations${q ? `?${q}` : ''}`);
  },
  createConversation: (data) => api.post('/tenant/chat/conversations', data),
  listMessages: (convId, params = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/tenant/chat/conversations/${convId}/messages${q ? `?${q}` : ''}`);
  },
  sendMessage: (convId, data) => api.post(`/tenant/chat/conversations/${convId}/messages`, data),
  editMessage: (msgId, body) => api.patch(`/tenant/chat/messages/${msgId}`, { body }),
  deleteMessage: (msgId) => api.delete(`/tenant/chat/messages/${msgId}`),
  toggleReaction: (msgId, emoji) => api.post(`/tenant/chat/messages/${msgId}/reactions`, { emoji }),
  archiveConversation: (convId) => api.post(`/tenant/chat/conversations/${convId}/archive`),
};

export const tenantSupportService = {
  dashboard: () => api.get('/tenant/support/dashboard'),
  listTickets: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/tenant/support/tickets${q ? `?${q}` : ''}`);
  },
  createTicket: (data) => api.post('/tenant/support/tickets', data),
  updateTicket: (id, data) => api.patch(`/tenant/support/tickets/${id}`, data),
  addComment: (id, data) => api.post(`/tenant/support/tickets/${id}/comments`, data),
};

export const tenantCalendarService = {
  listEvents: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return api.get(`/tenant/calendar/events${q ? `?${q}` : ''}`);
  },
  createEvent: (data) => api.post('/tenant/calendar/events', data),
  cancelEvent: (id) => api.post(`/tenant/calendar/events/${id}/cancel`),
};

export const tenantNotificationCenterService = {
  list: () => api.get('/tenant/notifications'),
  markRead: (id) => api.patch(`/tenant/notifications/${id}/read`),
  markAllRead: () => api.post('/tenant/notifications/read-all'),
  getPreferences: () => api.get('/tenant/notifications/preferences'),
  updatePreferences: (data) => api.patch('/tenant/notifications/preferences', data),
};

export const tenantIntegrationsService = {
  listApiKeys: () => api.get('/tenant/integrations/api-keys'),
  createApiKey: (data) => api.post('/tenant/integrations/api-keys', data),
  revokeApiKey: (id) => api.post(`/tenant/integrations/api-keys/${id}/revoke`),
  listWebhooks: () => api.get('/tenant/integrations/webhooks'),
  createWebhook: (data) => api.post('/tenant/integrations/webhooks', data),
  toggleWebhook: (id) => api.patch(`/tenant/integrations/webhooks/${id}/toggle`),
  listAutomation: () => api.get('/tenant/integrations/automation'),
  createAutomation: (data) => api.post('/tenant/integrations/automation', data),
  executeAutomation: (id) => api.post(`/tenant/integrations/automation/${id}/execute`, {}),
};

export const customerPortalApi = {
  inviteCustomer: (data) => api.post('/customer/invite', data),
  activate: (token, password) => customerApi.post('/customer/activate', { token, password }),
  login: (email, password) => customerApi.post('/customer/login', { email, password }),
  getMe: (custToken) =>
    customerApi.get('/customer/me', { headers: { Authorization: `Bearer ${custToken}` } }),
  logout: token => customerApi.post('/customer/logout',{}, {headers:{Authorization:'Bearer '+token}}),
  getProject: (token,id)=>customerApi.get('/customer/projects/'+id,{headers:{Authorization:'Bearer '+token}}),
  replyTicket: (token,id,body)=>customerApi.post('/customer/tickets/'+id+'/comments',{body},{headers:{Authorization:'Bearer '+token}}),
  listInvoices: token=>customerApi.get('/customer/invoices',{headers:{Authorization:'Bearer '+token}}),
  delivery:(token,id)=>customerApi.get('/customer/projects/'+id+'/delivery',{headers:{Authorization:'Bearer '+token}}),
  downloadResource:(token,id,resourceId)=>customerApi.get('/customer/projects/'+id+'/delivery/resources/'+resourceId+'/download',{headers:{Authorization:'Bearer '+token},responseType:'blob'}),
  listProjects: (custToken) =>
    customerApi.get('/customer/projects', { headers: { Authorization: `Bearer ${custToken}` } }),
  listQuotations: (custToken) =>
    customerApi.get('/customer/quotations', { headers: { Authorization: `Bearer ${custToken}` } }),
  respondQuotation: (custToken, id, decision) =>
    customerApi.post(`/customer/quotations/${id}/respond`, { decision }, { headers: { Authorization: `Bearer ${custToken}` } }),
  listTickets: (custToken) =>
    customerApi.get('/customer/tickets', { headers: { Authorization: `Bearer ${custToken}` } }),
  createTicket: (custToken, data) =>
    customerApi.post('/customer/tickets', data, { headers: { Authorization: `Bearer ${custToken}` } }),
};

export const tenantAnalyticsService = {
  getOverview: (range = '30d') => api.get(`/tenant/analytics/overview?range=${range}`),
  exportCsv: (range = '30d') =>
    api.get(`/tenant/analytics/export?range=${range}`, { responseType: 'text' }),
};

export const publicSiteService = {
  getSiteConfig: () => api.get('/public/site-config'),
  getPlans: () => api.get('/public/plans'),
  getPlatformStats: () => api.get('/public/platform-stats'),
  validateCoupon: (code, amount) => api.post('/tenant/billing/validate-coupon', { code, amount }),
  getReferrals: () => api.get('/tenant/billing/referrals'),
};

export const tenantCopilotService = {
  capabilities: () => api.get('/tenant/ai/capabilities'),
  generate: (projectId, payload) => api.post('/tenant/ai/projects/'+projectId+'/draft', payload, { timeout: 35000 }),
  history: (projectId) => api.get('/tenant/ai/projects/'+projectId+'/history'),
};

export const tenantFinanceService={previewStatement:body=>api.post('/tenant/finance/statement/preview',body),applyStatement:body=>api.post('/tenant/finance/statement/apply',body),list:(params={})=>api.get('/tenant/finance/',{params}),record:body=>api.post('/tenant/finance/',body),reconcile:(id,body)=>api.post('/tenant/finance/'+id+'/reconcile',body)};
export const tenantWorkspaceService = {
  summary: () => api.get("/tenant/workspaces/role-summary"),
  askRole: question => api.post("/tenant/workspaces/role-assistant",{question}),
  list: (params={}) => api.get("/tenant/workspaces/", {params}),
  get: id => api.get('/tenant/workspaces/'+id),
  createTask: (id,data) => api.post('/tenant/workspaces/'+id+'/tasks',data),
  updateTask: (id,taskId,data) => api.patch('/tenant/workspaces/'+id+'/tasks/'+taskId,data),
  createSprint: (id,data) => api.post('/tenant/workspaces/'+id+'/sprints',data),
  updateSprint: (id,sprintId,data) => api.patch('/tenant/workspaces/'+id+'/sprints/'+sprintId,data),
  assistantCapabilities: id => api.get('/tenant/workspaces/'+id+'/assistant/capabilities'),
  ask: (id,data) => api.post('/tenant/workspaces/'+id+'/assistant',data,{timeout:data.useCorpus?120000:50000}),
  corpusStatus: id=>api.get('/tenant/workspaces/'+id+'/assistant/corpus',{timeout:35000}),
  indexCorpus: id=>api.post('/tenant/workspaces/'+id+'/assistant/corpus/index',{consent:true},{timeout:90000}),
  clearVectorCache: id=>api.delete('/tenant/workspaces/'+id+'/assistant/vector-cache'),
};
export const tenantDeliveryService={
 get:id=>api.get('/tenant/workspaces/'+id+'/delivery'),
 create:(id,path,data)=>api.post('/tenant/workspaces/'+id+'/delivery/'+path,data),
 change:(id,path,data)=>api.patch('/tenant/workspaces/'+id+'/delivery/'+path,data),
 remove:(id,path)=>api.delete('/tenant/workspaces/'+id+'/delivery/'+path),
 readiness:(id,releaseId)=>api.get('/tenant/workspaces/'+id+'/delivery/releases/'+releaseId+'/readiness')
};

export const tenantWorkLogService={
 list:(id,params={})=>api.get('/tenant/workspaces/'+id+'/worklogs',{params}),
 submit:(id,data)=>api.post('/tenant/workspaces/'+id+'/worklogs',data),
 decide:(id,entryId,data)=>api.patch('/tenant/workspaces/'+id+'/worklogs/'+entryId,data)
};

export const tenantAdvancedService={
 get:(id,kind)=>api.get('/tenant/workspaces/'+id+'/'+kind),
 create:(id,kind,data)=>api.post('/tenant/workspaces/'+id+'/'+kind,data),
 decide:(id,kind,entryId,data)=>api.patch('/tenant/workspaces/'+id+'/'+kind+'/'+entryId,data)
};

export const tenantLeaveService={
 list:id=>api.get('/tenant/workspaces/'+id+'/leave'),
 request:(id,data)=>api.post('/tenant/workspaces/'+id+'/leave',data),
 decide:(id,leaveId,data)=>api.patch('/tenant/workspaces/'+id+'/leave/'+leaveId,data)
};
export const tenantCapacityService={
 allocate:(projectId,sprintId,action,data)=>api.post('/tenant/workspaces/'+projectId+'/sprints/'+sprintId+'/allocate/'+action,data),
 forecast:(projectId,sprintId,body)=>api.post('/tenant/workspaces/'+projectId+'/sprints/'+sprintId+'/calendar-forecast',body),
 portfolio:body=>api.post('/tenant/workspaces/portfolio-capacity',body),
 get:(projectId,sprintId)=>api.get('/tenant/workspaces/'+projectId+'/sprints/'+sprintId+'/capacity'),
 save:(projectId,sprintId,data)=>api.put('/tenant/workspaces/'+projectId+'/sprints/'+sprintId+'/capacity',data)
};
export const tenantClientDeliveryService={
 get:id=>api.get('/tenant/workspaces/'+id+'/client-delivery'),
 share:(id,data)=>api.post('/tenant/workspaces/'+id+'/client-delivery/resources',data),
 revoke:(id,resourceId)=>api.delete('/tenant/workspaces/'+id+'/client-delivery/resources/'+resourceId),
 meeting:(id,data)=>api.post('/tenant/workspaces/'+id+'/client-delivery/meetings',data),
 cancel:(id,meetingId,data)=>api.patch('/tenant/workspaces/'+id+'/client-delivery/meetings/'+meetingId+'/cancel',data),
};

export const tenantTaskRuleService={
 get:id=>api.get('/tenant/workspaces/'+id+'/task-rules'),
 save:(id,data)=>api.put('/tenant/workspaces/'+id+'/task-rules',data)
};

export const tenantQualityLearningService={
 quality:(id,params={})=>api.get('/tenant/workspaces/'+id+'/qa-automation',{params}),
 createEnvironment:(id,data)=>api.post('/tenant/workspaces/'+id+'/qa-environments',data),
 retireEnvironment:(id,envId,data)=>api.patch('/tenant/workspaces/'+id+'/qa-environments/'+envId,data),
 importReport:(id,data)=>api.post('/tenant/workspaces/'+id+'/qa-automation',data),
 resources:id=>api.get('/tenant/workspaces/'+id+'/learning-resources'),
 resource:(id,resourceId)=>api.get('/tenant/workspaces/'+id+'/learning-resources/'+resourceId),
 publishResource:(id,data)=>api.post('/tenant/workspaces/'+id+'/learning-resources',data),
 archiveResource:(id,resourceId,data)=>api.patch('/tenant/workspaces/'+id+'/learning-resources/'+resourceId,data)
};
