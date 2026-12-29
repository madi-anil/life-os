import { useEffect, useState } from 'react';
import { Activity, Download, Eye, KeyRound, Lock, Shield, Unlock, X } from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import {
  useAdminHealth,
  useAdminMembers,
  useAdminSettings,
  useModeratorAuditLogs,
  useModeratorMemberPreview,
} from '../hooks/useQueries.js';
import { ErrorState, ListPageSkeleton } from '../components/states/States.jsx';
import { CircleModeratorCard } from '../components/CircleModeratorCard.jsx';
import { AdminFeedbackCard } from '../components/AdminFeedbackCard.jsx';
import { cloudinaryOptimizedUrl } from '../lib/utils.js';
import {
  Button,
  Input,
  Label,
  ResponsiveSheet,
  Table,
  Td,
  Th,
} from '../components/ui/primitives.jsx';

export default function Admin({ user }) {
  const qc = useQueryClient();
  const membersQuery = useAdminMembers();
  const settingsQuery = useAdminSettings();
  const healthQuery = useAdminHealth();

  const [maxMembers, setMaxMembers] = useState('10');
  const [newInvite, setNewInvite] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  const [resetTarget, setResetTarget] = useState(null);
  const [resetPasscode, setResetPasscode] = useState('');
  const [previewMemberId, setPreviewMemberId] = useState(null);

  const previewQuery = useModeratorMemberPreview(previewMemberId);
  const auditLogsQuery = useModeratorAuditLogs();

  useEffect(() => {
    if (settingsQuery.data?.max_members) {
      setMaxMembers(String(settingsQuery.data.max_members));
    }
  }, [settingsQuery.data?.max_members]);

  useEffect(() => {
    if (previewQuery.isSuccess && previewQuery.data) {
      qc.invalidateQueries({ queryKey: ['admin', 'audit-logs'] });
    }
  }, [previewQuery.isSuccess, previewQuery.data, previewQuery.dataUpdatedAt, qc]);

  if (membersQuery.isLoading || settingsQuery.isLoading) return <ListPageSkeleton rows={5} />;
  if (membersQuery.isError || settingsQuery.isError) {
    return (
      <ErrorState
        message="Could not load admin dashboard."
        onRetry={() => {
          membersQuery.refetch();
          settingsQuery.refetch();
          healthQuery.refetch();
        }}
      />
    );
  }

  const members = membersQuery.data?.members || [];
  const settings = settingsQuery.data;
  const health = healthQuery.data;

  async function toggleMemberLock(member) {
    try {
      const nextActive = !member.is_active;
      await api.patch(`/api/moderator/members/${member.id}`, {
        is_active: nextActive,
        ...(nextActive ? { unlock: true } : {}),
      });
      toast.success(nextActive ? `Unlocked ${member.name}` : `Locked ${member.name}`);
      qc.invalidateQueries({ queryKey: ['admin', 'members'] });
    } catch (err) {
      toast.error(err.message || 'Could not update member');
    }
  }

  async function clearMemberLockout(member) {
    try {
      await api.patch(`/api/moderator/members/${member.id}`, { unlock: true });
      toast.success(`Cleared lockout for ${member.name}`);
      qc.invalidateQueries({ queryKey: ['admin', 'members'] });
    } catch (err) {
      toast.error(err.message || 'Could not clear lockout');
    }
  }

  async function handleResetPasscode(event) {
    event.preventDefault();
    if (!resetTarget) return;
    try {
      await api.post(`/api/moderator/members/${resetTarget.id}/passcode`, {
        passcode: resetPasscode,
      });
      toast.success(`Reset passcode for ${resetTarget.name}`);
      setResetTarget(null);
      setResetPasscode('');
      qc.invalidateQueries({ queryKey: ['admin', 'members'] });
    } catch (err) {
      toast.error(err.message || 'Could not reset passcode');
    }
  }

  async function handleSaveSettings(event) {
    event.preventDefault();
    setSavingSettings(true);
    try {
      const payload = { max_members: Number(maxMembers) };
      if (newInvite.trim()) payload.invite_code = newInvite.trim();
      await api.put('/api/moderator/settings', payload);
      setNewInvite('');
      toast.success('Group settings updated');
      qc.invalidateQueries({ queryKey: ['admin', 'settings'] });
    } catch (err) {
      toast.error(err.message || 'Could not save settings');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleBackupDownload() {
    try {
      await api.download('/api/moderator/backup', 'life-os-moderator-backup.json');
      toast.success('Sanitized backup downloaded');
    } catch (err) {
      toast.error(err.message || 'Could not download backup');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Moderator</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Private member management, read-only dashboard previews, group settings, and health.
          </p>
        </div>
        <Button variant="secondary" onClick={handleBackupDownload}>
          <Download className="h-4 w-4" aria-hidden="true" />
          Download metadata backup
        </Button>
      </div>

      {/* Read-only member preview panel */}
      {previewMemberId && (
        <section
          aria-label="Member read-only preview"
          className="flat-panel overflow-hidden rounded-2xl border-[#F2A61D]/60"
        >
          <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-[#F2A61D] px-4 py-2.5 text-[#14213D]">
            <p className="text-sm font-bold">
              Viewing {previewQuery.data?.member?.name || 'member'} (Read-only)
            </p>
            <button
              type="button"
              onClick={() => setPreviewMemberId(null)}
              aria-label="Close read-only preview"
              className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#14213D]/12 px-2.5 text-xs font-semibold hover:bg-[#14213D]/20 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Close
            </button>
          </div>
          <div className="space-y-4 p-5">
            {previewQuery.isLoading ? (
              <p className="text-sm text-[var(--text-muted)]">Loading read-only preview…</p>
            ) : previewQuery.isError ? (
              <p className="text-sm text-[var(--rose-text)]">
                Could not load preview for this member.
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-[var(--surface-muted)] p-3.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Tasks ({previewQuery.data.tasks.length})
                  </h3>
                  <ul className="mt-2 space-y-1 text-sm">
                    {previewQuery.data.tasks.length === 0 ? (
                      <li className="text-[var(--text-muted)]">No tasks</li>
                    ) : (
                      previewQuery.data.tasks.slice(0, 8).map((t) => (
                        <li key={t.id} className="flex items-center justify-between gap-2">
                          <span className="truncate">{t.title}</span>
                          <span className="shrink-0 text-xs text-[var(--text-muted)]">
                            {t.status}
                          </span>
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                <div className="rounded-xl bg-[var(--surface-muted)] p-3.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Habits ({previewQuery.data.habits.length})
                  </h3>
                  <ul className="mt-2 space-y-1 text-sm">
                    {previewQuery.data.habits.length === 0 ? (
                      <li className="text-[var(--text-muted)]">No habits</li>
                    ) : (
                      previewQuery.data.habits.slice(0, 8).map((h) => (
                        <li key={h.id} className="flex items-center justify-between gap-2">
                          <span className="truncate">{h.title}</span>
                          <span className="shrink-0 text-xs text-[var(--text-muted)]">
                            {h.target_per_week}d/wk
                          </span>
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                <div className="rounded-xl bg-[var(--surface-muted)] p-3.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Goals ({previewQuery.data.goals.length})
                  </h3>
                  <ul className="mt-2 space-y-1 text-sm">
                    {previewQuery.data.goals.length === 0 ? (
                      <li className="text-[var(--text-muted)]">No goals</li>
                    ) : (
                      previewQuery.data.goals.map((g) => (
                        <li key={g.id} className="truncate">
                          {g.title}
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                <div className="rounded-xl bg-[var(--surface-muted)] p-3.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Recent Mood &amp; Activity ({previewQuery.data.mood_summary.length})
                  </h3>
                  <ul className="mt-2 space-y-1 text-sm">
                    {previewQuery.data.mood_summary.length === 0 ? (
                      <li className="text-[var(--text-muted)]">No daily logs yet</li>
                    ) : (
                      previewQuery.data.mood_summary.slice(0, 6).map((m) => (
                        <li
                          key={m.log_date}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="tabular-nums">{m.log_date}</span>
                          <span className="text-[var(--text-muted)]">
                            {m.mood_pixel || '—'} · Water {m.water_count} · {m.focus_minutes}m
                          </span>
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                <div className="rounded-xl bg-[var(--surface-muted)] p-3.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Calendar ({previewQuery.data.calendar_dates.length})
                  </h3>
                  <ul className="mt-2 space-y-1 text-sm">
                    {previewQuery.data.calendar_dates.length === 0 ? (
                      <li className="text-[var(--text-muted)]">No scheduled task dates</li>
                    ) : (
                      previewQuery.data.calendar_dates.slice(0, 12).map((d) => (
                        <li
                          key={d.task_date}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="tabular-nums">{d.task_date}</span>
                          <span className="font-semibold tabular-nums text-[var(--text-muted)]">
                            {d.task_count} task{d.task_count === 1 ? '' : 's'}
                          </span>
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                <div className="rounded-xl bg-[var(--surface-muted)] p-3.5 sm:col-span-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Vision Board{' '}
                    {previewQuery.data.vision_board
                      ? `(${previewQuery.data.vision_board.year})`
                      : ''}
                  </h3>
                  {!previewQuery.data.vision_board ? (
                    <p className="mt-2 text-sm text-[var(--text-muted)]">
                      No vision board saved yet.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-3">
                      {previewQuery.data.vision_board.anchor_quote && (
                        <p className="text-sm italic text-[var(--text)]">
                          “{previewQuery.data.vision_board.anchor_quote}”
                        </p>
                      )}
                      {Array.isArray(previewQuery.data.vision_board.categories) &&
                      previewQuery.data.vision_board.categories.length > 0 ? (
                        <div className="grid gap-3 sm:grid-cols-3">
                          {previewQuery.data.vision_board.categories.map((cat) => (
                            <div
                              key={cat.id || cat.name}
                              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3"
                            >
                              <p className="text-xs font-semibold text-[var(--text)]">{cat.name}</p>
                              {!Array.isArray(cat.items) || cat.items.length === 0 ? (
                                <p className="mt-1.5 text-xs text-[var(--text-muted)]">No items</p>
                              ) : (
                                <ul className="mt-2 space-y-2">
                                  {cat.items.map((item) => (
                                    <li
                                      key={item.id}
                                      className="rounded-md border border-[var(--border)] bg-[var(--surface-muted)] p-2 text-xs"
                                    >
                                      {item.type === 'image' ? (
                                        <div className="space-y-1">
                                          <img
                                            src={cloudinaryOptimizedUrl(item.content, 600)}
                                            alt={item.caption || 'Vision item'}
                                            loading="lazy"
                                            className="h-24 w-full rounded object-cover"
                                          />
                                          {item.caption && (
                                            <p className="text-[var(--text-muted)]">
                                              {item.caption}
                                            </p>
                                          )}
                                        </div>
                                      ) : item.type === 'sticker' ? (
                                        <div className="flex items-center gap-2">
                                          <span className="text-base" aria-hidden="true">
                                            {item.content}
                                          </span>
                                          {item.caption && (
                                            <span className="text-[var(--text-muted)]">
                                              {item.caption}
                                            </span>
                                          )}
                                        </div>
                                      ) : (
                                        <div className="space-y-0.5">
                                          <p className="text-[var(--text)]">{item.content}</p>
                                          {item.caption && (
                                            <p className="text-[var(--text-muted)]">
                                              {item.caption}
                                            </p>
                                          )}
                                        </div>
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-[var(--text-muted)]">No categories saved.</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
            <p className="text-xs text-[var(--text-muted)]">
              Private diary entries, expenses, budgets, recurring bills, icks, reflection notes, and
              passcode hashes are strictly excluded from moderator previews. Every preview is
              recorded in the audit log.
            </p>
          </div>
        </section>
      )}

      {/* Server health card */}
      <section className="flat-panel rounded-2xl p-5">
        <div className="mb-3 flex items-center gap-2">
          <Activity className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">Server health (last 15 min)</h2>
        </div>
        {health ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            <div>
              <p className="text-xs text-[var(--text-muted)]">Uptime</p>
              <p className="font-display text-xl font-bold tabular-nums">{health.uptimeSeconds}s</p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">RSS Memory</p>
              <p className="font-display text-xl font-bold tabular-nums">
                {health.memory.rssMb} MB
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">Requests</p>
              <p className="font-display text-xl font-bold tabular-nums">{health.requests}</p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">5xx Errors</p>
              <p className="font-display text-xl font-bold tabular-nums">{health.errors}</p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">p95 latency</p>
              <p className="font-display text-xl font-bold tabular-nums">
                {health.p95LatencyMs} ms
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-[var(--text-muted)]">Loading metrics…</p>
        )}
      </section>

      {/* Group settings */}
      <section className="flat-panel rounded-2xl p-5">
        <div className="mb-3 flex items-center gap-2">
          <Shield className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">Group settings</h2>
        </div>
        <p className="mb-4 text-sm text-[var(--text-muted)]">
          Members: {settings?.member_count ?? 0} of {settings?.max_members ?? 10}
        </p>
        <form onSubmit={handleSaveSettings} className="grid gap-4 sm:grid-cols-3 sm:items-end">
          <div>
            <Label htmlFor="max-members">Max members</Label>
            <Input
              id="max-members"
              name="maxMembers"
              type="number"
              min={1}
              max={100}
              value={maxMembers}
              onChange={(e) => setMaxMembers(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="rotate-invite">New invite code (optional)</Label>
            <Input
              id="rotate-invite"
              name="inviteCode"
              autoComplete="off"
              value={newInvite}
              onChange={(e) => setNewInvite(e.target.value)}
              placeholder="Leave blank to keep current"
            />
          </div>
          <Button type="submit" disabled={savingSettings} className="sm:w-fit">
            {savingSettings ? 'Saving…' : 'Save settings'}
          </Button>
        </form>
      </section>

      {/* Members table */}
      <section className="flat-panel rounded-2xl p-5">
        <h2 className="mb-3 font-display text-lg font-semibold">Members</h2>
        <p className="mb-3 text-xs text-[var(--text-muted)]">
          Admins never see members’ icks, expenses, or passcode hashes.
        </p>
        <Table>
          <thead>
            <tr>
              <Th>Member</Th>
              <Th>Role</Th>
              <Th>Status</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const isSelf = m.id === user?.id;
              const lockedOut = Boolean(m.is_locked);
              return (
                <tr key={m.id}>
                  <Td>
                    <p className="font-semibold text-[var(--text)]">{m.name}</p>
                    <p className="text-xs text-[var(--text-muted)]">@{m.username}</p>
                  </Td>
                  <Td className="capitalize">{m.role}</Td>
                  <Td>
                    {!m.is_active ? (
                      <span className="rounded-full bg-[#D6455D] px-2 py-0.5 text-xs font-semibold text-white">
                        Disabled
                      </span>
                    ) : lockedOut ? (
                      <span className="rounded-full bg-[#F2A61D] px-2 py-0.5 text-xs font-semibold text-[#14213D]">
                        Locked out
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-[var(--leaf-text)]">Active</span>
                    )}
                  </Td>
                  <Td>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => setPreviewMemberId(m.id)}>
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </Button>
                      {m.is_active && lockedOut && (
                        <Button size="sm" variant="leaf" onClick={() => clearMemberLockout(m)}>
                          <Unlock className="h-3.5 w-3.5" />
                          Clear lockout
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setResetTarget(m);
                          setResetPasscode('');
                        }}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Reset
                      </Button>
                      {!isSelf && (
                        <Button
                          size="sm"
                          variant={m.is_active ? 'outline' : 'leaf'}
                          onClick={() => toggleMemberLock(m)}
                        >
                          {m.is_active ? (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              Lock
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3.5 w-3.5" />
                              Unlock
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </section>

      {/* Audit log */}
      <section aria-label="Moderator audit log" className="flat-panel rounded-2xl p-5">
        <h2 className="mb-3 font-display text-lg font-semibold">Recent audit log</h2>
        {!auditLogsQuery.data || auditLogsQuery.data.logs.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No preview audit entries yet.</p>
        ) : (
          <ul className="divide-y divide-[var(--border)] text-sm">
            {auditLogsQuery.data.logs.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <p>
                  <strong className="text-[var(--text)]">{entry.admin_name}</strong>{' '}
                  <span className="text-[var(--text-muted)]">viewed</span>{' '}
                  <strong className="text-[var(--text)]">{entry.target_name}</strong>
                </p>
                <span className="text-xs tabular-nums text-[var(--text-muted)]">
                  {new Date(entry.created_at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ResponsiveSheet
        open={Boolean(resetTarget)}
        onOpenChange={(open) => {
          if (!open) setResetTarget(null);
        }}
        title={`Reset passcode: ${resetTarget?.name || ''}`}
        description="This immediately signs the member out of all existing sessions."
      >
        <form onSubmit={handleResetPasscode} className="space-y-4">
          <div>
            <Label htmlFor="admin-reset-pass">New passcode (4–6 digits)</Label>
            <Input
              id="admin-reset-pass"
              name="newPasscode"
              autoComplete="new-password"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={resetPasscode}
              onChange={(e) => setResetPasscode(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResetTarget(null)}>
              Cancel
            </Button>
            <Button type="submit">Save passcode</Button>
          </div>
        </form>
      </ResponsiveSheet>

      <AdminFeedbackCard />

      <CircleModeratorCard />
    </div>
  );
}
