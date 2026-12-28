import { useEffect, useRef, useState } from 'react';
import { BellRing, Check, Clock, VolumeX } from 'lucide-react';
import {
  evaluateCustomAlarms,
  evaluateMealBreaks,
  getNextAlarmTrigger,
  todayInTz,
} from '@life-os/shared';
import { alarmAudio } from '../lib/alarmAudio.js';
import { useCircleVault } from '../hooks/useCircleVault.jsx';
import { Button } from './ui/primitives.jsx';

export function AlarmWatcher() {
  const { vaultState, updateVault, markCustomAlarmDoneToday } = useCircleVault();
  const [activeAlert, setActiveAlert] = useState(null);
  const snoozedRef = useRef({});
  const dismissedRef = useRef(new Set());

  useEffect(() => {
    const check = () => {
      const now = new Date();
      const todayISO = todayInTz(now, 'Asia/Kolkata');
      const todayLog = (vaultState.healthLogs || []).find((l) => l.date === todayISO) || {};

      const customAlerts = evaluateCustomAlarms(vaultState.customAlarms || [], now, 'Asia/Kolkata');
      const mealAlerts = evaluateMealBreaks(
        todayLog,
        vaultState.prefs?.mealBreaks,
        true,
        now,
        'Asia/Kolkata',
      );
      const allAlerts = [...customAlerts, ...mealAlerts];
      const next = getNextAlarmTrigger(
        allAlerts,
        snoozedRef.current,
        dismissedRef.current,
        now.getTime(),
      );

      if (next && (!activeAlert || activeAlert.id !== next.id)) {
        setActiveAlert(next);
        const soundId = next.sound || vaultState.prefs?.alarmSound || 'sunrise_melody';
        const volume = vaultState.prefs?.alarmVolume ?? 0.7;
        alarmAudio.startRinging(soundId, volume, true);

        if (vaultState.prefs?.vibrate !== false && typeof navigator !== 'undefined') {
          navigator.vibrate?.([220, 120, 220, 120, 320]);
        }
        if (
          vaultState.prefs?.notifyDesktop &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification(next.title, {
              body: next.message,
              icon: '/pwa-192x192.png',
            });
          } catch {
            // ignore notification errors
          }
        }
      }
    };

    check();
    const timer = window.setInterval(check, 15_000);
    return () => window.clearInterval(timer);
  }, [vaultState, activeAlert]);

  if (!activeAlert) return null;

  const stopAlarm = () => {
    alarmAudio.stop();
    dismissedRef.current.add(activeAlert.id);
    setActiveAlert(null);
  };

  const snoozeAlarm = () => {
    alarmAudio.stop();
    snoozedRef.current[activeAlert.id] = Date.now() + 5 * 60_000;
    setActiveAlert(null);
  };

  const doneTodayAndStop = () => {
    alarmAudio.stop();
    dismissedRef.current.add(activeAlert.id);
    if (activeAlert.kind === 'custom' && activeAlert.customAlarmId) {
      markCustomAlarmDoneToday(activeAlert.customAlarmId);
    } else if (
      activeAlert.kind === 'lunch' ||
      activeAlert.kind === 'tea' ||
      activeAlert.kind === 'dinner'
    ) {
      const todayISO = todayInTz(new Date(), 'Asia/Kolkata');
      const field =
        activeAlert.kind === 'lunch'
          ? 'lunchLogged'
          : activeAlert.kind === 'tea'
            ? 'teaLogged'
            : 'dinnerLogged';
      updateVault((prev) => {
        const logs = [...(prev.healthLogs || [])];
        const idx = logs.findIndex((l) => l.date === todayISO);
        if (idx >= 0) {
          logs[idx] = { ...logs[idx], [field]: true };
        } else {
          logs.push({ date: todayISO, [field]: true });
        }
        return { ...prev, healthLogs: logs };
      });
    }
    setActiveAlert(null);
  };

  return (
    <div
      role="alertdialog"
      aria-live="assertive"
      className="fixed inset-x-3 top-3 z-50 mx-auto max-w-lg rounded-2xl border border-[#F2A61D]/60 bg-[var(--surface)] p-4 shadow-2xl"
    >
      <div className="flex items-start gap-3">
        <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-[#F2A61D]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-[var(--text)]">{activeAlert.title}</p>
          <p className="mt-0.5 text-xs text-[var(--muted)]">{activeAlert.message}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={doneTodayAndStop}>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Done Today & Stop
            </Button>
            <Button size="sm" variant="secondary" onClick={snoozeAlarm}>
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Snooze 5m
            </Button>
            <Button size="sm" variant="ghost" onClick={stopAlarm}>
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              Stop Alarm
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
