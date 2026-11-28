import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import './index.css';
import App from './App.jsx';

// Tenant Authentication & Workspace
import { AuthProvider } from './context/AuthContext.jsx';
import ProtectedRoute from './routes/ProtectedRoute.jsx';
import TenantLoginPage from './pages/auth/TenantLoginPage.jsx';
import TenantSignupPage from './pages/auth/TenantSignupPage.jsx';
import {
  ForgotPasswordPage,
  ResetPasswordPage,
  AcceptInvitationPage,
} from './pages/auth/TenantPasswordRecoveryPages.jsx';
import TenantUsersPage from './pages/tenant/TenantUsersPage.jsx';
import TenantRolesPage from './pages/tenant/TenantRolesPage.jsx';
import TenantTeamsPage from './pages/tenant/TenantTeamsPage.jsx';
import TenantProfileSessionsPage from './pages/tenant/TenantProfileSessionsPage.jsx';
import TenantBillingPage from './pages/tenant/TenantBillingPage.jsx';
import TenantProjectDashboardPage from './pages/tenant/TenantProjectDashboardPage.jsx';
import TenantProjectsPage from './pages/tenant/TenantProjectsPage.jsx';
import TenantProjectWorkspacePage from './pages/tenant/TenantProjectWorkspacePage.jsx';
import TenantIntakePage from './pages/tenant/TenantIntakePage.jsx';
import TenantQuotationsPage from './pages/tenant/TenantQuotationsPage.jsx';
import TenantApprovalsPage from './pages/tenant/TenantApprovalsPage.jsx';
import TenantFilesPage from './pages/tenant/TenantFilesPage.jsx';
import TenantChatPage from './pages/tenant/TenantChatPage.jsx';
import TenantSupportPage from './pages/tenant/TenantSupportPage.jsx';
import TenantCalendarPage from './pages/tenant/TenantCalendarPage.jsx';
import TenantNotificationsPage from './pages/tenant/TenantNotificationsPage.jsx';
import TenantIntegrationsPage from './pages/tenant/TenantIntegrationsPage.jsx';
import CustomerPortalPage from './pages/customer/CustomerPortalPage.jsx';

// Admin Authentication
import { AdminAuthProvider } from './context/AdminAuthContext.jsx';
import AdminProtectedRoute from './routes/AdminProtectedRoute.jsx';
import AdminLoginPage from './pages/admin/AdminLoginPage.jsx';
import AdminDashboard from './pages/admin/AdminDashboard.jsx';
import AdminCompaniesPage from './pages/admin/AdminCompaniesPage.jsx';
import AdminCompanyDetailsPage from './pages/admin/AdminCompanyDetailsPage.jsx';
import AdminCompanyUsersPage from './pages/admin/AdminCompanyUsersPage.jsx';
import AdminPlansPage from './pages/admin/AdminPlansPage.jsx';
import AdminSubscriptionsPage from './pages/admin/AdminSubscriptionsPage.jsx';
import AdminBillingPage from './pages/admin/AdminBillingPage.jsx';
import AdminOperationsPage from './pages/admin/AdminOperationsPage.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <AdminAuthProvider>
          <Routes>
            {/* Landing Page */}
            <Route path="/" element={<App />} />

            {/* Tenant Authentication Routes */}
            <Route path="/login" element={<TenantLoginPage />} />
            <Route path="/signup" element={<TenantSignupPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/accept-invitation" element={<AcceptInvitationPage />} />

            {/* Tenant Workspace Routes */}
            <Route
              path="/workspace/users"
              element={
                <ProtectedRoute>
                  <TenantUsersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace/roles"
              element={
                <ProtectedRoute>
                  <TenantRolesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace/teams"
              element={
                <ProtectedRoute>
                  <TenantTeamsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace/profile"
              element={
                <ProtectedRoute>
                  <TenantProfileSessionsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace/billing"
              element={
                <ProtectedRoute>
                  <TenantBillingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace/dashboard"
              element={
                <ProtectedRoute>
                  <TenantProjectDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace/projects"
              element={
                <ProtectedRoute>
                  <TenantProjectsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace/projects/:id"
              element={
                <ProtectedRoute>
                  <TenantProjectWorkspacePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace/intake"
              element={
                <ProtectedRoute>
                  <TenantIntakePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace/quotations"
              element={
                <ProtectedRoute>
                  <TenantQuotationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace/approvals"
              element={
                <ProtectedRoute>
                  <TenantApprovalsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace/files"
              element={
                <ProtectedRoute>
                  <TenantFilesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace/chat"
              element={
                <ProtectedRoute>
                  <TenantChatPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace/support"
              element={
                <ProtectedRoute>
                  <TenantSupportPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace/calendar"
              element={
                <ProtectedRoute>
                  <TenantCalendarPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace/notifications"
              element={
                <ProtectedRoute>
                  <TenantNotificationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspace/integrations"
              element={
                <ProtectedRoute>
                  <TenantIntegrationsPage />
                </ProtectedRoute>
              }
            />
            <Route path="/customer" element={<CustomerPortalPage />} />

            {/* Admin Routes */}
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route
              path="/admin/dashboard"
              element={
                <AdminProtectedRoute>
                  <AdminDashboard />
                </AdminProtectedRoute>
              }
            />
            <Route
              path="/admin/companies"
              element={
                <AdminProtectedRoute>
                  <AdminCompaniesPage />
                </AdminProtectedRoute>
              }
            />
            <Route
              path="/admin/companies/:companyId"
              element={
                <AdminProtectedRoute>
                  <AdminCompanyDetailsPage />
                </AdminProtectedRoute>
              }
            />
            <Route
              path="/admin/companies/:companyId/users"
              element={
                <AdminProtectedRoute>
                  <AdminCompanyUsersPage />
                </AdminProtectedRoute>
              }
            />
            <Route
              path="/admin/plans"
              element={
                <AdminProtectedRoute>
                  <AdminPlansPage />
                </AdminProtectedRoute>
              }
            />
            <Route
              path="/admin/subscriptions"
              element={
                <AdminProtectedRoute>
                  <AdminSubscriptionsPage />
                </AdminProtectedRoute>
              }
            />
            <Route
              path="/admin/billing"
              element={
                <AdminProtectedRoute>
                  <AdminBillingPage />
                </AdminProtectedRoute>
              }
            />
            <Route
              path="/admin/operations"
              element={
                <AdminProtectedRoute>
                  <AdminOperationsPage />
                </AdminProtectedRoute>
              }
            />
          </Routes>
        </AdminAuthProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
