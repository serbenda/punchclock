// Monthly view of one worker: days, shifts, absences, totals, the printable
// summary, its receipt, and the form to propose a correction.

import { t } from '../i18n.js';
import { addDays, escapeHtml, formatDateTime, formatDayLabel, formatHm, formatTime, monthKey, toInputValue } from '../format.js';
import { PUNCH_TYPES, monthSummary } from '../timesheet.js';
import { KINDS } from '../corrections.js';
import { ROLES, canPropose, isReadOnly } from '../roles.js';
import { monthNav } from './common.js';

export function myMonthView(ctx) {
  return monthBlock(ctx, ctx.ui.user.id);
}

export function staffView(ctx) {
  const { ui, data } = ctx;
  const staff = [...data.byWorker.values()].map((x) => x.worker);
  const selected = ui.staffWorkerId ?? staff[0]?.id;
  return `
    ${isReadOnly(ui.user) ? `<p class="muted">${t('readOnly')}</p>` : ''}
    <div class="segmented" role="group" aria-label="${t('worker')}">
      ${staff.map((w) => `
        <button data-action="pick-staff" data-id="${w.id}" class="${w.id === selected ? 'active' : ''}" aria-pressed="${w.id === selected}">
          ${escapeHtml(w.name)}
        </button>`).join('')}
    </div>
    ${selected ? monthBlock(ctx, selected) : ''}`;
}

export function scheduleLabel(worker) {
  return worker.schedule === 'part'
    ? t('schedule_part', { hours: worker.weeklyHours, pct: Math.round((worker.weeklyHours / 40) * 100) })
    : t('schedule_full', { hours: worker.weeklyHours });
}

function monthBlock(ctx, workerId) {
  const { ui, data, store, receipt } = ctx;
  const { worker, shifts } = data.byWorker.get(workerId);
  const summary = monthSummary(worker, shifts, ui.month, store.absences());
  const extraLabel = t(summary.extraKind);

  const rows = summary.days.map((day) => `
    <tr class="${day.absence ? 'is-absence' : ''}">
      <th scope="row">${escapeHtml(formatDayLabel(day.dayKey))}</th>
      <td>
        ${day.absence ? `<span class="absence-tag">${t(`absence_${day.absence}`)}</span>` : ''}
        ${day.shifts.map((s) => `
          <span class="segment ${s.corrected ? 'is-corrected' : ''}">
            ${formatTime(s.start)}–${s.end ? formatTime(s.end) : (s.live ? '…' : t('open'))}
          </span>`).join('')}
      </td>
      <td class="num">${formatHm(day.breakMs)}</td>
      <td class="num">${formatHm(day.workedMs)}</td>
      <td class="num">${formatHm(day.ordinaryMs)}</td>
      <td class="num ${day.extraMs ? 'has-extra' : ''}">${formatHm(day.extraMs)}</td>
    </tr>`).join('');

  const absenceTotals = Object.entries(summary.totals.absenceDays)
    .map(([kind, n]) => t('absenceDays', { kind: t(`absence_${kind}`), count: n })).join(' · ');

  return `
    <section class="month">
      <div class="month-head">
        <div>
          <h2>${escapeHtml(worker.name)}</h2>
          <p class="muted">${escapeHtml(scheduleLabel(worker))}</p>
        </div>
        ${monthNav(ui)}
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr>
            <th scope="col">${t('day')}</th><th scope="col">${t('segments')}</th><th scope="col" class="num">${t('breaks')}</th>
            <th scope="col" class="num">${t('worked')}</th><th scope="col" class="num">${t('ordinary')}</th><th scope="col" class="num">${escapeHtml(extraLabel)}</th>
          </tr></thead>
          <tbody>${rows || `<tr><td colspan="6" class="muted">${t('noShiftsMonth')}</td></tr>`}</tbody>
          <tfoot><tr>
            <th scope="row" colspan="2">${t('total')}</th><td class="num">${formatHm(summary.totals.breakMs)}</td>
            <td class="num">${formatHm(summary.totals.workedMs)}</td><td class="num">${formatHm(summary.totals.ordinaryMs)}</td>
            <td class="num">${formatHm(summary.totals.extraMs)}</td>
          </tr></tfoot>
        </table>
      </div>
      ${absenceTotals ? `<p class="muted">${escapeHtml(absenceTotals)}</p>` : ''}
      <div class="row-actions">
        <button class="secondary" data-action="print" data-id="${worker.id}">${t('printSummary')}</button>
        ${ui.user.id === worker.id ? `<button class="secondary" data-action="csv-mine">${t('exportMine')}</button>` : ''}
        ${receiptBlock(ui, worker, receipt)}
      </div>
    </section>
    ${canPropose(ui.user, worker.id) ? proposeForm(ctx, worker.id) : ''}`;
}

