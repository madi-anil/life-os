import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Lock,
  Plus,
  QrCode,
  Receipt,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { fromPaise, toPaise, todayInTz } from '@life-os/shared';
import { useMe } from '../../hooks/useAuth.js';
import {
  useAddSplitMember,
  useCreateSplitExpense,
  useCreateSplitGroup,
  useCreateSplitInvite,
  useDeleteSplitExpense,
  useJoinSplitGroup,
  useSplitGroupDetail,
  useSplitGroups,
} from '../../hooks/useSplitQueries.js';
import { formatINR, formatReadableDate, newUuid } from '../../lib/utils.js';
import { EmptyState, ErrorState } from '../states/States.jsx';
import { Button, Input, Label, ResponsiveSheet, Select, Skeleton } from '../ui/primitives.jsx';
import UpiSettleSheet from './UpiSettleSheet.jsx';

const SPLIT_TYPE_OPTIONS = [
  { value: 'equal', label: 'Equal split' },
  { value: 'exact', label: 'Exact amounts (₹)' },
  { value: 'percent', label: 'Percentages (%)' },
];

function safeToPaise(rupees) {
  if (rupees === '' || rupees === null || rupees === undefined) return 0;
  try {
    return toPaise(rupees);
  } catch {
    return 0;
  }
}

function safeFromPaise(paise) {
  try {
    return fromPaise(paise);
  } catch {
    return 0;
  }
}

function pickPaise(obj, paiseKeys, rupeeKeys) {
  if (!obj || typeof obj !== 'object') return 0;
  for (const key of paiseKeys) {
    if (obj[key] !== undefined && obj[key] !== null) {
      return Math.round(Number(obj[key]) || 0);
    }
  }
  for (const key of rupeeKeys) {
    if (obj[key] !== undefined && obj[key] !== null) {
      return safeToPaise(Number(obj[key]) || 0);
    }
  }
  return 0;
}

function formatExpiry(rawIso) {
  if (!rawIso) return '';
  try {
    const dt = new Date(rawIso);
    if (Number.isNaN(dt.getTime())) return '';
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }).format(dt);
  } catch {
    return '';
  }
}

