import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  ALL_VISION_TEMPLATES,
  DEFAULT_STYLE_LINE,
  NORTH_STAR_QUESTIONS,
  SCENE_PROMPT_QUESTIONS,
  buildBonusBoardPrompt,
  buildLocalNorthStarScenes,
  buildLocalVisionCoachDraft,
  buildSceneImagePrompt,
  buildVisionCoachBridgePrompt,
  buildVisionCoachProfile,
  classifyHaveDoBe,
  extractJsonBlock,
  getClarificationHint,
  getInterviewQuestionsForTemplate,
} from '@life-os/shared';
import { api } from '../api/client.js';
import { useAiSettings } from '../hooks/useAiSettings.js';
import { AiPromptBridgeModal } from './ai/AiPromptBridgeModal.jsx';
import { AiProviderBadge } from './ai/AiProviderBadge.jsx';
import { AiQuotaBanner } from './ai/AiQuotaBanner.jsx';
import { Button, Card, Input } from './ui/primitives.jsx';

const STAGES = [
  { id: 'interview', label: '1. Interview' },
  { id: 'have-do-be', label: '2. Have / Do / Be' },
  { id: 'north-star', label: '3. North Star' },
  { id: 'scenes', label: '4. Scenes' },
  { id: 'result', label: '5. Build' },
];

const BUCKET_LABELS = {
  have: 'HAVE',
  do: 'DO',
  be: 'BE',
};

