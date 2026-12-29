import { useEffect, useState } from 'react';
import {
  AlarmClock,
  BellRing,
  Coffee,
  KeyRound,
  Plus,
  ShieldAlert,
  Smartphone,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  clampSnoozeMinutes,
  getAlarmRepeatPref,
  isFeatureEnabled,
  isValidHHMM,
  isValidPin,
} from '@life-os/shared';
import { ALARM_SOUNDS, alarmAudio } from '../lib/alarmAudio.js';
import {
  bindInstallPromptListener,
  detectInstallTip,
  isStandaloneDisplay,
  triggerInstallPrompt,
} from '../lib/installTip.js';
import { useCircleVault } from '../hooks/useCircleVault.jsx';
import { GoogleWorkspaceBadge } from './GoogleWorkspaceBadge.jsx';
import { Button, Input } from './ui/primitives.jsx';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function SettingsCircleExtras({ user }) {
  const {
    circleUser,
    vaultState,
    updateVault,
    updatePin,
    deleteAccount,
    resetLocalWorkspace,
    importBackupJson,
  } = useCircleVault();

  const prefs = vaultState.prefs || {};
  const mealBreaks = prefs.mealBreaks || {};
  const customAlarms = vaultState.customAlarms || [];
  const groupMode = isFeatureEnabled('groupCircle', {
    userOverrides: user?.features ?? user?.feature_flags,
  });

  const [newLabel, setNewLabel] = useState('');
  const [newTime, setNewTime] = useState('07:00');
  const [newDays, setNewDays] = useState([1, 2, 3, 4, 5]);
  const [newSound, setNewSound] = useState(prefs.alarmSound || 'sunrise_melody');

  const [currentPin, setCurrentPin] = useState('');
  const [nextPin, setNextPin] = useState('');
  const [deletePin, setDeletePin] = useState('');
  const [installPromptReady, setInstallPromptReady] = useState(false);
  const [snoozeDraft, setSnoozeDraft] = useState(() =>
    String(clampSnoozeMinutes(prefs.snoozeMinutes)),
  );

  useEffect(() => {
    setSnoozeDraft(String(clampSnoozeMinutes(prefs.snoozeMinutes)));
  }, [prefs.snoozeMinutes]);

  useEffect(() => {
    bindInstallPromptListener(() => setInstallPromptReady(true));
  }, []);

  const installTip = detectInstallTip(
    typeof navigator !== 'undefined' ? navigator.userAgent : '',
    typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0,
    installPromptReady,
  );

  function updatePrefs(patch) {
    updateVault((prev) => ({
      ...prev,
      prefs: { ...prev.prefs, ...patch },
    }));
  }

  function updateMeals(patch) {
    updateVault((prev) => ({
      ...prev,
      prefs: {
        ...prev.prefs,
        mealBreaks: { ...(prev.prefs?.mealBreaks || {}), ...patch },
      },
    }));
  }

  function handleAddAlarm(e) {
    e.preventDefault();
    if (!isValidHHMM(newTime)) {
      toast.error('Enter a valid 24-hour HH:MM time.');
      return;
    }
    const item = {
      id: crypto.randomUUID(),
      label: newLabel.trim() || 'Custom Alarm',
      time: newTime.trim(),
      days: newDays,
      sound: newSound,
      enabled: true,
    };
    updateVault((prev) => ({
      ...prev,
      customAlarms: [...(prev.customAlarms || []), item],
    }));
    setNewLabel('');
    toast.success(`Added alarm "${item.label}" at ${item.time}`);
  }

  async function handleImportFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = importBackupJson(text);
      if (!res.ok) {
        toast.error(res.error || 'Invalid backup JSON.');
        return;
      }
      toast.success(
        `Restored backup (${res.summary?.tasks || 0} tasks, ${res.summary?.habits || 0} habits, ${res.summary?.diary || 0} diary entries).`,
      );
    } catch {
      toast.error('Could not read the selected backup file.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Google Workspace Connection Badge */}
      <section className="flat-panel rounded-2xl p-5 space-y-3">
        <h2 className="font-display text-lg font-semibold">Google Workspace Connection</h2>
        <p className="text-xs text-[var(--text-muted)]">
          Optional direct OAuth token kept in memory only (zero Firebase). Reconnect anytime after
          refreshing the page.
        </p>
        <GoogleWorkspaceBadge />
      </section>

      {/* 6 Built-in Offline Alarm Songs & Notifications */}
      <section className="flat-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">Alarm Songs &amp; Alerts</h2>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              if (typeof Notification === 'undefined') {
                toast.error('Notifications are not supported in this browser.');
                return;
              }
              const perm = await Notification.requestPermission();
              if (perm === 'granted') {
                updatePrefs({ notifyDesktop: true });
                new Notification('2027 Life-OS Alerts Ready', {
                  body: 'Custom alarms and meal breaks can now notify you.',
                  icon: '/pwa-192x192.png',
                });
                toast.success('Browser notifications enabled.');
              } else {
                toast.error('Notification permission was not granted.');
              }
            }}
          >
            Allow Notifications
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="settings-alarm-sound"
              className="mb-1 block text-xs font-medium text-[var(--text-muted)]"
            >
              Default Alarm Song (Web Audio, Offline)
            </label>
            <select
              id="settings-alarm-sound"
              value={prefs.alarmSound || 'sunrise_melody'}
              onChange={(e) => updatePrefs({ alarmSound: e.target.value })}
              className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]"
            >
              {ALARM_SOUNDS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label
                htmlFor="settings-alarm-volume"
                className="mb-1 block text-xs font-medium text-[var(--text-muted)]"
              >
                Volume ({Math.round((prefs.alarmVolume ?? 0.7) * 100)}%)
              </label>
              <input
                id="settings-alarm-volume"
                type="range"
                min="0.1"
                max="1"
                step="0.05"
                value={prefs.alarmVolume ?? 0.7}
                onChange={(e) => updatePrefs({ alarmVolume: Number(e.target.value) })}
                className="w-full accent-[#F2A61D]"
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() =>
                alarmAudio.preview(
                  prefs.alarmSound || 'sunrise_melody',
                  prefs.alarmVolume ?? 0.7,
                )
              }
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              Preview
            </Button>
          </div>

          <div>
            <label
              htmlFor="settings-snooze-minutes"
              className="mb-1 block text-xs font-medium text-[var(--text-muted)]"
            >
              Snooze Duration (1–60 min)
            </label>
            <Input
              id="settings-snooze-minutes"
              type="number"
              min={1}
              max={60}
              value={snoozeDraft}
              onChange={(e) => {
                const next = e.target.value;
                setSnoozeDraft(next);
                if (next.trim() === '') return;
                const parsed = Number(next);
                if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 60) {
                  updatePrefs({ snoozeMinutes: clampSnoozeMinutes(parsed) });
                }
              }}
              onBlur={() => {
                const clamped = clampSnoozeMinutes(snoozeDraft);
                setSnoozeDraft(String(clamped));
                updatePrefs({ snoozeMinutes: clamped });
              }}
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-[var(--text)]">
            <input
              type="checkbox"
              checked={getAlarmRepeatPref(prefs)}
              onChange={(e) => updatePrefs({ alarmRepeat: e.target.checked })}
            />
            Repeat alarm song gently until stopped or snoozed
          </label>
          <label className="flex items-center gap-2 text-sm text-[var(--text)]">
            <input
              type="checkbox"
              checked={prefs.vibrate !== false}
              onChange={(e) => updatePrefs({ vibrate: e.target.checked })}
            />
            Vibrate phone when an alarm rings
          </label>
        </div>
      </section>

      {/* Custom Alarms Builder */}
      <section className="flat-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <AlarmClock className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">Custom Alarms</h2>
        </div>

        <form onSubmit={handleAddAlarm} className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-3">
            <Input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Label (e.g. Yoga, Medicine)"
            />
            <Input
              type="time"
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
            />
            <select
              value={newSound}
              onChange={(e) => setNewSound(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]"
            >
              {ALARM_SOUNDS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {WEEKDAYS.map((day, idx) => {
              const active = newDays.includes(idx);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() =>
                    setNewDays((prev) =>
                      prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx].sort(),
                    )
                  }
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    active
                      ? 'border-[#F2A61D] bg-[#F2A61D]/15 text-[var(--text)]'
                      : 'border-[var(--border)] text-[var(--text-muted)]'
                  }`}
                >
                  {day}
                </button>
              );
            })}
            <Button type="submit" size="sm" className="ml-auto">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Alarm
            </Button>
          </div>
        </form>

        {customAlarms.length > 0 && (
          <ul className="space-y-2">
            {customAlarms.map((alarm) => (
              <li
                key={alarm.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm"
              >
                <div>
                  <span className="font-semibold">{alarm.label}</span>{' '}
                  <span className="text-xs text-[var(--text-muted)]">
                    · {alarm.time} ·{' '}
                    {alarm.days?.length
                      ? alarm.days.map((d) => WEEKDAYS[d]).join(', ')
                      : 'Every day'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      updateVault((prev) => ({
                        ...prev,
                        customAlarms: (prev.customAlarms || []).map((a) =>
                          a.id === alarm.id ? { ...a, enabled: !a.enabled } : a,
                        ),
                      }))
                    }
                  >
                    {alarm.enabled ? 'On' : 'Paused'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete ${alarm.label}`}
                    onClick={() =>
                      updateVault((prev) => ({
                        ...prev,
                        customAlarms: (prev.customAlarms || []).filter((a) => a.id !== alarm.id),
                      }))
                    }
                  >
                    <Trash2 className="h-4 w-4 text-rose-500" aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Meal & Optional Tea/Coffee Breaks */}
      <section className="flat-panel rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Coffee className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">Meal &amp; Tea/Coffee Reminders</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { key: 'lunch', label: 'Lunch', def: '13:00' },
            { key: 'tea', label: 'Tea / Coffee (Optional)', def: '16:30' },
            { key: 'dinner', label: 'Dinner', def: '20:00' },
          ].map((m) => (
            <div key={m.key} className="rounded-xl border border-[var(--border)] p-3 space-y-2">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={Boolean(mealBreaks[`${m.key}Enabled`])}
                  onChange={(e) => updateMeals({ [`${m.key}Enabled`]: e.target.checked })}
                />
                {m.label}
              </label>
              <Input
                type="time"
                value={mealBreaks[`${m.key}Time`] || m.def}
                onChange={(e) => {
                  const val = e.target.value;
                  if (isValidHHMM(val)) updateMeals({ [`${m.key}Time`]: val });
                }}
              />
            </div>
          ))}
        </div>
      </section>

      {/* Import JSON Backup */}
      <section className="flat-panel rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Upload className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">Import JSON Backup</h2>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Validates file size (&le;5 MB), JSON structure, and rejects unsafe keys before restoring.
        </p>
        <input
          type="file"
          accept="application/json,.json"
          onChange={handleImportFile}
          className="block text-sm text-[var(--text-muted)]"
        />
      </section>

      {/* Sync Vault / Circle PIN Security & Data Rights */}
      <section className="flat-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">
            {groupMode
              ? 'Friend Circle PIN Security & Data Rights'
              : 'Sync Vault PIN Security & Data Rights'}
          </h2>
        </div>
        {circleUser ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <form
              className="space-y-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!isValidPin(nextPin)) {
                  toast.error('New PIN must be 4 to 6 digits.');
                  return;
                }
                try {
                  await updatePin(currentPin, nextPin);
                  setCurrentPin('');
                  setNextPin('');
                  toast.success('PIN changed and private vault re-encrypted.');
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Could not change PIN.');
                }
              }}
            >
              <p className="text-xs font-semibold">Change 4–6 Digit PIN (Re-encrypts Vault)</p>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="Current PIN"
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value)}
              />
              <Input
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="New 4–6 digit PIN"
                value={nextPin}
                onChange={(e) => setNextPin(e.target.value)}
              />
              <Button type="submit" size="sm">
                Update PIN
              </Button>
            </form>

            <form
              className="space-y-2"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await deleteAccount(deletePin);
                  setDeletePin('');
                  toast.success('Your Sync Vault account and encrypted vault were deleted.');
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Could not delete account.');
                }
              }}
            >
              <p className="flex items-center gap-1 text-xs font-semibold text-rose-500">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                Delete My Sync Vault
              </p>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="Confirm PIN to delete"
                value={deletePin}
                onChange={(e) => setDeletePin(e.target.value)}
              />
              <Button type="submit" size="sm" variant="outline">
                Delete My Account
              </Button>
            </form>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[var(--text-muted)]">
              {groupMode
                ? 'Running in local workspace mode (sign in on Circle to sync an encrypted PIN vault).'
                : 'Running in local mode — unlock Sync Vault with a PIN to sync alarms and preferences across your devices.'}
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                resetLocalWorkspace();
                toast.success('Local workspace cleared.');
              }}
            >
              Reset Local Workspace
            </Button>
          </div>
        )}
      </section>

      {/* OS-Aware Install Guide */}
      {!isStandaloneDisplay() && (
        <section className="flat-panel rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">{installTip.title}</h2>
          </div>
          <p className="text-sm text-[var(--text-muted)]">{installTip.steps}</p>
          {installTip.canPromptInstall && (
            <Button size="sm" onClick={() => void triggerInstallPrompt()}>
              Install App
            </Button>
          )}
        </section>
      )}
    </div>
  );
}
