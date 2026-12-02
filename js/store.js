// Demo storage: keeps everything in the browser's localStorage.
//
// It offers the same methods as SupabaseStore and mirrors the database rules
// in supabase/migrations/, so the whole app can be tried without a server.
// The store only exposes *append* operations for records: there is no method
// to edit or delete a punch, a correction step, an absence or a receipt.
//
// Data minimisation (GDPR art. 5.1.c): per worker we keep only a name, a role,
// the type of contract and the contracted weekly hours.

import { sealEntry, verifyChain, sha256Hex } from './ledger.js';

const YEAR_MS = 365.25 * 24 * 3600 * 1000;
const RETENTION_MS = 4 * YEAR_MS; // Workers' Statute art. 34.9; migration 009 uses '4 years'
import { seedDemo } from './seed.js';
import { canSeeAbsences } from './roles.js';
import { OfflineError } from './errors.js';

const STORAGE_KEY = 'punchclock.demo.v2';
const QR_WINDOW_MS = 30 * 1000;
const PIN_LOCK = { attempts: 5, minutes: 15 };

export { OfflineError };

export class DemoStore {
  // The demo has its own people; companies sign up only in the real version.
  signupMode = 'closed';
  pendingCompany = null;

  constructor(storage = globalThis.localStorage) {
    this.mode = 'demo';
    this.storage = storage;
    this.state = null;
    this.currentWorker = null;
  }

  async init() {
    const raw = this.storage.getItem(STORAGE_KEY);
    if (raw) this.state = JSON.parse(raw);
    else await this.reset();
  }

  async reset() {
    this.state = {
      company: null, workers: [], punches: [], correctionActions: [],
      absences: [], receipts: [], accessLog: [], pinAttempts: [], qrSecret: crypto.randomUUID(),
    };
    this.currentWorker = null;
    await seedDemo(this);
    this.save();
  }

  save() {
    this.storage.setItem(STORAGE_KEY, JSON.stringify(this.state));
  }

  async refresh() {}

  /** The official time of every record. Phase 2 uses the database server's clock. */
  now() { return new Date(); }

  get company() { return this.state.company; }
  get workers() { return this.state.workers; }

  setCompany(company) { this.state.company = company; }
  addWorker(worker) { this.state.workers.push(worker); }

  findWorker(id) {
    return this.state.workers.find((w) => w.id === id) ?? null;
  }

  // ---------------------------------------------------------------- sign-in

  /** Demo sign-in with name and PIN. Inspectors only while access is granted. */
  async signInWithPin(workerId, pin) {
    const worker = this.findWorker(workerId);
    if (!worker || worker.active === false || !worker.pin || worker.pin !== pin) return { ok: false, reason: 'wrong_pin' };
    if (worker.role === 'inspector' && !(new Date(worker.accessUntil) > this.now())) {
      return { ok: false, reason: 'no_access' };
    }
    this.currentWorker = worker;
    this.logAccess('login');
    return { ok: true };
  }

  async signOut() {
    this.currentWorker = null;
  }

  // ---------------------------------------------------------------- punches and corrections

  punches() { return [...this.state.punches]; }
  correctionActions() { return [...this.state.correctionActions]; }

  /** Records a punch. `at` and `recordedAt` are only passed when seeding. */
  async appendPunch({ id, workerId, type, at, via = 'app' }, { recordedAt } = {}) {
    if (globalThis.navigator && navigator.onLine === false) throw new OfflineError();
    if (via === 'app' && !recordedAt && this.state.company?.requirePresence) {
      throw new Error('presence required: clock in on the bar tablet or scan its QR code');
    }
    const now = this.now();
    const entry = await sealEntry({
      id: id ?? crypto.randomUUID(),
      workerId,
      type,
      at: new Date(at ?? now).toISOString(),
      recordedAt: new Date(recordedAt ?? now).toISOString(),
      mode: 'onsite',
      via,
    }, this.state.punches.at(-1) ?? null);
    this.state.punches.push(entry);
    this.save();
    return entry;
  }

  async appendCorrectionAction(fields, { recordedAt } = {}) {
    if (globalThis.navigator && navigator.onLine === false) throw new OfflineError();
    const entry = await sealEntry({
      ...fields,
      by: fields.by ?? this.currentWorker?.id,
      at: fields.at ? new Date(fields.at).toISOString() : undefined,
      recordedAt: new Date(recordedAt ?? this.now()).toISOString(),
    }, this.state.correctionActions.at(-1) ?? null);
    this.state.correctionActions.push(entry);
    this.informRepresentatives(entry);
    this.save();
    return entry;
  }