export function VisionCoachPanel() {
  const [customTemplates, setCustomTemplates] = useState([]);
  const [templateId, setTemplateId] = useState(ALL_VISION_TEMPLATES[0].id);

  // Unified 5-step wizard state
  const [stage, setStage] = useState('interview');
  const [stepIndex, setStepIndex] = useState(0);
  // Standard questions keyed by q.id (retained across template switches); custom by `${tplId}-${q.id}`.
  const [answers, setAnswers] = useState({});
  const [skippedIds, setSkippedIds] = useState(() => new Set());
  const [clarifyDismissedFor, setClarifyDismissedFor] = useState(() => new Set());
  const [hasReferencePhoto, setHasReferencePhoto] = useState(false);

  // Step 2: Editable Have / Do / Be profile + imbalance/clash insights
  const [editableProfile, setEditableProfile] = useState([]);
  const [analysisMeta, setAnalysisMeta] = useState({ imbalances: [], clashes: [] });
  const [analyzingBuckets, setAnalyzingBuckets] = useState(false);
  const [newGoalText, setNewGoalText] = useState('');
  const [newGoalBucket, setNewGoalBucket] = useState('do');

  // Step 3: North Star (3 Qs -> 3 scenes)
  const [nsStep, setNsStep] = useState(0);
  const [nsAnswers, setNsAnswers] = useState({});
  const [nsScenes, setNsScenes] = useState([]);
  const [selectedNsId, setSelectedNsId] = useState('');
  const [nsBusy, setNsBusy] = useState(false);

  // Step 4: Scene prompts
  const [styleLine, setStyleLine] = useState(DEFAULT_STYLE_LINE);
  const [viewMode, setViewMode] = useState('from-behind');
  const [activeSceneGoalId, setActiveSceneGoalId] = useState('');
  const [sceneAnswersByGoal, setSceneAnswersByGoal] = useState({});
  const [scenePromptsByGoal, setScenePromptsByGoal] = useState({});
  const [sceneBusyId, setSceneBusyId] = useState('');

  // Step 5: Generated draft & saving
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState(null);
  const [savedBoardId, setSavedBoardId] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [bridgePrompt, setBridgePrompt] = useState('');
  const [quotaBannerMsg, setQuotaBannerMsg] = useState('');
  const { isChatbotMode } = useAiSettings();

  useEffect(() => {
    api
      .get('/api/vision/templates')
      .then((res) => {
        if (Array.isArray(res?.custom)) setCustomTemplates(res.custom);
      })
      .catch(() => {});
  }, []);

  const allTemplates = useMemo(
    () => [...ALL_VISION_TEMPLATES, ...customTemplates],
    [customTemplates],
  );
  const selected = allTemplates.find((t) => t.id === templateId) || ALL_VISION_TEMPLATES[0];
  const questions = useMemo(() => getInterviewQuestionsForTemplate(selected), [selected]);
  const totalSteps = questions.length;
  const safeIndex = Math.min(stepIndex, Math.max(0, totalSteps - 1));
  const currentQuestion = questions[safeIndex];

  function answerKeyFor(q) {
    return q.id.startsWith('custom-q-') ? `${selected.id}-${q.id}` : q.id;
  }

  const currentKey = answerKeyFor(currentQuestion);
  const currentAnswer = answers[currentKey] || '';

  const qaList = useMemo(
    () =>
      questions.map((q) => {
        const key = q.id.startsWith('custom-q-') ? `${selected.id}-${q.id}` : q.id;
        return {
          id: q.id,
          topic: q.topic,
          question: q.question,
          answer: skippedIds.has(key) ? '' : String(answers[key] || '').trim(),
        };
      }),
    [questions, answers, skippedIds, selected.id],
  );
  const answeredList = useMemo(() => qaList.filter((item) => item.answer.length > 0), [qaList]);

  const clarificationHint =
    stage === 'interview' && !clarifyDismissedFor.has(currentKey)
      ? getClarificationHint(currentQuestion, currentAnswer)
      : null;

  function markCopied(key, label) {
    setCopiedKey(key);
    toast.success(label);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 2400);
  }

  async function copyText(text, key, label) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      markCopied(key, label);
    } catch {
      toast.error('Could not copy automatically — select the text manually.');
    }
  }

  function selectTemplate(nextId) {
    setTemplateId(nextId);
    setDraft(null);
    setSavedBoardId(null);
    // Keep standard interview answers intact across template switches.
    if (stage === 'result') setStage('have-do-be');
  }

  function handleAnswerChange(val) {
    setAnswers((prev) => ({ ...prev, [currentKey]: val }));
    if (currentQuestion.id === 'self-depiction') {
      const wantsRef = /(upload|attach|reference|my photo|use photo)/i.test(val);
      if (wantsRef) setHasReferencePhoto(true);
    }
    if (val.trim().length > 0 && skippedIds.has(currentKey)) {
      setSkippedIds((prev) => {
        const next = new Set(prev);
        next.delete(currentKey);
        return next;
      });
    }
  }

  async function enterHaveDoBe() {
    const baseProfile = buildVisionCoachProfile({ template: selected, answers: qaList });
    const existingById = new Map(editableProfile.map((g) => [g.id, g]));
    const seeded =
      editableProfile.length > 0
        ? editableProfile
        : baseProfile.map((item) => existingById.get(item.id) || item);

    setEditableProfile(seeded);
    setStage('have-do-be');
    setAnalyzingBuckets(true);
    try {
      const res = await api.post('/api/ai/vision-coach/have-do-be', { goals: seeded });
      if (Array.isArray(res?.items) && res.items.length > 0) setEditableProfile(res.items);
      setAnalysisMeta({
        imbalances: res?.imbalances || [],
        clashes: res?.clashes || [],
      });
    } catch {
      const local = classifyHaveDoBe(seeded);
      setEditableProfile(local.items);
      setAnalysisMeta({ imbalances: local.imbalances, clashes: local.clashes });
    } finally {
      setAnalyzingBuckets(false);
    }
  }

  function advanceInterview() {
    if (safeIndex + 1 < totalSteps) {
      setStepIndex(safeIndex + 1);
    } else {
      void enterHaveDoBe();
    }
  }

  function handleNext(e) {
    e?.preventDefault();
    if (clarificationHint) {
      setClarifyDismissedFor((prev) => new Set(prev).add(currentKey));
      return;
    }
    advanceInterview();
  }

  function handleContinueAnyway() {
    setClarifyDismissedFor((prev) => new Set(prev).add(currentKey));
    advanceInterview();
  }

  function handleSkip() {
    // Non-destructive skip: keep previously entered text so Back restores it.
    setSkippedIds((prev) => new Set(prev).add(currentKey));
    advanceInterview();
  }

  function updateGoal(id, patch) {
    setEditableProfile((prev) => {
      const next = prev.map((g) => (g.id === id ? { ...g, ...patch } : g));
      const local = classifyHaveDoBe(next);
      setAnalysisMeta({ imbalances: local.imbalances, clashes: local.clashes });
      return next;
    });
  }

  function moveGoal(idx, delta) {
    setEditableProfile((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy.map((g, i) => ({ ...g, priority: i + 1 }));
    });
  }

  function removeGoal(id) {
    setEditableProfile((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((g) => g.id !== id).map((g, i) => ({ ...g, priority: i + 1 }));
      const local = classifyHaveDoBe(next);
      setAnalysisMeta({ imbalances: local.imbalances, clashes: local.clashes });
      return next;
    });
  }

  function addGoal(e) {
    e.preventDefault();
    const text = newGoalText.trim();
    if (!text) return;
    if (editableProfile.length >= 12) {
      toast.error('Maximum 12 goals for one vision board.');
      return;
    }
    const nextGoal = {
      id: `custom-goal-${Date.now()}`,
      topic: BUCKET_LABELS[newGoalBucket],
      bucket: newGoalBucket,
      goal: text.slice(0, 160),
      visualIdea: `Clean candid scene capturing: ${text.slice(0, 80)}`,
      priority: editableProfile.length + 1,
    };
    setEditableProfile((prev) => {
      const next = [...prev, nextGoal];
      const local = classifyHaveDoBe(next);
      setAnalysisMeta({ imbalances: local.imbalances, clashes: local.clashes });
      return next;
    });
    setNewGoalText('');
  }

  async function generateNorthStarScenes() {
    setNsBusy(true);
    const nsList = NORTH_STAR_QUESTIONS.map((q) => ({
      question: q.question,
      answer: String(nsAnswers[q.id] || '').trim(),
    }));
    try {
      const res = await api.post('/api/ai/vision-coach/north-star', {
        goals: editableProfile,
        answers: nsList,
      });
      const scenes =
        Array.isArray(res?.scenes) && res.scenes.length > 0
          ? res.scenes
          : buildLocalNorthStarScenes(editableProfile, nsList);
      setNsScenes(scenes);
      if (!selectedNsId && scenes[0]) setSelectedNsId(scenes[0].id);
      toast.success('3 North Star scenes ready — pick the one you felt first.');
    } catch {
      const scenes = buildLocalNorthStarScenes(editableProfile, nsList);
      setNsScenes(scenes);
      if (!selectedNsId && scenes[0]) setSelectedNsId(scenes[0].id);
    } finally {
      setNsBusy(false);
    }
  }

  const chosenNorthStar = useMemo(() => {
    const picked = nsScenes.find((s) => s.id === selectedNsId) || nsScenes[0];
    if (!picked) return null;
    return {
      sceneTitle: picked.title,
      scenePrompt: picked.scene,
      why: picked.why,
    };
  }, [nsScenes, selectedNsId]);

  async function handleGenerateScenePrompt(goal) {
    setSceneBusyId(goal.id);
    const gAnswers = sceneAnswersByGoal[goal.id] || {};
    try {
      const res = await api.post('/api/ai/vision-coach/scene-prompt', {
        goal: goal.goal,
        answers: gAnswers,
        style_line: styleLine,
        view_mode: viewMode,
        has_reference_photo: hasReferencePhoto,
        palette: selected.palette,
      });
      const prompt = res?.prompt || buildSceneImagePrompt({
        goal: goal.goal,
        answers: gAnswers,
        styleLine,
        viewMode,
        hasReferencePhoto,
        palette: selected.palette,
      });
      setScenePromptsByGoal((prev) => ({ ...prev, [goal.id]: prompt }));
      updateGoal(goal.id, { scenePrompt: prompt });
    } catch {
      const prompt = buildSceneImagePrompt({
        goal: goal.goal,
        answers: gAnswers,
        styleLine,
        viewMode,
        hasReferencePhoto,
        palette: selected.palette,
      });
      setScenePromptsByGoal((prev) => ({ ...prev, [goal.id]: prompt }));
      updateGoal(goal.id, { scenePrompt: prompt });
    } finally {
      setSceneBusyId('');
    }
  }

  function openVisionBridge(activeProfile) {
    const profileToUse = activeProfile && activeProfile.length > 0 ? activeProfile : editableProfile;
    const prompt = buildVisionCoachBridgePrompt({
      answers: answeredList.length > 0 ? answeredList : profileToUse.map((g) => ({
        topic: g.topic || g.bucket,
        question: '2027 Goal',
        answer: g.goal,
      })),
      templateName: selected.name,
    });
    setBridgePrompt(prompt);
    setBridgeOpen(true);
  }

  function handleApplyBridgeReply(rawReply) {
    const activeProfile =
      editableProfile.length > 0
        ? editableProfile
        : buildVisionCoachProfile({ template: selected, answers: qaList });
    const baseDraft = buildLocalVisionCoachDraft({
      template: selected,
      answers: answeredList,
      profile: activeProfile,
      hasReferencePhoto,
      northStar: chosenNorthStar,
      styleLine,
    });

    const parsed = extractJsonBlock(rawReply);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const nextAreas = Array.isArray(parsed.areas) && parsed.areas.length > 0
        ? parsed.areas.map((area, aIdx) => ({
            id: area.id || `area-${aIdx + 1}`,
            name: String(area.name || `Area ${aIdx + 1}`),
            items: Array.isArray(area.items)
              ? area.items.map((it, iIdx) => ({
                  id: it?.id || `item-${aIdx + 1}-${iIdx + 1}`,
                  type: it?.type || 'text',
                  content: typeof it === 'string' ? it : String(it?.content || '').trim(),
                })).filter((it) => it.content)
              : [],
          }))
        : baseDraft.areas;

      setDraft({
        ...baseDraft,
        title: String(parsed.title || baseDraft.title).trim(),
        anchor_quote: String(parsed.anchor_quote || baseDraft.anchor_quote).trim(),
        style_line: String(parsed.style_line || baseDraft.style_line || styleLine).trim(),
        areas: nextAreas,
      });
    } else {
      const cleanLine = rawReply.split('\n').map((l) => l.trim()).find(Boolean) || baseDraft.anchor_quote;
      setDraft({
        ...baseDraft,
        anchor_quote: cleanLine.slice(0, 180),
      });
    }

    setQuotaBannerMsg('');
    setStage('result');
    toast.success('Vision Board draft created from your chatbot reply!');
  }

  async function handleConfirmAndBuild() {
    const activeProfile =
      editableProfile.length > 0
        ? editableProfile
        : buildVisionCoachProfile({ template: selected, answers: qaList });

    if (answeredList.length === 0 && activeProfile.length === 0) {
      toast.error('Answer at least one question or add a goal before building your board.');
      setStage('interview');
      return;
    }

    if (isChatbotMode) {
      openVisionBridge(activeProfile);
      return;
    }

    setBusy(true);
    setQuotaBannerMsg('');
    setSavedBoardId(null);
    try {
      const payload = {
        template_id: selected.id,
        template_name: selected.name,
        mood: selected.mood || '',
        areas: selected.areas,
        palette: selected.palette,
        has_reference_photo: hasReferencePhoto,
        north_star: chosenNorthStar || undefined,
        style_line: styleLine,
        answers: answeredList,
        profile: activeProfile.map(({ id, topic, bucket, goal, visualIdea, scenePrompt, priority }) => ({
          id,
          topic,
          bucket,
          goal,
          visualIdea,
          ...(scenePrompt ? { scenePrompt } : {}),
          ...(priority ? { priority } : {}),
        })),
      };
      const res = await api.post('/api/ai/vision-coach', payload);
      setDraft(
        res?.draft ||
          buildLocalVisionCoachDraft({
            template: selected,
            answers: answeredList,
            profile: activeProfile,
            hasReferencePhoto,
            northStar: chosenNorthStar,
            styleLine,
          }),
      );
      setStage('result');
      toast.success(
        res?.model === 'local-fallback'
          ? '2027 Vision Board & 9:16 prompt ready (offline coach mode).'
          : '2027 Vision Board draft & 9:16 prompt ready!',
      );
    } catch (err) {
      if (err?.status === 429 || err?.code === 'QUOTA_EXCEEDED' || err?.code === 'KEY_MISSING') {
        setQuotaBannerMsg(
          err?.message ||
            'Direct AI quota reached. Switch to free Chatbot Copy-Paste Mode or add your own key in Settings.',
        );
      }
      setDraft(
        buildLocalVisionCoachDraft({
          template: selected,
          answers: answeredList,
          profile: activeProfile,
          hasReferencePhoto,
          northStar: chosenNorthStar,
          styleLine,
        }),
      );
      setStage('result');
      toast.info('Created offline 2027 Vision Board draft & 9:16 prompt.');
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
        wallpaper_mode: draft.wallpaper_mode || (selected.id === 'near-black-editorial' ? 'north-star' : 'collage'),
        profile: draft.profile || editableProfile,
        north_star: draft.north_star || chosenNorthStar || {},
        style_line: draft.style_line || styleLine,
        master_image_prompt: draft.masterImagePrompt || '',
      });
      setSavedBoardId(res?.board?.id || 'saved');
      toast.success(`Saved "${draft.title}" to Vision Boards!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save Vision Board.');
    } finally {
      setSaving(false);
    }
  }

  const bucketCounts = useMemo(() => classifyHaveDoBe(editableProfile).counts, [editableProfile]);
  const bonusArrangePrompt = useMemo(
    () =>
      buildBonusBoardPrompt({
        quote: draft?.anchor_quote || answers['anchor-feeling'] || 'Make 2027 yours.',
        style: selected.id === 'near-black-editorial' ? 'near-black' : 'editorial',
      }),
    [draft?.anchor_quote, answers, selected.id],
  );

  const stageIdx = STAGES.findIndex((s) => s.id === stage);

  return (
    <Card className="p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold">2027 Dream-Life Vision Coach</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AiProviderBadge />
          <span className="text-xs text-[var(--text-muted)]">
            5-step guided builder · zero stereotypes
          </span>
        </div>
      </div>

      {quotaBannerMsg && (
        <AiQuotaBanner
          message={quotaBannerMsg}
          onOpenBridge={() => openVisionBridge(editableProfile)}
          onDismiss={() => setQuotaBannerMsg('')}
        />
      )}

      {/* 5-Step Navigation Strip */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Vision Coach steps">
        {STAGES.map((s, idx) => {
          const active = s.id === stage;
          const canJump =
            idx <= stageIdx || s.id === 'interview' || (s.id === 'have-do-be' && editableProfile.length > 0);
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={active}
              disabled={!canJump && !draft}
              onClick={() => {
                if (s.id === 'have-do-be' && editableProfile.length === 0) {
                  void enterHaveDoBe();
                } else {
                  setStage(s.id);
                }
              }}
              className={`min-h-11 rounded-lg border px-3 text-xs font-semibold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                active
                  ? 'border-[#F2A61D] bg-[#F2A61D] text-[#14213D]'
                  : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:opacity-90'
              }`}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      {/* Aesthetic Template Picker (shown before Step 5 result) */}
      {stage !== 'result' && (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {allTemplates.map((tpl) => {
            const active = tpl.id === selected.id;
            const swatch = tpl.palette?.accent || tpl.palette?.primary || '#C49A45';
            const bgSwatch = tpl.palette?.background || '#F5F2EB';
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
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                    style={{ background: `linear-gradient(135deg, ${bgSwatch} 50%, ${swatch} 50%)` }}
                    aria-hidden="true"
                  />
                  <span className="truncate text-xs font-semibold">{tpl.name}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-muted)]">
                  {tpl.mood || `${(tpl.areas || []).length} custom areas`}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* STEP 1: One Question at a Time */}
      {stage === 'interview' && (
        <form onSubmit={handleNext} className="space-y-4">
          <div className="flex flex-wrap gap-1.5" aria-label="Jump to question">
            {questions.map((q, idx) => {
              const key = answerKeyFor(q);
              const isDone = !skippedIds.has(key) && String(answers[key] || '').trim().length > 0;
              const isCurrent = idx === safeIndex;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setStepIndex(idx)}
                  className={`min-h-11 rounded-lg border px-2.5 text-[11px] font-medium cursor-pointer ${
                    isCurrent
                      ? 'border-[#F2A61D] bg-[#F2A61D]/15 text-[var(--text)]'
                      : isDone
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-[var(--text)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
                  }`}
                >
                  {idx + 1}. {q.topic.split(' ')[0]}
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide text-[#F2A61D]">
              <span>
                Question {safeIndex + 1} of {totalSteps} · {currentQuestion.topic}
              </span>
              <span className="text-[var(--text-muted)] normal-case font-normal">
                {answeredList.length} answered · Voice typing works great
              </span>
            </div>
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
              onChange={(e) => handleAnswerChange(e.target.value)}
              placeholder={currentQuestion.placeholder}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]"
            />
            {clarificationHint && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F2A61D]/40 bg-[#F2A61D]/10 px-3 py-2 text-xs text-[var(--text)]">
                <span>{clarificationHint}</span>
                <Button type="button" size="sm" variant="outline" onClick={handleContinueAnyway}>
                  Continue anyway
                </Button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStepIndex((p) => Math.max(0, p - 1))}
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
                {safeIndex + 1 < totalSteps ? 'Next Question' : 'Sort Have / Do / Be'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* STEP 2: Have / Do / Be + Imbalance & Clash Check + Confirmation */}
      {stage === 'have-do-be' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-bold tracking-wide text-[var(--text)]">
              MY 2027 DREAM LIFE PROFILE
            </h3>
            <span className="text-xs text-[var(--text-muted)]">
              {analyzingBuckets ? 'Checking balance & clashes…' : `${editableProfile.length} goals (target 9–12)`}
            </span>
          </div>

          {/* Imbalance & Clash Alerts */}
          {(analysisMeta.imbalances.length > 0 || analysisMeta.clashes.length > 0) && (
            <div className="rounded-xl border border-[#F2A61D]/40 bg-[#F2A61D]/10 p-4 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
                <AlertTriangle className="h-4 w-4 text-[#F2A61D]" aria-hidden="true" />
                Balance &amp; clash check — you decide the priority
              </div>
              {analysisMeta.imbalances.map((msg, i) => (
                <p key={`imb-${i}`} className="text-[var(--text)]">
                  • {msg}
                </p>
              ))}
              {analysisMeta.clashes.map((c) => (
                <p key={c.id} className="text-[var(--text)]">
                  • <strong>{c.title}:</strong> {c.note}
                </p>
              ))}
            </div>
          )}

          {/* 3-Column Have / Do / Be Summary Counts */}
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            {(['have', 'do', 'be']).map((b) => (
              <div key={b} className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-2.5">
                <p className="font-semibold text-[var(--text-muted)]">{BUCKET_LABELS[b]}</p>
                <p className="mt-0.5 font-display text-lg font-bold text-[var(--text)]">{bucketCounts[b]}</p>
              </div>
            ))}
          </div>

          {/* Inline Editable Goals List */}
          <div className="space-y-2.5">
            {editableProfile.map((item, idx) => (
              <div
                key={item.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[var(--text-muted)]">#{idx + 1}</span>
                    <select
                      aria-label={`Category for goal ${idx + 1}`}
                      value={item.bucket || 'do'}
                      onChange={(e) => updateGoal(item.id, { bucket: e.target.value })}
                      className="min-h-11 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-semibold text-[var(--text)]"
                    >
                      <option value="have">HAVE</option>
                      <option value="do">DO</option>
                      <option value="be">BE</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Move goal ${idx + 1} up`}
                      disabled={idx === 0}
                      onClick={() => moveGoal(idx, -1)}
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Move goal ${idx + 1} down`}
                      disabled={idx === editableProfile.length - 1}
                      onClick={() => moveGoal(idx, 1)}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Remove goal ${idx + 1}`}
                      disabled={editableProfile.length <= 1}
                      onClick={() => removeGoal(item.id)}
                    >
                      <Trash2 className="h-4 w-4 text-rose-500" />
                    </Button>
                  </div>
                </div>
                <Input
                  value={item.goal}
                  onChange={(e) => updateGoal(item.id, { goal: e.target.value })}
                  aria-label={`Goal ${idx + 1} text`}
                />
                <Input
                  value={item.visualIdea}
                  onChange={(e) => updateGoal(item.id, { visualIdea: e.target.value })}
                  aria-label={`Visual idea for goal ${idx + 1}`}
                  placeholder="Visual idea for this tile…"
                  className="text-xs"
                />
              </div>
            ))}
          </div>

          {/* Add Goal inline */}
          <form onSubmit={addGoal} className="flex flex-wrap gap-2">
            <select
              value={newGoalBucket}
              onChange={(e) => setNewGoalBucket(e.target.value)}
              aria-label="New goal bucket"
              className="min-h-11 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)]"
            >
              <option value="have">HAVE</option>
              <option value="do">DO</option>
              <option value="be">BE</option>
            </select>
            <Input
              value={newGoalText}
              onChange={(e) => setNewGoalText(e.target.value)}
              placeholder="Add another 2027 goal (up to 12)…"
              className="min-w-0 flex-1"
            />
            <Button type="submit" variant="secondary" disabled={editableProfile.length >= 12}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Goal
            </Button>
          </form>

          {/* No-invented-face reference photo toggle */}
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)]">
            <input
              type="checkbox"
              checked={hasReferencePhoto}
              onChange={(e) => setHasReferencePhoto(e.target.checked)}
              className="h-4 w-4 accent-[#F2A61D]"
            />
            <span>
              I plan to upload my own reference photo when generating images (otherwise keep visuals
              faceless / silhouette-only — no invented faces).
            </span>
          </label>

          {/* Explicit Confirmation Bar */}
          <div className="rounded-xl border border-[#F2A61D]/40 bg-[#F2A61D]/10 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-medium text-[var(--text)]">
              Is this profile accurate, and shall I create your vision board?
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => setStage('interview')}>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Edit Answers
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setNsStep(0);
                  setStage('north-star');
                }}
              >
                <Star className="h-4 w-4" aria-hidden="true" />
                Find North Star
              </Button>
              <Button type="button" onClick={handleConfirmAndBuild} disabled={busy}>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {busy ? 'Building…' : 'Confirm & Build'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: Find Your North Star (3 Qs -> 3 scenes) */}
      {stage === 'north-star' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Star className="h-5 w-5 text-[#F2A61D]" aria-hidden="true" />
              <h3 className="font-display text-lg font-bold">Find Your North Star</h3>
            </div>
            <span className="text-xs text-[var(--text-muted)]">
              Your central hero image (~4× larger)
            </span>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#F2A61D]">
              North Star Question {nsStep + 1} of {NORTH_STAR_QUESTIONS.length} ·{' '}
              {NORTH_STAR_QUESTIONS[nsStep].topic}
            </p>
            <label
              htmlFor="north-star-answer"
              className="block font-display text-base font-semibold text-[var(--text)]"
            >
              {NORTH_STAR_QUESTIONS[nsStep].question}
            </label>
            <textarea
              id="north-star-answer"
              rows={2}
              value={nsAnswers[NORTH_STAR_QUESTIONS[nsStep].id] || ''}
              onChange={(e) =>
                setNsAnswers((prev) => ({
                  ...prev,
                  [NORTH_STAR_QUESTIONS[nsStep].id]: e.target.value,
                }))
              }
              placeholder={NORTH_STAR_QUESTIONS[nsStep].placeholder}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm text-[var(--text)]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={nsStep === 0}
                onClick={() => setNsStep((p) => Math.max(0, p - 1))}
              >
                <ArrowLeft className="h-4 w-4" />
                Previous Q
              </Button>
              <div className="flex flex-wrap gap-2">
                {nsStep + 1 < NORTH_STAR_QUESTIONS.length ? (
                  <Button type="button" size="sm" onClick={() => setNsStep((p) => p + 1)}>
                    Next Q
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button type="button" size="sm" onClick={generateNorthStarScenes} disabled={nsBusy}>
                    <Sparkles className="h-4 w-4" />
                    {nsBusy ? 'Finding Scenes…' : nsScenes.length > 0 ? 'Regenerate 3 Scenes' : 'Suggest 3 Scenes'}
                  </Button>
                )}
              </div>
            </div>
          </div>

          {nsScenes.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {nsScenes.map((scene) => {
                const picked = (selectedNsId || nsScenes[0]?.id) === scene.id;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => setSelectedNsId(scene.id)}
                    className={`rounded-xl border p-3.5 text-left space-y-1.5 transition cursor-pointer ${
                      picked
                        ? 'border-[#F2A61D] bg-[#F2A61D]/10 text-[var(--text)]'
                        : 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
                    }`}
                  >
                    <p className="font-display text-sm font-bold">{scene.title}</p>
                    <p className="text-xs leading-relaxed text-[var(--text)]">{scene.scene}</p>
                    <p className="text-[11px] italic text-[var(--text-muted)]">Why: {scene.why}</p>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="outline" onClick={() => setStage('have-do-be')}>
              <ArrowLeft className="h-4 w-4" />
              Back to Profile
            </Button>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setActiveSceneGoalId(editableProfile[0]?.id || '');
                  setStage('scenes');
                }}
              >
                Step 4: Scene Prompts
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button type="button" onClick={handleConfirmAndBuild} disabled={busy}>
                <Sparkles className="h-4 w-4" />
                {busy ? 'Building…' : 'Confirm & Build'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: Scene Image Prompt Builder */}
      {stage === 'scenes' && (
        <div className="space-y-4">
          <div>
            <h3 className="font-display text-lg font-bold">Scene Image Prompts</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Formula: person + moment + place + emotion + details. Ending every prompt with the
              same style line keeps all images visually consistent.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Shared Style Line (applied to every prompt)
              </label>
              <Input
                value={styleLine}
                onChange={(e) => setStyleLine(e.target.value)}
                maxLength={240}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Framing Mode
              </label>
              <select
                value={viewMode}
                onChange={(e) => setViewMode(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)]"
              >
                <option value="from-behind">From behind / silhouette (recommended)</option>
                <option value="environment">Objects &amp; places only (no faces)</option>
                <option value="reference-photo" disabled={!hasReferencePhoto}>
                  Match my reference photo {hasReferencePhoto ? '' : '(enable in Step 2)'}
                </option>
              </select>
            </div>
          </div>

          <div className="space-y-2.5">
            {editableProfile.map((goal, idx) => {
              const expanded = activeSceneGoalId === goal.id;
              const gAns = sceneAnswersByGoal[goal.id] || {};
              const builtPrompt = scenePromptsByGoal[goal.id] || goal.scenePrompt || '';
              return (
                <div
                  key={goal.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 space-y-2.5"
                >
                  <button
                    type="button"
                    onClick={() => setActiveSceneGoalId(expanded ? '' : goal.id)}
                    className="flex min-h-11 w-full items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <span className="text-sm font-semibold text-[var(--text)]">
                      {idx + 1}. {goal.goal}
                    </span>
                    <span className="shrink-0 text-xs text-[var(--text-muted)]">
                      {expanded ? 'Hide' : builtPrompt ? 'Prompt ready' : 'Build prompt'}
                    </span>
                  </button>

                  {expanded && (
                    <div className="space-y-3 border-t border-[var(--border)] pt-3">
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {SCENE_PROMPT_QUESTIONS.map((sq) => (
                          <div key={sq.id}>
                            <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                              {sq.label}
                            </label>
                            <Input
                              value={gAns[sq.id] || ''}
                              onChange={(e) =>
                                setSceneAnswersByGoal((prev) => ({
                                  ...prev,
                                  [goal.id]: { ...gAns, [sq.id]: e.target.value },
                                }))
                              }
                              placeholder={sq.placeholder}
                            />
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleGenerateScenePrompt(goal)}
                          disabled={sceneBusyId === goal.id}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          {sceneBusyId === goal.id ? 'Generating…' : 'Generate Scene Prompt'}
                        </Button>
                        {builtPrompt && (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              copyText(builtPrompt, `scene-${goal.id}`, 'Scene prompt copied!')
                            }
                          >
                            {copiedKey === `scene-${goal.id}` ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            {copiedKey === `scene-${goal.id}` ? 'Copied' : 'Copy Prompt'}
                          </Button>
                        )}
                      </div>
                      {builtPrompt && (
                        <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5 text-xs text-[var(--text-muted)]">
                          {builtPrompt}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="outline" onClick={() => setStage('north-star')}>
              <ArrowLeft className="h-4 w-4" />
              Back to North Star
            </Button>
            <Button type="button" onClick={handleConfirmAndBuild} disabled={busy}>
              <Sparkles className="h-4 w-4" />
              {busy ? 'Building Board…' : 'Confirm & Build Board'}
            </Button>
          </div>
        </div>
      )}

      {/* STEP 5: Draft Preview + 9:16 Master Prompt + Step 5 Arrange Prompt */}
      {stage === 'result' && draft && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-[var(--text)]">{draft.title}</h3>
              <p className="text-sm italic text-[var(--text-muted)]">“{draft.anchor_quote}”</p>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => setStage('have-do-be')}>
              <Pencil className="h-3.5 w-3.5" />
              Back to Profile
            </Button>
          </div>

          {draft.north_star?.sceneTitle && (
            <div className="rounded-xl border border-[#F2A61D]/40 bg-[#F2A61D]/10 p-3 space-y-1">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                <Star className="h-3.5 w-3.5 text-[#F2A61D]" aria-hidden="true" />
                North Star Center: {draft.north_star.sceneTitle}
              </p>
              <p className="text-xs text-[var(--text-muted)]">{draft.north_star.scenePrompt}</p>
            </div>
          )}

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
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  copyText(draft.masterImagePrompt, 'master', '9:16 image prompt copied!')
                }
              >
                {copiedKey === 'master' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedKey === 'master' ? 'Prompt Copied' : 'Copy 9:16 Image Prompt'}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                copyText(bonusArrangePrompt, 'arrange', 'Step 5 board arrange prompt copied!')
              }
            >
              {copiedKey === 'arrange' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiedKey === 'arrange' ? 'Copied' : 'Copy Step 5 Arrange Prompt'}
            </Button>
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

      <AiPromptBridgeModal
        open={bridgeOpen}
        onClose={() => setBridgeOpen(false)}
        title="2027 Vision Coach · Chatbot Bridge"
        subtitle="Copy your interview reflections prompt into any free chatbot, then paste its JSON draft back to populate your board."
        prompt={bridgePrompt}
        replyPlaceholder='{"title":"My Calm, Bold 2027","anchor_quote":"...","areas":[...]}'
        applyLabel="Build Board from Reply"
        onApplyReply={handleApplyBridgeReply}
      />
    </Card>
  );
}
