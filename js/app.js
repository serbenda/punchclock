// UI controller. Renders plain HTML strings into #app and reacts to clicks
// through data-action attributes. No framework, no build step: it runs as-is
// on GitHub Pages.

import { LANGUAGES, getLang, setLang, t } from './i18n.js';
import {
  DAY, addDays, dayKey, escapeHtml, formatDate, formatDateTime, formatDayLabel, formatDuration, formatHm,
  formatLongDate, formatMonthLabel, formatTime, monthKey, toInputValue,
} from './format.js';
import { DemoStore } from './store.js';
import { PUNCH_TYPES, allowedPunches, buildShifts, currentStatus, findWarnings, monthSummary } from './timesheet.js';
import {
  KINDS, STATUS, awaitingParty, canEnforce, canRespond, canWithdraw, deriveCorrections, effectivePunches, rejectionNote,
} from './corrections.js';
import { ROLES, canExport, canPropose, canPunch, canVerify, canViewAll } from './roles.js';
import { correctionsCsv, printMonthlySummary, punchesCsv } from './export.js';

const IDLE_LOGOUT_MS = 2 * 60 * 1000; // shared tablet: log out after 2 minutes without activity

const TABS = {
  [ROLES.WORKER]: ['punch', 'month', 'corrections'],
  [ROLES.MANAGER]: ['punch', 'now', 'staff', 'corrections', 'warnings', 'export'],
  [ROLES.INSPECTOR]: ['staff', 'corrections', 'export'],
};

const store = new DemoStore();
const ui = {
  user: null,
  tab: null,
  loginWorkerId: null,
  pin: '',
  pinError: false,
  month: monthKey(new Date()),
  staffWorkerId: null,
  flash: null,
  rejecting: null,
  formError: null,
  verifyResult: null,
  lastActivity: Date.now(),
};

const root = document.getElementById('app');

// ---------------------------------------------------------------- data

function snapshot() {
  const corrections = deriveCorrections(store.correctionActions());
  const effective = effectivePunches(store.punches(), corrections);
  const now = store.now();
  const byWorker = new Map();
  for (const worker of store.workers.filter((w) => w.role !== ROLES.INSPECTOR)) {
    const { shifts, anomalies } = buildShifts(effective.filter((p) => p.workerId === worker.id), now);
    byWorker.set(worker.id, { worker, shifts, anomalies, status: currentStatus(shifts) });
  }
  return { corrections, effective, byWorker, now };
}

const nameOf = (id) => store.findWorker(id)?.name ?? id;

// ---------------------------------------------------------------- render

function render() {
  root.innerHTML = ui.user ? appView() : loginView();
  const focus = root.querySelector('[data-autofocus]');
  if (focus) focus.focus();
}

function loginView() {
  const people = store.workers.map((w) => `
    <li>
      <button class="person" data-action="pick-person" data-id="${w.id}">
        <span class="person-name">${escapeHtml(w.name)}</span>
        <span class="person-role">${t(`role_${w.role}`)}</span>
        <span class="person-pin">${t('demoPin', { pin: w.pin })}</span>
      </button>
    </li>`).join('');

  const picked = ui.loginWorkerId && store.findWorker(ui.loginWorkerId);
  const pad = picked ? `
    <div class="pin-dialog" role="dialog" aria-modal="true" aria-labelledby="pin-title">
      <div class="pin-box">
        <h2 id="pin-title">${escapeHtml(picked.name)}</h2>
        <p>${t('enterPin')}</p>
        <div class="pin-dots" aria-live="polite" aria-label="${ui.pin.length} / 4">
          ${[0, 1, 2, 3].map((i) => `<span class="${i < ui.pin.length ? 'filled' : ''}"></span>`).join('')}
        </div>
        ${ui.pinError ? `<p class="error" role="alert">${t('wrongPin')}</p>` : ''}
        <div class="pin-keys">
          ${['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => `<button data-action="pin-key" data-key="${k}">${k}</button>`).join('')}
          <button data-action="pin-cancel" class="pin-aux">${t('cancel')}</button>
          <button data-action="pin-key" data-key="0">0</button>
          <button data-action="pin-delete" class="pin-aux">${t('delete')}</button>
        </div>
      </div>
    </div>` : '';

  return `
    ${demoBanner()}
    <header class="topbar">
      <span class="brand">${t('appName')}</span>
      <span class="company">${escapeHtml(store.company.name)}</span>
      ${langSwitch()}
    </header>
    <main class="login">
      <div class="stamp-clock" aria-hidden="true">${formatTime(store.now())}</div>
      <p class="stamp-date">${escapeHtml(formatLongDate(store.now()))}</p>
      <h1>${t('whoAreYou')}</h1>
      <ul class="people">${people}</ul>
    </main>
    ${footer()}
    ${pad}`;
}

