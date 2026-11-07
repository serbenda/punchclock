// Clocking in on one's own device, with reminders of what needs attention.

import { t } from '../i18n.js';
import { dayKey, escapeHtml, formatDate, formatDuration, formatLongDate, formatTime } from '../format.js';
import { allowedPunches } from '../timesheet.js';
import { canEnforce, canRespond } from '../corrections.js';
import { queuedPunches } from '../offline.js';
import { stateText } from './common.js';

export function punchView({ ui, data }) {
  const { shifts, status } = data.byWorker.get(ui.user.id);
  const actions = allowedPunches(status.state);
  const today = dayKey(data.now);
  // Punches of the shifts that belong to today, so last night's closing after
  // midnight stays with yesterday, as in the monthly totals.
  const todayShifts = shifts.filter((s) => s.dayKey === today);
  const todayPunches = todayShifts.flatMap((s) => s.punches);
  const workedToday = todayShifts.reduce((sum, s) => sum + s.workedMs, 0);
  const withCode = Boolean(ui.qrCode);

  return `
    ${reminders({ ui, data, shifts })}
    <section class="punch">
      <div class="stamp-clock" data-live-clock>${formatTime(data.now)}</div>
      <p class="stamp-date">${escapeHtml(formatLongDate(data.now))}</p>
      ${withCode ? `<p class="code-note">${t('qrPunchNote')}</p>` : ''}
      <p class="state state-${status.state}">${stateText(status)}</p>
      <div class="punch-actions">
        ${actions.map((type, i) => `
          <button class="punch-button punch-${type}" data-action="${withCode ? 'punch-code' : 'punch'}" data-type="${type}" ${i === 0 ? 'data-autofocus' : ''}>
            ${t(`type_${type}`)}
          </button>`).join('')}
      </div>
    </section>
    <section class="today">
      <h2>${t('today')}</h2>
      ${todayPunches.length ? `
        <ol class="card-stamps">
          ${todayPunches.map((p) => `
            <li class="card-stamp stamp-${p.type}">
              <span class="card-time">${formatTime(p.at)}</span>
              <span class="card-type">${t(`type_${p.type}`)}${p.status !== 'original' ? ` · ${t('corrected')}` : ''}${p.via && p.via !== 'app' ? ` · ${t(`via_${p.via}`)}` : ''}</span>
            </li>`).join('')}
        </ol>
        <p class="muted">${t('workedToday', { duration: formatDuration(workedToday) })}</p>` : `<p class="muted">${t('noPunchesToday')}</p>`}
    </section>`;
}

/** Things that need the person's attention, each with a way to act on it. */
function reminders({ ui, data, shifts }) {
  const items = [];
  const waiting = data.corrections.filter((c) => canRespond(c, ui.user) || canEnforce(c, ui.user)).length;
  if (waiting) items.push({ text: t('remindCorrections', { count: waiting }), action: 'tab', tab: 'corrections', label: t('tab_corrections') });

  const stale = shifts.find((s) => s.open && !s.live);
  if (stale) {
    items.push({
      text: t('remindOpenShift', { date: formatDate(stale.start), time: formatTime(stale.start) }),
      action: 'tab', tab: ui.user.role === 'manager' ? 'staff' : 'month', label: t('proposeCorrection'),
    });
  }

  const queued = queuedPunches(ui.user.id).length;
  if (queued) items.push({ text: t('remindQueued', { count: queued }) });

  if (ui.hasPin === false) items.push({ text: t('remindPin'), action: 'tab', tab: 'settings', label: t('tab_settings') });

  if (!items.length) return '';
  return `
    <ul class="reminders" aria-label="${t('reminders')}">
      ${items.map((r) => `
        <li>
          <span>${escapeHtml(r.text)}</span>
          ${r.action ? `<button class="secondary small" data-action="${r.action}" data-tab="${r.tab}">${escapeHtml(r.label)}</button>` : ''}
        </li>`).join('')}
    </ul>`;
}
