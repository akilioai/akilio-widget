import { createHash } from 'node:crypto';
import {
  copyFile,
  mkdir,
  readFile,
  stat,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);
const packageJson = JSON.parse(
  await readFile(path.join(projectRoot, 'package.json'), 'utf8')
);
const version = String(packageJson.version || '');
if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) {
  throw new Error(`Invalid package version: ${version}`);
}

const distDir = path.join(projectRoot, 'dist');
const releaseRelativePath = `releases/${version}/akilio-widget.min.js`;
const releasePath = path.join(distDir, releaseRelativePath);
const compatibilityPath = path.join(distDir, 'akilio-widget.min.js');
await mkdir(path.dirname(releasePath), { recursive: true });
await copyFile(releasePath, compatibilityPath);

const loaderTemplate = await readFile(
  path.join(projectRoot, 'src', 'loader.js'),
  'utf8'
);
const loader = loaderTemplate
  .replaceAll('__AKILIO_VERSION__', version)
  .replaceAll('__AKILIO_RELEASE_PATH__', releaseRelativePath);
await writeFile(path.join(distDir, 'loader.js'), loader);

const releaseContents = await readFile(releasePath);
const releaseStats = await stat(releasePath);
const manifest = {
  version,
  loader: 'loader.js',
  release: releaseRelativePath,
  compatibility: 'akilio-widget.min.js',
  sha256: createHash('sha256').update(releaseContents).digest('hex'),
  size: releaseStats.size,
};
await writeFile(
  path.join(distDir, 'widget-manifest.json'),
  `${JSON.stringify(manifest, null, 2)}\n`
);

const headers = `# Cloudflare Pages response headers
/loader.js
  Cache-Control: public, max-age=0, must-revalidate
  Cloudflare-CDN-Cache-Control: no-cache

/widget-manifest.json
  Cache-Control: public, max-age=0, must-revalidate
  Cloudflare-CDN-Cache-Control: no-cache

/akilio-widget.min.js
  Cache-Control: public, max-age=0, must-revalidate
  Cloudflare-CDN-Cache-Control: no-cache

/releases/*
  Cache-Control: public, max-age=31536000, immutable
  Cloudflare-CDN-Cache-Control: public, max-age=31536000, immutable
`;
await writeFile(path.join(distDir, '_headers'), headers);

console.log(`Akilio loader targets ${releaseRelativePath}`);
