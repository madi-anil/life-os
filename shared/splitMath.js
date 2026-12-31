function parsePositiveInt(value, label) {
  if (typeof value === 'bigint') {
    const num = Number(value);
    if (!Number.isSafeInteger(num) || num <= 0) {
      throw new Error(`${label} must be a positive integer`);
    }
    return num;
  }
  if (typeof value === 'string' && /^[+-]?\d+$/.test(value.trim())) {
    const num = Number(value.trim());
    if (!Number.isSafeInteger(num) || num <= 0) {
      throw new Error(`${label} must be a positive integer`);
    }
    return num;
  }
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) {
    return value;
  }
  throw new Error(`${label} must be a positive integer`);
}

function parseNonNegativeInt(value, label) {
  if (typeof value === 'bigint') {
    const num = Number(value);
    if (!Number.isSafeInteger(num) || num < 0) {
      throw new Error(`${label} must be a non-negative integer`);
    }
    return num;
  }
  if (typeof value === 'string' && /^[+-]?\d+$/.test(value.trim())) {
    const num = Number(value.trim());
    if (!Number.isSafeInteger(num) || num < 0) {
      throw new Error(`${label} must be a non-negative integer`);
    }
    return num;
  }
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
    return value;
  }
  throw new Error(`${label} must be a non-negative integer`);
}

/**
 * Converts a rupee amount (number or numeric string) into exact integer paise.
 * Throws if the input is non-finite or <= 0.
 */
export function toPaise(amount) {
  if (amount === null || amount === undefined || typeof amount === 'boolean') {
    throw new Error('Amount must be a positive finite number');
  }
  if (typeof amount === 'string' && amount.trim() === '') {
    throw new Error('Amount must be a positive finite number');
  }
  if (typeof amount !== 'number' && typeof amount !== 'string') {
    throw new Error('Amount must be a positive finite number');
  }
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error('Amount must be greater than 0');
  }
  const paise = Math.round(num * 100);
  if (!Number.isSafeInteger(paise) || paise <= 0) {
    throw new Error('Amount is invalid in paise');
  }
  return paise;
}

/**
 * Converts integer paise to a 2-decimal rupee number.
 */
export function fromPaise(paise) {
  const num = typeof paise === 'bigint' ? Number(paise) : Number(paise);
  if (!Number.isFinite(num)) {
    throw new Error('Paise must be a finite number');
  }
  return Number((num / 100).toFixed(2));
}

function validateMemberIds(memberIds) {
  if (!Array.isArray(memberIds) || memberIds.length === 0) {
    throw new Error('At least one member is required');
  }
  const seen = new Set();
  const normalized = [];
  for (const rawId of memberIds) {
    if (typeof rawId !== 'string' || rawId.trim() === '') {
      throw new Error('Every memberId must be a non-empty string');
    }
    const id = rawId.trim();
    if (seen.has(id)) {
      throw new Error('Duplicate memberId in split participants');
    }
    seen.add(id);
    normalized.push(id);
  }
  return normalized;
}

function extractMappedValues(source, memberIds, label) {
  if (Array.isArray(source)) {
    if (source.length !== memberIds.length) {
      throw new Error(`${label} array length must match memberIds length`);
    }
    return memberIds.map((id, idx) => [id, source[idx]]);
  }
  if (source && typeof source === 'object' && !Array.isArray(source)) {
    const allowed = new Set(memberIds);
    for (const key of Object.keys(source)) {
      if (!allowed.has(key)) {
        throw new Error(`${label} contains unknown memberId: ${key}`);
      }
    }
    return memberIds.map((id) => [id, source[id] ?? 0]);
  }
  throw new Error(`${label} must be an array or object map`);
}

/**
 * Computes exact integer-paise shares summing strictly to amountPaise.
 * Returns { [memberId]: sharePaise } ordered by memberIds.
 */
