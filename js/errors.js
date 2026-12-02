// Errors shared by both stores, in a module of their own so the real version doesn't load the demo store.

/** Thrown when there is no connection, so the app can queue the punch. */
export class OfflineError extends Error {
  constructor() { super('offline'); this.offline = true; }
}
