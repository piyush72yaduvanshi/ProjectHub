import React, { createContext, useContext, useState, useEffect } from 'react';
import { tenantAuthService } from '../api/tenantApi';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('projecthub_token'));
  const [loading, setLoading] = useState(true);

  const logout = async () => {
    try {
      if (localStorage.getItem('projecthub_token')) {
        await tenantAuthService.logout();
      }
    } catch {
      // Ignore logout API failures during cleanup
    } finally {
      setUser(null);
      setToken(null);
      localStorage.removeItem('projecthub_token');
      localStorage.removeItem('projecthub_refresh_token');
      localStorage.removeItem('projecthub_user');
    }
  };

  useEffect(() => {
    const init = async () => {
      const savedToken = localStorage.getItem('projecthub_token');
      const savedUser = localStorage.getItem('projecthub_user');
      if (savedToken) {
        setToken(savedToken);
        if (savedUser) {
          try {
            setUser(JSON.parse(savedUser));
          } catch {
            // ignore
          }
        }
        try {
          const res = await tenantAuthService.getMe();
          if (res?.success && res.data?.user) {
            setUser(res.data.user);
            localStorage.setItem('projecthub_user', JSON.stringify(res.data.user));
          }
        } catch {
          // Handled by api interceptor on 401
        }
      }
      setLoading(false);
    };
    init();
  }, []);

  const setSession = ({ user: userData, accessToken, refreshToken }) => {
    setUser(userData);
    setToken(accessToken);
    localStorage.setItem('projecthub_token', accessToken);
    if (refreshToken) {
      localStorage.setItem('projecthub_refresh_token', refreshToken);
    }
    localStorage.setItem('projecthub_user', JSON.stringify(userData));
  };

  const login = async (email, password) => {
    try {
      const res = await tenantAuthService.login(email, password);
      if (res?.success && res.data) {
        setSession(res.data);
        return { success: true, user: res.data.user };
      }
      return { success: false, error: res?.message || 'Login failed' };
    } catch (error) {
      return {
        success: false,
        error: typeof error === 'string' ? error : error?.message || 'Invalid credentials',
      };
    }
  };

  const signup = async (payload) => {
    try {
      const res = await tenantAuthService.signup(payload);
      if (res?.success && res.data) {
        setSession(res.data);
        return { success: true, user: res.data.user };
      }
      return { success: false, error: res?.message || 'Signup failed' };
    } catch (error) {
      return {
        success: false,
        error: typeof error === 'string' ? error : error?.message || 'Signup failed',
      };
    }
  };

  const hasRole = (allowedRoles) => {
    if (!user) return false;
    if (!allowedRoles || allowedRoles.length === 0) return true;
    const slugs = (user.roles || []).map((r) => r.slug);
    return allowedRoles.some((role) => slugs.includes(role));
  };

  const hasPermission = (permissionCode) => {
    if (!user) return false;
    const slugs = (user.roles || []).map((r) => r.slug);
    if (slugs.includes('company-admin') || slugs.includes('admin')) return true;
    return (user.permissions || []).includes(permissionCode);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        signup,
        logout,
        setSession,
        hasRole,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;