  /** Same as the database: a worker's disagreement is logged as reported to the representatives. */
  informRepresentatives(entry) {
    if (entry.action !== 'reject' || !this.currentWorker) return;
    const proposal = this.state.correctionActions.find((a) => a.correctionId === entry.correctionId && a.action === 'propose');
    if (!proposal || proposal.by === proposal.workerId) return;
    const representatives = this.state.workers.filter((w) => w.role === 'representative' && w.active !== false).length;
    this.logAccess('dispute_to_representatives', { correction: entry.correctionId, worker: proposal.workerId, representatives });
  }

  async verify() {
    this.logAccess('verify');
    return {
      punches: await verifyChain(this.state.punches),
      corrections: await verifyChain(this.state.correctionActions),
    };
  }

  headHash() {
    return this.state.punches.at(-1)?.hash ?? null;
  }

  // ---------------------------------------------------------------- bar tablet and QR code

  /** State from the latest raw punch, as the database computes it. */
  workerState(workerId) {
    const last = [...this.state.punches].reverse().find((p) => p.workerId === workerId);
    if (!last || last.type === 'clock_out') return { state: 'out' };
    if (last.type === 'break_start') return { state: 'break', since: last.at };
    const lastIn = [...this.state.punches].reverse().find((p) => p.workerId === workerId && p.type === 'clock_in');
    return { state: 'working', since: lastIn?.at };
  }

  async kioskVerify(workerId, pin) {
    if (globalThis.navigator && navigator.onLine === false) throw new OfflineError();
    const target = this.findWorker(workerId);
    if (!target || !['worker', 'manager'].includes(target.role)) return { ok: false, reason: 'unknown_worker' };
    if (target.active === false) return { ok: false, reason: 'unknown_worker' };
    if (this.pinLocked(workerId)) return { ok: false, reason: 'locked' };
    const ok = Boolean(target.pin) && target.pin === pin;
    this.state.pinAttempts.push({ workerId, ok, at: this.now().toISOString() });
    this.save();
    if (!ok) return { ok: false, reason: 'wrong_pin' };
    return { ok: true, name: target.name, ...this.workerState(workerId) };
  }

  /** Five failures since the last success (or a manager's unlock), within 15 minutes. */
  pinLocked(workerId) {
    const attempts = this.state.pinAttempts.filter((a) => a.workerId === workerId);
    const lastOk = Math.max(0, ...attempts.filter((a) => a.ok).map((a) => new Date(a.at).getTime()));
    const since = Math.max(this.now().getTime() - PIN_LOCK.minutes * 60 * 1000, lastOk);
    return attempts.filter((a) => !a.ok && new Date(a.at).getTime() > since).length >= PIN_LOCK.attempts;
  }

  /** Same as the database: the tablet's offline punch becomes the person's own proposal to add it. */
  async kioskOfflinePunch({ ref, workerId, type, at, note }) {
    const target = this.findWorker(workerId);
    if (!target || !['worker', 'manager'].includes(target.role) || target.active === false) return { ok: false, reason: 'unknown_worker' };
    if (this.state.correctionActions.some((a) => a.correctionId === ref)) return { ok: true, duplicate: true };
    const when = new Date(Math.min(new Date(at).getTime(), this.now().getTime()));
    await this.appendCorrectionAction({ action: 'propose', correctionId: ref, kind: 'add', workerId, punchType: type, at: when, note, by: workerId });
    return { ok: true, name: target.name };
  }

  async kioskPunch(workerId, pin, type) {
    const check = await this.kioskVerify(workerId, pin);
    if (!check.ok) return check;
    const entry = await this.appendPunch({ workerId, type, via: 'kiosk' });
    return { ok: true, at: entry.at, type, name: check.name };
  }

  async qrCodeFor(windowIndex) {
    return (await sha256Hex(`${this.state.qrSecret}:${windowIndex}`)).slice(0, 10);
  }

  /** Code shown on the tablet; changes every 30 seconds. */
  async kioskQr() {
    const w = Math.floor(this.now().getTime() / QR_WINDOW_MS);
    return { code: await this.qrCodeFor(w), expiresAt: new Date((w + 1) * QR_WINDOW_MS).toISOString() };
  }

  /** Clocking in from a phone with the tablet's code (valid up to 60 s). */
  async punchWithCode(type, code) {
    const w = Math.floor(this.now().getTime() / QR_WINDOW_MS);
    const valid = [await this.qrCodeFor(w), await this.qrCodeFor(w - 1)];
    if (!valid.includes(code)) return { ok: false, reason: 'expired_code' };
    const entry = await this.appendPunch({ workerId: this.currentWorker.id, type, via: 'qr' });
    return { ok: true, at: entry.at, type };
  }

