import { useEffect, useState } from 'react';
import {
  Bell,
  Compass,
  Download,
  Droplets,
  KeyRound,
  Laptop,
  Palette,
  ShowerHead,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { REMINDER_LEAD_OPTIONS, THEME_MODES, normalizeUserPreferences } from '@life-os/shared';
import { api } from '../api/client.js';
import { useChangePasscode, useUpdatePreferences, useUpdateTheme } from '../hooks/useAuth.js';
import { dispatchTestReminder } from '../components/ReminderManager.jsx';
import { SettingsCircleExtras } from '../components/SettingsCircleExtras.jsx';
import { FeedbackCard } from '../components/FeedbackCard.jsx';
import { BlueprintStudioCard } from '../components/BlueprintStudioCard.jsx';
import { ImportantDaysCard } from '../components/ImportantDaysCard.jsx';
import { SettingsVibeCard } from '../components/SettingsVibeCard.jsx';
import { dispatchReplayTour } from '../lib/tour.js';
import { Button, Input, Label, Select, Switch } from '../components/ui/primitives.jsx';
import {
  INSTALL_DISMISSED_KEY,
  getInstallRuntimeState,
  initInstallPromptCapture,
  subscribeInstallState,
  triggerDeferredInstall,
} from '../lib/installBanner.js';
import {
  getNotificationPermissionState,
  getReminderPrefs,
  requestBrowserNotificationPermission,
  saveReminderPrefs,
} from '../lib/reminders.js';
import {
  UI_VARIANT_EVENT,
  applyThemeMode,
  getSeasonalEffectsEnabled,
  getUiVariant,
  setSeasonalEffectsEnabled,
  setUiVariant,
isValidHHMM } from '../lib/utils.js';

const LEAD_TIME_OPTIONS = REMINDER_LEAD_OPTIONS.map((mins) => ({
  value: String(mins),
  label: mins === 0 ? 'At start time (0 min)' : `${mins} min before`,
}));

const WATER_INTERVAL_OPTIONS = [
  { value: '30', label: 'Every 30 min' },
  { value: '60', label: 'Every 1 hour' },
  { value: '90', label: 'Every 90 min' },
  { value: '120', label: 'Every 2 hours' },
  { value: '180', label: 'Every 3 hours' },
];

function permissionLabel(state) {
  if (state === 'granted') return 'Allowed in this browser';
  if (state === 'denied') return 'Blocked in browser site settings';
  if (state === 'unsupported') return 'Browser notifications not supported here';
  return 'Browser will ask permission when turned on';
}

function getA2hsDismissed() {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(INSTALL_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export default function Settings({ user }) {
  const updateTheme = useUpdateTheme();
  const updatePreferences = useUpdatePreferences();
  const changePasscode = useChangePasscode();

  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [exporting, setExporting] = useState(false);
  const [seasonalEnabled, setSeasonalEnabled] = useState(getSeasonalEffectsEnabled);
  const [xrUiEnabled, setXrUiEnabled] = useState(() => getUiVariant() === 'xr');
  const [a2hsDismissed, setA2hsDismissed] = useState(getA2hsDismissed);
  const [installState, setInstallState] = useState(getInstallRuntimeState);
  const [installingApp, setInstallingApp] = useState(false);
  const [reminderPrefs, setReminderPrefs] = useState(getReminderPrefs);
  const [notifPermission, setNotifPermission] = useState(getNotificationPermissionState);

  const normalizedAddons = normalizeUserPreferences(user?.preferences);
  const [waterTargetInput, setWaterTargetInput] = useState(
    String(normalizedAddons.waterReminder.targetGlasses),
  );
  const [waterStartInput, setWaterStartInput] = useState(normalizedAddons.waterReminder.startTime);
  const [waterEndInput, setWaterEndInput] = useState(normalizedAddons.waterReminder.endTime);
  const [bathTimeInput, setBathTimeInput] = useState(normalizedAddons.bathReminder.time);

  useEffect(() => {
    const prefs = normalizeUserPreferences(user?.preferences);
    setWaterTargetInput(String(prefs.waterReminder.targetGlasses));
    setWaterStartInput(prefs.waterReminder.startTime);
    setWaterEndInput(prefs.waterReminder.endTime);
    setBathTimeInput(prefs.bathReminder.time);
  }, [user?.preferences]);

  useEffect(() => {
    initInstallPromptCapture();
    const syncInstall = () => setInstallState(getInstallRuntimeState());
    syncInstall();
    return subscribeInstallState(syncInstall);
  }, []);

  useEffect(() => {
    const syncVariant = () => setXrUiEnabled(getUiVariant() === 'xr');
    window.addEventListener(UI_VARIANT_EVENT, syncVariant);
    return () => window.removeEventListener(UI_VARIANT_EVENT, syncVariant);
  }, []);

  function updateReminderSetting(patch) {
    const next = saveReminderPrefs({ ...reminderPrefs, ...patch });
    setReminderPrefs(next);
  }

  async function saveUserAddon(patch, successMessage) {
    try {
      await updatePreferences.mutateAsync(patch);
      if (successMessage) toast.success(successMessage);
    } catch (err) {
      toast.error(err.message || 'Could not save add-on preferences');
    }
  }

  async function handleSaveWaterSchedule(event) {
    event.preventDefault();
    const target = Number.parseInt(waterTargetInput, 10);
    if (!Number.isInteger(target) || target < 1 || target > 30) {
      toast.error('Daily glass target must be between 1 and 30');
      return;
    }
    if (!waterStartInput || !isValidHHMM(waterStartInput)) {
      toast.error('Start time must be a valid HH:MM format');
      return;
    }
    if (!waterEndInput || !isValidHHMM(waterEndInput)) {
      toast.error('End time must be a valid HH:MM format');
      return;
    }
    if (waterEndInput <= waterStartInput) {
      toast.error('End time must be after start time');
      return;
    }
    await saveUserAddon(
      {
        waterReminder: {
          targetGlasses: target,
          startTime: waterStartInput,
          endTime: waterEndInput,
        },
      },
      'Water reminder settings saved',
    );
  }

  async function handleSaveBathTime(event) {
    event.preventDefault();
    if (!bathTimeInput || !isValidHHMM(bathTimeInput)) {
      toast.error('Bath time must be a valid HH:MM format');
      return;
    }
    await saveUserAddon({ bathReminder: { time: bathTimeInput } }, 'Bath reminder time saved');
  }

  async function handleBrowserNotifToggle(checked) {
    if (!checked) {
      updateReminderSetting({ browserNotifications: false });
      toast.success('Browser notifications turned off');
      return;
    }

    const perm = await requestBrowserNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      updateReminderSetting({ browserNotifications: true });
      toast.success('Browser notification alerts enabled');
    } else if (perm === 'denied') {
      updateReminderSetting({ browserNotifications: false });
      toast.error('Notifications are blocked in your browser; in-app alerts & chime stay active');
    } else {
      updateReminderSetting({ browserNotifications: false });
      toast.info('Browser notifications unavailable; in-app alerts & chime stay active');
    }
  }

  function handleDismissA2hs() {
    setA2hsDismissed(true);
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, 'true');
    } catch {
      // Ignore storage errors (private browsing).
    }
  }

  async function handleDirectInstall() {
    setInstallingApp(true);
    try {
      const result = await triggerDeferredInstall();
      if (result.outcome === 'accepted') {
        toast.success('Installing 2027 Life-OS');
      }
    } finally {
      setInstallingApp(false);
    }
  }

  function handleSeasonalToggle(checked) {
    setSeasonalEnabled(checked);
    setSeasonalEffectsEnabled(checked);
    toast.success(checked ? 'Seasonal effects enabled' : 'Seasonal effects turned off');
  }

  function handleXrUiToggle(checked) {
    setXrUiEnabled(checked);
    setUiVariant(checked ? 'xr' : 'default');
    toast.success(checked ? 'AI Studio XR UI enabled' : 'Switched back to default UI');
  }

  async function handleTheme(mode) {
    applyThemeMode(mode);
    localStorage.setItem('life-os-theme', mode);
    try {
      await updateTheme.mutateAsync(mode);
      toast.success(`Theme set to ${mode}`);
    } catch (err) {
      toast.error(err.message || 'Could not save theme');
    }
  }

  async function handlePasscodeSubmit(event) {
    event.preventDefault();
    try {
      await changePasscode.mutateAsync({ currentPasscode, newPasscode });
      setCurrentPasscode('');
      setNewPasscode('');
      toast.success('Passcode updated');
    } catch (err) {
      toast.error(err.message || 'Could not update passcode');
    }
  }

  async function handleExport(format = 'json') {
    setExporting(true);
    try {
      if (format === 'md') {
        await api.download('/api/me/export?format=md', 'life-os-my-data.md');
        toast.success('Markdown export downloaded');
      } else {
        await api.download('/api/me/export?format=json', 'life-os-my-data.json');
        toast.success('JSON export downloaded');
      }
    } catch (err) {
      toast.error(err.message || 'Could not export data');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Settings</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Signed in as {user?.name} (@{user?.username})
        </p>
      </div>

      {/* Theme */}
      <section className="flat-panel rounded-2xl p-5">
        <div className="mb-3 flex items-center gap-2">
          <Palette className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">Theme</h2>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {THEME_MODES.map((mode) => {
            const active = (user?.theme_mode || 'system') === mode;
            return (
              <Button
                key={mode}
                variant={active ? 'primary' : 'outline'}
                onClick={() => handleTheme(mode)}
              >
                {mode.charAt(0).toUpperCase() + mode.slice(1)}
              </Button>
            );
          })}
        </div>
      </section>

      {/* Seasonal sky effects (remembered on this device) */}
      <section className="flat-panel rounded-2xl p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold">Seasonal effects</h2>
            </div>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Gentle snow, sun glow, rain, or leaves inside the sky hero. Remembered on this device.
            </p>
          </div>
          <Switch
            id="seasonal-effects-switch"
            checked={seasonalEnabled}
            onCheckedChange={handleSeasonalToggle}
            aria-label="Seasonal effects"
          />
        </div>
      </section>

      {/* Optional Second UI Add-on: AI Studio XR Visual Theme */}
      <section className="flat-panel rounded-2xl p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold">
                AI Studio XR UI (Optional Add-on)
              </h2>
            </div>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Switch to the glassmorphic AI Studio XR visual theme. Default UI remains untouched
              when off.
            </p>
          </div>
          <Switch
            id="xr-ui-variant-switch"
            checked={xrUiEnabled}
            onCheckedChange={handleXrUiToggle}
            aria-label="AI Studio XR UI (Optional Add-on)"
          />
        </div>
      </section>

      <BlueprintStudioCard user={user} />

      {/* Reminders & alarms (remembered on this device) */}
      <section aria-label="Reminders and alarms" className="flat-panel rounded-2xl p-5 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold">Reminders &amp; alarms</h2>
            </div>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Chimes, in-app banners, and browser alerts while Life-OS is open on this device.
            </p>
          </div>
          <Switch
            id="reminders-master-switch"
            checked={reminderPrefs.enabled}
            onCheckedChange={(checked) => {
              updateReminderSetting({ enabled: checked });
              toast.success(checked ? 'Reminders enabled' : 'Reminders paused on this device');
            }}
            aria-label="Enable reminders and alarms"
          />
        </div>

        <div className="space-y-3 border-t border-[var(--border)] pt-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label htmlFor="reminder-sound-switch" className="mb-0 cursor-pointer">
                Alarm chime sound
              </Label>
              <p className="text-xs text-[var(--text-muted)]">
                Plays a soft two-tone chime when an alarm or timer fires.
              </p>
            </div>
            <Switch
              id="reminder-sound-switch"
              checked={reminderPrefs.soundEnabled}
              disabled={!reminderPrefs.enabled}
              onCheckedChange={(checked) => updateReminderSetting({ soundEnabled: checked })}
              aria-label="Alarm chime sound"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <Label htmlFor="reminder-browser-switch" className="mb-0 cursor-pointer">
                Browser notification alerts
              </Label>
              <p className="text-xs text-[var(--text-muted)]">{permissionLabel(notifPermission)}</p>
            </div>
            <Switch
              id="reminder-browser-switch"
              checked={reminderPrefs.browserNotifications && notifPermission === 'granted'}
              disabled={!reminderPrefs.enabled}
              onCheckedChange={handleBrowserNotifToggle}
              aria-label="Browser notification alerts"
            />
          </div>
        </div>

        <div className="grid gap-3 border-t border-[var(--border)] pt-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="reminder-lead-select">Notify before scheduled task</Label>
            <Select
              id="reminder-lead-select"
              value={String(reminderPrefs.taskLeadMin)}
              onValueChange={(val) => updateReminderSetting({ taskLeadMin: Number(val) })}
              disabled={!reminderPrefs.enabled}
              aria-label="Notify before scheduled task"
              options={LEAD_TIME_OPTIONS}
            />
          </div>
          <div>
            <Label htmlFor="reminder-checkin-time">Evening check-in time (IST)</Label>
            <Input
              id="reminder-checkin-time"
              name="reminderCheckInTime"
              type="time"
              value={reminderPrefs.checkInTime}
              disabled={!reminderPrefs.enabled}
              onChange={(e) => {
                if (e.target.value) updateReminderSetting({ checkInTime: e.target.value });
              }}
            />
          </div>
        </div>

        <div className="grid gap-2.5 border-t border-[var(--border)] pt-4 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-3 py-2">
            <span className="text-sm font-medium">Scheduled tasks</span>
            <Switch
              checked={reminderPrefs.tasksEnabled}
              disabled={!reminderPrefs.enabled}
              onCheckedChange={(checked) => updateReminderSetting({ tasksEnabled: checked })}
              aria-label="Scheduled task reminders"
            />
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-3 py-2">
            <span className="text-sm font-medium">Focus timer alarm</span>
            <Switch
              checked={reminderPrefs.focusEnabled}
              disabled={!reminderPrefs.enabled}
              onCheckedChange={(checked) => updateReminderSetting({ focusEnabled: checked })}
              aria-label="Focus timer alarm"
            />
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-3 py-2">
            <span className="text-sm font-medium">Habits, water &amp; wrap-up</span>
            <Switch
              checked={reminderPrefs.dailyCheckInEnabled}
              disabled={!reminderPrefs.enabled}
              onCheckedChange={(checked) => updateReminderSetting({ dailyCheckInEnabled: checked })}
              aria-label="Daily habits, water, and wrap-up reminder"
            />
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-3 py-2">
            <span className="text-sm font-medium">Upcoming recurring bills</span>
            <Switch
              checked={reminderPrefs.billsEnabled}
              disabled={!reminderPrefs.enabled}
              onCheckedChange={(checked) => updateReminderSetting({ billsEnabled: checked })}
              aria-label="Upcoming recurring bill reminders"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-[var(--text-muted)]">
            Saved on this device only. Keep the app tab or PWA open to hear chimes.
          </p>
          <Button variant="outline" onClick={dispatchTestReminder}>
            <Bell className="h-4 w-4" aria-hidden="true" />
            Test chime &amp; alert
          </Button>
        </div>
      </section>

      {/* Extra Add-ons (Opt-in per user, stored in Postgres) */}
      <section aria-label="Extra add-ons" className="flat-panel rounded-2xl p-5 space-y-5">
        <div>
          <h2 className="font-display text-lg font-semibold">Extra add-ons</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Optional nudges synced to your account across devices (off by default).
          </p>
        </div>

        {/* Water Reminder Add-on */}
        <div className="space-y-3 border-t border-[var(--border)] pt-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Droplets className="mt-0.5 h-5 w-5 shrink-0 text-[#3B82D6]" aria-hidden="true" />
              <div>
                <Label htmlFor="addon-water-switch" className="mb-0 cursor-pointer">
                  Water reminder
                </Label>
                <p className="text-xs text-[var(--text-muted)]">
                  Periodic in-app +1 glass nudges during your chosen active window.
                </p>
              </div>
            </div>
            <Switch
              id="addon-water-switch"
              checked={normalizedAddons.waterReminder.enabled}
              disabled={updatePreferences.isPending}
              onCheckedChange={(checked) =>
                saveUserAddon(
                  { waterReminder: { enabled: checked } },
                  checked ? 'Water reminder enabled' : 'Water reminder turned off',
                )
              }
              aria-label="Water reminder"
            />
          </div>

          <form
            onSubmit={handleSaveWaterSchedule}
            className="grid gap-3 sm:grid-cols-4 sm:items-end"
          >
            <div>
              <Label htmlFor="addon-water-target">Daily target</Label>
              <Input
                id="addon-water-target"
                name="waterTarget"
                type="number"
                min={1}
                max={30}
                value={waterTargetInput}
                onChange={(e) => setWaterTargetInput(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="addon-water-start">Start (IST)</Label>
              <Input
                id="addon-water-start"
                name="waterStart"
                type="time"
                value={waterStartInput}
                onChange={(e) => setWaterStartInput(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="addon-water-end">End (IST)</Label>
              <Input
                id="addon-water-end"
                name="waterEnd"
                type="time"
                value={waterEndInput}
                onChange={(e) => setWaterEndInput(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="addon-water-interval">Interval</Label>
              <Select
                id="addon-water-interval"
                value={String(normalizedAddons.waterReminder.intervalMin)}
                onValueChange={(val) =>
                  saveUserAddon(
                    { waterReminder: { intervalMin: Number(val) } },
                    'Water reminder interval updated',
                  )
                }
                aria-label="Water reminder interval"
                options={WATER_INTERVAL_OPTIONS}
              />
            </div>
            <div className="sm:col-span-4 flex justify-end">
              <Button
                type="submit"
                variant="outline"
                size="sm"
                disabled={updatePreferences.isPending}
              >
                Save water schedule
              </Button>
            </div>
          </form>
        </div>

        {/* Bath Tracker Add-on */}
        <div className="space-y-3 border-t border-[var(--border)] pt-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShowerHead
                className="mt-0.5 h-5 w-5 shrink-0 text-[var(--leaf-text)]"
                aria-hidden="true"
              />
              <div>
                <Label htmlFor="addon-bath-switch" className="mb-0 cursor-pointer">
                  Bath tracker &amp; reminder
                </Label>
                <p className="text-xs text-[var(--text-muted)]">
                  Shows a simple daily Bath toggle on Today with a gentle in-app reminder.
                </p>
              </div>
            </div>
            <Switch
              id="addon-bath-switch"
              checked={normalizedAddons.bathReminder.enabled}
              disabled={updatePreferences.isPending}
              onCheckedChange={(checked) =>
                saveUserAddon(
                  { bathReminder: { enabled: checked } },
                  checked ? 'Bath tracker enabled on Today' : 'Bath tracker turned off',
                )
              }
              aria-label="Bath tracker and reminder"
            />
          </div>

          <form onSubmit={handleSaveBathTime} className="flex flex-wrap items-end gap-3">
            <div className="w-40">
              <Label htmlFor="addon-bath-time">Reminder time (IST)</Label>
              <Input
                id="addon-bath-time"
                name="bathTime"
                type="time"
                value={bathTimeInput}
                onChange={(e) => setBathTimeInput(e.target.value)}
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              size="sm"
              disabled={updatePreferences.isPending}
            >
              Save bath time
            </Button>
          </form>
        </div>
      </section>

      <SettingsVibeCard user={user} />

      <ImportantDaysCard />

      {/* Change passcode */}
      <section className="flat-panel rounded-2xl p-5">
        <div className="mb-3 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">Change passcode</h2>
        </div>
        <form onSubmit={handlePasscodeSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="cur-pass">Current passcode</Label>
              <Input
                id="cur-pass"
                name="currentPasscode"
                autoComplete="current-password"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={currentPasscode}
                onChange={(e) => setCurrentPasscode(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="new-pass">New passcode (4–6 digits)</Label>
              <Input
                id="new-pass"
                name="newPasscode"
                autoComplete="new-password"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPasscode}
                onChange={(e) => setNewPasscode(e.target.value)}
                required
              />
            </div>
          </div>
          <Button type="submit" disabled={changePasscode.isPending}>
            {changePasscode.isPending ? 'Updating…' : 'Update passcode'}
          </Button>
        </form>
      </section>

      {/* Dismissible device-aware install tip (hidden when already installed/standalone) */}
      {!a2hsDismissed && !installState.isStandalone && (
        <section
          aria-label={installState.banner.title}
          data-testid="install-app-banner"
          className="flat-panel rounded-2xl p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-muted)] text-[var(--text)]">
                {installState.banner.icon === 'desktop' ? (
                  <Laptop className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold">{installState.banner.title}</h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">{installState.banner.text}</p>
                {installState.canPrompt && (
                  <div className="mt-3">
                    <Button size="sm" onClick={handleDirectInstall} disabled={installingApp}>
                      {installingApp ? 'Opening…' : 'Install'}
                    </Button>
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleDismissA2hs}
              aria-label="Dismiss install tip"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Quick Guided Tour */}
      <section aria-label="Guided tour" className="flat-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Compass className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold">App tour</h2>
            </div>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Walk through Today’s dashboard, quick links, habits, and Settings tips anytime.
            </p>
          </div>
          <Button variant="outline" onClick={dispatchReplayTour}>
            <Compass className="h-4 w-4" aria-hidden="true" />
            Replay Tour
          </Button>
        </div>
      </section>

      {/* Export data */}
      <section className="flat-panel rounded-2xl p-5">
        <div className="mb-2 flex items-center gap-2">
          <Download className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">Export my data</h2>
        </div>
        <p className="mb-4 text-sm text-[var(--text-muted)]">
          Download a JSON or Markdown copy of your diary entries, habits, tasks, goals, icks, logs,
          expenses, and budgets.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => handleExport('json')} disabled={exporting}>
            <Download className="h-4 w-4" aria-hidden="true" />
            {exporting ? 'Preparing…' : 'Download JSON'}
          </Button>
          <Button variant="outline" onClick={() => handleExport('md')} disabled={exporting}>
            <Download className="h-4 w-4" aria-hidden="true" />
            {exporting ? 'Preparing…' : 'Download Markdown'}
          </Button>
        </div>
      </section>

      <FeedbackCard user={user} />

      <SettingsCircleExtras user={user} />
    </div>
  );
}
