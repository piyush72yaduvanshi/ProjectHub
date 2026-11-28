import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './index.css'
import App from './App.jsx'

// Tenant Authentication
import TenantLoginPage from './pages/auth/TenantLoginPage.jsx'
import TenantSignupPage from './pages/auth/TenantSignupPage.jsx'

// Admin Authentication
import { AdminAuthProvider } from './context/AdminAuthContext.jsx'
import AdminProtectedRoute from './routes/AdminProtectedRoute.jsx'
import AdminLoginPage from './pages/admin/AdminLoginPage.jsx'
import AdminDashboard from './pages/admin/AdminDashboard.jsx'
import AdminCompaniesPage from './pages/admin/AdminCompaniesPage.jsx'
import AdminCompanyDetailsPage from './pages/admin/AdminCompanyDetailsPage.jsx'
import AdminCompanyUsersPage from './pages/admin/AdminCompanyUsersPage.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AdminAuthProvider>
        <Routes>
          {/* Landing Page */}
          <Route path="/" element={<App />} />

          {/* Tenant Authentication Routes */}
          <Route path="/login" element={<TenantLoginPage />} />
          <Route path="/signup" element={<TenantSignupPage />} />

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
        </Routes>
      </AdminAuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
