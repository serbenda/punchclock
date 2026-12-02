import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);

test('the app can be installed: manifest and its icons', async () => {
  const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest', root), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
  for (const icon of manifest.icons) await access(new URL(icon.src, root));
  const html = await readFile(new URL('index.html', root), 'utf8');
  assert.match(html, /rel="manifest" href="manifest.webmanifest"/);
});

test('the service worker keeps only this site\'s own files', async () => {
  const sw = await readFile(new URL('sw.js', root), 'utf8');
  assert.match(sw, /url\.origin !== self\.location\.origin\) return;/, 'Supabase and other sites pass straight through');
  assert.match(sw, /request\.method !== 'GET'/, 'nothing but GET is answered from the cache');
});

test('the service worker stores every file of the app, and nothing that is missing', async () => {
  const { readdir } = await import('node:fs/promises');
  const sw = await readFile(new URL('sw.js', root), 'utf8');
  const shell = [...sw.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);
  for (const file of shell) await access(new URL(file, root));
  const js = (await readdir(new URL('js/', root), { recursive: true })).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`);
  for (const file of js) assert.ok(shell.includes(file), `${file} is missing from SHELL in sw.js`);
  assert.match(sw, /NETWORK_TIMEOUT_MS/, 'a slow network falls back to the stored copy');
});

test('index.html preloads every module the real version needs at start-up', async () => {
  const { moduleGraph } = await import('../scripts/module-graph.mjs');
  const html = await readFile(new URL('index.html', root), 'utf8');
  for (const file of await moduleGraph(new URL('.', root).pathname)) {
    if (file === 'js/app.js') continue;
    assert.ok(html.includes(`<link rel="modulepreload" href="${file}">`), `run scripts/module-graph.mjs: ${file} is not preloaded`);
  }
});