export function computeSharesPaise({
  amountPaise,
  splitType,
  memberIds,
  exactSharesPaise,
  percentShares,
}) {
  const totalPaise = parsePositiveInt(amountPaise, 'amountPaise');
  const ids = validateMemberIds(memberIds);
  const shares = {};

  if (splitType === 'equal') {
    const count = ids.length;
    const base = Math.floor(totalPaise / count);
    const rem = totalPaise % count;
    for (let i = 0; i < count; i += 1) {
      shares[ids[i]] = base + (i < rem ? 1 : 0);
    }
    return shares;
  }

  if (splitType === 'exact') {
    const pairs = extractMappedValues(exactSharesPaise, ids, 'exactSharesPaise');
    let sum = 0;
    for (const [id, rawVal] of pairs) {
      const val = parseNonNegativeInt(rawVal, `exact share for ${id}`);
      shares[id] = val;
      sum += val;
    }
    if (sum !== totalPaise) {
      throw new Error(`Exact shares sum (${sum}) must equal amountPaise (${totalPaise})`);
    }
    return shares;
  }

  if (splitType === 'percent') {
    const pairs = extractMappedValues(percentShares, ids, 'percentShares');
    const percents = [];
    let percentSum = 0;
    for (const [id, rawPct] of pairs) {
      if (rawPct === null || rawPct === undefined || typeof rawPct === 'boolean') {
        throw new Error(`Invalid percent share for ${id}`);
      }
      const pct = Number(rawPct);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        throw new Error(`Percent share for ${id} must be between 0 and 100`);
      }
      percents.push({ id, pct });
      percentSum += pct;
    }
    if (percentSum <= 0 || Math.abs(percentSum - 100) > 0.05) {
      throw new Error('Percent shares must sum to 100');
    }

    const allocations = percents.map((item, index) => {
      const exactRaw = (totalPaise * item.pct) / percentSum;
      const stabilized = Math.round(exactRaw * 1e9) / 1e9;
      const floorVal = Math.floor(stabilized);
      return {
        id: item.id,
        index,
        floorVal,
        remainder: stabilized - floorVal,
      };
    });

    const allocatedSum = allocations.reduce((acc, a) => acc + a.floorVal, 0);
    const remaining = totalPaise - allocatedSum;

    const byRemainder = [...allocations].sort((a, b) => {
      if (b.remainder !== a.remainder) return b.remainder - a.remainder;
      return a.index - b.index;
    });

    for (let i = 0; i < remaining; i += 1) {
      byRemainder[i].floorVal += 1;
    }

    for (const alloc of allocations) {
      shares[alloc.id] = alloc.floorVal;
    }
    return shares;
  }

  throw new Error(`Unsupported splitType: ${String(splitType)}`);
}

function normalizeSharesEntries(rawShares) {
  if (Array.isArray(rawShares)) {
    return rawShares.map((entry) => [
      entry?.memberId ?? entry?.member_id,
      entry?.sharePaise ?? entry?.share_paise ?? entry?.amountPaise ?? entry?.amount_paise,
    ]);
  }
  if (rawShares && typeof rawShares === 'object') {
    return Object.entries(rawShares);
  }
  throw new Error('Invalid expense shares');
}

/**
 * Computes net paise balance per member across all group expenses and settlements.
 * Positive netPaise => owed to member; negative netPaise => member owes group.
 * Asserts zero-sum conservation (sum of netPaise === 0).
 */
export function computeGroupBalances({ members = [], expenses = [], settlements = [] } = {}) {
  const memberList = [];
  const netByMember = new Map();

  for (const m of members) {
    const memberId = m?.memberId ?? m?.id;
    if (typeof memberId !== 'string' || memberId.trim() === '') {
      throw new Error('Each member must have a valid id');
    }
    if (netByMember.has(memberId)) {
      throw new Error(`Duplicate member id: ${memberId}`);
    }
    netByMember.set(memberId, 0);
    memberList.push({
      memberId,
      displayName: m?.displayName ?? m?.display_name ?? '',
      upiId: m?.upiId ?? m?.upi_id ?? null,
      userId: m?.userId ?? m?.user_id ?? null,
    });
  }

  for (const exp of expenses) {
    const paidBy = exp?.paidByMemberId ?? exp?.paid_by_member_id;
    if (!netByMember.has(paidBy)) {
      throw new Error(`Expense payer ${String(paidBy)} is not a group member`);
    }
    const amountPaise = parsePositiveInt(
      exp?.amountPaise ?? exp?.amount_paise,
      'expense amountPaise',
    );
    netByMember.set(paidBy, netByMember.get(paidBy) + amountPaise);

    const shareEntries = normalizeSharesEntries(exp?.shares ?? exp?.sharesJson ?? exp?.shares_json);
    let shareSum = 0;
    for (const [memberId, rawShare] of shareEntries) {
      if (!netByMember.has(memberId)) {
        throw new Error(`Expense share member ${String(memberId)} is not a group member`);
      }
      const sharePaise = parseNonNegativeInt(rawShare, `share for ${memberId}`);
      netByMember.set(memberId, netByMember.get(memberId) - sharePaise);
      shareSum += sharePaise;
    }
    if (shareSum !== amountPaise) {
      throw new Error(
        `Expense shares sum (${shareSum}) does not match expense amount (${amountPaise})`,
      );
    }
  }

  for (const stl of settlements) {
    const fromId = stl?.fromMemberId ?? stl?.from_member_id;
    const toId = stl?.toMemberId ?? stl?.to_member_id;
    if (!netByMember.has(fromId) || !netByMember.has(toId)) {
      throw new Error('Settlement members must belong to the group');
    }
    if (fromId === toId) {
      throw new Error('Settlement fromMemberId and toMemberId must differ');
    }
    const amountPaise = parsePositiveInt(
      stl?.amountPaise ?? stl?.amount_paise,
      'settlement amountPaise',
    );
    netByMember.set(fromId, netByMember.get(fromId) + amountPaise);
    netByMember.set(toId, netByMember.get(toId) - amountPaise);
  }

  let totalNet = 0;
  const balances = memberList.map((m) => {
    const netPaise = netByMember.get(m.memberId) ?? 0;
    totalNet += netPaise;
    return {
      ...m,
      netPaise,
    };
  });

  if (totalNet !== 0) {
    throw new Error(`Conservation violated: group net balance sum is ${totalNet}, expected 0`);
  }

  return balances;
}

