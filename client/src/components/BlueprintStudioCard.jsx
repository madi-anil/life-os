import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ShieldCheck,
  Sparkles,
  Undo2,
  Wand2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  DEFAULT_TIMEZONE,
  THEME_MODES,
  buildExternalAiBlueprintPrompt,
  extractBlueprintJson,
  lifeOsBlueprintV1Schema,
} from '@life-os/shared';
import { api } from '../api/client.js';
import { AUTH_KEY } from '../hooks/useAuth.js';
import { UI_VARIANT_EVENT, applyThemeMode, getUiVariant, setUiVariant } from '../lib/utils.js';
import { Button, Card, Label } from './ui/primitives.jsx';

const MODULE_LABELS = {
  today: 'Today',
  settings: 'Settings',
  tasks: 'Tasks',
  board: 'Board',
  vision: 'Vision',
  'morning-brief': 'Morning Brief',
  wrapup: 'Wrap-Up',
  recap: 'Weekly Recap',
  tracker: '2027 Tracker',
  ai: 'AI Studio',
  workspace: 'Workspace',
  diary: 'Diary',
  money: 'Money',
  icks: 'Ick List',
  circle: 'Circle / Sync Vault',
  wardrobe: 'Wardrobe',
};

function formatModuleList(list) {
  if (!Array.isArray(list) || list.length === 0) return 'None';
  return list.map((key) => MODULE_LABELS[key] || key).join(', ');
}

function formatAppliedTime(iso) {
  if (!iso) return null;
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: DEFAULT_TIMEZONE,
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return null;
  }
}

function uiModeLabel(mode) {
  if (mode === 'xr') return 'AI Studio XR (xr)';
  if (mode === 'default') return 'Classic (default)';
  return 'Keep current';
}

function copyViaExecCommand(text) {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', 'true');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(area);
  return ok;
}

