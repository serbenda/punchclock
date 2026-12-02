// Entry point: picks the storage (in-browser demo or Supabase), keeps the UI
// state, renders the screen for the signed-in role and handles every action
// through data-action attributes. Screens live in js/views/.

import { getLang, setLang, t } from './i18n.js';
import { addMonthKey, formatDateTime, formatTime, fromInputValue, monthKey } from './format.js';
import { SUPABASE } from './config.js';
import { loadLib } from './libs.js';
import { applyTheme, toggleTheme } from './theme.js';
import { allowedPunches, buildShifts, currentStatus, monthSummary } from './timesheet.js';
import { KINDS, canEnforce, canRespond, canWithdraw, deriveCorrections, effectivePunches } from './corrections.js';
import { ROLES, canExport, canPropose, canPunch, canVerify } from './roles.js';
import { correctionsCsv, payrollCsv, printAllSummaries, printMonthlySummary, punchesCsv } from './export.js';
import { enqueueKioskPunch, enqueuePunch, flushKioskQueue, flushQueue, kioskQueue } from './offline.js';
import { receiptStatus, summaryFingerprint } from './receipts.js';
import { banner, flash, footer, topbar } from './views/common.js';
import { loginView } from './views/login.js';
import { kioskView } from './views/kiosk.js';
import { punchView } from './views/punch.js';
import { myMonthView, staffView } from './views/month.js';
import { correctionsView } from './views/corrections.js';
import { absencesView, exportView, nowView, settingsView, warningsView } from './views/manage.js';
import { adminView } from './views/admin.js';

const IDLE_LOGOUT_MS = 2 * 60 * 1000; // shared device: sign out after 2 minutes without activity
const KIOSK_RESET_MS = 30 * 1000;     // tablet: close an unfinished PIN entry after 30 seconds

const TABS = {
  [ROLES.WORKER]: ['punch', 'month', 'corrections', 'settings'],
  [ROLES.MANAGER]: ['punch', 'now', 'staff', 'corrections', 'warnings', 'absences', 'export', 'admin', 'settings'],
  [ROLES.INSPECTOR]: ['staff', 'corrections', 'export'],
  [ROLES.REPRESENTATIVE]: ['corrections', 'staff', 'export'],
};

const VIEWS = {
  punch: punchView, now: nowView, staff: staffView, month: myMonthView, corrections: correctionsView,
  warnings: warningsView, absences: absencesView, export: exportView, admin: adminView, settings: settingsView,
};

applyTheme();
document.addEventListener('visibilitychange', () => keepScreenOn(ui.user?.role === ROLES.KIOSK));

// Installable app: keep the app's own files so it opens without a connection
// (sw.js). Not on localhost, so local tests always load fresh files.
if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => { /* works as a normal web page */ });
}

// The bar tablet stays on: no screen lock while the tablet view is open.
let wakeLock = null;
async function keepScreenOn(on) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator && document.visibilityState === 'visible') {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) {
      await wakeLock.release();
    }
  } catch { /* not supported, or the battery saver refused */ }
}

const params = new URLSearchParams(window.location.search);
const useSupabase = Boolean(SUPABASE.url) && !params.has('demo');

const ui = {
  user: null,
  tab: null,
  month: monthKey(new Date()),
  staffWorkerId: null,
  flash: null,
  formError: null,
  rejecting: null,
  verifyResult: null,
  loginWorkerId: null,
  loginError: null,
  pin: '',
  mfaPending: false,
  mfaEnroll: null,
  hasPin: null,
  hasMfa: false,
  qrCode: params.get('code'),
  currentFingerprint: null,
  kiosk: { workerId: null, pin: '', status: null, error: null, qr: null, qrSvg: null, touchedAt: 0 },
  admin: { staff: [], editId: null, inviteFor: null, link: null },
  lastActivity: Date.now(),
};

const root = document.getElementById('app');
let store;

// ---------------------------------------------------------------- data

/** Everything derived from the raw records, recomputed on every render. */
function snapshot() {
  const corrections = deriveCorrections(store.correctionActions());
  const effective = effectivePunches(store.punches(), corrections);
  const now = store.now();
  const byWorker = new Map();
  for (const worker of store.workers.filter((w) => w.role === ROLES.WORKER || w.role === ROLES.MANAGER)) {
    const { shifts, anomalies } = buildShifts(effective.filter((p) => p.workerId === worker.id), now);
    byWorker.set(worker.id, { worker, shifts, anomalies, status: currentStatus(shifts) });
  }
  return { corrections, effective, byWorker, now };
}

