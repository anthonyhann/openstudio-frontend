/// <reference types="vite/client" />

interface Window {
  openstudio?: {
    apiBase: string;
    token: string;
    platform: string;
    version?: string;
    logsPath?: string;
    voicebox?: {
      state: string;
      available: boolean;
      url: string;
      binary: string;
      version: string;
      error: string;
      logPath: string;
      dataDir: string;
      modelsDir: string;
      pid: number | null;
    } | null;
    openExternal?: (url: string) => Promise<void>;
    revealPath?: (path: string) => Promise<void>;
    revealLogs?: () => Promise<void>;
  };
}
