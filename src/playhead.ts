import { useSyncExternalStore } from 'react';

export type PlayheadState = {
  projectId: string;
  revision: string;
  currentTime: number;
  duration: number;
  playing: boolean;
};

const initial: PlayheadState = {
  projectId: '',
  revision: '',
  currentTime: 0,
  duration: 0,
  playing: false,
};

let state = initial;
let lastPublishedAt = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function publishPlayhead(next: PlayheadState) {
  const duration = Math.max(0, Number(next.duration) || 0);
  const currentTime = Math.max(0, Math.min(duration || Number.MAX_SAFE_INTEGER, Number(next.currentTime) || 0));
  const normalized = { ...next, currentTime, duration };
  const force =
    !state.playing ||
    normalized.playing !== state.playing ||
    normalized.projectId !== state.projectId ||
    normalized.revision !== state.revision;
  const now = performance.now();
  if (!force && now - lastPublishedAt < 50) return;
  if (
    normalized.currentTime === state.currentTime &&
    normalized.duration === state.duration &&
    normalized.playing === state.playing &&
    normalized.projectId === state.projectId &&
    normalized.revision === state.revision
  ) {
    return;
  }
  state = normalized;
  lastPublishedAt = now;
  emit();
}

function inScope(projectId: string, revision: string) {
  return state.projectId === projectId && state.revision === revision;
}

export function usePlayheadTime(projectId: string, revision: string) {
  return useSyncExternalStore(
    subscribe,
    () => (inScope(projectId, revision) ? state.currentTime : 0),
    () => 0,
  );
}

export function usePlayheadPlaying(projectId: string, revision: string) {
  return useSyncExternalStore(
    subscribe,
    () => (inScope(projectId, revision) ? state.playing : false),
    () => false,
  );
}

export function usePlayheadShotId(
  shots: Array<{ id: string; t0: number; t1: number }>,
  projectId: string,
  revision: string,
) {
  return useSyncExternalStore(
    subscribe,
    () => {
      if (!inScope(projectId, revision) || !shots.length) return '';
      const currentTime = state.currentTime;
      const shot = shots.find((item) => currentTime >= item.t0 && currentTime < item.t1);
      if (shot) return shot.id;
      const last = shots[shots.length - 1];
      return last && currentTime >= last.t1 - 0.0001 ? last.id : '';
    },
    () => '',
  );
}