/** Each person's summary of the month on screen, with their corrections still open. */
function monthEntries(data) {
  const open = new Set(['pending', 'disputed']);
  return [...data.byWorker.values()].map(({ worker, shifts }) => ({
    worker,
    summary: monthSummary(worker, shifts, ui.month, store.absences()),
    openCorrections: data.corrections.filter((c) => c.workerId === worker.id && open.has(c.status)).length,
  }));
}

/** Receipt status of the month on screen, for the worker on screen. */
async function receiptFor(data) {
  const workerId = ui.tab === 'month' ? ui.user.id : ui.tab === 'staff' ? (ui.staffWorkerId ?? [...data.byWorker.keys()][0]) : null;
  const entry = workerId && data.byWorker.get(workerId);
  if (!entry) return null;
  const summary = monthSummary(entry.worker, entry.shifts, ui.month, store.absences());
  const fingerprint = await summaryFingerprint(entry.worker, summary);
  ui.currentFingerprint = fingerprint;
  return receiptStatus(store.receipts(), workerId, ui.month, fingerprint);
}

// ---------------------------------------------------------------- render

async function render() {
  let html;
  if (store.passwordSetup) {
    html = loginView({ ui, store, passwordSetup: true });
  } else if (!ui.user || store.pendingCompany) {
    html = loginView({ ui, store });
  } else if (ui.user.role === ROLES.KIOSK) {
    html = kioskView({ ui, store });
  } else {
    const data = snapshot();
    const receipt = await receiptFor(data);
    const ctx = { ui, store, data, receipt };
    const pending = data.corrections.filter((c) => canRespond(c, ui.user) || canEnforce(c, ui.user)).length;
    html = `
      ${banner(store)}
      ${topbar(store, ui.user)}
      <nav class="tabs" aria-label="${t('sections')}">
        ${TABS[ui.user.role].map((tab) => `
          <button class="tab ${ui.tab === tab ? 'active' : ''}" data-action="tab" data-tab="${tab}" ${ui.tab === tab ? 'aria-current="page"' : ''}>
            ${t(`tab_${tab}`)}${tab === 'corrections' && pending ? ` <span class="badge">${pending}</span>` : ''}
          </button>`).join('')}
      </nav>
      <main class="content">
        ${flash(ui)}
        ${VIEWS[ui.tab](ctx)}
      </main>
      ${footer(store)}`;
  }
  root.innerHTML = html;
  keepScreenOn(ui.user?.role === ROLES.KIOSK);
  root.querySelectorAll('form[data-form="propose"]').forEach(syncProposeFields);
  root.querySelectorAll('form[data-form="person"]').forEach(syncPersonFields);
  root.querySelector('[data-autofocus]')?.focus();
  mountCaptcha();
}

/** Cloudflare Turnstile on the sign-up form, only when a site key is configured. */
let captchaScript = null;
function mountCaptcha() {
  const box = root.querySelector('[data-captcha]');
  if (!box) return;
  captchaScript ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
  captchaScript.then(() => {
    if (box.isConnected && !box.childElementCount) {
      window.turnstile.render(box, { sitekey: box.dataset.sitekey, callback: (token) => { ui.captchaToken = token; } });
    }
  }).catch(() => { /* the sign-up then fails with a clear message */ });
}

/** Contract fields only apply to people who clock in. */
function syncPersonFields(form) {
  const staff = ['worker', 'manager'].includes(form.querySelector('select[name="role"]')?.value);
  form.querySelectorAll('[data-staff-only]').forEach((field) => { field.hidden = !staff; });
}

/** Shows only the fields that apply to the chosen kind of correction. */
function syncProposeFields(form) {
  const kind = form.querySelector('input[name="kind"]:checked')?.value;
  form.querySelectorAll('[data-show]').forEach((field) => {
    field.hidden = !field.dataset.show.split(' ').includes(kind);
  });
}

// ---------------------------------------------------------------- session

function setFlash(kind, text) {
  ui.flash = { kind, text };
}

