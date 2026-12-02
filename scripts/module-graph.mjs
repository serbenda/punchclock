// Lists the modules the real version (Supabase) loads at start-up: the static imports reachable from
// js/app.js, plus js/supabase-store.js and its own. index.html preloads them all (<link rel="modulepreload">)
// so the browser fetches them in parallel instead of one level at a time; tests/pwa.test.js checks the list.
//   node scripts/module-graph.mjs

import { readFile } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';

const IMPORT = /^\s*(?:import|export)\s[^'"]*?from\s+'(\.[^']+)'/gm;

export async function moduleGraph(root, entries = ['js/app.js', 'js/supabase-store.js']) {
  const seen = new Set();
  const queue = [...entries];
  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    const source = await readFile(join(root, file), 'utf8');
    for (const [, spec] of source.matchAll(IMPORT)) queue.push(normalize(join(dirname(file), spec)));
  }
  return [...seen].sort();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const file of await moduleGraph(process.cwd())) console.log(`  <link rel="modulepreload" href="${file}">`);
}