  async setMyPin(pin) {
    if (!/^[0-9]{4,6}$/.test(pin)) throw new Error('pin_format');
    this.currentWorker.pin = pin;
    this.findWorker(this.currentWorker.id).pin = pin;
    this.logAccess('pin_changed');
    this.save();
  }

  async hasPin() {
    return Boolean(this.findWorker(this.currentWorker?.id)?.pin);
  }

  // ---------------------------------------------------------------- inspectorate access and log

  async setInspectorAccess(workerId, days) {
    const inspector = this.findWorker(workerId);
    if (inspector?.role !== 'inspector') throw new Error('unknown inspector');
    const until = days > 0 ? new Date(this.now().getTime() + Math.min(days, 90) * 86400000) : this.now();
    inspector.accessUntil = until.toISOString();
    this.logAccess(days > 0 ? 'inspector_access_granted' : 'inspector_access_revoked', { inspector: workerId });
    this.save();
    return until;
  }

  logAccess(action, detail = {}) {
    if (!this.currentWorker) return;
    this.state.accessLog.push({ id: this.state.accessLog.length + 1, workerId: this.currentWorker.id, action, detail, at: this.now().toISOString() });
    this.save();
  }

  accessLog() { return [...this.state.accessLog].reverse(); }

  // ---------------------------------------------------------------- absences and receipts

  absences() { return this.currentWorker && !canSeeAbsences(this.currentWorker) ? [] : [...this.state.absences]; }

  /** Absences are append-only: cancelling one adds a row that points to it. */
  async addAbsence({ workerId, kind, fromDate, toDate, note }, { recordedAt, by } = {}) {
    if (toDate < fromDate) throw new Error('dates');
    const row = {
      id: crypto.randomUUID(), workerId, kind, fromDate, toDate, note: note || null, cancels: null,
      by: by ?? this.currentWorker.id, recordedAt: new Date(recordedAt ?? this.now()).toISOString(),
    };
    this.state.absences.push(row);
    this.save();
    return row;
  }

  async cancelAbsence(id) {
    const original = this.state.absences.find((a) => a.id === id && !a.cancels);
    if (!original) throw new Error('unknown absence');
    const row = { ...original, id: crypto.randomUUID(), cancels: id, by: this.currentWorker.id, recordedAt: this.now().toISOString() };
    this.state.absences.push(row);
    this.save();
    return row;
  }

  receipts() { return this.currentWorker && !canSeeAbsences(this.currentWorker) ? [] : [...this.state.receipts]; }

  async acknowledgeSummary({ workerId, month, summaryHash }, { acknowledgedAt } = {}) {
    const exists = this.state.receipts.some((r) => r.workerId === workerId && r.month === month && r.summaryHash === summaryHash);
    if (exists) return null;
    const row = { id: crypto.randomUUID(), workerId, month, summaryHash, acknowledgedAt: new Date(acknowledgedAt ?? this.now()).toISOString() };
    this.state.receipts.push(row);
    this.save();
    return row;
  }

  // ---------------------------------------------------------------- administration (managers)

  requireManager() {
    if (this.currentWorker?.role !== 'manager') throw new Error('only a manager can administer the company');
  }

  async adminStaff() {
    this.requireManager();
    const rank = (w) => (w.active === false ? 10 : 0) + ({ kiosk: 2, inspector: 1, representative: 1 }[w.role] ?? 0);
    return [...this.state.workers]
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
      .map((w) => ({
        id: w.id, name: w.name, role: w.role, schedule: w.schedule, weeklyHours: w.weeklyHours,
        active: w.active !== false, accessUntil: w.accessUntil, email: w.email ?? null,
        accountConfirmed: Boolean(w.pin), hasPin: Boolean(w.pin), pinLocked: this.pinLocked(w.id),
      }));
  }

  async adminUpdateCompany({ name, requirePresence }) {
    this.requireManager();
    if (!name?.trim()) throw new Error('the company needs a name');
    const before = { ...this.state.company };
    this.state.company = { ...this.state.company, name: name.trim(), requirePresence: Boolean(requirePresence) };
    this.logAccess('company_updated', { before, after: this.state.company });
    this.save();
  }