function appView() {
  const tabs = TABS[ui.user.role];
  const data = snapshot();
  const views = {
    punch: punchView, now: nowView, staff: staffView, month: myMonthView,
    corrections: correctionsView, warnings: warningsView, export: exportView,
  };
  const pending = data.corrections.filter((c) => canRespond(c, ui.user) || canEnforce(c, ui.user)).length;

  return `
    ${demoBanner()}
    <header class="topbar">
      <span class="brand">${t('appName')}</span>
      <span class="company">${escapeHtml(store.company.name)}</span>
      <span class="who">${escapeHtml(ui.user.name)} · ${t(`role_${ui.user.role}`)}</span>
      <button class="link" data-action="logout">${t('logout')}</button>
      ${langSwitch()}
    </header>
    <nav class="tabs" aria-label="${t('sections')}">
      ${tabs.map((tab) => `
        <button class="tab ${ui.tab === tab ? 'active' : ''}" data-action="tab" data-tab="${tab}" ${ui.tab === tab ? 'aria-current="page"' : ''}>
          ${t(`tab_${tab}`)}${tab === 'corrections' && pending ? ` <span class="badge">${pending}</span>` : ''}
        </button>`).join('')}
    </nav>
    <main class="content">
      ${ui.flash ? `<p class="flash ${ui.flash.kind}" role="status">${escapeHtml(ui.flash.text)}</p>` : ''}
      ${views[ui.tab](data)}
    </main>
    ${footer()}`;
}

function langSwitch() {
  return `
    <div class="lang" role="group" aria-label="${t('language')}">
      ${Object.entries(LANGUAGES).map(([code, lang]) => `
        <button data-action="lang" data-lang="${code}" lang="${code}" title="${lang.name}"
          aria-pressed="${code === getLang()}" class="${code === getLang() ? 'active' : ''}">${lang.label}</button>`).join('')}
    </div>`;
}

function demoBanner() {
  return `<p class="demo-banner">${t('demoBanner')}</p>`;
}

function footer() {
  return `<footer class="footer"><button class="link" data-action="reset-demo">${t('resetDemo')}</button></footer>`;
}

// ---- Punch

