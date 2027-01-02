import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { AI_BYOK_PROVIDERS, AI_BYOK_PROVIDER_META } from '@life-os/shared';
import { useAiSettings } from '../hooks/useAiSettings.js';
import { Button, Input, Label } from './ui/primitives.jsx';

export function SettingsAiByokCard() {
  const {
    aiMode,
    providers,
    activeProvider,
    isLoading,
    updateMode,
    saveProvider,
    removeProvider,
    testProvider,
  } = useAiSettings();

  const [selectedTab, setSelectedTab] = useState('gemini');
  const [guideOpen, setGuideOpen] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [modelInput, setModelInput] = useState('');
  const [baseUrlInput, setBaseUrlInput] = useState('');
  const [testResults, setTestResults] = useState({});

  const meta = AI_BYOK_PROVIDER_META[selectedTab];
  const saved = providers.find((p) => p.provider === selectedTab) || {
    provider: selectedTab,
    hasKey: false,
    last4: null,
    defaultModel: meta.defaultModel,
    baseUrl: meta.baseUrl || '',
    isActive: false,
  };

  useEffect(() => {
    setApiKeyInput('');
    setShowKey(false);
    setModelInput(saved.defaultModel || meta.defaultModel || '');
    setBaseUrlInput(selectedTab === 'custom' ? saved.baseUrl || '' : '');
  }, [selectedTab, saved.defaultModel, saved.baseUrl, meta.defaultModel]);

  async function handleModeChange(nextMode) {
    try {
      await updateMode.mutateAsync(nextMode);
      toast.success(
        nextMode === 'chatbot'
          ? 'Switched to Chatbot Copy-Paste Mode (free, no key needed).'
          : 'Switched to Direct API (BYOK) mode.',
      );
    } catch (err) {
      toast.error(err?.message || 'Could not update AI mode.');
    }
  }

  async function handleSave(setAsActive = undefined) {
    try {
      const payload = {
        provider: selectedTab,
        defaultModel: modelInput.trim(),
        ...(selectedTab === 'custom' ? { baseUrl: baseUrlInput.trim() } : {}),
        ...(apiKeyInput.trim() ? { apiKey: apiKeyInput.trim() } : {}),
        ...(typeof setAsActive === 'boolean' ? { isActive: setAsActive } : {}),
      };
      await saveProvider.mutateAsync(payload);
      setApiKeyInput('');
      setShowKey(false);
      toast.success(
        setAsActive
          ? `${meta.label} saved and set as active provider.`
          : `${meta.label} settings saved securely.`,
      );
    } catch (err) {
      toast.error(err?.message || `Could not save ${meta.label} settings.`);
    }
  }

  async function handleTest() {
    setTestResults((prev) => ({ ...prev, [selectedTab]: { pending: true } }));
    try {
      const res = await testProvider.mutateAsync(selectedTab);
      setTestResults((prev) => ({ ...prev, [selectedTab]: res }));
      if (res?.ok) {
        toast.success(`${meta.label} key verified (${res.latencyMs}ms).`);
      } else {
        toast.error(res?.error || `${meta.label} test failed.`);
      }
    } catch (err) {
      const errMsg = err?.message || 'Test request failed.';
      setTestResults((prev) => ({ ...prev, [selectedTab]: { ok: false, error: errMsg } }));
      toast.error(errMsg);
    }
  }

  async function handleRemove() {
    try {
      await removeProvider.mutateAsync(selectedTab);
      setTestResults((prev) => {
        const next = { ...prev };
        delete next[selectedTab];
        return next;
      });
      toast.success(`Removed saved ${meta.label} key.`);
    } catch (err) {
      toast.error(err?.message || `Could not remove ${meta.label} key.`);
    }
  }

  const currentTest = testResults[selectedTab];

  return (
    <section
      id="ai-byok"
      aria-label="AI and BYOK settings"
      className="flat-panel rounded-2xl p-4 sm:p-5 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 shrink-0 text-[#F2A61D]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">AI & BYOK</h2>
          </div>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Use free Chatbot Copy-Paste Mode with zero setup, or bring your own encrypted API key for direct in-app AI.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#2F9E74]" aria-hidden="true" />
          Encrypted at rest
        </span>
      </div>

      {/* Mode selector */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="AI mode">
        <button
          type="button"
          role="radio"
          aria-checked={aiMode === 'chatbot'}
          disabled={isLoading || updateMode.isPending}
          onClick={() => handleModeChange('chatbot')}
          className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
            aiMode === 'chatbot'
              ? 'border-[#F2A61D] bg-[#F2A61D]/10'
              : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]/60'
          }`}
        >
          <ClipboardCopy className="mt-0.5 h-4 w-4 shrink-0 text-[#F2A61D]" aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[var(--text)]">
              Chatbot Copy-Paste
              <span className="ml-1.5 text-xs font-medium text-[var(--leaf-text)]">Free</span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              No key needed. Auto-builds prompts for Gemini, ChatGPT, Claude, or Grok.
            </p>
          </div>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={aiMode === 'byok'}
          disabled={isLoading || updateMode.isPending}
          onClick={() => handleModeChange('byok')}
          className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
            aiMode === 'byok'
              ? 'border-[#2F9E74] bg-[#2F9E74]/10'
              : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]/60'
          }`}
        >
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[#2F9E74]" aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[var(--text)]">Direct API (BYOK)</div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {activeProvider
                ? `Active: ${AI_BYOK_PROVIDER_META[activeProvider.provider]?.label} ••••${activeProvider.last4}`
                : 'Runs AI directly in-app using your own saved provider key.'}
            </p>
          </div>
        </button>
      </div>

      {/* Provider tabs */}
      <div className="space-y-4">
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="AI providers"
        >
          {AI_BYOK_PROVIDERS.map((id) => {
            const pMeta = AI_BYOK_PROVIDER_META[id];
            const pRow = providers.find((p) => p.provider === id);
            const isSelected = selectedTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedTab(id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[var(--text)] bg-[var(--text)] text-[var(--surface)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <span>{pMeta.label}</span>
                {pRow?.hasKey && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      pRow.isActive ? 'bg-[#2F9E74]' : 'bg-[#F2A61D]'
                    }`}
                    aria-label={pRow.isActive ? 'Active key' : 'Saved key'}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Active tab card */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-[var(--text)]">{meta.label}</h3>
                {saved.hasKey && (
                  <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                    ••••{saved.last4}
                  </span>
                )}
                {saved.hasKey && saved.isActive && (
                  <span className="rounded-full bg-[#2F9E74]/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--leaf-text)]">
                    Active
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">{meta.tierNote}</p>
            </div>
            {meta.docsUrl && (
              <a
                href={meta.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#B7790A] underline underline-offset-2 hover:opacity-80 dark:text-[#FFD27D]"
              >
                <span>{meta.docsLabel}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>

          {/* Collapsible guide */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40">
            <button
              type="button"
              onClick={() => setGuideOpen((v) => !v)}
              aria-expanded={guideOpen}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-[var(--text)] cursor-pointer"
            >
              <span>Step-by-step: How to get your key</span>
              {guideOpen ? (
                <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
              )}
            </button>
            {guideOpen && (
              <ol className="space-y-1.5 border-t border-[var(--border)] px-3 py-2.5 text-xs text-[var(--text-muted)] list-decimal list-inside">
                {meta.steps.map((step, i) => (
                  <li key={i} className="leading-relaxed">
                    {step}
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* Form inputs */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor={`byok-key-${selectedTab}`}>
                API Key {saved.hasKey ? '(leave blank to keep saved key)' : ''}
              </Label>
              <div className="relative">
                <Input
                  id={`byok-key-${selectedTab}`}
                  type={showKey ? 'text' : 'password'}
                  autoComplete="off"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={saved.hasKey ? `Saved (••••${saved.last4}) — paste new key to replace` : meta.keyPlaceholder}
                  className="pr-10 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  {showKey ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {selectedTab === 'custom' && (
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="byok-base-url">Base URL (HTTPS, OpenAI-compatible)</Label>
                <Input
                  id="byok-base-url"
                  type="url"
                  value={baseUrlInput}
                  onChange={(e) => setBaseUrlInput(e.target.value)}
                  placeholder="https://openrouter.ai/api/v1"
                  className="font-mono text-xs"
                />
              </div>
            )}

            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor={`byok-model-${selectedTab}`}>Model</Label>
              <Input
                id={`byok-model-${selectedTab}`}
                type="text"
                value={modelInput}
                onChange={(e) => setModelInput(e.target.value)}
                placeholder={meta.defaultModel || 'Enter model ID'}
                className="font-mono text-xs"
              />
              {meta.suggestedModels.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {meta.suggestedModels.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setModelInput(m.id)}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors cursor-pointer ${
                        modelInput === m.id
                          ? 'border-[#F2A61D] bg-[#F2A61D]/15 text-[var(--text)] font-medium'
                          : 'border-[var(--border)] bg-[var(--surface-muted)]/60 text-[var(--text-muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Test feedback */}
          {currentTest && !currentTest.pending && (
            <div
              role="status"
              className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs ${
                currentTest.ok
                  ? 'border-[#2F9E74]/40 bg-[#2F9E74]/10 text-[var(--leaf-text)]'
                  : 'border-[#D6455D]/40 bg-[#D6455D]/10 text-[var(--rose-text)]'
              }`}
            >
              {currentTest.ok ? (
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="min-w-0 break-words">
                {currentTest.ok
                  ? `Connected to ${currentTest.model} in ${currentTest.latencyMs}ms.`
                  : currentTest.error || 'Connection test failed.'}
              </span>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              disabled={saveProvider.isPending || (!saved.hasKey && !apiKeyInput.trim())}
              onClick={() => handleSave(undefined)}
            >
              {saveProvider.isPending ? 'Saving…' : 'Save'}
            </Button>
            {saved.hasKey && !saved.isActive && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={saveProvider.isPending}
                onClick={() => handleSave(true)}
              >
                Set Active
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!saved.hasKey || currentTest?.pending}
              onClick={handleTest}
            >
              {currentTest?.pending ? 'Testing…' : 'Test Key'}
            </Button>
            {saved.hasKey && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={removeProvider.isPending}
                onClick={handleRemove}
                className="text-[var(--rose-text)] hover:bg-[#D6455D]/10 sm:ml-auto"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </Button>
            )}
          </div>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
        Keys stay private on the server and are never included in data exports, admin previews, or backups. Binary PDF/audio tools automatically use your saved Gemini key when present.
      </p>
    </section>
  );
}
