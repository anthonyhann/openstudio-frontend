import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';

const runFile = promisify(execFile);
const frontendDir = resolve(process.cwd());
const backendDir =
  process.env.OPENSTUDIO_BACKEND ?? resolve(frontendDir, '..', 'openstudio-backend');
const backendPort = Number(process.env.OPENSTUDIO_SMOKE_BACKEND_PORT ?? 4399);
const frontendPort = Number(process.env.OPENSTUDIO_SMOKE_FRONTEND_PORT ?? 5199);
const token = 'smoke-local-token';
const apiBase = `http://127.0.0.1:${backendPort}/api/v1`;
const dataDir = await mkdtemp(join(tmpdir(), 'openstudio-ui-smoke-'));
const logs = [];
const processes = [];

function remember(child, label) {
  processes.push(child);
  child.stdout?.on('data', (chunk) => logs.push(`${label}: ${chunk}`));
  child.stderr?.on('data', (chunk) => logs.push(`${label}: ${chunk}`));
  child.on('exit', (code) => {
    if (code !== null && code !== 0) logs.push(`${label} exited with ${code}`);
  });
}

async function waitFor(url, label, timeout = 30_000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Keep waiting for the process to bind its port.
    }
    if (Date.now() > deadline) {
      throw new Error(`${label} did not become ready: ${url}`);
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 250));
  }
}

function chromePath() {
  const bundled = chromium.executablePath();
  const candidates = [
    process.env.OPENSTUDIO_CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    bundled,
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate));
}

