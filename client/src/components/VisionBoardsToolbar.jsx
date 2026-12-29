import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { LayoutTemplate, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PRESET_VISION_TEMPLATES } from '@life-os/shared';
import { api } from '../api/client.js';
import { Button, Input, ResponsiveSheet } from './ui/primitives.jsx';

export function VisionBoardsToolbar({ activeBoardId, onSelectBoard, onBoardsLoaded }) {
  const [boards, setBoards] = useState([]);
  const [customTemplates, setCustomTemplates] = useState([]);
  const [newBoardOpen, setNewBoardOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newTemplateId, setNewTemplateId] = useState('editorial-clean');
  const [renameTitle, setRenameTitle] = useState('');

  const [tplName, setTplName] = useState('');
  const [tplMood, setTplMood] = useState('');
  const [tplAreas, setTplAreas] = useState('Craft & Career, Health, Wealth, Joy');
  const [tplQuestions, setTplQuestions] = useState('');
  const [tplAccent, setTplAccent] = useState('#C49A45');

  const allTemplates = [...PRESET_VISION_TEMPLATES, ...customTemplates];

  const loadAll = useCallback(async () => {
    try {
      const [bRes, tRes] = await Promise.all([
        api.get('/api/vision/boards'),
        api.get('/api/vision/templates'),
      ]);
      const nextBoards = Array.isArray(bRes?.boards) ? bRes.boards : [];
      setBoards(nextBoards);
      setCustomTemplates(Array.isArray(tRes?.custom) ? tRes.custom : []);
      onBoardsLoaded?.(nextBoards);
    } catch {
      // Fail gracefully if multi-board tables aren't migrated yet.
    }
  }, [onBoardsLoaded]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeBoard = boards.find((b) => b.id === activeBoardId) || null;

  async function handleCreateBoard(e) {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) {
      toast.error('Enter a board name.');
      return;
    }
    try {
      const res = await api.post('/api/vision/boards', {
        title,
        template_id: newTemplateId,
      });
      setNewTitle('');
      setNewBoardOpen(false);
      await loadAll();
      if (res?.board) onSelectBoard?.(res.board);
      toast.success(`Created "${title}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create board.');
    }
  }

  async function handleRenameBoard(e) {
    e.preventDefault();
    if (!activeBoard || !renameTitle.trim()) return;
    try {
      const res = await api.patch(`/api/vision/boards/${activeBoard.id}`, {
        title: renameTitle.trim(),
      });
      setRenameOpen(false);
      await loadAll();
      if (res?.board) onSelectBoard?.(res.board);
      toast.success('Board renamed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not rename board.');
    }
  }

  async function handleDeleteBoard() {
    if (!activeBoard) return;
    try {
      await api.delete(`/api/vision/boards/${activeBoard.id}`);
      const nextBoards = boards.filter((b) => b.id !== activeBoard.id);
      setBoards(nextBoards);
      onSelectBoard?.(nextBoards[0] || null);
      toast.success(`Deleted "${activeBoard.title}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete board.');
    }
  }

  async function handleCreateTemplate(e) {
    e.preventDefault();
    const areas = tplAreas
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5)
      .map((name, i) => ({ id: `custom-${i + 1}`, name }));
    if (!tplName.trim() || areas.length === 0) {
      toast.error('Provide a template name and at least 1 focus area.');
      return;
    }
    const questions = tplQuestions
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s.length >= 3)
      .slice(0, 6);
    try {
      const res = await api.post('/api/vision/templates', {
        name: tplName.trim(),
        mood: tplMood.trim(),
        palette: { accent: tplAccent, background: '#F7F5F0', primary: '#1E242B' },
        areas,
        questions,
      });
      setTplName('');
      setTplMood('');
      setTplQuestions('');
      setTplOpen(false);
      await loadAll();
      if (res?.template?.id) setNewTemplateId(res.template.id);
      toast.success('Custom template saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save template.');
    }
  }

  return (
    <div className="flat-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
      <div className="flex flex-wrap items-center gap-2">
        {boards.length > 0 && (
          <select
            aria-label="Select vision board"
            value={activeBoardId || ''}
            onChange={(e) => {
              const found = boards.find((b) => b.id === e.target.value);
              onSelectBoard?.(found || null);
            }}
            className="min-h-11 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]"
          >
            {boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
        )}
        <Button size="sm" variant="secondary" onClick={() => setNewBoardOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Board
        </Button>
        {activeBoard && (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setRenameTitle(activeBoard.title);
                setRenameOpen(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Rename
            </Button>
            <Button size="sm" variant="ghost" onClick={handleDeleteBoard}>
              <Trash2 className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
              Delete
            </Button>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => setTplOpen(true)}>
          <LayoutTemplate className="h-4 w-4" aria-hidden="true" />
          Custom Template
        </Button>
        <Button asChild size="sm">
          <Link to="/ai?mode=vision-coach">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Build with AI Coach
          </Link>
        </Button>
      </div>

      {/* New Board Modal */}
      <ResponsiveSheet open={newBoardOpen} onOpenChange={setNewBoardOpen} title="New Vision Board">
        <form onSubmit={handleCreateBoard} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Board Title
            </label>
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Career & Travel 2027"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Template Style
            </label>
            <select
              value={newTemplateId}
              onChange={(e) => setNewTemplateId(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]"
            >
              {allTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} {t.isCustom ? '(Custom)' : ''}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" className="w-full">
            Create Board
          </Button>
        </form>
      </ResponsiveSheet>

      {/* Rename Board Modal */}
      <ResponsiveSheet open={renameOpen} onOpenChange={setRenameOpen} title="Rename Vision Board">
        <form onSubmit={handleRenameBoard} className="space-y-4">
          <Input
            value={renameTitle}
            onChange={(e) => setRenameTitle(e.target.value)}
            placeholder="Board name"
            required
          />
          <Button type="submit" className="w-full">
            Save Name
          </Button>
        </form>
      </ResponsiveSheet>

      {/* Custom Template Modal */}
      <ResponsiveSheet open={tplOpen} onOpenChange={setTplOpen} title="Create Custom Template">
        <form onSubmit={handleCreateTemplate} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Template Name
            </label>
            <Input
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              placeholder="e.g. Founder Year 2027"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Mood / Aesthetic
            </label>
            <Input
              value={tplMood}
              onChange={(e) => setTplMood(e.target.value)}
              placeholder="e.g. Warm editorial serif with calm stone tones"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Focus Areas (comma-separated, up to 5)
            </label>
            <Input value={tplAreas} onChange={(e) => setTplAreas(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Accent Color
            </label>
            <input
              type="color"
              value={tplAccent}
              onChange={(e) => setTplAccent(e.target.value)}
              className="h-11 w-20 rounded-lg border border-[var(--border)] bg-transparent p-1"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Optional AI Coach Questions (one per line)
            </label>
            <textarea
              rows={3}
              value={tplQuestions}
              onChange={(e) => setTplQuestions(e.target.value)}
              placeholder="What milestone defines success for you?"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 text-sm text-[var(--text)]"
            />
          </div>
          <Button type="submit" className="w-full">
            Save Custom Template
          </Button>
        </form>
      </ResponsiveSheet>
    </div>
  );
}
