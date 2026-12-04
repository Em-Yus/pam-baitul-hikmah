import { Capacitor } from '@capacitor/core';

const DEFAULT_PROD_API_BASE = 'https://pambahi.netlify.app';

export function getApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (!Capacitor.isNativePlatform()) {
    return normalizedPath;
  }
  const base = (import.meta.env.VITE_API_BASE_URL?.trim() || DEFAULT_PROD_API_BASE).replace(/\/+$/, '');
  return `${base}${normalizedPath}`;
}