  // Retention (P07). The demo's records are recent, so there is never anything to delete: the
  // status is real, and the delete only checks the same rules as the server.
  async retentionStatus() {
    this.requireManager();
    const company = this.state.company ?? {};
    const cutoff = Date.now() - RETENTION_MS;
    const rows = [...this.state.punches, ...this.state.correctionActions];
    const oldest = rows.reduce((min, r) => Math.min(min, Date.parse(r.recordedAt)), Infinity);
    return {
      mode: company.retentionMode ?? 'ask',
      legalHold: Boolean(company.legalHold),
      legalHoldNote: company.legalHoldNote ?? null,
      oldest: Number.isFinite(oldest) ? new Date(oldest).toISOString() : null,
      due: rows.filter((r) => Date.parse(r.recordedAt) < cutoff).length,
      forcedAt: Number.isFinite(oldest) ? new Date(oldest + 10 * YEAR_MS).toISOString() : null,
      lastPurge: null,
    };
  }

  async adminSetRetention({ mode, legalHold, note }) {
    this.requireManager();
    if (!['ask', 'auto'].includes(mode)) throw new Error('unknown retention mode');
    if (legalHold && !note?.trim()) throw new Error('a legal hold needs a reason');
    const c = this.state.company;
    const before = { mode: c.retentionMode ?? 'ask', legal_hold: Boolean(c.legalHold), note: c.legalHoldNote ?? null };
    this.state.company = { ...c, retentionMode: mode, legalHold: Boolean(legalHold), legalHoldNote: legalHold ? note.trim() : null };
    this.logAccess('retention_updated', { before, after: { mode, legal_hold: Boolean(legalHold), note: legalHold ? note.trim() : null } });
    this.save();
  }

  async retentionPurgeNow() {
    this.requireManager();
    if (this.state.company?.legalHold) throw new Error('legal hold: nothing is deleted while it is on');
    const result = { punches: 0, corrections: 0, absences: 0, receipts: 0, access_log: 0, pin_attempts: 0 };
    this.logAccess('retention_purge', result);
    this.save();
    return result;
  }

  async adminSaveWorker({ id, name, role, schedule, weeklyHours }) {
    this.requireManager();
    const staff = role === 'worker' || role === 'manager';
    if (!name?.trim()) throw new Error('a name is required');
    if (staff && (!['full', 'part'].includes(schedule) || !(weeklyHours > 0 && weeklyHours <= 40))) {
      throw new Error('staff need a contract type and weekly hours between 1 and 40');
    }
    const fields = { name: name.trim(), role, schedule: staff ? schedule : null, weeklyHours: staff ? Number(weeklyHours) : null };
    if (!id) {
      const worker = { id: crypto.randomUUID(), ...fields, pin: null, active: true, accessUntil: null };
      this.state.workers.push(worker);
      this.logAccess('worker_created', { worker: worker.id });
      this.save();
      return worker.id;
    }
    const worker = this.findWorker(id);
    if (!worker) throw new Error('unknown worker');
    if (worker.id === this.currentWorker.id && role !== 'manager') throw new Error('you cannot remove your own manager role');
    const before = { name: worker.name, role: worker.role, schedule: worker.schedule, weeklyHours: worker.weeklyHours };
    Object.assign(worker, fields);
    this.logAccess('worker_updated', { worker: id, before, after: fields });
    this.save();
    return id;
  }

  async adminSetActive(workerId, active) {
    this.requireManager();
    if (workerId === this.currentWorker.id && !active) throw new Error('you cannot deactivate yourself');
    this.findWorker(workerId).active = active;
    this.logAccess(active ? 'worker_activated' : 'worker_deactivated', { worker: workerId });
    this.save();
  }

  async adminClearPin(workerId) {
    this.requireManager();
    this.findWorker(workerId).pin = null;
    this.logAccess('pin_cleared', { worker: workerId });
    this.save();
  }

  async adminUnlockPin(workerId) {
    this.requireManager();
    this.state.pinAttempts.push({ workerId, ok: true, at: this.now().toISOString() });
    this.logAccess('pin_unlocked', { worker: workerId });
    this.save();
  }

  /**
   * The demo has no email accounts: "creating an account" gives the person a
   * temporary PIN shown once to the manager, which they change in Settings.
   * The real version returns a one-time link instead (see SupabaseStore).
   */
  async adminAccountLink(action, workerId, email) {
    this.requireManager();
    const worker = this.findWorker(workerId);
    if (!worker || worker.active === false) return { error: 'unknown_worker' };
    if (action === 'invite' && email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: 'bad_email' };
    const pin = String(Math.floor(1000 + Math.random() * 9000));
    worker.pin = pin;
    if (email) worker.email = email.trim().toLowerCase();
    this.logAccess(action === 'invite' ? 'account_invited' : 'password_reset_link', { worker: workerId });
    this.save();
    return { demoPin: pin };
  }
}
