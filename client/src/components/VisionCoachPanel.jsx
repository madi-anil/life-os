import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { PRESET_VISION_TEMPLATES, buildLocalVisionCoachDraft } from '@life-os/shared';
import { api } from '../api/client.js';
import { Button, Card } from './ui/primitives.jsx';

export function VisionCoachPanel() {
  const [customTemplates, setCustomTemplates] = useState([]);
  const [templateId, setTemplateId] = useState(PRESET_VISION_TEMPLATES[0].id);
  const [answers, setAnswers] = useState({});
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState(null);
  const [savedBoardId, setSavedBoardId] = useState(null);

  useEffect(() => {
    api
      .get('/api/vision/templates')
      .then((res) => {
        if (Array.isArray(res?.custom)) setCustomTemplates(res.custom);
      })
      .catch(() => {});
  }, []);

  const allTemplates = [...PRESET_VISION_TEMPLATES, ...customTemplates];
  const selected = allTemplates.find((t) => t.id === templateId) || PRESET_VISION_TEMPLATES[0];
  const questions =
    Array.isArray(selected.questions) && selected.questions.length > 0
      ? selected.questions
      : PRESET_VISION_TEMPLATES[0].questions;

  async function handleGenerate(e) {
    e.preventDefault();
    const qaList = questions.map((q, i) => ({
      question: q,
      answer: String(answers[`${selected.id}-${i}`] || '').trim(),
    }));
    if (qaList.every((x) => !x.answer)) {
      toast.error('Answer at least one question to guide the coach.');
      return;
    }
    setBusy(true);
    setSavedBoardId(null);
    try {
      const res = await api.post('/api/ai/vision-coach', {
        template_id: selected.id,
        template_name: selected.name,
        mood: selected.mood || '',
        areas: selected.areas,
        palette: selected.palette,
        answers: qaList.filter((x) => x.answer),
      });
      setDraft(res?.draft || buildLocalVisionCoachDraft({ template: selected, answers: qaList }));
      toast.success(
        res?.model === 'local-fallback'
          ? 'Draft created offline (set GEMINI_API_KEY for live Gemini coaching).'
          : '2027 Vision Board draft ready!',
      );
    } catch {
      setDraft(buildLocalVisionCoachDraft({ template: selected, answers: qaList }));
      toast.info('Created offline 2027 Vision Board draft.');
    } finally {
      setBusy(false);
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

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold">2027 Dream-Life Vision Coach</h2>
        </div>
        <span className="text-xs text-[var(--text-muted)]">Interview-first board builder</span>
      </div>

      {/* Template Picker */}
      <div className="grid gap-2 sm:grid-cols-3">
        {allTemplates.map((tpl) => {
          const active = tpl.id === selected.id;
          const swatch = tpl.palette?.accent || tpl.palette?.primary || '#C49A45';
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                setTemplateId(tpl.id);
                setDraft(null);
                setSavedBoardId(null);
              }}
              className={`min-h-11 rounded-xl border p-3 text-left transition cursor-pointer ${
                active
                  ? 'border-[#F2A61D] bg-[#F2A61D]/10 text-[var(--text)]'
                  : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:opacity-90'
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className="h-3.5 w-3.5 rounded-full border border-black/10"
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

      {/* Interview Questions */}
      <form onSubmit={handleGenerate} className="space-y-3">
        {questions.map((q, idx) => (
          <div key={`${selected.id}-${idx}`}>
            <label className="mb-1 block text-xs font-medium text-[var(--text)]">{q}</label>
            <textarea
              rows={2}
              value={answers[`${selected.id}-${idx}`] || ''}
              onChange={(e) =>
                setAnswers((prev) => ({ ...prev, [`${selected.id}-${idx}`]: e.target.value }))
              }
              placeholder="Write freely — a sentence or two is plenty…"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 text-sm text-[var(--text)]"
            />
          </div>
        ))}
        <Button type="submit" disabled={busy}>
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {busy ? 'Crafting Draft…' : 'Generate 2027 Board Draft'}
        </Button>
      </form>

      {/* Draft Preview */}
      {draft && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 space-y-3">
          <div>
            <h3 className="font-display text-lg font-bold text-[var(--text)]">{draft.title}</h3>
            <p className="text-sm italic text-[var(--text-muted)]">“{draft.anchor_quote}”</p>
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
          <div className="flex flex-wrap gap-2">
            <Button onClick={handleSaveBoard} disabled={saving || Boolean(savedBoardId)}>
              {savedBoardId ? 'Saved to Vision Boards' : saving ? 'Saving…' : 'Create Vision Board'}
            </Button>
            {savedBoardId && (
              <Button asChild variant="secondary">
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
