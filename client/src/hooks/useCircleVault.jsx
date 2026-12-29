import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  clampSnoozeMinutes,
  createDefaultMorningBriefState,
  getUserStorageKey,
  rateBriefCardInState,
  todayInTz,
  toggleSaveBriefCardInState,
  validateBackupJson,
} from '@life-os/shared';
import {
  changeFriendPin,
  deleteFriendAccount,
  getActiveCircleUser,
  loginFriendAccount,
  logoutFriendAccount,
  registerFriendAccount,
  scheduleEncryptedVaultSync,
} from '../lib/circleClient.js';

const DEFAULT_VAULT_STATE = {
  version: 2,
  prefs: {
    weeklyRecapOptIn: false,
    alarmSound: 'sunrise_melody',
    alarmVolume: 0.7,
    snoozeMinutes: 10,
    alarmRepeat: true,
    notifyDesktop: false,
    vibrate: true,
    likedTopics: [],
    dislikedTopics: [],
    mealBreaks: {
      lunchEnabled: false,
      lunchTime: '13:00',
      teaEnabled: false,
      teaTime: '16:30',
      dinnerEnabled: false,
      dinnerTime: '20:00',
    },
  },
  customAlarms: [],
  eveningWrapUps: [],
  morningBrief: createDefaultMorningBriefState(),
  healthLogs: [],
  tasks: [],
  habits: [],
  goals: [],
  icks: [],
  moods: [],
  diary: [],
  diaryDraft: null,
  expenses: [],
  budgets: [],
  bills: [],
  visionCards: [],
  focusSessions: [],
};

function normalizeVaultSlice(base, raw) {
  const rawPrefs = raw?.prefs && typeof raw.prefs === 'object' ? raw.prefs : {};
  const rawBrief =
    raw?.morningBrief && typeof raw.morningBrief === 'object' ? raw.morningBrief : {};
  const defaultBrief = createDefaultMorningBriefState();

  return {
    ...base,
    ...(raw || {}),
    prefs: {
      ...DEFAULT_VAULT_STATE.prefs,
      ...rawPrefs,
      snoozeMinutes: clampSnoozeMinutes(rawPrefs.snoozeMinutes),
      alarmRepeat: typeof rawPrefs.alarmRepeat === 'boolean' ? rawPrefs.alarmRepeat : true,
      likedTopics: Array.isArray(rawPrefs.likedTopics) ? rawPrefs.likedTopics.filter(Boolean) : [],
      dislikedTopics: Array.isArray(rawPrefs.dislikedTopics)
        ? rawPrefs.dislikedTopics.filter(Boolean)
        : [],
      mealBreaks: {
        ...DEFAULT_VAULT_STATE.prefs.mealBreaks,
        ...(rawPrefs.mealBreaks || {}),
      },
    },
    morningBrief: {
      ...defaultBrief,
      ...rawBrief,
      cards: Array.isArray(rawBrief.cards) ? rawBrief.cards : [],
      library: Array.isArray(rawBrief.library) ? rawBrief.library : [],
      selfies: Array.isArray(rawBrief.selfies) ? rawBrief.selfies : [],
    },
  };
}

function loadLocalVaultState(username) {
  try {
    const key = getUserStorageKey(username);
    const raw = localStorage.getItem(key);
    if (!raw) return structuredClone(DEFAULT_VAULT_STATE);
    const parsed = JSON.parse(raw);
    return normalizeVaultSlice(structuredClone(DEFAULT_VAULT_STATE), parsed);
  } catch {
    return structuredClone(DEFAULT_VAULT_STATE);
  }
}

const CircleVaultContext = createContext(null);

