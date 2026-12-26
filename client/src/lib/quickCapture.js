const TRAVEL_RE =
  /\b(auto|cab|uber|ola|rapido|bus|train|metro|flight|fuel|petrol|diesel|toll|parking|ride|taxi)\b/i;
const FOOD_RE =
  /\b(food|chai|tea|coffee|lunch|dinner|breakfast|snack|meal|zomato|swiggy|cafe|restaurant|biryani|pizza|burger|grocery|groceries|milk|fruit)\b/i;
const BILLS_RE =
  /\b(bill|bills|rent|wifi|internet|broadband|recharge|mobile|electricity|power|water|gas|emi|subscription|netflix|spotify)\b/i;
const SHOPPING_RE =
  /\b(shop|shopping|amazon|flipkart|myntra|clothes|shirt|shoes|bag|book|gift|skincare)\b/i;

export function guessExpenseCategory(text) {
  const s = String(text || '');
  if (TRAVEL_RE.test(s)) return 'Travel';
  if (FOOD_RE.test(s)) return 'Food';
  if (BILLS_RE.test(s)) return 'Bills';
  if (SHOPPING_RE.test(s)) return 'Shopping';
  return 'Other';
}

/**
 * Parses compact Quick Capture shorthand:
 * - t: <task title>
 * - e: <amount> [description]  (or e: <description> <amount>)
 * - ick: <title> [-> <counter-goal>]
 * - d: <diary note>
 */
export function parseQuickCapture(rawInput, todayDate) {
  const raw = String(rawInput || '').trim();
  if (!raw) {
    return { error: 'Type t:, e:, ick:, or d: followed by your note.' };
  }

  const match = raw.match(/^(t|e|ick|d)\s*:\s*(.*)$/i);
  if (!match) {
    return { error: 'Start with t: (task), e: (expense), ick: (ick), or d: (diary).' };
  }

  const prefix = match[1].toLowerCase();
  const body = match[2].trim();
  if (!body) {
    return { error: `Add text after "${prefix}:".` };
  }

  if (prefix === 't') {
    if (body.length > 160) {
      return { error: 'Task title must be 160 characters or fewer.' };
    }
    return {
      kind: 'task',
      label: 'Task',
      route: '/tasks',
      payload: {
        title: body,
        task_date: todayDate,
        on_board: false,
      },
    };
  }

  if (prefix === 'e') {
    const amountFirst = body.match(/^₹?\s*(\d+(?:\.\d{1,2})?)\s+(.+)$/);
    const amountLast = !amountFirst ? body.match(/^(.+?)\s+₹?\s*(\d+(?:\.\d{1,2})?)$/) : null;
    if (!amountFirst && !amountLast) {
      return { error: 'Use e: <amount> <label>, e.g., e: 180 auto.' };
    }

    const rawAmount = amountFirst ? amountFirst[1] : amountLast[2];
    const title = (amountFirst ? amountFirst[2] : amountLast[1]).trim();
    const amount = Number(rawAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return { error: 'Expense amount must be greater than 0.' };
    }
    if (!title || title.length > 160) {
      return { error: 'Expense label must be 1 to 160 characters.' };
    }

    return {
      kind: 'expense',
      label: 'Expense',
      route: '/money',
      payload: {
        title,
        amount,
        category: guessExpenseCategory(title),
        spent_on: todayDate,
      },
    };
  }

  if (prefix === 'ick') {
    const parts = body.split(/\s*->\s*/);
    const title = (parts[0] || '').trim();
    const counterGoal = (parts[1] || '').trim() || 'Pause and choose a calmer habit';
    if (!title || title.length > 160) {
      return { error: 'Ick title must be 1 to 160 characters.' };
    }
    return {
      kind: 'ick',
      label: 'Ick',
      route: '/icks',
      payload: {
        title,
        counter_goal: counterGoal.slice(0, 200),
      },
    };
  }

  // prefix === 'd'
  const firstLine = body.split(/\r?\n/)[0].trim();
  const title = firstLine.length > 60 ? `${firstLine.slice(0, 57)}...` : firstLine;
  return {
    kind: 'diary',
    label: 'Diary note',
    route: '/diary',
    payload: {
      entry_date: todayDate,
      title,
      content: body,
      template_type: 'blank',
    },
  };
}