/**
 * Greedy min-cash-flow debt simplification returning minimal transfers with exact conservation.
 */
export function simplifyDebts(balances = []) {
  const creditors = [];
  const debtors = [];
  let sum = 0;

  for (const entry of balances) {
    const memberId = entry?.memberId ?? entry?.id;
    if (typeof memberId !== 'string' || memberId.trim() === '') {
      throw new Error('Each balance entry must have a valid memberId');
    }
    const netPaise = Number(entry?.netPaise);
    if (!Number.isSafeInteger(netPaise)) {
      throw new Error(`Balance netPaise for ${memberId} must be a safe integer`);
    }
    sum += netPaise;
    if (netPaise > 0) {
      creditors.push({ memberId, amount: netPaise });
    } else if (netPaise < 0) {
      debtors.push({ memberId, amount: -netPaise });
    }
  }

  if (sum !== 0) {
    throw new Error(`Conservation violated in simplifyDebts: sum is ${sum}, expected 0`);
  }

  const transfers = [];
  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));
    debtors.sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));

    const creditor = creditors[0];
    const debtor = debtors[0];
    const transfer = Math.min(creditor.amount, debtor.amount);

    if (transfer > 0) {
      transfers.push({
        fromMemberId: debtor.memberId,
        toMemberId: creditor.memberId,
        amountPaise: transfer,
      });
    }

    creditor.amount -= transfer;
    debtor.amount -= transfer;
    if (creditor.amount === 0) creditors.shift();
    if (debtor.amount === 0) debtors.shift();
  }

  return transfers;
}

/**
 * Builds a valid UPI deep-link URI: upi://pay?pa=...&pn=...&am=...&cu=INR&tn=...
 */
export function buildUpiPaymentUri({
  upiId,
  payeeUpiId,
  pa,
  payeeName,
  pn,
  amountRupees,
  amount,
  am,
  amountPaise,
  note,
  tn,
} = {}) {
  const rawPa = upiId ?? payeeUpiId ?? pa;
  const cleanPa = typeof rawPa === 'string' ? rawPa.trim() : '';
  if (!cleanPa) {
    throw new Error('upiId is required to build a UPI payment URI');
  }

  const rawAmount =
    amountRupees ?? amount ?? am ?? (amountPaise != null ? fromPaise(amountPaise) : undefined);
  const amountNum = Number(rawAmount);
  if (!Number.isFinite(amountNum) || amountNum <= 0) {
    throw new Error('amountRupees must be greater than 0');
  }

  const rawPn = payeeName ?? pn;
  const cleanPn = typeof rawPn === 'string' && rawPn.trim() ? rawPn.trim() : 'Friend';
  const rawTn = note ?? tn;
  const cleanTn =
    typeof rawTn === 'string' && rawTn.trim() ? rawTn.trim() : 'SplitMoney settlement';
  const formattedAm = amountNum.toFixed(2);

  return `upi://pay?pa=${encodeURIComponent(cleanPa)}&pn=${encodeURIComponent(cleanPn)}&am=${encodeURIComponent(formattedAm)}&cu=INR&tn=${encodeURIComponent(cleanTn)}`;
}
