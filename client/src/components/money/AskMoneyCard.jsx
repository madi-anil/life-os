import { useState } from 'react';
import { Lock, MessageSquareText, Send, ShieldCheck, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { buildAskMoneyBridgePrompt } from '@life-os/shared';
import { useAiSettings } from '../../hooks/useAiSettings.js';
import { useAskExpenses } from '../../hooks/useQueries.js';
import { formatINR } from '../../lib/utils.js';
import { AiPromptBridgeModal } from '../ai/AiPromptBridgeModal.jsx';
import { AiProviderBadge } from '../ai/AiProviderBadge.jsx';
import { AiQuotaBanner } from '../ai/AiQuotaBanner.jsx';
import { Button, Input } from '../ui/primitives.jsx';

const QUICK_QUESTIONS = [
  'Top category this month?',
  'Last week spend?',
  'Compare with last month',
  'Net cashflow?',
];

export default function AskMoneyCard({ month }) {
  const [question, setQuestion] = useState('');
  const [lastQuestion, setLastQuestion] = useState('');
  const [lastUsedAi, setLastUsedAi] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [quotaError, setQuotaError] = useState('');
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [bridgePrompt, setBridgePrompt] = useState('');

  const askExpenses = useAskExpenses();
  const { isChatbotMode } = useAiSettings();

  async function submitQuestion(rawText, useAi = false) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return;
    setErrorMsg('');
    setQuotaError('');
    setLastQuestion(trimmed);
    setLastUsedAi(Boolean(useAi));

    try {
      const data = await askExpenses.mutateAsync({
        question: trimmed,
        month,
        useAi: Boolean(useAi),
      });
      setResult(data);
    } catch (err) {
      const msg = err?.message || 'Could not answer your ledger question right now.';
      if (/quota|rate limit|429/i.test(msg)) {
        setQuotaError(msg);
      }
      setErrorMsg(msg);
      toast.error(msg);
    }
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    submitQuestion(question, false);
  }

  function handleChipClick(chip) {
    setQuestion(chip);
    submitQuestion(chip, false);
  }

  async function handleSummarizeWithAi() {
    const targetQuestion = question.trim() || lastQuestion || 'Summarize my spending this month';
    if (!question.trim()) {
      setQuestion(targetQuestion);
    }
    if (isChatbotMode) {
      setLastQuestion(targetQuestion);
      let metrics = result?.metrics || null;
      if (!metrics) {
        try {
          const sqlData = await askExpenses.mutateAsync({
            question: targetQuestion,
            month,
            useAi: false,
          });
          setResult(sqlData);
          metrics = sqlData?.metrics || null;
        } catch {
          // Proceed with question only
        }
      }
      setBridgePrompt(
        buildAskMoneyBridgePrompt({
          question: targetQuestion,
          month,
          summary: metrics || {},
        }),
      );
      setBridgeOpen(true);
      return;
    }
    submitQuestion(targetQuestion, true);
  }

  function handleApplyBridgeReply(replyText) {
    setResult((prev) => ({
      ...(prev || {}),
      mode: 'ai',
      answer: replyText,
    }));
    setLastUsedAi(true);
    toast.success('Applied chatbot summary.');
  }

  const answerText =
    result?.answer || result?.summary || result?.reply || result?.text || result?.message || '';
  const bullets = Array.isArray(result?.highlights)
    ? result.highlights
    : Array.isArray(result?.bullets)
      ? result.bullets
      : [];
  const usedAiResponse = result?.mode
    ? result.mode === 'ai'
    : Boolean(result?.usedAi ?? result?.useAi ?? (result && lastUsedAi));

  return (
    <section
      aria-label="Ask Your Ledger"
      data-testid="ask-money-card"
      className="frosted-card flex flex-col justify-between rounded-2xl p-5"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareText className="h-4 w-4 shrink-0 text-[#F2A61D]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[var(--text)]">
              Ask Your Ledger
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#2F9E74]/14 px-2.5 py-1 text-[11px] font-semibold text-[var(--leaf-text)]">
            <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Your Private Ledger · ₹0 SQL</span>
          </span>
        </div>

        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Instant answers from your local SQL totals. Optional AI summary runs only when you click
          it.
        </p>

        {/* Quick-question chips */}
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Quick questions">
          {QUICK_QUESTIONS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={askExpenses.isPending}
              onClick={() => handleChipClick(chip)}
              className="min-h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--text)] transition-colors hover:bg-[var(--surface-muted)] disabled:opacity-50 cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Question form */}
        <form onSubmit={handleFormSubmit} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <div className="min-w-0 flex-1">
            <Input
              id="ask-money-input"
              name="askMoney"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about categories, weekly spend, tags, or cashflow…"
              aria-label="Ask a question about your money ledger"
            />
          </div>
          <Button type="submit" disabled={askExpenses.isPending || !question.trim()}>
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{askExpenses.isPending && !lastUsedAi ? 'Checking…' : 'Ask'}</span>
          </Button>
        </form>

        {/* Explicit opt-in AI summary trigger */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={askExpenses.isPending}
            onClick={handleSummarizeWithAi}
          >
            <Sparkles className="h-3.5 w-3.5 text-[#F2A61D]" aria-hidden="true" />
            <span>
              {askExpenses.isPending && lastUsedAi ? 'Summarizing…' : 'Summarize with AI'}
            </span>
          </Button>

          <AiProviderBadge />
        </div>

        {quotaError && (
          <div className="mt-3">
            <AiQuotaBanner
              message={quotaError}
              onDismiss={() => setQuotaError('')}
              onOpenBridge={() => setBridgeOpen(true)}
            />
          </div>
        )}
      </div>

      <AiPromptBridgeModal
        open={bridgeOpen}
        onClose={() => setBridgeOpen(false)}
        title="Summarize your spending with a chatbot"
        subtitle="Only aggregated totals are included — never raw transaction descriptions."
        prompt={bridgePrompt}
        replyPlaceholder="Paste the spending summary from your chatbot here…"
        applyLabel="Apply Summary"
        onApplyReply={handleApplyBridgeReply}
      />

      {/* Answer / Error area */}
      <div className="mt-4">
        {askExpenses.isPending && (
          <div
            aria-live="polite"
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-sm text-[var(--text-muted)]"
          >
            {lastUsedAi
              ? 'Generating summary from aggregated totals…'
              : 'Querying your private SQL ledger…'}
          </div>
        )}

        {!askExpenses.isPending && errorMsg && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D6455D]/35 bg-[#D6455D]/10 p-3.5 text-sm text-[var(--rose-text)]"
          >
            <span>{errorMsg}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => submitQuestion(lastQuestion || question, lastUsedAi)}
            >
              Retry
            </Button>
          </div>
        )}

        {!askExpenses.isPending && !errorMsg && result && (
          <div
            data-testid="ask-money-answer"
            className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-muted)]">{lastQuestion}</span>
              {usedAiResponse ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F2A61D]/18 px-2 py-0.5 text-[11px] font-semibold text-[#925E04] dark:text-[#FFD27D]">
                  <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Gemini AI · Aggregated totals only</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#2F9E74]/14 px-2 py-0.5 text-[11px] font-semibold text-[var(--leaf-text)]">
                  <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Your Private Ledger · ₹0 SQL</span>
                </span>
              )}
            </div>

            {answerText && (
              <p className="text-sm leading-relaxed text-[var(--text)]">{answerText}</p>
            )}

            {bullets.length > 0 && (
              <ul className="space-y-1 text-xs text-[var(--text-muted)]">
                {bullets.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span aria-hidden="true">•</span>
                    <span>
                      {typeof item === 'string'
                        ? item
                        : `${item.label || item.title || ''}: ${item.value !== undefined ? formatINR(item.value) : ''}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
