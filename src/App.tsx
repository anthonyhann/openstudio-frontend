import React from 'react';
import {
  API_BASE,
  EXPECTED_CONTRACT_VERSION,
  api,
  coverDownloadUrl,
  diagnosisMediaUrl,
  downloadUrl,
  mediaUrl,
  previewUrl,
  projectEventsUrl,
  type AgentConfig,
  type AgentRun,
  type CanvasImportReport,
  type CoverVariant,
  type Candidate,
  type Diagnostics,
  type DiagnosisIssue,
  type DiagnosisReport,
  type DiagnosisState,
  type FilmAspect,
  type FamilyPublishPackage,
  type GateId,
  type GateRun,
  type Platform,
  type PlatformMatrixReport,
  type PreflightReport,
  type ProjectSummary,
  type PronunciationEntry,
  type PronunciationLexicon,
  type Shot,
  type Snapshot,
  type Stage,
  type StylePack,
  type StylePackRecommendation,
  type MotionDocInput,
  type NativeShotSpec,
  type TemplateInspect,
  type TemplatePlan,
  type TemplateInfo,
  type TemplateAutoFitReport,
  type TemplateRankingReport,
  type Timeline,
  type VoiceProviderStatus,
  type VoiceRuntime,
  type VoiceTemplate,
} from './api';
import { ReferencePanel, ReferenceWorkbench } from './reference';
import { publishPlayhead, usePlayheadPlaying, usePlayheadShotId, usePlayheadTime } from './playhead';

type WorkspaceView = Stage | 'reference' | 'diagnosis';

const STAGES: Array<{ id: WorkspaceView; label: string; hint: string }> = [
  { id: 'script', label: '脚本', hint: '冻结输入' },
  { id: 'reference', label: '参考片', hint: 'R2 复刻工作台' },
  { id: 'diagnosis', label: '诊断', hint: '问题定位 · 三件套' },
  { id: 'storyboard', label: '分镜', hint: 'ShotSpec v1/v2' },
  { id: 'voice', label: '配音', hint: '克隆/服务商' },
  { id: 'review', label: '审片', hint: '预览与终渲' },
  { id: 'cover', label: '封面', hint: '平台候选' },
  { id: 'predict', label: '盲预测', hint: '锁定草稿' },
  { id: 'publish', label: '发布包', hint: '人工发布' },
];

