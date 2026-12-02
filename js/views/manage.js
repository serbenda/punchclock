// Manager and inspectorate screens: who is working now, warnings, absences,
// export and integrity, inspectorate access, the access log, and settings.

import { t } from '../i18n.js';
import { DAY, dayKey, escapeHtml, formatDate, formatDateTime, formatDayLabel, formatDuration, formatTime } from '../format.js';
import { ABSENCE_KINDS, activeAbsences, findWarnings } from '../timesheet.js';
import { canExport, canPropose, canSeeAccessLog, canVerify } from '../roles.js';
import { monthNav, stateText } from './common.js';
import { nameOf } from './corrections.js';

export function nowView({ data }) {
  const rows = [...data.byWorker.values()].map(({ worker, status }) => `
    <li class="now-row">
      <span class="now-name">${escapeHtml(worker.name)}</span>
      <span class="state state-${status.state}">${stateText(status)}</span>
    </li>`).join('');
  return `<h2>${t('nowTitle')}</h2><ul class="now-list">${rows}</ul>`;
}

export function warningsView({ ui, data, store }) {
  const since = new Date(data.now.getTime() - 31 * DAY);
  const absences = store.absences();
  const warnings = [...data.byWorker.values()]
    .flatMap(({ worker, shifts, anomalies }) => findWarnings(worker, shifts, anomalies, { since, now: data.now, absences }))
    .sort((a, b) => new Date(b.at) - new Date(a.at));

  const text = (w) => t(`warn_${w.type}`, {
    duration: formatDuration(w.durationMs ?? 0), date: formatDate(w.at), time: formatTime(w.at),
    detail: w.detail, kind: w.kind ? t(`absence_${w.kind}`) : '',
  });

  return `
    <h2>${t('warningsTitle')}</h2>
    <p class="muted">${t('warningsHint')}</p>
    ${warnings.length ? `<ul class="warnings">
      ${warnings.map((w) => `
        <li class="warning warn-${w.type}">
          <span class="warning-when">${escapeHtml(formatDayLabel(dayKey(w.at)))}</span>
          <span class="warning-who">${escapeHtml(nameOf(store, w.workerId))}</span>
          <span>${escapeHtml(text(w))}</span>
          ${w.type === 'openShift' && canPropose(ui.user, w.workerId)
            ? `<button class="secondary small" data-action="fix-open-shift" data-id="${w.workerId}" data-at="${new Date(w.at).toISOString()}">${t('fixOpenShift')}</button>`
            : ''}
        </li>`).join('')}
    </ul>` : `<p class="muted">${t('noWarnings')}</p>`}`;
}

export function absencesView({ ui, data, store }) {
  const staff = [...data.byWorker.values()].map((x) => x.worker);
  const active = activeAbsences(store.absences()).sort((a, b) => b.fromDate.localeCompare(a.fromDate));
  const today = dayKey(data.now);

  return `
    <h2>${t('absencesTitle')}</h2>
    <p class="muted">${t('absencesHint')}</p>
    <form data-form="absence" class="absence-form" novalidate>
      <label class="field"><span>${t('worker')}</span>
        <select name="workerId">${staff.map((w) => `<option value="${w.id}">${escapeHtml(w.name)}</option>`).join('')}</select></label>
      <label class="field"><span>${t('absenceKind')}</span>
        <select name="kind">${ABSENCE_KINDS.map((k) => `<option value="${k}">${t(`absence_${k}`)}</option>`).join('')}</select></label>
      <div class="field-row">
        <label class="field"><span>${t('fromDate')}</span><input type="date" name="fromDate" value="${today}"></label>
        <label class="field"><span>${t('toDate')}</span><input type="date" name="toDate" value="${today}"></label>
      </div>
      <label class="field"><span>${t('noteOptional')}</span><input name="note" maxlength="200"></label>
      ${ui.formError ? `<p class="error" role="alert">${escapeHtml(ui.formError)}</p>` : ''}
      <button type="submit" class="primary">${t('addAbsence')}</button>
    </form>
    <h2>${t('absencesList')}</h2>
    ${active.length ? `<ul class="absences">
      ${active.map((a) => `
        <li>
          <span class="absence-who">${escapeHtml(nameOf(store, a.workerId))}</span>
          <span class="absence-tag">${t(`absence_${a.kind}`)}</span>
          <span>${formatDate(a.fromDate + 'T12:00')}${a.toDate !== a.fromDate ? ` – ${formatDate(a.toDate + 'T12:00')}` : ''}</span>
          ${a.note ? `<span class="muted">${escapeHtml(a.note)}</span>` : ''}
          <button class="link" data-action="cancel-absence" data-id="${a.id}">${t('cancelAbsence')}</button>
        </li>`).join('')}
    </ul>` : `<p class="muted">${t('noAbsences')}</p>`}`;
}