/** Turns a failure into a message the person can act on. */
function errorText(error) {
  if (error?.offline) return t('offlineError');
  const message = String(error?.message ?? '');
  if (/presence required/i.test(message)) return t('presenceRequired');
  if (/not allowed after/i.test(message)) return t('sequenceError');
  if (/4 to 6 digits|pin_format/i.test(message)) return t('pinFormat');
  if (/only a manager/i.test(message)) return t('adminError_forbidden');
  if (/own manager role/i.test(message)) return t('adminError_selfDemote');
  if (/deactivate yourself/i.test(message)) return t('adminError_selfDeactivate');
  if (/contract type|weekly hours/i.test(message)) return t('hoursInvalid');
  if (/name is required|needs a name/i.test(message)) return t('nameRequired');
  if (/legal hold:/i.test(message)) return t('legalHoldActive');
  if (/legal hold needs a reason/i.test(message)) return t('legalHoldNoteRequired');
  return t('genericError');
}

async function afterSignIn() {
  const user = store.currentWorker;
  Object.assign(ui, {
    user, tab: TABS[user.role]?.[0] ?? null, loginWorkerId: null, loginError: null, pin: '', mfaPending: false,
    flash: null, verifyResult: null, staffWorkerId: null, month: monthKey(store.now()),
  });
  if (user.role === ROLES.KIOSK) {
    await refreshQr();
    return;
  }
  if (canPunch(user)) {
    ui.hasPin = store.mode === 'supabase' ? await store.hasPin().catch(() => null) : true;
    const sent = await flushQueue(store);
    if (sent) setFlash('ok', t('queueSent', { count: sent }));
  }
  if (user.role === ROLES.MANAGER && store.mode === 'supabase') ui.hasMfa = await store.hasMfa();
}

async function logout(options) {
  await store.signOut(options);
  Object.assign(ui, {
    user: null, tab: null, flash: null, rejecting: null, formError: null, verifyResult: null, mfaEnroll: null,
    kiosk: { workerId: null, pin: '', status: null, error: null, qr: null, qrSvg: null, touchedAt: 0 },
  });
}

// ---------------------------------------------------------------- tablet

function resetKiosk() {
  Object.assign(ui.kiosk, { workerId: null, pin: '', status: null, error: null });
}

/** Fetches a fresh code when the current one expires and draws it as a QR code. */
async function refreshQr() {
  const k = ui.kiosk;
  if (k.qr && new Date(k.qr.expiresAt) > new Date(Date.now() + 2000)) return false;
  k.qr = await store.kioskQr();
  const url = `${window.location.origin}${window.location.pathname}?code=${k.qr.code}${useSupabase ? '' : '&demo=1'}`;
  k.qrSvg = await qrSvg(url); // without the library the code itself is shown
  return true;
}

