import { Suspense, lazy } from 'react';
import { Routes, Route } from 'react-router-dom';
import App from './App.jsx';
import ProtectedRoute from './routes/ProtectedRoute.jsx';
import AdminProtectedRoute from './routes/AdminProtectedRoute.jsx';

const TenantLoginPage = lazy(() => import('./pages/auth/TenantLoginPage.jsx'));
const TenantSignupPage = lazy(() => import('./pages/auth/TenantSignupPage.jsx'));
const ForgotPasswordPage = lazy(() =>
  import('./pages/auth/TenantPasswordRecoveryPages.jsx').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('./pages/auth/TenantPasswordRecoveryPages.jsx').then((m) => ({ default: m.ResetPasswordPage }))
);
const AcceptInvitationPage = lazy(() =>
  import('./pages/auth/TenantPasswordRecoveryPages.jsx').then((m) => ({ default: m.AcceptInvitationPage }))
);
const TenantUsersPage = lazy(() => import('./pages/tenant/TenantUsersPage.jsx'));
const TenantRolesPage = lazy(() => import('./pages/tenant/TenantRolesPage.jsx'));
const TenantTeamsPage = lazy(() => import('./pages/tenant/TenantTeamsPage.jsx'));
const TenantProfileSessionsPage = lazy(() => import('./pages/tenant/TenantProfileSessionsPage.jsx'));
const TenantPortfolioCapacityPage=lazy(()=>import('./pages/tenant/TenantPortfolioCapacityPage.jsx'));
const TenantProjectFinancePage=lazy(()=>import('./pages/tenant/TenantProjectFinancePage.jsx'));
const TenantBillingPage = lazy(() => import('./pages/tenant/TenantBillingPage.jsx'));
const TenantProjectDashboardPage = lazy(() => import('./pages/tenant/TenantProjectDashboardPage.jsx'));
const TenantAnalyticsPage = lazy(() => import('./pages/tenant/TenantAnalyticsPage.jsx'));
const TenantProjectsPage = lazy(() => import('./pages/tenant/TenantProjectsPage.jsx'));
const TenantRoleWorkPage = lazy(() => import('./pages/tenant/TenantRoleWorkPage.jsx'));
const TenantAgileWorkspacePage = lazy(() => import('./pages/tenant/TenantAgileWorkspacePage.jsx'));
const TenantProjectWorkspacePage = lazy(() => import('./pages/tenant/TenantProjectWorkspacePage.jsx'));
const TenantIntakePage = lazy(() => import('./pages/tenant/TenantIntakePage.jsx'));
const TenantQuotationsPage = lazy(() => import('./pages/tenant/TenantQuotationsPage.jsx'));
const TenantApprovalsPage = lazy(() => import('./pages/tenant/TenantApprovalsPage.jsx'));
const TenantFilesPage = lazy(() => import('./pages/tenant/TenantFilesPage.jsx'));
const TenantChatPage = lazy(() => import('./pages/tenant/TenantChatPage.jsx'));
const TenantSupportPage = lazy(() => import('./pages/tenant/TenantSupportPage.jsx'));
const TenantCalendarPage = lazy(() => import('./pages/tenant/TenantCalendarPage.jsx'));
const TenantNotificationsPage = lazy(() => import('./pages/tenant/TenantNotificationsPage.jsx'));
const TenantIntegrationsPage = lazy(() => import('./pages/tenant/TenantIntegrationsPage.jsx'));
const CustomerPortalPage = lazy(() => import('./pages/customer/CustomerPortalPage.jsx'));

const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage.jsx'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard.jsx'));
const AdminCompaniesPage = lazy(() => import('./pages/admin/AdminCompaniesPage.jsx'));
const AdminCompanyDetailsPage = lazy(() => import('./pages/admin/AdminCompanyDetailsPage.jsx'));
const AdminCompanyUsersPage = lazy(() => import('./pages/admin/AdminCompanyUsersPage.jsx'));
const AdminPlansPage = lazy(() => import('./pages/admin/AdminPlansPage.jsx'));
const AdminSubscriptionsPage = lazy(() => import('./pages/admin/AdminSubscriptionsPage.jsx'));
const AdminBillingPage = lazy(() => import('./pages/admin/AdminBillingPage.jsx'));
const AdminOperationsPage = lazy(() => import('./pages/admin/AdminOperationsPage.jsx'));
const AdminAnalyticsPage = lazy(() => import('./pages/admin/AdminAnalyticsPage.jsx'));
const AdminSiteConfigPage = lazy(() => import('./pages/admin/AdminSiteConfigPage.jsx'));
const AdminSupportPage = lazy(() => import('./pages/admin/AdminSupportPage.jsx'));
const DocsPage = lazy(() => import('./pages/DocsPage.jsx'));
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage.jsx'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'));

