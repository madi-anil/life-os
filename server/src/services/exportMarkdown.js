function mdEscape(value) {
  return String(value ?? '').replace(/\r\n/g, '\n');
}

function section(lines, heading) {
  lines.push('', `## ${heading}`, '');
}

/**
 * Formats a user's personal /api/me/export payload as clean readable Markdown.
 */
export function formatExportMarkdown(data) {
  const lines = [];
  const profile = data.profile || {};

  lines.push('# 2027 Life-OS Personal Export');
  lines.push('');
  lines.push(`- **Exported at:** ${mdEscape(data.exported_at)}`);
  lines.push(`- **Timezone:** ${mdEscape(data.timezone)}`);
  if (profile.name || profile.username) {
    lines.push(
      `- **Account:** ${mdEscape(profile.name || '')} (@${mdEscape(profile.username || '')})`,
    );
  }

  section(lines, `Diary Entries (${data.diary_entries?.length || 0})`);
  if (!data.diary_entries || data.diary_entries.length === 0) {
    lines.push('_No diary entries._');
  } else {
    for (const entry of data.diary_entries) {
      const mood = entry.mood_emoji ? ` ${entry.mood_emoji}` : '';
      lines.push(
        `### ${mdEscape(entry.entry_date)} — ${mdEscape(entry.title || 'Untitled')}${mood}`,
      );
      if (Array.isArray(entry.tags) && entry.tags.length > 0) {
        lines.push(`Tags: ${entry.tags.map((t) => `#${mdEscape(t)}`).join(' ')}`);
      }
      if (entry.content) {
        lines.push('', mdEscape(entry.content));
      }
      lines.push('');
    }
  }

  section(lines, `Goals (${data.goals?.length || 0})`);
  if (!data.goals || data.goals.length === 0) {
    lines.push('_No goals._');
  } else {
    for (const goal of data.goals) {
      lines.push(`- **${mdEscape(goal.title)}** (${mdEscape(goal.color_token)})`);
    }
  }

  section(lines, `Habits (${data.habits?.length || 0})`);
  if (!data.habits || data.habits.length === 0) {
    lines.push('_No habits._');
  } else {
    for (const habit of data.habits) {
      const state = habit.is_active ? 'active' : 'archived';
      lines.push(`- **${mdEscape(habit.title)}** — ${habit.target_per_week} days/week (${state})`);
    }
  }

  section(lines, `Tasks (${data.tasks?.length || 0})`);
  if (!data.tasks || data.tasks.length === 0) {
    lines.push('_No tasks._');
  } else {
    for (const task of data.tasks) {
      const mark = task.status === 'DONE' ? 'x' : ' ';
      const when = task.task_date ? ` (${mdEscape(task.task_date)})` : '';
      lines.push(`- [${mark}] ${mdEscape(task.title)} — ${mdEscape(task.status)}${when}`);
    }
  }

  section(lines, `Ick List (${data.icks?.length || 0})`);
  if (!data.icks || data.icks.length === 0) {
    lines.push('_No icks._');
  } else {
    for (const ick of data.icks) {
      lines.push(`- **${mdEscape(ick.title)}** → ${mdEscape(ick.counter_goal)}`);
    }
  }

  section(lines, `Daily Logs (${data.daily_logs?.length || 0})`);
  if (!data.daily_logs || data.daily_logs.length === 0) {
    lines.push('_No daily logs._');
  } else {
    for (const log of data.daily_logs) {
      const parts = [
        `Water: ${log.water_count}`,
        `Focus: ${log.focus_minutes}m`,
        log.mood_pixel ? `Mood: ${mdEscape(log.mood_pixel)}` : null,
        log.bath_done ? 'Bath: done' : null,
      ].filter(Boolean);
      const note = log.reflection_note ? ` — "${mdEscape(log.reflection_note)}"` : '';
      lines.push(`- **${mdEscape(log.log_date)}:** ${parts.join(' · ')}${note}`);
    }
  }

  section(lines, `Expenses (${data.expenses?.length || 0})`);
  if (!data.expenses || data.expenses.length === 0) {
    lines.push('_No expenses._');
  } else {
    for (const exp of data.expenses) {
      lines.push(
        `- **${mdEscape(exp.spent_on)}:** ${mdEscape(exp.title)} — ₹${mdEscape(exp.amount)} (${mdEscape(exp.category)})`,
      );
    }
  }

  section(lines, `Budgets (${data.budgets?.length || 0})`);
  if (!data.budgets || data.budgets.length === 0) {
    lines.push('_No budgets._');
  } else {
    for (const b of data.budgets) {
      lines.push(
        `- **${mdEscape(b.category)}** (${mdEscape(b.bucket)}): ₹${mdEscape(b.monthly_limit)}/month`,
      );
    }
  }

  section(lines, `Vision Boards (${data.vision_multi_boards?.length || 0})`);
  if (!data.vision_multi_boards || data.vision_multi_boards.length === 0) {
    lines.push('_No multi-board vision studios yet._');
  } else {
    for (const board of data.vision_multi_boards) {
      lines.push(`### ${mdEscape(board.title)} (${mdEscape(board.template_id)})`);
      if (board.anchor_quote) lines.push(`> ${mdEscape(board.anchor_quote)}`);
      if (board.north_star?.sceneTitle) {
        lines.push(`- **North Star:** ${mdEscape(board.north_star.sceneTitle)}`);
      }
      if (board.style_line) lines.push(`- **Style line:** ${mdEscape(board.style_line)}`);
      if (board.master_image_prompt) {
        lines.push('', '```text', mdEscape(board.master_image_prompt), '```');
      }
      lines.push('');
    }
  }

  lines.push('');
  return lines.join('\n');
}
