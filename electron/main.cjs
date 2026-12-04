const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { createVoiceboxManager } = require('./voicebox.cjs');

if (process.env.OPENSTUDIO_USER_DATA_DIR) {
  app.setPath('userData', path.resolve(process.env.OPENSTUDIO_USER_DATA_DIR));
}

const frontendRoot = path.resolve(__dirname, '..');
const packagedBackend = path.join(process.resourcesPath, 'backend');
const packagedEntryExists = fs.existsSync(path.join(packagedBackend, 'server.mjs'));
const backendRoot =
  process.env.OPENSTUDIO_BACKEND ??
  (packagedEntryExists ? packagedBackend : path.resolve(frontendRoot, '..', 'openstudio-backend'));
const token = crypto.randomUUID();
let backend = null;
let apiBase = '';
let quitting = false;
let logDir = '';
let mainLogFile = '';
let backendLogFile = '';
let voiceboxManager = null;
const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
  app.quit();
}

if (process.env.OPENSTUDIO_DEBUG_PORT) {
  app.commandLine.appendSwitch('remote-debugging-port', process.env.OPENSTUDIO_DEBUG_PORT);
}

function initializeLogs() {
  logDir = path.join(app.getPath('userData'), 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  mainLogFile = path.join(logDir, 'main.log');
  backendLogFile = path.join(logDir, 'backend.log');
  for (const file of [mainLogFile, backendLogFile]) {
    try {
      if (fs.statSync(file).size > 5 * 1024 * 1024) {
        fs.rmSync(`${file}.1`, { force: true });
        fs.renameSync(file, `${file}.1`);
      }
    } catch {
      // A missing or unreadable log starts fresh.
    }
  }
}

function appendLog(file, message) {
  try {
    fs.appendFileSync(file, `${new Date().toISOString()} ${message}\n`, { mode: 0o600 });
  } catch {
    // Logging must never block startup or shutdown.
  }
}

function logMain(message, error = false) {
  if (error) console.error(message);
  else console.log(message);
  if (mainLogFile) appendLog(mainLogFile, message);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => resolve(typeof address === 'object' && address ? address.port : 4317));
    });
  });
}