export function exportView({ ui, store, data }) {
  const result = ui.verifyResult;
  let verifyText = '';
  if (result) {
    const broken = !result.punches.ok ? ['punches', result.punches] : !result.corrections.ok ? ['corrections', result.corrections] : null;
    verifyText = broken
      ? `<p class="flash error" role="alert">${t('verifyBroken', { seq: broken[1].brokenAt, ledger: t(`ledger_${broken[0]}`) })}</p>`
      : `<p class="flash ok" role="status">${t('verifyOk', { punches: result.punches.checked, actions: result.corrections.checked })}</p>`;
  }
  return `
    <h2>${t('exportTitle')}</h2>
    ${monthNav(ui)}
    <p class="muted">${t('exportHint')}</p>
    ${canExport(ui.user) ? `
      <div class="row-actions stacked">
        <button class="secondary" data-action="csv-punches">${t('exportPunches')}</button>
        <button class="secondary" data-action="csv-corrections">${t('exportCorrections')}</button>
        <button class="secondary" data-action="csv-payroll">${t('exportPayroll')}</button>
        <button class="secondary" data-action="print-all">${t('printAll')}</button>
      </div>` : ''}
    ${canVerify(ui.user) ? `
      <h2>${t('verify')}</h2>
      <p class="muted">${t('verifyHint')}</p>
      <button class="primary" data-action="verify">${t('verify')}</button>
      ${verifyText}` : ''}
    ${ui.user.role === 'manager' ? inspectorAccess(store, data) : ''}
    ${canSeeAccessLog(ui.user) ? accessLogBlock(store) : ''}`;
}

function inspectorAccess(store, data) {
  const inspectors = store.workers.filter((w) => w.role === 'inspector');
  if (!inspectors.length) return '';
  return `
    <h2>${t('inspectorAccessTitle')}</h2>
    <p class="muted">${t('inspectorAccessHint')}</p>
    <ul class="access-list">
      ${inspectors.map((w) => {
        const open = w.accessUntil && new Date(w.accessUntil) > data.now;
        return `
          <li>
            <span class="absence-who">${escapeHtml(w.name)}</span>
            <span class="${open ? 'receipt ok' : 'muted'}">${open ? t('accessUntil', { date: formatDateTime(w.accessUntil) }) : t('accessClosed')}</span>
            <button class="secondary small" data-action="inspector-access" data-id="${w.id}" data-days="7">${t('grant7days')}</button>
            ${open ? `<button class="link" data-action="inspector-access" data-id="${w.id}" data-days="0">${t('revokeAccess')}</button>` : ''}
          </li>`;
      }).join('')}
    </ul>`;
}

function accessLogBlock(store) {
  const log = store.accessLog().slice(0, 30);
  return `
    <h2>${t('accessLogTitle')}</h2>
    <p class="muted">${t('accessLogHint')}</p>
    ${log.length ? `<ul class="log">
      ${log.map((e) => `
        <li><span class="warning-when">${formatDateTime(e.at)}</span>
          <span class="warning-who">${escapeHtml(nameOf(store, e.workerId))}</span>
          <span>${t(`log_${e.action}`)}</span></li>`).join('')}
    </ul>` : `<p class="muted">${t('noLog')}</p>`}`;
}

export function settingsView({ ui, store }) {
  const mfa = ui.mfaEnroll;
  return `
    <h2>${t('pinTitle')}</h2>
    <p class="muted">${t('pinHint')}</p>
    <form data-form="pin" class="pin-form" novalidate>
      <label class="field"><span>${t('newPin')}</span>
        <input type="password" name="pin" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" autocomplete="new-password"></label>
      <label class="field"><span>${t('repeatPin')}</span>
        <input type="password" name="pin2" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" autocomplete="new-password"></label>
      ${ui.formError ? `<p class="error" role="alert">${escapeHtml(ui.formError)}</p>` : ''}
      <button type="submit" class="primary">${t('savePin')}</button>
    </form>
    ${ui.user.role === 'manager' && store.mode === 'supabase' ? `
      <h2>${t('mfaSetupTitle')}</h2>
      <p class="muted">${t('mfaSetupHint')}</p>
      ${ui.hasMfa ? `<p class="receipt ok">${t('mfaOn')}</p>` : mfa ? `
        <div class="qr-image small">${mfa.qrSvg.startsWith('data:') ? `<img alt="${t('mfaSetupTitle')}" src="${escapeHtml(mfa.qrSvg)}">` : mfa.qrSvg}</div>
        <p class="muted">${t('mfaSecret')}: <code>${escapeHtml(mfa.secret)}</code></p>
        <form data-form="mfa-enroll" novalidate>
          <label class="field"><span>${t('mfaCode')}</span>
            <input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></label>
          <button type="submit" class="primary">${t('mfaVerify')}</button>
        </form>` : `<button class="primary" data-action="mfa-start">${t('mfaStart')}</button>`}` : ''}
    ${store.mode === 'supabase' ? `
      <h2>${t('sessionsTitle')}</h2>
      <p class="muted">${t('sessionsHint')}</p>
      <button class="secondary" data-action="logout-everywhere">${t('logoutEverywhere')}</button>` : ''}`;
}
