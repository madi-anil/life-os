import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Bell, X } from 'lucide-react';
import { toast } from 'sonner';
import { collectDueReminders, todayInTz } from '@life-os/shared';
import { useMe } from '../hooks/useAuth.js';
import {
  useHabits,
  useLogs,
  useRecurringBills,
  useTasksList,
  useUpdateLog,
} from '../hooks/useQueries.js';
import {
  REMINDER_PREFS_EVENT,
  getFiredReminderKeys,
  getReminderPrefs,
  markReminderKeysFired,
  playAlarmChime,
  showBrowserNotification,
} from '../lib/reminders.js';
import { Button } from './ui/primitives.jsx';

export const TEST_REMINDER_EVENT = 'life-os-test-reminder';

export function dispatchTestReminder() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(TEST_REMINDER_EVENT));
  }
}

export function ReminderManager() {
  const navigate = useNavigate();
  const { data: user } = useMe();
  const updateLog = useUpdateLog();
  const [prefs, setPrefs] = useState(getReminderPrefs);
  const [activeAlerts, setActiveAlerts] = useState([]);
  const firedSessionRef = useRef(new Set());

  const today = todayInTz(new Date(), 'Asia/Kolkata');
  const userPrefs = user?.preferences || null;
  const hasAddonWater = Boolean(userPrefs?.waterReminder?.enabled);
  const hasAddonBath = Boolean(userPrefs?.bathReminder?.enabled);

  const tasksQuery = useTasksList({
    date: today,
    q: '',
    limit: 50,
    enabled: Boolean(prefs.enabled && prefs.tasksEnabled),
  });
  const habitsQuery = useHabits({
    enabled: Boolean(prefs.enabled && prefs.dailyCheckInEnabled),
  });
  const logsQuery = useLogs({
    enabled: Boolean((prefs.enabled && prefs.dailyCheckInEnabled) || hasAddonWater || hasAddonBath),
  });
  const billsQuery = useRecurringBills({
    enabled: Boolean(prefs.enabled && prefs.billsEnabled),
  });

  const todayTasks = useMemo(
    () => (tasksQuery.data?.pages || []).flatMap((p) => p.tasks),
    [tasksQuery.data],
  );
  const habits = useMemo(() => habitsQuery.data?.habits || [], [habitsQuery.data]);
  const todayLog = useMemo(
    () => (logsQuery.data?.logs || []).find((l) => l.log_date === today) || null,
    [logsQuery.data, today],
  );
  const upcomingBills = useMemo(() => billsQuery.data?.upcoming || [], [billsQuery.data]);

  useEffect(() => {
    const syncPrefs = () => setPrefs(getReminderPrefs());
    window.addEventListener(REMINDER_PREFS_EVENT, syncPrefs);
    window.addEventListener('storage', syncPrefs);
    return () => {
      window.removeEventListener(REMINDER_PREFS_EVENT, syncPrefs);
      window.removeEventListener('storage', syncPrefs);
    };
  }, []);

  const deliverAlerts = useCallback(
    (alerts, currentPrefs) => {
      if (!alerts || alerts.length === 0) return;

      if (currentPrefs.soundEnabled) {
        playAlarmChime();
      }
      if (currentPrefs.browserNotifications) {
        for (const item of alerts) {
          showBrowserNotification({
            title: item.title,
            body: item.body,
            tag: item.key,
            onOpen: () => navigate(item.route),
          });
        }
      }

      setActiveAlerts((prev) => {
        const seenKeys = new Set(prev.map((a) => a.key));
        const additions = alerts.filter((a) => !seenKeys.has(a.key));
        return additions.length > 0 ? [...additions, ...prev].slice(0, 4) : prev;
      });
    },
    [navigate],
  );

  useEffect(() => {
    const handleTest = () => {
      const currentPrefs = getReminderPrefs();
      deliverAlerts(
        [
          {
            key: `test:${Date.now()}`,
            kind: 'test',
            title: 'Test alarm & reminder',
            body: 'Life-OS alerts and chimes are active on this device.',
            route: '/today',
            ctaLabel: 'Check in',
          },
        ],
        currentPrefs,
      );
      if (typeof window !== 'undefined' && window.scrollY > 0) {
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
      }
    };

    window.addEventListener(TEST_REMINDER_EVENT, handleTest);
    return () => window.removeEventListener(TEST_REMINDER_EVENT, handleTest);
  }, [deliverAlerts]);

  const evaluateReminders = useCallback(() => {
    if (!prefs.enabled && !hasAddonWater && !hasAddonBath) return;
    if (!logsQuery.isSuccess) return;

    const now = new Date();
    const todayStr = todayInTz(now, 'Asia/Kolkata');
    const persisted = getFiredReminderKeys(todayStr);
    const mergedFired = new Set([...persisted, ...firedSessionRef.current]);

    const due = collectDueReminders({
      now,
      timeZone: 'Asia/Kolkata',
      prefs,
      userPrefs,
      tasks: todayTasks,
      habits,
      todayLog,
      upcomingBills,
      firedKeys: mergedFired,
    });

    if (due.length === 0) return;

    const newKeys = due.map((item) => item.key);
    for (const k of newKeys) firedSessionRef.current.add(k);
    markReminderKeysFired(newKeys, todayStr);

    deliverAlerts(due, prefs);
  }, [
    prefs,
    hasAddonWater,
    hasAddonBath,
    userPrefs,
    todayTasks,
    habits,
    todayLog,
    upcomingBills,
    deliverAlerts,
    logsQuery.isSuccess,
  ]);

  useEffect(() => {
    evaluateReminders();
    const id = setInterval(evaluateReminders, 20_000);
    const onVisible = () => {
      if (!document.hidden) evaluateReminders();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [evaluateReminders]);

  if (activeAlerts.length === 0) {
    return null;
  }

  return (
    <section
      role="region"
      aria-label="Active reminders"
      data-testid="active-reminders-banner"
      className="mb-4 space-y-2"
    >
      {activeAlerts.slice(0, 3).map((alert) => (
        <div
          key={alert.key}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F2A61D]/60 bg-[var(--surface)] px-4 py-3 text-[var(--text)]"
        >
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F2A61D]/20 text-[#925E04] dark:text-[#FFD27D]">
              <Bell className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-semibold">{alert.title}</p>
              <p className="text-xs text-[var(--text-muted)]">{alert.body}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {alert.kind === 'addon-water' ? (
              <Button
                size="sm"
                onClick={() => {
                  updateLog.mutate(
                    { date: today, water_delta: 1 },
                    { onSuccess: () => toast.success('+1 glass logged') },
                  );
                  setActiveAlerts((prev) => prev.filter((a) => a.key !== alert.key));
                }}
              >
                {alert.ctaLabel}
              </Button>
            ) : alert.kind === 'addon-bath' ? (
              <Button
                size="sm"
                variant="leaf"
                onClick={() => {
                  updateLog.mutate(
                    { date: today, bath_done: true },
                    { onSuccess: () => toast.success('Bath logged for today') },
                  );
                  setActiveAlerts((prev) => prev.filter((a) => a.key !== alert.key));
                }}
              >
                {alert.ctaLabel}
              </Button>
            ) : (
              <Button
                asChild
                size="sm"
                variant="secondary"
                onClick={() => setActiveAlerts((prev) => prev.filter((a) => a.key !== alert.key))}
              >
                <Link to={alert.route}>{alert.ctaLabel}</Link>
              </Button>
            )}
            <button
              type="button"
              onClick={() => setActiveAlerts((prev) => prev.filter((a) => a.key !== alert.key))}
              aria-label={`Dismiss ${alert.title}`}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
