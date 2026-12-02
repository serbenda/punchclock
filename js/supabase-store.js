// Supabase storage: same methods as DemoStore, backed by the database in
// supabase/migrations/. The database, not this file, enforces the rules:
// server time, append-only tables, who may clock in or answer a correction,
// the tablet PIN lock, the QR code, inspector access and Row Level Security.

import { loadLib } from './libs.js';
import { OfflineError } from './errors.js';

const { createClient } = await loadLib('supabase');

const PAGE = 1000; // PostgREST returns at most 1,000 rows per request

const toPunch = (r) => ({
  id: r.id, seq: Number(r.seq), workerId: r.worker_id, type: r.type, at: r.at,
  recordedAt: r.recorded_at, mode: r.mode, via: r.via, prevHash: r.prev_hash, hash: r.hash,
});

const toAction = (r) => ({
  id: r.id, seq: Number(r.seq), correctionId: r.correction_id, action: r.action, kind: r.kind,
  workerId: r.worker_id, targetPunchId: r.target_punch_id, punchType: r.punch_type, at: r.at,
  by: r.by_worker, note: r.note, recordedAt: r.recorded_at, prevHash: r.prev_hash, hash: r.hash,
});

const toWorker = (r) => ({
  id: r.id, name: r.name, role: r.role, schedule: r.schedule,
  weeklyHours: r.weekly_hours === null ? null : Number(r.weekly_hours), accessUntil: r.access_until,
});

const toAbsence = (r) => ({
  id: r.id, workerId: r.worker_id, kind: r.kind, fromDate: r.from_date, toDate: r.to_date,
  note: r.note, cancels: r.cancels, by: r.by_worker, recordedAt: r.recorded_at,
});

const toReceipt = (r) => ({
  id: r.id, workerId: r.worker_id, month: r.month, summaryHash: r.summary_hash, acknowledgedAt: r.acknowledged_at,
});

const toLog = (r) => ({ id: r.id, workerId: r.worker_id, action: r.action, detail: r.detail, at: r.at });

/** Network failures become OfflineError so the app can queue the punch. */
function raise(error) {
  const message = String(error?.message ?? error);
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(message)) throw new OfflineError();
  throw error;
}

const emptyState = () => ({
  company: { name: '' }, workers: [], punches: [], correctionActions: [], absences: [], receipts: [], accessLog: [],
});

export class SupabaseStore {
  constructor({ url, publishableKey, captchaSiteKey }) {
    this.mode = 'supabase';
    // An invite or password-reset link lands here with "type=invite|recovery"
    // in the URL; the person must then choose their password.
    this.passwordSetup = /type=(invite|recovery)/.test(window.location.hash);
    this.client = createClient(url, publishableKey, { auth: { persistSession: true, detectSessionInUrl: true } });
    this.state = emptyState();
    this.currentWorker = null;
    this.captchaSiteKey = captchaSiteKey ?? null;
    this.signupMode = 'closed';
    // Set when a signed-in account has no company yet (it has just signed up).
    this.pendingCompany = null;
  }

  async init() {
    this.signupMode = await this.client.rpc('signup_mode').then(({ data }) => data ?? 'closed', () => 'closed');
    const { data } = await this.client.auth.getSession();
    if (!data.session) this.passwordSetup = false;
    if (data.session && !this.passwordSetup && !(await this.needsMfa())) {
      await this.loadSession();
      if (!this.currentWorker) await this.checkPendingCompany();
    }
    // The confirmation link of a sign-up leaves its tokens in the address.
    if (/type=signup/.test(window.location.hash)) window.history.replaceState(null, '', window.location.pathname);
  }

  // ---------------------------------------------------------------- a company signs itself up

