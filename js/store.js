// Demo storage: keeps everything in the browser's localStorage.
//
// The store only exposes *append* operations: there is no method to edit or
// delete a punch or a correction step. Phase 2 replaces this class with a
// Supabase-backed store that offers the same methods, where the database
// itself refuses UPDATE and DELETE (see supabase/migrations/).
//
// Data minimisation (GDPR art. 5.1.c): per worker we keep only a name, a role,
// the type of contract and the contracted weekly hours.

import { sealEntry, verifyChain } from './ledger.js';
import { seedDemo } from './seed.js';

const STORAGE_KEY = 'punchclock.demo.v1';

export class DemoStore {
  constructor(storage = window.localStorage) {
    this.storage = storage;
    this.state = null;
  }

  async init() {
    const raw = this.storage.getItem(STORAGE_KEY);
    if (raw) {
      this.state = JSON.parse(raw);
    } else {
      await this.reset();
    }
  }

  async reset() {
    this.state = { company: null, workers: [], punches: [], correctionActions: [] };
    await seedDemo(this);
    this.save();
  }

  save() {
    this.storage.setItem(STORAGE_KEY, JSON.stringify(this.state));
  }

  /**
   * The official time of every record. In the demo it comes from this device;
   * in phase 2 it comes from the database server (`now()`), so it can't be faked.
   */
  now() {
    return new Date();
  }

  get company() { return this.state.company; }
  get workers() { return this.state.workers; }

  setCompany(company) { this.state.company = company; }
  addWorker(worker) { this.state.workers.push(worker); }

  findWorker(id) {
    return this.state.workers.find((w) => w.id === id) ?? null;
  }

  checkPin(workerId, pin) {
    return this.findWorker(workerId)?.pin === pin;
  }

  punches() { return [...this.state.punches]; }
  correctionActions() { return [...this.state.correctionActions]; }

  /** Records a punch. `at` defaults to now; only seeding passes it explicitly. */
  async appendPunch({ id, workerId, type, at }, { recordedAt } = {}) {
    const now = this.now();
    const entry = await sealEntry({
      id: id ?? crypto.randomUUID(),
      workerId,
      type,
      at: new Date(at ?? now).toISOString(),
      recordedAt: new Date(recordedAt ?? now).toISOString(),
      mode: 'onsite',
    }, this.state.punches.at(-1) ?? null);
    this.state.punches.push(entry);
    this.save();
    return entry;
  }

  /** Records one step of a correction: propose, accept, reject, enforce or withdraw. */
  async appendCorrectionAction(fields, { recordedAt } = {}) {
    const entry = await sealEntry({
      ...fields,
      at: fields.at ? new Date(fields.at).toISOString() : undefined,
      recordedAt: new Date(recordedAt ?? this.now()).toISOString(),
    }, this.state.correctionActions.at(-1) ?? null);
    this.state.correctionActions.push(entry);
    this.save();
    return entry;
  }

  /** Recomputes both hash chains. */
  async verify() {
    return {
      punches: await verifyChain(this.state.punches),
      corrections: await verifyChain(this.state.correctionActions),
    };
  }

  /** Hash of the latest punch: printed on monthly summaries to tie them to the chain. */
  headHash() {
    return this.state.punches.at(-1)?.hash ?? null;
  }
}