/** Draws a QR code as SVG, or returns null if the library can't be loaded. */
async function qrSvg(text) {
  try {
    const { default: qrcode } = await loadLib('qrcode');
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- administration

async function loadAdmin() {
  try {
    ui.admin.staff = await store.adminStaff();
    ui.admin.retention = await store.retentionStatus().catch(() => null);
  } catch (error) {
    setFlash('error', errorText(error));
  }
}

/** Shows the one-time link (or, in the demo, the temporary PIN). */
async function showAccountLink(workerId, result) {
  if (result.error) {
    setFlash('error', t(`adminError_${result.error}`));
    return;
  }
  ui.admin.inviteFor = null;
  ui.admin.link = result.demoPin
    ? { workerId, demoPin: result.demoPin }
    : { workerId, url: result.link, qrSvg: await qrSvg(result.link) };
  await loadAdmin();
}

// PINs have 4 to 6 digits (set_my_pin): the tablet verifies at 6 digits or when OK is pressed.
async function kioskKey(key) {
  const k = ui.kiosk;
  k.touchedAt = Date.now();
  if (k.pin.length >= 6) return;
  k.pin += key;
  k.error = null;
  if (k.pin.length === 6) await kioskVerify();
}

async function kioskVerify() {
  const k = ui.kiosk;
  k.touchedAt = Date.now();
  if (k.pin.length < 4) return;
  try {
    const result = await store.kioskVerify(k.workerId, k.pin);
    if (result.ok) k.status = { state: result.state, since: result.since };
    else { k.error = result.reason; k.pin = ''; }
  } catch (error) {
    k.pin = '';
    // Without network the PIN can't be checked: the punch is kept on the tablet and arrives as the
    // person's own proposal, which the manager confirms (kiosk_offline_punch).
    if (error?.offline) { k.status = { state: 'unknown', offline: true }; return; }
    k.error = 'offline';
    setFlash('error', errorText(error));
  }
}

/** Keeps a punch on the tablet while there is no network. */
function saveKioskPunch(workerId, type) {
  const at = new Date();
  enqueueKioskPunch({ workerId, type, at });
  const name = store.findWorker(workerId)?.name ?? '';
  setFlash('warn', t('kioskOfflineSaved', { name, what: t(`type_${type}`), time: formatTime(at) }));
}

/** Sends the tablet's offline punches when the network is back. One run at a time. */
let flushingKiosk = false;
async function flushKiosk() {
  if (flushingKiosk || !kioskQueue().length || navigator.onLine === false) return false;
  flushingKiosk = true;
  try {
    const sent = await flushKioskQueue(store);
    if (sent) setFlash('ok', t('kioskQueueSent', { count: sent }));
    return true;
  } finally {
    flushingKiosk = false;
  }
}

// ---------------------------------------------------------------- actions

// One punch request at a time: a second tap while the first is on its way is ignored.
let punching = false;
const PUNCH_ACTIONS = new Set(['punch', 'kiosk-punch', 'punch-code']);

async function handleAction(el) {
  if (!PUNCH_ACTIONS.has(el.dataset.action)) return runAction(el);
  if (punching) return;
  punching = true;
  try { return await runAction(el); } finally { punching = false; }
}

async function runAction(el) {
  const { action, id } = el.dataset;
  const data = ui.user && ui.user.role !== ROLES.KIOSK ? snapshot() : null;
  const correction = id && data ? data.corrections.find((c) => c.id === id) : null;
  const kioskMode = ui.user?.role === ROLES.KIOSK;

  switch (action) {
    case 'lang':
      setLang(el.dataset.lang); break;
    case 'theme':
      toggleTheme(); break;

    // sign-in (demo)
    case 'pick-person':
      Object.assign(ui, { loginWorkerId: id, pin: '', loginError: null }); break;
    case 'pin-cancel':
      Object.assign(ui, { loginWorkerId: null, pin: '', loginError: null }); break;
    case 'pin-delete':
      if (kioskMode) ui.kiosk.pin = ui.kiosk.pin.slice(0, -1);
      else ui.pin = ui.pin.slice(0, -1);
      break;
    case 'pin-key':
      if (kioskMode) { await kioskKey(el.dataset.key); break; }
      if (ui.pin.length >= 4) break;
      ui.pin += el.dataset.key;
      ui.loginError = null;
      if (ui.pin.length === 4) {
        const result = await store.signInWithPin(ui.loginWorkerId, ui.pin);
        if (result.ok) await afterSignIn();
        else Object.assign(ui, { pin: '', loginError: result.reason });
      }
      break;
    case 'logout':
      await logout(); break;
    case 'retention-purge':
      if (window.confirm(t('retentionPurgeConfirm', { count: ui.admin.retention?.due ?? 0 }))) {
        try {
          const result = await store.retentionPurgeNow();
          setFlash('ok', t('retentionPurged', { punches: result.punches, corrections: result.corrections }));
        } catch (error) {
          setFlash('error', errorText(error));
        }
        await loadAdmin();
      }
      break;
    case 'logout-everywhere':
      if (window.confirm(t('logoutEverywhereConfirm'))) {
        try { await logout({ everywhere: true }); } catch (error) { setFlash('error', errorText(error)); }
      }
      break;
    case 'signup-start':
      Object.assign(ui, { signup: 'form', loginError: null }); break;
    case 'signup-cancel':
      Object.assign(ui, { signup: null, loginError: null }); break;

    // tablet
    case 'kiosk-pick':
      resetKiosk();
      Object.assign(ui.kiosk, { workerId: id, touchedAt: Date.now() });
      ui.flash = null;
      break;
    case 'kiosk-cancel':
      resetKiosk(); break;
    case 'kiosk-pin-ok':
      await kioskVerify(); break;
    case 'kiosk-punch': {
      const k = ui.kiosk;
      if (k.status?.offline) { saveKioskPunch(k.workerId, el.dataset.type); resetKiosk(); break; }
      try {
        const result = await store.kioskPunch(k.workerId, k.pin, el.dataset.type);
        if (result.ok) setFlash('ok', t('kioskDone', { name: result.name, what: t(`type_${result.type}`), time: formatTime(result.at) }));
        else setFlash('error', t(`kioskError_${result.reason}`));
      } catch (error) {
        if (error?.offline) saveKioskPunch(k.workerId, el.dataset.type);
        else setFlash('error', errorText(error));
      }
      resetKiosk();
      break;
    }

    // navigation
    case 'tab':
      Object.assign(ui, { tab: el.dataset.tab, flash: null, rejecting: null, formError: null, verifyResult: null, proposeDraft: null });
      Object.assign(ui.admin, { editId: null, inviteFor: null, link: null });
      await store.refresh().catch(() => {});
      if (ui.tab === 'admin') await loadAdmin();
      break;
    case 'month': {
      ui.month = addMonthKey(ui.month, Number(el.dataset.step));
      break;
    }
    case 'pick-staff':
      ui.staffWorkerId = id; ui.formError = null; ui.proposeDraft = null; break;
    case 'fix-open-shift': {
      // A forgotten clock-out: open that person's month with the proposal ready to add the missing clock-out.
      const since = new Date(el.dataset.at);
      Object.assign(ui, {
        tab: 'staff', staffWorkerId: id, month: monthKey(since), flash: null, formError: null,
        proposeDraft: { workerId: id, kind: KINDS.ADD, punchType: 'clock_out', after: since.toISOString(),
          reason: t('fixOpenShiftReason', { date: formatDateTime(since) }) },
      });
      await render();
      document.getElementById('propose')?.scrollIntoView({ block: 'start' });
      document.querySelector('#propose input[name="at"]')?.focus();
      return;
    }

    // clocking in
    case 'punch': {
      if (!canPunch(ui.user)) break;
      const { status } = data.byWorker.get(ui.user.id);
      const type = el.dataset.type;
      if (!allowedPunches(status.state).includes(type)) break; // double-tap guard
      try {
        const entry = await store.appendPunch({ workerId: ui.user.id, type });
        setFlash('ok', t(`done_${type}`, { time: formatTime(entry.at) }));
      } catch (error) {
        if (error.offline) {
          enqueuePunch({ workerId: ui.user.id, type, at: new Date() });
          setFlash('warn', t('offlineSaved'));
        } else {
          setFlash('error', errorText(error));
        }
      }
      break;
    }
    case 'punch-code': {
      try {
        const result = await store.punchWithCode(el.dataset.type, ui.qrCode);
        if (result.ok) setFlash('ok', t(`done_${result.type}`, { time: formatTime(result.at) }));
        else setFlash('error', t('qrExpired'));
      } catch (error) {
        setFlash('error', errorText(error));
      }
      ui.qrCode = null;
      window.history.replaceState(null, '', window.location.pathname + (useSupabase ? '' : '?demo=1'));
      break;
    }

    // monthly summary
    case 'print': {
      const { worker, shifts } = data.byWorker.get(id);
      store.logAccess('print_summary', { worker: id, month: ui.month });
      printMonthlySummary({
        company: store.company, worker, summary: monthSummary(worker, shifts, ui.month, store.absences()),
        headHash: store.headHash(), generatedAt: store.now(),
      });
      return;
    }
    case 'acknowledge':
      if (id === ui.user.id && ui.currentFingerprint) {
        await store.acknowledgeSummary({ workerId: id, month: ui.month, summaryHash: ui.currentFingerprint });
        setFlash('ok', t('receiptSaved'));
      }
      break;

    // corrections
    case 'accept':
      if (correction && canRespond(correction, ui.user)) {
        await run(() => store.appendCorrectionAction({ action: 'accept', correctionId: id, by: ui.user.id }), t('status_applied'));
      }
      break;
    case 'start-reject':
      ui.rejecting = id; ui.formError = null; break;
    case 'cancel-reject':
      ui.rejecting = null; ui.formError = null; break;
    case 'enforce':
      if (correction && canEnforce(correction, ui.user) && window.confirm(t('enforceConfirm'))) {
        await run(() => store.appendCorrectionAction({ action: 'enforce', correctionId: id, by: ui.user.id }), t('status_applied_disputed'));
      }
      break;
    case 'withdraw':
      if (correction && canWithdraw(correction, ui.user)) {
        await run(() => store.appendCorrectionAction({ action: 'withdraw', correctionId: id, by: ui.user.id }), t('status_withdrawn'));
      }
      break;

    // management
    case 'cancel-absence':
      if (window.confirm(t('cancelAbsenceConfirm'))) await run(() => store.cancelAbsence(id), t('absenceCancelled'));
      break;
    case 'inspector-access':
      await run(() => store.setInspectorAccess(id, Number(el.dataset.days)),
        Number(el.dataset.days) > 0 ? t('accessGranted') : t('accessRevoked'));
      break;
    case 'csv-punches':
      if (canExport(ui.user)) { store.logAccess('export_punches', { month: ui.month }); punchesCsv(store, data.corrections, ui.month); }
      return;
    case 'csv-mine':
      store.logAccess('export_own_punches', { month: ui.month });
      punchesCsv(store, data.corrections, ui.month, { workerId: ui.user.id });
      return;
    case 'csv-payroll':
      if (canExport(ui.user)) { store.logAccess('export_payroll', { month: ui.month }); payrollCsv(monthEntries(data), ui.month); }
      return;
    case 'print-all':
      if (canExport(ui.user)) {
        store.logAccess('print_all_summaries', { month: ui.month });
        printAllSummaries({ company: store.company, entries: monthEntries(data), headHash: store.headHash(), generatedAt: store.now() });
      }
      return;
    case 'csv-corrections':
      if (canExport(ui.user)) { store.logAccess('export_corrections', { month: ui.month }); correctionsCsv(store, ui.month); }
      return;
    case 'verify':
      if (canVerify(ui.user)) {
        try { ui.verifyResult = await store.verify(); } catch (error) { setFlash('error', errorText(error)); }
      }
      break;
    case 'mfa-start':
      try { ui.mfaEnroll = await store.enrollMfa(); } catch (error) { setFlash('error', errorText(error)); }
      break;
    // administration
    case 'admin-edit':
      Object.assign(ui.admin, { editId: id, inviteFor: null });
      ui.formError = null;
      await render();
      document.getElementById('person-form')?.scrollIntoView({ behavior: 'smooth' });
      return;
    case 'admin-edit-cancel':
      ui.admin.editId = null; ui.formError = null; break;
    case 'admin-invite-start':
      ui.admin.inviteFor = id; break;
    case 'admin-invite-cancel':
      ui.admin.inviteFor = null; break;
    case 'admin-reset':
      try { await showAccountLink(id, await store.adminAccountLink('reset', id)); } catch (error) { setFlash('error', errorText(error)); }
      break;
    case 'admin-unlock-pin':
      await run(() => store.adminUnlockPin(id), t('pinUnlocked'));
      await loadAdmin();
      break;
    case 'admin-clear-pin':
      if (window.confirm(t('clearPinConfirm'))) {
        await run(() => store.adminClearPin(id), t('pinCleared'));
        await loadAdmin();
      }
      break;
    case 'admin-active': {
      const active = el.dataset.active === 'true';
      if (active || window.confirm(t('deactivateConfirm'))) {
        await run(() => store.adminSetActive(id, active), active ? t('personReactivated') : t('personDeactivated'));
        await loadAdmin();
      }
      break;
    }
    case 'admin-link-copy':
      try {
        await navigator.clipboard.writeText(ui.admin.link.url);
        setFlash('ok', t('linkCopied'));
      } catch {
        root.querySelector('.link-box')?.select();
        return;
      }
      break;
    case 'admin-link-share':
      try { await navigator.share({ title: t('pageTitle'), url: ui.admin.link.url }); } catch { /* the person closed the share sheet */ }
      return;
    case 'admin-link-close':
      ui.admin.link = null; break;

    case 'reset-demo':
      if (!window.confirm(t('resetConfirm'))) return;
      await store.reset();
      await logout();
      break;
    default:
      return;
  }
  await render();
}

/** Runs a write and shows success or a readable error. */
async function run(write, successText) {
  try {
    await write();
    setFlash('ok', successText);
  } catch (error) {
    setFlash('error', errorText(error));
  }
}

async function handleSubmit(form) {
  const values = Object.fromEntries(new FormData(form));
  ui.formError = null;
  ui.loginError = null;

  switch (form.dataset.form) {
    case 'login': {
      const result = await store.signIn(values.email?.trim(), values.password);
      if (!result.ok) ui.loginError = result.reason;
      else if (result.needsMfa) ui.mfaPending = true;
      else if (!result.needsCompany) await afterSignIn();
      break;
    }
    case 'signup': {
      const v = {
        company: values.company?.trim() ?? '', owner: values.owner?.trim() ?? '',
        email: values.email?.trim() ?? '', code: values.code?.trim().toUpperCase() ?? '',
      };
      ui.signupValues = v;
      if (!v.company || !v.owner || !v.email) { ui.loginError = 'company_fields'; break; }
      if ((values.password ?? '').length < 8) { ui.loginError = 'weak'; break; }
      if (store.signupMode === 'invite_code' && !v.code) { ui.loginError = 'bad_code'; break; }
      const result = await store.signUp({ ...v, password: values.password, captchaToken: ui.captchaToken });
      ui.captchaToken = null;
      if (!result.ok) ui.loginError = result.reason;
      else if (result.checkEmail) Object.assign(ui, { signup: 'sent', loginError: null });
      else ui.loginError = null;
      break;
    }
    case 'create-company': {
      const result = await store.createCompany({
        company: values.company?.trim(), owner: values.owner?.trim(), code: values.code?.trim().toUpperCase(),
      });
      if (!result.ok) { ui.loginError = result.reason; break; }
      Object.assign(ui, { signup: null, signupValues: null });
      await afterSignIn();
      ui.tab = 'admin';
      await loadAdmin();
      setFlash('ok', t('companyCreated'));
      break;
    }
    case 'mfa': {
      const result = await store.verifyMfa(values.code?.trim());
      if (result.ok && !result.needsCompany) await afterSignIn();
      else if (!result.ok) ui.loginError = result.reason;
      break;
    }
    case 'mfa-enroll':
      if (await store.confirmMfa(ui.mfaEnroll.factorId, values.code?.trim())) {
        ui.mfaEnroll = null;
        ui.hasMfa = true;
        setFlash('ok', t('mfaOn'));
      } else {
        setFlash('error', t('loginError_mfa'));
      }
      break;
    case 'set-password': {
      if ((values.password ?? '').length < 8) { ui.loginError = 'weak'; break; }
      if (values.password !== values.password2) { ui.loginError = 'mismatch'; break; }
      const result = await store.setPassword(values.password);
      if (!result.ok) ui.loginError = result.reason;
      else if (result.needsMfa) ui.mfaPending = true;
      else { await afterSignIn(); setFlash('ok', t('passwordSaved')); }
      break;
    }
    case 'company':
      await run(() => store.adminUpdateCompany({ name: values.name, requirePresence: values.requirePresence === 'on' }), t('companySaved'));
      break;
    case 'retention':
      if (values.legalHold === 'on' && !values.legalHoldNote?.trim()) { setFlash('error', t('legalHoldNoteRequired')); break; }
      await run(() => store.adminSetRetention({ mode: values.mode, legalHold: values.legalHold === 'on', note: values.legalHoldNote }),
        t('retentionSaved'));
      await loadAdmin();
      break;
    case 'person': {
      const id = form.dataset.id || null;
      const staffRole = ['worker', 'manager'].includes(values.role);
      if (!values.name?.trim()) { ui.formError = t('nameRequired'); break; }
      if (staffRole && !(Number(values.weeklyHours) > 0 && Number(values.weeklyHours) <= 40)) { ui.formError = t('hoursInvalid'); break; }
      try {
        await store.adminSaveWorker({ id, name: values.name, role: values.role, schedule: staffRole ? values.schedule : null, weeklyHours: staffRole ? Number(values.weeklyHours) : null });
        setFlash('ok', id ? t('personUpdated') : t('personAdded'));
        ui.admin.editId = null;
      } catch (error) {
        ui.formError = errorText(error);
      }
      await loadAdmin();
      break;
    }
    case 'admin-invite': {
      const email = values.email?.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email ?? '')) { setFlash('error', t('adminError_bad_email')); break; }
      try { await showAccountLink(form.dataset.id, await store.adminAccountLink('invite', form.dataset.id, email)); } catch (error) { setFlash('error', errorText(error)); }
      break;
    }
    case 'reject': {
      const note = values.note?.trim();
      if (!note) { ui.formError = t('noteRequired'); break; }
      const correction = deriveCorrections(store.correctionActions()).find((c) => c.id === form.dataset.id);
      if (correction && canRespond(correction, ui.user)) {
        await run(() => store.appendCorrectionAction({ action: 'reject', correctionId: correction.id, by: ui.user.id, note }), t('status_rejected'));
      }
      ui.rejecting = null;
      break;
    }
    case 'propose':
      await submitProposal(form, values);
      break;
    case 'absence':
      if (!values.fromDate || !values.toDate || values.toDate < values.fromDate) { ui.formError = t('datesInvalid'); break; }
      await run(() => store.addAbsence(values), t('absenceSaved'));
      break;
    case 'pin':
      if (values.pin !== values.pin2) { ui.formError = t('pinMismatch'); break; }
      if (!/^[0-9]{4,6}$/.test(values.pin ?? '')) { ui.formError = t('pinFormat'); break; }
      try {
        await store.setMyPin(values.pin);
        ui.hasPin = true;
        setFlash('ok', t('pinSaved'));
      } catch (error) {
        ui.formError = errorText(error);
      }
      break;
    default:
      return;
  }
  await render();
}

