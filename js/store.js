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
import { seedDemo } from './seed.js';

const STORAGE_KEY = 'punchclock.demo.v2';
const QR_WINDOW_MS = 30 * 1000;
const PIN_LOCK = { attempts: 5, minutes: 15 };

/** Thrown when there is no connection, so the app can queue the punch. */
export class OfflineError extends Error {
  constructor() { super('offline'); this.offline = true; }
}

export class DemoStore {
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
    if (!worker || worker.pin !== pin) return { ok: false, reason: 'wrong_pin' };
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
    this.save();
    return entry;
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
    const target = this.findWorker(workerId);
    if (!target || !['worker', 'manager'].includes(target.role)) return { ok: false, reason: 'unknown_worker' };
    const since = this.now().getTime() - PIN_LOCK.minutes * 60 * 1000;
    const failures = this.state.pinAttempts.filter((a) => a.workerId === workerId && !a.ok && new Date(a.at) > since).length;
    if (failures >= PIN_LOCK.attempts) return { ok: false, reason: 'locked' };
    const ok = target.pin === pin;
    this.state.pinAttempts.push({ workerId, ok, at: this.now().toISOString() });
    this.save();
    if (!ok) return { ok: false, reason: 'wrong_pin' };
    return { ok: true, name: target.name, ...this.workerState(workerId) };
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

  absences() { return [...this.state.absences]; }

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

  receipts() { return [...this.state.receipts]; }

  async acknowledgeSummary({ workerId, month, summaryHash }, { acknowledgedAt } = {}) {
    const exists = this.state.receipts.some((r) => r.workerId === workerId && r.month === month && r.summaryHash === summaryHash);
    if (exists) return null;
    const row = { id: crypto.randomUUID(), workerId, month, summaryHash, acknowledgedAt: new Date(acknowledgedAt ?? this.now()).toISOString() };
    this.state.receipts.push(row);
    this.save();
    return row;
  }
}
