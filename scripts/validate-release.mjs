import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const pkg = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url))
);
const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root));
const manifest = JSON.parse(read('dist/widget-manifest.json'));
const lock = JSON.parse(read('package-lock.json'));
assert.equal(
  manifest.version,
  pkg.version,
  'Build the current package version first.'
);
assert.equal(lock.version, pkg.version);
assert.equal(lock.packages[''].version, pkg.version);
assert.equal(manifest.release, `releases/${pkg.version}/akilio-widget.min.js`);
assert.ok(read('dist/loader.js').toString().includes(manifest.release));
const release = read(`dist/${manifest.release}`);
assert.equal(
  createHash('sha256').update(release).digest('hex'),
  manifest.sha256
);
assert.equal(release.length, manifest.size);
assert.ok(release.equals(read('dist/akilio-widget.min.js')));
for (const path of [
  'dist/style.css',
  'dist/index.d.ts',
  'dist/types.d.ts',
  'dist/akilio-support-push.js',
])
  assert.ok(existsSync(new URL(path, root)), path);
const types = read('dist/types.d.ts').toString();
for (const name of [
  'analyticsConsent',
  'setAnalyticsConsent',
  'getAnalyticsDiagnostics',
  'onAnalyticsDiagnostic',
])
  assert.ok(types.includes(name), name);
const esm = await import(new URL('../dist/index.min.js', import.meta.url));
const cjs = createRequire(import.meta.url)('../dist/index.umd.min.cjs');
assert.equal(typeof esm.AkilioWidget, 'function');
assert.equal(typeof cjs.AkilioWidget, 'function');
assert.ok(read('dist/index.min.js').toString().startsWith('"use client";'));
const pack = spawnSync('npm', ['pack', '--dry-run', '--json'], {
  cwd: root,
  encoding: 'utf8',
  shell: process.platform === 'win32',
});
assert.equal(pack.status, 0, pack.stderr);
const [contents] = JSON.parse(pack.stdout);
assert.equal(contents.version, pkg.version);
const files = new Set(contents.files.map((file) => file.path));
for (const path of [
  `dist/${manifest.release}`,
  'dist/loader.js',
  'dist/widget-manifest.json',
  'dist/index.d.ts',
  'dist/style.css',
])
  assert.ok(files.has(path), path);
for (const path of files)
  assert.ok(
    !/(^|\/)(?:\.env[^/]*|node_modules|src|tests?)(\/|$)|\.map$/.test(path),
    `Unexpected published file: ${path}`
  );
console.log(
  `Widget ${pkg.version}: manifest, checksums, declarations, SSR imports and npm package validated. No publication performed.`
);