export default function SplitMoneyTab() {
  const today = todayInTz(new Date(), 'Asia/Kolkata');

  const meQuery = useMe();
  const me = meQuery.data || null;

  const groupsQuery = useSplitGroups();
  const createGroup = useCreateSplitGroup();
  const joinGroup = useJoinSplitGroup();
  const createInvite = useCreateSplitInvite();
  const addMember = useAddSplitMember();
  const createExpense = useCreateSplitExpense();
  const deleteExpense = useDeleteSplitExpense();

  const groups = useMemo(() => {
    const raw = groupsQuery.data;
    if (Array.isArray(raw)) return raw;
    if (Array.isArray(raw?.groups)) return raw.groups;
    return [];
  }, [groupsQuery.data]);

  const [selectedGroupId, setSelectedGroupId] = useState('');

  useEffect(() => {
    if (groups.length === 0) {
      if (selectedGroupId) setSelectedGroupId('');
      return;
    }
    const exists = groups.some((g) => g.id === selectedGroupId);
    if (!exists) {
      setSelectedGroupId(groups[0].id);
    }
  }, [groups, selectedGroupId]);

  const detailQuery = useSplitGroupDetail(selectedGroupId, {
    enabled: Boolean(selectedGroupId),
  });

  // Overall 1-on-1 balance summary across groups
  const overallCounterparties = useMemo(() => {
    const raw = groupsQuery.data?.counterparties;
    return Array.isArray(raw) ? raw : [];
  }, [groupsQuery.data]);

  const overallSummary = useMemo(() => {
    const rawSummary = groupsQuery.data?.summary;
    if (rawSummary && typeof rawSummary === 'object') {
      const youOwePaise = pickPaise(
        rawSummary,
        ['you_owe_paise', 'youOwePaise'],
        ['you_owe', 'youOwe'],
      );
      const owedToYouPaise = pickPaise(
        rawSummary,
        ['owed_to_you_paise', 'owedToYouPaise'],
        ['owed_to_you', 'owedToYou'],
      );
      return {
        youOwePaise,
        owedToYouPaise,
        netPaise: owedToYouPaise - youOwePaise,
      };
    }

    let youOwePaise = 0;
    let owedToYouPaise = 0;
    for (const g of groups) {
      const net = pickPaise(
        g,
        ['net_balance_paise', 'your_net_paise', 'net_paise', 'balance_paise'],
        ['net_balance', 'your_net', 'balance'],
      );
      if (net < 0) youOwePaise += Math.abs(net);
      else if (net > 0) owedToYouPaise += net;
    }
    return {
      youOwePaise,
      owedToYouPaise,
      netPaise: owedToYouPaise - youOwePaise,
    };
  }, [groupsQuery.data, groups]);

  // Group detail normalized structures
  const detail = detailQuery.data || null;
  const activeGroup = detail?.group || groups.find((g) => g.id === selectedGroupId) || null;
  const members = useMemo(() => (Array.isArray(detail?.members) ? detail.members : []), [detail]);
  const expenses = useMemo(
    () => (Array.isArray(detail?.expenses) ? detail.expenses : []),
    [detail],
  );
  const settlements = useMemo(
    () => (Array.isArray(detail?.settlements) ? detail.settlements : []),
    [detail],
  );
  const simplifiedDebts = useMemo(() => {
    const raw = detail?.simplified_debts || detail?.debts || detail?.simplifiedDebts || [];
    return Array.isArray(raw) ? raw : [];
  }, [detail]);

  const memberMap = useMemo(() => {
    const map = new Map();
    for (const m of members) {
      map.set(m.id, m);
    }
    return map;
  }, [members]);

  const meMember = useMemo(() => {
    if (!members.length) return null;
    const myMemberId = detail?.myMemberId || activeGroup?.my_member_id;
    return (
      members.find(
        (m) =>
          (myMemberId && m.id === myMemberId) ||
          m.is_me ||
          m.is_current_user ||
          (me?.id && m.user_id === me.id),
      ) || members[0]
    );
  }, [members, detail, me, activeGroup]);

  const groupBalanceSummary = useMemo(() => {
    if (!meMember) {
      return { youOwePaise: 0, owedToYouPaise: 0, netPaise: 0 };
    }
    let youOwePaise = 0;
    let owedToYouPaise = 0;
    for (const debt of simplifiedDebts) {
      const fromId = debt.from_member_id || debt.fromMemberId || debt.from;
      const toId = debt.to_member_id || debt.toMemberId || debt.to;
      const amtPaise = pickPaise(debt, ['amount_paise', 'amountPaise'], ['amount']);
      if (fromId === meMember.id) youOwePaise += amtPaise;
      if (toId === meMember.id) owedToYouPaise += amtPaise;
    }
    return {
      youOwePaise,
      owedToYouPaise,
      netPaise: owedToYouPaise - youOwePaise,
    };
  }, [simplifiedDebts, meMember]);

  // Create Group sheet state
  const [createOpen, setCreateOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [yourUpiId, setYourUpiId] = useState('');
  const [commaFriends, setCommaFriends] = useState('');
  const [friendRows, setFriendRows] = useState([{ id: newUuid(), display_name: '', upi_id: '' }]);
  const [createError, setCreateError] = useState('');

  // Join Group sheet state
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinUpiId, setJoinUpiId] = useState('');
  const [joinError, setJoinError] = useState('');

  // Group Invite state
  const [inviteInfo, setInviteInfo] = useState(null);

  // Add Friend inline form state
  const [friendName, setFriendName] = useState('');
  const [friendUpi, setFriendUpi] = useState('');

  // Add Split Expense form state
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expPaidBy, setExpPaidBy] = useState('');
  const [expSplitType, setExpSplitType] = useState('equal');
  const [expDate, setExpDate] = useState(today);
  const [equalSelectedIds, setEqualSelectedIds] = useState([]);
  const [exactInputs, setExactInputs] = useState({});
  const [percentInputs, setPercentInputs] = useState({});
  const [expError, setExpError] = useState('');

  // UPI Settle Sheet state
  const [settleState, setSettleState] = useState({ open: false, debt: null });

  // Reset per-group local states when switching groups
  useEffect(() => {
    setInviteInfo(null);
    setExpError('');
  }, [selectedGroupId]);

  useEffect(() => {
    if (!members.length) {
      setExpPaidBy('');
      setEqualSelectedIds([]);
      return;
    }
    const defaultPayerId = meMember?.id || members[0].id;
    setExpPaidBy((prev) => (prev && memberMap.has(prev) ? prev : defaultPayerId));
    setEqualSelectedIds(members.map((m) => m.id));
  }, [members, meMember?.id, memberMap]);

  function openCreateSheet() {
    setGroupName('');
    setYourUpiId('');
    setCommaFriends('');
    setFriendRows([{ id: newUuid(), display_name: '', upi_id: '' }]);
    setCreateError('');
    setCreateOpen(true);
  }

  function openJoinSheet() {
    setJoinCode('');
    setJoinUpiId('');
    setJoinError('');
    setJoinOpen(true);
  }

  function addFriendRow() {
    setFriendRows((prev) => [...prev, { id: newUuid(), display_name: '', upi_id: '' }]);
  }

  function removeFriendRow(rowId) {
    setFriendRows((prev) =>
      prev.length > 1
        ? prev.filter((r) => r.id !== rowId)
        : [{ id: newUuid(), display_name: '', upi_id: '' }],
    );
  }

  async function handleCreateGroup(event) {
    event.preventDefault();
    setCreateError('');
    const trimmedName = groupName.trim();
    if (!trimmedName) {
      setCreateError('Group name is required');
      return;
    }

    const fromRows = friendRows
      .map((r) => ({
        display_name: r.display_name.trim(),
        ...(r.upi_id.trim() ? { upi_id: r.upi_id.trim() } : {}),
      }))
      .filter((r) => r.display_name.length > 0);

    const fromComma = commaFriends
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((display_name) => ({ display_name }));

    const seenNames = new Set();
    const combinedMembers = [];
    for (const m of [...fromRows, ...fromComma]) {
      const key = m.display_name.toLowerCase();
      if (!seenNames.has(key)) {
        seenNames.add(key);
        combinedMembers.push(m);
      }
    }

    try {
      const trimmedUpi = yourUpiId.trim();
      const res = await createGroup.mutateAsync({
        name: trimmedName,
        ...(trimmedUpi ? { upi_id: trimmedUpi, your_upi_id: trimmedUpi } : {}),
        ...(combinedMembers.length > 0 ? { members: combinedMembers } : {}),
      });
      const createdId = res?.group?.id || res?.id;

      // Fallback if backend did not accept inline members array on group creation
      if (
        createdId &&
        combinedMembers.length > 0 &&
        Array.isArray(res?.members) &&
        res.members.length <= 1
      ) {
        for (const friend of combinedMembers) {
          await addMember.mutateAsync({ groupId: createdId, ...friend });
        }
      }

      if (createdId) {
        setSelectedGroupId(createdId);
      }
      setCreateOpen(false);
      toast.success(`Created group "${trimmedName}"`);
    } catch (err) {
      setCreateError(err?.message || 'Could not create split group');
    }
  }

  async function handleJoinGroup(event) {
    event.preventDefault();
    setJoinError('');
    const code = joinCode.trim();
    if (!code) {
      setJoinError('Enter an invite code');
      return;
    }

    try {
      const trimmedUpi = joinUpiId.trim();
      const res = await joinGroup.mutateAsync({
        invite_code: code,
        code,
        ...(trimmedUpi ? { upi_id: trimmedUpi } : {}),
      });
      const joinedId = res?.group?.id || res?.group_id || res?.id;
      if (joinedId) {
        setSelectedGroupId(joinedId);
      }
      setJoinOpen(false);
      toast.success('Joined split group');
    } catch (err) {
      setJoinError(err?.message || 'Invalid or expired invite code');
    }
  }

  async function handleGenerateInvite() {
    if (!selectedGroupId) return;
    try {
      const res = await createInvite.mutateAsync({ groupId: selectedGroupId });
      const code = res?.invite?.code || res?.invite?.invite_code || res?.code || res?.invite_code;
      const expiresAt = res?.invite?.expires_at || res?.expires_at || null;
      setInviteInfo({ code, expiresAt });
      toast.success('Invite code ready');
    } catch (err) {
      toast.error(err?.message || 'Could not generate invite code');
    }
  }

  async function handleCopyInvite() {
    if (!inviteInfo?.code) return;
    try {
      await navigator.clipboard.writeText(inviteInfo.code);
      toast.success('Invite code copied');
    } catch {
      toast.error('Could not copy invite code');
    }
  }

  async function handleAddFriend(event) {
    event.preventDefault();
    const displayName = friendName.trim();
    if (!displayName || !selectedGroupId) return;

    try {
      const trimmedUpi = friendUpi.trim();
      await addMember.mutateAsync({
        groupId: selectedGroupId,
        display_name: displayName,
        ...(trimmedUpi ? { upi_id: trimmedUpi } : {}),
      });
      setFriendName('');
      setFriendUpi('');
      toast.success(`Added ${displayName}`);
    } catch (err) {
      toast.error(err?.message || 'Could not add friend');
    }
  }

  function toggleEqualMember(memberId) {
    setEqualSelectedIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId],
    );
  }

  const totalAmountPaise = safeToPaise(expAmount);

  const exactSumPaise = useMemo(() => {
    let sum = 0;
    for (const m of members) {
      sum += safeToPaise(exactInputs[m.id] || 0);
    }
    return sum;
  }, [members, exactInputs]);

  const percentSum = useMemo(() => {
    let sum = 0;
    for (const m of members) {
      sum += Number(percentInputs[m.id] || 0);
    }
    return Number(sum.toFixed(2));
  }, [members, percentInputs]);

  async function handleAddSplitExpense(event) {
    event.preventDefault();
    setExpError('');

    if (!selectedGroupId) return;
    const title = expTitle.trim();
    if (!title) {
      setExpError('Expense title is required');
      return;
    }
    if (!Number.isFinite(totalAmountPaise) || totalAmountPaise <= 0) {
      setExpError('Enter an amount greater than ₹0');
      return;
    }
    if (!expPaidBy) {
      setExpError('Select who paid');
      return;
    }

    let shares = [];
    if (expSplitType === 'equal') {
      const participantIds =
        equalSelectedIds.length > 0 ? equalSelectedIds : members.map((m) => m.id);
      if (participantIds.length === 0) {
        setExpError('Select at least one member for the split');
        return;
      }
      const base = Math.floor(totalAmountPaise / participantIds.length);
      const rem = totalAmountPaise % participantIds.length;
      shares = participantIds.map((memberId, index) => ({
        member_id: memberId,
        amount_paise: base + (index < rem ? 1 : 0),
      }));
    } else if (expSplitType === 'exact') {
      if (exactSumPaise !== totalAmountPaise) {
        setExpError(
          `Exact amounts sum to ${formatINR(safeFromPaise(exactSumPaise))}, expected ${formatINR(safeFromPaise(totalAmountPaise))}`,
        );
        return;
      }
      shares = members
        .map((m) => ({
          member_id: m.id,
          amount_paise: safeToPaise(exactInputs[m.id] || 0),
        }))
        .filter((s) => s.amount_paise > 0);
      if (shares.length === 0) {
        setExpError('Enter at least one exact share');
        return;
      }
    } else if (expSplitType === 'percent') {
      if (Math.abs(percentSum - 100) > 0.05) {
        setExpError(`Percentages sum to ${percentSum}%, must equal 100%`);
        return;
      }
      const activePctMembers = members
        .map((m) => ({ member_id: m.id, percent: Number(percentInputs[m.id] || 0) }))
        .filter((s) => s.percent > 0);
      if (activePctMembers.length === 0) {
        setExpError('Enter percentages for at least one member');
        return;
      }
      let allocated = 0;
      shares = activePctMembers.map((item, idx) => {
        const sharePaise =
          idx === activePctMembers.length - 1
            ? totalAmountPaise - allocated
            : Math.round((totalAmountPaise * item.percent) / 100);
        allocated += sharePaise;
        return {
          member_id: item.member_id,
          percent: item.percent,
          amount_paise: sharePaise,
        };
      });
    }

    try {
      await createExpense.mutateAsync({
        groupId: selectedGroupId,
        title,
        amount_paise: totalAmountPaise,
        amount: Number(safeFromPaise(totalAmountPaise)),
        paid_by_member_id: expPaidBy,
        split_type: expSplitType,
        spent_on: expDate || today,
        shares,
      });
      setExpTitle('');
      setExpAmount('');
      setExactInputs({});
      setPercentInputs({});
      toast.success('Split expense added');
    } catch (err) {
      setExpError(err?.message || 'Could not add split expense');
    }
  }

  async function handleDeleteExpense(expense) {
    if (!selectedGroupId || !expense?.id) return;
    try {
      await deleteExpense.mutateAsync({
        groupId: selectedGroupId,
        expenseId: expense.id,
      });
      toast.success('Split expense removed');
    } catch (err) {
      toast.error(err?.message || 'Could not remove expense');
    }
  }

  // Merge expenses + settlements into chronological history
  const historyEntries = useMemo(() => {
    const expItems = expenses.map((e) => ({
      kind: 'expense',
      id: e.id,
      sortKey: `${e.spent_on || ''}-${e.created_at || ''}`,
      date: e.spent_on,
      data: e,
    }));
    const settleItems = settlements.map((s) => ({
      kind: 'settlement',
      id: s.id,
      sortKey: `${s.settled_on || s.created_at || ''}`,
      date: s.settled_on || (s.created_at ? String(s.created_at).slice(0, 10) : ''),
      data: s,
    }));
    return [...expItems, ...settleItems].sort((a, b) => b.sortKey.localeCompare(a.sortKey));
  }, [expenses, settlements]);

  if (groupsQuery.isLoading) {
    return (
      <div className="space-y-4" aria-label="Loading split groups">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl lg:col-span-2" />
        </div>
      </div>
    );
  }

  if (groupsQuery.isError) {
    return (
      <ErrorState
        message="Could not load SplitMoney groups."
        onRetry={() => groupsQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Privacy & Actions Header */}
      <section aria-label="SplitMoney summary" className="frosted-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-semibold text-[var(--text)]">SplitMoney</h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#2F9E74]/14 px-2.5 py-1 text-[11px] font-semibold text-[var(--leaf-text)]">
                <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Private Group Split · Never shared to Circle or Moderators</span>
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Track shared bills, simplify who settles with whom, and pay directly via UPI QR.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={openJoinSheet}>
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>Join with invite</span>
            </Button>
            <Button onClick={openCreateSheet}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create group</span>
            </Button>
          </div>
        </div>

        {/* 1-on-1 Net Balance Summary */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <p className="text-xs font-medium text-[var(--text-muted)]">You owe</p>
            <p
              data-testid="splits-you-owe"
              className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--rose-text)]"
            >
              {formatINR(safeFromPaise(overallSummary.youOwePaise))}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <p className="text-xs font-medium text-[var(--text-muted)]">Owed to you</p>
            <p
              data-testid="splits-owed-to-you"
              className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--leaf-text)]"
            >
              {formatINR(safeFromPaise(overallSummary.owedToYouPaise))}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <p className="text-xs font-medium text-[var(--text-muted)]">Net balance</p>
            <p
              className={`mt-1 font-display text-2xl font-bold tabular-nums ${
                overallSummary.netPaise > 0
                  ? 'text-[var(--leaf-text)]'
                  : overallSummary.netPaise < 0
                    ? 'text-[var(--rose-text)]'
                    : 'text-[var(--text)]'
              }`}
            >
              {overallSummary.netPaise > 0 ? '+' : ''}
              {formatINR(safeFromPaise(overallSummary.netPaise))}
            </p>
          </div>
        </div>

        {overallCounterparties.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-medium text-[var(--text-muted)]">1-on-1 balances:</span>
            {overallCounterparties.map((cp) => {
              const netPaise = pickPaise(cp, ['netPaise', 'net_paise'], ['net']);
              const isOwedToYou = netPaise > 0;
              return (
                <span
                  key={cp.key || cp.memberId || cp.displayName}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums ${
                    isOwedToYou
                      ? 'border-[#2F9E74]/35 bg-[#2F9E74]/10 text-[var(--leaf-text)]'
                      : 'border-[#D6455D]/35 bg-[#D6455D]/10 text-[var(--rose-text)]'
                  }`}
                >
                  <span>
                    {isOwedToYou ? `${cp.displayName} owes you` : `You owe ${cp.displayName}`}
                  </span>
                  <span className="font-semibold">
                    {formatINR(safeFromPaise(Math.abs(netPaise)))}
                  </span>
                </span>
              );
            })}
          </div>
        )}
      </section>

      {groups.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No split groups yet"
          description="Create a private group for trips, flatmates, or dinners, or join using a friend's invite code."
          actionLabel="Create group"
          onAction={openCreateSheet}
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[19rem_1fr]">
          {/* Group List */}
          <aside aria-label="Split groups" className="space-y-2.5">
            <p className="px-1 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Your groups ({groups.length})
            </p>
            <div className="space-y-2">
              {groups.map((group) => {
                const active = group.id === selectedGroupId;
                const netPaise = pickPaise(
                  group,
                  ['net_balance_paise', 'your_net_paise', 'net_paise', 'balance_paise'],
                  ['net_balance', 'your_net', 'balance'],
                );
                const memberCount = Number(group.member_count ?? group.members?.length ?? 0);
                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => setSelectedGroupId(group.id)}
                    aria-pressed={active}
                    className={`flat-panel flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#F2A61D] ring-1 ring-[#F2A61D]/50 bg-[var(--surface)]'
                        : 'hover:bg-[var(--surface-muted)]/60'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-sm font-semibold text-[var(--text)]">
                        {group.name}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {memberCount > 0
                          ? `${memberCount} member${memberCount === 1 ? '' : 's'}`
                          : 'Group split'}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-xs font-semibold tabular-nums ${
                        netPaise > 0
                          ? 'text-[var(--leaf-text)]'
                          : netPaise < 0
                            ? 'text-[var(--rose-text)]'
                            : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {netPaise === 0
                        ? 'Settled'
                        : netPaise > 0
                          ? `+${formatINR(safeFromPaise(netPaise))}`
                          : `-${formatINR(safeFromPaise(Math.abs(netPaise)))}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Selected Group Detail */}
          <div className="min-w-0 space-y-5">
            {detailQuery.isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-36 w-full rounded-2xl" />
                <Skeleton className="h-44 w-full rounded-2xl" />
              </div>
            ) : detailQuery.isError ? (
              <ErrorState
                message="Could not load group details."
                onRetry={() => detailQuery.refetch()}
              />
            ) : activeGroup ? (
              <>
                {/* Selected Group Summary Header (frosted-card) */}
                <section
                  aria-label="Selected group summary"
                  className="frosted-card rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-2xl font-bold text-[var(--text)]">
                          {activeGroup.name}
                        </h3>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                          <ShieldCheck
                            className="h-3 w-3 text-[var(--leaf-text)]"
                            aria-hidden="true"
                          />
                          <span>Private split</span>
                        </span>
                      </div>
                      <p className="mt-1 text-xs tabular-nums text-[var(--text-muted)]">
                        {groupBalanceSummary.youOwePaise > 0
                          ? `You owe ${formatINR(safeFromPaise(groupBalanceSummary.youOwePaise))}`
                          : 'You owe ₹0.00'}
                        {' · '}
                        {groupBalanceSummary.owedToYouPaise > 0
                          ? `Owed to you ${formatINR(safeFromPaise(groupBalanceSummary.owedToYouPaise))}`
                          : 'Owed to you ₹0.00'}
                      </p>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={createInvite.isPending}
                      onClick={handleGenerateInvite}
                    >
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      <span>{createInvite.isPending ? 'Creating…' : 'Invite'}</span>
                    </Button>
                  </div>

                  {inviteInfo?.code && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F2A61D]/45 bg-[#F2A61D]/12 px-3.5 py-2.5">
                      <div>
                        <p className="text-xs font-medium text-[var(--text)]">
                          Share invite code:{' '}
                          <span
                            data-testid="split-invite-code"
                            className="font-mono text-sm font-bold tracking-wider"
                          >
                            {inviteInfo.code}
                          </span>
                        </p>
                        {inviteInfo.expiresAt && (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            Expires {formatExpiry(inviteInfo.expiresAt)}
                          </p>
                        )}
                      </div>
                      <Button type="button" variant="outline" size="sm" onClick={handleCopyInvite}>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy</span>
                      </Button>
                    </div>
                  )}

                  {/* Members Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {members.map((m) => {
                      const isMe = meMember?.id === m.id;
                      return (
                        <span
                          key={m.id}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--text)]"
                        >
                          <span>{m.display_name || m.name}</span>
                          {isMe && (
                            <span className="rounded-full bg-[#F2A61D]/20 px-1.5 py-0.5 text-[10px] font-semibold">
                              You
                            </span>
                          )}
                          {m.upi_id && (
                            <span className="text-[10px] text-[var(--leaf-text)]">UPI</span>
                          )}
                        </span>
                      );
                    })}
                  </div>

                  {/* Quick Inline Add Friend Form */}
                  <form
                    onSubmit={handleAddFriend}
                    className="flex flex-col gap-2 border-t border-[var(--border)] pt-3 sm:flex-row sm:items-end"
                  >
                    <div className="min-w-0 flex-1">
                      <Label htmlFor="split-add-friend-name" className="text-xs">
                        Add friend
                      </Label>
                      <Input
                        id="split-add-friend-name"
                        value={friendName}
                        onChange={(e) => setFriendName(e.target.value)}
                        placeholder="Friend's name"
                        maxLength={80}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <Label htmlFor="split-add-friend-upi" className="text-xs">
                        UPI ID (optional)
                      </Label>
                      <Input
                        id="split-add-friend-upi"
                        value={friendUpi}
                        onChange={(e) => setFriendUpi(e.target.value)}
                        placeholder="friend@okaxis"
                        maxLength={120}
                      />
                    </div>
                    <Button
                      type="submit"
                      variant="secondary"
                      disabled={addMember.isPending || !friendName.trim()}
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      <span>{addMember.isPending ? 'Adding…' : 'Add friend'}</span>
                    </Button>
                  </form>
                </section>

                {/* Simplified Debts ("Who settles with whom") */}
                <section aria-label="Who settles with whom" className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <h4 className="font-display text-base font-semibold text-[var(--text)]">
                      Who settles with whom
                    </h4>
                    <span className="text-xs text-[var(--text-muted)]">
                      Simplified net transfers
                    </span>
                  </div>

                  {simplifiedDebts.length === 0 ? (
                    <div className="flat-panel rounded-2xl px-4 py-5 text-center text-sm text-[var(--text-muted)]">
                      All balances in this group are settled.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {simplifiedDebts.map((debt, idx) => {
                        const fromId = debt.from_member_id || debt.fromMemberId || debt.from;
                        const toId = debt.to_member_id || debt.toMemberId || debt.to;
                        const fromMember = memberMap.get(fromId);
                        const toMember = memberMap.get(toId);
                        const fromName =
                          fromMember?.display_name ||
                          fromMember?.name ||
                          debt.from_name ||
                          debt.fromDisplayName ||
                          'Member';
                        const toName =
                          toMember?.display_name ||
                          toMember?.name ||
                          debt.to_name ||
                          debt.toDisplayName ||
                          'Member';
                        const amtPaise = pickPaise(
                          debt,
                          ['amount_paise', 'amountPaise'],
                          ['amount'],
                        );
                        return (
                          <div
                            key={`${fromId}-${toId}-${idx}`}
                            className="flat-panel flex flex-col gap-3 rounded-xl px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-[var(--text)]">
                                <span className="font-semibold">{fromName}</span>
                                <span className="mx-1.5 text-[var(--text-muted)]">owes</span>
                                <span className="font-semibold">{toName}</span>
                              </p>
                              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                                {toMember?.upi_id || debt.to_upi_id || debt.toUpiId
                                  ? `UPI: ${toMember?.upi_id || debt.to_upi_id || debt.toUpiId}`
                                  : 'No UPI ID saved yet — can still enter or settle manually'}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                              <span className="font-display text-base font-bold tabular-nums text-[var(--text)]">
                                {formatINR(safeFromPaise(amtPaise))}
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant="leaf"
                                onClick={() => setSettleState({ open: true, debt })}
                              >
                                <QrCode className="h-4 w-4" aria-hidden="true" />
                                <span>Settle via UPI QR</span>
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Add Split Expense Form */}
                <section aria-label="Add split expense" className="flat-panel rounded-2xl p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <Receipt className="h-4 w-4 text-[#F2A61D]" aria-hidden="true" />
                    <h4 className="font-display text-base font-semibold text-[var(--text)]">
                      Add split expense
                    </h4>
                  </div>

                  <form onSubmit={handleAddSplitExpense} className="space-y-4" noValidate>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                      <div className="sm:col-span-2">
                        <Label htmlFor="split-exp-title">Description</Label>
                        <Input
                          id="split-exp-title"
                          value={expTitle}
                          onChange={(e) => setExpTitle(e.target.value)}
                          placeholder="e.g. Airbnb, Dinner, Cab"
                          maxLength={160}
                          required
                        />
                      </div>

                      <div>
                        <Label htmlFor="split-exp-amount">Amount (₹)</Label>
                        <Input
                          id="split-exp-amount"
                          type="number"
                          step="0.01"
                          min="0"
                          inputMode="decimal"
                          value={expAmount}
                          onChange={(e) => setExpAmount(e.target.value)}
                          placeholder="0.00"
                          required
                        />
                      </div>

                      <div>
                        <Label htmlFor="split-exp-paid-by">Paid by</Label>
                        <Select
                          id="split-exp-paid-by"
                          aria-label="Paid by member"
                          value={expPaidBy}
                          onValueChange={setExpPaidBy}
                          options={members.map((m) => ({
                            value: m.id,
                            label: m.display_name || m.name,
                          }))}
                        />
                      </div>

                      <div>
                        <Label htmlFor="split-exp-date">Date</Label>
                        <Input
                          id="split-exp-date"
                          type="date"
                          max={today}
                          value={expDate}
                          onChange={(e) => setExpDate(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="split-exp-type">Split method</Label>
                        <Select
                          id="split-exp-type"
                          aria-label="Split type"
                          value={expSplitType}
                          onValueChange={setExpSplitType}
                          options={SPLIT_TYPE_OPTIONS}
                        />
                      </div>

                      {expSplitType === 'equal' && (
                        <div>
                          <Label className="mb-1.5">Included members</Label>
                          <div className="flex flex-wrap gap-1.5">
                            {members.map((m) => {
                              const checked = equalSelectedIds.includes(m.id);
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => toggleEqualMember(m.id)}
                                  aria-pressed={checked}
                                  className={
                                    checked
                                      ? 'inline-flex min-h-9 items-center gap-1 rounded-full bg-[#2F9E74] px-3 py-1 text-xs font-semibold text-white cursor-pointer'
                                      : 'inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--text-muted)] cursor-pointer'
                                  }
                                >
                                  {checked && <Check className="h-3 w-3" aria-hidden="true" />}
                                  <span>{m.display_name || m.name}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {expSplitType === 'exact' && (
                      <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[var(--text)]">
                            Exact rupee share per member
                          </span>
                          <span
                            className={`font-semibold tabular-nums ${
                              exactSumPaise === totalAmountPaise && totalAmountPaise > 0
                                ? 'text-[var(--leaf-text)]'
                                : 'text-[var(--rose-text)]'
                            }`}
                          >
                            {formatINR(safeFromPaise(exactSumPaise))} /{' '}
                            {formatINR(safeFromPaise(totalAmountPaise))}
                          </span>
                        </div>
                        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                          {members.map((m) => (
                            <div key={m.id}>
                              <Label htmlFor={`exact-share-${m.id}`} className="text-xs">
                                {m.display_name || m.name} (₹)
                              </Label>
                              <Input
                                id={`exact-share-${m.id}`}
                                type="number"
                                step="0.01"
                                min="0"
                                inputMode="decimal"
                                placeholder="0.00"
                                value={exactInputs[m.id] ?? ''}
                                onChange={(e) =>
                                  setExactInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                                }
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {expSplitType === 'percent' && (
                      <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[var(--text)]">
                            Percentage share per member
                          </span>
                          <span
                            className={`font-semibold tabular-nums ${
                              Math.abs(percentSum - 100) <= 0.05
                                ? 'text-[var(--leaf-text)]'
                                : 'text-[var(--rose-text)]'
                            }`}
                          >
                            {percentSum}% / 100%
                          </span>
                        </div>
                        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                          {members.map((m) => (
                            <div key={m.id}>
                              <Label htmlFor={`pct-share-${m.id}`} className="text-xs">
                                {m.display_name || m.name} (%)
                              </Label>
                              <Input
                                id={`pct-share-${m.id}`}
                                type="number"
                                step="0.01"
                                min="0"
                                max="100"
                                inputMode="decimal"
                                placeholder="0"
                                value={percentInputs[m.id] ?? ''}
                                onChange={(e) =>
                                  setPercentInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                                }
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {expError && (
                      <p role="alert" className="text-xs font-medium text-[var(--rose-text)]">
                        {expError}
                      </p>
                    )}

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        disabled={createExpense.isPending || members.length === 0}
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>{createExpense.isPending ? 'Adding…' : 'Add split expense'}</span>
                      </Button>
                    </div>
                  </form>
                </section>

                {/* Group Expenses & Settlements History */}
                <section aria-label="Group expenses and settlements" className="space-y-2.5">
                  <h4 className="px-1 font-display text-base font-semibold text-[var(--text)]">
                    Expenses &amp; settlements
                  </h4>

                  {historyEntries.length === 0 ? (
                    <div className="flat-panel rounded-2xl px-4 py-8 text-center text-sm text-[var(--text-muted)]">
                      No split expenses or settlements recorded yet.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {historyEntries.map((entry) => {
                        if (entry.kind === 'settlement') {
                          const s = entry.data;
                          const fromName =
                            memberMap.get(s.from_member_id)?.display_name ||
                            s.from_name ||
                            'Member';
                          const toName =
                            memberMap.get(s.to_member_id)?.display_name || s.to_name || 'Member';
                          const amtPaise = pickPaise(
                            s,
                            ['amount_paise', 'amountPaise'],
                            ['amount'],
                          );
                          return (
                            <div
                              key={`settlement-${entry.id}`}
                              className="flat-panel flex items-center justify-between gap-3 rounded-xl px-4 py-3"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="rounded-full bg-[#2F9E74]/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--leaf-text)]">
                                    Settled
                                  </span>
                                  <p className="truncate text-sm font-semibold text-[var(--text)]">
                                    {fromName} paid {toName}
                                  </p>
                                </div>
                                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                                  {entry.date ? formatReadableDate(entry.date) : 'Recorded'}
                                  {s.note ? ` · ${s.note}` : ''}
                                </p>
                              </div>
                              <span className="font-semibold tabular-nums text-sm text-[var(--leaf-text)]">
                                {formatINR(safeFromPaise(amtPaise))}
                              </span>
                            </div>
                          );
                        }

                        const exp = entry.data;
                        const payerName =
                          memberMap.get(exp.paid_by_member_id)?.display_name ||
                          exp.paid_by_name ||
                          'Member';
                        const amtPaise = pickPaise(
                          exp,
                          ['amount_paise', 'amountPaise'],
                          ['amount'],
                        );
                        return (
                          <div
                            key={`expense-${entry.id}`}
                            className="flat-panel flex items-center justify-between gap-3 rounded-xl px-4 py-3"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-[var(--text)]">
                                {exp.title}
                              </p>
                              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                                Paid by {payerName} · {exp.split_type || 'equal'} split ·{' '}
                                {exp.spent_on ? formatReadableDate(exp.spent_on) : 'Recent'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold tabular-nums text-sm text-[var(--text)]">
                                {formatINR(safeFromPaise(amtPaise))}
                              </span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Delete split expense "${exp.title}"`}
                                disabled={deleteExpense.isPending}
                                onClick={() => handleDeleteExpense(exp)}
                              >
                                <Trash2 className="h-4 w-4 text-[var(--text-muted)]" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* Create Group Sheet */}
      <ResponsiveSheet
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Create SplitMoney group"
        description="Private to you and the friends you add or invite."
      >
        <form onSubmit={handleCreateGroup} className="space-y-4" noValidate>
          <div>
            <Label htmlFor="split-create-name">Group name</Label>
            <Input
              id="split-create-name"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Goa Trip, Flatmates, Friday Dinner"
              maxLength={80}
              required
            />
          </div>

          <div>
            <Label htmlFor="split-create-your-upi">Your UPI ID (optional)</Label>
            <Input
              id="split-create-your-upi"
              value={yourUpiId}
              onChange={(e) => setYourUpiId(e.target.value)}
              placeholder="you@okicici"
              maxLength={120}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label className="mb-0">Friends (optional)</Label>
              <Button type="button" variant="outline" size="sm" onClick={addFriendRow}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add row</span>
              </Button>
            </div>

            <div className="space-y-2">
              {friendRows.map((row, idx) => (
                <div key={row.id} className="flex items-center gap-2">
                  <Input
                    aria-label={`Friend ${idx + 1} name`}
                    value={row.display_name}
                    onChange={(e) =>
                      setFriendRows((prev) =>
                        prev.map((r) =>
                          r.id === row.id ? { ...r, display_name: e.target.value } : r,
                        ),
                      )
                    }
                    placeholder="Friend name"
                    maxLength={80}
                  />
                  <Input
                    aria-label={`Friend ${idx + 1} UPI ID`}
                    value={row.upi_id}
                    onChange={(e) =>
                      setFriendRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, upi_id: e.target.value } : r)),
                      )
                    }
                    placeholder="UPI ID (optional)"
                    maxLength={120}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove friend row ${idx + 1}`}
                    onClick={() => removeFriendRow(row.id)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <Label htmlFor="split-create-comma-friends">
              Or paste comma-separated friend names
            </Label>
            <Input
              id="split-create-comma-friends"
              value={commaFriends}
              onChange={(e) => setCommaFriends(e.target.value)}
              placeholder="e.g. Aarav, Priya, Kabir"
            />
          </div>

          {createError && (
            <p role="alert" className="text-xs font-medium text-[var(--rose-text)]">
              {createError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createGroup.isPending}>
              {createGroup.isPending ? 'Creating…' : 'Create group'}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Join Group Sheet */}
      <ResponsiveSheet
        open={joinOpen}
        onOpenChange={setJoinOpen}
        title="Join with invite code"
        description="Enter an expiring group invite code shared by a friend."
      >
        <form onSubmit={handleJoinGroup} className="space-y-4" noValidate>
          <div>
            <Label htmlFor="split-join-code">Invite code</Label>
            <Input
              id="split-join-code"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="e.g. SPLIT-8F4K2A"
              maxLength={80}
              required
            />
          </div>

          <div>
            <Label htmlFor="split-join-upi">Your UPI ID (optional)</Label>
            <Input
              id="split-join-upi"
              value={joinUpiId}
              onChange={(e) => setJoinUpiId(e.target.value)}
              placeholder="you@okaxis"
              maxLength={120}
            />
          </div>

          {joinError && (
            <p role="alert" className="text-xs font-medium text-[var(--rose-text)]">
              {joinError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setJoinOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={joinGroup.isPending}>
              {joinGroup.isPending ? 'Joining…' : 'Join group'}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* UPI Settle Sheet */}
      <UpiSettleSheet
        open={settleState.open}
        onOpenChange={(open) => setSettleState((prev) => ({ ...prev, open }))}
        groupId={selectedGroupId}
        debt={settleState.debt}
        fromMember={
          settleState.debt
            ? memberMap.get(
                settleState.debt.from_member_id ||
                  settleState.debt.fromMemberId ||
                  settleState.debt.from,
              )
            : null
        }
        toMember={
          settleState.debt
            ? memberMap.get(
                settleState.debt.to_member_id || settleState.debt.toMemberId || settleState.debt.to,
              )
            : null
        }
        onSettled={() => {
          detailQuery.refetch();
        }}
      />
    </div>
  );
}
