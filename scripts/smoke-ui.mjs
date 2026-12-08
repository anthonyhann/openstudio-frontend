import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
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

    await page.getByRole('button', { name: '环境诊断', exact: true }).click();
    await page.getByRole('heading', { name: 'OpenStudio 诊断' }).waitFor();
    await page.locator('.diagnostics-modal button', { hasText: '关闭' }).click();

    await page.locator('.stage-nav button', { hasText: '分镜' }).click();
    await page.locator('.style-pack-card .style-pack-tile').first().waitFor({ timeout: 20_000 });
    await page.locator('.style-pack-card .style-pack-tile').first().click();
    await page.locator('.style-pack-detail .style-pack-title').waitFor({ timeout: 20_000 });
    await page.locator('.style-pack-template').click();
    await page.locator('.style-pack-beats').waitFor({ timeout: 10_000 });
    await page.locator('.style-catalog summary').click();
    await page.locator('.style-catalog-list > button').first().waitFor({ timeout: 10_000 });
    assert.ok(
      (await page.locator('.style-catalog-list > button').count()) >= 6,
      'style catalog browser is empty',
    );
    await page.locator('.style-catalog-filters input').fill('HUD');
    await page
      .locator('.style-catalog-list > button')
      .filter({ hasText: '赛博朋克 HUD' })
      .waitFor({ timeout: 10_000 });
    await page.locator('.ranking-card .ranking-top').waitFor({ timeout: 20_000 });
    await page.getByRole('button', { name: '自动拆镜适配' }).click();
    await page.locator('.autofit-report').waitFor({ timeout: 20_000 });
    await page.locator('.autofit-report .chip', { hasText: 'ready' }).waitFor();
    await page.locator('.agent-head').click();
    await page.locator('.agent-body').getByText(/模板排序：/).waitFor({ timeout: 20_000 });
    const styleSelect = page
      .locator('.agent-body .field')
      .filter({ hasText: '风格包（可选）' })
      .locator('select');
    assert.ok((await styleSelect.locator('option').count()) > 1, 'style pack selector is empty');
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

    const canvasDemo = join(dataDir, 'canvas-demo');
    await mkdir(canvasDemo, { recursive: true });
    await writeFile(
      join(canvasDemo, 'index.html'),
      `<!doctype html><html><head><link rel="stylesheet" href="style.css"></head>
      <body style="margin:0;background:#071018"><canvas id="stage" width="640" height="360"></canvas>
      <script type="module" src="film.js"></script></body></html>`,
    );
    await writeFile(
      join(canvasDemo, 'film.js'),
      `window.DEMO = { width: 640, height: 360, fps: 2, duration: 2 };
      const data = await (await fetch('./data.json')).json();
      window.renderAt = (t) => {
        const ctx = document.getElementById('stage').getContext('2d');
        ctx.fillStyle = data.color; ctx.fillRect(0, 0, 640, 360);
        ctx.fillStyle = '#fff'; ctx.font = '32px sans-serif';
        ctx.fillText(data.label + ' ' + t.toFixed(2), 40, 80);
      };
      window.__ready = true;`,
    );
    await writeFile(join(canvasDemo, 'style.css'), 'body { color: #fff; }');
    await writeFile(
      join(canvasDemo, 'data.json'),
      JSON.stringify({ color: '#112233', label: 'smoke-import' }),
    );
    await page.locator('.stage-nav button', { hasText: '分镜' }).click();
    await page.locator('.canvas-import input[type=file]').setInputFiles(canvasDemo);
    await page.locator('.canvas-import-report').waitFor({ timeout: 20_000 });
    await page
      .locator('.canvas-import-summary')
      .getByText('canvas-renderAt')
      .waitFor({ timeout: 10_000 });
    await page.getByRole('button', { name: '安装为渲染源' }).click();
    await page
      .locator('.canvas-import > summary')
      .getByText('当前 · canvas-renderAt')
      .waitFor({ timeout: 30_000 });
    await frame.locator('#stage').waitFor({ timeout: 20_000 });
    await page.waitForTimeout(600);
    const canvasScreenshot = join(dataDir, 'canvas-preview.png');
    await page.locator('.preview-frame').screenshot({ path: canvasScreenshot });
    const canvasProbe = await runFile('ffprobe', [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      `movie=${canvasScreenshot},signalstats`,
      '-show_entries',
      'frame_tags=lavfi.signalstats.YAVG',
      '-of',
      'default=nw=1:nk=1',
    ]);
    const canvasLuma = Number(String(canvasProbe.stdout).trim().split('\n')[0]);
    assert.ok(
      Number.isFinite(canvasLuma) && canvasLuma > 1,
      `imported canvas preview looks black (YAVG=${canvasProbe.stdout.trim()})`,
    );

    const diagnosisDir = join(dataDir, 'diagnosis-demo');
    await mkdir(diagnosisDir, { recursive: true });
    const diagnosisParts = [];
    for (const [index, color] of ['0000ff', 'ff0000', '00ff00', 'ffffff'].entries()) {
      const part = join(diagnosisDir, `part-${index}.mp4`);
      await runFile('ffmpeg', [
        '-v', 'error', '-y',
        '-f', 'lavfi',
        '-i', `color=c=0x${color}:s=640x360:r=30:d=8`,
        '-an',
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        part,
      ]);
      diagnosisParts.push(part);
    }
    const diagnosisList = join(diagnosisDir, 'concat.txt');
    await writeFile(
      diagnosisList,
      diagnosisParts.map((file) => `file '${file.replace(/'/g, "'\\''")}'`).join('\n'),
    );
    const diagnosisVideo = join(diagnosisDir, 'diagnosis.mp4');
    await runFile('ffmpeg', [
      '-v', 'error', '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', diagnosisList,
      '-c', 'copy',
      diagnosisVideo,
    ]);
    await page.locator('.stage-nav button', { hasText: '诊断' }).click();
    await page.locator('.diagnosis-panel input[type=file]').setInputFiles(diagnosisVideo);
    await page.locator('.diagnosis-source-card').waitFor({ timeout: 30_000 });
    await page.getByRole('button', { name: /开始诊断|重新诊断/ }).click();
    await page.locator('.diagnosis-issue-card').first().waitFor({ timeout: 120_000 });
    await page.locator('.diagnosis-first-card').first().waitFor({ timeout: 30_000 });
    assert.ok(
      (await page.locator('.diagnosis-export-links a').count()) === 3,
      'diagnosis exports are missing',
    );
    assert.ok(
      (await page.locator('.diagnosis-timeline-dot').count()) > 0,
      'diagnosis timeline markers are missing',
    );
    await page
      .locator('.diagnosis-agent-status')
      .filter({ hasText: '口播转写' })
      .waitFor({ timeout: 10_000 });
    await page.locator('.diagnosis-video-card video').evaluate(
      (video) =>
        new Promise((resolve) => {
          if (video.readyState >= 1) resolve(true);
          else video.addEventListener('loadedmetadata', () => resolve(true), { once: true });
        }),
    );
    await page.locator('.diagnosis-issue-card').last().click();
    await page.waitForTimeout(300);
    const videoTime = await page.locator('.diagnosis-video-card video').evaluate((video) => video.currentTime);
    assert.ok(Number(videoTime) > 0, 'diagnosis issue did not seek the film');
    await page.locator('.diagnosis-workbench').screenshot({ path: '/tmp/openstudio-diagnosis-ui.png' });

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
