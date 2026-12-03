import { execFileSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const frontend = resolve(here, '..');
const vendor = join(frontend, 'vendor', 'voicebox');
const cache = join(frontend, 'vendor', '.cache');
const version = '0.6.1';
const archiveName = `Voicebox_aarch64.${version}.app.tar.gz`;
const archive = join(cache, archiveName);
const official =
  `https://github.com/jamiepine/voicebox/releases/download/v${version}/Voicebox_aarch64.app.tar.gz`;
const mirror =
  `https://ghfast.top/https://github.com/jamiepine/voicebox/releases/download/v${version}/Voicebox_aarch64.app.tar.gz`;
const expectedSha256 =
  process.env.OPENSTUDIO_VOICEBOX_SHA256?.trim() ||
  'f07d628072c9772f6d686cefa9038a694b774f4ea29ca9b420d673d548314be6';

async function exists(path) {
  return fs.access(path).then(
    () => true,
    () => false,
  );
}

async function sha256(path) {
  const hash = createHash('sha256');
  const handle = await fs.open(path, 'r');
  try {
    const buffer = Buffer.allocUnsafe(1024 * 1024);
    for (;;) {
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);
      if (!bytesRead) break;
      hash.update(buffer.subarray(0, bytesRead));
    }
  } finally {
    await handle.close();
  }
  return hash.digest('hex');
}

if (await exists(join(vendor, 'voicebox-server')) && !process.env.OPENSTUDIO_FORCE_RUNTIME_DOWNLOAD) {
  console.log(`Voicebox runtime already present: ${join(vendor, 'voicebox-server')}`);
  process.exit(0);
}

await fs.mkdir(cache, { recursive: true });
if (!(await exists(archive))) {
  const source = process.env.OPENSTUDIO_VOICEBOX_ARCHIVE_URL?.trim() || mirror;
  const sources = [source, official].filter((value, index, all) => all.indexOf(value) === index);
  let lastError;
  for (const url of sources) {
    try {
      console.log(`Downloading Voicebox ${version} from ${url}`);
      execFileSync(
        'curl',
        [
          '-L',
          '--fail',
          '--retry',
          '8',
          '--retry-delay',
          '3',
          '--continue-at',
          '-',
          '--silent',
          '--show-error',
          url,
          '-o',
          archive,
        ],
        { stdio: 'inherit', timeout: 60 * 60_000 },
      );
      lastError = undefined;
      break;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) throw lastError;
}
const digest = await sha256(archive);
if (expectedSha256 && digest !== expectedSha256) {
  throw new Error(`Voicebox archive SHA256 mismatch: ${digest} !== ${expectedSha256}`);
}
const stat = await fs.stat(archive);
if (stat.size !== 647_139_633) {
  throw new Error(`Voicebox archive size is ${stat.size}; expected 647139633 bytes.`);
}

const work = join(cache, `extract-${process.pid}`);
await fs.rm(work, { recursive: true, force: true });
await fs.mkdir(work, { recursive: true });
execFileSync('tar', [
  '-xzf',
  archive,
  '-C',
  work,
  'Voicebox.app/Contents/MacOS/voicebox-server',
]);
await fs.rm(vendor, { recursive: true, force: true });
await fs.mkdir(vendor, { recursive: true });
await fs.copyFile(
  join(work, 'Voicebox.app', 'Contents', 'MacOS', 'voicebox-server'),
  join(vendor, 'voicebox-server'),
);
await fs.chmod(join(vendor, 'voicebox-server'), 0o755);
let licenseError;
for (const licenseUrl of [
  `https://cdn.jsdelivr.net/gh/jamiepine/voicebox@v${version}/LICENSE`,
  `https://raw.githubusercontent.com/jamiepine/voicebox/v${version}/LICENSE`,
]) {
  try {
    execFileSync('curl', ['-L', '--fail', '--silent', '--show-error', licenseUrl, '-o', join(vendor, 'LICENSE')]);
    licenseError = undefined;
    break;
  } catch (error) {
    licenseError = error;
  }
}
if (licenseError) throw licenseError;
await fs.writeFile(
  join(vendor, 'VERSION.json'),
  `${JSON.stringify(
    {
      schema: 'openstudio.voicebox-runtime/1',
      upstream: 'https://github.com/jamiepine/voicebox',
      version,
      license: 'MIT',
      archive: archiveName,
      archiveSha256: digest,
      archiveBytes: stat.size,
      binary: 'voicebox-server',
      preparedAt: new Date().toISOString(),
    },
    null,
    2,
  )}\n`,
);
console.log(`Voicebox runtime ready: ${join(vendor, 'voicebox-server')}`);
