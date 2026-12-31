import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { api, ApiError } from '../api/client.js';
import { clearUserOfflineData } from '../lib/offlineDb.js';
import { clearShareTargetBlobs } from '../lib/shareTargetDb.js';
import { SEEN_TOUR_VERSION_KEY, WELCOME_DISMISSED_KEY } from '../lib/tour.js';
import { clearLocalViewPrefs } from '../lib/viewPrefs.js';
import { clearUserWardrobePhotos } from '../lib/wardrobeMediaDb.js';

export const AUTH_KEY = ['auth', 'me'];

export function useMe() {
  return useQuery({
    queryKey: AUTH_KEY,
    queryFn: async () => {
      try {
        const res = await api.get('/api/auth/me');
        return res.user;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          return null;
        }
        throw err;
      }
    },
    staleTime: 60_000,
    retry: false,
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/auth/login', payload),
    onSuccess(data) {
      qc.setQueryData(AUTH_KEY, data.user);
    },
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post('/api/auth/register', payload),
    onSuccess(data) {
      qc.setQueryData(AUTH_KEY, data.user);
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () => api.post('/api/auth/logout'),
    async onSuccess() {
      const prevUserId = qc.getQueryData(AUTH_KEY)?.id;
      await qc.cancelQueries();
      try {
        await Promise.allSettled([
          clearUserOfflineData(),
          clearUserWardrobePhotos(prevUserId),
          clearShareTargetBlobs(),
        ]);
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('lifeos_vibe_prefs');
          localStorage.removeItem(WELCOME_DISMISSED_KEY);
          localStorage.removeItem(SEEN_TOUR_VERSION_KEY);
          clearLocalViewPrefs();
          for (const key of Object.keys(localStorage)) {
            if (
              key.startsWith('life-os-diary-draft:') ||
              key.startsWith('life-os-reminder') ||
              key.startsWith('life-os-flashcard') ||
              key.startsWith('life-os-vibe') ||
              key.startsWith('life-os-important') ||
              key.startsWith('life-os-nav') ||
              key.startsWith('life-os-view') ||
              key.startsWith('life-os-statement') ||
              key.startsWith('lifeos_statement_draft') ||
              key.startsWith('lifeos_') ||
              key.startsWith('life_os_')
            ) {
              localStorage.removeItem(key);
            }
          }
        }
      } catch {
        // Fail-safe: ensure logout always completes and redirects even if storage throws.
      }
      navigate('/', { replace: true });
      qc.setQueryData(AUTH_KEY, null);
      qc.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth' });
    },
  });
}

export function useUpdateTheme() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (theme_mode) => api.patch('/api/me/theme', { theme_mode }),
    onSuccess(data) {
      qc.setQueryData(AUTH_KEY, (prev) =>
        prev ? { ...prev, theme_mode: data.user.theme_mode } : prev,
      );
    },
  });
}

export function useUpdatePreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (preferences) => api.patch('/api/me/preferences', preferences),
    onSuccess(data) {
      qc.setQueryData(AUTH_KEY, (prev) =>
        prev ? { ...prev, preferences: data.preferences } : prev,
      );
    },
  });
}

export function useChangePasscode() {
  return useMutation({
    mutationFn: (payload) => api.patch('/api/auth/passcode', payload),
  });
}