function punchView(data) {
  const { shifts, status } = data.byWorker.get(ui.user.id);
  const actions = allowedPunches(status.state);
  const stateText = status.state === 'out' ? t('state_out') : t(`state_${status.state}`, { time: formatTime(status.since) });
  const today = dayKey(data.now);
  // Punches of the shifts that belong to today, so last night's closing after
  // midnight stays with yesterday, as in the monthly totals.
  const todayShifts = shifts.filter((s) => s.dayKey === today);
  const todayPunches = todayShifts.flatMap((s) => s.punches);
  const workedToday = todayShifts.reduce((sum, s) => sum + s.workedMs, 0);

  return `
    <section class="punch">
      <div class="stamp-clock" data-live-clock>${formatTime(data.now)}</div>
      <p class="stamp-date">${escapeHtml(formatLongDate(data.now))}</p>
      <p class="state state-${status.state}">${stateText}</p>
      <div class="punch-actions">
        ${actions.map((type, i) => `
          <button class="punch-button punch-${type}" data-action="punch" data-type="${type}" ${i === 0 ? 'data-autofocus' : ''}>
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
              <span class="card-type">${t(`type_${p.type}`)}${p.status !== 'original' ? ` · ${t('corrected')}` : ''}</span>
            </li>`).join('')}
        </ol>
        <p class="muted">${t('workedToday', { duration: formatDuration(workedToday) })}</p>` : `<p class="muted">${t('noPunchesToday')}</p>`}
    </section>`;
}

// ---- Now

function nowView(data) {
  const rows = [...data.byWorker.values()].map(({ worker, status }) => `
    <li class="now-row">
      <span class="now-name">${escapeHtml(worker.name)}</span>
      <span class="state state-${status.state}">
        ${status.state === 'out' ? t('state_out') : t(`state_${status.state}`, { time: formatTime(status.since) })}
      </span>
    </li>`).join('');
  return `<h2>${t('nowTitle')}</h2><ul class="now-list">${rows}</ul>`;
}

// ---- Month (own or a staff member's)

function myMonthView(data) {
  return monthBlock(data, ui.user.id);
}

function staffView(data) {
  const staff = [...data.byWorker.values()].map((x) => x.worker);
  const selected = ui.staffWorkerId ?? staff[0]?.id;
  ui.staffWorkerId = selected;
  return `
    ${ui.user.role === ROLES.INSPECTOR ? `<p class="muted">${t('readOnly')}</p>` : ''}
    <div class="segmented" role="group" aria-label="${t('worker')}">
      ${staff.map((w) => `
        <button data-action="pick-staff" data-id="${w.id}" class="${w.id === selected ? 'active' : ''}" ${w.id === selected ? 'aria-pressed="true"' : 'aria-pressed="false"'}>
          ${escapeHtml(w.name)}
        </button>`).join('')}
    </div>
    ${selected ? monthBlock(data, selected) : ''}`;
}

function monthBlock(data, workerId) {
  const { worker, shifts } = data.byWorker.get(workerId);
  const summary = monthSummary(worker, shifts, ui.month);
  const extraLabel = t(summary.extraKind);
  const schedule = worker.schedule === 'part'
    ? t('schedule_part', { hours: worker.weeklyHours, pct: Math.round((worker.weeklyHours / 40) * 100) })
    : t('schedule_full', { hours: worker.weeklyHours });

  const rows = summary.days.map((day) => `
    <tr>
      <th scope="row">${escapeHtml(formatDayLabel(day.dayKey))}</th>
      <td>${day.shifts.map((s) => `
        <span class="segment ${s.corrected ? 'is-corrected' : ''}">
          ${formatTime(s.start)}–${s.end ? formatTime(s.end) : (s.live ? '…' : t('open'))}
        </span>`).join('')}
      </td>
      <td class="num">${formatHm(day.breakMs)}</td>
      <td class="num">${formatHm(day.workedMs)}</td>
      <td class="num">${formatHm(day.ordinaryMs)}</td>
      <td class="num ${day.extraMs ? 'has-extra' : ''}">${formatHm(day.extraMs)}</td>
    </tr>`).join('');

  return `
    <section class="month">
      <div class="month-head">
        <div>
          <h2>${escapeHtml(worker.name)}</h2>
          <p class="muted">${escapeHtml(schedule)}</p>
        </div>
        ${monthNav()}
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
      <button class="secondary" data-action="print" data-id="${worker.id}">${t('printSummary')}</button>
    </section>
    ${canPropose(ui.user, worker.id) ? proposeForm(data, worker.id) : ''}`;
}

function monthNav() {
  return `
    <div class="month-nav">
      <button class="icon" data-action="month" data-step="-1" aria-label="${t('prevMonth')}">‹</button>
      <span>${escapeHtml(formatMonthLabel(ui.month))}</span>
      <button class="icon" data-action="month" data-step="1" aria-label="${t('nextMonth')}">›</button>
    </div>`;
}

function proposeForm(data, workerId) {
  const since = addDays(data.now, -31);
  const raw = store.punches()
    .filter((p) => p.workerId === workerId && new Date(p.at) >= since)
    .reverse();
  const effectiveById = new Map(data.effective.map((p) => [p.id, p]));
  const options = raw.map((p) => {
    const current = effectiveById.get(p.id);
    const label = current
      ? `${formatDateTime(current.at)} · ${t(`type_${p.type}`)}${current.status !== 'original' ? ` (${t('corrected')})` : ''}`
      : `${formatDateTime(p.at)} · ${t(`type_${p.type}`)} (${t('removed')})`;
    return `<option value="${p.id}" ${current ? '' : 'disabled'}>${escapeHtml(label)}</option>`;
  }).join('');

  return `
    <section class="propose">
      <h2>${t('proposeCorrection')}</h2>
      <form data-form="propose" data-worker="${workerId}" novalidate>
        <fieldset class="kinds">
          <legend>${t('kind')}</legend>
          ${Object.values(KINDS).map((k, i) => `
            <label><input type="radio" name="kind" value="${k}" ${i === 0 ? 'checked' : ''}> ${t(`kind_${k}`)}</label>`).join('')}
        </fieldset>
        <label class="field" data-show="amend void">
          <span>${t('pickPunch')}</span>
          ${options ? `<select name="target"><option value="">—</option>${options}</select>` : `<span class="muted">${t('noPunchesToCorrect')}</span>`}
        </label>
        <label class="field" data-show="add">
          <span>${t('punchType')}</span>
          <select name="punchType">
            ${Object.values(PUNCH_TYPES).map((type) => `<option value="${type}">${t(`type_${type}`)}</option>`).join('')}
          </select>
        </label>
        <label class="field" data-show="amend add">
          <span>${t('newTime')}</span>
          <input type="datetime-local" name="at" max="${toInputValue(data.now)}">
        </label>
        <label class="field">
          <span>${t('reason')}</span>
          <textarea name="reason" rows="2" placeholder="${t('reasonPlaceholder')}"></textarea>
          ${ui.user.role === ROLES.MANAGER ? `<small class="muted">${t('incidentHint')}</small>` : ''}
        </label>
        ${ui.formError ? `<p class="error" role="alert">${escapeHtml(ui.formError)}</p>` : ''}
        <button type="submit" class="primary">${t('sendProposal')}</button>
      </form>
    </section>`;
}

// ---- Corrections

function correctionsView(data) {
  const visible = canViewAll(ui.user)
    ? data.corrections
    : data.corrections.filter((c) => c.workerId === ui.user.id);
  const needsMe = visible.filter((c) => canRespond(c, ui.user) || canEnforce(c, ui.user));
  const rest = visible.filter((c) => !needsMe.includes(c)).reverse();

  return `
    ${needsMe.length ? `<h2>${t('needsYou')}</h2><ul class="corrections">${needsMe.map((c) => correctionItem(c, data)).join('')}</ul>` : ''}
    <h2>${canViewAll(ui.user) ? t('allCorrections') : t('myCorrections')}</h2>
    ${rest.length ? `<ul class="corrections">${rest.map((c) => correctionItem(c, data)).join('')}</ul>` : `<p class="muted">${t('noCorrections')}</p>`}`;
}

function correctionItem(c) {
  const target = c.targetPunchId ? store.punches().find((p) => p.id === c.targetPunchId) : null;
  const statusKey = c.status === STATUS.APPLIED && c.withDiscrepancy ? 'status_applied_disputed' : `status_${c.status}`;
  const note = rejectionNote(c);
  const noteLabel = c.proposedByWorker ? t('rejectReason') : t('discrepancy');
  const waiting = awaitingParty(c);

  const change = {
    [KINDS.AMEND]: target && `${t(`type_${target.type}`)}: <s>${formatDateTime(target.at)}</s> → <strong>${formatDateTime(c.at)}</strong>`,
    [KINDS.ADD]: `${t(`type_${c.punchType}`)}: <strong>${formatDateTime(c.at)}</strong>`,
    [KINDS.VOID]: target && `<s>${t(`type_${target.type}`)} ${formatDateTime(target.at)}</s>`,
  }[c.kind];

  const responses = c.history.slice(1).map((a) => `
    <li>${t(`action_${a.action}`)}: ${t('respondedBy', { name: escapeHtml(nameOf(a.by)), date: formatDateTime(a.recordedAt) })}</li>`).join('');

  let actions = '';
  if (canRespond(c, ui.user)) {
    actions = ui.rejecting === c.id ? `
      <form data-form="reject" data-id="${c.id}" class="reject-form" novalidate>
        <label class="field"><span>${c.proposedByWorker ? t('rejectReason') : t('discrepancy')}</span>
          <textarea name="note" rows="2" placeholder="${t('discrepancyPlaceholder')}" data-autofocus></textarea></label>
        ${ui.formError ? `<p class="error" role="alert">${escapeHtml(ui.formError)}</p>` : ''}
        <div class="row-actions">
          <button type="submit" class="danger">${t('reject')}</button>
          <button type="button" class="link" data-action="cancel-reject">${t('cancel')}</button>
        </div>
      </form>` : `
      <div class="row-actions">
        <button class="primary" data-action="accept" data-id="${c.id}">${t('accept')}</button>
        <button class="secondary" data-action="start-reject" data-id="${c.id}">${t('reject')}</button>
      </div>`;
  } else if (canEnforce(c, ui.user)) {
    actions = `<div class="row-actions"><button class="primary" data-action="enforce" data-id="${c.id}">${t('enforce')}</button>
      ${canWithdraw(c, ui.user) ? `<button class="link" data-action="withdraw" data-id="${c.id}">${t('withdraw')}</button>` : ''}</div>`;
  } else if (canWithdraw(c, ui.user)) {
    actions = `<div class="row-actions"><button class="link" data-action="withdraw" data-id="${c.id}">${t('withdraw')}</button></div>`;
  }

  return `
    <li class="correction status-${c.status}${c.withDiscrepancy ? ' with-discrepancy' : ''}">
      <div class="correction-head">
        <strong>${escapeHtml(nameOf(c.workerId))}</strong> · ${t(`kind_${c.kind}`)}
        <span class="status">${t(statusKey)}</span>
      </div>
      <p class="change">${change ?? ''}</p>
      <p><span class="label">${t('reason')}:</span> ${escapeHtml(c.reason)}</p>
      <p class="muted">${t('proposedBy', { name: escapeHtml(nameOf(c.proposedBy)), date: formatDateTime(c.proposedAt) })}</p>
      ${responses ? `<ul class="history">${responses}</ul>` : ''}
      ${note ? `<p class="discrepancy"><span class="label">${noteLabel}:</span> ${escapeHtml(note)}</p>` : ''}
      ${waiting ? `<p class="muted">${t('waitingFor', { who: waiting === 'worker' ? escapeHtml(nameOf(c.workerId)) : t('theManager') })}</p>` : ''}
      ${actions}
    </li>`;
}

// ---- Warnings

function warningsView(data) {
  const since = new Date(data.now.getTime() - 31 * DAY);
  const warnings = [...data.byWorker.values()]
    .flatMap(({ worker, shifts, anomalies }) => findWarnings(worker, shifts, anomalies, { since, now: data.now }))
    .sort((a, b) => new Date(b.at) - new Date(a.at));

  const text = (w) => t(`warn_${w.type}`, {
    duration: formatDuration(w.durationMs ?? 0), date: formatDate(w.at), time: formatTime(w.at), detail: w.detail,
  });

  return `
    <h2>${t('warningsTitle')}</h2>
    <p class="muted">${t('warningsHint')}</p>
    ${warnings.length ? `<ul class="warnings">
      ${warnings.map((w) => `
        <li class="warning warn-${w.type}">
          <span class="warning-when">${escapeHtml(formatDayLabel(dayKey(w.at)))}</span>
          <span class="warning-who">${escapeHtml(nameOf(w.workerId))}</span>
          <span>${escapeHtml(text(w))}</span>
        </li>`).join('')}
    </ul>` : `<p class="muted">${t('noWarnings')}</p>`}`;
}

// ---- Export

function exportView() {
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
    ${monthNav()}
    <p class="muted">${t('exportHint')}</p>
    ${canExport(ui.user) ? `
      <div class="row-actions stacked">
        <button class="secondary" data-action="csv-punches">${t('exportPunches')}</button>
        <button class="secondary" data-action="csv-corrections">${t('exportCorrections')}</button>
      </div>` : ''}
    ${canVerify(ui.user) ? `
      <h2>${t('verify')}</h2>
      <p class="muted">${t('verifyHint')}</p>
      <button class="primary" data-action="verify">${t('verify')}</button>
      ${verifyText}` : ''}`;
}

