import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';

if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || match[1] in process.env) continue;

    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');

function option(name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

const bucket = option('--bucket') || process.env.CLOUDFLARE_R2_BUCKET;
const prefix = (
  option('--prefix') ||
  process.env.CLOUDFLARE_R2_PREFIX ||
  ''
).replace(/^\/+|\/+$/g, '');

if (!bucket) {
  console.error(
    'Missing R2 bucket. Set CLOUDFLARE_R2_BUCKET or pass --bucket <name>.'
  );
  process.exit(1);
}

if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$/i.test(bucket)) {
  console.error(`Invalid R2 bucket name: ${bucket}`);
  process.exit(1);
}

function run(command, commandArgs) {
  const result = spawnSync(command, commandArgs, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }

  if (result.status !== 0) process.exit(result.status ?? 1);
}

function objectKey(name) {
  return prefix ? posix.join(prefix, name) : name;
}

function upload(file, key, contentType, cacheControl) {
  if (dryRun) {
    console.log(
      `[dry-run] ${file} -> r2://${bucket}/${objectKey(key)} (${cacheControl})`
    );
    return;
  }

  run('npx', [
    'wrangler',
    'r2',
    'object',
    'put',
    `${bucket}/${objectKey(key)}`,
    '--file',
    file,
    '--content-type',
    contentType,
    '--cache-control',
    cacheControl,
    '--remote',
  ]);
}

run('npm', ['test']);
run('npm', ['run', 'typecheck']);
run('npm', ['run', 'build']);

const manifest = JSON.parse(readFileSync('dist/widget-manifest.json', 'utf8'));
const releaseFile = `dist/${manifest.release}`;

if (!existsSync(releaseFile)) {
  console.error(`Built release file was not found: ${releaseFile}`);
  process.exit(1);
}

const revalidate = 'public, max-age=0, must-revalidate';
const immutable = 'public, max-age=31536000, immutable';

// Publish the immutable target before updating the stable loader pointer.
upload(
  releaseFile,
  manifest.release,
  'text/javascript; charset=utf-8',
  immutable
);
upload(
  'dist/akilio-widget.min.js',
  'akilio-widget.min.js',
  'text/javascript; charset=utf-8',
  revalidate
);
upload(
  'dist/akilio-support-push.js',
  'akilio-support-push.js',
  'text/javascript; charset=utf-8',
  revalidate
);
upload(
  'dist/widget-manifest.json',
  'widget-manifest.json',
  'application/json; charset=utf-8',
  revalidate
);
upload(
  'dist/loader.js',
  'loader.js',
  'text/javascript; charset=utf-8',
  revalidate
);

console.log(
  dryRun
    ? `Validated R2 deployment for Akilio widget ${manifest.version}`
    : `Published Akilio widget ${manifest.version} to R2 bucket ${bucket}/${prefix}`
);
