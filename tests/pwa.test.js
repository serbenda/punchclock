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