// ---------------------------------------------------------------- actions

function setFlash(kind, text) {
  ui.flash = { kind, text };
}

function login(worker) {
  ui.user = worker;
  ui.tab = TABS[worker.role][0];
  ui.loginWorkerId = null;
  ui.pin = '';
  ui.flash = null;
  ui.verifyResult = null;
  ui.month = monthKey(store.now());
  ui.staffWorkerId = null;
}

function logout() {
  Object.assign(ui, { user: null, tab: null, flash: null, rejecting: null, formError: null, verifyResult: null });
}

async function handleAction(el) {
  const { action, id } = el.dataset;
  const data = ui.user ? snapshot() : null;
  const correction = id && data ? data.corrections.find((c) => c.id === id) : null;

  switch (action) {
    case 'pick-person':
      ui.loginWorkerId = id; ui.pin = ''; ui.pinError = false; break;
    case 'pin-cancel':
      ui.loginWorkerId = null; ui.pin = ''; ui.pinError = false; break;
    case 'pin-delete':
      ui.pin = ui.pin.slice(0, -1); break;
    case 'pin-key':
      if (ui.pin.length >= 4) break;
      ui.pin += el.dataset.key;
      ui.pinError = false;
      if (ui.pin.length === 4) {
        if (store.checkPin(ui.loginWorkerId, ui.pin)) login(store.findWorker(ui.loginWorkerId));
        else { ui.pin = ''; ui.pinError = true; }
      }
      break;
    case 'logout':
      logout(); break;
    case 'lang':
      setLang(el.dataset.lang); break;
    case 'tab':
      Object.assign(ui, { tab: el.dataset.tab, flash: null, rejecting: null, formError: null, verifyResult: null }); break;
    case 'month': {
      const [y, m] = ui.month.split('-').map(Number);
      ui.month = monthKey(new Date(y, m - 1 + Number(el.dataset.step), 1));
      break;
    }
    case 'pick-staff':
      ui.staffWorkerId = id; ui.formError = null; break;
    case 'punch': {
      if (!canPunch(ui.user)) break;
      const { status } = data.byWorker.get(ui.user.id);
      const type = el.dataset.type;
      if (!allowedPunches(status.state).includes(type)) break; // double-tap guard
      const entry = await store.appendPunch({ workerId: ui.user.id, type });
      setFlash('ok', t(`done_${type}`, { time: formatTime(entry.at) }));
      break;
    }
    case 'print': {
      const { worker, shifts } = data.byWorker.get(id);
      printMonthlySummary({
        company: store.company, worker, summary: monthSummary(worker, shifts, ui.month),
        headHash: store.headHash(), generatedAt: store.now(),
      });
      return;
    }
    case 'accept':
      if (correction && canRespond(correction, ui.user)) {
        await store.appendCorrectionAction({ action: 'accept', correctionId: id, by: ui.user.id });
        setFlash('ok', t('status_applied'));
      }
      break;
    case 'start-reject':
      ui.rejecting = id; ui.formError = null; break;
    case 'cancel-reject':
      ui.rejecting = null; ui.formError = null; break;
    case 'enforce':
      if (correction && canEnforce(correction, ui.user) && window.confirm(t('enforceConfirm'))) {
        await store.appendCorrectionAction({ action: 'enforce', correctionId: id, by: ui.user.id });
        setFlash('ok', t('status_applied_disputed'));
      }
      break;
    case 'withdraw':
      if (correction && canWithdraw(correction, ui.user)) {
        await store.appendCorrectionAction({ action: 'withdraw', correctionId: id, by: ui.user.id });
        setFlash('ok', t('status_withdrawn'));
      }
      break;
    case 'csv-punches':
      if (canExport(ui.user)) punchesCsv(store, data.corrections, ui.month);
      return;
    case 'csv-corrections':
      if (canExport(ui.user)) correctionsCsv(store, ui.month);
      return;
    case 'verify':
      if (canVerify(ui.user)) ui.verifyResult = await store.verify();
      break;
    case 'reset-demo':
      if (!window.confirm(t('resetConfirm'))) return;
      await store.reset();
      logout();
      break;
    default:
      return;
  }
  render();
}

