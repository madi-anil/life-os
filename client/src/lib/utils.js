import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR(value) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return inrFormatter.format(0);
  return inrFormatter.format(num);
}

export function newUuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function cloudinaryOptimizedUrl(url, width = 800) {
  if (!url || typeof url !== 'string') return url;
  if (!url.includes('res.cloudinary.com') || !url.includes('/upload/')) return url;
  if (url.includes('/upload/f_auto')) return url;
  return url.replace('/upload/', `/upload/f_auto,q_auto,w_${width},c_limit/`);
}

export function applyThemeMode(mode) {
  const root = document.documentElement;
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const shouldDark = mode === 'dark' || (mode === 'system' && prefersDark);
  root.classList.toggle('dark', shouldDark);
}

export const SEASONAL_EFFECTS_KEY = 'life-os-seasonal-effects';
export const SEASONAL_EFFECTS_EVENT = 'life-os-seasonal-change';

export function getSeasonalEffectsEnabled() {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(SEASONAL_EFFECTS_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setSeasonalEffectsEnabled(enabled) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SEASONAL_EFFECTS_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new Event(SEASONAL_EFFECTS_EVENT));
  } catch {
    // Ignore storage errors (private browsing).
  }
}

export const UI_VARIANT_KEY = 'lifeos_ui_variant';
export const UI_VARIANT_EVENT = 'life-os-ui-variant-change';

export function getUiVariant() {
  if (typeof window === 'undefined') return 'default';
  try {
    return localStorage.getItem(UI_VARIANT_KEY) === 'xr' ? 'xr' : 'default';
  } catch {
    return 'default';
  }
}

export function applyUiVariant(variant) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.ui = variant === 'xr' ? 'xr' : 'default';
}

export function setUiVariant(variant) {
  const next = variant === 'xr' ? 'xr' : 'default';
  applyUiVariant(next);
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(UI_VARIANT_KEY, next);
    window.dispatchEvent(new CustomEvent(UI_VARIANT_EVENT, { detail: next }));
  } catch {
    // Ignore storage errors (private browsing).
  }
}

export function formatReadableDate(dateStr) {
  if (!dateStr) return 'Inbox';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export function formatMonthLabel(monthStr) {
  if (!monthStr) return '';
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

export function isValidHHMM(value) {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}