async function submitProposal(form, values) {
  const workerId = form.dataset.worker;
  const { kind } = values;
  const reason = values.reason?.trim();
  const at = values.at ? fromInputValue(values.at) : null;

  if ((kind === KINDS.AMEND || kind === KINDS.VOID) && !values.target) ui.formError = t('punchRequired');
  else if ((kind === KINDS.AMEND || kind === KINDS.ADD) && !at) ui.formError = t('timeRequired');
  else if (at && at > store.now()) ui.formError = t('futureTime');
  else if (!reason) ui.formError = t('reasonRequired');
  if (ui.formError || !canPropose(ui.user, workerId)) return;

  await run(() => store.appendCorrectionAction({
    action: 'propose',
    correctionId: crypto.randomUUID(),
    kind,
    workerId,
    targetPunchId: kind === KINDS.ADD ? undefined : values.target,
    punchType: kind === KINDS.ADD ? values.punchType : undefined,
    at: kind === KINDS.VOID ? undefined : at,
    by: ui.user.id,
    note: reason,
  }), t('proposalSent'));
  if (ui.flash?.kind === 'ok') ui.proposeDraft = null;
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
  const person = event.target.closest('form[data-form="person"]');
  if (person) syncPersonFields(person);
});

document.addEventListener('keydown', (event) => {
  const pinOpen = ui.loginWorkerId || (ui.user?.role === ROLES.KIOSK && ui.kiosk.workerId && !ui.kiosk.status);
  if (!pinOpen) return;
  const press = (selector) => root.querySelector(selector)?.click();
  if (/^\d$/.test(event.key)) press(`[data-action="pin-key"][data-key="${event.key}"]`);
  if (event.key === 'Backspace') press('[data-action="pin-delete"]');
  if (event.key === 'Escape') press('[data-action="pin-cancel"], [data-action="kiosk-cancel"]');
});