async function handleSubmit(form) {
  const values = Object.fromEntries(new FormData(form));
  ui.formError = null;

  if (form.dataset.form === 'reject') {
    const note = values.note?.trim();
    if (!note) { ui.formError = t('noteRequired'); render(); return; }
    const correction = deriveCorrections(store.correctionActions()).find((c) => c.id === form.dataset.id);
    if (correction && canRespond(correction, ui.user)) {
      await store.appendCorrectionAction({ action: 'reject', correctionId: correction.id, by: ui.user.id, note });
      setFlash('ok', t('status_rejected'));
    }
    ui.rejecting = null;
    render();
    return;
  }

  if (form.dataset.form === 'propose') {
    const workerId = form.dataset.worker;
    const { kind } = values;
    const reason = values.reason?.trim();
    const at = values.at ? new Date(values.at) : null;

    if ((kind === KINDS.AMEND || kind === KINDS.VOID) && !values.target) ui.formError = t('punchRequired');
    else if ((kind === KINDS.AMEND || kind === KINDS.ADD) && !at) ui.formError = t('timeRequired');
    else if (at && at > store.now()) ui.formError = t('futureTime');
    else if (!reason) ui.formError = t('reasonRequired');

    if (ui.formError || !canPropose(ui.user, workerId)) { render(); return; }

    await store.appendCorrectionAction({
      action: 'propose',
      correctionId: crypto.randomUUID(),
      kind,
      workerId,
      targetPunchId: kind === KINDS.ADD ? undefined : values.target,
      punchType: kind === KINDS.ADD ? values.punchType : undefined,
      at: kind === KINDS.VOID ? undefined : at,
      by: ui.user.id,
      note: reason,
    });
    setFlash('ok', t('proposalSent'));
    render();
  }
}

