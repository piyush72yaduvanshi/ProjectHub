/**
 * Admin Token Storage Utilities
 * Completely separate from tenant authentication
 */

const ADMIN_ACCESS_TOKEN_KEY = 'projecthub_admin_access_token';
const ADMIN_REFRESH_TOKEN_KEY = 'projecthub_admin_refresh_token';
const ADMIN_PROFILE_KEY = 'projecthub_admin_profile';

/**
 * Get admin access token from localStorage
 * @returns {string|null}
 */
export const getAdminAccessToken = () => {
  return localStorage.getItem(ADMIN_ACCESS_TOKEN_KEY);
};

/**
 * Get admin refresh token from localStorage
 * @returns {string|null}
 */
export const getAdminRefreshToken = () => {
  return localStorage.getItem(ADMIN_REFRESH_TOKEN_KEY);
};

/**
 * Get admin profile from localStorage
 * @returns {Object|null}
 */
export const getAdminProfile = () => {
  try {
    const profile = localStorage.getItem(ADMIN_PROFILE_KEY);
    return profile ? JSON.parse(profile) : null;
  } catch (error) {
    console.error('Failed to parse admin profile:', error);
    return null;
  }
};

/**
 * Set admin tokens in localStorage
 * @param {string} accessToken
 * @param {string} refreshToken
 */
export const setAdminTokens = (accessToken, refreshToken) => {
  localStorage.setItem(ADMIN_ACCESS_TOKEN_KEY, accessToken);
  localStorage.setItem(ADMIN_REFRESH_TOKEN_KEY, refreshToken);
};

/**
 * Set admin profile in localStorage
 * @param {Object} profile
 */
export const setAdminProfile = (profile) => {
  localStorage.setItem(ADMIN_PROFILE_KEY, JSON.stringify(profile));
};

/**
 * Clear all admin tokens and profile
 */
export const clearAdminTokens = () => {
  localStorage.removeItem(ADMIN_ACCESS_TOKEN_KEY);
  localStorage.removeItem(ADMIN_REFRESH_TOKEN_KEY);
  localStorage.removeItem(ADMIN_PROFILE_KEY);
};

/**
 * Check if admin access token exists
 * @returns {boolean}
 */
export const hasAdminAccessToken = () => {
  return !!getAdminAccessToken();
};
