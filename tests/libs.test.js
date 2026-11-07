import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { LIBS } from '../js/libs.js';
import { VENDORED } from '../js/vendor/manifest.js';

const EXACT = /^\d+\.\d+\.\d+$/;

test('every third-party library is pinned to an exact version', async () => {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  for (const lib of Object.values(LIBS)) {
    assert.match(lib.version, EXACT, lib.package);
    assert.ok(lib.cdn.includes(`${lib.package}@${lib.version}/`), `${lib.package} CDN URL uses ${lib.version}`);
    assert.equal(pkg.devDependencies[lib.package], lib.version, `${lib.package} in package.json`);
  }
  for (const version of Object.values(pkg.devDependencies)) assert.match(version, EXACT);
});

test('no other file loads code from a CDN', async () => {
  const files = ['app.js', 'supabase-store.js', 'store.js', 'views/kiosk.js', 'views/admin.js'];
  for (const file of files) {
    const source = await readFile(new URL(`../js/${file}`, import.meta.url), 'utf8');
    assert.ok(!/https:\/\/(cdn|unpkg|esm\.sh)/.test(source), `${file} should use js/libs.js`);
  }
});

test('vendored files match their recorded version and checksum', async () => {
  for (const [name, entry] of Object.entries(VENDORED)) {
    assert.equal(entry.version, LIBS[name].version, `${name} vendored version`);
    const code = await readFile(new URL(`../js/vendor/${entry.file}`, import.meta.url));
    assert.equal(`sha384-${createHash('sha384').update(code).digest('base64')}`, entry.integrity, entry.file);
  }
});
