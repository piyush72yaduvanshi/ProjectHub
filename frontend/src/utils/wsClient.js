/**
 * Build WebSocket URL from VITE_API_BASE_URL (or fallback to localhost:5000 in dev)
 */
export function buildWsUrl(token) {
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';
  const normalized = apiBase.replace(/\/+$/, '');
  const wsBase = normalized.startsWith('https://')
    ? normalized.replace(/^https:\/\//, 'wss://')
    : normalized.startsWith('http://')
      ? normalized.replace(/^http:\/\//, 'ws://')
      : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}${normalized}`;

  return `${wsBase}/ws?token=${encodeURIComponent(token)}`;
}