/** Receipt of the monthly summary: only for finished months. */
function receiptBlock(ui, worker, receipt) {
  if (!receipt || ui.month >= monthKey(new Date())) return '';
  if (receipt.status === 'acknowledged') {
    return `<span class="receipt ok">${t('receiptDone', { date: formatDateTime(receipt.at) })}</span>`;
  }
  const changed = receipt.status === 'changed' ? `<span class="receipt changed">${t('receiptChanged')}</span>` : '';
  if (ui.user.id === worker.id) {
    return `${changed}<button class="primary" data-action="acknowledge" data-id="${worker.id}">${t('acknowledge')}</button>`;
  }
  return changed || `<span class="receipt pending">${t('receiptPending')}</span>`;
}

function proposeForm({ ui, data, store }, workerId) {
  // From the warnings tab, "propose the clock-out" opens this form ready for a missing clock-out.
  const draft = ui.proposeDraft?.workerId === workerId ? ui.proposeDraft : null;
  const firstKind = draft?.kind ?? Object.values(KINDS)[0];
  const since = addDays(data.now, -31);
  const raw = store.punches().filter((p) => p.workerId === workerId && new Date(p.at) >= since).reverse();
  const effectiveById = new Map(data.effective.map((p) => [p.id, p]));
  const options = raw.map((p) => {
    const current = effectiveById.get(p.id);
    const label = current
      ? `${formatDateTime(current.at)} · ${t(`type_${p.type}`)}${current.status !== 'original' ? ` (${t('corrected')})` : ''}`
      : `${formatDateTime(p.at)} · ${t(`type_${p.type}`)} (${t('removed')})`;
    return `<option value="${p.id}" ${current ? '' : 'disabled'}>${escapeHtml(label)}</option>`;
  }).join('');

  return `
    <section class="propose" id="propose">
      <h2>${t('proposeCorrection')}</h2>
      <form data-form="propose" data-worker="${workerId}" novalidate>
        <fieldset class="kinds">
          <legend>${t('kind')}</legend>
          ${Object.values(KINDS).map((k) => `
            <label><input type="radio" name="kind" value="${k}" ${k === firstKind ? 'checked' : ''}> ${t(`kind_${k}`)}</label>`).join('')}
        </fieldset>
        <label class="field" data-show="amend void">
          <span>${t('pickPunch')}</span>
          ${options ? `<select name="target"><option value="">—</option>${options}</select>` : `<span class="muted">${t('noPunchesToCorrect')}</span>`}
        </label>
        <label class="field" data-show="add">
          <span>${t('punchType')}</span>
          <select name="punchType">
            ${Object.values(PUNCH_TYPES).map((type) => `<option value="${type}" ${draft?.punchType === type ? 'selected' : ''}>${t(`type_${type}`)}</option>`).join('')}
          </select>
        </label>
        <label class="field" data-show="amend add">
          <span>${t('newTime')}</span>
          <input type="datetime-local" name="at" max="${toInputValue(data.now)}" ${draft?.after ? `min="${toInputValue(new Date(draft.after))}"` : ''}>
        </label>
        <label class="field">
          <span>${t('reason')}</span>
          <textarea name="reason" rows="2" placeholder="${t('reasonPlaceholder')}">${draft?.reason ? escapeHtml(draft.reason) : ''}</textarea>
          ${ui.user.role === ROLES.MANAGER ? `<small class="muted">${t('incidentHint')}</small>` : ''}
        </label>
        ${ui.formError ? `<p class="error" role="alert">${escapeHtml(ui.formError)}</p>` : ''}
        <button type="submit" class="primary">${t('sendProposal')}</button>
      </form>
    </section>`;
}
