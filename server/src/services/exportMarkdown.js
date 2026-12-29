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

  if (Array.isArray(data.workspace_events) && data.workspace_events.length > 0) {
    section(lines, `Workspace Events (${data.workspace_events.length})`);
    for (const evt of data.workspace_events) {
      const allDay = evt.all_day ? ' (all day)' : '';
      const notes = evt.notes ? ` — ${mdEscape(evt.notes)}` : '';
      lines.push(`- **${mdEscape(evt.event_date)}:** ${mdEscape(evt.title)}${allDay}${notes}`);
    }
  }

  if (Array.isArray(data.workspace_contacts) && data.workspace_contacts.length > 0) {
    section(lines, `Workspace Contacts (${data.workspace_contacts.length})`);
    for (const contact of data.workspace_contacts) {
      const rel = contact.relation ? ` (${mdEscape(contact.relation)})` : '';
      const parts = [
        contact.phone ? mdEscape(contact.phone) : null,
        contact.email ? mdEscape(contact.email) : null,
        contact.notes ? mdEscape(contact.notes) : null,
      ].filter(Boolean);
      const tail = parts.length > 0 ? ` — ${parts.join(' · ')}` : '';
      lines.push(`- **${mdEscape(contact.name)}**${rel}${tail}`);
    }
  }

  if (Array.isArray(data.workspace_forms) && data.workspace_forms.length > 0) {
    section(lines, `Workspace Notes & Forms (${data.workspace_forms.length})`);
    for (const form of data.workspace_forms) {
      lines.push(`### ${mdEscape(form.title)} (${mdEscape(form.category || 'note')})`);
      if (Array.isArray(form.fields) && form.fields.length > 0) {
        for (const field of form.fields) {
          lines.push(`- **${mdEscape(field.label)}:** ${mdEscape(field.value)}`);
        }
      } else if (form.fields && typeof form.fields === 'object') {
        for (const [k, v] of Object.entries(form.fields)) {
          lines.push(`- **${mdEscape(k)}:** ${mdEscape(v)}`);
        }
      }
      if (form.notes) {
        lines.push('', mdEscape(form.notes));
      }
      lines.push('');
    }
  }

  const hasTrackerConfigs =
    Array.isArray(data.year_tracker_configs) && data.year_tracker_configs.length > 0;
  const hasTrackerEntries =
    Array.isArray(data.year_tracker_entries) && data.year_tracker_entries.length > 0;
  if (hasTrackerConfigs || hasTrackerEntries) {
    section(
      lines,
      `Year Tracker (${hasTrackerEntries ? data.year_tracker_entries.length : 0} entries)`,
    );
    if (hasTrackerConfigs) {
      for (const cfg of data.year_tracker_configs) {
        lines.push(`- **${mdEscape(cfg.year)} config:** customized`);
      }
    }
    if (hasTrackerEntries) {
      for (const entry of data.year_tracker_entries) {
        const status = entry.value === 1 ? 'done' : 'cleared';
        lines.push(
          `- **${mdEscape(entry.entry_date)}:** ${mdEscape(entry.area_key)}/${mdEscape(entry.habit_key)} — ${status}`,
        );
      }
    }
  }

  if (Array.isArray(data.wardrobe_items) && data.wardrobe_items.length > 0) {
    section(lines, `Wardrobe Items (${data.wardrobe_items.length})`);
    for (const item of data.wardrobe_items) {
      const colors =
        Array.isArray(item.colors) && item.colors.length > 0
          ? ` · ${item.colors.map((c) => mdEscape(c)).join(', ')}`
          : '';
      const brand = item.brand ? ` · ${mdEscape(item.brand)}` : '';
      const wears = Number(item.wear_count) || 0;
      const price =
        item.purchase_price !== null && item.purchase_price !== undefined
          ? ` · ₹${mdEscape(item.purchase_price)}`
          : '';
      lines.push(
        `- **${mdEscape(item.name)}** (${mdEscape(item.category)})${colors}${brand}${price} — ${wears} wears`,
      );
    }
  }

  if (Array.isArray(data.wardrobe_outfits) && data.wardrobe_outfits.length > 0) {
    section(lines, `Wardrobe Outfits (${data.wardrobe_outfits.length})`);
    for (const outfit of data.wardrobe_outfits) {
      const count = Array.isArray(outfit.item_ids) ? outfit.item_ids.length : 0;
      const note = outfit.notes ? ` — ${mdEscape(outfit.notes)}` : '';
      lines.push(
        `- **${mdEscape(outfit.name)}** (${mdEscape(outfit.occasion || 'casual')}, ${count} pieces)${note}`,
      );
    }
  }

  if (Array.isArray(data.wardrobe_plans) && data.wardrobe_plans.length > 0) {
    section(lines, `Wardrobe Plans (${data.wardrobe_plans.length})`);
    for (const plan of data.wardrobe_plans) {
      const weather = plan.weather_tag ? ` (${mdEscape(plan.weather_tag)})` : '';
      const state = plan.worn ? 'worn' : 'planned';
      const count = Array.isArray(plan.item_ids) ? plan.item_ids.length : 0;
      lines.push(`- **${mdEscape(plan.plan_date)}**${weather}: ${state}, ${count} pieces`);
    }
  }

  if (Array.isArray(data.wardrobe_packing_lists) && data.wardrobe_packing_lists.length > 0) {
    section(lines, `Wardrobe Packing Lists (${data.wardrobe_packing_lists.length})`);
    for (const list of data.wardrobe_packing_lists) {
      const itemCount = Array.isArray(list.items) ? list.items.length : 0;
      lines.push(
        `- **${mdEscape(list.title)}** — ${mdEscape(list.days)} days, ${mdEscape(list.weather || 'mild')} (${itemCount} items)`,
      );
    }
  }

  if (Array.isArray(data.important_days) && data.important_days.length > 0) {
    section(lines, `Important Days (${data.important_days.length})`);
    for (const day of data.important_days) {
      const cat = day.category ? ` (${mdEscape(day.category)})` : '';
      const recur = day.recurring_yearly === false ? ' · one-time' : ' · yearly';
      const note = day.note ? ` — ${mdEscape(day.note)}` : '';
      lines.push(`- **${mdEscape(day.day_date)}:** ${mdEscape(day.title)}${cat}${recur}${note}`);
    }
  }

  lines.push('');
  return lines.join('\n');
}