  /** Creates the login account; the company is created once the email is confirmed. */
  async signUp({ email, password, company, owner, code, captchaToken }) {
    const { data, error } = await this.client.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
        data: { company_name: company, owner_name: owner, signup_code: code ?? null },
        captchaToken: captchaToken || undefined,
      },
    });
    if (error) {
      const message = error.message ?? '';
      if (/already|registered/i.test(message)) return { ok: false, reason: 'email_taken' };
      if (/password/i.test(message)) return { ok: false, reason: 'weak' };
      if (/captcha/i.test(message)) return { ok: false, reason: 'captcha' };
      if (/not allowed|disabled/i.test(message)) return { ok: false, reason: 'signup_closed' };
      return { ok: false, reason: 'signup_failed' };
    }
    // With email confirmation on (the hosted set-up), there is no session yet.
    if (!data.session) return { ok: true, checkEmail: true };
    await this.checkPendingCompany();
    return { ok: true, needsCompany: true };
  }

  async checkPendingCompany() {
    const { data } = await this.client.rpc('can_create_company');
    if (!data) { this.pendingCompany = null; return false; }
    const { data: user } = await this.client.auth.getUser();
    const meta = user?.user?.user_metadata ?? {};
    this.pendingCompany = {
      company: meta.company_name ?? '', owner: meta.owner_name ?? '', code: meta.signup_code ?? '',
      email: user?.user?.email ?? '',
    };
    return true;
  }

  async createCompany({ company, owner, code }) {
    const { error } = await this.client.rpc('create_company', { p_company: company, p_owner: owner, p_code: code || null });
    if (error) {
      const message = error.message ?? '';
      if (/invitation code/i.test(message)) return { ok: false, reason: 'bad_code' };
      if (/closed/i.test(message)) return { ok: false, reason: 'signup_closed' };
      if (/required|too long/i.test(message)) return { ok: false, reason: 'company_fields' };
      raise(error);
    }
    this.pendingCompany = null;
    await this.loadSession();
    this.logAccess('login');
    return { ok: true };
  }

  /** Sets the password chosen after opening an invite or reset link. */
  async setPassword(password) {
    const { error } = await this.client.auth.updateUser({ password });
    if (error) return { ok: false, reason: /weak|short|characters/i.test(error.message) ? 'weak' : 'auth' };
    this.passwordSetup = false;
    window.history.replaceState(null, '', window.location.pathname);
    if (await this.needsMfa()) return { ok: true, needsMfa: true };
    return this.finishSignIn();
  }

  // ---------------------------------------------------------------- sign-in and two-factor

  /** Email and password. Returns { ok, needsMfa } or { ok: false, reason }. */
  async signIn(email, password) {
    const { error } = await this.client.auth.signInWithPassword({ email, password });
    if (error) return { ok: false, reason: 'auth' };
    if (await this.needsMfa()) return { ok: true, needsMfa: true };
    return this.finishSignIn();
  }

  async needsMfa() {
    const { data } = await this.client.auth.mfa.getAuthenticatorAssuranceLevel();
    return data?.nextLevel === 'aal2' && data?.currentLevel !== 'aal2';
  }

  /** Second step for managers who enrolled an authenticator app. */
  async verifyMfa(code) {
    const { data: factors } = await this.client.auth.mfa.listFactors();
    const factor = factors?.totp?.find((f) => f.status === 'verified');
    if (!factor) return { ok: false, reason: 'auth' };
    const { error } = await this.client.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (error) return { ok: false, reason: 'mfa' };
    return this.finishSignIn();
  }

  async finishSignIn() {
    await this.loadSession();
    if (!this.currentWorker && await this.checkPendingCompany()) return { ok: true, needsCompany: true };
    if (!this.currentWorker) {
      await this.signOut();
      return { ok: false, reason: 'unlinked' };
    }
    this.logAccess('login');
    return { ok: true };
  }

  /** Starts enrolling an authenticator app; returns the QR code (SVG) to scan. */
  async enrollMfa() {
    const { data, error } = await this.client.auth.mfa.enroll({ factorType: 'totp' });
    if (error) throw error;
    return { factorId: data.id, qrSvg: data.totp.qr_code, secret: data.totp.secret };
  }

  async confirmMfa(factorId, code) {
    const { error } = await this.client.auth.mfa.challengeAndVerify({ factorId, code });
    return !error;
  }

  async hasMfa() {
    const { data } = await this.client.auth.mfa.listFactors();
    return Boolean(data?.totp?.some((f) => f.status === 'verified'));
  }

  /** With `everywhere`, every session of this account ends, on every device (a lost phone, a shared one). */
  async signOut({ everywhere = false } = {}) {
    await this.client.auth.signOut({ scope: everywhere ? 'global' : 'local' });
    this.currentWorker = null;
    this.pendingCompany = null;
    this.state = emptyState();
  }

  async loadSession() {
    const { data, error } = await this.client.rpc('current_worker');
    if (error) raise(error);
    this.currentWorker = data?.id ? toWorker(data) : null;
    if (this.currentWorker) await this.refresh();
  }

  // ---------------------------------------------------------------- reading

  async fetchAll(table, orderBy, columns = '*') {
    const rows = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await this.client.from(table).select(columns).order(orderBy).range(from, from + PAGE - 1);
      if (error) raise(error);
      rows.push(...data);
      if (data.length < PAGE) return rows;
    }
  }

  /** Reloads everything this user may see; Row Level Security filters it. */
  async refresh() {
    if (!this.currentWorker) return;
    const staff = ['manager', 'inspector'].includes(this.currentWorker.role);
    const kiosk = this.currentWorker.role === 'kiosk';
    const representative = this.currentWorker.role === 'representative'; // no absences or receipts
    const [companies, workers, punches, actions, absences, receipts, log] = await Promise.all([
      this.fetchAll('companies', 'name'),
      this.fetchAll('workers', 'name', 'id, name, role, schedule, weekly_hours, access_until'),
      kiosk ? [] : this.fetchAll('punches', 'seq'),
      kiosk ? [] : this.fetchAll('correction_actions', 'seq'),
      kiosk || representative ? [] : this.fetchAll('absences', 'recorded_at'),
      kiosk || representative ? [] : this.fetchAll('summary_receipts', 'acknowledged_at'),
      staff ? this.client.from('access_log').select('*').order('at', { ascending: false }).limit(100)
        .then(({ data, error }) => (error ? raise(error) : data)) : [],
    ]);
    this.state = {
      company: { name: companies[0]?.name ?? '', requirePresence: Boolean(companies[0]?.require_presence) },
      workers: workers.map(toWorker),
      punches: punches.map(toPunch),
      correctionActions: actions.map(toAction),
      absences: absences.map(toAbsence),
      receipts: receipts.map(toReceipt),
      accessLog: log.map(toLog),
    };
  }

  /** Display clock only: the time that counts is set by the database server. */
  now() { return new Date(); }

  get company() { return this.state.company; }
  get workers() { return this.state.workers; }

  findWorker(id) {
    return this.state.workers.find((w) => w.id === id) ?? null;
  }

  punches() { return [...this.state.punches]; }
  correctionActions() { return [...this.state.correctionActions]; }
  absences() { return [...this.state.absences]; }
  receipts() { return [...this.state.receipts]; }
  accessLog() { return [...this.state.accessLog]; }

  headHash() {
    return this.state.punches.at(-1)?.hash ?? null;
  }

  // ---------------------------------------------------------------- writing

  async rpc(name, args) {
    if (navigator.onLine === false) throw new OfflineError();
    const { data, error } = await this.client.rpc(name, args);
    if (error) raise(error);
    return data;
  }

  async insert(table, row) {
    if (navigator.onLine === false) throw new OfflineError();
    const { data, error } = await this.client.from(table).insert(row).select().single();
    if (error) raise(error);
    return data;
  }

  /** The database sets the time, sequence and hash. */
  async appendPunch({ workerId, type }) {
    const entry = toPunch(await this.insert('punches', { worker_id: workerId, type }));
    this.state.punches.push(entry);
    return entry;
  }

  async appendCorrectionAction(fields) {
    const entry = toAction(await this.insert('correction_actions', {
      correction_id: fields.correctionId,
      action: fields.action,
      kind: fields.kind ?? null,
      worker_id: fields.workerId ?? this.currentWorker.id, // replaced by the proposal's worker for answers
      target_punch_id: fields.targetPunchId ?? null,
      punch_type: fields.punchType ?? null,
      at: fields.at ? new Date(fields.at).toISOString() : null,
      by_worker: this.currentWorker.id,
      note: fields.note ?? null,
    }));
    this.state.correctionActions.push(entry);
    return entry;
  }

  async verify() {
    const rows = await this.rpc('verify_chains');
    const pick = (ledger) => {
      const row = rows.find((r) => r.ledger === ledger);
      return { ok: row.ok, checked: Number(row.checked), brokenAt: row.broken_at === null ? null : Number(row.broken_at) };
    };
    return { punches: pick('punches'), corrections: pick('corrections') };
  }

  async kioskVerify(workerId, pin) {
    return this.rpc('kiosk_verify', { p_worker: workerId, p_pin: pin });
  }

  async kioskPunch(workerId, pin, type) {
    return this.rpc('kiosk_punch', { p_worker: workerId, p_pin: pin, p_type: type });
  }

  async kioskOfflinePunch({ ref, workerId, type, at, note }) {
    return this.rpc('kiosk_offline_punch', { p_ref: ref, p_worker: workerId, p_type: type, p_at: at, p_note: note });
  }

  async kioskQr() {
    const data = await this.rpc('kiosk_qr');
    return { code: data.code, expiresAt: data.expires_at };
  }

  async punchWithCode(type, code) {
    const result = await this.rpc('punch_with_code', { p_type: type, p_code: code });
    if (result.ok) await this.refresh();
    return result;
  }

  async setMyPin(pin) {
    if (!/^[0-9]{4,6}$/.test(pin)) throw new Error('pin_format');
    await this.rpc('set_my_pin', { p_pin: pin });
  }

  async hasPin() {
    return this.rpc('has_pin');
  }

  async setInspectorAccess(workerId, days) {
    const until = await this.rpc('set_inspector_access', { p_worker: workerId, p_days: days });
    await this.refresh();
    return until;
  }

  /** Best effort: a failed log write never blocks the person. */
  logAccess(action, detail = {}) {
    this.client.rpc('log_access', { p_action: action, p_detail: detail }).then(() => {}, () => {});
  }

  async addAbsence({ workerId, kind, fromDate, toDate, note }) {
    const row = toAbsence(await this.insert('absences', {
      worker_id: workerId, kind, from_date: fromDate, to_date: toDate, note: note || null, by_worker: this.currentWorker.id,
    }));
    this.state.absences.push(row);
    return row;
  }

  async cancelAbsence(id) {
    const original = this.state.absences.find((a) => a.id === id);
    const row = toAbsence(await this.insert('absences', {
      worker_id: original.workerId, kind: original.kind, from_date: original.fromDate, to_date: original.toDate,
      cancels: id, by_worker: this.currentWorker.id,
    }));
    this.state.absences.push(row);
    return row;
  }

  async acknowledgeSummary({ workerId, month, summaryHash }) {
    const row = toReceipt(await this.insert('summary_receipts', { worker_id: workerId, month, summary_hash: summaryHash }));
    this.state.receipts.push(row);
    return row;
  }

  // ---------------------------------------------------------------- administration (managers)

  async adminStaff() {
    const rows = await this.rpc('admin_staff');
    return rows.map((r) => ({
      id: r.id, name: r.name, role: r.role, schedule: r.schedule,
      weeklyHours: r.weekly_hours === null ? null : Number(r.weekly_hours),
      active: r.active, accessUntil: r.access_until, email: r.email,
      accountConfirmed: r.account_confirmed, hasPin: r.has_pin, pinLocked: r.pin_locked,
    }));
  }

  async retentionStatus() {
    return this.rpc('retention_status');
  }

  async adminSetRetention({ mode, legalHold, note }) {
    await this.rpc('admin_set_retention', { p_mode: mode, p_legal_hold: Boolean(legalHold), p_note: note ?? null });
  }

  async retentionPurgeNow() {
    const result = await this.rpc('retention_purge_now');
    await this.refresh();
    return result;
  }

  async adminUpdateCompany({ name, requirePresence }) {
    await this.rpc('admin_update_company', { p_name: name, p_require_presence: Boolean(requirePresence) });
    await this.refresh();
  }

  async adminSaveWorker({ id, name, role, schedule, weeklyHours }) {
    const saved = await this.rpc('admin_save_worker', {
      p_id: id || null, p_name: name, p_role: role,
      p_schedule: schedule || null, p_weekly_hours: [null, undefined, ''].includes(weeklyHours) ? null : Number(weeklyHours),
    });
    await this.refresh();
    return saved;
  }

  async adminSetActive(workerId, active) {
    await this.rpc('admin_set_active', { p_worker: workerId, p_active: active });
    await this.refresh();
  }

  async adminClearPin(workerId) {
    await this.rpc('admin_clear_pin', { p_worker: workerId });
  }

  async adminUnlockPin(workerId) {
    await this.rpc('admin_unlock_pin', { p_worker: workerId });
  }

  /**
   * Asks the server (Edge Function `admin-accounts`) for a one-time link:
   * 'invite' creates the login account, 'reset' lets the person set a new
   * password. Returns { link } or { error }.
   */
  async adminAccountLink(action, workerId, email) {
    if (navigator.onLine === false) throw new OfflineError();
    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const { data, error } = await this.client.functions.invoke('admin-accounts', {
      body: { action, workerId, email, redirectTo },
    });
    if (!error) return data;
    try {
      const body = await error.context.json();
      return { error: body.error ?? 'server' };
    } catch {
      return { error: 'server' };
    }
  }
}