async function main() {
  if (!existsSync(backendDir)) {
    throw new Error(`backend repository not found: ${backendDir}`);
  }
  const backend = spawn(
    join(backendDir, 'node_modules', '.bin', 'tsx'),
    ['src/index.ts'],
    {
      cwd: backendDir,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        OPENSTUDIO_ALLOW_MOCK: '1',
        OPENSTUDIO_PORT: String(backendPort),
        OPENSTUDIO_HOST: '127.0.0.1',
        OPENSTUDIO_TOKEN: token,
        OPENSTUDIO_DATA_DIR: dataDir,
        OPENSTUDIO_TASKS_FILE: join(dataDir, 'tasks.json'),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  remember(backend, 'backend');

  const vite = spawn(
    join(frontendDir, 'node_modules', '.bin', 'vite'),
    ['--host', '127.0.0.1', '--port', String(frontendPort), '--strictPort'],
    {
      cwd: frontendDir,
      env: {
        ...process.env,
        VITE_OPENSTUDIO_API: apiBase,
        VITE_OPENSTUDIO_TOKEN: token,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  remember(vite, 'vite');

  await waitFor(`${apiBase}/health`, 'backend');
  await waitFor(`http://127.0.0.1:${frontendPort}/`, 'vite');

  const created = await fetch(`${apiBase}/projects`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-openstudio-token': token,
    },
    body: JSON.stringify({
      title: 'UI 冒烟工程',
      script: '长资料要慢慢讲。\n\n第二段用来确认工程可以预览。\n\n第三段留在时间线上。',
    }),
  });
  if (!created.ok) {
    throw new Error(`project seed failed: ${created.status} ${await created.text()}`);
  }

  const executablePath = chromePath();
  if (!executablePath) {
    throw new Error('Chrome or Chromium is required for the UI smoke. Set OPENSTUDIO_CHROME.');
  }
  const browser = await chromium.launch({
    executablePath,
    headless: true,
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  try {
    await page.goto(`http://127.0.0.1:${frontendPort}/`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    await page.locator('.project-switcher select').waitFor({ timeout: 20_000 });
    await page
      .locator('.project-switcher option', { hasText: 'UI 冒烟工程' })
      .waitFor({ state: 'attached' });

    const frame = page.frameLocator('iframe[title="OpenStudio film preview"]');
    await frame.locator('#caption').waitFor({ timeout: 20_000 });
    const screenshot = join(dataDir, 'preview-frame.png');
    await page.locator('.preview-frame').screenshot({ path: screenshot });
    const probe = await runFile('ffprobe', [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      `movie=${screenshot},signalstats`,
      '-show_entries',
      'frame_tags=lavfi.signalstats.YAVG',
      '-of',
      'default=nw=1:nk=1',
    ]);
    const averageLuma = Number(String(probe.stdout).trim().split('\n')[0]);
    assert.ok(
      Number.isFinite(averageLuma) && averageLuma > 1,
      `preview frame looks black (YAVG=${probe.stdout.trim()})`,
    );

    await page.getByRole('button', { name: '诊断' }).click();
    await page.getByRole('heading', { name: 'OpenStudio 诊断' }).waitFor();
    await page.locator('.diagnostics-modal button', { hasText: '关闭' }).click();

    await page.locator('.stage-nav button', { hasText: '分镜' }).click();
    await page.locator('.ranking-card .ranking-top').waitFor({ timeout: 20_000 });
    await page.getByRole('button', { name: '自动拆镜适配' }).click();
    await page.locator('.autofit-report').waitFor({ timeout: 20_000 });
    await page.locator('.autofit-report .chip', { hasText: 'ready' }).waitFor();
    await page.locator('.agent-head').click();
    await page.locator('.agent-body').getByText(/模板排序：/).waitFor({ timeout: 20_000 });
    await page.getByRole('button', { name: '原生代码兜底' }).click();
    await page.locator('.native-code-report').waitFor({ timeout: 20_000 });

    await page.locator('.stage-nav button', { hasText: '配音' }).click();
    await page.locator('.pronunciation-card summary').click();
    await page.getByRole('button', { name: '+ 添加词条' }).click();
    const row = page.locator('.pronunciation-row').first();
    await row.locator('input').nth(0).fill('长资料');
    await row.locator('input').nth(1).fill('cháng 资料');
    await page.getByRole('button', { name: '保存读音表' }).click();
    await page
      .locator('.cover-confirmed-flash')
      .filter({ hasText: '已保存' })
      .waitFor({ timeout: 20_000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('.project-switcher select').waitFor({ timeout: 20_000 });
    await page.locator('.stage-nav button', { hasText: '配音' }).click();
    await page.locator('.pronunciation-card summary').click();
    await page
      .locator('.pronunciation-row input')
      .first()
      .waitFor({ timeout: 10_000 });
    assert.equal(
      await page.locator('.pronunciation-row input').first().inputValue(),
      '长资料',
    );
    await page.locator('.stage-nav button', { hasText: '脚本' }).click();
    await page.getByRole('button', { name: '创建派生工程' }).click();
    await page
      .locator('.project-switcher option', { hasText: '16:9' })
      .waitFor({ state: 'attached', timeout: 20_000 });
    await page.locator('.stage-nav button', { hasText: '发布包' }).click();
    await page.getByText('PLATFORM RELEASE MATRIX').waitFor({ timeout: 20_000 });

    assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join(' | ')}`);
    assert.deepEqual(consoleErrors, [], `console errors: ${consoleErrors.join(' | ')}`);
    console.log(`UI smoke passed. Preview YAVG=${averageLuma.toFixed(2)}.`);
  } catch (error) {
    console.error(`UI smoke failed: ${error instanceof Error ? error.message : String(error)}`);
    if (pageErrors.length) console.error(`Page errors:\n${pageErrors.join('\n')}`);
    if (consoleErrors.length) console.error(`Console errors:\n${consoleErrors.join('\n')}`);
    if (logs.length) console.error(`Process log tail:\n${logs.slice(-20).join('')}`);
    throw error;
  } finally {
    await browser.close().catch(() => undefined);
  }
}

try {
  await main();
} finally {
  for (const child of processes.reverse()) {
    child.kill('SIGTERM');
  }
  await rm(dataDir, { recursive: true, force: true }).catch(() => undefined);
}