async function waitForHealth(base) {
  for (let i = 0; i < 120; i++) {
    try {
      const response = await fetch(`${base}/health`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return true;
    } catch {
      // starting
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

async function startBackend() {
  if (!logDir) initializeLogs();
  logMain('backend: allocating port');
  const port = await freePort();
  apiBase = `http://127.0.0.1:${port}/api/v1`;
  const bundledEntry = path.join(packagedBackend, 'server.mjs');
  const packagedEntry = fs.existsSync(bundledEntry);
  const entry = packagedEntry ? bundledEntry : path.join(backendRoot, 'dist', 'index.js');
  const hasDist = fs.existsSync(entry);
  const args = hasDist ? [entry] : ['--import', 'tsx', path.join(backendRoot, 'src', 'index.ts')];
  const node = process.env.OPENSTUDIO_NODE ?? (packagedEntry ? process.execPath : 'node');
  const environment = {
    ...process.env,
    ...(packagedEntry ? { ELECTRON_RUN_AS_NODE: '1' } : {}),
    OPENSTUDIO_HOST: '127.0.0.1',
    OPENSTUDIO_PORT: String(port),
    OPENSTUDIO_TOKEN: token,
    OPENSTUDIO_PARENT_PID: String(process.pid),
    OPENSTUDIO_APP_VERSION: app.getVersion(),
    OPENSTUDIO_LOG_DIR: logDir,
    OPENSTUDIO_TASKS_FILE:
      process.env.OPENSTUDIO_TASKS_FILE ?? path.join(app.getPath('userData'), 'tasks.json'),
    PATH: [
      process.env.PATH,
      '/opt/homebrew/bin',
      '/usr/local/bin',
      '/usr/bin',
      '/bin',
      '/usr/sbin',
      '/sbin',
    ]
      .filter(Boolean)
      .join(':'),
    OPENSTUDIO_DATA_DIR: process.env.OPENSTUDIO_DATA_DIR ?? path.join(app.getPath('userData'), 'projects'),
  };
  if (voiceboxManager) {
    const voicebox = voiceboxManager.status();
    if (voicebox.url) environment.OPENSTUDIO_VOICEBOX_URL = voicebox.url;
    environment.OPENSTUDIO_VOICEBOX_BIN = voicebox.binary;
    environment.OPENSTUDIO_VOICEBOX_DATA_DIR = voicebox.dataDir;
    environment.OPENSTUDIO_VOICEBOX_MODELS_DIR = voicebox.modelsDir;
    environment.OPENSTUDIO_VOICEBOX_LOG = voicebox.logPath;
  }
  const asrCandidate = process.env.OPENSTUDIO_WHISPER_BIN?.trim() ||
    (fs.existsSync(path.join(process.resourcesPath, 'asr', 'whisper-cli'))
      ? path.join(process.resourcesPath, 'asr', 'whisper-cli')
      : path.join(frontendRoot, 'vendor', 'asr', 'whisper-cli'));
  environment.OPENSTUDIO_WHISPER_BIN = asrCandidate;
  environment.OPENSTUDIO_ASR_MODELS_DIR =
    process.env.OPENSTUDIO_ASR_MODELS_DIR ?? path.join(app.getPath('userData'), 'asr-models');
  environment.OPENSTUDIO_ASR_BIN = asrCandidate;
  environment.OPENSTUDIO_RESOURCES = process.resourcesPath;
  if (process.env.OPENSTUDIO_VOICES_PATH) {
    environment.OPENSTUDIO_VOICES_PATH = process.env.OPENSTUDIO_VOICES_PATH;
  } else if (fs.existsSync(path.join(backendRoot, 'voices.json'))) {
    environment.OPENSTUDIO_VOICES_PATH = path.join(backendRoot, 'voices.json');
  }
  backend = spawn(node, args, {
    cwd: backendRoot,
    env: environment,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  backend.stdout?.on('data', (data) => {
    const text = `[openstudio-backend] ${data}`;
    console.log(text.trimEnd());
    appendLog(backendLogFile, text.trimEnd());
  });
  backend.stderr?.on('data', (data) => {
    const text = `[openstudio-backend] ${data}`;
    console.error(text.trimEnd());
    appendLog(backendLogFile, text.trimEnd());
  });
  backend.once('exit', (code, signal) => {
    appendLog(backendLogFile, `backend exited code=${code ?? 'null'} signal=${signal ?? 'null'}`);
    if (!quitting && typeof code === 'number' && code !== 0) {
      dialog.showErrorBox(
        'OpenStudio 后端已停止',
        `本地后端异常退出（code=${code ?? 'null'}）。\n日志：${backendLogFile}`,
      );
    }
  });
  logMain(`backend: waiting for health at ${apiBase}`);
  const ready = await waitForHealth(apiBase);
  if (!ready) throw new Error(`OpenStudio backend did not become ready at ${backendRoot}`);
  logMain('backend: healthy');
}

async function createWindow() {
  logMain('window: start');
  if (!apiBase) await startBackend();
  logMain('window: constructing BrowserWindow');
  const window = new BrowserWindow({
    width: 1600,
    height: 1040,
    minWidth: 1120,
    minHeight: 760,
    title: 'OpenStudio',
    backgroundColor: '#08090d',
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  logMain('window: BrowserWindow constructed');
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    const allowed = process.env.OPENSTUDIO_DEV_URL;
    if ((allowed && url.startsWith(allowed)) || url.startsWith('file://') || url.startsWith('http://127.0.0.1:')) {
      return;
    }
    event.preventDefault();
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
  });
  const dev = process.env.OPENSTUDIO_DEV_URL;
  logMain(dev ? `window: loading dev URL ${dev}` : 'window: loading packaged index.html');
  if (dev) await window.loadURL(dev);
  else await window.loadFile(path.join(frontendRoot, 'dist', 'index.html'));
  logMain('window: loaded');
}

ipcMain.on('openstudio:config', (event) => {
  event.returnValue = {
    apiBase,
    token,
    version: app.getVersion(),
    logsPath: logDir,
    voicebox: voiceboxManager?.status() ?? null,
  };
});
ipcMain.handle('openstudio:open-external', async (_event, url) => {
  if (typeof url === 'string' && /^https?:/.test(url)) await shell.openExternal(url);
});
ipcMain.handle('openstudio:reveal-path', async (_event, target) => {
  if (typeof target === 'string' && target) shell.showItemInFolder(target);
});
ipcMain.handle('openstudio:reveal-logs', async () => {
  if (mainLogFile && fs.existsSync(mainLogFile)) shell.showItemInFolder(mainLogFile);
  else if (logDir) await shell.openPath(logDir);
});

if (hasSingleInstanceLock) {
  app.on('second-instance', () => {
    const window = BrowserWindow.getAllWindows()[0];
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  });

  app.whenReady().then(async () => {
    initializeLogs();
    logMain(`OpenStudio starting version=${app.getVersion()} platform=${process.platform} arch=${process.arch}`);
    app.setAboutPanelOptions({
      applicationName: 'OpenStudio',
      applicationVersion: app.getVersion(),
      copyright: 'Local-first human + Agent video production.',
    });
    voiceboxManager = createVoiceboxManager({ app, frontendRoot, logMain });
    try {
      const status = await voiceboxManager.start();
      logMain(
        `Voicebox runtime state=${status.state} url=${status.url || 'none'} binary=${status.binary || 'none'} error=${status.error || 'none'}`,
        status.state === 'error' || status.state === 'missing',
      );
      await createWindow();
    } catch (error) {
      const message = error instanceof Error ? error.stack ?? error.message : String(error);
      logMain(message, true);
      dialog.showErrorBox(
        'OpenStudio 无法启动',
        `启动本地生产引擎失败。\n\n${error instanceof Error ? error.message : String(error)}\n\n日志：${mainLogFile}`,
      );
      app.quit();
      return;
    }
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) void createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

function stopBackend() {
  if (!backend) return;
  const child = backend;
  backend = null;
  child.kill('SIGTERM');
  setTimeout(() => {
    if (child.exitCode === null) child.kill('SIGKILL');
  }, 3_000).unref();
}

function stopVoicebox() {
  voiceboxManager?.stop();
}

function shutdown(signal) {
  if (quitting) return;
  quitting = true;
  stopBackend();
  stopVoicebox();
  logMain(`OpenStudio closing (${signal})`);
  app.quit();
}

app.on('before-quit', () => {
  stopBackend();
  stopVoicebox();
});
app.on('will-quit', () => {
  stopBackend();
  stopVoicebox();
});
process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('uncaughtException', (error) => {
  logMain(error instanceof Error ? error.stack ?? error.message : String(error), true);
  shutdown('uncaughtException');
});
process.once('unhandledRejection', (error) => {
  logMain(error instanceof Error ? error.stack ?? error.message : String(error), true);
  shutdown('unhandledRejection');
});