export function BlueprintStudioCard({ user }) {
  const queryClient = useQueryClient();

  const [current, setCurrent] = useState(null);
  const [currentUiMode, setCurrentUiMode] = useState(getUiVariant);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [rawInput, setRawInput] = useState('');
  const [createStarterItems, setCreateStarterItems] = useState(true);
  const [showPrompt, setShowPrompt] = useState(false);
  const [copied, setCopied] = useState(false);
  const [applying, setApplying] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [lastResultMessage, setLastResultMessage] = useState(null);

  const loadCurrent = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.get('/api/blueprint/current');
      setCurrent(data);
      return data;
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load current blueprint');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCurrent();
  }, [loadCurrent]);

  useEffect(() => {
    const syncVariant = () => setCurrentUiMode(getUiVariant());
    window.addEventListener(UI_VARIANT_EVENT, syncVariant);
    return () => window.removeEventListener(UI_VARIANT_EVENT, syncVariant);
  }, []);

  const setupPrompt = useMemo(
    () =>
      buildExternalAiBlueprintPrompt({
        profileName: current?.activeBlueprintName || user?.name,
        theme: { uiMode: currentUiMode },
        hiddenModules: current?.navHiddenModules || [],
        pinnedOrder: current?.navOrder || [],
      }),
    [
      current?.activeBlueprintName,
      current?.navHiddenModules,
      current?.navOrder,
      currentUiMode,
      user?.name,
    ],
  );

  const parseState = useMemo(() => {
    if (!rawInput.trim()) {
      return { status: 'empty', blueprint: null, error: null, issues: [] };
    }
    let extracted;
    try {
      extracted = extractBlueprintJson(rawInput);
    } catch (err) {
      return {
        status: 'error',
        blueprint: null,
        error: err instanceof Error ? err.message : 'Could not read blueprint JSON.',
        issues: [],
      };
    }

    const result = lifeOsBlueprintV1Schema.safeParse(extracted);
    if (!result.success) {
      const issues = result.error.issues.slice(0, 6).map((issue) => {
        const path = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
        return `${path}${issue.message}`;
      });
      return {
        status: 'error',
        blueprint: null,
        error: 'Some fields need a quick adjustment before applying:',
        issues,
      };
    }

    return { status: 'valid', blueprint: result.data, error: null, issues: [] };
  }, [rawInput]);

  async function handleCopyPrompt() {
    let didCopy = false;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(setupPrompt);
        didCopy = true;
      }
    } catch {
      didCopy = false;
    }

    if (!didCopy) {
      try {
        didCopy = copyViaExecCommand(setupPrompt);
      } catch {
        didCopy = false;
      }
    }

    if (didCopy) {
      setCopied(true);
      toast.success('Setup prompt copied — paste it into Gemini, ChatGPT, or any AI.');
      setTimeout(() => setCopied(false), 2500);
    } else {
      setShowPrompt(true);
      toast.info('Select and copy the setup prompt shown below.');
    }
  }

  async function handleApply() {
    if (!parseState.blueprint || applying || undoing) return;
    setApplying(true);
    setLastResultMessage(null);
    try {
      const payload = {
        ...parseState.blueprint,
        createStarterItems,
      };
      const res = await api.post('/api/blueprint/apply', payload);
      const nextUiMode = res?.applied?.uiMode ?? parseState.blueprint.theme?.uiMode;
      if (nextUiMode === 'default' || nextUiMode === 'xr') {
        setUiVariant(nextUiMode);
      }

      if (res?.applied) {
        setCurrent((prev) => ({
          activeBlueprintName: res.applied.activeBlueprintName,
          blueprintAppliedAt: res.applied.blueprintAppliedAt,
          hasBackup: Boolean(res.applied.hasBackup),
          navHiddenModules: res.applied.navHiddenModules || [],
          navOrder: res.applied.navOrder || [],
          themeMode: prev?.themeMode || user?.theme_mode || 'system',
        }));
      } else {
        await loadCurrent();
      }

      void queryClient.invalidateQueries({ queryKey: AUTH_KEY });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['habits'] });

      const addedBits = [];
      if (res?.createdTasks > 0) {
        addedBits.push(`${res.createdTasks} task${res.createdTasks === 1 ? '' : 's'}`);
      }
      if (res?.createdHabits > 0) {
        addedBits.push(`${res.createdHabits} habit${res.createdHabits === 1 ? '' : 's'}`);
      }
      const suffix = addedBits.length > 0 ? ` Added ${addedBits.join(' and ')}.` : '';
      const msg = `Applied "${parseState.blueprint.profileName}".${suffix}`;
      setLastResultMessage(msg);
      setRawInput('');
      toast.success(msg);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not apply blueprint');
    } finally {
      setApplying(false);
    }
  }

  async function handleUndo() {
    if (!current?.hasBackup || applying || undoing) return;
    setUndoing(true);
    setLastResultMessage(null);
    try {
      const res = await api.post('/api/blueprint/undo', {});
      const next = await loadCurrent();

      const restoredUiMode = res?.uiMode ?? res?.restoredUiMode ?? next?.uiMode;
      if (restoredUiMode === 'default' || restoredUiMode === 'xr') {
        setUiVariant(restoredUiMode);
      }
      if (next?.themeMode && THEME_MODES.includes(next.themeMode)) {
        applyThemeMode(next.themeMode);
        try {
          localStorage.setItem('life-os-theme', next.themeMode);
        } catch {
          // Ignore storage errors (private browsing).
        }
      }

      void queryClient.invalidateQueries({ queryKey: AUTH_KEY });
      const msg = 'Restored your previous workspace layout.';
      setLastResultMessage(msg);
      toast.success(msg);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not undo blueprint');
    } finally {
      setUndoing(false);
    }
  }

  const blueprint = parseState.blueprint;
  const appliedAtLabel = formatAppliedTime(current?.blueprintAppliedAt);
  const visionAreas = blueprint?.vision?.areas || [];
  const morningTopics = blueprint?.morningBrief?.topics || [];
  const taskCount = blueprint?.starterTasks?.length || 0;
  const habitCount = blueprint?.starterHabits?.length || 0;

  return (
    <Card aria-label="BYO-AI Blueprint Studio" className="p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Wand2 className="h-5 w-5 text-[var(--marigold)]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">BYO-AI Blueprint Studio</h2>
          </div>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Personalize your workspace using Gemini, ChatGPT, or any AI you already enjoy — review
            every change before applying, with 1-click undo.
          </p>
        </div>

        {current?.activeBlueprintName && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs">
            <span className="font-semibold text-[var(--text)]">
              Active: {current.activeBlueprintName}
            </span>
            {appliedAtLabel && (
              <span className="block text-[var(--text-muted)]">Applied {appliedAtLabel}</span>
            )}
          </div>
        )}
      </div>

      {loading && (
        <p className="text-sm text-[var(--text-muted)]" role="status">
          Loading blueprint status…
        </p>
      )}

      {!loading && loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-sm"
        >
          <span className="text-[var(--rose-text)]">{loadError}</span>
          <Button variant="outline" size="sm" onClick={() => void loadCurrent()}>
            Retry
          </Button>
        </div>
      )}

      {lastResultMessage && (
        <div
          role="status"
          className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm text-[var(--leaf-text)]"
        >
          {lastResultMessage}
        </div>
      )}

      {/* Step 1: Copy Setup Prompt */}
      <div className="space-y-3 border-t border-[var(--border)] pt-4">
        <div>
          <h3 className="font-display text-base font-semibold">Step 1: Copy Setup Prompt</h3>
          <p className="mt-0.5 text-sm text-[var(--text-muted)]">
            Copy this guided prompt and paste it into Gemini, ChatGPT, or any AI assistant. It asks
            a few short, skippable questions and outputs a clean setup block.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={handleCopyPrompt}>
            {copied ? (
              <Check className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
            {copied ? 'Prompt Copied' : 'Copy Setup Prompt'}
          </Button>
          <Button
            variant="outline"
            onClick={() => setShowPrompt((prev) => !prev)}
            aria-expanded={showPrompt}
          >
            {showPrompt ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
            {showPrompt ? 'Hide Prompt' : 'Preview Prompt'}
          </Button>
        </div>

        {showPrompt && (
          <textarea
            readOnly
            aria-label="Blueprint setup prompt text"
            value={setupPrompt}
            rows={8}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 font-mono text-xs text-[var(--text)]"
          />
        )}
      </div>

      {/* Step 2: Paste Blueprint JSON */}
      <div className="space-y-2.5 border-t border-[var(--border)] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-semibold">Step 2: Paste Blueprint JSON</h3>
          {rawInput && (
            <Button variant="ghost" size="sm" onClick={() => setRawInput('')}>
              Clear
            </Button>
          )}
        </div>
        <Label htmlFor="blueprint-json-input" className="text-xs text-[var(--text-muted)]">
          Paste the AI reply directly — surrounding text and markdown code fences are handled
          automatically.
        </Label>
        <textarea
          id="blueprint-json-input"
          rows={6}
          value={rawInput}
          onChange={(e) => setRawInput(e.target.value)}
          placeholder='```json&#10;{ "schemaVersion": "life-os-blueprint-v1", "profileName": "My Calm Setup", ... }&#10;```'
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 font-mono text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus-visible:outline-2"
        />

        {parseState.status === 'error' && (
          <div
            role="alert"
            className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-sm text-[var(--rose-text)] space-y-1"
          >
            <p className="font-medium">{parseState.error}</p>
            {parseState.issues.length > 0 && (
              <ul className="list-disc pl-5 text-xs space-y-0.5">
                {parseState.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Step 3: Preview Diff */}
      <div className="space-y-3 border-t border-[var(--border)] pt-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--marigold)]" aria-hidden="true" />
          <h3 className="font-display text-base font-semibold">Step 3: Preview Diff</h3>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--leaf-text)]"
            aria-hidden="true"
          />
          <p className="text-[var(--text)]">
            <span className="font-semibold">Today</span> and{' '}
            <span className="font-semibold">Settings</span> remain protected and always stay visible
            in navigation.
          </p>
        </div>

        {!blueprint ? (
          <p className="rounded-xl border border-dashed border-[var(--border)] px-4 py-3 text-sm text-[var(--text-muted)]">
            Paste a valid blueprint above to preview your profile name, visual style, module order,
            vision areas, and starter items before anything changes.
          </p>
        ) : (
          <div className="muted-panel rounded-xl p-4 space-y-3 text-sm">
            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold text-[var(--text-muted)]">Profile Name</dt>
                <dd className="mt-0.5 font-medium text-[var(--text)]">
                  {current?.activeBlueprintName ? (
                    <>
                      <span className="text-[var(--text-muted)]">
                        {current.activeBlueprintName} →{' '}
                      </span>
                      {blueprint.profileName}
                    </>
                  ) : (
                    blueprint.profileName
                  )}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-semibold text-[var(--text-muted)]">UI Mode</dt>
                <dd className="mt-0.5 font-medium text-[var(--text)]">
                  {blueprint.theme?.uiMode ? (
                    <>
                      <span className="text-[var(--text-muted)]">
                        {uiModeLabel(currentUiMode)} →{' '}
                      </span>
                      {uiModeLabel(blueprint.theme.uiMode)}
                    </>
                  ) : (
                    `Keep current (${uiModeLabel(currentUiMode)})`
                  )}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-semibold text-[var(--text-muted)]">Hidden Modules</dt>
                <dd className="mt-0.5 text-[var(--text)]">
                  {blueprint.navigation?.hiddenModules !== undefined ? (
                    <>
                      {current?.navHiddenModules?.length > 0 && (
                        <span className="text-[var(--text-muted)]">
                          {formatModuleList(current.navHiddenModules)} →{' '}
                        </span>
                      )}
                      {formatModuleList(blueprint.navigation.hiddenModules)}
                    </>
                  ) : (
                    `Keep current (${formatModuleList(current?.navHiddenModules)})`
                  )}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-semibold text-[var(--text-muted)]">Ordered Modules</dt>
                <dd className="mt-0.5 text-[var(--text)]">
                  {blueprint.navigation?.pinnedOrder !== undefined
                    ? formatModuleList(blueprint.navigation.pinnedOrder)
                    : `Keep current (${formatModuleList(current?.navOrder)})`}
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold text-[var(--text-muted)]">
                  Vision Areas ({visionAreas.length})
                </dt>
                <dd className="mt-1 text-[var(--text)]">
                  {visionAreas.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {visionAreas.map((area) => (
                        <span
                          key={area.name}
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium"
                        >
                          {area.name}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[var(--text-muted)]">No vision changes included</span>
                  )}
                  {blueprint.vision?.boardTitle && (
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      Board title: {blueprint.vision.boardTitle}
                    </p>
                  )}
                  {blueprint.vision?.anchorQuote && (
                    <p className="mt-0.5 text-xs italic text-[var(--text-muted)]">
                      &ldquo;{blueprint.vision.anchorQuote}&rdquo;
                    </p>
                  )}
                </dd>
              </div>

              {morningTopics.length > 0 && (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-semibold text-[var(--text-muted)]">
                    Morning Brief Topics ({morningTopics.length})
                  </dt>
                  <dd className="mt-0.5 text-xs text-[var(--text)]">{morningTopics.join(', ')}</dd>
                </div>
              )}

              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold text-[var(--text-muted)]">Starter Items</dt>
                <dd className="mt-0.5 text-[var(--text)]">
                  {taskCount} starter task{taskCount === 1 ? '' : 's'} &middot; {habitCount}{' '}
                  starter habit{habitCount === 1 ? '' : 's'}
                </dd>
              </div>
            </dl>

            {(taskCount > 0 || habitCount > 0) && (
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 border-t border-[var(--border)] pt-2.5 text-sm text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={createStarterItems}
                  onChange={(e) => setCreateStarterItems(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--border)] accent-[#F2A61D]"
                />
                <span>Also add starter tasks &amp; habits (duplicates skipped automatically)</span>
              </label>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <Button
            variant="primary"
            onClick={handleApply}
            disabled={!blueprint || applying || undoing}
          >
            <Wand2 className="h-4 w-4" aria-hidden="true" />
            {applying ? 'Applying…' : 'Apply Blueprint'}
          </Button>
          <Button
            variant="outline"
            onClick={handleUndo}
            disabled={!current?.hasBackup || applying || undoing}
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
            {undoing ? 'Restoring…' : '1-Click Undo'}
          </Button>
        </div>
      </div>
    </Card>
  );
}