export default function AppRoutes() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-sm">
          Loading ProjectHub...
        </div>
      }
    >
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/docs" element={<DocsPage />} />
        <Route path="/products/:slug" element={<ProductDetailPage />} />

        {/* Tenant Auth Routes */}
        <Route path="/login" element={<TenantLoginPage />} />
        <Route path="/signup" element={<TenantSignupPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/accept-invitation" element={<AcceptInvitationPage />} />

        {/* Tenant Workspace Routes */}
        <Route path="/workspace/users" element={<ProtectedRoute><TenantUsersPage /></ProtectedRoute>} />
        <Route path="/workspace/roles" element={<ProtectedRoute><TenantRolesPage /></ProtectedRoute>} />
        <Route path="/workspace/teams" element={<ProtectedRoute><TenantTeamsPage /></ProtectedRoute>} />
        <Route path="/workspace/profile" element={<ProtectedRoute><TenantProfileSessionsPage /></ProtectedRoute>} />
        <Route path="/workspace/capacity" element={<ProtectedRoute><TenantPortfolioCapacityPage /></ProtectedRoute>} />
        <Route path="/workspace/finance" element={<ProtectedRoute><TenantProjectFinancePage /></ProtectedRoute>} />
        <Route path="/workspace/billing" element={<ProtectedRoute><TenantBillingPage /></ProtectedRoute>} />
        <Route path="/workspace/dashboard" element={<ProtectedRoute><TenantProjectDashboardPage /></ProtectedRoute>} />
        <Route path="/workspace/analytics" element={<ProtectedRoute><TenantAnalyticsPage /></ProtectedRoute>} />
        <Route path="/workspace/my-work" element={<ProtectedRoute><TenantRoleWorkPage /></ProtectedRoute>} />
        <Route path="/workspace/projects" element={<ProtectedRoute><TenantProjectsPage /></ProtectedRoute>} />
        <Route path="/workspace/projects/:id/agile" element={<ProtectedRoute><TenantAgileWorkspacePage /></ProtectedRoute>} />
        <Route path="/workspace/projects/:id" element={<ProtectedRoute><TenantProjectWorkspacePage /></ProtectedRoute>} />
        <Route path="/workspace/intake" element={<ProtectedRoute><TenantIntakePage /></ProtectedRoute>} />
        <Route path="/workspace/quotations" element={<ProtectedRoute><TenantQuotationsPage /></ProtectedRoute>} />
        <Route path="/workspace/approvals" element={<ProtectedRoute><TenantApprovalsPage /></ProtectedRoute>} />
        <Route path="/workspace/files" element={<ProtectedRoute><TenantFilesPage /></ProtectedRoute>} />
        <Route path="/workspace/chat" element={<ProtectedRoute><TenantChatPage /></ProtectedRoute>} />
        <Route path="/workspace/support" element={<ProtectedRoute><TenantSupportPage /></ProtectedRoute>} />
        <Route path="/workspace/calendar" element={<ProtectedRoute><TenantCalendarPage /></ProtectedRoute>} />
        <Route path="/workspace/notifications" element={<ProtectedRoute><TenantNotificationsPage /></ProtectedRoute>} />
        <Route path="/workspace/integrations" element={<ProtectedRoute><TenantIntegrationsPage /></ProtectedRoute>} />

        {/* Customer Portal */}
        <Route path="/customer" element={<CustomerPortalPage />} />
        <Route path="/customer/activate" element={<CustomerPortalPage />} />

        {/* Admin Routes */}
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/admin/dashboard" element={<AdminProtectedRoute><AdminDashboard /></AdminProtectedRoute>} />
        <Route path="/admin/companies" element={<AdminProtectedRoute><AdminCompaniesPage /></AdminProtectedRoute>} />
        <Route path="/admin/companies/:companyId" element={<AdminProtectedRoute><AdminCompanyDetailsPage /></AdminProtectedRoute>} />
        <Route path="/admin/companies/:companyId/users" element={<AdminProtectedRoute><AdminCompanyUsersPage /></AdminProtectedRoute>} />
        <Route path="/admin/plans" element={<AdminProtectedRoute><AdminPlansPage /></AdminProtectedRoute>} />
        <Route path="/admin/subscriptions" element={<AdminProtectedRoute><AdminSubscriptionsPage /></AdminProtectedRoute>} />
        <Route path="/admin/billing" element={<AdminProtectedRoute><AdminBillingPage /></AdminProtectedRoute>} />
        <Route path="/admin/operations" element={<AdminProtectedRoute><AdminOperationsPage /></AdminProtectedRoute>} />
        <Route path="/admin/analytics" element={<AdminProtectedRoute><AdminAnalyticsPage /></AdminProtectedRoute>} />
        <Route path="/admin/site-config" element={<AdminProtectedRoute><AdminSiteConfigPage /></AdminProtectedRoute>} />
        <Route path="/admin/support" element={<AdminProtectedRoute><AdminSupportPage /></AdminProtectedRoute>} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
