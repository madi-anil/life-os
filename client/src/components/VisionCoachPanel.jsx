import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ArrowRight, Check, Copy, Pencil, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import {
  PRESET_VISION_TEMPLATES,
  buildLocalVisionCoachDraft,
  buildVisionCoachProfile,
  getInterviewQuestionsForTemplate,
} from '@life-os/shared';
import { api } from '../api/client.js';
import { Button, Card } from './ui/primitives.jsx';

export function VisionCoachPanel() {
  const [customTemplates, setCustomTemplates] = useState([]);
  const [templateId, setTemplateId] = useState(PRESET_VISION_TEMPLATES[0].id);

  // stage: 'interview' | 'confirm' | 'result'
  const [stage, setStage] = useState('interview');
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState(null);
  const [savedBoardId, setSavedBoardId] = useState(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  useEffect(() => {
    api
      .get('/api/vision/templates')
      .then((res) => {
        if (Array.isArray(res?.custom)) setCustomTemplates(res.custom);
      })
      .catch(() => {});
  }, []);

  const allTemplates = useMemo(
    () => [...PRESET_VISION_TEMPLATES, ...customTemplates],
    [customTemplates],
  );
  const selected = allTemplates.find((t) => t.id === templateId) || PRESET_VISION_TEMPLATES[0];
  const questions = useMemo(() => getInterviewQuestionsForTemplate(selected), [selected]);
  const totalSteps = questions.length;
  const safeIndex = Math.min(stepIndex, Math.max(0, totalSteps - 1));
  const currentQuestion = questions[safeIndex];
  const currentKey = `${selected.id}-${currentQuestion.id}`;
  const currentAnswer = answers[currentKey] || '';

  const qaList = useMemo(
    () =>
      questions.map((q) => ({
        topic: q.topic,
        question: q.question,
        answer: String(answers[`${selected.id}-${q.id}`] || '').trim(),
      })),
    [questions, answers, selected.id],
  );
  const answeredList = useMemo(() => qaList.filter((item) => item.answer.length > 0), [qaList]);

  const previewProfile = useMemo(
    () => buildVisionCoachProfile({ template: selected, answers: qaList }),
    [selected, qaList],
  );

  function selectTemplate(nextId) {
    setTemplateId(nextId);
    setStepIndex(0);
    setStage('interview');
    setDraft(null);
    setSavedBoardId(null);
    setCopiedPrompt(false);
  }

  function advanceStep() {
    if (safeIndex + 1 < totalSteps) {
      setStepIndex(safeIndex + 1);
    } else {
      setStage('confirm');
    }
  }

  function handleNext(e) {
    e?.preventDefault();
    advanceStep();
  }

  function handleSkip() {
    setAnswers((prev) => ({ ...prev, [currentKey]: '' }));
    advanceStep();
  }

  function handleBack() {
    if (stage === 'confirm') {
      setStage('interview');
      setStepIndex(Math.max(0, totalSteps - 1));
      return;
    }
    setStepIndex((prev) => Math.max(0, prev - 1));
  }

  async function handleConfirmAndBuild() {
    if (answeredList.length === 0) {
      toast.error('Answer at least one question before building your board.');
      setStage('interview');
      setStepIndex(0);
      return;
    }

    setBusy(true);
    setSavedBoardId(null);
    setCopiedPrompt(false);
    try {
      const res = await api.post('/api/ai/vision-coach', {
        template_id: selected.id,
        template_name: selected.name,
        mood: selected.mood || '',
        areas: selected.areas,
        palette: selected.palette,
        answers: answeredList,
        profile: previewProfile.map(({ id, topic, goal, visualIdea }) => ({
          id,
          topic,
          goal,
          visualIdea,
        })),
      });
      setDraft(
        res?.draft ||
          buildLocalVisionCoachDraft({
            template: selected,
            answers: answeredList,
            profile: previewProfile,
          }),
      );
      setStage('result');
      toast.success(
        res?.model === 'local-fallback'
          ? 'Vision board & 9:16 prompt ready (offline coach mode).'
          : '2027 Vision Board draft & 9:16 prompt ready!',
      );
    } catch {
      setDraft(
        buildLocalVisionCoachDraft({
          template: selected,
          answers: answeredList,
          profile: previewProfile,
        }),
      );
      setStage('result');
      toast.info('Created offline 2027 Vision Board draft & 9:16 prompt.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyPrompt() {
    const promptText = draft?.masterImagePrompt || '';
    if (!promptText) return;
    try {
      await navigator.clipboard.writeText(promptText);
      setCopiedPrompt(true);
      toast.success('9:16 image prompt copied!');
      setTimeout(() => setCopiedPrompt(false), 2500);
    } catch {
      toast.error('Could not copy automatically — select the text manually.');
    }
  }

  async function handleSaveBoard() {
    if (!draft) return;
    setSaving(true);
    try {
      const res = await api.post('/api/vision/boards', {
        title: draft.title,
        template_id: draft.template_id,
        anchor_quote: draft.anchor_quote,
        palette: draft.palette,
        areas: draft.areas,
        wallpaper_mode: draft.wallpaper_mode || 'collage',
      });
      setSavedBoardId(res?.board?.id || 'saved');
      toast.success(`Saved "${draft.title}" to Vision Boards!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save Vision Board.');
    } finally {
      setSaving(false);
    }
  }

  const progressPct =
    stage === 'interview'
      ? Math.round(((safeIndex + 1) / totalSteps) * 100)
      : 100;

  return (
    <Card className="p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold">2027 Dream-Life Vision Coach</h2>
        </div>
        <span className="text-xs text-[var(--text-muted)]">
          {stage === 'interview'
            ? `Question ${safeIndex + 1} of ${totalSteps}`
            : stage === 'confirm'
              ? 'Profile Confirmation'
              : 'Board Draft Ready'}
        </span>
      </div>

      {/* Template Picker (available cleanly before building) */}
      {stage !== 'result' && (
        <div className="grid gap-2 sm:grid-cols-3">
          {allTemplates.map((tpl) => {
            const active = tpl.id === selected.id;
            const swatch = tpl.palette?.accent || tpl.palette?.primary || '#C49A45';
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => selectTemplate(tpl.id)}
                className={`min-h-11 rounded-xl border p-3 text-left transition cursor-pointer ${
                  active
                    ? 'border-[#F2A61D] bg-[#F2A61D]/10 text-[var(--text)]'
                    : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:opacity-90'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/10"
                    style={{ backgroundColor: swatch }}
                    aria-hidden="true"
                  />
                  <span className="text-sm font-semibold">{tpl.name}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-muted)]">
                  {tpl.mood || `${(tpl.areas || []).length} custom focus areas`}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Progress Bar */}
      <div className="space-y-1.5">
        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
          <div
            className="h-full rounded-full bg-[#F2A61D] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        {stage === 'interview' && (
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>{currentQuestion.topic}</span>
            <span>{answeredList.length} answered</span>
          </div>
        )}
      </div>

      {/* Stage 1: One Question at a Time */}
      {stage === 'interview' && (
        <form onSubmit={handleNext} className="space-y-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 sm:p-5 space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#F2A61D]">
              Step {safeIndex + 1} · {currentQuestion.topic}
            </p>
            <label
              htmlFor="vision-coach-answer"
              className="block font-display text-lg font-semibold leading-snug text-[var(--text)]"
            >
              {currentQuestion.question}
            </label>
            <textarea
              id="vision-coach-answer"
              rows={3}
              value={currentAnswer}
              onChange={(e) =>
                setAnswers((prev) => ({ ...prev, [currentKey]: e.target.value }))
              }
              placeholder={currentQuestion.placeholder}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus-visible:outline-2"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleBack}
              disabled={safeIndex === 0}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </Button>

            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="ghost" onClick={handleSkip}>
                Skip
              </Button>
              <Button type="submit">
                {safeIndex + 1 < totalSteps ? 'Next Question' : 'Review Profile'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* Stage 2: Profile Confirmation */}
      {stage === 'confirm' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold tracking-wide text-[var(--text)]">
                MY 2027 DREAM LIFE PROFILE
              </h3>
              <span className="text-xs text-[var(--text-muted)]">
                {previewProfile.length} goals mapped to visuals
              </span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {previewProfile.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 space-y-1"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#F2A61D]">
                    {item.topic}
                  </p>
                  <p className="text-sm font-medium text-[var(--text)]">{item.goal}</p>
                  <p className="text-xs text-[var(--text-muted)]">Visual: {item.visualIdea}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#F2A61D]/40 bg-[#F2A61D]/10 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-medium text-[var(--text)]">
              Is this profile accurate, and shall I create your vision board?
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setStage('interview');
                  setStepIndex(0);
                }}
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Edit Answers
              </Button>
              <Button type="button" onClick={handleConfirmAndBuild} disabled={busy}>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {busy ? 'Building Board…' : 'Confirm & Build'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Stage 3: Draft Preview + 9:16 Wallpaper Prompt */}
      {stage === 'result' && draft && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-[var(--text)]">{draft.title}</h3>
              <p className="text-sm italic text-[var(--text-muted)]">“{draft.anchor_quote}”</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setStage('confirm')}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Profile
            </Button>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {(draft.areas || []).map((area) => (
              <div
                key={area.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3"
              >
                <p className="text-xs font-semibold text-[var(--text)]">{area.name}</p>
                <ul className="mt-1 space-y-1 text-xs text-[var(--text-muted)]">
                  {(area.items || []).map((it) => (
                    <li key={it.id}>{it.content}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {draft.masterImagePrompt && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--text)]">
                9:16 Phone Wallpaper Master Image Prompt
              </p>
              <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-xs leading-relaxed text-[var(--text-muted)]">
                {draft.masterImagePrompt}
              </pre>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button onClick={handleSaveBoard} disabled={saving || Boolean(savedBoardId)}>
              {savedBoardId ? 'Saved to Vision Boards' : saving ? 'Saving…' : 'Create Vision Board'}
            </Button>
            {draft.masterImagePrompt && (
              <Button type="button" variant="secondary" onClick={handleCopyPrompt}>
                {copiedPrompt ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
                {copiedPrompt ? 'Prompt Copied' : 'Copy 9:16 Image Prompt'}
              </Button>
            )}
            {savedBoardId && (
              <Button asChild variant="outline">
                <Link to="/vision">
                  Open Vision Boards
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
