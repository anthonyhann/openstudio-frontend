const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => resolve(typeof address === 'object' && address ? address.port : 17493));
    });
  });
}

function createVoiceboxManager({ app, frontendRoot, logMain }) {
  const userData = app.getPath('userData');
  const voiceboxRoot = path.join(userData, 'voicebox');
  const dataDir = path.join(voiceboxRoot, 'data');
  const modelsDir = path.join(voiceboxRoot, 'models');
  const logsDir = path.join(userData, 'logs');
  const logFile = path.join(logsDir, 'voicebox.log');
  const externalUrl = process.env.OPENSTUDIO_VOICEBOX_URL?.trim().replace(/\/+$/, '') ?? '';
  let child = null;
  let baseUrl = externalUrl;
  let state = externalUrl ? 'starting' : 'idle';
  let error = '';
  let version = '';
  let binary = '';
  let healthTimer = null;
  let stopped = false;

  function appendLog(message) {
    try {
      fs.mkdirSync(logsDir, { recursive: true });
      fs.appendFileSync(logFile, `${new Date().toISOString()} ${message}\n`, { mode: 0o600 });
    } catch {
      // Voicebox logging must never block startup.
    }
  }

  function rotateLog() {
    try {
      fs.mkdirSync(logsDir, { recursive: true });
      if (fs.statSync(logFile).size > 5 * 1024 * 1024) {
        fs.rmSync(`${logFile}.1`, { force: true });
        fs.renameSync(logFile, `${logFile}.1`);
      }
    } catch {
      // Missing log starts fresh.
    }
  }

  function executableCandidate(candidate) {
    if (!candidate || !fs.existsSync(candidate)) return false;
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return true;
    } catch {
      return false;
    }
  }

  function resolveBinary() {
    const candidates = [
      process.env.OPENSTUDIO_VOICEBOX_SERVER?.trim(),
      process.env.OPENSTUDIO_VOICEBOX_BIN?.trim(),
      path.join(process.resourcesPath, 'voicebox', 'voicebox-server'),
      path.join(frontendRoot, 'vendor', 'voicebox', 'voicebox-server'),
      path.join(frontendRoot, '..', 'openstudio-backend', 'vendor', 'voicebox', 'voicebox-server'),
      '/Applications/Voicebox.app/Contents/MacOS/voicebox-server',
    ].filter(Boolean);
    return candidates.find(executableCandidate) ?? '';
  }

  async function probeHealth() {
    if (!baseUrl) return false;
    try {
      const response = await fetch(`${baseUrl}/health`, {
        signal: AbortSignal.timeout(2_000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async function waitUntilReady() {
    clearTimeout(healthTimer);
    healthTimer = null;
    const startedAt = Date.now();
    const wait = async () => {
      if (stopped) return;
      if (await probeHealth()) {
        state = externalUrl ? 'external' : 'ready';
        error = '';
        try {
          const response = await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(3_000) });
          const body = response.ok ? await response.json() : {};
          if (typeof body.version === 'string') version = body.version;
        } catch {
          // Version is informational; health already proved the runtime is usable.
        }
        appendLog(`health ready url=${baseUrl} version=${version || 'unknown'}`);
        return;
      }
      if (Date.now() - startedAt > 120_000) {
        state = 'error';
        error = `Voicebox did not become healthy at ${baseUrl}. See ${logFile}.`;
        appendLog(error);
        return;
      }
      healthTimer = setTimeout(() => void wait(), 1_000);
      healthTimer.unref?.();
    };
    await wait();
  }

  async function start() {
    if (process.env.OPENSTUDIO_VOICEBOX_DISABLE === '1') {
      state = 'disabled';
      error = 'Voicebox was disabled by OPENSTUDIO_VOICEBOX_DISABLE=1.';
      return status();
    }
    rotateLog();
    if (externalUrl) {
      baseUrl = externalUrl;
      state = 'starting';
      appendLog(`using external Voicebox at ${baseUrl}`);
      void waitUntilReady();
      return status();
    }
    binary = resolveBinary();
    if (!binary) {
      state = 'missing';
      error =
        'Bundled Voicebox server was not found. Reinstall OpenStudio or set OPENSTUDIO_VOICEBOX_SERVER.';
      appendLog(error);
      return status();
    }
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(modelsDir, { recursive: true });
    const port = await freePort();
    baseUrl = `http://127.0.0.1:${port}`;
    state = 'starting';
    error = '';
    const environment = {
      ...process.env,
      VOICEBOX_MODELS_DIR: modelsDir,
      VOICEBOX_CLOUD_ENABLED: '0',
      HF_HUB_DISABLE_TELEMETRY: '1',
      PYTHONUNBUFFERED: '1',
      ...(process.env.OPENSTUDIO_HF_ENDPOINT
        ? { HF_ENDPOINT: process.env.OPENSTUDIO_HF_ENDPOINT }
        : {}),
    };
    appendLog(`starting binary=${binary} url=${baseUrl}`);
    try {
      child = spawn(
        binary,
        [
          '--host',
          '127.0.0.1',
          '--port',
          String(port),
          '--data-dir',
          dataDir,
          '--parent-pid',
          String(process.pid),
        ],
        {
          cwd: voiceboxRoot,
          env: environment,
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );
    } catch (spawnError) {
      state = 'error';
      error = `Voicebox failed to launch: ${spawnError instanceof Error ? spawnError.message : String(spawnError)}`;
      appendLog(error);
      return status();
    }
    child.stdout?.on('data', (data) => {
      const text = String(data).trimEnd();
      if (text) {
        console.log(`[voicebox] ${text}`);
        appendLog(text);
      }
    });
    child.stderr?.on('data', (data) => {
      const text = String(data).trimEnd();
      if (text) {
        console.error(`[voicebox] ${text}`);
        appendLog(text);
      }
    });
    child.once('error', (spawnError) => {
      state = 'error';
      error = `Voicebox process error: ${spawnError.message}`;
      appendLog(error);
    });
    child.once('exit', (code, signal) => {
      appendLog(`Voicebox exited code=${code ?? 'null'} signal=${signal ?? 'null'}`);
      child = null;
      if (!stopped) {
        state = 'error';
        error = `Voicebox exited unexpectedly (code=${code ?? 'null'}, signal=${signal ?? 'null'}). See ${logFile}.`;
      }
    });
    void waitUntilReady();
    return status();
  }

  function stop() {
    stopped = true;
    clearTimeout(healthTimer);
    healthTimer = null;
    if (!child) return;
    const processToStop = child;
    child = null;
    try {
      processToStop.kill('SIGTERM');
    } catch {
      // The process may already be gone.
    }
    const timer = setTimeout(() => {
      try {
        if (processToStop.exitCode === null) processToStop.kill('SIGKILL');
      } catch {
        // Nothing left to stop.
      }
    }, 4_000);
    timer.unref();
    appendLog('Voicebox stop requested');
  }

  function status() {
    return {
      state,
      available: state === 'ready' || state === 'external',
      url: baseUrl,
      binary,
      version,
      error,
      logPath: logFile,
      dataDir,
      modelsDir,
      pid: child?.pid ?? null,
    };
  }

  return {
    start,
    stop,
    status,
    baseUrl: () => baseUrl,
    logFile,
  };
}

module.exports = { createVoiceboxManager };
