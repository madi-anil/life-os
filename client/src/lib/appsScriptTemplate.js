/**
 * Generates a ready-to-paste Google Apps Script (Code.gs) for B4:
 * Runs at 6:00 AM inside EACH user's own Google account / Drive —
 * zero hardcoded API keys and zero load on the Render Free Tier server.
 */
export function buildMorningBriefAppsScript({
  includeCalendar = true,
  includeTasks = true,
  hour = 6,
  recipientEmail = '',
} = {}) {
  const safeHour = Math.max(0, Math.min(23, Math.trunc(Number(hour) || 6)));
  const calBlock = includeCalendar
    ? `  // 1. Read today's Google Calendar events (next 24 hours)
  const start = new Date();
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  const events = CalendarApp.getDefaultCalendar().getEvents(start, end);
  summaryLines.push('<h3>Today\\'s Calendar (' + events.length + ')</h3>');
  if (events.length === 0) {
    summaryLines.push('<p>No scheduled events today — calm open day.</p>');
  } else {
    summaryLines.push('<ul>' + events.map(function (ev) {
      return '<li>' + escapeHtml(ev.getTitle()) + '</li>';
    }).join('') + '</ul>');
  }`
    : `  // Calendar source disabled by user preference.`;

  const tasksBlock = includeTasks
    ? `  // 2. Read open Google Tasks (enable Advanced Service "Tasks" in Apps Script first)
  try {
    const taskResp = Tasks.Tasks.list('@default', { showCompleted: false, maxResults: 10 });
    const items = taskResp.items || [];
    summaryLines.push('<h3>Open Google Tasks (' + items.length + ')</h3>');
    if (items.length > 0) {
      summaryLines.push('<ul>' + items.map(function (t) {
        return '<li>' + escapeHtml(t.title || 'Untitled task') + '</li>';
      }).join('') + '</ul>');
    } else {
      summaryLines.push('<p>All clear — no open tasks.</p>');
    }
  } catch (err) {
    summaryLines.push('<p><em>Enable the Tasks service in Apps Script to include open tasks.</em></p>');
  }`
    : `  // Tasks source disabled by user preference.`;

  const targetExpr = recipientEmail.trim()
    ? JSON.stringify(recipientEmail.trim())
    : 'Session.getActiveUser().getEmail()';

  return `/**
 * 2027 Life-OS — Personal 6:00 AM Morning Brief (B4)
 * Runs entirely inside YOUR Google account (free tier, zero Render server load).
 *
 * One-time setup:
 * 1. Go to https://script.google.com -> New project -> paste this file as Code.gs.
 * 2. Optional: store your own free GEMINI_API_KEY in Project Settings -> Script Properties
 *    (never hardcode secrets here).
 * 3. Run installMorningBriefTrigger() once and approve permissions.
 */

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function sendMorningBrief() {
  const todayStr = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  const summaryLines = ['<h2>2027 Life-OS Morning Brief · ' + todayStr + '</h2>'];

${calBlock}

${tasksBlock}

  summaryLines.push(
    '<p style="color:#666;font-size:12px;">Generated privately inside your Google account. ' +
    'Private Diary, Money, and Icks stay encrypted in Life-OS.</p>'
  );

  const recipient = ${targetExpr};
  MailApp.sendEmail({
    to: recipient,
    subject: 'Life-OS Morning Brief — ' + todayStr,
    htmlBody: summaryLines.join('\\n'),
  });
}

function installMorningBriefTrigger() {
  const existing = ScriptApp.getProjectTriggers();
  for (let i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction() === 'sendMorningBrief') {
      ScriptApp.deleteTrigger(existing[i]);
    }
  }
  ScriptApp.newTrigger('sendMorningBrief')
    .timeBased()
    .everyDays(1)
    .atHour(${safeHour})
    .create();
}
`;
}
