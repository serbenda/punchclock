// Append-only, hash-chained ledger.
//
// Every entry stores the SHA-256 hash of its own content plus the hash of the
// previous entry. Changing, removing or reordering any entry breaks the chain
// from that point on, and verifyChain() reports where.
//
// Legal basis: draft Royal Decree on working-time records, art. 2.2.b
// ("fiabilidad": entries cannot be modified without leaving an indelible trace).

export const GENESIS_HASH = '0'.repeat(64);

/** JSON with sorted keys, so the same content always produces the same hash. */
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function hashInput(entry) {
  const body = { ...entry };
  delete body.hash; // an entry's own hash is not part of what it hashes
  return canonicalJson(body);
}

/**
 * Seals a new entry after `previous` (or as the first entry when null).
 * Returns a frozen object: entries are never edited after sealing.
 */
export async function sealEntry(fields, previous) {
  const body = {
    ...fields,
    seq: previous ? previous.seq + 1 : 1,
    prevHash: previous ? previous.hash : GENESIS_HASH,
  };
  const hash = await sha256Hex(hashInput(body));
  return Object.freeze({ ...body, hash });
}

/**
 * Recomputes every hash and checks every link.
 * @returns {{ ok: boolean, checked: number, brokenAt: number|null }}
 */
export async function verifyChain(entries) {
  let previous = null;
  for (const entry of entries) {
    const expectedSeq = previous ? previous.seq + 1 : 1;
    const expectedPrev = previous ? previous.hash : GENESIS_HASH;
    const recomputed = await sha256Hex(hashInput(entry));
    if (entry.seq !== expectedSeq || entry.prevHash !== expectedPrev || entry.hash !== recomputed) {
      return { ok: false, checked: entries.length, brokenAt: entry.seq ?? expectedSeq };
    }
    previous = entry;
  }
  return { ok: true, checked: entries.length, brokenAt: null };
}
