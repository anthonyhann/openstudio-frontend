import { execFileSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const frontend = resolve(here, '..');
const vendor = join(frontend, 'vendor', 'asr');
const cache = join(frontend, 'vendor', '.cache');
const version = '1.9.6';
const commit = '96ec4d9823e9d0211944172da35f9f29134af990';
const sourceUrl = `https://codeload.github.com/ggml-org/whisper.cpp/tar.gz/${commit}`;
const mirrorUrl = `https://ghfast.top/${sourceUrl}`;

async function exists(path) {
  return fs.access(path).then(
    () => true,
    () => false,
  );
}

if (await exists(join(vendor, 'whisper-cli')) && !process.env.OPENSTUDIO_FORCE_RUNTIME_DOWNLOAD) {
  console.log(`ASR runtime already present: ${join(vendor, 'whisper-cli')}`);
  process.exit(0);
}

await fs.mkdir(cache, { recursive: true });
const archive = join(cache, `whisper.cpp-${version}-${commit.slice(0, 8)}.tar.gz`);
if (!(await exists(archive))) {
  let lastError;
  for (const url of [process.env.OPENSTUDIO_ASR_SOURCE_URL || sourceUrl, mirrorUrl]) {
    try {
      console.log(`Downloading whisper.cpp ${version} from ${url}`);
      execFileSync(
        'curl',
        ['-L', '--fail', '--retry', '8', '--retry-delay', '3', '--silent', '--show-error', url, '-o', archive],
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

const work = join(cache, `whisper-build-${process.pid}`);
await fs.rm(work, { recursive: true, force: true });
await fs.mkdir(work, { recursive: true });
execFileSync('tar', ['-xzf', archive, '-C', work]);
const source = join(work, `whisper.cpp-${commit}`);
const build = join(work, 'build');
execFileSync(
  'cmake',
  [
    '-S',
    source,
    '-B',
    build,
    '-DCMAKE_BUILD_TYPE=Release',
    '-DCMAKE_OSX_DEPLOYMENT_TARGET=13.0',
    '-DBUILD_SHARED_LIBS=OFF',
    '-DWHISPER_BUILD_TESTS=OFF',
    '-DWHISPER_BUILD_EXAMPLES=ON',
    '-DGGML_METAL=ON',
    '-DGGML_NATIVE=OFF',
    '-DGGML_CPU_ARM_ARCH=armv8.2-a+dotprod+fp16',
  ],
  { stdio: 'inherit' },
);
execFileSync('cmake', ['--build', build, '--config', 'Release', '--target', 'whisper-cli', '-j', '6'], {
  stdio: 'inherit',
});
await fs.rm(vendor, { recursive: true, force: true });
await fs.mkdir(vendor, { recursive: true });
await fs.copyFile(join(build, 'bin', 'whisper-cli'), join(vendor, 'whisper-cli'));
await fs.chmod(join(vendor, 'whisper-cli'), 0o755);
await fs.copyFile(join(source, 'LICENSE'), join(vendor, 'LICENSE'));
if (await exists(join(source, 'ggml', 'LICENSE'))) {
  await fs.copyFile(join(source, 'ggml', 'LICENSE'), join(vendor, 'GGML-LICENSE'));
}
await fs.writeFile(
  join(vendor, 'VERSION.json'),
  `${JSON.stringify(
    {
      schema: 'openstudio.asr-runtime/1',
      upstream: 'https://github.com/ggml-org/whisper.cpp',
      version,
      commit,
      license: 'MIT',
      deploymentTarget: '13.0',
      cpuBaseline: 'armv8.2-a+dotprod+fp16',
      static: true,
      metal: true,
      preparedAt: new Date().toISOString(),
    },
    null,
    2,
  )}\n`,
);
console.log(`ASR runtime ready: ${join(vendor, 'whisper-cli')}`);