const GATES: GateId[] = ['G0', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8'];
const PLATFORMS: Platform[] = ['douyin', 'bilibili', 'channels', 'xiaohongshu', 'x', 'youtube'];
const PLATFORM_LABEL: Record<Platform, string> = {
  douyin: '抖音',
  bilibili: 'B站',
  channels: '视频号',
  xiaohongshu: '小红书',
  x: 'X',
  youtube: 'YouTube',
};
const COVER_LOOK_LABEL: Record<string, string> = {
  'paper-editorial': '纸白证据卡',
  'frame-ledger': '真实帧账本',
  'ink-verdict': '暗场裁决',
  'magazine-index': '杂志索引',
  'yellow-method-card': '竖屏方法卡',
  'ai-hook': '强钩子（旧）',
  'ai-paper': '轻纸知识卡（旧）',
  'ai-contrast': '对比卡（旧）',
  'ai-cinema': '电影感（旧）',
  signal: 'Signal（旧）',
  editorial: 'Editorial（旧）',
  paper: 'Paper（旧）',
  cinema: 'Cinema（旧）',
};
const COVER_RECOMMENDATION_ORDER: Platform[] = [
  'bilibili',
  'youtube',
  'douyin',
  'xiaohongshu',
  'channels',
  'x',
];
const LOOK_LABEL: Record<Shot['look'], string> = {
  signal: 'Signal Stage',
  editorial: 'Editorial Heat',
  paper: 'Paper Notes',
  terminal: 'Terminal Field',
};
const LAYOUT_LABEL: Record<Shot['layout'], string> = {
  statement: '主张 / 标题',
  evidence: '证据 / 说明',
  list: '清单',
  quote: '引语',
};

function fmtTime(seconds: number) {
  const s = Math.max(0, Number(seconds) || 0);
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

function fmtPreciseTime(seconds: number) {
  const value = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(value / 60);
  const whole = Math.floor(value % 60);
  const tenths = Math.floor((value % 1) * 10);
  return `${minutes}:${String(whole).padStart(2, '0')}.${tenths}`;
}

function stillTime(file: string) {
  const match = file.match(/still-\d+-([\d.]+)\.png$/);
  return match ? Number(match[1]) : 0;
}

type TimelineCue = {
  index: number;
  shotId: string;
  t0: number;
  t1: number;
  text: string;
};

function flattenTimelineCues(shots: Shot[]): TimelineCue[] {
  return shots
    .flatMap((shot) =>
      (Array.isArray(shot.visual?.cues) ? shot.visual.cues : []).map((cue) => ({
        shotId: shot.id,
        t0: cue.t0,
        t1: cue.t1,
        text: cue.text,
      })),
    )
    .sort((left, right) => left.t0 - right.t0)
    .map((cue, index) => ({ ...cue, index }));
}

function gateLatest(snapshot: Snapshot, gate: GateId): GateRun | undefined {
  return [...snapshot.gates].reverse().find((run) => run.gate === gate);
}

function gateChip(run?: GateRun) {
  if (!run) return { label: '未跑', className: 'muted' };
  if (run.status === 'pass') return { label: '通过', className: 'good' };
  if (run.status === 'fail') return { label: '失败', className: 'bad' };
  return { label: '待完成', className: 'warn' };
}

function projectMedia(snapshot: Snapshot, relative: string) {
  const path = relative
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return mediaUrl(`/api/v1/projects/${encodeURIComponent(snapshot.manifest.id)}/media/${path}`);
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

async function sha256Hex(value: string) {
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  } catch {
    return '';
  }
}

function shortHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

async function fileToBase64(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

function canvasPath(file: File, root: string) {
  const raw = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
  const normalized = raw.replace(/\\/g, '/').replace(/^\/+/, '');
  return root && normalized.startsWith(`${root}/`) ? normalized.slice(root.length + 1) : normalized;
}

function resizeTimelineForCanvas(
  timeline: Timeline,
  metadata: CanvasImportReport['metadata'],
): Timeline {
  const duration = Math.max(0.5, metadata.duration);
  const weights = timeline.shots.map((shot) => Math.max(0.001, shot.t1 - shot.t0));
  const total = weights.reduce((sum, value) => sum + value, 0) || 1;
  let cursor = 0;
  const shots = timeline.shots.map((shot, index) => {
    const last = index === timeline.shots.length - 1;
    const t0 = cursor;
    const end = last
      ? duration
      : Math.min(duration - 0.01, cursor + (weights[index]! / total) * duration);
    const t1 = Math.max(t0 + 0.01, end);
    cursor = t1;
    return {
      ...shot,
      t0: Math.round(t0 * 1000) / 1000,
      t1: Math.round(t1 * 1000) / 1000,
    };
  });
  return {
    ...timeline,
    width: metadata.width,
    height: metadata.height,
    fps: metadata.fps,
    duration: Math.round(duration * 1000) / 1000,
    shots,
  };
}

export function App() {
  const [projects, setProjects] = React.useState<ProjectSummary[]>([]);
  const [snapshot, setSnapshot] = React.useState<Snapshot | null>(null);
  const [diagnosis, setDiagnosis] = React.useState<DiagnosisState | null>(null);
  const [diagnosisError, setDiagnosisError] = React.useState('');
  const [view, setView] = React.useState<WorkspaceView>('script');
  const [busy, setBusy] = React.useState('');
  const [error, setError] = React.useState('');
  const [catalog, setCatalog] = React.useState<VoiceTemplate[]>([]);
  const [templates, setTemplates] = React.useState<TemplateInfo[]>([]);
  const [providers, setProviders] = React.useState<VoiceProviderStatus[]>([]);
  const [selectedShotId, setSelectedShotId] = React.useState('');
  const [selectedStylePackId, setSelectedStylePackId] = React.useState('');
  const [stylePackManual, setStylePackManual] = React.useState(false);
  const [styleRecommendation, setStyleRecommendation] = React.useState<StylePackRecommendation | null>(null);
  const [stylePackError, setStylePackError] = React.useState('');
  const [styleCatalog, setStyleCatalog] = React.useState<StylePack[]>([]);
  const [styleFamilies, setStyleFamilies] = React.useState<string[]>([]);
  const [selectedReferenceId, setSelectedReferenceId] = React.useState('');
  const [previewCandidateId, setPreviewCandidateId] = React.useState('');
  const [contract, setContract] = React.useState('');
  const [liveText, setLiveText] = React.useState('');
  const [renderProgress, setRenderProgress] = React.useState(0);
  const [showDiagnostics, setShowDiagnostics] = React.useState(false);
  const previewControllerRef = React.useRef<PreviewMonitorHandle>(null);
  const shotListRef = React.useRef<HTMLDivElement>(null);
  const leftRailRef = React.useRef<HTMLElement>(null);
  const playheadShotId = usePlayheadShotId(
    snapshot?.timeline.shots ?? [],
    snapshot?.manifest.id ?? '',
    snapshot?.manifest.currentRevision ?? '',
  );

  const refresh = React.useCallback(async (id?: string) => {
    const list = await api.listProjects();
    setProjects(list.projects);
    const nextId = id ?? snapshot?.manifest.id ?? list.projects[0]?.id;
    if (!nextId) {
      setSnapshot(null);
      return null;
    }
    const next = await api.getProject(nextId);
    setSnapshot(next);
    return next;
  }, [snapshot?.manifest.id]);

  React.useEffect(() => {
    void (async () => {
      try {
        const [health, voices, templateCatalog, providerList] = await Promise.all([
          api.health(),
          api.voiceCatalog(),
          api.templates(),
          api.voiceProviders(),
        ]);
        if (health.contractVersion !== EXPECTED_CONTRACT_VERSION) {
          throw new Error(
            `API 契约不匹配：前端要求 ${EXPECTED_CONTRACT_VERSION}，后端为 ${health.contractVersion}。请同步启动对应版本。`,
          );
        }
        setContract(health.contractVersion);
        setCatalog(voices.voices);
        setTemplates(templateCatalog.templates);
        setProviders(providerList.providers);
        const next = await refresh();
        if (next) {
          setView(next.manifest.stage === 'storyboard' ? 'storyboard' : next.manifest.stage);
          setSelectedShotId(next.timeline.shots[0]?.id ?? '');
        }
      } catch (e) {
        setError(errorMessage(e));
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    const projectId = snapshot?.manifest.id;
    if (!projectId) return;
    const source = new EventSource(projectEventsUrl(projectId));
    let refreshTimer: number | undefined;
    source.onmessage = (message) => {
      try {
        const event = JSON.parse(message.data) as {
          type: string;
          status?: string;
          percent?: number;
          stage?: string;
          gate?: string;
          phase?: string;
          provider?: string;
          model?: string;
          runId?: string;
          error?: string;
          message?: string;
        };
        if (event.type === 'render.progress') {
          const percent = Math.max(0, Math.min(100, Number(event.percent) || 0));
          setRenderProgress(percent);
          setLiveText(
            event.error
              ? `渲染失败：${event.error}`
              : event.stage === 'encode'
                ? 'FFmpeg 编码中'
                : event.stage === 'complete'
                  ? '终片渲染完成'
                  : `Chrome 逐帧 ${percent}%`,
          );
          return;
        }
        if (event.type === 'voice.progress') {
          setLiveText(
            event.phase === 'complete'
              ? '配音生成完成'
              : event.phase === 'failed'
                ? `配音失败：${event.error ?? ''}`
                : `${event.provider ?? 'voice'} 正在合成`,
          );
          if (event.phase === 'complete' || event.phase === 'failed') {
            window.clearTimeout(refreshTimer);
            refreshTimer = window.setTimeout(() => {
              void api.getProject(projectId).then(setSnapshot).catch(() => undefined);
            }, 450);
          }
          return;
        }
        if (event.type === 'agent.activity') {
          setLiveText(
            event.message
              ? `Agent · ${event.message}`
              : `Agent · ${event.phase ?? 'working'}`,
          );
          if (event.status === 'ready' || event.status === 'failed') {
            window.clearTimeout(refreshTimer);
            refreshTimer = window.setTimeout(() => {
              void api.getProject(projectId).then(setSnapshot).catch(() => undefined);
            }, 300);
          }
          return;
        }
        if (event.type === 'reference.progress') {
          setLiveText(
            event.message
              ? `${event.message}${event.percent !== undefined ? ` · ${event.percent}%` : ''}`
              : '参考片分析中',
          );
          return;
        }
        if (event.type === 'diagnosis.progress') {
          setLiveText(
            event.message
              ? `诊断 · ${event.message}${event.percent !== undefined ? ` · ${event.percent}%` : ''}`
              : '短片诊断中',
          );
          return;
        }
        if (event.type === 'diagnosis.updated') {
          setLiveText('短片诊断已更新');
          window.clearTimeout(refreshTimer);
          refreshTimer = window.setTimeout(() => {
            void api.diagnosis(projectId).then(setDiagnosis).catch(() => undefined);
          }, 300);
          return;
        }
        if (event.type === 'reference.updated') {
          setLiveText('参考片状态已更新');
        }
        if (event.type === 'gate.updated') {
          setLiveText(`${event.gate ?? 'gate'} ${event.status ?? ''}`);
        } else if (event.type === 'cover.updated') {
          setLiveText('封面候选已更新');
        } else if (event.type === 'candidate.updated') {
          setLiveText('候选镜位已更新');
        } else if (event.type === 'stream.ready') {
          setLiveText('实时事件已连接');
          return;
        }
        window.clearTimeout(refreshTimer);
        refreshTimer = window.setTimeout(() => {
          void api.getProject(projectId).then(setSnapshot).catch(() => undefined);
        }, 260);
      } catch {
        // Ignore malformed heartbeat payloads; EventSource reconnects on its own.
      }
    };
    return () => {
      window.clearTimeout(refreshTimer);
      source.close();
    };
  }, [snapshot?.manifest.id]);

  React.useEffect(() => {
    setPreviewCandidateId('');
    setSelectedReferenceId('');
    setSelectedStylePackId('');
    setStylePackManual(false);
    setStyleRecommendation(null);
    setStylePackError('');
    setDiagnosis(null);
    setDiagnosisError('');
  }, [snapshot?.manifest.id]);

  React.useEffect(() => {
    if (!snapshot) return;
    let cancelled = false;
    void api
      .diagnosis(snapshot.manifest.id)
      .then((state) => {
        if (!cancelled) {
          setDiagnosis(state);
          setDiagnosisError('');
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) setDiagnosisError(errorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [snapshot?.manifest.id]);

  React.useEffect(() => {
    let cancelled = false;
    void api
      .stylePacks({ limit: 100 })
      .then((catalog) => {
        if (cancelled) return;
        setStyleCatalog(catalog.packs);
        setStyleFamilies(catalog.families);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    if (!snapshot) return;
    let cancelled = false;
    void api
      .recommendStylePacks({
        text: snapshot.script,
        aspect: snapshot.manifest.format.aspect,
        limit: 8,
      })
      .then((recommendation) => {
        if (cancelled) return;
        setStyleRecommendation(recommendation);
        setStylePackError('');
        setSelectedStylePackId((current) => {
          if (stylePackManual) return current;
          if (current && recommendation.recommendations.some((item) => item.pack.id === current)) {
            return current;
          }
          if (snapshot.timeline.stylePack) return snapshot.timeline.stylePack.id;
          return recommendation.recommendations[0]?.pack.id ?? '';
        });
      })
      .catch((error: unknown) => {
        if (!cancelled) setStylePackError(errorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [
    snapshot?.manifest.id,
    snapshot?.manifest.currentRevision,
    snapshot?.manifest.format.aspect,
    snapshot?.script,
    snapshot?.timeline.stylePack?.id,
    stylePackManual,
  ]);

  React.useEffect(() => {
    if (!selectedStylePackId || !styleRecommendation) return;
    if (styleRecommendation.recommendations.some((item) => item.pack.id === selectedStylePackId)) return;
    let cancelled = false;
    void api
      .stylePack(selectedStylePackId)
      .then((pack) => {
        if (cancelled) return;
        setStyleRecommendation((current) =>
          current
            ? {
                ...current,
                recommendations: [
                  {
                    pack,
                    score: 0,
                    reasons: ['当前工程已绑定'],
                    matchedSubjects: [],
                  },
                  ...current.recommendations,
                ],
              }
            : current,
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [selectedStylePackId, styleRecommendation?.generatedAt]);

  React.useEffect(() => {
    const shots = snapshot?.reference.analysis?.shots ?? [];
    if (shots.length && !shots.some((shot) => shot.id === selectedReferenceId)) {
      setSelectedReferenceId(shots[0]!.id);
    }
  }, [snapshot?.reference.analysis?.analyzedAt, selectedReferenceId]);

  React.useEffect(() => {
    if (!playheadShotId) return;
    const row = shotListRef.current?.querySelector<HTMLElement>(`[data-shot-id="${playheadShotId}"]`);
    const rail = leftRailRef.current;
    if (!row || !rail) return;
    const railRect = rail.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    const margin = 18;
    if (rowRect.top < railRect.top + margin) {
      rail.scrollTop -= railRect.top + margin - rowRect.top;
    } else if (rowRect.bottom > railRect.bottom - margin) {
      rail.scrollTop += rowRect.bottom - railRect.bottom + margin;
    }
  }, [playheadShotId]);

  const work = React.useCallback(
    async <T,>(label: string, task: () => Promise<T>, after?: (value: T) => unknown) => {
      setBusy(label);
      setError('');
      try {
        const value = await task();
        await after?.(value);
        return value;
      } catch (e) {
        setError(errorMessage(e));
        return undefined;
      } finally {
        setBusy('');
      }
    },
    [],
  );

  const selectProject = (id: string) =>
    work('打开工程', () => api.getProject(id), (next) => {
      setSnapshot(next);
      setView(next.manifest.stage);
      setSelectedShotId(next.timeline.shots[0]?.id ?? '');
    });

  const createProject = (title: string, script: string, aspect: FilmAspect = '9:16') =>
    work('创建工程', () => api.createProject({ title, script, format: { aspect } }), async (next) => {
      setSnapshot(next);
      setView('script');
      setSelectedShotId(next.timeline.shots[0]?.id ?? '');
      await refresh(next.manifest.id);
    });

  const activeCandidate = snapshot?.candidates.find(
    (candidate) => candidate.id === previewCandidateId && candidate.preview,
  );
  const selectedStylePack =
    styleRecommendation?.recommendations.find((item) => item.pack.id === selectedStylePackId)?.pack ?? null;
  const chooseStylePack = (id: string) => {
    setStylePackManual(true);
    setSelectedStylePackId(id);
  };

  if (!snapshot) {
    return (
      <div className="app-shell landing">
        <div className="ambient ambient-a" />
        <div className="ambient ambient-b" />
        <header className="landing-bar">
          <Brand />
          <span className="contract">{contract ? `contract ${contract}` : API_BASE}</span>
        </header>
        <section className="landing-hero">
          <div className="eyebrow">LOCAL-FIRST / HUMAN + AGENT</div>
          <h1>一张片，<br /><em>两个人</em>都能改。</h1>
          <p>
            OpenStudio 把脚本、配音、模板、封面、签位和证据放进同一个工程容器。
            Agent 生成候选镜位，人保留主线、覆盖层和最终决定权。
          </p>
          <NewProject onCreate={createProject} busy={busy} />
          {projects.length ? (
            <div className="recent-projects">
              <span className="section-label">最近工程</span>
              <div className="recent-list">
                {projects.slice(0, 5).map((project) => (
                  <button key={project.id} onClick={() => void selectProject(project.id)}>
                    <span>{project.title}</span>
                    <small>{project.stage} · {new Date(project.updatedAt).toLocaleString()}</small>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {error ? <div className="error-banner">{error}</div> : null}
        </section>
        <footer className="landing-foot">OpenStudio · 口播讲解优先 · macOS Apple Silicon · 本地处理</footer>
      </div>
    );
  }

  const scriptG1 = gateLatest(snapshot, 'G1');
  const scriptFrozen = Boolean(snapshot.manifest.frozen.scriptHash);
  const scriptSealed = Boolean(
    scriptFrozen &&
      scriptG1?.status === 'pass' &&
      scriptG1.revision === snapshot.manifest.currentRevision,
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <Brand />
        <div className="project-switcher">
          <span className="section-label">PROJECT</span>
          <select value={snapshot.manifest.id} onChange={(event) => void selectProject(event.target.value)}>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>{project.title}</option>
            ))}
          </select>
          <span className="revision" title={snapshot.manifest.currentRevision}>
            rev {snapshot.manifest.currentRevision.slice(0, 8)}
          </span>
        </div>
        <div className="top-actions">
        <span className={`stage-pill ${view}`}>
          {view}
          {view === 'script' && scriptSealed ? ' · frozen' : ''}
        </span>
          <button className="ghost" onClick={() => setShowDiagnostics(true)}>环境诊断</button>
          <button
            className="ghost"
            disabled={Boolean(busy) || snapshot.operations.length <= 1}
            title="撤销最近一次直接写入，生成新的 revision"
            onClick={() =>
              work(
                '撤销上一步',
                () => api.undo(snapshot.manifest.id, snapshot.manifest.currentRevision),
                (next) => setSnapshot(next),
              )
            }
          >
            撤销
          </button>
          <button className="ghost" onClick={() => void refresh(snapshot.manifest.id)}>刷新</button>
          <button className="primary" onClick={() => setSnapshot(null)}>新工程</button>
        </div>
      </header>

      <div className="workspace">
        <aside className="left-rail" ref={leftRailRef}>
          <div className="rail-section">
            <span className="section-label">PRODUCTION</span>
            <nav className="stage-nav">
              {STAGES.map((stage, index) => (
                <button
                  key={stage.id}
                  className={view === stage.id ? 'active' : ''}
                  onClick={() => setView(stage.id)}
                >
                  <span className="stage-index">{String(index + 1).padStart(2, '0')}</span>
                  <span>
                    <span className="stage-name">
                      <b>{stage.label}</b>
                      {stage.id === 'script' && scriptFrozen ? (
                        <span className={`stage-frozen ${scriptSealed ? '' : 'pending'}`}>
                          {scriptSealed ? '已冻结' : '待 G1'}
                        </span>
                      ) : null}
                    </span>
                    <small>{stage.hint}</small>
                  </span>
                </button>
              ))}
            </nav>
          </div>
          {view !== 'diagnosis' ? (
            <>
              <div className="rail-section">
                <span className="section-label">SHOTS · {snapshot.timeline.shots.length}</span>
                <div className="shot-list" ref={shotListRef}>
                  {snapshot.timeline.shots.map((shot) => (
                    <button
                      key={shot.id}
                      data-shot-id={shot.id}
                      className={`shot-row ${selectedShotId === shot.id ? 'selected' : ''} ${playheadShotId === shot.id ? 'current' : ''}`}
                      onClick={() => {
                        previewControllerRef.current?.seek(shot.t0);
                        setSelectedShotId(shot.id);
                        setView('storyboard');
                      }}
                    >
                      <span className="shot-dot" style={{ background: shot.accent }} />
                      <span><b>{shot.title}</b><small>{fmtTime(shot.t0)} — {fmtTime(shot.t1)}</small></span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="rail-section gate-stack">
                <span className="section-label">GATES</span>
                {GATES.map((gate) => {
                  const chip = gateChip(gateLatest(snapshot, gate));
                  return (
                    <div className="gate-mini" key={gate}>
                      <span>{gate}</span>
                      <span className={`chip ${chip.className}`}>{chip.label}</span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}
        </aside>

        <main className="center-stage">
          {view === 'diagnosis' ? (
            <DiagnosisWorkbench
              snapshot={snapshot}
              diagnosis={diagnosis}
              error={diagnosisError}
            />
          ) : view === 'reference' ? (
            <ReferenceWorkbench
              snapshot={snapshot}
              selectedReferenceId={selectedReferenceId}
              onSelectReference={setSelectedReferenceId}
            />
          ) : (
            <>
              <div className="preview-card">
                <div className="preview-toolbar">
                  <div>
                    <span className="section-label">FILM PREVIEW</span>
                    <h2>{snapshot.manifest.title}</h2>
                  </div>
                  <div className="preview-meta">
                    {activeCandidate ? <span className="candidate-preview-label">CANDIDATE · {activeCandidate.id.slice(0, 8)}</span> : null}
                    <span>{snapshot.timeline.width}×{snapshot.timeline.height}</span>
                    <span>{snapshot.timeline.fps} fps</span>
                    <span>{snapshot.timeline.duration.toFixed(2)}s</span>
                    {activeCandidate ? (
                      <button className="ghost tiny" onClick={() => setPreviewCandidateId('')}>回到正片</button>
                    ) : null}
                  </div>
                </div>
                <PreviewMonitor
                  snapshot={snapshot}
                  candidate={activeCandidate}
                  controller={previewControllerRef}
                />
              </div>
              <Timeline
                snapshot={snapshot}
                selectedShotId={selectedShotId}
                onSeek={(time) => previewControllerRef.current?.seek(time)}
                onSelectShot={(shotId) => {
                  setSelectedShotId(shotId);
                  setView('storyboard');
                }}
              />
            </>
          )}
          <div className="activity-strip">
            <span className="pulse" />
            <span>
              {liveText ||
                busy ||
                (snapshot.render?.status === 'running'
                  ? `渲染中 ${renderProgress}%`
                  : '本地工程已同步')}
            </span>
            <span className="sep">·</span>
            <span>{snapshot.candidates.filter((candidate) => candidate.status === 'ready').length} 个候选镜位</span>
            <span className="sep">·</span>
            <span>{snapshot.voice.takes.length} 条配音 take</span>
            <span className="sep">·</span>
            <span>{snapshot.covers.variants.length} 个封面候选</span>
            {snapshot.reference.analysis ? (
              <>
                <span className="sep">·</span>
                <span>{snapshot.reference.analysis.shots.length} 个参考镜头</span>
              </>
            ) : null}
          </div>
        </main>

        <aside className="right-panel">
          <div className="panel-head">
            <div>
              <span className="section-label">STAGE WORKBENCH</span>
              <h2>{STAGES.find((stage) => stage.id === view)?.label ?? view}</h2>
            </div>
            <span className="live-dot" />
          </div>
          <div className="panel-scroll">
            {view === 'reference' ? (
              <ReferencePanel
                snapshot={snapshot}
                selectedReferenceId={selectedReferenceId}
                onSelectReference={setSelectedReferenceId}
                busy={busy}
                work={work}
                onSnapshot={setSnapshot}
              />
            ) : null}
            {view === 'diagnosis' ? (
              <DiagnosisPanel
                snapshot={snapshot}
                diagnosis={diagnosis}
                error={diagnosisError}
                busy={busy}
                work={work}
                onDiagnosis={(next) => {
                  setDiagnosis(next);
                  setDiagnosisError('');
                }}
              />
            ) : null}
            {view === 'script' ? (
              <ScriptPanel
                snapshot={snapshot}
                busy={busy}
                work={work}
                onSnapshot={setSnapshot}
                onVariant={(next) => void refresh(next.manifest.id)}
                onContinue={() => setView('storyboard')}
              />
            ) : null}
            {view === 'storyboard' ? (
              <StoryboardPanel
                snapshot={snapshot}
                templates={templates}
                styleRecommendation={styleRecommendation}
                styleCatalog={styleCatalog}
                styleFamilies={styleFamilies}
                stylePackError={stylePackError}
                selectedStylePack={selectedStylePack}
                selectedStylePackId={selectedStylePackId}
                onSelectStylePack={chooseStylePack}
                selectedShotId={selectedShotId}
                onSelectShot={setSelectedShotId}
                busy={busy}
                work={work}
                onSnapshot={setSnapshot}
                onPreviewCandidate={(candidate) => setPreviewCandidateId(candidate.id)}
                onRefreshTemplates={async () => {
                  const catalog = await api.templates();
                  setTemplates(catalog.templates);
                }}
                onContinue={() => setView('voice')}
              />
            ) : null}
            {view === 'voice' || view === 'look' ? (
              <VoicePanel
                snapshot={snapshot}
                catalog={catalog}
                providers={providers}
                onProviders={setProviders}
                onCatalog={setCatalog}
                busy={busy}
                work={work}
                onSnapshot={setSnapshot}
                onContinue={() => setView('review')}
              />
            ) : null}
            {view === 'review' ? (
              <ReviewPanel snapshot={snapshot} busy={busy} work={work} onSnapshot={setSnapshot} onContinue={() => setView('cover')} />
            ) : null}
            {view === 'cover' ? (
              <CoverPanel snapshot={snapshot} busy={busy} work={work} onSnapshot={setSnapshot} onContinue={() => setView('predict')} />
            ) : null}
            {view === 'predict' ? (
              <PredictPanel snapshot={snapshot} busy={busy} work={work} onSnapshot={setSnapshot} onContinue={() => setView('publish')} />
            ) : null}
            {view === 'publish' ? (
              <PublishPanel
                snapshot={snapshot}
                busy={busy}
                work={work}
                onSnapshot={setSnapshot}
                onOpenProject={(projectId) => void refresh(projectId)}
              />
            ) : null}
            {view !== 'diagnosis' ? (
              <AgentPanel
                snapshot={snapshot}
                busy={busy}
                work={work}
                onSnapshot={setSnapshot}
                onPreviewCandidate={(candidate) => setPreviewCandidateId(candidate.id)}
                styleRecommendation={styleRecommendation}
                styleCatalog={styleCatalog}
                selectedStylePackId={selectedStylePackId}
                onSelectStylePack={chooseStylePack}
              />
            ) : null}
          </div>
        </aside>
      </div>
      {busy ? (
        <div className="busy-bar">
          <span />
          {busy}
          {renderProgress > 0 && /渲染/.test(busy) ? ` · ${renderProgress}%` : ''}
        </div>
      ) : null}
      {error ? (
        <div className="error-banner floating" role="alert">
          <span>{error}</span>
          <button onClick={() => setError('')}>×</button>
        </div>
      ) : null}
      {showDiagnostics ? (
        <DiagnosticsModal
          onClose={() => setShowDiagnostics(false)}
          onChanged={() => void refresh(snapshot.manifest.id).catch(() => undefined)}
        />
      ) : null}
    </div>
  );
}

function DiagnosticsModal({
  onClose,
  onChanged,
}: {
  onClose: () => void;
  onChanged?: () => void;
}) {
  const [data, setData] = React.useState<Diagnostics | null>(null);
  const [error, setError] = React.useState('');
  const [copied, setCopied] = React.useState(false);
  const [retrying, setRetrying] = React.useState('');
  const [retryFlash, setRetryFlash] = React.useState('');
  const load = React.useCallback(async () => {
    setError('');
    try {
      setData(await api.diagnostics());
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }, []);
  React.useEffect(() => {
    void load();
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [load, onClose]);
  const tool = (ok: boolean) => (
    <span className={`chip ${ok ? 'good' : 'bad'}`}>{ok ? 'ready' : 'missing'}</span>
  );
  const copy = async () => {
    if (!data) return;
    await navigator.clipboard?.writeText(JSON.stringify(data, null, 2));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };
  const retryTask = async (id: string) => {
    setRetrying(id);
    setError('');
    setRetryFlash('');
    try {
      await api.retryTask(id);
      setRetryFlash('任务已重新执行；结果会出现在活动流或对应阶段。');
      await load();
      onChanged?.();
    } catch (reason) {
      setError(errorMessage(reason));
      await load();
    } finally {
      setRetrying('');
    }
  };
  const attentionTasks = (data?.tasks.recent ?? []).filter(
    (task) => task.state === 'interrupted' || task.state === 'failed',
  );
  return (
    <div className="diagnostics-backdrop" onClick={onClose}>
      <section className="diagnostics-modal" onClick={(event) => event.stopPropagation()}>
        <div className="diagnostics-head">
          <div>
            <span className="section-label">ENVIRONMENT / SUPPORT</span>
            <h2>OpenStudio 诊断</h2>
          </div>
          <button className="ghost tiny" onClick={onClose}>关闭</button>
        </div>
        {error ? <div className="error-banner">{error}</div> : null}
        {data ? (
          <>
            <div className="diagnostics-grid">
              <span><small>VERSION</small><b>{data.version}</b></span>
              <span><small>CONTRACT</small><b>{data.contractVersion}</b></span>
              <span><small>NODE</small><b>{data.runtime.node}</b></span>
              <span><small>PROJECTS</small><b>{data.projects.count}</b></span>
              <span><small>TEMPLATES</small><b>{data.templateLibrary.count}</b></span>
              <span><small>TASK</small><b>{data.tasks.busy ? data.tasks.current?.label ?? 'busy' : 'idle'}</b></span>
            </div>
            <div className={`diagnostics-warning ${data.warnings.length ? 'warning' : 'good'}`}>
              {data.warnings.length ? data.warnings.join(' · ') : '核心环境检查通过。'}
            </div>
            {data.tasks.recovered ? (
              <div className="diagnostics-warning warning">
                {data.tasks.recovered} 个后台任务在后端重启前未完成，已标记为中断。可重放的任务会出现在下方。
              </div>
            ) : null}
            {retryFlash ? <div className="diagnostics-warning good">{retryFlash}</div> : null}
            {attentionTasks.length ? (
              <div className="diagnostics-section">
                <span className="section-label">TASK RECOVERY</span>
                <div className="diagnostics-task-list">
                  {attentionTasks.map((task) => (
                    <div className="diagnostics-task-row" key={task.id}>
                      <span className={`chip ${task.state === 'failed' ? 'bad' : 'warn'}`}>
                        {task.state}
                      </span>
                      <div className="diagnostics-task-copy">
                        <b>{task.label}</b>
                        <small>
                          {task.error ||
                            (task.retryable
                              ? '中断前已保存可重放请求。'
                              : '没有可重放请求，请回到对应阶段重新触发。')}
                          {task.retriedAt ? ' · 已重试' : ''}
                        </small>
                      </div>
                      {task.retryable ? (
                        <button
                          className="ghost tiny"
                          disabled={Boolean(retrying)}
                          onClick={() => void retryTask(task.id)}
                        >
                          {retrying === task.id ? '重试中…' : '重试'}
                        </button>
                      ) : (
                        <span className="chip muted">手动</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="diagnostics-section">
              <span className="section-label">TOOLS</span>
              <div className="diagnostics-tool-row">
                {tool(data.tools.chrome.available)}
                <span>Google Chrome</span>
                <code>{data.tools.chrome.path}</code>
              </div>
              <div className="diagnostics-tool-row">
                {tool(data.tools.ffmpeg.available)}
                <span>ffmpeg</span>
                <code>{data.tools.ffmpeg.version ?? data.tools.ffmpeg.error ?? ''}</code>
              </div>
              <div className="diagnostics-tool-row">
                {tool(data.tools.ffprobe.available)}
                <span>ffprobe</span>
                <code>{data.tools.ffprobe.version ?? data.tools.ffprobe.error ?? ''}</code>
              </div>
            </div>
            <div className="diagnostics-section">
              <span className="section-label">SERVICES</span>
              <div className="diagnostics-tool-row">
                {tool(data.agent.configured)}<span>内置 Agent</span>
                <code>{data.agent.model || 'not configured'}</code>
              </div>
              <div className="diagnostics-tool-row">
                {tool(data.voice.voicebox.available)}<span>Voicebox</span>
                <code>
                  {data.voice.voicebox.available
                    ? `${data.voice.voicebox.version || 'connected'} · ${data.voice.voicebox.profiles} profiles`
                    : data.voice.voicebox.error || data.voice.voicebox.state}
                </code>
              </div>
              <div className="diagnostics-tool-row">
                {tool(data.voice.asr.available)}<span>本地 ASR</span>
                <code>
                  {data.voice.asr.available
                    ? `${data.voice.asr.model} · ${data.voice.asr.binaryVersion}`
                    : data.voice.asr.error || data.voice.asr.state}
                </code>
              </div>
              <div className="diagnostics-tool-row">
                {tool(data.voice.providers.some((provider) => provider.configured))}
                <span>云配音</span>
                <code>{data.voice.providers.filter((provider) => provider.configured).length} configured</code>
              </div>
            </div>
            <div className="diagnostics-paths">
              <span className="section-label">PATHS</span>
              <code>{data.paths.dataDir}</code>
              <code>{data.paths.templateLibrary}</code>
              <code>{window.openstudio?.logsPath ?? data.paths.logsHint}</code>
            </div>
            <div className="button-row">
              <button className="primary" onClick={() => void load()}>重新检查</button>
              <button className="ghost" onClick={() => void copy()}>{copied ? '已复制' : '复制诊断'}</button>
              {window.openstudio?.revealLogs ? (
                <button className="ghost" onClick={() => void window.openstudio?.revealLogs?.()}>
                  打开日志目录
                </button>
              ) : null}
            </div>
          </>
        ) : !error ? (
          <div className="empty-note">正在检查本地环境…</div>
        ) : null}
      </section>
    </div>
  );
}

function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark"><i /></span>
      <span className="brand-name">OPENSTUDIO</span>
      <span className="brand-beta">BETA</span>
    </div>
  );
}

function NewProject({
  onCreate,
  busy,
}: {
  onCreate: (title: string, script: string, aspect: FilmAspect) => void;
  busy: string;
}) {
  const [title, setTitle] = React.useState('把一条口播做成片');
  const [aspect, setAspect] = React.useState<FilmAspect>('9:16');
  const [script, setScript] = React.useState(
    '先说问题：AI 能生成片子，但人为什么还要接手？\n\n再说判断：真正缺的不是生成，而是同一份工程里，人和 Agent 都能继续改。\n\n最后给做法：脚本冻结、配音实测、模板优先、封面单独过门。',
  );
  return (
    <div className="new-project">
      <div className="new-project-fields">
        <label>
          <span>项目标题</span>
          <input value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label>
          <span>口播初稿</span>
          <textarea value={script} onChange={(event) => setScript(event.target.value)} rows={8} />
        </label>
        <label>
          <span>画幅</span>
          <select value={aspect} onChange={(event) => setAspect(event.target.value as FilmAspect)}>
            <option value="9:16">9:16 · 竖屏口播</option>
            <option value="16:9">16:9 · 横屏讲解</option>
            <option value="1:1">1:1 · 方屏</option>
          </select>
        </label>
      </div>
      <button className="primary large" disabled={Boolean(busy)} onClick={() => onCreate(title, script, aspect)}>
        创建工程 <span>↗</span>
      </button>
    </div>
  );
}

type PreviewPlayback = {
  currentTime: number;
  duration: number;
  playing: boolean;
  fps: number;
};

type PreviewMonitorHandle = {
  seek: (time: number) => void;
  toggle: () => void;
};

type PreviewBridgeMessage = {
  channel?: string;
  id?: string;
  type?: string;
  action?: string;
  currentTime?: number;
  duration?: number;
  playing?: boolean;
  fps?: number;
};

function PreviewMonitor({
  snapshot,
  candidate,
  controller,
}: {
  snapshot: Snapshot;
  candidate?: Candidate;
  controller?: React.Ref<PreviewMonitorHandle>;
}) {
  const instanceId = React.useId();
  const sessionId = `${snapshot.manifest.id}:${snapshot.manifest.currentRevision}:${candidate?.id ?? 'main'}:${instanceId}`;
  const iframeRef = React.useRef<HTMLIFrameElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const voiceRef = React.useRef<HTMLAudioElement>(null);
  const musicRef = React.useRef<HTMLAudioElement>(null);
  const [playback, setPlayback] = React.useState<PreviewPlayback>({
    currentTime: 0,
    duration: snapshot.timeline.duration,
    playing: false,
    fps: snapshot.timeline.fps,
  });
  const [muted, setMuted] = React.useState(false);
  const voiceSrc = snapshot.timeline.voice ? projectMedia(snapshot, snapshot.timeline.voice.src) : '';
  const musicSrc = snapshot.timeline.music ? projectMedia(snapshot, snapshot.timeline.music.src) : '';
  const duration = Math.max(0.1, playback.duration || snapshot.timeline.duration);
  const currentTime = Math.max(0, Math.min(duration, playback.currentTime || 0));
  const fps = Math.max(1, playback.fps || snapshot.timeline.fps || 30);
  const progress = Math.max(0, Math.min(100, currentTime / duration * 100));

  React.useEffect(() => {
    publishPlayhead({
      projectId: snapshot.manifest.id,
      revision: snapshot.manifest.currentRevision,
      currentTime,
      duration,
      playing: playback.playing,
    });
  }, [
    currentTime,
    duration,
    playback.playing,
    snapshot.manifest.currentRevision,
    snapshot.manifest.id,
  ]);

  React.useEffect(() => {
    setPlayback({
      currentTime: 0,
      duration: snapshot.timeline.duration,
      playing: false,
      fps: snapshot.timeline.fps,
    });
  }, [candidate?.id, sessionId, snapshot.timeline.duration, snapshot.timeline.fps]);

  React.useEffect(() => {
    if (candidate) return;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const message = event.data as PreviewBridgeMessage;
      if (
        message.channel !== 'openstudio-preview' ||
        message.id !== sessionId ||
        message.type !== 'state'
      ) {
        return;
      }
      const nextDuration = Number(message.duration);
      const nextTime = Number(message.currentTime);
      const nextFps = Number(message.fps);
      setPlayback((previous) => ({
        currentTime: Number.isFinite(nextTime) ? nextTime : previous.currentTime,
        duration: Number.isFinite(nextDuration) && nextDuration > 0 ? nextDuration : previous.duration,
        playing: Boolean(message.playing),
        fps: Number.isFinite(nextFps) && nextFps > 0 ? nextFps : previous.fps,
      }));
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [candidate, sessionId]);

  React.useEffect(() => {
    if (candidate) return;
    const voice = voiceRef.current;
    const music = musicRef.current;
    const media = [voice, music].filter((item): item is HTMLAudioElement => Boolean(item));
    for (const item of media) {
      const target = Math.min(currentTime, Number.isFinite(item.duration) ? item.duration : currentTime);
      const tolerance = playback.playing ? 0.2 : 0.04;
      if (Number.isFinite(target) && Math.abs(item.currentTime - target) > tolerance) {
        try {
          item.currentTime = target;
        } catch {
          // Audio metadata may not be ready on the first state tick.
        }
      }
      item.muted = muted;
      if (!playback.playing && !item.paused) item.pause();
    }
    if (voice) {
      voice.volume = Math.max(0, Math.min(1, Number(snapshot.timeline.voice?.volume ?? 1)));
    }
    if (music && snapshot.timeline.music) {
      const config = snapshot.timeline.music;
      let volume = Math.max(0, Math.min(1, Number(config.volume ?? 1)));
      const fadeIn = Math.max(0, Number(config.fadeIn) || 0);
      const fadeOut = Math.max(0, Number(config.fadeOut) || 0);
      if (fadeIn > 0 && currentTime < fadeIn) volume *= currentTime / fadeIn;
      if (fadeOut > 0 && duration - currentTime < fadeOut) {
        volume *= Math.max(0, (duration - currentTime) / fadeOut);
      }
      music.volume = volume;
    }
    if (playback.playing) {
      for (const item of media) {
        if (item.paused) void item.play().catch(() => undefined);
      }
    }
  }, [
    candidate,
    currentTime,
    duration,
    muted,
    playback.playing,
    snapshot.timeline.music,
    snapshot.timeline.voice?.volume,
  ]);

  React.useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [candidate?.id, muted]);

  const setAudioClock = (time: number) => {
    for (const item of [voiceRef.current, musicRef.current]) {
      if (!item) continue;
      const target = Math.min(time, Number.isFinite(item.duration) ? item.duration : time);
      try {
        item.currentTime = Math.max(0, target);
      } catch {
        // Ignore seeks before media metadata is available.
      }
    }
  };

  const startAudio = () => {
    for (const item of [voiceRef.current, musicRef.current]) {
      if (!item) continue;
      item.muted = muted;
      void item.play().catch(() => undefined);
    }
  };

  const stopAudio = () => {
    for (const item of [voiceRef.current, musicRef.current]) {
      if (item && !item.paused) item.pause();
    }
  };

  const sendPreview = (action: string, payload: Record<string, number> = {}) => {
    iframeRef.current?.contentWindow?.postMessage(
      { channel: 'openstudio-preview', id: sessionId, action, ...payload },
      '*',
    );
  };

  const togglePlay = () => {
    if (candidate) {
      const video = videoRef.current;
      if (!video) return;
      if (video.paused) {
        if (video.ended) video.currentTime = 0;
        void video.play().catch(() => undefined);
      } else {
        video.pause();
      }
      return;
    }
    if (playback.playing) {
      stopAudio();
      sendPreview('pause');
      setPlayback((previous) => ({ ...previous, playing: false }));
      return;
    }
    let nextTime = currentTime;
    if (nextTime >= duration - 0.001) {
      nextTime = 0;
      setAudioClock(0);
      sendPreview('seek', { time: 0 });
    } else {
      setAudioClock(nextTime);
    }
    startAudio();
    sendPreview('play');
    setPlayback((previous) => ({ ...previous, currentTime: nextTime, playing: true }));
  };

  const seekTo = (value: number) => {
    const nextTime = Math.max(0, Math.min(duration - 1 / fps, value));
    stopAudio();
    setAudioClock(nextTime);
    if (candidate) {
      const video = videoRef.current;
      if (video) {
        video.pause();
        video.currentTime = nextTime;
      }
    } else {
      sendPreview('seek', { time: nextTime });
    }
    setPlayback((previous) => ({ ...previous, currentTime: nextTime, playing: false }));
  };

  const stepFrame = (delta: number) => {
    const target = Math.max(0, Math.min(duration - 1 / fps, currentTime + delta / fps));
    stopAudio();
    setAudioClock(target);
    if (candidate) {
      const video = videoRef.current;
      if (video) {
        video.pause();
        video.currentTime = target;
      }
    } else {
      sendPreview('step', { delta });
    }
    setPlayback((previous) => ({ ...previous, currentTime: target, playing: false }));
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    for (const item of [voiceRef.current, musicRef.current, videoRef.current]) {
      if (item) item.muted = next;
    }
  };

  React.useImperativeHandle(controller, () => ({
    seek: seekTo,
    toggle: togglePlay,
  }));

  return (
    <>
      <div className="preview-frame">
        {candidate ? (
          <video
            key={candidate.id}
            ref={videoRef}
            title="OpenStudio candidate preview"
            src={projectMedia(snapshot, candidate.preview)}
            playsInline
            preload="auto"
            style={{ aspectRatio: `${snapshot.timeline.width} / ${snapshot.timeline.height}` }}
            onLoadedMetadata={(event) => {
              const nextDuration = Number(event.currentTarget.duration);
              setPlayback((previous) => ({
                ...previous,
                duration: Number.isFinite(nextDuration) && nextDuration > 0 ? nextDuration : previous.duration,
              }));
            }}
            onPlay={() => setPlayback((previous) => ({ ...previous, playing: true }))}
            onPause={() => setPlayback((previous) => ({ ...previous, playing: false }))}
            onTimeUpdate={(event) =>
              setPlayback((previous) => ({ ...previous, currentTime: event.currentTarget.currentTime }))
            }
            onEnded={() => setPlayback((previous) => ({ ...previous, playing: false }))}
          />
        ) : (
          <iframe
            key={sessionId}
            ref={iframeRef}
            title="OpenStudio film preview"
            src={previewUrl(snapshot, {
              previewId: sessionId,
              time: 0,
              paused: true,
              fps: snapshot.timeline.fps,
            })}
            allow="autoplay"
            style={{ aspectRatio: `${snapshot.timeline.width} / ${snapshot.timeline.height}` }}
            onLoad={() => {
              setPlayback((previous) => ({ ...previous, currentTime: 0, playing: false }));
              sendPreview('pause');
            }}
          />
        )}
        {!candidate && voiceSrc ? <audio ref={voiceRef} className="preview-audio" src={voiceSrc} preload="auto" /> : null}
        {!candidate && musicSrc ? <audio ref={musicRef} className="preview-audio" src={musicSrc} preload="auto" /> : null}
      </div>
      <div className="preview-transport">
        <div className="transport-buttons">
          <button className="transport-button" title="上一帧" aria-label="上一帧" onClick={() => stepFrame(-1)}>
            −1f
          </button>
          <button
            className="transport-button transport-play"
            title={playback.playing ? '暂停' : '播放'}
            aria-label={playback.playing ? '暂停' : '播放'}
            onClick={togglePlay}
          >
            {playback.playing ? 'Ⅱ' : '▶'}
          </button>
          <button className="transport-button" title="下一帧" aria-label="下一帧" onClick={() => stepFrame(1)}>
            +1f
          </button>
        </div>
        <div className="transport-scrub">
          <input
            className="transport-range"
            type="range"
            min={0}
            max={duration}
            step={1 / fps}
            value={currentTime}
            aria-label="播放进度"
            style={{ '--seek-progress': `${progress}%` } as React.CSSProperties}
            onChange={(event) => seekTo(Number(event.target.value))}
          />
          <div className="transport-readout">
            <b>{fmtPreciseTime(currentTime)}</b>
            <span>/</span>
            <span>{fmtPreciseTime(duration)}</span>
            <span className="transport-source">{candidate ? 'CANDIDATE MP4' : 'FRAME PREVIEW'}</span>
          </div>
        </div>
        <button
          className={`transport-mute ${muted ? 'muted' : ''}`}
          title={muted ? '打开声音' : '静音'}
          aria-label={muted ? '打开声音' : '静音'}
          onClick={toggleMute}
        >
          {muted ? '静音' : '声音'}
        </button>
      </div>
    </>
  );
}

function TimelinePlayheadReadout({
  projectId,
  revision,
  duration,
}: {
  projectId: string;
  revision: string;
  duration: number;
}) {
  const currentTime = usePlayheadTime(projectId, revision);
  const playing = usePlayheadPlaying(projectId, revision);
  return (
    <span className={`timeline-playhead-readout ${playing ? 'playing' : ''}`}>
      <i />
      {fmtPreciseTime(currentTime)} / {fmtPreciseTime(duration)}
    </span>
  );
}

function TimelinePlayhead({
  projectId,
  revision,
  duration,
}: {
  projectId: string;
  revision: string;
  duration: number;
}) {
  const currentTime = usePlayheadTime(projectId, revision);
  const playing = usePlayheadPlaying(projectId, revision);
  const progress = Math.max(0, Math.min(100, currentTime / Math.max(0.1, duration) * 100));
  return (
    <>
      <div className="timeline-audio-progress" style={{ width: `${progress}%` }} />
      <div
        className={`timeline-playhead ${playing ? 'playing' : ''}`}
        style={{ left: `${progress}%` }}
      />
    </>
  );
}

function TimelineCurrentContext({
  shots,
  cues,
  projectId,
  revision,
}: {
  shots: Shot[];
  cues: TimelineCue[];
  projectId: string;
  revision: string;
}) {
  const currentTime = usePlayheadTime(projectId, revision);
  const directShotIndex = shots.findIndex((shot) => currentTime >= shot.t0 && currentTime < shot.t1);
  const lastShot = shots[shots.length - 1];
  const shotIndex = directShotIndex >= 0
    ? directShotIndex
    : lastShot && currentTime >= lastShot.t1 - 0.0001
      ? shots.length - 1
      : -1;
  const directCue = cues.find((item) => currentTime >= item.t0 && currentTime < item.t1);
  const lastCue = cues[cues.length - 1];
  const cue = directCue ?? (lastCue && currentTime >= lastCue.t1 - 0.0001 ? lastCue : undefined);
  if (shotIndex < 0 && !cue) return null;
  return (
    <span className="timeline-current-shot">
      {shotIndex >= 0 ? `SHOT ${String(shotIndex + 1).padStart(2, '0')} / ${shots.length}` : ''}
      {cue ? `${shotIndex >= 0 ? ' · ' : ''}CUE ${String(cue.index + 1).padStart(2, '0')} / ${cues.length} · ${cue.text}` : ''}
    </span>
  );
}

function TimelineCueActive({
  cues,
  projectId,
  revision,
  duration,
}: {
  cues: TimelineCue[];
  projectId: string;
  revision: string;
  duration: number;
}) {
  const currentTime = usePlayheadTime(projectId, revision);
  const cue = cues.find((item) => currentTime >= item.t0 && currentTime < item.t1) ??
    (cues[cues.length - 1] && currentTime >= cues[cues.length - 1]!.t1 - 0.0001
      ? cues[cues.length - 1]
      : undefined);
  if (!cue) return null;
  return (
    <div
      className="timeline-cue-active"
      style={{
        left: `${cue.t0 / duration * 100}%`,
        width: `${(cue.t1 - cue.t0) / duration * 100}%`,
      }}
    />
  );
}

function Timeline({
  snapshot,
  selectedShotId,
  onSeek,
  onSelectShot,
}: {
  snapshot: Snapshot;
  selectedShotId: string;
  onSeek: (time: number) => void;
  onSelectShot: (shotId: string) => void;
}) {
  const duration = Math.max(0.1, snapshot.timeline.duration);
  const projectId = snapshot.manifest.id;
  const revision = snapshot.manifest.currentRevision;
  const cues = React.useMemo(() => flattenTimelineCues(snapshot.timeline.shots), [snapshot.timeline.shots]);
  const activeShotId = usePlayheadShotId(snapshot.timeline.shots, projectId, revision);
  return (
    <section className="timeline-card">
      <div className="timeline-head">
        <div className="timeline-head-main">
          <span className="section-label">TIMELINE</span>
          <TimelinePlayheadReadout projectId={projectId} revision={revision} duration={duration} />
          <TimelineCurrentContext
            shots={snapshot.timeline.shots}
            cues={cues}
            projectId={projectId}
            revision={revision}
          />
        </div>
        <div className="ruler">
          {[0, 0.25, 0.5, 0.75, 1].map((at) => (
            <span key={at} style={{ left: `${at * 100}%` }}>{fmtTime(duration * at)}</span>
          ))}
        </div>
      </div>
      <div
        className="timeline"
        onClick={(event) => {
          if ((event.target as HTMLElement).closest('.timeline-shot, .timeline-caption')) return;
          const rect = event.currentTarget.getBoundingClientRect();
          onSeek((event.clientX - rect.left) / rect.width * duration);
        }}
      >
        {snapshot.timeline.shots.map((shot) => (
          <button
            key={shot.id}
            className={`timeline-shot ${selectedShotId === shot.id ? 'selected' : ''} ${activeShotId === shot.id ? 'current' : ''}`}
            style={{
              left: `${(shot.t0 / duration) * 100}%`,
              width: `${((shot.t1 - shot.t0) / duration) * 100}%`,
              borderColor: shot.accent,
            }}
            title={`${shot.title} · ${shot.caption}`}
            onClick={() => {
              onSeek(shot.t0);
              onSelectShot(shot.id);
            }}
          >
            <span style={{ background: shot.accent }} />
            <b>{shot.title}</b>
            <small>{fmtTime(shot.t1 - shot.t0)}</small>
          </button>
        ))}
        {snapshot.timeline.shots.map((shot) => (
          <button
            key={`caption-${shot.id}`}
            className={`timeline-caption ${activeShotId === shot.id ? 'current' : ''}`}
            style={{
              left: `${(shot.t0 / duration) * 100}%`,
              width: `${((shot.t1 - shot.t0) / duration) * 100}%`,
            }}
            title={shot.caption}
            onClick={() => {
              onSeek(shot.t0);
              onSelectShot(shot.id);
            }}
          >
            {shot.caption}
          </button>
        ))}
        {cues.length ? (
          <div className="timeline-cue-strip" aria-label="字幕 cue">
            {cues.map((cue) => (
              <button
                key={`${cue.shotId}-${cue.t0}`}
                className="timeline-cue-segment"
                style={{
                  left: `${cue.t0 / duration * 100}%`,
                  width: `${Math.max(0.12, (cue.t1 - cue.t0) / duration * 100)}%`,
                }}
                title={`CUE ${cue.index + 1} · ${cue.text}`}
                onClick={() => onSeek(cue.t0)}
              />
            ))}
            <TimelineCueActive
              cues={cues}
              projectId={projectId}
              revision={revision}
              duration={duration}
            />
          </div>
        ) : null}
        <div className="audio-lanes">
          {snapshot.timeline.voice ? <div className="audio-lane"><span>VOICE</span><i /></div> : null}
          {snapshot.timeline.music ? <div className="audio-lane music"><span>BGM</span><i /></div> : null}
        </div>
        <TimelinePlayhead projectId={projectId} revision={revision} duration={duration} />
      </div>
    </section>
  );
}

type Work = <T>(label: string, task: () => Promise<T>, after?: (value: T) => unknown) => Promise<T | undefined>;

function ScriptPanel({
  snapshot,
  busy,
  work,
  onSnapshot,
  onVariant,
  onContinue,
}: {
  snapshot: Snapshot;
  busy: string;
  work: Work;
  onSnapshot: (value: Snapshot) => void;
  onVariant: (value: Snapshot) => void;
  onContinue: () => void;
}) {
  const [title, setTitle] = React.useState(snapshot.manifest.title);
  const [script, setScript] = React.useState(snapshot.script);
  const [brandUrl, setBrandUrl] = React.useState('');
  const [editing, setEditing] = React.useState(false);
  const [unlockPrompt, setUnlockPrompt] = React.useState(false);
  const [savedHash, setSavedHash] = React.useState('');
  const [variantAspect, setVariantAspect] = React.useState<FilmAspect>(
    snapshot.manifest.format?.aspect === '9:16' ? '16:9' : '9:16',
  );
  React.useEffect(() => {
    setTitle(snapshot.manifest.title);
    setScript(snapshot.script);
  }, [snapshot.manifest.currentRevision]);
  React.useEffect(() => {
    let alive = true;
    void sha256Hex(snapshot.script).then((hash) => {
      if (alive) setSavedHash(hash);
    });
    return () => {
      alive = false;
    };
  }, [snapshot.script]);
  React.useEffect(() => {
    setEditing(false);
    setUnlockPrompt(false);
    setVariantAspect(snapshot.manifest.format?.aspect === '9:16' ? '16:9' : '9:16');
  }, [snapshot.manifest.id, snapshot.manifest.frozen.scriptHash]);
  const dirty = title !== snapshot.manifest.title || script !== snapshot.script;
  const frozenHash = snapshot.manifest.frozen.scriptHash;
  const g1 = gateLatest(snapshot, 'G1');
  const g1Current = Boolean(g1 && g1.revision === snapshot.manifest.currentRevision);
  const g1Pass = Boolean(g1Current && g1?.status === 'pass');
  const hashMatches = frozenHash && savedHash ? frozenHash === savedHash : undefined;
  const freezeState: 'unfrozen' | 'sealed' | 'pending' | 'stale' = !frozenHash
    ? 'unfrozen'
    : hashMatches === false
      ? 'stale'
      : g1Pass
        ? 'sealed'
        : 'pending';
  const locked = (freezeState === 'sealed' || freezeState === 'pending') && !editing;
  const statusTitle =
    freezeState === 'sealed'
      ? editing
        ? '已解锁编辑'
        : '脚本已冻结 · G1 通过'
      : freezeState === 'pending'
        ? '冻结已写入 · 待 G1'
        : freezeState === 'stale'
          ? '冻结已失效'
          : '脚本未冻结';
  const statusCopy =
    freezeState === 'sealed'
      ? editing
        ? '保存修改会生成新的 revision，G5 成片、G4 stills、G7 封面和 G8 签位都会失效。'
        : '这份脚本已冻结。下游配音、分镜、成片、封面和 G8 都按这个脚本哈希工作。'
      : freezeState === 'pending'
        ? '冻结标记已经写入，但 G1 还没有对当前 revision 通过。先运行 G1，再进入配音。'
        : freezeState === 'stale'
          ? '脚本在冻结后又被保存过。重新冻结前，现有成片和封面不能视为当前版本。'
          : dirty
            ? '当前有未保存修改。先保存并重排，保存后再冻结。'
            : '脚本还没有冻结。冻结后 G1 才能通过，并锁定当前脚本哈希。';
  const variantOptions = (['9:16', '16:9', '1:1'] as FilmAspect[]).filter(
    (aspect) => aspect !== snapshot.manifest.format.aspect,
  );
  const resetEditing = () => {
    setTitle(snapshot.manifest.title);
    setScript(snapshot.script);
    setEditing(false);
    setUnlockPrompt(false);
  };
  const freeze = () =>
    work(
      '冻结脚本并运行 G1',
      async () => {
        await api.freeze(snapshot.manifest.id, snapshot.manifest.currentRevision);
        await api.runGate(snapshot.manifest.id, 'G1');
        return api.getProject(snapshot.manifest.id);
      },
      (next) => {
        setEditing(false);
        onSnapshot(next);
      },
    );
  const runG1 = () =>
    work(
      '运行 G1',
      async () => {
        await api.runGate(snapshot.manifest.id, 'G1');
        return api.getProject(snapshot.manifest.id);
      },
      (next) => onSnapshot(next),
    );
  return (
    <div className="panel-body">
      <div className={`freeze-status ${freezeState} ${dirty && !locked ? 'dirty' : ''}`}>
        <div className="freeze-status-head">
          <span className="freeze-icon">
            {freezeState === 'sealed' ? '✓' : freezeState === 'pending' ? '!' : freezeState === 'stale' ? '×' : '○'}
          </span>
          <div className="freeze-copy">
            <span className="section-label">SCRIPT FREEZE</span>
            <b>{statusTitle}</b>
            <p>{statusCopy}</p>
          </div>
        </div>
        <div className="freeze-meta">
          <code>sha16 {frozenHash?.slice(0, 16) ?? '—'}</code>
          <span className={`chip ${g1Pass ? 'good' : freezeState === 'stale' ? 'bad' : 'warn'}`}>
            G1 {g1Pass ? '通过' : g1Current ? '失败' : '未跑'}
          </span>
          {dirty ? <span className="chip warn">有未保存修改</span> : null}
          {hashMatches === false ? <span className="chip bad">冻结已失效</span> : null}
        </div>
        <div className="freeze-actions">
          {freezeState === 'sealed' && !editing ? (
            <>
              <span className="freeze-ok">已锁定编辑</span>
              <button className="ghost tiny" onClick={() => setUnlockPrompt(true)}>解锁修改</button>
            </>
          ) : null}
          {freezeState === 'pending' && !editing ? (
            <>
              <button className="primary tiny" disabled={Boolean(busy)} onClick={() => void runG1()}>运行 G1</button>
              <button className="ghost tiny" onClick={() => setUnlockPrompt(true)}>解锁修改</button>
            </>
          ) : null}
          {freezeState === 'stale' ? (
            <button className="primary" disabled={Boolean(busy) || dirty} onClick={() => void freeze()}>重新冻结脚本</button>
          ) : null}
          {freezeState === 'unfrozen' && !editing ? (
            <button className="ghost" disabled={Boolean(busy) || dirty} onClick={() => void freeze()}>冻结脚本</button>
          ) : null}
          {editing ? (
            <>
              <span className="chip warn">编辑中 · 保存会生成新 revision</span>
              <button className="ghost tiny" onClick={resetEditing}>取消编辑</button>
            </>
          ) : null}
        </div>
        {unlockPrompt ? (
          <div className="freeze-unlock-prompt">
            <p>修改脚本会生成新的 revision，并让 G5 成片、G4 stills、G7 封面和 G8 签位全部失效。确认继续？</p>
            <div className="button-row">
              <button
                className="primary tiny"
                onClick={() => {
                  setEditing(true);
                  setUnlockPrompt(false);
                }}
              >
                继续修改
              </button>
              <button className="ghost tiny" onClick={() => setUnlockPrompt(false)}>取消</button>
            </div>
          </div>
        ) : null}
      </div>
      <label className={`field ${locked ? 'field-locked' : ''}`}>
        <span>标题权威位 {locked ? <em className="lock-tag">已冻结</em> : null}</span>
        <input value={title} readOnly={locked} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <label className={`field ${locked ? 'field-locked' : ''}`}>
        <span>口播脚本 {locked ? <em className="lock-tag">已冻结</em> : null}</span>
        <textarea value={script} rows={15} readOnly={locked} onChange={(event) => setScript(event.target.value)} />
      </label>
      <div className="button-row">
        <button
          className="primary"
          disabled={Boolean(busy) || !dirty || locked}
          title={locked ? '脚本已冻结，先解锁修改' : undefined}
          onClick={() =>
            work(
              '保存脚本并重排结构分镜',
              () => api.updateScript(snapshot.manifest.id, { baseRevision: snapshot.manifest.currentRevision, title, script }),
              (next) => {
                setEditing(false);
                onSnapshot(next);
              },
            )
          }
        >
          保存并重排
        </button>
      </div>
      <div className="callout">
        <b>分镜是两版。</b> 保存脚本先生成结构分镜 v1；配音完成后，用实测时长重排为 v2。
      </div>
      <div className="divider" />
      <label className="field">
        <span>从品牌网站提取 Brand Kit</span>
        <div className="inline-field">
          <input placeholder="https://example.com" value={brandUrl} onChange={(event) => setBrandUrl(event.target.value)} />
          <button
            className="ghost"
            disabled={Boolean(busy) || !brandUrl}
            onClick={() =>
              work(
                '提取 Brand Kit',
                () => api.extractBrand(snapshot.manifest.id, snapshot.manifest.currentRevision, brandUrl),
                (next) => onSnapshot(next),
              )
            }
          >
            提取
          </button>
        </div>
      </label>
      <div className="brand-swatch-row">
        {Object.entries(((snapshot.brand.colors as Record<string, string>) ?? {})).map(([name, value]) => (
          <div key={name}><i style={{ background: value }} /><small>{name}</small></div>
        ))}
      </div>
      <div className="variant-card">
        <div>
          <span className="section-label">FORMAT VARIANT</span>
          <b>派生独立画幅工程</b>
          <small>复制脚本、配音、素材和 Brand Kit；不复制签位、封面、渲染与候选。</small>
        </div>
        <div className="variant-actions">
          <select
            aria-label="目标画幅"
            value={variantAspect}
            onChange={(event) => setVariantAspect(event.target.value as FilmAspect)}
          >
            {variantOptions.map((aspect) => (
              <option key={aspect} value={aspect}>{aspect}</option>
            ))}
          </select>
          <button
            className="ghost tiny"
            disabled={Boolean(busy) || variantOptions.length === 0}
            onClick={() =>
              work(
                `创建 ${variantAspect} 派生工程`,
                () =>
                  api.createProjectVariant(snapshot.manifest.id, {
                    baseRevision: snapshot.manifest.currentRevision,
                    aspect: variantAspect,
                  }),
                (result) => onVariant(result.project),
              )
            }
          >
            创建派生工程
          </button>
        </div>
      </div>
      <button className="next-stage" onClick={onContinue}>下一步 · 分镜 <span>→</span></button>
    </div>
  );
}

function StoryboardPanel({
  snapshot,
  templates,
  styleRecommendation,
  styleCatalog,
  styleFamilies,
  stylePackError,
  selectedStylePack,
  selectedStylePackId,
  onSelectStylePack,
  selectedShotId,
  onSelectShot,
  busy,
  work,
  onSnapshot,
  onPreviewCandidate,
  onRefreshTemplates,
  onContinue,
}: {
  snapshot: Snapshot;
  templates: TemplateInfo[];
  styleRecommendation: StylePackRecommendation | null;
  styleCatalog: StylePack[];
  styleFamilies: string[];
  stylePackError: string;
  selectedStylePack: StylePack | null;
  selectedStylePackId: string;
  onSelectStylePack: (id: string) => void;
  selectedShotId: string;
  onSelectShot: (shotId: string) => void;
  busy: string;
  work: Work;
  onSnapshot: (value: Snapshot) => void;
  onPreviewCandidate: (candidate: Candidate) => void;
  onRefreshTemplates: () => Promise<void>;
  onContinue: () => void;
}) {
  const selected = snapshot.timeline.shots.find((shot) => shot.id === selectedShotId) ?? snapshot.timeline.shots[0];
  const [title, setTitle] = React.useState(selected?.title ?? '');
  const [body, setBody] = React.useState(selected?.body ?? '');
  const [caption, setCaption] = React.useState(selected?.caption ?? '');
  const [layout, setLayout] = React.useState<Shot['layout']>(selected?.layout ?? 'statement');
  const [look, setLook] = React.useState<Shot['look']>(selected?.look ?? 'signal');
  const [accent, setAccent] = React.useState(selected?.accent ?? '#ff7a45');
  const motionFileRef = React.useRef<HTMLInputElement>(null);
  const [motionDoc, setMotionDoc] = React.useState<MotionDocInput | null>(null);
  const [templateInspect, setTemplateInspect] = React.useState<TemplateInspect | null>(null);
  const [templatePlan, setTemplatePlan] = React.useState<TemplatePlan | null>(null);
  const [templateCandidate, setTemplateCandidate] = React.useState<Candidate | null>(null);
  const [activeTemplateId, setActiveTemplateId] = React.useState('openmotion:doc');
  const [templateLibraryMessage, setTemplateLibraryMessage] = React.useState('');
  const [rankingSource, setRankingSource] = React.useState<'auto' | 'timeline' | 'plan'>('auto');
  const [styleQuery, setStyleQuery] = React.useState('');
  const [styleFamily, setStyleFamily] = React.useState('');
  const canvasInputRef = React.useRef<HTMLInputElement>(null);
  const [canvasFiles, setCanvasFiles] = React.useState<File[]>([]);
  const [canvasReport, setCanvasReport] = React.useState<CanvasImportReport | null>(null);
  const [canvasMeta, setCanvasMeta] = React.useState<CanvasImportReport['metadata'] | null>(null);
  const [canvasMessage, setCanvasMessage] = React.useState('');
  const [canvasError, setCanvasError] = React.useState('');
  const [canvasOpen, setCanvasOpen] = React.useState(false);
  const [ranking, setRanking] = React.useState<TemplateRankingReport | null>(null);
  const [rankingError, setRankingError] = React.useState('');
  const [autoFit, setAutoFit] = React.useState<TemplateAutoFitReport | null>(null);
  const [nativeDraft, setNativeDraft] = React.useState<{
    shotId: string;
    spec: NativeShotSpec;
    candidate: Candidate;
    source: 'auto' | 'agent';
    run?: AgentRun;
  } | null>(null);
  const templateSignature = templates.map((template) => template.id).join('|');
  const loadRanking = React.useCallback(
    async (source: 'auto' | 'timeline' | 'plan') => {
      try {
        setRanking(
          await api.templateRecommendations(
            snapshot.manifest.id,
            source,
            selectedStylePackId || undefined,
          ),
        );
        setRankingError('');
      } catch (error) {
        setRankingError(errorMessage(error));
      }
    },
    [snapshot.manifest.id, selectedStylePackId],
  );
  React.useEffect(() => {
    void loadRanking(rankingSource);
  }, [
    loadRanking,
    rankingSource,
    snapshot.manifest.currentRevision,
    snapshot.reference.plan?.createdAt,
    templateSignature,
    selectedStylePackId,
  ]);
  React.useEffect(() => {
    if (autoFit && autoFit.projectRevision !== snapshot.manifest.currentRevision) {
      setAutoFit(null);
    }
  }, [autoFit, snapshot.manifest.currentRevision]);
  React.useEffect(() => {
    if (!selected) return;
    setTitle(selected.title);
    setBody(selected.body);
    setCaption(selected.caption);
    setLayout(selected.layout);
    setLook(selected.look);
    setAccent(selected.accent);
  }, [selected?.id, snapshot.manifest.currentRevision]);
  if (!selected) {
    return <div className="empty-note">脚本还没有生成镜头。</div>;
  }
  const dirty =
    title !== selected.title ||
    body !== selected.body ||
    caption !== selected.caption ||
    layout !== selected.layout ||
    look !== selected.look ||
    accent !== selected.accent;
  const locked = snapshot.manifest.locks.shots.includes(selected.id);
  const recommended = ranking?.eligible[0] ?? null;
  const planAvailable = Boolean(snapshot.reference.plan);
  const selectedCapacity =
    ranking?.eligible.find((item) => item.look === look) ??
    ranking?.blocked.find((item) => item.look === look) ??
    null;
  const selectedFit =
    selectedCapacity?.shots.find((item) => item.shotId === selected.id) ?? null;
  const autoFitTarget = recommended ?? selectedCapacity;
  const existingNative = selected.visual?.nativeShot;
  const displayedNative =
    existingNative ?? (nativeDraft?.shotId === selected.id ? nativeDraft.spec : null);
  const rankingPreview = ranking
    ? [
        ...ranking.eligible.slice(0, 4),
        ...ranking.blocked.slice(0, 2),
      ]
    : [];
  const filteredStyleCatalog = styleCatalog
    .filter((pack) => !styleFamily || pack.family === styleFamily)
    .filter((pack) => {
      const query = styleQuery.trim().toLowerCase();
      if (!query) return true;
      return [
        pack.name,
        pack.nameEn,
        pack.family,
        pack.summary,
        ...pack.bestFor,
        ...pack.keywords,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query);
    })
    .slice(0, 30);
  const saveShot = () => {
    const timeline = {
      ...snapshot.timeline,
      shots: snapshot.timeline.shots.map((shot) =>
        shot.id === selected.id
          ? { ...shot, title: title.trim() || shot.title, body, caption, layout, look, accent }
          : shot,
      ),
    };
    return work(
      '保存镜头参数',
      () =>
        api.updateTimeline(snapshot.manifest.id, {
          baseRevision: snapshot.manifest.currentRevision,
          timeline,
        }),
      (next) => onSnapshot(next),
    );
  };
  const applyLookToAll = () =>
    work(
      `把 ${LOOK_LABEL[look]} 应用到全片`,
      () =>
        api.updateTimeline(snapshot.manifest.id, {
          baseRevision: snapshot.manifest.currentRevision,
          timeline: {
            ...snapshot.timeline,
            shots: snapshot.timeline.shots.map((shot) => ({ ...shot, look, accent })),
          },
        }),
      (next) => onSnapshot(next),
    );
  const applyStylePackToAll = () => {
    if (!selectedStylePack) return;
    const appliedAt = new Date().toISOString();
    return work(
      `应用风格包 · ${selectedStylePack.name}`,
      () =>
        api.updateTimeline(snapshot.manifest.id, {
          baseRevision: snapshot.manifest.currentRevision,
          timeline: {
            ...snapshot.timeline,
            stylePack: {
              schema: 'openstudio.timeline-style-pack/1',
              id: selectedStylePack.id,
              name: selectedStylePack.name,
              family: selectedStylePack.family,
              accent: selectedStylePack.accent,
              nativeLook: selectedStylePack.nativeLook,
              sourceProject: selectedStylePack.source.project,
              sourcePath: selectedStylePack.source.path,
              license: selectedStylePack.source.license,
              appliedAt,
            },
            shots: snapshot.timeline.shots.map((shot) => ({
              ...shot,
              look: selectedStylePack.nativeLook,
              accent: selectedStylePack.accent,
            })),
          },
        }),
      (next) => onSnapshot(next),
    );
  };
  const inspectCanvasFolder = (fileList: FileList | null) => {
    if (!fileList?.length) return;
    setCanvasError('');
    setCanvasMessage('');
    const all = Array.from(fileList);
    if (all.length > 600) {
      setCanvasError('工程文件超过 600 个，请只选择影片工程目录，不要选择整个仓库。');
      return;
    }
    const total = all.reduce((sum, file) => sum + file.size, 0);
    if (total > 40 * 1024 * 1024) {
      setCanvasError('工程超过 40 MB，请移除 node_modules、视频和未使用素材后重试。');
      return;
    }
    const root =
      ((all[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '').split('/')[0] ??
      '';
    const skipPrefixes = [
      '.git/',
      'node_modules/',
      'renders/',
      'out/',
      'videos/',
      'release/',
      'dist/',
    ];
    const skipped: string[] = [];
    const usable = all.filter((file) => {
      const raw = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      const relative = root && raw.startsWith(`${root}/`) ? raw.slice(root.length + 1) : raw;
      if (skipPrefixes.some((prefix) => relative.startsWith(prefix))) {
        skipped.push(relative);
        return false;
      }
      if (/\.(ttf|otf|woff2?)$/i.test(file.name) && file.size > 3 * 1024 * 1024) {
        skipped.push(relative);
        return false;
      }
      return true;
    });
    if (!usable.some((file) => /\.html?$/i.test(file.name))) {
      setCanvasError('没有找到 HTML 入口；请选择包含 index.html 或 film.html 的工程目录。');
      return;
    }
    void work(
      '检查 Canvas 工程',
      async () => {
        const files = await Promise.all(
          usable.map(async (file) => ({
            path: canvasPath(file, root),
            base64: await fileToBase64(file),
          })),
        );
        return api.inspectCanvasImport({ files, ...(root ? { root } : {}) });
      },
      (report) => {
        setCanvasFiles(usable);
        setCanvasReport(report);
        setCanvasMeta(report.metadata);
        setCanvasOpen(true);
        setCanvasMessage(
          skipped.length
            ? `已跳过 ${skipped.length} 个非必要或大体积文件：${skipped.slice(0, 3).join('、')}${skipped.length > 3 ? '…' : ''}`
            : '',
        );
      },
    );
  };
  const installCanvasFilm = () => {
    if (!canvasReport || !canvasMeta) return;
    if (canvasReport.runtime === 'unknown') {
      setCanvasError('未检测到逐帧运行时，不能安装。需要 window.renderAt(t)、window.seek(t) 或 window.film.frame(t)。');
      return;
    }
    const meta: CanvasImportReport['metadata'] = {
      ...canvasMeta,
      width: Math.max(64, Math.min(4096, Math.round(Number(canvasMeta.width) || 1920))),
      height: Math.max(64, Math.min(4096, Math.round(Number(canvasMeta.height) || 1080))),
      fps: Math.max(1, Math.min(120, Math.round(Number(canvasMeta.fps) || 30))),
      duration: Math.max(0.5, Math.min(600, Number(canvasMeta.duration) || 10)),
    };
    const report = canvasReport;
    const timeline = resizeTimelineForCanvas(snapshot.timeline, meta);
    const known = new Set(report.files.map((file) => file.path));
    const selected = canvasFiles.filter((file) => {
      const path = canvasPath(file, report.root);
      return path !== report.entry && known.has(path);
    });
    void work(
      '安装 Canvas 工程',
      async () => {
        const files = await Promise.all(
          selected.map(async (file) => ({
            path: canvasPath(file, report.root),
            base64: await fileToBase64(file),
          })),
        );
        return api.installCustomFilm(snapshot.manifest.id, {
          baseRevision: snapshot.manifest.currentRevision,
          html: report.html,
          timeline,
          driver: report.runtime,
          files,
        });
      },
      (next) => {
        onSnapshot(next);
        setCanvasFiles([]);
        setCanvasReport(null);
        setCanvasMeta(null);
        setCanvasError('');
        setCanvasMessage(`已安装 ${report.entry} · ${report.runtime}。顶部“撤销”可恢复原生工程。`);
      },
    );
  };
  const inspectMotionDoc = (file?: File) => {
    if (!file) return;
    return work(
      '检查 Motion.md',
      async () => {
        const content = await file.text();
        const document = { filename: file.name, content };
        setMotionDoc(document);
        setActiveTemplateId('openmotion:doc');
        setTemplatePlan(null);
        setTemplateCandidate(null);
        setTemplateLibraryMessage('');
        return api.inspectTemplate(snapshot.manifest.id, {
          templateId: 'openmotion:doc',
          motionDoc: document,
        });
      },
      (inspect) => setTemplateInspect(inspect),
    );
  };
  const prepareMotionTemplate = () => {
    if (activeTemplateId === 'openmotion:doc' && !motionDoc) return;
    return work(
      '生成 Motion.md 模板候选',
      () =>
        api.prepareTemplate(snapshot.manifest.id, {
          templateId: activeTemplateId,
          baseRevision: snapshot.manifest.currentRevision,
          ...(activeTemplateId === 'openmotion:doc' && motionDoc ? { motionDoc } : {}),
        }),
      (result) => {
        setTemplatePlan(result.plan);
        setTemplateCandidate(result.candidate);
        onSnapshot(result.snapshot);
      },
    );
  };
  const inspectLibraryTemplate = (templateId: string) =>
    work(
      '检查模板库',
      () => api.inspectTemplate(snapshot.manifest.id, { templateId }),
      (inspect) => {
        setActiveTemplateId(templateId);
        setMotionDoc(null);
        setTemplateInspect(inspect);
        setTemplatePlan(null);
        setTemplateCandidate(null);
        setTemplateLibraryMessage('');
      },
    );
  const applyRankingRecommendation = (item: TemplateRankingReport['eligible'][number]) => {
    if (item.look) {
      setLook(item.look);
      if (item.look === 'paper') setAccent('#d8562a');
      else if (item.look === 'terminal') setAccent('#5eead4');
      else if (item.look === 'editorial') setAccent('#ffb34d');
      else setAccent('#ff7a45');
    }
    if (item.templateId.startsWith('openmotion:om-')) {
      void inspectLibraryTemplate(item.templateId);
    }
  };
  const runAutoFit = () => {
    if (!autoFitTarget) return;
    return work(
      '自动适配模板',
      () =>
        api.autoFitTemplate(snapshot.manifest.id, {
          baseRevision: snapshot.manifest.currentRevision,
          templateId: autoFitTarget.templateId,
        }),
      (result) => {
        setAutoFit(result.report);
        onSnapshot(result.snapshot);
      },
    );
  };
  const runNativeShot = () =>
    work(
      '生成原生代码镜头',
      () =>
        api.autoNativeShot(
          snapshot.manifest.id,
          selected.id,
          snapshot.manifest.currentRevision,
          selectedStylePackId || undefined,
        ),
      (result) => {
        setNativeDraft({
          shotId: selected.id,
          spec: result.spec,
          candidate: result.candidate,
          source: 'auto',
        });
        onSnapshot(result.snapshot);
      },
    );
  const runAgentNativeShot = () =>
    work(
      'Agent 生成原生镜头',
      () =>
        api.agentNativeShot(snapshot.manifest.id, {
          baseRevision: snapshot.manifest.currentRevision,
          shotId: selected.id,
          instructions: '优先使用模板排序、逐镜容量和参考结构；屏幕文字克制，强对比。',
          stylePackId: selectedStylePackId || undefined,
        }),
      (result) => {
        setNativeDraft({
          shotId: selected.id,
          spec: result.spec,
          candidate: result.candidate,
          source: 'agent',
          run: result.run,
        });
        onSnapshot(result.snapshot);
      },
    );
  const saveMotionTemplate = () => {
    if (!motionDoc) return;
    return work(
      '保存 Motion.md 到模板库',
      () => api.importTemplateLibrary(motionDoc),
      async (result) => {
        await onRefreshTemplates();
        setActiveTemplateId(result.entry.templateId);
        setTemplateLibraryMessage(`已保存 ${result.entry.title}`);
      },
    );
  };
  const native = templates.filter((template) => template.adapter === 'native' && template.look);
  const external = templates.filter((template) => template.adapter === 'motiongit');
  const libraryTemplates = templates.filter(
    (template) => template.adapter === 'openmotion' && template.id !== 'openmotion:doc',
  );
  return (
    <div className="panel-body">
      <div className="info-row">
        <span className="chip good">{snapshot.timeline.shots.length} 镜 · 结构分镜 v1</span>
        <span className="mono">{snapshot.timeline.duration.toFixed(3)}s</span>
      </div>
      <div className="lock-row">
        <span className={locked ? 'chip warn' : 'chip muted'}>{locked ? '镜头已锁定' : '镜头未锁定'}</span>
        <button
          className="ghost tiny"
          disabled={Boolean(busy)}
          onClick={() =>
            work(
              locked ? '解锁镜头' : '锁定镜头',
              () =>
                api.updateLocks(snapshot.manifest.id, snapshot.manifest.currentRevision, {
                  shots: locked
                    ? snapshot.manifest.locks.shots.filter((shotId) => shotId !== selected.id)
                    : [...snapshot.manifest.locks.shots, selected.id],
                }),
              (next) => onSnapshot(next),
            )
          }
        >
          {locked ? '解除锁定' : '锁定这一镜'}
        </button>
      </div>
      {locked ? <div className="callout"><b>Agent 只能建议。</b> 锁定镜头会拒绝对该镜的 Agent 覆盖；只有你本人能解锁。</div> : null}
      <label className="field">
        <span>当前镜头</span>
        <select value={selected.id} onChange={(event) => onSelectShot(event.target.value)}>
          {snapshot.timeline.shots.map((shot, index) => (
            <option key={shot.id} value={shot.id}>
              {String(index + 1).padStart(2, '0')} · {shot.title} · {fmtTime(shot.t0)}–{fmtTime(shot.t1)}
            </option>
          ))}
        </select>
      </label>
      <div className="style-pack-card">
        <div className="style-pack-head">
          <div>
            <span className="section-label">STYLE DISTILLATION</span>
            <b>
              {styleRecommendation
                ? `${styleRecommendation.recommendations.length} 套风格包推荐`
                : '风格包检索中…'}
            </b>
          </div>
          {styleRecommendation?.storyboardTemplate ? (
            <span className="chip muted">母版 · {styleRecommendation.storyboardTemplate.name}</span>
          ) : null}
        </div>
        {stylePackError ? <div className="runtime-error">{stylePackError}</div> : null}
        {styleRecommendation ? (
          <>
            <div className="style-pack-grid">
              {styleRecommendation.recommendations.slice(0, 6).map((item) => (
                <button
                  key={item.pack.id}
                  className={`style-pack-tile ${item.pack.id === selectedStylePackId ? 'selected' : ''}`}
                  onClick={() => onSelectStylePack(item.pack.id)}
                  title={item.reasons.join('；')}
                >
                  <span className="style-pack-swatches" aria-hidden="true">
                    {item.pack.palette.slice(0, 5).map((color) => (
                      <i key={color} style={{ background: color }} />
                    ))}
                  </span>
                  <span>
                    <b>{item.pack.name}</b>
                    <small>
                      {item.pack.family} · {item.score}
                    </small>
                  </span>
                </button>
              ))}
            </div>
            {selectedStylePack ? (
              <div className="style-pack-detail">
                <div className="style-pack-title">
                  <span className={`template-swatch ${selectedStylePack.nativeLook}`} />
                  <span>
                    <b>{selectedStylePack.name}</b>
                    <small>{selectedStylePack.nameEn || selectedStylePack.family}</small>
                  </span>
                  <span className={`chip ${selectedStylePack.engine.executable ? 'good' : 'muted'}`}>
                    {selectedStylePack.engine.executable
                      ? '可执行'
                      : selectedStylePack.engine.importable
                        ? '可导入引擎'
                        : '仅元数据'}
                  </span>
                </div>
                <p>{selectedStylePack.summary}</p>
                <div className="style-pack-meta">
                  <span><small>LOOK</small><b>{LOOK_LABEL[selectedStylePack.nativeLook]}</b></span>
                  <span><small>LICENSE</small><b>{selectedStylePack.source.license}</b></span>
                  <span><small>FAMILY</small><b>{selectedStylePack.family}</b></span>
                </div>
                {selectedStylePack.motion.length ? (
                  <div className="style-pack-grammar">
                    {selectedStylePack.motion.slice(0, 3).map((value) => (
                      <small key={value}>· {value}</small>
                    ))}
                  </div>
                ) : null}
                <div className="style-pack-actions">
                  <button
                    className="ghost tiny"
                    onClick={() => {
                      setLook(selectedStylePack.nativeLook);
                      setAccent(selectedStylePack.accent);
                    }}
                  >
                    只套到当前镜
                  </button>
                  <button
                    className="primary tiny"
                    disabled={Boolean(busy) || Boolean(snapshot.timeline.custom)}
                    onClick={() => void applyStylePackToAll()}
                  >
                    套用到全片
                  </button>
                  <small>
                    {snapshot.timeline.custom
                      ? '当前是外部 Canvas 工程：风格包只作为 Agent 上下文，不改写工程代码。'
                      : '套用是直接可撤销操作；Agent 生成会读取这个风格包。'}
                  </small>
                </div>
                {styleRecommendation.storyboardTemplate ? (
                  <details className="style-pack-template">
                    <summary>
                      母版 · {styleRecommendation.storyboardTemplate.name} ·{' '}
                      {styleRecommendation.storyboardTemplate.duration.min}–
                      {styleRecommendation.storyboardTemplate.duration.max}s
                    </summary>
                    <p>{styleRecommendation.storyboardTemplate.summary}</p>
                    <div className="style-pack-beats">
                      {styleRecommendation.storyboardTemplate.beats.map((beat) => (
                        <div key={beat.id}>
                          <span>{beat.id}</span>
                          <b>{beat.label}</b>
                          <small>{beat.action}</small>
                        </div>
                      ))}
                    </div>
                  </details>
                ) : null}
              </div>
            ) : null}
            <details className="style-catalog">
              <summary>浏览全部 {styleCatalog.length || 61} 套风格</summary>
              <div className="style-catalog-filters">
                <input
                  value={styleQuery}
                  onChange={(event) => setStyleQuery(event.target.value)}
                  placeholder="搜索风格、题材、动效…"
                />
                <select
                  value={styleFamily}
                  onChange={(event) => setStyleFamily(event.target.value)}
                  aria-label="风格家族"
                >
                  <option value="">全部家族</option>
                  {styleFamilies.map((family) => (
                    <option key={family} value={family}>{family}</option>
                  ))}
                </select>
              </div>
              <div className="style-catalog-list">
                {filteredStyleCatalog.map((pack) => (
                  <button
                    key={pack.id}
                    className={pack.id === selectedStylePackId ? 'selected' : ''}
                    onClick={() => onSelectStylePack(pack.id)}
                  >
                    <span className="style-pack-swatches">
                      {pack.palette.slice(0, 4).map((color) => (
                        <i key={color} style={{ background: color }} />
                      ))}
                    </span>
                    <span>
                      <b>{pack.name}</b>
                      <small>{pack.family} · {pack.tier} · {pack.source.license}</small>
                    </span>
                  </button>
                ))}
                {!filteredStyleCatalog.length ? (
                  <small className="agent-hint">没有匹配的风格；换一个关键词或家族。</small>
                ) : null}
              </div>
            </details>
          </>
        ) : null}
      </div>
      <div className="ranking-card">
        <div className="ranking-head">
          <div>
            <span className="section-label">TEMPLATE RETRIEVAL</span>
            <b>{ranking ? `${ranking.eligible.length} 个可用 · ${ranking.blocked.length} 个阻断` : '检索中…'}</b>
          </div>
          <select
            aria-label="模板检索来源"
            value={rankingSource}
            onChange={(event) => setRankingSource(event.target.value as 'auto' | 'timeline' | 'plan')}
          >
            <option value="auto">自动</option>
            <option value="timeline">当前分镜</option>
            <option value="plan" disabled={!planAvailable}>参考片复刻</option>
          </select>
        </div>
        {selectedStylePack ? (
          <small className="ranking-note">
            风格包优先：{selectedStylePack.name} → {LOOK_LABEL[selectedStylePack.nativeLook]}
          </small>
        ) : null}
        {rankingError ? <div className="runtime-error">{rankingError}</div> : null}
        {ranking ? (
          <>
            <div className="ranking-summary">
              <span>
                <small>SOURCE</small>
                <b>{ranking.source === 'reference-plan' ? '参考片复刻' : '当前分镜'}</b>
              </span>
              <span>
                <small>OVERFLOW</small>
                <b className={ranking.summary.overflowShots ? 'bad-text' : ''}>
                  {ranking.summary.overflowShots} 镜
                </b>
              </span>
              <span>
                <small>SHOTS</small>
                <b>{ranking.shotCount}</b>
              </span>
            </div>
            {ranking.sourceWarnings.map((warning) => (
              <small key={warning} className="warn-text">{warning}</small>
            ))}
            {recommended ? (
              <button
                className="ranking-top"
                disabled={!recommended.look && !recommended.templateId.startsWith('openmotion:om-')}
                onClick={() => applyRankingRecommendation(recommended)}
              >
                <span className="ranking-top-rank">#1</span>
                <span>
                  <b>{recommended.name}</b>
                  <small>{recommended.reasons.slice(0, 2).join(' · ')}</small>
                </span>
                <strong>{recommended.score}</strong>
              </button>
            ) : (
              <div className="ref-stale">没有通过容量和画幅硬过滤的模板。先处理下方容量问题。</div>
            )}
            <div className="ranking-chip-row">
              {rankingPreview.map((item) => (
                <button
                  key={item.templateId}
                  className={`ranking-chip ${item.status === 'blocked' ? 'blocked' : ''} ${item.look === look ? 'selected' : ''}`}
                  disabled={!item.look && !item.templateId.startsWith('openmotion:om-')}
                  title={item.issues.map((issue) => issue.message).join('；')}
                  onClick={() => applyRankingRecommendation(item)}
                >
                  {item.rank ? `#${item.rank} ` : ''}{item.name} · {item.score}
                </button>
              ))}
            </div>
            {selectedCapacity && selectedFit ? (
              <div className={`capacity-card ${selectedFit.status}`}>
                <div className="capacity-head">
                  <span>当前镜容量 · {selectedCapacity.name}</span>
                  <span className={`chip ${selectedFit.status === 'overflow' ? 'bad' : selectedFit.status === 'tight' ? 'warn' : 'good'}`}>
                    {selectedFit.status}
                  </span>
                </div>
                <div className="capacity-metrics">
                  <span><small>标题</small><b>{selectedFit.chars.title}/{selectedCapacity.capacity?.maxTitleChars ?? '—'}</b></span>
                  <span><small>正文</small><b>{selectedFit.chars.body}/{selectedCapacity.capacity?.maxBodyChars ?? '—'}</b></span>
                  <span><small>字幕</small><b>{selectedFit.chars.caption}/{selectedCapacity.capacity?.maxCaptionChars ?? '—'}</b></span>
                  <span><small>时长</small><b>{selectedFit.duration.toFixed(2)}s</b></span>
                </div>
                {selectedFit.issues.length ? (
                  <div className="capacity-issues">
                    {selectedFit.issues.slice(0, 3).map((issue) => (
                      <small key={`${issue.code}-${issue.message}`} className={issue.severity === 'error' ? 'bad-text' : 'warn-text'}>
                        {issue.message}
                      </small>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
            <div className="autofit-action">
              <button
                className="primary"
                disabled={Boolean(busy) || !autoFitTarget}
                onClick={() => void runAutoFit()}
              >
                自动拆镜适配
              </button>
              <small>保留逐字稿，按模板容量拆镜并重排镜头时长</small>
              {autoFitTarget ? <small>目标：{autoFitTarget.name}</small> : null}
            </div>
            {autoFit ? (
              <div className={`autofit-report ${autoFit.status}`}>
                <div className="autofit-head">
                  <span className={`chip ${autoFit.status === 'ready' ? 'good' : 'bad'}`}>
                    {autoFit.status}
                  </span>
                  <b>{autoFit.templateName}</b>
                  <small>{autoFit.score}</small>
                </div>
                <div className="autofit-metrics">
                  <span><small>BEFORE</small><b>{autoFit.before.shots} 镜 · {autoFit.before.duration.toFixed(2)}s</b></span>
                  <span><small>AFTER</small><b>{autoFit.after.shots} 镜 · {autoFit.after.duration.toFixed(2)}s</b></span>
                  <span><small>SPLIT</small><b>{autoFit.after.splitShots} 镜</b></span>
                </div>
                {autoFit.warnings.slice(0, 3).map((warning) => (
                  <small key={warning}>{warning}</small>
                ))}
                {autoFit.issues.slice(0, 4).map((issue) => (
                  <small key={`${issue.code}-${issue.message}`} className={issue.severity === 'error' ? 'bad-text' : 'warn-text'}>
                    {issue.message}
                  </small>
                ))}
                {autoFit.candidateId ? (
                  <button
                    className="ghost tiny"
                    onClick={() => {
                      const candidate = snapshot.candidates.find((item) => item.id === autoFit.candidateId);
                      if (candidate) onPreviewCandidate(candidate);
                    }}
                  >
                    在监看里对比候选
                  </button>
                ) : null}
              </div>
            ) : null}
            {ranking.summary.topReasons.length ? (
              <small className="ranking-note">{ranking.summary.topReasons.join(' · ')}</small>
            ) : null}
          </>
        ) : null}
      </div>
      <div className="native-code-entry">
        <div>
          <span className="section-label">NATIVE CODE FALLBACK</span>
          <b>受约束图层 DSL · 不执行任意 JS</b>
          <small>文字、形状、线条、徽标与入场动效；会读取当前风格包的色板与运动语法，始终进入隔离候选。</small>
        </div>
        <div className="native-code-actions">
          <button
            className="ghost"
            disabled={Boolean(busy) || locked}
            onClick={() => void runNativeShot()}
          >
            {displayedNative ? '重新生成兜底' : '原生代码兜底'}
          </button>
          <button
            className="ghost"
            disabled={Boolean(busy) || locked}
            onClick={() => void runAgentNativeShot()}
          >
            Agent 原生镜头
          </button>
        </div>
      </div>
      {locked ? <small className="agent-hint">镜头已锁定；解锁后才能替换原生代码。</small> : null}
      {displayedNative ? (
        <div className="native-code-report">
          <div>
            <span className="chip good">NATIVE CODE</span>
            {nativeDraft?.shotId === selected.id ? (
              <span className={`chip ${nativeDraft.source === 'agent' ? 'warn' : 'muted'}`}>
                {nativeDraft.source === 'agent' ? 'AGENT' : 'AUTO'}
              </span>
            ) : null}
            <b>{displayedNative.layers.length} layers</b>
            <small>{displayedNative.background?.kind ?? 'no background'}</small>
            {selectedStylePack ? (
              <small>STYLE · {selectedStylePack.name}</small>
            ) : null}
          </div>
          <p>{displayedNative.summary || 'Deterministic native shot'}</p>
          {nativeDraft?.run ? (
            <small>
              {nativeDraft.run.status} · {nativeDraft.run.attempts} 次生成 · {nativeDraft.run.provider.model}
            </small>
          ) : null}
          {!existingNative && nativeDraft?.shotId === selected.id ? (
            <button
              className="ghost tiny"
              onClick={() => onPreviewCandidate(nativeDraft.candidate)}
            >
              在监看里对比候选
            </button>
          ) : (
            <small className="good-text">当前正片已使用这个原生镜头。</small>
          )}
        </div>
      ) : null}
      <details
        className={`canvas-import ${snapshot.timeline.custom ? 'installed' : ''}`}
        open={canvasOpen}
        onToggle={(event) => setCanvasOpen(event.currentTarget.open)}
      >
        <summary>
          <span>
            <span className="section-label">EXTERNAL CANVAS</span>
            <b>导入外部 Canvas 工程</b>
          </span>
          <span className={`chip ${snapshot.timeline.custom ? 'good' : 'muted'}`}>
            {snapshot.timeline.custom ? `当前 · ${snapshot.timeline.custom.driver}` : 'renderAt / seek / film.frame'}
          </span>
        </summary>
        <div className="canvas-import-body">
          <p>
            选择包含 <code>index.html</code> 或 <code>film.html</code> 的工程目录。OpenStudio 会识别运行时、内联本地脚本/样式/JSON，并重写绝对路径。
          </p>
          <input
            type="file"
            multiple
            style={{ display: 'none' }}
            ref={(node) => {
              canvasInputRef.current = node;
              if (node) {
                node.setAttribute('webkitdirectory', '');
                node.setAttribute('directory', '');
              }
            }}
            onChange={(event) => {
              inspectCanvasFolder(event.currentTarget.files);
              event.currentTarget.value = '';
            }}
          />
          <div className="canvas-import-actions">
            <button
              className="ghost"
              disabled={Boolean(busy)}
              onClick={() => canvasInputRef.current?.click()}
            >
              选择工程文件夹
            </button>
            {canvasReport ? (
              <button
                className="primary"
                disabled={
                  Boolean(busy) ||
                  canvasReport.runtime === 'unknown' ||
                  !canvasMeta
                }
                onClick={() => installCanvasFilm()}
              >
                安装为渲染源
              </button>
            ) : null}
          </div>
          {canvasError ? <div className="runtime-error">{canvasError}</div> : null}
          {canvasMessage ? <small className="canvas-import-note">{canvasMessage}</small> : null}
          {canvasReport && canvasMeta ? (
            <div className="canvas-import-report">
              <div className="canvas-import-summary">
                <span><small>ENTRY</small><b>{canvasReport.entry}</b></span>
                <span><small>RUNTIME</small><b>{canvasReport.runtime}</b></span>
                <span><small>FILES</small><b>{canvasReport.files.length}</b></span>
                <span><small>INLINED</small><b>{canvasReport.inlined.length}</b></span>
              </div>
              <div className="canvas-import-meta">
                <label>
                  <span>宽</span>
                  <input
                    type="number"
                    value={canvasMeta.width}
                    onChange={(event) =>
                      setCanvasMeta({ ...canvasMeta, width: Number(event.target.value) })
                    }
                  />
                </label>
                <label>
                  <span>高</span>
                  <input
                    type="number"
                    value={canvasMeta.height}
                    onChange={(event) =>
                      setCanvasMeta({ ...canvasMeta, height: Number(event.target.value) })
                    }
                  />
                </label>
                <label>
                  <span>FPS</span>
                  <input
                    type="number"
                    value={canvasMeta.fps}
                    onChange={(event) =>
                      setCanvasMeta({ ...canvasMeta, fps: Number(event.target.value) })
                    }
                  />
                </label>
                <label>
                  <span>时长 s</span>
                  <input
                    type="number"
                    step="0.1"
                    value={canvasMeta.duration}
                    onChange={(event) =>
                      setCanvasMeta({ ...canvasMeta, duration: Number(event.target.value) })
                    }
                  />
                </label>
              </div>
              {canvasReport.warnings.length ? (
                <div className="canvas-import-warnings">
                  {canvasReport.warnings.slice(0, 6).map((warning) => (
                    <small key={warning}>{warning}</small>
                  ))}
                </div>
              ) : null}
              <small className="canvas-import-note">
                安装后工程切换为 {canvasMeta.width}×{canvasMeta.height} / {canvasMeta.fps}fps / {canvasMeta.duration}s；外部工程仍要通过 G4 stills、G5 渲染和 G6 内容门。
              </small>
            </div>
          ) : null}
        </div>
      </details>
      <div>
        <span className="section-label">模板 / LOOK</span>
        <div className="template-grid">
          {native.map((template) => (
            <button
              key={template.id}
              className={`template-card ${look === template.look ? 'selected' : ''}`}
              onClick={() => {
                if (template.look) {
                  setLook(template.look);
                  if (template.look === 'paper') setAccent('#d8562a');
                  else if (template.look === 'terminal') setAccent('#5eead4');
                  else if (template.look === 'editorial') setAccent('#ffb34d');
                  else setAccent('#ff7a45');
                }
              }}
            >
              <span className={`template-swatch ${template.look}`} />
              <b>{template.name}</b>
              <small>{template.aspect.join(' · ')}</small>
            </button>
          ))}
        </div>
      </div>
      <div className="template-import">
        <div className="template-import-head">
          <span className="section-label">MOTION.MD TEMPLATE</span>
          <span className="chip good">OpenMotion → Native</span>
        </div>
        <p>
          只读解析时序表、motion-demo 参数、配色和运动词，映射成隔离候选。口播稿和镜头时长不变。
        </p>
        <input
          ref={motionFileRef}
          type="file"
          accept=".md,.markdown,text/markdown"
          hidden
          onChange={(event) => {
            void inspectMotionDoc(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <div className="button-row">
          <button className="ghost" disabled={Boolean(busy)} onClick={() => motionFileRef.current?.click()}>
            {motionDoc ? '更换 Motion.md' : '选择 Motion.md'}
          </button>
          <button
            className="primary"
            disabled={
              Boolean(busy) ||
              templateInspect?.status !== 'ready' ||
              (activeTemplateId === 'openmotion:doc' && !motionDoc)
            }
            onClick={() => void prepareMotionTemplate()}
          >
            生成模板候选
          </button>
        </div>
        {templateInspect?.source.filename || motionDoc ? (
          <small className="template-file">
            {templateInspect?.source.filename ?? motionDoc?.filename}
            {templateInspect
              ? ` · ${templateInspect.counts.timingRows} timing / ${templateInspect.counts.motionBlocks} motion / ${templateInspect.counts.colors} colors`
              : ''}
          </small>
        ) : null}
        {activeTemplateId === 'openmotion:doc' && templateInspect?.status === 'ready' && motionDoc ? (
          <button className="ghost tiny" disabled={Boolean(busy)} onClick={() => void saveMotionTemplate()}>
            保存到本地模板库
          </button>
        ) : null}
        {templateInspect ? (
          <div className="template-inspect">
            <div>
              <span className={`chip ${templateInspect.status === 'ready' ? 'good' : 'bad'}`}>
                {templateInspect.status}
              </span>
              <b>{templateInspect.title}</b>
              <small>{templateInspect.segments.length} segments</small>
            </div>
            {templateInspect.segments.length ? (
              <div className="template-segments">
                {templateInspect.segments.slice(0, 6).map((segment) => (
                  <span key={segment.id}>
                    <b>{segment.label}</b>
                    <small>{segment.visual.look} / {segment.visual.layout}</small>
                  </span>
                ))}
              </div>
            ) : null}
            {[...templateInspect.issues, ...templateInspect.warnings.map((message) => ({
              severity: 'warning' as const,
              code: 'warning',
              message,
            }))].slice(0, 6).map((item, index) => (
              <small
                key={`${item.code}-${index}`}
                className={`template-issue ${item.severity}`}
              >
                {item.message}
              </small>
            ))}
          </div>
        ) : null}
        <div className="template-library">
          <div>
            <span className="section-label">LOCAL TEMPLATE LIBRARY</span>
            <span className="chip muted">{libraryTemplates.length}</span>
          </div>
          {libraryTemplates.length ? (
            <div className="template-library-grid">
              {libraryTemplates.map((template) => (
                <button
                  key={template.id}
                  className={activeTemplateId === template.id ? 'selected' : ''}
                  onClick={() => void inspectLibraryTemplate(template.id)}
                >
                  <b>{template.name}</b>
                  <small>{template.description}</small>
                </button>
              ))}
            </div>
          ) : (
            <small>还没有保存的 Motion.md 模板。</small>
          )}
          {templateLibraryMessage ? <small className="template-library-note">{templateLibraryMessage}</small> : null}
        </div>
        {templatePlan ? (
          <div className="template-plan">
            <span className={`chip ${templatePlan.status === 'ready' ? 'good' : 'bad'}`}>
              plan {templatePlan.status}
            </span>
            <small>{templatePlan.summary}</small>
          </div>
        ) : null}
        {templateCandidate ? (
          <div className="template-candidate">
            <div>
              <span className="chip warn">candidate {templateCandidate.id.slice(0, 8)}</span>
              <small>{templateCandidate.origin}</small>
            </div>
            <button className="ghost tiny" onClick={() => onPreviewCandidate(templateCandidate)}>
              在监看里对比
            </button>
            <small className="template-candidate-note">到右侧“候选与 Agent 通道”接收或拒绝。</small>
          </div>
        ) : null}
      </div>
      <label className="field">
        <span>版式</span>
        <select value={layout} onChange={(event) => setLayout(event.target.value as Shot['layout'])}>
          {Object.entries(LAYOUT_LABEL).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>画面标题</span>
        <input value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <label className="field">
        <span>画面正文</span>
        <textarea value={body} rows={5} onChange={(event) => setBody(event.target.value)} />
      </label>
      <label className="field">
        <span>口播字幕（逐字稿）</span>
        <textarea value={caption} rows={4} onChange={(event) => setCaption(event.target.value)} />
      </label>
      <div className="two-fields">
        <label className="field">
          <span>强调色</span>
          <input type="color" value={accent} onChange={(event) => setAccent(event.target.value)} />
        </label>
        <label className="field">
          <span>镜头时长</span>
          <input readOnly value={`${(selected.t1 - selected.t0).toFixed(2)} s`} />
        </label>
      </div>
      <div className="button-row">
        <button className="primary" disabled={Boolean(busy) || !dirty} onClick={() => void saveShot()}>
          保存镜头
        </button>
        <button className="ghost" disabled={Boolean(busy)} onClick={() => void applyLookToAll()}>
          本模板应用全片
        </button>
      </div>
      <div className="callout">
        文字、版式、主题和颜色是可逆参数，直接写入正片。新增镜头、换镜序或代码结构变化仍必须进入候选镜位，再按镜或整批接收。
      </div>
      <div className="template-external">
        {external.map((template) => (
          <div key={template.id}>
            <span className={`chip ${template.status === 'ready' ? 'good' : template.status === 'planned' ? 'muted' : 'warn'}`}>
              {template.status === 'ready' ? '可执行' : template.status === 'planned' ? 'R2' : '待配置'}
            </span>
            <span><b>{template.name}</b><small>{template.description}</small></span>
          </div>
        ))}
      </div>
      <button className="next-stage" onClick={onContinue}>下一步 · 配音 <span>→</span></button>
    </div>
  );
}

function VoicePanel({
  snapshot,
  catalog,
  providers,
  onProviders,
  onCatalog,
  busy,
  work,
  onSnapshot,
  onContinue,
}: {
  snapshot: Snapshot;
  catalog: VoiceTemplate[];
  providers: VoiceProviderStatus[];
  onProviders: (value: VoiceProviderStatus[]) => void;
  onCatalog: (value: VoiceTemplate[]) => void;
  busy: string;
  work: Work;
  onSnapshot: (value: Snapshot) => void;
  onContinue: () => void;
}) {
  const [providerFilter, setProviderFilter] = React.useState('all');
  const [voiceId, setVoiceId] = React.useState(snapshot.voice.selectedVoiceId ?? '');
  const userPickedVoice = React.useRef(false);
  const [runtime, setRuntime] = React.useState<VoiceRuntime | null>(null);
  const [runtimeError, setRuntimeError] = React.useState('');
  const [ttsConsent, setTtsConsent] = React.useState(false);
  const [asrConsent, setAsrConsent] = React.useState(false);
  const [cloneName, setCloneName] = React.useState('');
  const [cloneText, setCloneText] = React.useState('');
  const [cloneFile, setCloneFile] = React.useState<File | null>(null);
  const [cloneConsent, setCloneConsent] = React.useState(false);
  const [lexiconEntries, setLexiconEntries] = React.useState<PronunciationEntry[]>(
    snapshot.voice.lexicon?.entries ?? [],
  );
  const [lexiconPreview, setLexiconPreview] = React.useState<{
    spokenText: string;
    replacements: Array<{ from: string; to: string; count: number }>;
  } | null>(null);
  const [lexiconFlash, setLexiconFlash] = React.useState('');
  const preferred = React.useMemo(
    () => {
      const matching = catalog.filter(
        (voice) =>
          (voice.provider === 'mock' ||
            voice.provider === 'voicebox' ||
            voice.language?.startsWith('zh')) &&
          (providerFilter === 'all' ||
            (providerFilter === 'local'
              ? voice.provider === 'voicebox' || voice.provider === 'mock'
              : voice.provider === providerFilter)),
      );
      const pinned = matching.filter(
        (voice) => voice.id === voiceId || voice.provider === 'mock' || voice.provider === 'voicebox',
      );
      const rest = matching.filter((voice) => !pinned.some((item) => item.id === voice.id));
      return [...pinned, ...rest].slice(0, 242);
    },
    [catalog, providerFilter, voiceId],
  );
  const [text, setText] = React.useState(snapshot.script);
  const [consent, setConsent] = React.useState(false);
  const [connectProvider, setConnectProvider] = React.useState('elevenlabs');
  const [providerKey, setProviderKey] = React.useState('');
  const [providerRegion, setProviderRegion] = React.useState('');
  const catalogSignature = React.useRef('');
  const loadRuntime = React.useCallback(async () => {
    try {
      const next = await api.voiceRuntime();
      setRuntime(next);
      setRuntimeError('');
      if (next.voicebox.available) {
        const signature = next.voicebox.profiles
          .map((profile) => `${profile.id}:${profile.sample_count ?? 0}`)
          .sort()
          .join('|');
        if (signature !== catalogSignature.current) {
          catalogSignature.current = signature;
          const nextCatalog = await api.voiceCatalog();
          onCatalog(nextCatalog.voices);
        }
      }
    } catch (error) {
      setRuntimeError(errorMessage(error));
    }
  }, [onCatalog]);
  React.useEffect(() => {
    void loadRuntime();
    const timer = window.setInterval(() => void loadRuntime(), 5000);
    return () => window.clearInterval(timer);
  }, [loadRuntime]);
  React.useEffect(() => {
    setText(snapshot.script);
  }, [snapshot.script]);
  React.useEffect(() => {
    userPickedVoice.current = false;
    setVoiceId(snapshot.voice.selectedVoiceId ?? '');
  }, [snapshot.manifest.id]);
  React.useEffect(() => {
    setLexiconEntries(
      (snapshot.voice.lexicon?.entries ?? []).map((entry) => ({ ...entry })),
    );
    setLexiconPreview(null);
  }, [snapshot.manifest.id, snapshot.voice.lexiconHash]);
  React.useEffect(() => {
    setLexiconFlash('');
  }, [snapshot.manifest.id]);
  React.useEffect(() => {
    if (userPickedVoice.current) return;
    const projectSelected = snapshot.voice.selectedVoiceId;
    if (projectSelected && catalog.some((voice) => voice.id === projectSelected)) {
      if (voiceId !== projectSelected) setVoiceId(projectSelected);
      return;
    }
    const local = catalog.find((voice) => voice.provider === 'voicebox');
    if (local) {
      if (voiceId !== local.id) setVoiceId(local.id);
      return;
    }
    if (preferred.length && !preferred.some((voice) => voice.id === voiceId)) {
      setVoiceId(preferred[0]!.id);
    }
  }, [catalog, preferred, snapshot.voice.selectedVoiceId, voiceId]);
  React.useEffect(() => setConsent(false), [voiceId]);
  const selectedVoice = catalog.find((voice) => voice.id === voiceId) ?? preferred[0];
  const displayedProviders = React.useMemo(
    () =>
      providers.map((provider) =>
        provider.id === 'voicebox'
          ? {
              ...provider,
              configured: Boolean(runtime?.voicebox.available),
              state: runtime?.voicebox.state,
              error: runtime?.voicebox.error,
            }
          : provider,
      ),
    [providers, runtime?.voicebox.available, runtime?.voicebox.error, runtime?.voicebox.state],
  );
  const selectedStatus = displayedProviders.find((provider) => provider.id === selectedVoice?.provider);
  const cloudProvider = Boolean(
    selectedVoice && !['mock', 'voicebox'].includes(selectedVoice.provider),
  );
  const localProvider = selectedVoice?.provider === 'voicebox';
  const selectedModelSize = selectedVoice?.model === '1.7B' ? '1.7B' : '0.6B';
  const selectedModelName = `qwen-tts-${selectedModelSize}`;
  const selectedVoiceboxModel = runtime?.voicebox.models.find(
    (model) => model.model_name === selectedModelName,
  );
  const localBackendReady = Boolean(runtime?.voicebox.available);
  const localModelReady = Boolean(selectedVoiceboxModel?.downloaded);
  const localBlocked = Boolean(localProvider && (!localBackendReady || !localModelReady));
  const blocked = Boolean(
    (cloudProvider && selectedStatus && !selectedStatus.configured) ||
      localBlocked,
  );
  const asrReady = Boolean(runtime?.asr.available);
  const voiceboxState = runtime?.voicebox.available
    ? '就绪'
    : runtime?.voicebox.state === 'starting'
      ? '启动中'
      : '不可用';
  const asrState = runtime?.asr.available
    ? '就绪'
    : runtime?.asr.state === 'downloading'
      ? '下载中'
      : '未就绪';
  const runtimeErrorText = runtimeError || runtime?.voicebox.error || runtime?.asr.error || '';
  const providerCounts = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const voice of catalog) {
      if (voice.provider === 'mock' || voice.provider === 'voicebox') continue;
      if (!voice.provider || (!voice.language?.startsWith('zh') && voice.provider !== 'voicebox' && voice.provider !== 'mock')) {
        continue;
      }
      counts.set(voice.provider, (counts.get(voice.provider) ?? 0) + 1);
    }
    return counts;
  }, [catalog]);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const cloneFileRef = React.useRef<HTMLInputElement>(null);
  const bytesToBase64 = (bytes: Uint8Array) => {
    let binary = '';
    const chunk = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunk) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
    }
    return btoa(binary);
  };
  const importFile = async (file: File) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const audioBase64 = bytesToBase64(bytes);
    await work(
      '导入配音',
      () =>
        api.importVoice(snapshot.manifest.id, {
          baseRevision: snapshot.manifest.currentRevision,
          text,
          filename: file.name,
          audioBase64,
        }),
      (result) => onSnapshot(result.snapshot),
    );
  };
  const refreshCatalog = async (nextVoiceId?: string) => {
    const next = await api.voiceCatalog();
    onCatalog(next.voices);
    if (nextVoiceId) {
      userPickedVoice.current = true;
      setVoiceId(nextVoiceId);
    }
    await loadRuntime();
  };
  const createClone = async () => {
    if (!cloneFile) return;
    const bytes = new Uint8Array(await cloneFile.arrayBuffer());
    await work(
      '创建本地克隆',
      () =>
        api.createVoiceClone({
          name: cloneName,
          referenceText: cloneText,
          filename: cloneFile.name,
          audioBase64: bytesToBase64(bytes),
          consent: cloneConsent,
        }),
      async (result) => {
        await refreshCatalog(result.template?.id);
        setCloneName('');
        setCloneText('');
        setCloneFile(null);
        setCloneConsent(false);
        if (cloneFileRef.current) cloneFileRef.current.value = '';
      },
    );
  };
  const downloadVoiceboxModel = () =>
    work(
      '下载本地 TTS 模型',
      () => api.downloadVoiceboxModel(selectedModelName, ttsConsent),
      () => loadRuntime(),
    );
  const downloadAsrModel = () =>
    work(
      '下载本地 ASR 模型',
      () => api.downloadAsrModel(asrConsent),
      () => loadRuntime(),
    );
  const cleanLexiconEntries = (entries: PronunciationEntry[]) =>
    entries.map((entry) => ({
      from: entry.from.trim(),
      to: entry.to.trim(),
      note: entry.note?.trim() ?? '',
      enabled: entry.enabled !== false,
    }));
  const lexiconDraft: PronunciationLexicon = {
    schema: 'openstudio.pronunciation/1',
    entries: cleanLexiconEntries(lexiconEntries),
  };
  const lexiconProblems: string[] = [];
  const seenPronunciation = new Set<string>();
  for (const [index, entry] of lexiconDraft.entries.entries()) {
    if (!entry.from) lexiconProblems.push(`第 ${index + 1} 条缺少原词`);
    if (!entry.to) lexiconProblems.push(`第 ${index + 1} 条缺少发音`);
    if (entry.enabled && entry.from && seenPronunciation.has(entry.from)) {
      lexiconProblems.push(`原词重复：${entry.from}`);
    }
    if (entry.enabled) seenPronunciation.add(entry.from);
  }
  const serverLexiconEntries = cleanLexiconEntries(snapshot.voice.lexicon?.entries ?? []);
  const lexiconDirty =
    JSON.stringify(lexiconDraft.entries) !== JSON.stringify(serverLexiconEntries);
  const activeLexiconCount = lexiconDraft.entries.filter((entry) => entry.enabled).length;
  const staleLexiconTakes = snapshot.voice.takes.filter(
    (take) =>
      Boolean(take.lexiconHash) &&
      take.lexiconHash !== snapshot.voice.lexiconHash,
  );
  const saveLexicon = () =>
    work(
      '保存读音表',
      () =>
        api.updateVoiceLexicon(snapshot.manifest.id, {
          baseRevision: snapshot.manifest.currentRevision,
          lexicon: lexiconDraft,
        }),
      (result) => {
        onSnapshot(result.snapshot);
        setLexiconPreview(null);
        setLexiconFlash(
          result.affectedTakes.length
            ? `已保存。${result.affectedTakes.length} 条旧配音已标记 stale，需要重新生成。`
            : '已保存。此变更没有影响现有配音。',
        );
      },
    );
  const previewLexicon = () =>
    work(
      '预览发音文本',
      () =>
        api.previewVoiceLexicon(snapshot.manifest.id, {
          text,
          lexicon: lexiconDraft,
        }),
      (result) => {
        setLexiconPreview({
          spokenText: result.spokenText,
          replacements: result.replacements,
        });
      },
    );
  return (
    <div className="panel-body">
      <div className="info-row">
        <span className={`chip ${snapshot.voice.takes.some((take) => take.status === 'approved') ? 'good' : 'warn'}`}>
          {snapshot.voice.takes.some((take) => take.status === 'approved') ? '配音已批准' : '待配音'}
        </span>
        <span className="mono">{snapshot.timeline.duration.toFixed(3)}s</span>
      </div>
      <div className="provider-strip">
        {displayedProviders.map((provider) => (
          <span
            key={provider.id}
            className={`chip ${provider.configured ? 'good' : provider.adapter === 'ready' ? 'warn' : 'muted'}`}
            title={provider.adapter === 'ready' ? 'OpenStudio 已实现合成适配器' : '仅目录预览'}
          >
            {provider.name} · {provider.configured ? '已配置' : '未配置'}
          </span>
        ))}
      </div>
      <div className="voice-runtime-card">
        <div className="voice-runtime-head">
          <span className="section-label">LOCAL VOICE / ASR</span>
          <button className="ghost tiny" onClick={() => void loadRuntime()}>刷新</button>
        </div>
        <div className="voice-runtime-grid">
          <div>
            <small>VOICEBOX</small>
            <b className={runtime?.voicebox.available ? 'good-text' : 'warn-text'}>{voiceboxState}</b>
            <span>
              {runtime?.voicebox.version || '未读取版本'} · {runtime?.voicebox.profiles.length ?? 0} profiles
            </span>
            <em>{runtime?.voicebox.error || '本机 sidecar，模型只落在 OpenStudio 托管目录'}</em>
          </div>
          <div>
            <small>ASR / CER</small>
            <b className={runtime?.asr.available ? 'good-text' : 'warn-text'}>{asrState}</b>
            <span>
              {runtime?.asr.binary.version || runtime?.asr.binary.path || 'whisper-cli missing'}
            </span>
            <em>
              {runtime?.asr.download?.status === 'downloading'
                ? `模型下载 ${runtime.asr.download.percent.toFixed(1)}%`
                : runtime?.asr.error || 'Whisper 词级时间 + 脚本 CER 回环'}
            </em>
          </div>
        </div>
        <div className="voice-runtime-actions">
          <div className="runtime-model-row">
            <span>
              <b>Qwen3-TTS {selectedModelSize}</b>
              <small>
                {selectedVoiceboxModel?.downloaded
                  ? `已下载${selectedVoiceboxModel.size_mb ? ` · ${selectedVoiceboxModel.size_mb.toFixed(0)} MB` : ''}`
                  : selectedVoiceboxModel?.downloading
                    ? selectedVoiceboxModel.progress
                      ? `下载中 · ${selectedVoiceboxModel.progress.percent.toFixed(1)}%`
                      : '下载中'
                    : '未下载 · 约 2.4 GB · 首次使用需授权'}
              </small>
            </span>
            <label className="runtime-consent">
              <input type="checkbox" checked={ttsConsent} onChange={(event) => setTtsConsent(event.target.checked)} />
              同意下载到本机
            </label>
            <button
              className="ghost tiny"
              disabled={Boolean(busy) || !ttsConsent || Boolean(selectedVoiceboxModel?.downloaded) || Boolean(selectedVoiceboxModel?.downloading)}
              onClick={() => void downloadVoiceboxModel()}
            >
              下载模型
            </button>
          </div>
          <div className="runtime-model-row">
            <span>
              <b>Whisper small q5_1</b>
              <small>
                {runtime?.asr.model.available
                  ? `已校验 · ${(runtime.asr.model.bytes / 1024 / 1024).toFixed(0)} MB`
                  : runtime?.asr.download?.status === 'downloading'
                    ? `下载中 · ${runtime.asr.download.percent.toFixed(1)}%`
                    : '未下载 · 约 181 MB'}
              </small>
            </span>
            <label className="runtime-consent">
              <input type="checkbox" checked={asrConsent} onChange={(event) => setAsrConsent(event.target.checked)} />
              同意下载到本机
            </label>
            <button
              className="ghost tiny"
              disabled={Boolean(busy) || !asrConsent || Boolean(runtime?.asr.model.available) || runtime?.asr.download?.status === 'downloading'}
              onClick={() => void downloadAsrModel()}
            >
              下载模型
            </button>
          </div>
        </div>
        {runtimeErrorText ? <div className="runtime-error">{runtimeErrorText}</div> : null}
      </div>
      <details className="provider-connect">
        <summary>创建本地克隆 · Voicebox</summary>
        <div className="provider-connect-body">
          <div className="callout">
            参考音只留在本机 Voicebox 数据目录。请使用你拥有权利的声音，并在上传前自己听判。
          </div>
          <label className="field">
            <span>克隆名称</span>
            <input value={cloneName} maxLength={100} onChange={(event) => setCloneName(event.target.value)} placeholder="例如：韩强口播" />
          </label>
          <label className="field">
            <span>参考音（建议 10–30 秒单人干声，WAV/MP3/M4A）</span>
            <input
              ref={cloneFileRef}
              type="file"
              accept="audio/*"
              onChange={(event) => setCloneFile(event.target.files?.[0] ?? null)}
            />
            {cloneFile ? <small>{cloneFile.name} · {(cloneFile.size / 1024 / 1024).toFixed(2)} MB</small> : null}
          </label>
          <label className="field">
            <span>参考音逐字稿（必须与录音一致）</span>
            <textarea
              rows={4}
              maxLength={1000}
              value={cloneText}
              onChange={(event) => setCloneText(event.target.value)}
              placeholder="把参考音里说的每个字原样写下来。"
            />
          </label>
          <label className="consent-row">
            <input type="checkbox" checked={cloneConsent} onChange={(event) => setCloneConsent(event.target.checked)} />
            <span>我确认拥有这段声音的克隆与使用权利，并理解克隆结果只在本机生成。</span>
          </label>
          <button
            className="primary"
            disabled={
              Boolean(busy) ||
              !runtime?.voicebox.available ||
              !cloneName.trim() ||
              !cloneText.trim() ||
              !cloneFile ||
              !cloneConsent
            }
            onClick={() => void createClone()}
          >
            创建克隆并刷新音色
          </button>
        </div>
      </details>
      <label className="field">
        <span>Provider 过滤</span>
        <select value={providerFilter} onChange={(event) => setProviderFilter(event.target.value)}>
          <option value="all">全部中文音色</option>
          <option value="local">本地 Voicebox / Test</option>
          {[...providerCounts.entries()].map(([provider, count]) => (
            <option key={provider} value={provider}>{provider} · {count}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>音色 / Provider</span>
        <select
          value={voiceId}
          onChange={(event) => {
            userPickedVoice.current = true;
            setVoiceId(event.target.value);
          }}
        >
          {preferred.map((voice) => (
            <option key={voice.id} value={voice.id}>
              {voice.provider} · {voice.name} · {voice.kind}
            </option>
          ))}
        </select>
      </label>
      {selectedVoice ? (
        <div className="voice-selected">
          <div>
            <b>{selectedVoice.name}</b>
            <small>{selectedVoice.provider} · {selectedVoice.model || 'default model'} · {selectedVoice.kind}</small>
          </div>
          <span className={`chip ${selectedStatus?.configured || !cloudProvider ? 'good' : 'warn'}`}>
            {!cloudProvider ? (localProvider && !localModelReady ? '本机 · 待模型' : '本机') : selectedStatus?.configured ? '已授权' : '需连接'}
          </span>
          {selectedVoice.description ? <p>{selectedVoice.description}</p> : null}
          <div className="voice-capabilities">
            <span>{selectedVoice.language ?? 'language auto'}</span>
            <span>{selectedVoice.capabilities.wordTimings ? '逐词时间' : '无逐词时间'}</span>
            <span>{selectedVoice.capabilities.cloning ? '支持克隆' : '预设音色'}</span>
          </div>
        </div>
      ) : null}
      {blocked ? (
        <div className="callout">
          <b>
            {localProvider
              ? !localBackendReady
                ? 'Voicebox 本机运行时尚未就绪。'
                : `${selectedModelName} 尚未下载。`
              : `${selectedStatus?.name ?? 'Provider'} 尚未配置。`}
          </b>{' '}
          生成按钮已禁用。OpenStudio 只调用所选 Provider，不会自动换声。
        </div>
      ) : null}
      {localProvider && localModelReady && !asrReady ? (
        <div className="callout">
          <b>ASR 尚未就绪。</b> 可以先试听生成结果，但音色批准与 G2 会一直阻断，直到 Whisper 模型下载并通过完整性校验。
        </div>
      ) : null}
      <details className="provider-connect">
        <summary>连接服务商 Key</summary>
        <div className="provider-connect-body">
          <label className="field">
            <span>Provider</span>
            <select value={connectProvider} onChange={(event) => setConnectProvider(event.target.value)}>
              {displayedProviders.filter((provider) => provider.id !== 'voicebox').map((provider) => (
                <option key={provider.id} value={provider.id}>{provider.name}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>API Key（只存本机 `~/.openstudio/secrets.json`，0600）</span>
            <input type="password" value={providerKey} onChange={(event) => setProviderKey(event.target.value)} />
          </label>
          {connectProvider === 'azure' ? (
            <label className="field">
              <span>Azure Region（Key 不含 region:key 时填写）</span>
              <input value={providerRegion} onChange={(event) => setProviderRegion(event.target.value)} />
            </label>
          ) : null}
          <div className="button-row">
            <button
              className="primary"
              disabled={Boolean(busy) || !providerKey.trim()}
              onClick={() =>
                work(
                  '保存 Provider Key',
                  () =>
                    api.setVoiceProviderKey(connectProvider, {
                      key: providerKey,
                      ...(providerRegion ? { region: providerRegion } : {}),
                    }),
                  (result) => {
                    onProviders(result.providers);
                    setProviderKey('');
                  },
                )
              }
            >
              保存 Key 到本机
            </button>
            <a className="button ghost" href={displayedProviders.find((provider) => provider.id === connectProvider)?.keysUrl} target="_blank" rel="noreferrer">
              获取 Key
            </a>
          </div>
        </div>
      </details>
      <div className="voice-note">
        Voicebox 本地克隆与 OpenFilm 服务商音色共用同一 Provider 接口。缺失的 Provider、模型或 ASR 都会明确报错，不会静默换声。
      </div>
      <details className="provider-connect pronunciation-card">
        <summary>
          读音覆盖 · {activeLexiconCount} 条启用
          {staleLexiconTakes.length ? ` · ${staleLexiconTakes.length} 条配音待重生成` : ''}
        </summary>
        <div className="provider-connect-body">
          <div className="callout">
            只替换送入 TTS 的发音文本。脚本、分镜字幕和时间线都保持原文；保存后受影响的旧 take 会标记 stale。
          </div>
          {lexiconEntries.map((entry, index) => (
            <div className="pronunciation-row" key={index}>
              <label>
                <span>原词</span>
                <input
                  value={entry.from}
                  maxLength={40}
                  placeholder="长资料"
                  onChange={(event) =>
                    setLexiconEntries((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, from: event.target.value } : item,
                      ),
                    )
                  }
                />
              </label>
              <label>
                <span>发音文本</span>
                <input
                  value={entry.to}
                  maxLength={80}
                  placeholder="cháng 资料"
                  onChange={(event) =>
                    setLexiconEntries((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, to: event.target.value } : item,
                      ),
                    )
                  }
                />
              </label>
              <label className="pronunciation-toggle">
                <input
                  type="checkbox"
                  checked={entry.enabled !== false}
                  onChange={(event) =>
                    setLexiconEntries((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index
                          ? { ...item, enabled: event.target.checked }
                          : item,
                      ),
                    )
                  }
                />
                启用
              </label>
              <button
                className="ghost tiny"
                onClick={() =>
                  setLexiconEntries((current) =>
                    current.filter((_, itemIndex) => itemIndex !== index),
                  )
                }
              >
                删除
              </button>
            </div>
          ))}
          <div className="button-row">
            <button
              className="ghost"
              onClick={() =>
                setLexiconEntries((current) => [
                  ...current,
                  { from: '', to: '', note: '', enabled: true },
                ])
              }
            >
              + 添加词条
            </button>
            <button
              className="primary"
              disabled={
                Boolean(busy) ||
                !lexiconDirty ||
                lexiconProblems.length > 0
              }
              onClick={() => void saveLexicon()}
            >
              保存读音表
            </button>
            <button
              className="ghost"
              disabled={Boolean(busy) || lexiconProblems.length > 0}
              onClick={() => void previewLexicon()}
            >
              试读预览
            </button>
          </div>
          {lexiconProblems.length ? (
            <div className="runtime-error">{lexiconProblems.join(' · ')}</div>
          ) : null}
          {lexiconFlash && !lexiconDirty ? (
            <div className="cover-confirmed-flash"><span>✓</span><b>{lexiconFlash}</b></div>
          ) : null}
          {lexiconPreview ? (
            <div className="pronunciation-preview">
              <div>
                <small>实际送入 TTS</small>
                <p>{lexiconPreview.spokenText || '（空文本）'}</p>
              </div>
              <div className="chip-row">
                {lexiconPreview.replacements.length ? (
                  lexiconPreview.replacements.map((item) => (
                    <span className="chip muted" key={`${item.from}:${item.to}`}>
                      {item.from} → {item.to} × {item.count}
                    </span>
                  ))
                ) : (
                  <span className="chip muted">没有命中词条</span>
                )}
              </div>
            </div>
          ) : null}
          {staleLexiconTakes.length ? (
            <div className="callout">
              <b>读音表已变化。</b> 这些 take 仍可试听，但不再代表当前发音；批准和 G2 前请重新生成：
              {' '}
              {staleLexiconTakes.map((take) => take.id.slice(0, 8)).join('、')}
            </div>
          ) : null}
        </div>
      </details>
      {cloudProvider && selectedVoice ? (
        <label className="consent-row">
          <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
          <span>
            我确认用 <b>{selectedStatus?.name ?? selectedVoice.provider}</b> 的账号生成
            <b> {selectedVoice.name}</b>；服务商可能按字符或时长计费。
          </span>
        </label>
      ) : null}
      <label className="field">
        <span>配音文本</span>
        <textarea value={text} rows={9} onChange={(event) => setText(event.target.value)} />
      </label>
      <div className="button-row">
        <button
          className="primary"
          disabled={Boolean(busy) || !voiceId || !text.trim() || blocked || (cloudProvider && !consent)}
          onClick={() =>
            work(
              '生成配音',
              () =>
                api.synthesize(snapshot.manifest.id, {
                  baseRevision: snapshot.manifest.currentRevision,
                  text,
                  voiceTemplateId: voiceId,
                }),
              (result) => onSnapshot(result.snapshot),
            )
          }
        >
          生成配音
        </button>
        <button className="ghost" disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}>
          导入 WAV
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importFile(file);
            event.target.value = '';
          }}
        />
      </div>
      <div className="take-list">
        {snapshot.voice.takes.map((take) => {
          const asrPass = take.asr?.status === 'pass' && typeof take.asrCer === 'number';
          const imported = take.model === 'imported' || take.voiceTemplateId.startsWith('imported:');
          const asrLabel =
            take.asr?.status === 'pass' && typeof take.asrCer === 'number'
              ? `ASR ${(Number(take.asrCer) * 100).toFixed(1)}%`
              : take.asr?.status === 'fail'
                ? `ASR 未通过${typeof take.asrCer === 'number' ? ` · ${(take.asrCer * 100).toFixed(1)}%` : ''}`
                : 'ASR 未运行';
          return (
            <div className="take-row" key={take.id}>
              <div className="take-main">
                <b>{imported ? '导入旁白' : `${take.provider} · ${take.voiceId}`}</b>
                <small>
                  {take.duration.toFixed(3)}s · {imported ? '导入音频（非 Voicebox 合成） · ' : ''}
                  {take.status} · {asrLabel} ·{' '}
                  {take.timingSource === 'provider'
                    ? '服务商时间'
                    : take.timingSource === 'asr'
                      ? 'ASR 对齐'
                      : '无时间戳'}
                </small>
                {take.pronunciation?.length ? (
                  <small>
                    读音覆盖 {take.pronunciation.reduce((sum, item) => sum + item.count, 0)} 处
                    {take.lexiconHash && take.lexiconHash !== snapshot.voice.lexiconHash
                      ? ' · 读音表已变更，需重新生成'
                      : ''}
                  </small>
                ) : null}
                {take.asr?.error ? <small className="bad-text">{take.asr.error}</small> : null}
                {take.spokenText && take.spokenText !== take.text ? (
                  <details className="take-pronunciation">
                    <summary>查看实际发音文本</summary>
                    <p>{take.spokenText}</p>
                  </details>
                ) : null}
                <audio controls preload="metadata" src={projectMedia(snapshot, take.audioPath)} />
              </div>
              <div className="take-actions">
                <button
                  className="chip-button"
                  disabled={Boolean(busy)}
                  title="用当前本地 ASR 模型重新复核这条 take"
                  onClick={() =>
                    work(
                      'ASR 复核',
                      () => api.recheckTakeAsr(snapshot.manifest.id, take.id),
                      (result) => onSnapshot(result.snapshot),
                    )
                  }
                >
                  重跑 ASR
                </button>
                {take.status !== 'approved' ? (
                  <button
                    className="chip-button"
                    disabled={Boolean(busy) || !asrPass}
                    title={asrPass ? '听判并批准' : 'ASR 未通过或未运行，G2 会阻断'}
                    onClick={() =>
                      work(
                      '批准配音并运行 G2',
                      async () => {
                        await api.approveTake(snapshot.manifest.id, take.id);
                        await api.runGate(snapshot.manifest.id, 'G2');
                        return api.getProject(snapshot.manifest.id);
                      },
                        (next) => onSnapshot(next),
                      )
                    }
                  >
                    听判通过
                  </button>
                ) : (
                  <span className="chip good">已批准</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <button className="next-stage" onClick={onContinue}>下一步 · 审片 <span>→</span></button>
    </div>
  );
}

function ReviewPanel({
  snapshot,
  busy,
  work,
  onSnapshot,
  onContinue,
}: {
  snapshot: Snapshot;
  busy: string;
  work: Work;
  onSnapshot: (value: Snapshot) => void;
  onContinue: () => void;
}) {
  const refresh = () =>
    work('读取工程', () => api.getProject(snapshot.manifest.id), (next) => onSnapshot(next));
  const reviewed = snapshot.previews.review?.revision === snapshot.manifest.currentRevision;
  const recordReview = () =>
    work(
      '记录人工过图并运行 G4',
      async () => {
        await api.reviewPreviews(snapshot.manifest.id);
        await api.runGate(snapshot.manifest.id, 'G4');
        return api.getProject(snapshot.manifest.id);
      },
      (next) => onSnapshot(next),
    );
  return (
    <div className="panel-body">
      <div className="action-grid">
        <button
          className="action-card"
          disabled={Boolean(busy)}
          onClick={() => work('生成预览静帧', () => api.previews(snapshot.manifest.id), refresh)}
        >
          <b>01 · 预览静帧</b><span>按当前分镜批量生成预览帧</span>
        </button>
        <button
          className="action-card"
          disabled={Boolean(busy)}
          onClick={() => work('渲染终片', () => api.render(snapshot.manifest.id, Math.min(30, snapshot.timeline.fps)), refresh)}
        >
          <b>02 · 渲染终片</b><span>Chrome 逐帧 + FFmpeg 编码</span>
        </button>
        <button
          className="action-card"
          disabled={Boolean(busy)}
          onClick={() => work('运行全部闸门', () => api.runAllGates(snapshot.manifest.id), refresh)}
        >
          <b>03 · 跑闸门 G0–G8</b><span>fail / blocked / not_run 都阻断</span>
        </button>
      </div>
      {snapshot.previews.files.length ? (
        <StillReview
          snapshot={snapshot}
          reviewed={reviewed}
          busy={busy}
          onRecord={() => void recordReview()}
        />
      ) : null}
      {snapshot.render ? (
        <div className={`render-card ${snapshot.render.status}`}>
          <div>
            <span className="section-label">RENDER</span>
            <b>{snapshot.render.status}</b>
            <small>{snapshot.render.output || snapshot.render.error || 'rendering'}</small>
          </div>
          <div className="render-meta">
            <span>{snapshot.render.duration.toFixed(2)}s</span>
            <span>{(snapshot.render.bytes / 1024 / 1024).toFixed(1)} MB</span>
            {snapshot.render.status === 'completed' ? (
              <a href={downloadUrl(snapshot)} target="_blank" rel="noreferrer">下载 MP4</a>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className="gate-list">
        {GATES.map((gate) => {
          const run = gateLatest(snapshot, gate);
          const chip = gateChip(run);
          return (
            <div className="gate-row" key={gate}>
              <div className="gate-name"><b>{gate}</b><span>{run ? `${run.checks.filter((check) => check.status === 'pass').length}/${run.checks.length}` : 'not run'}</span></div>
              <span className={`chip ${chip.className}`}>{chip.label}</span>
              <button
                className="ghost tiny"
                disabled={Boolean(busy)}
                onClick={() => work(`运行 ${gate}`, () => api.runGate(snapshot.manifest.id, gate), refresh)}
              >
                运行
              </button>
            </div>
          );
        })}
      </div>
      <button className="next-stage" onClick={onContinue}>下一步 · 封面 <span>→</span></button>
    </div>
  );
}

function StillReview({
  snapshot,
  reviewed,
  busy,
  onRecord,
}: {
  snapshot: Snapshot;
  reviewed: boolean;
  busy: string;
  onRecord: () => void;
}) {
  const files = snapshot.previews.files;
  const storageKey = React.useMemo(
    () =>
      `openstudio.stills.${snapshot.manifest.id}.${snapshot.manifest.currentRevision}.${shortHash(
        files.map((file) => file.split('/').pop() ?? file).join('|'),
      )}`,
    [files, snapshot.manifest.id, snapshot.manifest.currentRevision],
  );
  const [viewed, setViewed] = React.useState<Set<string>>(() => new Set());
  const [activeIndex, setActiveIndex] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (reviewed) {
      setViewed(new Set(files));
      return;
    }
    try {
      const raw = localStorage.getItem(storageKey);
      const stored = raw ? (JSON.parse(raw) as unknown) : [];
      setViewed(
        new Set(
          Array.isArray(stored)
            ? stored.filter((value): value is string => typeof value === 'string' && files.includes(value))
            : [],
        ),
      );
    } catch {
      setViewed(new Set());
    }
  }, [files, reviewed, storageKey]);
  React.useEffect(() => {
    if (reviewed) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify([...viewed]));
    } catch {
      // Review progress is local convenience; the recorded G4 review is authoritative.
    }
  }, [reviewed, storageKey, viewed]);
  const viewedCount = files.reduce((count, file) => count + (viewed.has(file) ? 1 : 0), 0);
  const allViewed = files.length > 0 && viewedCount === files.length;
  const firstUnseen = files.findIndex((file) => !viewed.has(file));
  const open = (index: number) => {
    if (index < 0 || index >= files.length) return;
    setActiveIndex(index);
    setViewed((current) => new Set([...current, files[index]!]));
  };
  const move = (delta: number) => {
    if (activeIndex === null) return;
    open(activeIndex + delta);
  };
  React.useEffect(() => {
    if (activeIndex === null) return;
    const handle = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        move(1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        move(-1);
      } else if (event.key === 'Escape') {
        setActiveIndex(null);
      }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [activeIndex, files]);
  const activeFile = activeIndex === null ? null : files[activeIndex] ?? null;
  const activeTime = activeFile ? stillTime(activeFile) : 0;
  const activeShot = snapshot.timeline.shots.find(
    (shot) => activeTime >= shot.t0 - 0.001 && activeTime <= shot.t1 + 0.001,
  );
  const progress = files.length ? Math.round((viewedCount / files.length) * 100) : 0;
  return (
    <div className={`still-review ${reviewed ? 'reviewed' : ''}`}>
      <div className="still-head">
        <span className="section-label">HUMAN FRAME REVIEW</span>
        <span className={`chip ${reviewed ? 'good' : allViewed ? 'good' : 'warn'}`}>
          {reviewed ? `G4 已通过 · ${files.length} 帧` : `已看 ${viewedCount} / ${files.length}`}
        </span>
      </div>
      <div className="still-progress" aria-label={`审片进度 ${progress}%`}>
        <span style={{ width: `${reviewed ? 100 : progress}%` }} />
      </div>
      {reviewed ? (
        <div className="still-reviewed-banner">
          <b>复核记录已绑定当前 revision</b>
          <span>G4 通过。只有重新生成静帧或改脚本/时间线，才需要重新逐张看。</span>
        </div>
      ) : (
        <div className="still-help">
          点任意缩略图进入大图；用 ← / → 连续翻片，看完 34 张后记录 G4。
        </div>
      )}
      <div className="still-toolbar">
        <button
          className="ghost tiny"
          disabled={Boolean(busy)}
          onClick={() => open(reviewed ? 0 : firstUnseen >= 0 ? firstUnseen : 0)}
        >
          {reviewed ? '重新查看' : firstUnseen >= 0 ? `从第 ${firstUnseen + 1} 张继续` : '查看第一张'}
        </button>
        <span className="mono">当前 revision · {snapshot.manifest.currentRevision.slice(0, 8)}</span>
      </div>
      <div className="still-grid">
        {files.map((file, index) => {
          const seen = reviewed || viewed.has(file);
          return (
            <button
              key={file}
              className={`still-thumb ${seen ? 'seen' : ''} ${activeIndex === index ? 'active' : ''}`}
              onClick={() => open(index)}
              title={`第 ${index + 1} 张 · ${fmtTime(stillTime(file))}`}
            >
              <img
                src={projectMedia(snapshot, file)}
                alt={`预览静帧 ${index + 1}`}
                style={{ aspectRatio: `${snapshot.timeline.width} / ${snapshot.timeline.height}` }}
              />
              <span className="still-index">{String(index + 1).padStart(2, '0')}</span>
              {seen ? <span className="still-seen">✓</span> : null}
            </button>
          );
        })}
      </div>
      <button
        className={allViewed && !reviewed ? 'primary' : 'ghost'}
        disabled={Boolean(busy) || reviewed || !allViewed}
        onClick={onRecord}
      >
        {reviewed
          ? `G4 已通过 · ${files.length} 帧复核绑定`
          : allViewed
            ? `我已逐张看过这些帧 · 记录 G4`
            : `还需看 ${files.length - viewedCount} 帧`}
      </button>
      {activeFile && activeIndex !== null ? (
        <div className="still-lightbox" onClick={() => setActiveIndex(null)}>
          <div className="still-lightbox-body" onClick={(event) => event.stopPropagation()}>
            <div className="still-lightbox-head">
              <div>
                <span className="section-label">FRAME REVIEW</span>
                <b>
                  {String(activeIndex + 1).padStart(2, '0')} / {String(files.length).padStart(2, '0')}
                </b>
              </div>
              <div className="still-lightbox-actions">
                <a className="button ghost tiny" href={projectMedia(snapshot, activeFile)} target="_blank" rel="noreferrer">
                  打开原图
                </a>
                <button className="ghost tiny" onClick={() => setActiveIndex(null)}>关闭</button>
              </div>
            </div>
            <div className="still-lightbox-image">
              <img src={projectMedia(snapshot, activeFile)} alt={`预览静帧 ${activeIndex + 1}`} />
            </div>
            <div className="still-lightbox-meta">
              <span className="mono">{fmtPreciseTime(activeTime)}</span>
              <span>{activeShot ? `${activeShot.id} · ${activeShot.title}` : '未匹配到镜头'}</span>
              <span className={`chip ${viewed.has(activeFile) || reviewed ? 'good' : 'warn'}`}>
                {viewed.has(activeFile) || reviewed ? '已看' : '未看'}
              </span>
            </div>
            <div className="still-lightbox-nav">
              <button className="ghost" disabled={activeIndex <= 0} onClick={() => move(-1)}>
                ← 上一帧
              </button>
              <span className="still-lightbox-hint">← / → 翻片 · Esc 关闭</span>
              <button
                className="ghost"
                disabled={activeIndex >= files.length - 1}
                onClick={() => move(1)}
              >
                下一帧 →
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function CoverPanel({
  snapshot,
  busy,
  work,
  onSnapshot,
  onContinue,
}: {
  snapshot: Snapshot;
  busy: string;
  work: Work;
  onSnapshot: (value: Snapshot) => void;
  onContinue: () => void;
}) {
  const [main, setMain] = React.useState(snapshot.covers.selection?.main ?? '');
  const [byPlatform, setByPlatform] = React.useState<Record<string, string>>(snapshot.covers.selection?.byPlatform ?? {});
  const [statement, setStatement] = React.useState('我已完整看片并听完声音，选定这一版封面，同意把成片与封面作为盲预测和发布包输入。');
  const [editingSelection, setEditingSelection] = React.useState(false);
  const [justConfirmed, setJustConfirmed] = React.useState(false);
  const confirmationRef = React.useRef<HTMLDivElement>(null);
  const recommendable = React.useMemo(
    () =>
      snapshot.covers.variants.filter(
        (variant) =>
          variant.checks?.passed &&
          variant.projectRevision === snapshot.manifest.currentRevision &&
          variant.renderHash === snapshot.render?.outputHash,
      ),
    [snapshot.covers.variants, snapshot.manifest.currentRevision, snapshot.render?.outputHash],
  );
  const recommendation = React.useMemo(
    () =>
      COVER_RECOMMENDATION_ORDER
        .map((platform) => recommendable.find((variant) => variant.platform === platform))
        .find(Boolean),
    [recommendable],
  );
  React.useEffect(() => {
    if (snapshot.covers.selection) {
      setMain(snapshot.covers.selection.main);
      setByPlatform(snapshot.covers.selection.byPlatform);
    }
  }, [snapshot.covers.selection?.boundCoverHash]);
  React.useEffect(() => {
    if (!snapshot.covers.variants.length) return;
    if (!snapshot.covers.variants.some((variant) => variant.id === main)) {
      setMain(snapshot.covers.selection?.main ?? recommendation?.id ?? snapshot.covers.variants[0]!.id);
    }
  }, [snapshot.covers.variants, snapshot.covers.selection?.main, recommendation?.id, main]);
  React.useEffect(() => {
    if (snapshot.covers.selection || !recommendable.length) return;
    setByPlatform((current) => {
      if (Object.keys(current).length) return current;
      const next: Record<string, string> = {};
      for (const platform of COVER_RECOMMENDATION_ORDER) {
        const variant = recommendable.find((item) => item.platform === platform);
        if (variant) next[platform] = variant.id;
      }
      return next;
    });
  }, [snapshot.covers.selection, recommendable]);
  const editor = snapshot.covers.variants.find((variant) => variant.id === main) ?? snapshot.covers.variants[0];
  const [coverTitle, setCoverTitle] = React.useState(editor?.title ?? snapshot.manifest.title);
  const [coverSubtitle, setCoverSubtitle] = React.useState(editor?.subtitle ?? '');
  const [coverLook, setCoverLook] = React.useState(editor?.lookId ?? 'paper-editorial');
  const [coverEvidence, setCoverEvidence] = React.useState(editor?.evidence ?? '');
  const [coverAt, setCoverAt] = React.useState(
    editor?.source?.kind === 'frame' ? editor.source.at : 0,
  );
  React.useEffect(() => {
    if (!editor) return;
    setCoverTitle(editor.title);
    setCoverSubtitle(editor.subtitle ?? '');
    setCoverLook(editor.lookId);
    setCoverEvidence(editor.evidence ?? '');
    setCoverAt(editor.source?.kind === 'frame' ? editor.source.at : 0);
  }, [editor?.id, editor?.hash]);
  const stale = (variant: CoverVariant) =>
    variant.projectRevision !== snapshot.manifest.currentRevision ||
    variant.renderHash !== snapshot.render?.outputHash;
  const selection = snapshot.covers.selection;
  const mainVariant = selection
    ? snapshot.covers.variants.find((variant) => variant.id === selection.main)
    : undefined;
  const platformVariantIds = new Set(selection ? Object.values(selection.byPlatform) : []);
  const latestG7 = gateLatest(snapshot, 'G7');
  const latestG8 = gateLatest(snapshot, 'G8');
  const g7Current = Boolean(latestG7 && latestG7.revision === snapshot.manifest.currentRevision);
  const g7Pass = Boolean(g7Current && latestG7?.status === 'pass');
  const selectionCurrent = Boolean(
    selection &&
      selection.boundRevision === snapshot.manifest.currentRevision &&
      selection.boundRenderHash === snapshot.render?.outputHash,
  );
  const confirmed = Boolean(selectionCurrent && g7Pass);
  const g8Current = Boolean(latestG8 && latestG8.revision === snapshot.manifest.currentRevision);
  const activeSignoff = [...snapshot.signoffs]
    .reverse()
    .find(
      (signoff) =>
        signoff.boundRevision === snapshot.manifest.currentRevision &&
        Boolean(snapshot.render?.outputHash) &&
        signoff.boundHashes.includes(snapshot.render!.outputHash) &&
        (!selection || signoff.boundHashes.includes(selection.boundCoverHash)),
    );
  const signed = Boolean(activeSignoff && g8Current && latestG8?.status === 'pass');
  React.useEffect(() => {
    if (!confirmed) return;
    setJustConfirmed(true);
    const timer = window.setTimeout(() => setJustConfirmed(false), 4500);
    return () => window.clearTimeout(timer);
  }, [confirmed, selection?.boundCoverHash]);
  React.useEffect(() => {
    if (confirmed) setEditingSelection(false);
  }, [confirmed, selection?.boundCoverHash]);
  const generate = () => {
    if (
      selection &&
      !window.confirm('重新生成会清空当前封面选择，并使 G7 / G8、盲预测和发布包失效。继续？')
    ) {
      return;
    }
    void work('生成封面候选', () => api.generateCovers(snapshot.manifest.id), refresh);
  };
  const refresh = () =>
    work('读取封面', () => api.getProject(snapshot.manifest.id), (next) => onSnapshot(next));
  const update = async () => {
    if (!editor) return;
    await work(
      '重排封面',
      () =>
        api.updateCover(snapshot.manifest.id, editor.id, {
          title: coverTitle,
          subtitle: coverSubtitle,
          lookId: coverLook,
          evidence: coverEvidence,
          ...(coverAt > 0 ? { at: coverAt } : {}),
        }),
      async () => {
        const next = await api.getProject(snapshot.manifest.id);
        onSnapshot(next);
      },
    );
  };
  const pick = (variant: CoverVariant) => {
    setMain(variant.id);
    setByPlatform((current) => ({ ...current, [variant.platform]: variant.id }));
  };
  const confirmSelection = () =>
    work(
      '锁定封面并运行 G7',
      async () => {
        await api.selectCover(
          snapshot.manifest.id,
          main,
          Object.fromEntries(Object.entries(byPlatform).filter(([, value]) => value)),
        );
        await api.runGate(snapshot.manifest.id, 'G7');
        return api.getProject(snapshot.manifest.id);
      },
      (next) => {
        onSnapshot(next);
        setEditingSelection(false);
        window.setTimeout(() => {
          confirmationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      },
    );
  return (
    <div className="panel-body">
      {justConfirmed ? (
        <div className="cover-confirmed-flash">
          <span>✓</span>
          <b>封面已确认，G7 已通过</b>
          <small>主封面与平台变体已绑定当前成片</small>
        </div>
      ) : null}
      <div className="cover-hero">
        <div>
          <span className="section-label">POST-RENDER NODE</span>
          <h3>封面不是附件。</h3>
          <p>一个真实锚点、一句能举证的判断、最多两行主句。纸白、暗场、真实帧、杂志索引和竖屏方法卡是五套骨架，标题永远由 HTML/CSS 确定性排版。</p>
          {recommendation ? (
            <span className="chip good">
              机器推荐起点：{PLATFORM_LABEL[recommendation.platform]} · {recommendation.id}
            </span>
          ) : null}
        </div>
        <div className="cover-hero-action">
          <button className="primary" disabled={Boolean(busy)} onClick={() => void generate()}>
            {snapshot.covers.variants.length ? '重新生成' : '生成 6 个候选'}
          </button>
          {snapshot.covers.variants.length ? (
            <small>重新生成会清空封面选择，并使 G7 / G8、盲预测和发布包失效。</small>
          ) : null}
        </div>
      </div>
      <div
        ref={confirmationRef}
        className={`cover-confirmation ${confirmed ? 'confirmed' : selectionCurrent ? 'selected' : 'unconfirmed'}`}
      >
        <div className="cover-confirmation-head">
          <span className="cover-confirmation-icon">{confirmed ? '✓' : selectionCurrent ? '!' : '○'}</span>
          <div className="cover-confirmation-copy">
            <span className="section-label">COVER CONFIRMATION</span>
            <b>{confirmed ? '封面已确认 · G7 通过' : selectionCurrent ? '已选择封面 · 待 G7' : '封面尚未确认'}</b>
            <p>
              {confirmed
                ? '主封面和平台变体已经锁定到当前成片与 revision。盲预测和发布包会使用这一版封面。'
                : selectionCurrent
                  ? '选择已经写入，但 G7 还没有对当前 revision 通过。运行 G7 后才会变成已确认。'
                  : '先在下方选择主封面和平台变体，再点确认；确认前不会进入盲预测和发布包。'}
            </p>
          </div>
          <span className={`chip ${confirmed ? 'good' : selectionCurrent ? 'warn' : 'muted'}`}>
            {confirmed ? '已锁定' : selectionCurrent ? '待过闸' : '未确认'}
          </span>
        </div>
        {selection && mainVariant ? (
          <div className="cover-confirmation-body">
            <img src={projectMedia(snapshot, mainVariant.file)} alt={mainVariant.title} />
            <div className="cover-confirmation-meta">
              <b>{PLATFORM_LABEL[mainVariant.platform]} · {COVER_LOOK_LABEL[mainVariant.lookId] ?? mainVariant.lookId}</b>
              <span>主封面 <code>{mainVariant.id}</code></span>
              <span>{Object.keys(selection.byPlatform).length} 个平台变体已登记</span>
              <span className="mono">coverHash {selection.boundCoverHash.slice(0, 12)}</span>
              <span className="mono">revision {selection.boundRevision.slice(0, 8)}</span>
              <span>确认于 {new Date(selection.approvedAt).toLocaleString()}</span>
            </div>
            <a
              className="button ghost tiny"
              href={coverDownloadUrl(snapshot, mainVariant.file)}
              download={`${mainVariant.platform}-${mainVariant.width}x${mainVariant.height}.png`}
            >
              下载主封面
            </a>
          </div>
        ) : null}
        {selection ? (
          <div className="cover-confirmation-platforms">
            {PLATFORMS.map((platform) => {
              const variantId = selection.byPlatform[platform];
              if (!variantId) return null;
              return (
                <span key={platform}>
                  <b>{PLATFORM_LABEL[platform]}</b>
                  <code>{variantId}</code>
                </span>
              );
            })}
          </div>
        ) : null}
        {confirmed && !editingSelection ? (
          <div className="cover-confirmation-actions">
            <span className="chip good">✓ 当前版本已确认</span>
            <button className="ghost tiny" onClick={() => setEditingSelection(true)}>更改封面选择</button>
            <span className="hint">更改会重新绑定封面，并使 G8、盲预测和发布包失效。</span>
          </div>
        ) : null}
        {editingSelection ? (
          <div className="cover-confirmation-editing">
            <span className="chip warn">编辑中 · 重新确认前不会覆盖已锁定封面</span>
            <button
              className="ghost tiny"
              onClick={() => {
                setEditingSelection(false);
                if (selection) {
                  setMain(selection.main);
                  setByPlatform(selection.byPlatform);
                }
              }}
            >
              取消更改
            </button>
          </div>
        ) : null}
      </div>
      <div className="cover-language-strip">
        <span><b>ANCHOR</b> 一个真实人/物/帧/作品</span>
        <span><b>MAIN</b> 两行以内，先给判断</span>
        <span><b>SERIES</b> 固定作者锁与骨架</span>
        <span><b>120PX</b> 缩略先能读，再谈细节</span>
      </div>
      <div className="cover-grid">
        {snapshot.covers.variants.map((variant) => {
          const isMain = selection?.main === variant.id;
          const isPlatformVariant = platformVariantIds.has(variant.id);
          return (
            <button
              key={variant.id}
              className={`cover-card ${main === variant.id ? 'selected' : ''} ${isMain ? 'is-main-cover' : ''} ${isPlatformVariant ? 'is-platform-cover' : ''}`}
              onClick={() => pick(variant)}
            >
              <img src={projectMedia(snapshot, variant.file)} alt={variant.title} />
              {recommendation?.id === variant.id ? <span className="cover-recommendation">建议</span> : null}
              {isMain ? <span className="cover-role main">主封面</span> : isPlatformVariant ? <span className="cover-role variant">平台变体</span> : null}
              <div className="cover-card-foot">
                <span>{PLATFORM_LABEL[variant.platform]} · {COVER_LOOK_LABEL[variant.lookId] ?? variant.lookId}</span>
                <span className={`chip ${variant.checks?.passed && !stale(variant) ? 'good' : 'bad'}`}>
                  {stale(variant) ? '已过期' : variant.checks?.passed ? '通过' : '阻断'}
                </span>
              </div>
              {variant.checks?.textOverflow ? (
                <span className="cover-warning">文字溢出</span>
              ) : variant.checks?.lintErrors?.length ? (
                <span className="cover-warning">lint 阻断</span>
              ) : variant.checks?.lintWarnings?.length ? (
                <span className="cover-warning">待复核</span>
              ) : null}
            </button>
          );
        })}
      </div>
      {editor ? (
        <div className="cover-workbench">
          <div className="cover-preview-large">
            <img src={projectMedia(snapshot, editor.file)} alt={editor.title} />
            <span className="cover-safe-frame" />
            <span className="cover-feed-size">{PLATFORM_LABEL[editor.platform]} · {editor.width}×{editor.height}</span>
          </div>
          <div className="cover-status-row">
            <span className={`chip ${editor.checks?.passed && !stale(editor) ? 'good' : 'bad'}`}>
              {stale(editor) ? '成片已更新，请重做封面' : editor.checks?.passed ? '封面闸门通过' : '封面闸门阻断'}
            </span>
            <span className="mono">{editor.hash.slice(0, 12)}</span>
          </div>
          {editor.checks?.lintErrors?.length ? (
            <div className="cover-lint bad">
              <b>硬阻断</b>
              <ul>
                {editor.checks.lintErrors.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          ) : null}
          {editor.checks?.lintWarnings?.length ? (
            <div className="cover-lint warn">
              <b>需要人工确认</b>
              <ul>
                {editor.checks.lintWarnings.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          ) : null}
          <label className="field">
            <span>主句（最多两行；用换行控制断句）</span>
            <textarea rows={2} value={coverTitle} onChange={(event) => setCoverTitle(event.target.value)} />
            <small className="cover-field-hint">16:9 单行 ≤14 字；3:4 ≤12 字；9:16 ≤10 字。全张只有一个最大字。</small>
          </label>
          <label className="field">
            <span>副句 / 证据 / 限制</span>
            <textarea rows={3} value={coverSubtitle} onChange={(event) => setCoverSubtitle(event.target.value)} />
          </label>
          <label className="field">
            <span>证据来源（数字、首个、唯一、最、倍等必填）</span>
            <textarea rows={2} value={coverEvidence} onChange={(event) => setCoverEvidence(event.target.value)} />
          </label>
          <div className="two-fields">
            <label className="field">
              <span>封面板式</span>
              <select value={coverLook} onChange={(event) => setCoverLook(event.target.value)}>
                <option value="paper-editorial">纸白证据卡</option>
                <option value="frame-ledger">真实帧账本</option>
                <option value="ink-verdict">暗场裁决</option>
                <option value="magazine-index">杂志索引</option>
                <option value="yellow-method-card">竖屏方法卡</option>
                <optgroup label="旧版（保存后迁移）">
                  <option value="ai-hook">强钩子（旧）</option>
                  <option value="ai-paper">轻纸知识卡（旧）</option>
                  <option value="ai-contrast">对比卡（旧）</option>
                  <option value="ai-cinema">电影感（旧）</option>
                  <option value="signal">Signal（旧）</option>
                  <option value="editorial">Editorial（旧）</option>
                  <option value="paper">Paper（旧）</option>
                  <option value="cinema">Cinema（旧）</option>
                </optgroup>
              </select>
            </label>
            <label className="field">
              <span>基准帧秒数</span>
              <input
                type="number"
                min={0}
                max={snapshot.timeline.duration}
                step={0.1}
                placeholder={String(editor.source?.kind === 'frame' ? editor.source.at.toFixed(2) : '')}
                value={coverAt || ''}
                onChange={(event) => setCoverAt(Number(event.target.value))}
              />
            </label>
          </div>
          <div className="frame-presets">
            {[0.15, 0.3, 0.45, 0.6, 0.75].map((ratio) => (
              <button key={ratio} className="ghost tiny" onClick={() => setCoverAt(Number((snapshot.timeline.duration * ratio).toFixed(2)))}>
                {Math.round(ratio * 100)}% · {fmtTime(snapshot.timeline.duration * ratio)}
              </button>
            ))}
          </div>
          <button className="primary" disabled={Boolean(busy)} onClick={() => void update()}>
            重新生成这一版封面
          </button>
        </div>
      ) : null}
      {snapshot.covers.variants.length ? (
        <>
          {!confirmed || editingSelection ? (
            <>
              <div className="cover-platforms">
                {PLATFORMS.map((platform) => (
                  <label key={platform}>
                    <span>{PLATFORM_LABEL[platform]}</span>
                    <select
                      value={byPlatform[platform] ?? ''}
                      onChange={(event) => setByPlatform((current) => ({ ...current, [platform]: event.target.value }))}
                    >
                      <option value="">沿用主封面</option>
                      {snapshot.covers.variants
                        .filter((variant) => variant.platform === platform || (variant.checks?.passed && !stale(variant)))
                        .sort((left, right) => Number(right.platform === platform) - Number(left.platform === platform))
                        .map((variant) => (
                          <option key={variant.id} value={variant.id} disabled={stale(variant) || !variant.checks?.passed}>
                            {COVER_LOOK_LABEL[variant.lookId] ?? variant.lookId} · {variant.width}×{variant.height}
                            {variant.platform !== platform ? ` · 跨平台(${PLATFORM_LABEL[variant.platform]})` : ''}
                            {stale(variant) ? ' · 已过期' : ''}
                          </option>
                        ))}
                    </select>
                  </label>
                ))}
              </div>
              <button
                className="primary"
                disabled={Boolean(busy) || !main || !editor || stale(editor) || !editor.checks?.passed}
                onClick={() => void confirmSelection()}
              >
                {editingSelection ? '重新确认主封面与平台变体' : '确认主封面与平台变体'}
              </button>
            </>
          ) : null}
          {selection && confirmed && !editingSelection ? (
            signed ? (
              <div className="cover-g8-confirmed">
                <div>
                  <span className="section-label">OWNER SIGN-OFF</span>
                  <b>G8 已签位 · 成片与封面已锁定</b>
                  <p>
                    签位 {activeSignoff?.id.slice(0, 8)} ·{' '}
                    {activeSignoff ? new Date(activeSignoff.at).toLocaleString() : ''}
                  </p>
                </div>
                <span className="chip good">已签位</span>
              </div>
            ) : (
              <>
                <div className="divider" />
                <label className="field">
                  <span>Owner 终审声明（绑定成片 + 封面）</span>
                  <textarea rows={3} value={statement} onChange={(event) => setStatement(event.target.value)} />
                </label>
                <button
                  className="primary"
                  disabled={Boolean(busy)}
                  onClick={() =>
                    work(
                      '记录 Owner 终审并运行 G8',
                      async () => {
                        await api.signoff(snapshot.manifest.id, 'G8', statement);
                        await api.runGate(snapshot.manifest.id, 'G8');
                        return api.getProject(snapshot.manifest.id);
                      },
                      (next) => onSnapshot(next),
                    )
                  }
                >
                  签字锁定成片与封面
                </button>
              </>
            )
          ) : null}
        </>
      ) : (
        <div className="empty-note">先完成终渲，再生成封面。OpenFilm 的单帧封面子工程与安全区检查在这里扮演独立闸门。</div>
      )}
      <button className="next-stage" onClick={onContinue}>下一步 · 盲预测 <span>→</span></button>
    </div>
  );
}

function PredictPanel({
  snapshot,
  busy,
  work,
  onSnapshot,
  onContinue,
}: {
  snapshot: Snapshot;
  busy: string;
  work: Work;
  onSnapshot: (value: Snapshot) => void;
  onContinue: () => void;
}) {
  const dimensions = [
    { key: 'ER', label: '情感共鸣', hint: '能否点名观众不愿承认的自我识别' },
    { key: 'SR', label: '社会共振', hint: '是否命名一个结构性模式' },
    { key: 'HP', label: '钩子强度', hint: '前 3 秒是否逼人继续看' },
    { key: 'QL', label: '金句密度', hint: '能否脱离视频独立传播' },
    { key: 'NA', label: '叙事性', hint: '铺垫、升级、收束是否成立' },
    { key: 'AB', label: '受众广度', hint: '议题的潜在人群范围' },
    { key: 'SAT', label: '讽刺深度', hint: '真诚直陈给 3 即可' },
  ] as const;
  const buckets = ['<100', '100-1k', '1k-10k', '10k-100k', '>100k'];
  const [rubric, setRubric] = React.useState<'v0' | 'v2'>('v0');
  const [scores, setScores] = React.useState<Record<string, number>>({
    ER: 3,
    SR: 3,
    HP: 3,
    QL: 3,
    NA: 3,
    AB: 3,
    SAT: 3,
  });
  const [bucket, setBucket] = React.useState('100-1k');
  const [probabilities, setProbabilities] = React.useState([30, 40, 20, 8, 2]);
  const [reason, setReason] = React.useState('');
  const weighted =
    rubric === 'v2'
      ? (scores.ER! * 1.5 +
          scores.SR! * 1.5 +
          scores.HP! * 1.5 +
          scores.QL! +
          scores.NA! +
          scores.AB! +
          scores.SAT!) /
        8.5 *
        2
      : ((scores.ER! + scores.HP! + scores.QL! + scores.NA! + scores.AB! + scores.SR! + scores.SAT!) / 7) *
        2;
  const probabilitySum = probabilities.reduce((sum, value) => sum + Number(value || 0), 0);
  const refresh = () =>
    work('读取内容闭环', () => api.getProject(snapshot.manifest.id), (next) => onSnapshot(next));
  const submit = () => {
    if (probabilitySum !== 100) {
      throw new Error('五个 bucket 的概率必须合计 100%');
    }
    return work(
      '冻结盲预测',
      () =>
        api.predict(snapshot.manifest.id, {
          rubricVersion: rubric,
          confidence: 'cold-start',
          prediction: {
            schema: 'openstudio.cheat-prediction/1',
            dimensions: scores,
            weights:
              rubric === 'v2'
                ? { ER: 1.5, SR: 1.5, HP: 1.5, QL: 1, NA: 1, AB: 1, SAT: 1 }
                : { ER: 1, SR: 1, HP: 1, QL: 1, NA: 1, AB: 1, SAT: 1 },
            composite: Number(weighted.toFixed(2)),
            bucket,
            probabilities: Object.fromEntries(buckets.map((name, index) => [name, probabilities[index]])),
            reason,
            anchorNote: 'cold-start：校准池不足，锚点对比 N/A。',
            dataState: 'blind',
          },
        }),
      refresh,
    );
  };
  const prediction = snapshot.content.prediction;
  const predictionStale = Boolean(
    prediction &&
      (prediction.videoHash !== snapshot.render?.outputHash ||
        prediction.coverHash !== snapshot.covers.selection?.boundCoverHash ||
        prediction.scriptHash !== snapshot.manifest.frozen.scriptHash ||
        prediction.titleHash !== snapshot.manifest.frozen.titleHash),
  );
  return (
    <div className="panel-body">
      <div className="callout">
        <b>先打分，再押注。</b> 默认用 cheat-on-content 的 cold-start v0 等权公式；有 5 篇实绩后再升级 rubric。预测段写入后不可变。
      </div>
      <label className="field">
        <span>Rubric</span>
        <select value={rubric} onChange={(event) => setRubric(event.target.value as 'v0' | 'v2')}>
          <option value="v0">v0 · cold-start 等权</option>
          <option value="v2">v2 · 观点视频参考权重</option>
        </select>
      </label>
      <div className="rubric-grid">
        {dimensions.map((dimension) => (
          <label className="rubric-row" key={dimension.key}>
            <span><b>{dimension.key}</b> {dimension.label}<small>{dimension.hint}</small></span>
            <input
              type="range"
              min={0}
              max={5}
              step={1}
              value={scores[dimension.key]}
              onChange={(event) => setScores((current) => ({ ...current, [dimension.key]: Number(event.target.value) }))}
            />
            <code>{scores[dimension.key]}</code>
          </label>
        ))}
      </div>
      <div className="composite-line">
        <span>COMPOSITE</span>
        <b>{weighted.toFixed(2)}</b>
        <span>/ 10</span>
      </div>
      <label className="field">
        <span>Headline bucket（第 1 篇）</span>
        <select value={bucket} onChange={(event) => setBucket(event.target.value)}>
          {buckets.map((name) => <option key={name} value={name}>{name} 播放</option>)}
        </select>
      </label>
      <div className="bucket-probs">
        {buckets.map((name, index) => (
          <label key={name}>
            <span>{name}</span>
            <input
              type="number"
              min={0}
              max={100}
              value={probabilities[index]}
              onChange={(event) =>
                setProbabilities((current) =>
                  current.map((value, at) => (at === index ? Number(event.target.value) : value)),
                )
              }
            />
            <small>%</small>
          </label>
        ))}
        <div className={`prob-sum ${probabilitySum === 100 ? 'good' : 'bad'}`}>合计 {probabilitySum}%</div>
      </div>
      <label className="field">
        <span>一句话 reason</span>
        <textarea
          rows={5}
          value={reason}
          placeholder="写下这一版真正押注的判断：驱动因素、最强反例和中枢。"
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      <button
        className="primary"
        disabled={
          Boolean(busy) ||
          probabilitySum !== 100 ||
          !reason.trim() ||
          Boolean(prediction && !predictionStale)
        }
        onClick={() => void submit()}
      >
        {prediction && !predictionStale ? '当前版本已锁定' : '锁定盲预测'}
      </button>
      {prediction ? (
        <div className="prediction-card">
          <span className={`chip ${predictionStale ? 'bad' : 'good'}`}>
            {predictionStale ? '已失效 · 需重做' : '已锁定'} · {prediction.id.slice(0, 8)}
          </span>
          <div className="hash-grid">
            <span>VIDEO</span><code>{prediction.videoHash?.slice(0, 16)}</code>
            <span>COVER</span><code>{prediction.coverHash?.slice(0, 16)}</code>
            <span>TITLE</span><code>{prediction.titleHash?.slice(0, 16)}</code>
          </div>
          <small>{prediction.immutableAt}</small>
          {predictionStale ? (
            <small>脚本、成片、标题或封面已变更。旧预测保留不可变，但不能再进入发布包；请在当前版本上重新锁定。</small>
          ) : null}
        </div>
      ) : null}
      <button className="next-stage" onClick={onContinue}>下一步 · 发布包 <span>→</span></button>
    </div>
  );
}

function PublishPanel({
  snapshot,
  busy,
  work,
  onSnapshot,
  onOpenProject,
}: {
  snapshot: Snapshot;
  busy: string;
  work: Work;
  onSnapshot: (value: Snapshot) => void;
  onOpenProject: (projectId: string) => void;
}) {
  const [platforms, setPlatforms] = React.useState<Platform[]>(PLATFORMS);
  const [publishPlatform, setPublishPlatform] = React.useState<Platform>('douyin');
  const [publishUrl, setPublishUrl] = React.useState('');
  const [preflight, setPreflight] = React.useState<PreflightReport | null>(null);
  const [preflightError, setPreflightError] = React.useState('');
  const [matrix, setMatrix] = React.useState<PlatformMatrixReport | null>(null);
  const [matrixError, setMatrixError] = React.useState('');
  const [familyPackage, setFamilyPackage] = React.useState<{
    path: string;
    manifest: FamilyPublishPackage;
  } | null>(null);
  const [familyError, setFamilyError] = React.useState('');
  const prediction = snapshot.content.prediction;
  const predictionStale = Boolean(
    prediction &&
      (prediction.videoHash !== snapshot.render?.outputHash ||
        prediction.coverHash !== snapshot.covers.selection?.boundCoverHash ||
        prediction.scriptHash !== snapshot.manifest.frozen.scriptHash ||
        prediction.titleHash !== snapshot.manifest.frozen.titleHash),
  );
  const signed = snapshot.signoffs.some(
    (signoff) =>
      signoff.boundRevision === snapshot.manifest.currentRevision &&
      Boolean(snapshot.render?.outputHash) &&
      signoff.boundHashes.includes(snapshot.render!.outputHash) &&
      (!snapshot.covers.selection || signoff.boundHashes.includes(snapshot.covers.selection.boundCoverHash)),
  );
  const packageBlocked = !snapshot.render?.outputHash || !snapshot.covers.selection || !prediction || predictionStale || !signed;
  const refresh = () =>
    work('读取发布包', () => api.getProject(snapshot.manifest.id), (next) => onSnapshot(next));
  const loadPreflight = React.useCallback(async () => {
    setPreflightError('');
    try {
      setPreflight(await api.preflight(snapshot.manifest.id));
    } catch (reason) {
      setPreflightError(errorMessage(reason));
    }
  }, [snapshot.manifest.id]);
  const loadMatrix = React.useCallback(async () => {
    setMatrixError('');
    try {
      setMatrix(await api.platformMatrix(snapshot.manifest.id));
    } catch (reason) {
      setMatrixError(errorMessage(reason));
    }
  }, [snapshot.manifest.id]);
  const loadFamilyPackage = React.useCallback(async () => {
    setFamilyError('');
    try {
      const result = await api.platformPackage(snapshot.manifest.id);
      setFamilyPackage(result.package);
    } catch (reason) {
      setFamilyError(errorMessage(reason));
    }
  }, [snapshot.manifest.id]);
  React.useEffect(() => {
    void loadPreflight();
    void loadMatrix();
    void loadFamilyPackage();
  }, [
    loadPreflight,
    loadMatrix,
    loadFamilyPackage,
    snapshot.manifest.currentRevision,
    snapshot.render?.outputHash,
    snapshot.covers.selection?.boundCoverHash,
    snapshot.content.prediction?.id,
    snapshot.signoffs.length,
  ]);
  const matrixStatusLabel: Record<string, string> = {
    ready: '可发布',
    review: '需复核',
    'needs-project': '缺工程',
    'needs-render': '待渲染',
    'needs-cover': '待封面',
    'needs-signoff': '待签位',
    'needs-prediction': '待盲预测',
    'needs-gate': '待闸门',
  };
  const createVariant = (aspect: FilmAspect) =>
    work(
      `创建 ${aspect} 派生工程`,
      () =>
        api.createProjectVariant(snapshot.manifest.id, {
          baseRevision: snapshot.manifest.currentRevision,
          aspect,
        }),
      (result) => onOpenProject(result.project.manifest.id),
    );
  const familyBlockedStatuses = new Set([
    'needs-project',
    'needs-render',
    'needs-cover',
    'needs-signoff',
    'needs-prediction',
  ]);
  const familySelected = matrix?.platforms.filter((entry) =>
    platforms.includes(entry.platform),
  ) ?? [];
  const familyBlockedEntries = familySelected.filter((entry) =>
    familyBlockedStatuses.has(entry.status),
  );
  const familyBlocked =
    !matrix || !platforms.length || familyBlockedEntries.length > 0;
  const createFamilyPackage = () =>
    work(
      '生成平台级发布包',
      () => api.createPlatformPackage(snapshot.manifest.id, platforms),
      (result) => {
        setFamilyPackage(result);
        setFamilyError('');
      },
    );
  return (
    <div className="panel-body">
      <div className="callout">
        <b>这里最后一个按钮永远属于你。</b> OpenStudio 只生成本地发布包，不调用平台发布 API。
      </div>
      <div className="platform-matrix-card">
        <div className="still-head">
          <span className="section-label">PLATFORM RELEASE MATRIX</span>
          <span className={`chip ${matrix?.summary.ready === matrix?.summary.platforms ? 'good' : 'warn'}`}>
            {matrix ? `${matrix.summary.ready}/${matrix.summary.platforms} 可发布` : '读取中'}
          </span>
          <button className="ghost tiny" disabled={Boolean(busy)} onClick={() => void loadMatrix()}>
            重查
          </button>
        </div>
        {matrixError ? <div className="bad-text">{matrixError}</div> : null}
        {matrix ? (
          <>
            <small className="platform-matrix-note">
              {matrix.projects.length} 个同族工程 · {matrix.projects.map((project) => project.aspect).join(' / ')}
              {matrix.missingAspects.length
                ? ` · 缺少 ${matrix.missingAspects.join(' / ')}，可按平台推荐创建`
                : ' · 平台推荐画幅齐全'}
            </small>
            <div className="platform-matrix-rows">
              {matrix.platforms.map((entry) => (
                <div className={`platform-matrix-row ${entry.status}`} key={entry.platform}>
                  <b>{PLATFORM_LABEL[entry.platform]}</b>
                  <span className={`chip ${entry.status === 'ready' ? 'good' : entry.status === 'needs-project' ? 'bad' : 'warn'}`}>
                    {matrixStatusLabel[entry.status] ?? entry.status}
                  </span>
                  <div className="matrix-project">
                    <span>{entry.projectTitle ?? '还没有对应画幅工程'}</span>
                    <small>
                      {entry.aspect ?? entry.preferredAspect} · {entry.preset.aspect}
                    </small>
                  </div>
                  <div className="matrix-actions">
                    {entry.variantAction ? (
                      <button
                        className="ghost tiny"
                        disabled={Boolean(busy)}
                        onClick={() => void createVariant(entry.variantAction!.aspect)}
                      >
                        {entry.variantAction.label}
                      </button>
                    ) : null}
                    {entry.projectId && entry.projectId !== snapshot.manifest.id ? (
                      <button className="ghost tiny" onClick={() => onOpenProject(entry.projectId!)}>
                        打开工程
                      </button>
                    ) : null}
                  </div>
                  {entry.issues.slice(0, 2).map((issue) => (
                    <small
                      key={`${entry.platform}-${issue.code}-${issue.detail}`}
                      className={issue.severity === 'error' ? 'bad-text' : issue.severity === 'warning' ? 'warn-text' : ''}
                    >
                      {issue.detail}
                    </small>
                  ))}
                </div>
              ))}
            </div>
            <div className="family-package-action">
              <button
                className="primary"
                disabled={Boolean(busy) || familyBlocked}
                onClick={() => void createFamilyPackage()}
              >
                生成平台级发布包 · {platforms.length} 平台
              </button>
              <small>
                {familyBlockedEntries.length
                  ? `先处理：${familyBlockedEntries
                      .map((entry) => `${PLATFORM_LABEL[entry.platform]}=${matrixStatusLabel[entry.status] ?? entry.status}`)
                      .join(' / ')}`
                  : '每个平台使用各自画幅工程的终片、封面和文案。'}
              </small>
            </div>
          </>
        ) : null}
        {familyError ? <div className="bad-text">{familyError}</div> : null}
      </div>
      {familyPackage ? (
        <div className="package-card family-package-card">
          <div className="still-head">
            <span className="section-label">FAMILY PACKAGE READY</span>
            <span className="chip good">{Object.keys(familyPackage.manifest.platforms).length} 平台</span>
          </div>
          <code>{familyPackage.path}</code>
          <div className="family-platform-chips">
            {Object.values(familyPackage.manifest.platforms).map((entry) => (
              <span className="chip muted" key={entry.platform}>
                {PLATFORM_LABEL[entry.platform as Platform] ?? entry.platform} · {entry.aspect} · {entry.projectTitle}
              </span>
            ))}
          </div>
          <div className="button-row">
            <button className="ghost" onClick={() => void navigator.clipboard?.writeText(familyPackage.path)}>
              复制家族包路径
            </button>
            {window.openstudio?.revealPath ? (
              <button
                className="ghost"
                onClick={() => void window.openstudio?.revealPath?.(familyPackage.path)}
              >
                在 Finder 中显示
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className="preflight-card">
        <div className="still-head">
          <span className="section-label">PREFLIGHT / NO PUBLISH API</span>
          <span className={`chip ${preflight?.readyForPackage ? 'good' : 'warn'}`}>
            {preflight?.readyForPackage ? '可打包' : '有阻断'}
          </span>
          <button className="ghost tiny" disabled={Boolean(busy)} onClick={() => void loadPreflight()}>
            重查
          </button>
        </div>
        {preflightError ? <div className="bad-text">{preflightError}</div> : null}
        {preflight ? (
          <>
            <div className="preflight-gates">
              {GATES.map((gate) => (
                <span key={gate} className={`chip ${preflight.gates[gate] === 'pass' ? 'good' : preflight.gates[gate] === 'fail' ? 'bad' : 'warn'}`}>
                  {gate} · {preflight.gates[gate] === 'not_run' ? '未跑' : preflight.gates[gate]}
                </span>
              ))}
            </div>
            {preflight.blockers.length ? (
              <div className="preflight-blockers">
                {preflight.blockers.map((blocker) => (
                  <div key={blocker.code}>
                    <span className={`chip ${blocker.owner ? 'warn' : 'bad'}`}>{blocker.owner ? 'OWNER' : 'BLOCK'}</span>
                    <span>{blocker.detail}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="preflight-ok">闸门、签位、盲预测和封面绑定均已满足。</div>
            )}
            <div className="preflight-platforms">
              {preflight.platformMatrix.map((entry) => (
                <div className="preflight-platform-row" key={entry.platform}>
                  <b>{PLATFORM_LABEL[entry.platform]}</b>
                  <span className={`chip ${entry.status === 'ready' ? 'good' : 'warn'}`}>
                    {entry.status === 'ready' ? '预设兼容' : entry.status === 'blocked' ? '阻断' : '需处理'}
                  </span>
                  <small>
                    {entry.preset.aspect} · ≤{entry.preset.maxSeconds}s · 标题≤{entry.preset.titleLimit}
                    {entry.issues.length ? ` · ${entry.issues.map((issue) => issue.detail).join(' / ')}` : ''}
                  </small>
                </div>
              ))}
            </div>
          </>
        ) : null}
      </div>
      <div className="platform-checks">
        {PLATFORMS.map((platform) => (
          <label key={platform}>
            <input
              type="checkbox"
              checked={platforms.includes(platform)}
              onChange={(event) =>
                setPlatforms((current) =>
                  event.target.checked ? [...current, platform] : current.filter((item) => item !== platform),
                )
              }
            />
            <span>{PLATFORM_LABEL[platform]}</span>
          </label>
        ))}
      </div>
      <button
        className="primary"
        disabled={Boolean(busy) || !platforms.length || packageBlocked}
        onClick={() => work('生成发布包', () => api.publishPackage(snapshot.manifest.id, platforms), refresh)}
      >
        生成发布包
      </button>
      {packageBlocked ? (
        <div className="empty-note">
          发布包被阻断：{!snapshot.render?.outputHash ? '尚无终片 · ' : ''}
          {!snapshot.covers.selection ? '未选封面 · ' : ''}
          {!prediction ? '未锁定盲预测 · ' : predictionStale ? '盲预测已失效 · ' : ''}
          {!signed ? '缺少当前版本 Owner 签位' : ''}
        </div>
      ) : null}
      {snapshot.content.publishPackage ? (
        <div className="package-card">
          <div className="still-head">
            <span className="section-label">PACKAGE READY</span>
            <span className={`chip ${snapshot.content.publishPackageValid ? 'good' : 'bad'}`}>
              {snapshot.content.publishPackageValid ? '当前有效' : '已过期'}
            </span>
          </div>
          <code>{snapshot.content.publishPackage}</code>
          <div className="button-row">
            {snapshot.render?.status === 'completed' ? <a className="button ghost" href={downloadUrl(snapshot)} target="_blank" rel="noreferrer">下载成片</a> : null}
            <button className="ghost" onClick={() => void navigator.clipboard?.writeText(snapshot.content.publishPackage ?? '')}>复制路径</button>
            {window.openstudio?.revealPath ? (
              <button className="ghost" onClick={() => void window.openstudio?.revealPath?.(snapshot.content.publishPackage ?? '')}>
                在 Finder 中显示
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="empty-note">发布包会包含 MP4、已批准封面、脚本、预测和平台文案。生成前需要 G8 Owner 签位。</div>
      )}
      <div className="final-line">
        <span>最后一步</span>
        <b>由你本人点击平台发布</b>
      </div>
      <div className="divider" />
      <div className="two-fields">
        <label className="field">
          <span>已发布平台</span>
          <select value={publishPlatform} onChange={(event) => setPublishPlatform(event.target.value as Platform)}>
            {PLATFORMS.map((platform) => <option key={platform} value={platform}>{PLATFORM_LABEL[platform]}</option>)}
          </select>
        </label>
        <label className="field">
          <span>发布链接</span>
          <input value={publishUrl} onChange={(event) => setPublishUrl(event.target.value)} placeholder="https://…" />
        </label>
      </div>
      <button
        className="ghost"
        disabled={Boolean(busy) || !publishUrl.trim()}
        onClick={() =>
          work(
            '登记已发布',
            () => api.recordPublish(snapshot.manifest.id, { platform: publishPlatform, url: publishUrl.trim() }),
            refresh,
          )
        }
      >
        登记发布元数据（开始 T+3 复盘倒计时）
      </button>
      {snapshot.content.retroReminder ? (
        <div className="reminder-card">
          <span className={`chip ${snapshot.content.retroReminder.status === 'complete' ? 'good' : 'warn'}`}>
            {snapshot.content.retroReminder.status === 'complete' ? '复盘已记录' : 'T+3 待复盘'}
          </span>
          <div>
            <b>{snapshot.content.retroReminder.platform}</b>
            <small>到期 {new Date(snapshot.content.retroReminder.dueAt).toLocaleString()}</small>
          </div>
          {snapshot.content.retroReminder.url ? (
            <a href={snapshot.content.retroReminder.url} target="_blank" rel="noreferrer">打开作品</a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const DIAGNOSIS_DIMENSION_LABEL: Record<DiagnosisIssue['dimension'], string> = {
  structure: '结构',
  shot: '镜头',
  rhythm: '节奏',
  sound: '声音',
  emotion: '情绪',
  visual: '画面',
  copy: '文案',
};

const DIAGNOSIS_SEVERITY_LABEL: Record<DiagnosisIssue['severity'], string> = {
  critical: '必须重做',
  major: '第一轮修',
  minor: '打磨项',
};

function diagnosisShot(report: DiagnosisReport, issue: DiagnosisIssue) {
  return issue.shotId ? report.shots.find((shot) => shot.id === issue.shotId) ?? null : null;
}

function diagnosisIssueImage(report: DiagnosisReport, issue: DiagnosisIssue) {
  const shot = diagnosisShot(report, issue);
  return (
    shot?.keyframes.find((keyframe) => keyframe.label === 'middle') ??
    shot?.keyframes[0] ??
    report.shots[0]?.keyframes.find((keyframe) => keyframe.label === 'middle') ??
    report.shots[0]?.keyframes[0] ??
    null
  );
}

function diagnosisIssueLabel(report: DiagnosisReport, issue: DiagnosisIssue) {
  const shot = diagnosisShot(report, issue);
  return `${fmtTime(issue.start)}–${fmtTime(issue.end)}${shot ? ` · 镜头 ${shot.index + 1}` : ''}`;
}

function DiagnosisPanel({
  snapshot,
  diagnosis,
  error,
  busy,
  work,
  onDiagnosis,
}: {
  snapshot: Snapshot;
  diagnosis: DiagnosisState | null;
  error: string;
  busy: string;
  work: Work;
  onDiagnosis: (value: DiagnosisState) => void;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const source = diagnosis?.source ?? null;
  const report = diagnosis?.report ?? null;
  const firstThree = report
    ? report.firstThree
        .map((id) => report.issues.find((issue) => issue.id === id))
        .filter((issue): issue is DiagnosisIssue => Boolean(issue))
    : [];
  const upload = (file?: File) => {
    if (!file) return;
    void work(
      '上传短片',
      () => api.importDiagnosis(snapshot.manifest.id, file, Boolean(source)),
      (next) => onDiagnosis(next),
    );
  };
  const analyze = () => {
    if (!source) return;
    void work(
      '短片诊断',
      () =>
        api.analyzeDiagnosis(snapshot.manifest.id, {
          useAgent: true,
          formats: ['pdf', 'pptx', 'mp3'],
        }),
      (next) => onDiagnosis(next),
    );
  };
  const regenerate = () => {
    void work(
      '重新导出诊断',
      () => api.exportDiagnosis(snapshot.manifest.id, ['pdf', 'pptx', 'mp3']),
      (next) => onDiagnosis(next),
    );
  };
  return (
    <div className="panel-body diagnosis-panel">
      {error ? <div className="runtime-error">{error}</div> : null}
      <div className="diagnosis-upload-card">
        <div>
          <span className="section-label">SHORT FILM DIAGNOSIS</span>
          <b>{source ? '替换短片或重新诊断' : '上传一条短片'}</b>
          <small>
            支持的镜头/节奏/声音/情绪/文案诊断，输出 PDF、PPT、MP3 三件套。
          </small>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/quicktime,video/webm,video/x-matroska"
          style={{ display: 'none' }}
          onChange={(event) => {
            upload(event.currentTarget.files?.[0]);
            event.currentTarget.value = '';
          }}
        />
        <div className="diagnosis-upload-actions">
          <button className="ghost" disabled={Boolean(busy)} onClick={() => inputRef.current?.click()}>
            {source ? '替换短片' : '选择短片'}
          </button>
          <button
            className="primary"
            disabled={Boolean(busy) || !source}
            onClick={() => analyze()}
          >
            {report ? '重新诊断' : '开始诊断'}
          </button>
        </div>
      </div>
      {source ? (
        <div className="diagnosis-source-card">
          <div>
            <b>{source.originalName}</b>
            <small>
              {source.width}×{source.height} · {source.fps.toFixed(1)}fps · {source.duration.toFixed(1)}s ·{' '}
              {source.hasAudio ? '有音轨' : '无音轨'}
            </small>
          </div>
          <span className="chip muted">SHA {source.sha256.slice(0, 7)}</span>
        </div>
      ) : (
        <small className="agent-hint">先上传短片；诊断会在本地分析，不会上传到外部服务。</small>
      )}
      {report ? (
        <>
          <div className="diagnosis-score-card">
            <div className="diagnosis-score-number">{report.overall.score}</div>
            <div>
              <b>{report.overall.verdict}</b>
              <small>
                {report.shots.length} 镜 · {report.issues.length} 个问题 ·{' '}
                {report.agent.status === 'used' ? '含 AI 语义判断' : '规则诊断'}
              </small>
            </div>
          </div>
          <div className="diagnosis-first-mini">
            <div className="diagnosis-subhead">
              <b>第一轮先改三处</b>
              <small>ROUND 1</small>
            </div>
            {firstThree.map((issue, index) => (
              <div className="diagnosis-first-row" key={issue.id}>
                <span>0{index + 1}</span>
                <div>
                  <b>{issue.title}</b>
                  <small>{diagnosisIssueLabel(report, issue)}</small>
                  <p>{issue.fix}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="diagnosis-export-card">
            <div className="diagnosis-subhead">
              <b>诊断三件套</b>
              <small>{report.exports.status}</small>
            </div>
            <div className="diagnosis-export-links">
              {report.exports.pdf ? (
                <a href={diagnosisMediaUrl(snapshot.manifest.id, report.exports.pdf, true)}>PDF</a>
              ) : null}
              {report.exports.pptx ? (
                <a href={diagnosisMediaUrl(snapshot.manifest.id, report.exports.pptx, true)}>PPT</a>
              ) : null}
              {report.exports.mp3 ? (
                <a href={diagnosisMediaUrl(snapshot.manifest.id, report.exports.mp3, true)}>MP3</a>
              ) : null}
            </div>
            {report.exports.errors.length ? (
              <div className="diagnosis-export-errors">
                {report.exports.errors.slice(0, 3).map((message) => (
                  <small key={message}>{message}</small>
                ))}
              </div>
            ) : null}
            <button className="ghost tiny" disabled={Boolean(busy)} onClick={() => regenerate()}>
              重新导出三件套
            </button>
            <small>三种导出使用同一份 report.json：同一时间点、同一问题、同一修改动作。</small>
          </div>
          <div className="diagnosis-agent-status">
            <span className={`chip ${report.agent.status === 'used' ? 'good' : 'muted'}`}>
              {report.agent.status}
            </span>
            <small>
              {report.agent.status === 'used'
                ? `语义判断：${report.agent.model ?? 'agent'}`
                : report.agent.error ?? '未配置模型时仅输出可测规则诊断'}
            </small>
          </div>
          <div className="diagnosis-agent-status">
            <span
              className={`chip ${
                report.analyzer.asrStatus === 'pass'
                  ? 'good'
                  : report.analyzer.asrStatus === 'fail'
                    ? 'bad'
                    : 'muted'
              }`}
            >
              口播 ASR
            </span>
            <small>
              {report.analyzer.asrStatus === 'pass'
                ? `已转写：${report.analyzer.asr}`
                : report.analyzer.asrError ?? '未检测到可转写音轨；声音电平仍已分析。'}
            </small>
          </div>
        </>
      ) : null}
    </div>
  );
}

function DiagnosisWorkbench({
  snapshot,
  diagnosis,
  error,
}: {
  snapshot: Snapshot;
  diagnosis: DiagnosisState | null;
  error: string;
}) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [dimension, setDimension] = React.useState<'all' | DiagnosisIssue['dimension']>('all');
  const [selectedIssueId, setSelectedIssueId] = React.useState('');
  const source = diagnosis?.source ?? null;
  const report = diagnosis?.report ?? null;
  const issues = report?.issues ?? [];
  const filtered =
    dimension === 'all' ? issues : issues.filter((issue) => issue.dimension === dimension);
  React.useEffect(() => {
    if (!issues.length) {
      setSelectedIssueId('');
      return;
    }
    if (!issues.some((issue) => issue.id === selectedIssueId)) {
      setSelectedIssueId(issues[0]!.id);
    }
  }, [report?.generatedAt]);
  const seek = (time: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(video.duration || report?.source.duration || time, time));
    void video.play().catch(() => undefined);
  };
  if (!source) {
    return (
      <div className="diagnosis-workbench diagnosis-empty">
        <div className="diagnosis-empty-hero">
          <span className="eyebrow">SHORT FILM DIAGNOSIS</span>
          <h2>每一秒，改哪里，怎么改。</h2>
          <p>
            上传一条短片，系统会按镜头、结构、节奏、声音、情绪和文案定位问题，
            给出时间点、具体动作和验收标准，并先告诉你第一轮该改哪三处。
          </p>
          <div className="diagnosis-empty-grid">
            <span><b>01</b> 真实镜头证据</span>
            <span><b>02</b> 第一轮三处</span>
            <span><b>03</b> PDF / PPT / MP3</span>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="diagnosis-workbench">
      {error ? <div className="runtime-error">{error}</div> : null}
      <div className="diagnosis-workbench-head">
        <div>
          <span className="section-label">SHORT FILM DIAGNOSIS</span>
          <h2>{source.originalName}</h2>
          <small>
            {source.width}×{source.height} · {source.fps.toFixed(1)}fps · {source.duration.toFixed(1)}s ·{' '}
            {source.aspect} · {source.hasAudio ? '有音轨' : '无音轨'}
          </small>
        </div>
        {report ? (
          <div className="diagnosis-head-score">
            <b>{report.overall.score}</b>
            <span>{report.overall.verdict}</span>
          </div>
        ) : (
          <span className="chip warn">等待诊断</span>
        )}
      </div>
      <div className="diagnosis-video-card">
        <video
          ref={videoRef}
          src={diagnosisMediaUrl(snapshot.manifest.id, source.file)}
          controls
          preload="metadata"
          playsInline
          poster={
            report?.shots[0]?.keyframes[1]
              ? diagnosisMediaUrl(snapshot.manifest.id, report.shots[0].keyframes[1].file)
              : undefined
          }
        />
        {report ? (
          <>
            <div className="diagnosis-timeline" aria-label="诊断时间线">
              <div className="diagnosis-timeline-shots">
                {report.shots.map((shot) => (
                  <span key={shot.id} style={{ flex: shot.duration }} title={`镜头 ${shot.index + 1}`} />
                ))}
              </div>
              {report.issues.map((issue) => (
                <button
                  key={issue.id}
                  className={`diagnosis-timeline-dot ${issue.severity}`}
                  style={{ left: `${Math.min(99.5, (issue.start / Math.max(0.1, report.source.duration)) * 100)}%` }}
                  title={`${fmtTime(issue.start)} ${issue.title}`}
                  onClick={() => {
                    setSelectedIssueId(issue.id);
                    seek(issue.start);
                  }}
                />
              ))}
            </div>
            <div className="diagnosis-video-legend">
              <span><i className="critical" /> 必须重做</span>
              <span><i className="major" /> 第一轮修</span>
              <span><i className="minor" /> 打磨项</span>
              <span className="diagnosis-legend-note">点时间线圆点跳到对应问题</span>
            </div>
            <div className="diagnosis-agent-status">
              <span
                className={`chip ${
                  report.analyzer.asrStatus === 'pass'
                    ? 'good'
                    : report.analyzer.asrStatus === 'fail'
                      ? 'bad'
                      : 'muted'
                }`}
              >
                口播转写 {report.analyzer.asrStatus === 'pass' ? '已复核' : report.analyzer.asrStatus === 'fail' ? '未完成' : '未运行'}
              </span>
              <small>
                {report.analyzer.asrStatus === 'pass'
                  ? report.transcript
                    ? `识别 ${report.transcript.segments} 段；语速问题已纳入诊断。`
                    : '转写完成；语速问题已纳入诊断。'
                  : report.analyzer.asrError ?? '没有音轨；镜头、节奏、画面和结构诊断不受影响。'}
              </small>
            </div>
          </>
        ) : null}
      </div>
      {report ? (
        <>
          <div className="diagnosis-summary-grid">
            <section className="diagnosis-summary-card">
              <div className="diagnosis-subhead">
                <b>第一轮先改三处</b>
                <small>ROUND 1 / TOP 3</small>
              </div>
              {report.firstThree
                .map((id) => report.issues.find((issue) => issue.id === id))
                .filter((issue): issue is DiagnosisIssue => Boolean(issue))
                .map((issue, index) => (
                  <button
                    key={issue.id}
                    className="diagnosis-first-card"
                    onClick={() => {
                      setSelectedIssueId(issue.id);
                      seek(issue.start);
                    }}
                  >
                    <span>0{index + 1}</span>
                    <div>
                      <b>{issue.title}</b>
                      <small>{diagnosisIssueLabel(report, issue)}</small>
                      <p>{issue.fix}</p>
                    </div>
                  </button>
                ))}
            </section>
            <section className="diagnosis-summary-card">
              <div className="diagnosis-subhead">
                <b>执行顺序</b>
                <small>EXECUTION</small>
              </div>
              {report.executionPlan.map((round) => (
                <div className="diagnosis-round" key={round.round}>
                  <span>ROUND {round.round}</span>
                  <b>{round.title}</b>
                  <p>{round.action}</p>
                  <small>{round.acceptance}</small>
                </div>
              ))}
            </section>
          </div>
          <div className="diagnosis-issue-section">
            <div className="diagnosis-issue-toolbar">
              <div>
                <span className="section-label">FINDINGS</span>
                <b>{filtered.length} 个可执行问题</b>
              </div>
              <div className="diagnosis-filter-row">
                <button className={dimension === 'all' ? 'active' : ''} onClick={() => setDimension('all')}>
                  全部 {issues.length}
                </button>
                {(['structure', 'rhythm', 'sound', 'shot', 'visual', 'copy', 'emotion'] as const)
                  .filter((item) => issues.some((issue) => issue.dimension === item))
                  .map((item) => (
                    <button
                      key={item}
                      className={dimension === item ? 'active' : ''}
                      onClick={() => setDimension(item)}
                    >
                      {DIAGNOSIS_DIMENSION_LABEL[item]} {issues.filter((issue) => issue.dimension === item).length}
                    </button>
                  ))}
              </div>
            </div>
            <div className="diagnosis-issue-grid">
              {filtered.map((issue) => {
                const keyframe = diagnosisIssueImage(report, issue);
                return (
                  <article
                    key={issue.id}
                    className={`diagnosis-issue-card ${issue.severity} ${selectedIssueId === issue.id ? 'selected' : ''}`}
                    onClick={() => {
                      setSelectedIssueId(issue.id);
                      seek(issue.start);
                    }}
                  >
                    <div className="diagnosis-issue-media">
                      {keyframe ? (
                        <img
                          src={diagnosisMediaUrl(snapshot.manifest.id, keyframe.file)}
                          alt=""
                          loading="lazy"
                        />
                      ) : null}
                      <span className={`chip ${issue.severity === 'critical' ? 'bad' : issue.severity === 'major' ? 'warn' : 'muted'}`}>
                        {DIAGNOSIS_SEVERITY_LABEL[issue.severity]}
                      </span>
                    </div>
                    <div className="diagnosis-issue-body">
                      <div className="diagnosis-issue-meta">
                        <span>#{issue.rank}</span>
                        <b>{diagnosisIssueLabel(report, issue)}</b>
                        <small>{DIAGNOSIS_DIMENSION_LABEL[issue.dimension]} · {issue.source === 'agent' ? 'AI' : 'RULE'}</small>
                      </div>
                      <h3>{issue.title}</h3>
                      <div className="diagnosis-issue-block">
                        <small>我看到</small>
                        <p>{issue.evidence}</p>
                      </div>
                      <div className="diagnosis-issue-block">
                        <small>怎么改</small>
                        <p className="diagnosis-fix">{issue.fix}</p>
                      </div>
                      <div className="diagnosis-issue-acceptance">
                        <small>验收</small>
                        <p>{issue.acceptance}</p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
          <div className="diagnosis-evidence-card">
            <div className="diagnosis-subhead">
              <b>诊断联系表</b>
              <a
                href={diagnosisMediaUrl(snapshot.manifest.id, report.evidence.contactSheet)}
                target="_blank"
                rel="noreferrer"
              >
                打开原图
              </a>
            </div>
            <img
              src={diagnosisMediaUrl(snapshot.manifest.id, report.evidence.contactSheet)}
              alt="诊断联系表"
            />
            <small>
              导出状态：{report.exports.status} · 生成于 {new Date(report.generatedAt).toLocaleString()}
            </small>
          </div>
        </>
      ) : (
        <div className="diagnosis-waiting-card">
          <b>视频已上传，等待诊断。</b>
          <small>在右侧点击“开始诊断”。分析会依次跑镜头、画面、声音和文案。</small>
        </div>
      )}
    </div>
  );
}

function AgentPanel({
  snapshot,
  busy,
  work,
  onSnapshot,
  onPreviewCandidate,
  styleRecommendation,
  styleCatalog,
  selectedStylePackId,
  onSelectStylePack,
}: {
  snapshot: Snapshot;
  busy: string;
  work: Work;
  onSnapshot: (value: Snapshot) => void;
  onPreviewCandidate: (candidate: Candidate) => void;
  styleRecommendation: StylePackRecommendation | null;
  styleCatalog: StylePack[];
  selectedStylePackId: string;
  onSelectStylePack: (id: string) => void;
}) {
  const [draft, setDraft] = React.useState(snapshot.script);
  const [open, setOpen] = React.useState(false);
  const [config, setConfig] = React.useState<AgentConfig | null>(null);
  const [runs, setRuns] = React.useState<AgentRun[]>([]);
  const [baseUrl, setBaseUrl] = React.useState('');
  const [model, setModel] = React.useState('');
  const [apiKey, setApiKey] = React.useState('');
  const [instructions, setInstructions] = React.useState('');
  const [resegment, setResegment] = React.useState(false);
  const [showSettings, setShowSettings] = React.useState(false);
  const [ranking, setRanking] = React.useState<TemplateRankingReport | null>(null);
  React.useEffect(() => setDraft(snapshot.script), [snapshot.script]);
  React.useEffect(() => {
    let cancelled = false;
    void Promise.all([
      api.agentConfig(),
      api.agentRuns(snapshot.manifest.id),
    ]).then(([nextConfig, nextRuns]) => {
      if (cancelled) return;
      setConfig(nextConfig);
      setRuns(nextRuns.runs);
      setBaseUrl(nextConfig.baseUrl);
      setModel(nextConfig.model);
      if (!nextConfig.configured) setShowSettings(true);
    }).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [snapshot.manifest.id]);
  React.useEffect(() => {
    let cancelled = false;
    void api
      .templateRecommendations(
        snapshot.manifest.id,
        'auto',
        selectedStylePackId || undefined,
      )
      .then((next) => {
        if (!cancelled) setRanking(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [snapshot.manifest.id, snapshot.manifest.currentRevision, selectedStylePackId]);
  const candidate = snapshot.candidates.find((item) => item.status === 'ready' || item.status === 'conflict');
  const latestRun = runs[0];
  const resegmentBlocked = resegment && (
    snapshot.manifest.locks.shots.length > 0 ||
    Boolean(snapshot.timeline.voice?.src)
  );
  const canGenerate = Boolean(config?.configured) && !resegmentBlocked;
  const saveAgentSettings = () =>
    work(
      '保存 Agent 模型设置',
      () =>
        api.updateAgentConfig({
          baseUrl: baseUrl.trim(),
          model: model.trim(),
          ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        }),
      (next) => {
        setConfig(next);
        setApiKey('');
        setBaseUrl(next.baseUrl);
        setModel(next.model);
        setShowSettings(false);
      },
    );
  const generateStoryboard = () =>
    work(
      'Agent 生成分镜',
      () =>
        api.agentStoryboard(snapshot.manifest.id, {
          baseRevision: snapshot.manifest.currentRevision,
          instructions: instructions.trim() || undefined,
          mode: resegment ? 'resegment' : 'treatment',
          stylePackId: selectedStylePackId || undefined,
          storyboardTemplateId: styleRecommendation?.storyboardTemplate?.id,
        }),
      (result) => {
        onSnapshot(result.snapshot);
        setRuns((current) => [result.run, ...current.filter((run) => run.id !== result.run.id)]);
        setInstructions('');
        setOpen(true);
      },
    );
  return (
    <section className={`agent-panel ${open ? 'open' : ''}`}>
      <button className="agent-head" onClick={() => setOpen((value) => !value)}>
        <span className="agent-orb" />
        <span><b>候选与 Agent 通道</b><small>MCP 接入 · 隔离工作区 · 人工接收</small></span>
        <span className="agent-toggle">{open ? '−' : '+'}</span>
      </button>
      {open ? (
        <div className="agent-body">
          <div className="agent-activity">
            <div><span className="live-dot" /> 当前 revision <code>{snapshot.manifest.currentRevision.slice(0, 10)}</code></div>
            <div>
              <span className={`live-dot ${config?.configured ? '' : 'idle'}`} />
              {config
                ? config.configured
                  ? `${config.model} · ${config.baseUrl}`
                  : '模型未配置'
                : '读取 Agent 配置…'}
            </div>
            <div>
              <span className={`live-dot ${ranking?.eligible.length ? '' : 'idle'}`} />
              {ranking
                ? `模板排序：${ranking.eligible[0]?.name ?? '无可用模板'}${ranking.eligible[0] ? ` · ${ranking.eligible[0].score}` : ''} · ${ranking.eligible.length} 可用 / ${ranking.blocked.length} 阻断`
                : '读取模板排序…'}
            </div>
            {snapshot.reference.structure ? (
              <div>
                <span className="live-dot" />
                参考结构：{snapshot.reference.structure.status} · {(snapshot.reference.structure.summary.meanScore * 100).toFixed(0)}
              </div>
            ) : null}
            <div><span className="live-dot" /> 外部 Agent 通过 MCP 接入；没有签位、定封面和发布权限</div>
            {snapshot.candidates.length ? (
              <div><span className="live-dot" /> {snapshot.candidates.length} 个候选版本</div>
            ) : (
              <div><span className="live-dot" /> 还没有候选镜位</div>
            )}
            {snapshot.operations.slice(0, 4).map((operation) => (
              <div className="agent-op" key={operation.id}>
                <span className={operation.actor.kind === 'agent' ? 'chip warn' : 'chip muted'}>
                  {operation.actor.kind}
                </span>
                <span>{operation.intent}</span>
                <code>{operation.revision.slice(0, 7)}</code>
              </div>
            ))}
          </div>
          <button className="ghost tiny agent-settings-toggle" onClick={() => setShowSettings((value) => !value)}>
            {showSettings ? '收起模型设置' : '模型设置'}
          </button>
          {showSettings ? (
            <div className="agent-settings">
              <label>
                <span>OpenAI-compatible Base URL</span>
                <input
                  value={baseUrl}
                  onChange={(event) => setBaseUrl(event.target.value)}
                  placeholder="http://127.0.0.1:11434/v1"
                />
              </label>
              <label>
                <span>模型</span>
                <input value={model} onChange={(event) => setModel(event.target.value)} placeholder="模型名" />
              </label>
              <label>
                <span>API Key {config?.keyConfigured ? '· 已保存' : '· 可选'}</span>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  placeholder={config?.keyConfigured ? '留空保持现有密钥' : '本地模型可留空'}
                  autoComplete="off"
                />
              </label>
              <button
                className="primary tiny"
                disabled={Boolean(busy) || !baseUrl.trim() || !model.trim()}
                onClick={() => void saveAgentSettings()}
              >
                保存模型设置
              </button>
            </div>
          ) : null}
          <label className="field">
            <span>风格包（可选）</span>
            <select
              value={selectedStylePackId}
              onChange={(event) => onSelectStylePack(event.target.value)}
            >
              <option value="">自动 / 不指定</option>
              {styleRecommendation?.recommendations.length ? (
                <optgroup label="按当前文稿推荐">
                  {styleRecommendation.recommendations.map((item) => (
                    <option key={item.pack.id} value={item.pack.id}>
                      {item.pack.name} · {item.pack.family} · {item.score}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {styleCatalog.length ? (
                <optgroup label="全部风格">
                  {styleCatalog.map((pack) => (
                    <option key={pack.id} value={pack.id}>
                      {pack.name} · {pack.family}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
            <small>
              {styleRecommendation?.storyboardTemplate
                ? `推荐母版：${styleRecommendation.storyboardTemplate.name}。`
                : '风格包会注入模板、配色、运动语法和 avoid 规则。'}
            </small>
          </label>
          <label className="field">
            <span>导演指令（可选）</span>
            <textarea
              rows={3}
              value={instructions}
              onChange={(event) => setInstructions(event.target.value)}
              placeholder="例如：更克制，减少说教，第二镜用证据版式。"
            />
          </label>
          <label className={`agent-option ${resegmentBlocked ? 'blocked' : ''}`}>
            <input
              type="checkbox"
              checked={resegment}
              onChange={(event) => setResegment(event.target.checked)}
            />
            <span>
              <b>允许 Agent 重新分段</b>
              <small>会改变镜头数量与分段；必须逐字覆盖完整口播稿，且有声/锁镜头时不可用。</small>
            </span>
          </label>
          <button className="primary" disabled={Boolean(busy) || !canGenerate} onClick={() => void generateStoryboard()}>
            Agent 生成分镜候选 · 含模板/容量
          </button>
          <small className="agent-hint">
            Agent 会读取模板排序、逐镜容量和参考结构报告；屏幕文案超容量时会先被打回修复。
          </small>
          {config && !config.configured ? (
            <small className="agent-hint">先保存模型设置；Agent 不会回退到假数据。</small>
          ) : null}
          {resegmentBlocked ? (
            <small className="agent-hint">
              当前工程已有锁定镜头或已接配音，重分段被阻断；请先解锁并移除音频后再试。
            </small>
          ) : null}
          {latestRun ? (
            <div className={`agent-run-card ${latestRun.status}`}>
              <div>
                <span className={`chip ${latestRun.status === 'ready' ? 'good' : latestRun.status === 'failed' ? 'bad' : 'warn'}`}>
                  {latestRun.status}
                </span>
                <small>
                  {latestRun.intent === 'native-shot'
                    ? `原生镜头${latestRun.shotId ? ` · ${latestRun.shotId}` : ''}`
                    : latestRun.mode === 'resegment'
                      ? '重分段'
                      : '视觉处理'} · {latestRun.provider.model} · {latestRun.attempts} 次生成
                </small>
              </div>
              <p>{latestRun.error ?? latestRun.message}</p>
              {latestRun.candidateId ? <code>{latestRun.candidateId.slice(0, 12)}</code> : null}
            </div>
          ) : null}
          <details className="agent-manual">
            <summary>手动候选（手改脚本 → 整批候选）</summary>
            <label className="field">
              <span>候选脚本</span>
              <textarea rows={7} value={draft} onChange={(event) => setDraft(event.target.value)} />
            </label>
            <button
              className="ghost"
              disabled={Boolean(busy)}
              onClick={() =>
                work(
                  '创建候选镜位',
                  () => api.createCandidate(snapshot.manifest.id, { baseRevision: snapshot.manifest.currentRevision, script: draft }),
                  () => work('刷新工程', () => api.getProject(snapshot.manifest.id), (next) => onSnapshot(next)),
                )
              }
            >
              手动生成候选
            </button>
          </details>
          {candidate ? (
            <div className="candidate-card">
              <div className="candidate-head">
                <span className="chip warn">candidate {candidate.id.slice(0, 8)}</span>
                <small>{candidate.origin} · base {candidate.baseRevision.slice(0, 10)}</small>
              </div>
              <p>{candidate.diff.join(' · ')}</p>
              <div className="button-row">
                <button className="ghost tiny" onClick={() => onPreviewCandidate(candidate)}>
                  在监看里对比
                </button>
                <button
                  className="primary tiny"
                  disabled={Boolean(busy)}
                  onClick={() =>
                    work(
                      '接收候选',
                      () => api.acceptCandidate(snapshot.manifest.id, candidate.id),
                      (next) => onSnapshot(next),
                    )
                  }
                >
                  按整批接收
                </button>
                <button
                  className="ghost tiny"
                  disabled={Boolean(busy)}
                  onClick={() =>
                    work(
                      '拒绝候选',
                      () => api.rejectCandidate(snapshot.manifest.id, candidate.id),
                      () => work('刷新工程', () => api.getProject(snapshot.manifest.id), (next) => onSnapshot(next)),
                    )
                  }
                >
                  拒绝
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
