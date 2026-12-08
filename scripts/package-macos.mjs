import { execFileSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const frontend = resolve(here, '..');
const backend = resolve(frontend, '..', 'openstudio-backend');
const voiceboxVendor = join(frontend, 'vendor', 'voicebox');
const asrVendor = join(frontend, 'vendor', 'asr');
const release = join(frontend, 'release');
const target = join(release, 'OpenStudio.app');
const electronApp = join(frontend, 'node_modules', 'electron', 'dist', 'Electron.app');
const frontendPackage = JSON.parse(readFileSync(join(frontend, 'package.json'), 'utf8'));
const appVersion = process.env.OPENSTUDIO_APP_VERSION ?? frontendPackage.version;
const ga = process.env.OPENSTUDIO_GA === '1';
const identity = process.env.OPENSTUDIO_SIGN_IDENTITY?.trim() ?? '';
const notaryProfile = process.env.OPENSTUDIO_NOTARY_PROFILE?.trim() ?? '';

if (ga && (!identity || identity === '-')) {
  throw new Error('GA packaging requires OPENSTUDIO_SIGN_IDENTITY with a Developer ID Application certificate.');
}
if (ga && !notaryProfile) {
  throw new Error('GA packaging requires OPENSTUDIO_NOTARY_PROFILE for xcrun notarytool.');
}

async function exists(path) {
  return fs.access(path).then(
    () => true,
    () => false,
  );
}

if (!(await exists(electronApp))) {
  throw new Error('Electron runtime is missing. Run the Electron install step first.');
}
if (!(await exists(join(frontend, 'dist', 'index.html')))) {
  throw new Error('Frontend build is missing. Run npm run build first.');
}
if (ga && !(await exists(join(voiceboxVendor, 'voicebox-server')))) {
  throw new Error(
    'GA packaging requires vendor/voicebox/voicebox-server. Run npm run prepare:voicebox first.',
  );
}
if (ga && !(await exists(join(asrVendor, 'whisper-cli')))) {
  throw new Error('GA packaging requires vendor/asr/whisper-cli. Run npm run prepare:asr first.');
}

await fs.mkdir(release, { recursive: true });
await fs.rm(target, { recursive: true, force: true });
execFileSync('ditto', [electronApp, target]);

const resources = join(target, 'Contents', 'Resources');
const appDir = join(resources, 'app');
const backendDir = join(resources, 'backend');
await fs.mkdir(appDir, { recursive: true });
await fs.mkdir(backendDir, { recursive: true });
await fs.cp(join(backend, 'src', 'cover-capability'), join(backendDir, 'cover-capability'), {
  recursive: true,
});
await fs.mkdir(join(backendDir, 'style-packs'), { recursive: true });
await fs.copyFile(
  join(backend, 'src', 'style-packs', 'catalog.json'),
  join(backendDir, 'style-packs', 'catalog.json'),
);
await fs.cp(join(frontend, 'dist'), join(appDir, 'dist'), { recursive: true });
await fs.cp(join(frontend, 'electron'), join(appDir, 'electron'), { recursive: true });
await fs.writeFile(
  join(appDir, 'package.json'),
  `${JSON.stringify(
    {
      name: 'openstudio',
      productName: 'OpenStudio',
      version: appVersion,
      private: true,
      type: 'module',
      main: 'electron/main.cjs',
    },
    null,
    2,
  )}\n`,
);

const esbuild = join(backend, 'node_modules', '.bin', 'esbuild');
execFileSync(
  esbuild,
  [
    join(backend, 'src', 'index.ts'),
    '--bundle',
    '--platform=node',
    '--format=esm',
    '--target=node22',
    '--external:playwright-core',
    `--outfile=${join(backendDir, 'server.mjs')}`,
    '--banner:js=import { createRequire as __openstudioCreateRequire } from "node:module"; const require = __openstudioCreateRequire(import.meta.url);',
    '--log-level=warning',
  ],
  { cwd: backend, stdio: 'inherit' },
);
execFileSync(
  esbuild,
  [
    join(backend, 'src', 'mcp.ts'),
    '--bundle',
    '--platform=node',
    '--format=esm',
    '--target=node22',
    '--external:playwright-core',
    `--outfile=${join(backendDir, 'mcp.mjs')}`,
    '--banner:js=import { createRequire as __openstudioCreateRequire } from "node:module"; const require = __openstudioCreateRequire(import.meta.url);',
    '--log-level=warning',
  ],
  { cwd: backend, stdio: 'inherit' },
);

await fs.mkdir(join(backendDir, 'node_modules'), { recursive: true });
await fs.cp(join(backend, 'node_modules', 'playwright-core'), join(backendDir, 'node_modules', 'playwright-core'), {
  recursive: true,
});
await fs.copyFile(join(backend, 'package.json'), join(backendDir, 'package.json'));
await fs.mkdir(join(backendDir, 'LICENSES'), { recursive: true });
for (const packageName of [
  'fastify',
  '@fastify/cors',
  'zod',
  'playwright-core',
  'diff',
  'pptxgenjs',
  'jszip',
  'image-size',
]) {
  const source = join(backend, 'node_modules', packageName);
  const destination = join(backendDir, 'LICENSES', packageName.replace('/', '-'));
  await fs.mkdir(destination, { recursive: true });
  for (const entry of await fs.readdir(source)) {
    if (/^(LICENSE|NOTICE)/i.test(entry)) {
      await fs.copyFile(join(source, entry), join(destination, entry));
    }
  }
}
const styleNotices = await fs.readFile(join(backend, 'THIRD_PARTY_NOTICES.md'), 'utf8');
await fs.writeFile(
  join(backendDir, 'THIRD_PARTY_NOTICES.md'),
  `${styleNotices}

---

# Bundled runtime libraries

OpenStudio's local backend bundles these runtime libraries:

- Fastify — MIT — https://github.com/fastify/fastify
- @fastify/cors — MIT — https://github.com/fastify/fastify-cors
- Zod — MIT — https://github.com/colinhacks/zod
- Playwright Core — Apache-2.0 — https://github.com/microsoft/playwright
- jsdiff — BSD-3-Clause — https://github.com/kpdecker/jsdiff
- PptxGenJS — MIT — https://github.com/gitbrent/PptxGenJS
- JSZip — MIT (or GPL-3.0-or-later, used under MIT) — https://github.com/Stuk/jszip
- image-size — MIT — https://github.com/image-size/image-size

OpenStudio also bundles pinned, unmodified local runtimes:

- Voicebox server v0.6.1 — MIT — https://github.com/jamiepine/voicebox
- whisper.cpp v1.9.6 — MIT — https://github.com/ggml-org/whisper.cpp
- ggml — MIT — https://github.com/ggml-org/ggml

The Electron runtime retains its own license and notices inside Electron.app.
License files for the bundled backend packages are kept in this directory.
`,
);

if (await exists(join(voiceboxVendor, 'voicebox-server'))) {
  const destination = join(resources, 'voicebox');
  await fs.cp(voiceboxVendor, destination, { recursive: true });
  await fs.chmod(join(destination, 'voicebox-server'), 0o755);
} else {
  console.warn('warning: vendor/voicebox/voicebox-server is missing; local Voicebox will be unavailable.');
}
if (await exists(join(asrVendor, 'whisper-cli'))) {
  const destination = join(resources, 'asr');
  await fs.cp(asrVendor, destination, { recursive: true });
  await fs.chmod(join(destination, 'whisper-cli'), 0o755);
} else {
  console.warn('warning: vendor/asr/whisper-cli is missing; local ASR/CER will be unavailable.');
}

function signCode(target) {
  const args = ['--force'];
  if (identity && identity !== '-') {
    args.push(
      '--options',
      'runtime',
      '--entitlements',
      join(frontend, 'build', 'entitlements.mac.plist'),
    );
  }
  args.push('--sign', identity || '-', target);
  execFileSync('codesign', args);
}

for (const nested of [
  join(resources, 'voicebox', 'voicebox-server'),
  join(resources, 'asr', 'whisper-cli'),
]) {
  if (await exists(nested)) signCode(nested);
}

const voices =
  process.env.OPENSTUDIO_VOICES_PATH ??
  join(homedir(), 'www', 'ai', 'openfilm', 'packages', 'openfilm', 'library', 'voices.json');
if (await exists(voices)) {
  await fs.copyFile(voices, join(backendDir, 'voices.json'));
}

const plist = join(target, 'Contents', 'Info.plist');
for (const [key, value] of [
  ['CFBundleDisplayName', 'OpenStudio'],
  ['CFBundleName', 'OpenStudio'],
  ['CFBundleIdentifier', 'studio.openstudio.app'],
  ['CFBundleShortVersionString', appVersion],
  ['CFBundleVersion', appVersion],
  ['LSApplicationCategoryType', 'public.app-category.video'],
]) {
  execFileSync('plutil', ['-replace', key, '-string', value, plist]);
}

const iconSource = join(frontend, 'build', 'app-icon.svg');
const iconWork = join(frontend, 'build', 'OpenStudio.iconset');
await fs.rm(iconWork, { recursive: true, force: true });
await fs.mkdir(iconWork, { recursive: true });
for (const [size, name] of [
  [16, 'icon_16x16.png'],
  [32, 'icon_16x16@2x.png'],
  [32, 'icon_32x32.png'],
  [64, 'icon_32x32@2x.png'],
  [128, 'icon_128x128.png'],
  [256, 'icon_128x128@2x.png'],
  [256, 'icon_256x256.png'],
  [512, 'icon_256x256@2x.png'],
  [512, 'icon_512x512.png'],
  [1024, 'icon_512x512@2x.png'],
]) {
  execFileSync('magick', [iconSource, '-background', 'none', '-resize', `${size}x${size}`, join(iconWork, name)]);
}
const iconFile = join(target, 'Contents', 'Resources', 'electron.icns');
await fs.rm(iconFile, { force: true });
execFileSync('iconutil', ['-c', 'icns', iconWork, '-o', iconFile]);

if (identity) {
  execFileSync('codesign', ['--force', '--deep', '--options', 'runtime', '--entitlements', join(frontend, 'build', 'entitlements.mac.plist'), '--sign', identity, target]);
} else {
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', target]);
}
execFileSync('codesign', ['--verify', '--deep', '--strict', target]);

if (ga) {
  const archive = join(release, `OpenStudio-${appVersion}.zip`);
  await fs.rm(archive, { force: true });
  execFileSync('ditto', ['-c', '-k', '--keepParent', target, archive], { stdio: 'inherit' });
  execFileSync(
    'xcrun',
    ['notarytool', 'submit', archive, '--keychain-profile', notaryProfile, '--wait'],
    { stdio: 'inherit' },
  );
  execFileSync('xcrun', ['stapler', 'staple', target], { stdio: 'inherit' });
  execFileSync('xcrun', ['stapler', 'validate', target], { stdio: 'inherit' });
  await fs.rm(archive, { force: true });
}

console.log(target);