export function CircleVaultProvider({ children }) {
  const [circleUser, setCircleUser] = useState(() => getActiveCircleUser());
  const [vaultState, setVaultState] = useState(() => loadLocalVaultState(null));

  const persist = useCallback(
    (nextState) => {
      if (circleUser) {
        // Never write plaintext private items to localStorage when signed into encrypted friend vault.
        scheduleEncryptedVaultSync(nextState);
      } else {
        try {
          localStorage.setItem(getUserStorageKey(null), JSON.stringify(nextState));
        } catch {
          // ignore quota errors
        }
      }
    },
    [circleUser],
  );

  const updateVault = useCallback(
    (updater) => {
      setVaultState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const registerCircle = useCallback(
    async ({ username, displayName, pin }) => {
      const { user } = await registerFriendAccount(username, displayName, pin);
      setCircleUser(user);
      const initial = loadLocalVaultState(null);
      setVaultState(initial);
      scheduleEncryptedVaultSync(initial);
      return user;
    },
    [],
  );

  const loginCircle = useCallback(async ({ username, pin }) => {
    const { user, hydratedState } = await loginFriendAccount(username, pin);
    setCircleUser(user);
    if (hydratedState) {
      setVaultState((prev) => normalizeVaultSlice(prev, hydratedState));
    }
    return user;
  }, []);

  const logoutCircle = useCallback(async () => {
    await logoutFriendAccount();
    setCircleUser(null);
    setVaultState(loadLocalVaultState(null));
  }, []);

  const updatePin = useCallback(
    async (currentPin, newPin) => {
      await changeFriendPin(currentPin, newPin, vaultState);
    },
    [vaultState],
  );

  const deleteAccount = useCallback(async (pin) => {
    await deleteFriendAccount(pin);
    setCircleUser(null);
    const fresh = structuredClone(DEFAULT_VAULT_STATE);
    setVaultState(fresh);
  }, []);

  const resetLocalWorkspace = useCallback(() => {
    try {
      localStorage.removeItem(getUserStorageKey(null));
    } catch {
      // ignore
    }
    setVaultState(structuredClone(DEFAULT_VAULT_STATE));
  }, []);

  const importBackupJson = useCallback(
    (rawText) => {
      const check = validateBackupJson(rawText);
      if (!check.ok) return check;
      updateVault((prev) =>
        normalizeVaultSlice(prev, {
          ...check.data,
          prefs: { ...prev.prefs, ...(check.data?.prefs || {}) },
        }),
      );
      return check;
    },
    [updateVault],
  );

  const toggleSaveMorningBriefCard = useCallback(
    (cardId) => {
      const preview = toggleSaveBriefCardInState(vaultState.morningBrief, cardId);
      if (preview.changed) {
        updateVault((prev) => {
          const res = toggleSaveBriefCardInState(prev.morningBrief, cardId);
          return res.changed ? { ...prev, morningBrief: res.morningBrief } : prev;
        });
      }
      return preview.saved;
    },
    [updateVault, vaultState.morningBrief],
  );

  const rateMorningBriefCard = useCallback(
    (cardId, rating) => {
      updateVault((prev) => {
        const res = rateBriefCardInState(prev.morningBrief, cardId, rating);
        if (!res.changed) return prev;
        return {
          ...prev,
          morningBrief: res.morningBrief,
          prefs: {
            ...prev.prefs,
            likedTopics: res.likedTopics,
            dislikedTopics: res.dislikedTopics,
          },
        };
      });
    },
    [updateVault],
  );

  const markCustomAlarmDoneToday = useCallback(
    (alarmId) => {
      const todayISO = todayInTz(new Date(), 'Asia/Kolkata');
      updateVault((prev) => ({
        ...prev,
        customAlarms: (prev.customAlarms || []).map((a) =>
          a.id === alarmId ? { ...a, lastTriggeredDate: todayISO } : a,
        ),
      }));
    },
    [updateVault],
  );

  useEffect(() => {
    setCircleUser(getActiveCircleUser());
  }, []);

  return (
    <CircleVaultContext.Provider
      value={{
        circleUser,
        vaultState,
        updateVault,
        registerCircle,
        loginCircle,
        logoutCircle,
        updatePin,
        deleteAccount,
        resetLocalWorkspace,
        importBackupJson,
        markCustomAlarmDoneToday,
        toggleSaveMorningBriefCard,
        rateMorningBriefCard,
      }}
    >
      {children}
    </CircleVaultContext.Provider>
  );
}

export function useCircleVault() {
  const ctx = useContext(CircleVaultContext);
  if (!ctx) throw new Error('useCircleVault must be used inside CircleVaultProvider');
  return ctx;
}
