/**
 * Admin Authentication Context
 * Manages Platform Admin authentication state
 * Completely separate from tenant authentication
 */

import React, { createContext, useContext, useState, useEffect } from 'react';
import { adminAuthService } from '../api/adminApi';
import {
  getAdminAccessToken,
  getAdminRefreshToken,
  getAdminProfile,
  setAdminTokens,
  setAdminProfile,
  clearAdminTokens,
  hasAdminAccessToken,
} from '../utils/adminTokenStorage';

const AdminAuthContext = createContext(null);

export const AdminAuthProvider = ({ children }) => {
  const [admin, setAdmin] = useState(null);
  const [accessToken, setAccessToken] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  /**
   * Initialize admin session on app startup
   */
  useEffect(() => {
    initializeAdminSession();
  }, []);

  /**
   * Initialize admin session from stored tokens
   */
  const initializeAdminSession = async () => {
    try {
      // Check if admin access token exists
      if (!hasAdminAccessToken()) {
        setLoading(false);
        return;
      }

      const storedAccessToken = getAdminAccessToken();
      const storedProfile = getAdminProfile();

      // If we have stored profile and token, try to verify with /me
      if (storedAccessToken && storedProfile) {
        setAccessToken(storedAccessToken);
        setAdmin(storedProfile);

        try {
          // Verify token is still valid
          const response = await adminAuthService.getMe();
          const adminData = response.data?.admin || (response.data?.id ? response.data : null);
          if (response.success && adminData) {
            setAdmin(adminData);
            setAdminProfile(adminData);
            setIsAuthenticated(true);
          } else {
            // Invalid response, try refresh
            await attemptTokenRefresh();
          }
        } catch (error) {
          // Token expired or invalid, try refresh
          if (error.code === 'INVALID_TOKEN' || error.code === 'UNAUTHORIZED') {
            await attemptTokenRefresh();
          } else {
            // Other error, clear session
            clearAdminSession();
          }
        }
      }
    } catch (error) {
      console.error('Failed to initialize admin session:', error);
      clearAdminSession();
    } finally {
      setLoading(false);
    }
  };

  /**
   * Attempt to refresh access token using refresh token
   */
  const attemptTokenRefresh = async () => {
    if (refreshing) return; // Prevent multiple refresh attempts

    try {
      setRefreshing(true);
      const storedRefreshToken = getAdminRefreshToken();

      if (!storedRefreshToken) {
        clearAdminSession();
        return;
      }

      const response = await adminAuthService.refresh(storedRefreshToken);

      if (response.success && response.data.accessToken) {
        // Update access token only (refresh token remains the same)
        const newAccessToken = response.data.accessToken;
        localStorage.setItem('projecthub_admin_access_token', newAccessToken);
        setAccessToken(newAccessToken);

        // Fetch admin profile with new token
        const profileResponse = await adminAuthService.getMe();
        if (profileResponse.success && profileResponse.data.admin) {
          setAdmin(profileResponse.data.admin);
          setAdminProfile(profileResponse.data.admin);
          setIsAuthenticated(true);
        } else {
          clearAdminSession();
        }
      } else {
        clearAdminSession();
      }
    } catch (error) {
      console.error('Token refresh failed:', error);
      clearAdminSession();
    } finally {
      setRefreshing(false);
    }
  };

  /**
   * Login with email and password
   */
  const login = async (email, password) => {
    try {
      const response = await adminAuthService.login(email, password);

      if (response.success && response.data) {
        const { admin: adminData, accessToken: token, refreshToken } = response.data;

        // Store tokens and profile
        setAdminTokens(token, refreshToken);
        setAdminProfile(adminData);

        // Update state
        setAdmin(adminData);
        setAccessToken(token);
        setIsAuthenticated(true);

        return { success: true, admin: adminData };
      } else {
        return { success: false, error: response.message || 'Login failed' };
      }
    } catch (error) {
      console.error('Admin login failed:', error);
      return {
        success: false,
        error: error.message || 'Invalid credentials',
      };
    }
  };

  /**
   * Logout admin session
   */
  const logout = async () => {
    try {
      const storedRefreshToken = getAdminRefreshToken();
      if (storedRefreshToken) {
        // Call logout API to revoke session
        await adminAuthService.logout(storedRefreshToken);
      }
    } catch (error) {
      console.error('Logout API call failed:', error);
    } finally {
      clearAdminSession();
    }
  };

  /**
   * Clear admin session state
   */
  const clearAdminSession = () => {
    clearAdminTokens();
    setAdmin(null);
    setAccessToken(null);
    setIsAuthenticated(false);
  };

  /**
   * Refresh session (manual trigger)
   */
  const refreshSession = async () => {
    if (!refreshing) {
      await attemptTokenRefresh();
    }
  };

  const value = {
    admin,
    accessToken,
    isAuthenticated,
    loading,
    login,
    logout,
    refreshSession,
  };

  return (
    <AdminAuthContext.Provider value={value}>
      {children}
    </AdminAuthContext.Provider>
  );
};

/**
 * Hook to use AdminAuthContext
 */
export const useAdminAuth = () => {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error('useAdminAuth must be used within an AdminAuthProvider');
  }
  return context;
};

export default AdminAuthContext;