/** Shows only the fields that apply to the chosen kind of correction. */
function syncProposeFields(form) {
  const kind = form.querySelector('input[name="kind"]:checked')?.value;
  form.querySelectorAll('[data-show]').forEach((field) => {
    field.hidden = !field.dataset.show.split(' ').includes(kind);
  });
}

// ---------------------------------------------------------------- wiring

root.addEventListener('click', (event) => {
  const el = event.target.closest('[data-action]');
  if (el) handleAction(el);
});

root.addEventListener('submit', (event) => {
  event.preventDefault();
  handleSubmit(event.target);
});

root.addEventListener('change', (event) => {
  const form = event.target.closest('form[data-form="propose"]');
  if (form) syncProposeFields(form);
});

new MutationObserver(() => {
  root.querySelectorAll('form[data-form="propose"]').forEach(syncProposeFields);
}).observe(root, { childList: true });

document.addEventListener('keydown', (event) => {
  if (!ui.loginWorkerId) return;
  if (/^\d$/.test(event.key)) root.querySelector(`[data-action="pin-key"][data-key="${event.key}"]`)?.click();
  if (event.key === 'Backspace') root.querySelector('[data-action="pin-delete"]')?.click();
  if (event.key === 'Escape') root.querySelector('[data-action="pin-cancel"]')?.click();
});

['pointerdown', 'keydown'].forEach((type) => document.addEventListener(type, () => { ui.lastActivity = Date.now(); }));

setInterval(() => {
  root.querySelectorAll('.stamp-clock').forEach((el) => { el.textContent = formatTime(store.now()); });
  if (ui.user && Date.now() - ui.lastActivity > IDLE_LOGOUT_MS) {
    logout();
    render();
  }
}, 15 * 1000);

setLang(getLang());
await store.init();
render();