['pointerdown', 'keydown'].forEach((type) => document.addEventListener(type, () => { ui.lastActivity = Date.now(); }));

window.addEventListener('online', async () => {
  if (!ui.user) return;
  if (ui.user.role === ROLES.KIOSK) {
    if (await flushKiosk().catch(() => false)) await render();
    return;
  }
  const sent = await flushQueue(store);
  if (sent) setFlash('ok', t('queueSent', { count: sent }));
  await store.refresh().catch(() => {});
  await render();
});

setInterval(async () => {
  root.querySelectorAll('.stamp-clock').forEach((el) => { el.textContent = formatTime(store.now()); });
  if (!ui.user) return;
  if (ui.user.role === ROLES.KIOSK) {
    const k = ui.kiosk;
    const stale = k.workerId && Date.now() - k.touchedAt > KIOSK_RESET_MS;
    if (stale) resetKiosk();
    const renewed = await refreshQr().catch(() => false);
    const flushed = await flushKiosk().catch(() => false);
    if (stale || renewed || flushed) await render();
  } else if (Date.now() - ui.lastActivity > IDLE_LOGOUT_MS) {
    await logout();
    await render();
  }
}, 5 * 1000);

// ---------------------------------------------------------------- start

async function start() {
  setLang(getLang());
  if (useSupabase) {
    const { SupabaseStore } = await import('./supabase-store.js');
    store = new SupabaseStore(SUPABASE);
  } else {
    const { DemoStore } = await import('./store.js'); // the demo store and its sample data only load in the demo
    store = new DemoStore();
  }
  try {
    await store.init();
    if (store.currentWorker) await afterSignIn();
  } catch (error) {
    setFlash('error', errorText(error));
  }
  await render();
}

start();
