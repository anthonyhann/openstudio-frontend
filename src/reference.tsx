import React from 'react';
import {
  api,
  mediaUrl,
  type Candidate,
  type ReferenceShot,
  type ReplicaPlanShot,
  type Snapshot,
} from './api';
import './reference.css';

type Work = <T>(
  label: string,
  task: () => Promise<T>,
  after?: (value: T) => unknown,
) => Promise<T | undefined>;

function projectMedia(snapshot: Snapshot, relative: string) {
  const path = relative
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return mediaUrl(`/api/v1/projects/${encodeURIComponent(snapshot.manifest.id)}/media/${path}`);
}

function timecode(seconds: number) {
  const value = Math.max(0, seconds);
  return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`;
}

function middleFrame(shot: ReferenceShot) {
  return shot.frames[1] ?? shot.frames[0]!;
}

function shotKeyframe(shot: ReferenceShot) {
  return shot.keyframes.find((keyframe) => keyframe.label === 'middle') ?? shot.keyframes[0]!;
}

function mappingFor(plan: Snapshot['reference']['plan'], shotId: string): ReplicaPlanShot | null {
  return plan?.shots.find((shot) => shot.referenceShotIds.includes(shotId)) ?? null;
}

export function ReferencePanel({
  snapshot,
  selectedReferenceId,
  onSelectReference,
  busy,
  work,
  onSnapshot,
}: {
  snapshot: Snapshot;
  selectedReferenceId: string;
  onSelectReference: (id: string) => void;
  busy: string;
  work: Work;
  onSnapshot: (value: Snapshot) => void;
}) {
  const { source, analysis, plan } = snapshot.reference;
  const fidelity = snapshot.reference.fidelity;
  const structure = snapshot.reference.structure;
  React.useEffect(() => {
    if (!snapshot.reference.plan || snapshot.reference.structure) return;
    let cancelled = false;
    void api
      .referenceStructure(snapshot.manifest.id)
      .then(async () => {
        if (cancelled) return;
        onSnapshot(await api.getProject(snapshot.manifest.id));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [
    onSnapshot,
    snapshot.manifest.id,
    snapshot.reference.plan?.createdAt,
    snapshot.reference.structure,
  ]);
  const candidate = snapshot.candidates.find((item) => item.id === plan?.candidateId);
  const selectedShot = analysis?.shots.find((shot) => shot.id === selectedReferenceId) ?? analysis?.shots[0];
  const mapping = selectedShot ? mappingFor(plan, selectedShot.id) : null;
  const mappingStructure = mapping
    ? structure?.shots.find((shot) => shot.targetShotId === mapping.targetShotId) ?? null
    : null;
  const acceptedCurrent = Boolean(
    candidate?.status === 'accepted' &&
      candidate.acceptedRevision === snapshot.manifest.currentRevision,
  );
  const planStale = Boolean(
    plan &&
      plan.projectRevision !== snapshot.manifest.currentRevision &&
      !acceptedCurrent,
  );
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [statement, setStatement] = React.useState(
    '我已逐镜对比参考关键帧与候选帧，确认当前结构、节奏、容量和运动关系可以作为这一版的复刻结果。',
  );
  const report = fidelity.report;
  const reportCurrent = Boolean(
    report && report.projectRevision === snapshot.manifest.currentRevision,
  );
  const signed = Boolean(
    report &&
      fidelity.signoff &&
      report.status === 'pass' &&
      fidelity.signoff.reportId === report.id &&
      report.candidateId === plan?.candidateId &&
      (reportCurrent || acceptedCurrent),
  );
  const canSign = Boolean(report?.status === 'pass' && reportCurrent && !signed && !acceptedCurrent);
  const reportStale = Boolean(report && !reportCurrent && !acceptedCurrent);

  const refresh = async () => {
    onSnapshot(await api.getProject(snapshot.manifest.id));
  };
  const importFile = async (file: File) => {
    await work(
      source ? '替换参考片' : '导入参考片',
      () => api.importReference(snapshot.manifest.id, file, Boolean(source)),
      refresh,
    );
  };
  const analyze = () =>
    work(
      '分析参考片',
      () => api.analyzeReference(snapshot.manifest.id, { force: Boolean(analysis) }),
      refresh,
    );
  const makePlan = () =>
    work(
      plan ? '重新生成复刻候选' : '生成复刻候选',
      () =>
        api.planReference(snapshot.manifest.id, {
          baseRevision: snapshot.manifest.currentRevision,
          force: Boolean(plan),
        }),
      (result) => onSnapshot(result.snapshot),
    );
  const acceptCandidate = (item: Candidate) =>
    work(
      '接收复刻候选',
      () => api.acceptCandidate(snapshot.manifest.id, item.id),
      (next) => onSnapshot(next),
    );
  const rejectCandidate = (item: Candidate) =>
    work(
      '拒绝复刻候选',
      () => api.rejectCandidate(snapshot.manifest.id, item.id),
      refresh,
    );
  const compare = () =>
    work(
      '运行参考保真度对比',
      () => api.compareReference(snapshot.manifest.id),
      refresh,
    );
  const signoff = () =>
    work(
      '参考保真度签字',
      () => api.signoffReference(snapshot.manifest.id, statement),
      refresh,
    );

  return (
    <div className="panel-body reference-panel">
      <div className="ref-source-head">
        <div>
          <span className="section-label">R2 REFERENCE</span>
          <h3>{source ? source.originalName : '还没有参考片'}</h3>
        </div>
        <span className={`chip ${source ? 'good' : 'muted'}`}>{source ? '已导入' : '待导入'}</span>
      </div>
      <div className="button-row">
        <button className="primary" disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}>
          {source ? '替换参考片' : '导入参考片'}
        </button>
        <button className="ghost" disabled={Boolean(busy) || !source} onClick={() => void analyze()}>
          {analysis ? '重新分析' : '开始分析'}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="video/mp4,video/quicktime,video/webm,.m4v,.mkv"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importFile(file);
            event.target.value = '';
          }}
        />
      </div>
      <div className="voice-note">
        9:16 · 最长 180 秒 · 源片只留本机。分析包含切镜、三关键帧、Vision OCR、配色/版式和联系表。
      </div>

      {source ? (
        <div className="ref-meta-grid">
          <span><b>{source.width}×{source.height}</b><small>画幅</small></span>
          <span><b>{source.duration.toFixed(2)}s</b><small>时长</small></span>
          <span><b>{source.fps.toFixed(2)}</b><small>帧率</small></span>
          <span><b>{source.hasAudio ? '有' : '无'}</b><small>音频</small></span>
        </div>
      ) : null}

      {analysis ? (
        <>
          <div className="ref-panel-section">
            <div className="ref-panel-title">
              <span className="section-label">SHOT MAP</span>
              <span className="chip good">{analysis.shots.length} 镜</span>
            </div>
            <select value={selectedShot?.id ?? ''} onChange={(event) => onSelectReference(event.target.value)}>
              {analysis.shots.map((shot) => (
                <option key={shot.id} value={shot.id}>
                  {String(shot.index + 1).padStart(2, '0')} · {shot.t0.toFixed(2)}–{shot.t1.toFixed(2)}s
                </option>
              ))}
            </select>
          </div>
          {selectedShot ? (
            <div className="ref-inspector">
              <div className="ref-inspector-head">
                <span>R{selectedShot.index + 1}</span>
                <span>{selectedShot.duration.toFixed(2)}s</span>
                <span>{middleFrame(selectedShot).textRegions.length} text</span>
                <span>{selectedShot.layout.alignment}</span>
              </div>
              <div className="ref-motion-row">
                <span className="chip muted">{selectedShot.motion.preset}</span>
                <span className="chip muted">{selectedShot.motion.direction}</span>
                <span className="chip muted">
                  {selectedShot.motion.transitionIn} → {selectedShot.motion.transitionOut}
                </span>
                <small>energy {(selectedShot.motion.energy * 100).toFixed(0)}%</small>
              </div>
              <div className="ref-palette">
                {middleFrame(selectedShot).palette.slice(0, 6).map((color) => (
                  <span key={color.hex} style={{ background: color.hex }} title={`${color.hex} ${(color.ratio * 100).toFixed(1)}%`} />
                ))}
              </div>
              <div className="ref-ocr-list">
                {middleFrame(selectedShot).textRegions.length ? (
                  middleFrame(selectedShot).textRegions.map((region) => (
                    <div key={region.id}>
                      <span className={`chip ${region.role === 'headline' ? 'warn' : 'muted'}`}>{region.role}</span>
                      <p>{region.text}</p>
                    </div>
                  ))
                ) : (
                  <div className="ref-empty-line">这一帧没有识别到文字。</div>
                )}
              </div>
              {mapping ? (
                <div className="ref-mapping-card">
                  <div>
                    <span className="section-label">TARGET</span>
                    <b>{mapping.targetShotId}</b>
                  </div>
                  <div>
                    <span className="chip good">{mapping.visual.look}</span>
                    <span className="chip muted">{mapping.visual.layout}</span>
                  </div>
                  <p>
                    原片 {mapping.source.t0.toFixed(2)}–{mapping.source.t1.toFixed(2)}s → 目标{' '}
                    {mapping.target.t0.toFixed(2)}–{mapping.target.t1.toFixed(2)}s
                  </p>
                  <p>
                    motion {mapping.visual.motion.preset} · {mapping.visual.motion.direction} ·{' '}
                    {mapping.visual.motion.transitionIn} → {mapping.visual.motion.transitionOut}
                  </p>
                  {mapping.capacity.overflow ? (
                    <small className="ref-warning">
                      预计需要 {mapping.capacity.estimatedSeconds.toFixed(2)}s，当前只分配 {mapping.target.duration.toFixed(2)}s
                    </small>
                  ) : null}
                  {mappingStructure ? (
                    <div className={`ref-structure-inline ${mappingStructure.structure.status}`}>
                      <span className={`chip ${mappingStructure.structure.status === 'match' ? 'good' : mappingStructure.structure.status === 'conflict' ? 'bad' : 'warn'}`}>
                        {mappingStructure.structure.status}
                      </span>
                      <b>{(mappingStructure.structure.score * 100).toFixed(0)}</b>
                      <small>
                        时长 {(mappingStructure.timing.ratio * 100).toFixed(0)}% · 版式 {mappingStructure.structure.expectedLayout} → {mappingStructure.target.layout}
                      </small>
                      {mappingStructure.issues.slice(0, 2).map((issue) => (
                        <small key={`${issue.code}-${issue.message}`} className={issue.severity === 'error' ? 'bad-text' : 'warn-text'}>
                          {issue.message}
                        </small>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="ref-empty-line">这个镜头还没有进入复刻计划。</div>
              )}
            </div>
          ) : null}
          <div className="ref-actions">
            <button className="primary" disabled={Boolean(busy)} onClick={() => void makePlan()}>
              {plan ? '重新生成复刻候选' : '生成复刻候选'}
            </button>
            <a className="button ghost" href={projectMedia(snapshot, analysis.contactSheet)} target="_blank" rel="noreferrer">
              打开联系表
            </a>
            <a className="button ghost" href={projectMedia(snapshot, analysis.report)} target="_blank" rel="noreferrer">
              打开报告
            </a>
          </div>
          {planStale ? (
            <div className="ref-stale">这个计划绑定的是旧 revision；正文或标题改动后需要重新生成。</div>
          ) : null}
          {plan?.warnings.length ? (
            <div className="ref-warnings">
              <span className="section-label">WARNINGS</span>
              {plan.warnings.map((warning) => <p key={warning}>{warning}</p>)}
            </div>
          ) : null}
          {structure ? (
            <div className="ref-structure-panel">
              <div className="ref-panel-title">
                <span className="section-label">STRUCTURE MATCH</span>
                <span className={`chip ${structure.status === 'pass' ? 'good' : structure.status === 'fail' ? 'bad' : 'warn'}`}>
                  {structure.status}
                </span>
              </div>
              <div className="ref-structure-metrics">
                <span><b>{structure.summary.matched}</b><small>match</small></span>
                <span><b>{structure.summary.review}</b><small>review</small></span>
                <span><b>{structure.summary.conflict}</b><small>conflict</small></span>
                <span><b>{structure.summary.overflowShots}</b><small>overflow</small></span>
                <span><b>{(structure.summary.meanScore * 100).toFixed(0)}</b><small>score</small></span>
              </div>
              {structure.projectRevision !== snapshot.manifest.currentRevision ? (
                <small className="warn-text">结构报告绑定旧 revision；请重新生成复刻候选。</small>
              ) : null}
              {structure.findings.slice(0, 3).map((finding) => (
                <small key={finding}>{finding}</small>
              ))}
            </div>
          ) : null}
          {plan ? (
            <div className="ref-fidelity-panel">
              <div className="ref-panel-title">
                <span className="section-label">REFERENCE FIDELITY</span>
                <span className={`chip ${report?.status === 'pass' ? 'good' : report ? 'bad' : 'muted'}`}>
                  {report ? report.status : 'not run'}
                </span>
              </div>
              <div className="button-row">
                <button className="primary" disabled={Boolean(busy)} onClick={() => void compare()}>
                  {report ? '重新运行机器对比' : '运行机器对比'}
                </button>
                {report ? (
                  <a className="button ghost" href={projectMedia(snapshot, report.comparisonSheet)} target="_blank" rel="noreferrer">
                    打开对比图
                  </a>
                ) : null}
              </div>
              {report ? (
                <>
                  <div className="ref-fidelity-metrics">
                    <span><b>{report.metrics.shotCount}</b><small>target shots</small></span>
                    <span><b>{report.metrics.overflowCount}</b><small>overflow</small></span>
                    <span><b>{report.metrics.meanTextDensityDelta.toFixed(3)}</b><small>text Δ</small></span>
                    <span><b>{report.metrics.meanPaletteDistance.toFixed(3)}</b><small>palette Δ</small></span>
                    <span><b>{report.metrics.meanMotionEnergyDelta.toFixed(3)}</b><small>motion Δ</small></span>
                    <span><b>{(report.metrics.motionPresetMatchRate * 100).toFixed(0)}%</b><small>motion match</small></span>
                  </div>
                  <div className="ref-fidelity-checks">
                    {report.checks.map((item) => (
                      <div key={item.id}>
                        <span className={`chip ${item.status === 'pass' ? 'good' : 'bad'}`}>{item.status}</span>
                        <span>{item.name}</span>
                        <small>{item.detail}</small>
                      </div>
                    ))}
                  </div>
                  {canSign ? (
                    <>
                      <label className="field">
                        <span>Owner 参考验片声明</span>
                        <textarea rows={4} value={statement} onChange={(event) => setStatement(event.target.value)} />
                      </label>
                      <button className="primary" disabled={Boolean(busy) || !statement.trim()} onClick={() => void signoff()}>
                        签字通过参考保真度
                      </button>
                    </>
                  ) : null}
                  {signed && fidelity.signoff ? (
                    <div className="ref-signed">
                      <span className="chip good">Owner 已签字</span>
                      <small>{fidelity.signoff.actorId} · {new Date(fidelity.signoff.at).toLocaleString()}</small>
                      <p>{fidelity.signoff.statement}</p>
                    </div>
                  ) : null}
                  {reportStale ? (
                    <div className="ref-stale">对比证据绑定的是旧 revision；当前工程已变化，请重新运行机器对比。</div>
                  ) : null}
                  {report.status !== 'pass' ? (
                    <div className="ref-stale">机器对比未通过。先修正容量、映射或候选时间线，再重新运行。</div>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}
          {candidate ? (
            <div className="ref-candidate-card">
              <div>
                <span className={`chip ${candidate.status === 'ready' ? 'warn' : candidate.status === 'accepted' ? 'good' : 'muted'}`}>
                  {candidate.status}
                </span>
                <small>candidate {candidate.id.slice(0, 8)}</small>
              </div>
              <p>{candidate.diff.slice(0, 4).join(' · ') || '复刻候选已生成'}</p>
              {candidate.status === 'ready' ? (
                <div className="button-row">
                  <button className="primary" disabled={Boolean(busy) || !signed} onClick={() => void acceptCandidate(candidate)}>
                    接收为当前分镜
                  </button>
                  <button className="ghost" disabled={Boolean(busy)} onClick={() => void rejectCandidate(candidate)}>
                    拒绝
                  </button>
                  {!signed ? <small className="ref-gate-note">需先通过机器对比并由 Owner 签字。</small> : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      ) : source ? (
        <div className="ref-empty-line">源片已就位，等待结构分析。</div>
      ) : null}
    </div>
  );
}

export function ReferenceWorkbench({
  snapshot,
  selectedReferenceId,
  onSelectReference,
}: {
  snapshot: Snapshot;
  selectedReferenceId: string;
  onSelectReference: (id: string) => void;
}) {
  const { source, analysis, plan, fidelity, structure } = snapshot.reference;
  const [mode, setMode] = React.useState<'compare' | 'source' | 'contact' | 'structure' | 'fidelity'>('compare');
  const [showBoxes, setShowBoxes] = React.useState(true);
  const selectedShot = analysis?.shots.find((shot) => shot.id === selectedReferenceId) ?? analysis?.shots[0];
  const mapping = selectedShot ? mappingFor(plan, selectedShot.id) : null;
  const candidate = snapshot.candidates.find((item) => item.id === plan?.candidateId);
  if (!source) {
    return (
      <section className="reference-workbench empty">
        <div className="ref-empty-orb" />
        <span className="eyebrow">REFERENCE / R2</span>
        <h2>把一条参考片，拆成你能改的镜头。</h2>
        <p>在右侧导入 9:16 参考视频。OpenStudio 会检测切镜、抽三帧、识别文字和版式，再按你的口播稿生成候选。</p>
        <span className="ref-empty-foot">源片、关键帧和 OCR 都只留在这台电脑。</span>
      </section>
    );
  }
  if (!analysis) {
    return (
      <section className="reference-workbench waiting">
        <div className="ref-workbench-head">
          <div>
            <span className="section-label">REFERENCE SOURCE</span>
            <h2>{source.originalName}</h2>
          </div>
          <span className="chip warn">等待分析</span>
        </div>
        <div className="ref-source-player">
          <video controls preload="metadata" src={projectMedia(snapshot, source.file)} />
        </div>
        <div className="ref-source-facts">
          <div><b>{source.width}×{source.height}</b><span>9:16</span></div>
          <div><b>{source.duration.toFixed(2)}s</b><span>reference duration</span></div>
          <div><b>{source.hasAudio ? 'A1 present' : 'silent'}</b><span>audio</span></div>
          <div><code>{source.sha256.slice(0, 12)}</code><span>source hash</span></div>
        </div>
      </section>
    );
  }
  if (!selectedShot) {
    return <section className="reference-workbench empty"><h2>没有检测到可用镜头。</h2></section>;
  }
  const frame = middleFrame(selectedShot);
  const middle = shotKeyframe(selectedShot);
  const candidateFrameTime = mapping ? (mapping.target.t0 + mapping.target.t1) / 2 : null;
  const candidateSrc = candidate && candidateFrameTime !== null
    ? `${projectMedia(snapshot, candidate.preview)}&t=${candidateFrameTime.toFixed(3)}&paused=1`
    : '';
  return (
    <section className="reference-workbench">
      <div className="ref-workbench-head">
        <div>
          <span className="section-label">REFERENCE WORKBENCH · {analysis.shots.length} SHOTS</span>
          <h2>{source.originalName}</h2>
        </div>
        <div className="ref-view-tabs">
          <button className={mode === 'compare' ? 'active' : ''} onClick={() => setMode('compare')}>帧对比</button>
          <button className={mode === 'structure' ? 'active' : ''} onClick={() => setMode('structure')}>结构匹配</button>
          <button className={mode === 'fidelity' ? 'active' : ''} onClick={() => setMode('fidelity')}>保真度</button>
          <button className={mode === 'source' ? 'active' : ''} onClick={() => setMode('source')}>原片</button>
          <button className={mode === 'contact' ? 'active' : ''} onClick={() => setMode('contact')}>联系表</button>
        </div>
      </div>
      <div className="ref-strip">
        {analysis.shots.map((shot) => {
          const keyframe = shotKeyframe(shot);
          return (
            <button
              key={shot.id}
              className={`ref-strip-shot ${shot.id === selectedShot.id ? 'selected' : ''}`}
              onClick={() => onSelectReference(shot.id)}
              title={`${shot.id} · ${shot.text.join(' / ')}`}
            >
              <img src={projectMedia(snapshot, keyframe.file)} alt={shot.id} />
              <span>R{shot.index + 1}</span>
              <small>{shot.duration.toFixed(1)}s</small>
            </button>
          );
        })}
      </div>
      {mode === 'compare' ? (
        <>
          <div className="ref-compare-head">
            <div>
              <span className="section-label">REFERENCE R{selectedShot.index + 1}</span>
              <b>{timecode(selectedShot.t0)}–{timecode(selectedShot.t1)}</b>
              <span>{frame.textRegions.length} text · {selectedShot.layout.alignment}</span>
            </div>
            <div className="ref-arrow">→</div>
            <div>
              <span className="section-label">REPLICA TARGET</span>
              {mapping ? (
                <>
                  <b>{mapping.targetShotId} · {mapping.visual.look} / {mapping.visual.layout}</b>
                  <span>{mapping.capacity.chars} chars · {mapping.capacity.charsPerSecond.toFixed(1)} chars/s</span>
                </>
              ) : (
                <b>尚未生成复刻计划</b>
              )}
            </div>
            <label className="ref-box-toggle">
              <input type="checkbox" checked={showBoxes} onChange={(event) => setShowBoxes(event.target.checked)} />
              文字框
            </label>
          </div>
          <div className="ref-compare-grid">
            <div className="ref-pane">
              <div className="ref-pane-head"><span>REFERENCE</span><small>middle frame · {middle.at.toFixed(2)}s</small></div>
              <div className="ref-shot-frame reference">
                <img src={projectMedia(snapshot, middle.file)} alt={`reference shot ${selectedShot.index + 1}`} />
                {showBoxes
                  ? frame.textRegions.map((region) => (
                      <span
                        key={region.id}
                        className={`ref-text-box role-${region.role}`}
                        style={{
                          left: `${region.box.x * 100}%`,
                          top: `${region.box.y * 100}%`,
                          width: `${region.box.w * 100}%`,
                          height: `${region.box.h * 100}%`,
                        }}
                        title={`${region.role} · ${region.text}`}
                      />
                    ))
                  : null}
              </div>
            </div>
            <div className="ref-pane">
              <div className="ref-pane-head"><span>CURRENT CANDIDATE</span><small>{candidate ? candidate.id.slice(0, 10) : 'not generated'}</small></div>
              <div className="ref-shot-frame candidate">
                {candidate && candidateSrc ? (
                  <iframe
                    key={`${candidate.id}-${candidateFrameTime?.toFixed(3)}`}
                    title="Replica candidate frame"
                    src={candidateSrc}
                  />
                ) : (
                  <div className="ref-candidate-empty">
                    <span className="live-dot" />
                    <b>还没有候选帧</b>
                    <small>在右侧生成复刻计划，候选会以同一参考时间对齐。</small>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="ref-metrics">
            <span><small>DURATION</small><b>{mapping ? `${mapping.target.duration.toFixed(2)} / ${mapping.source.duration.toFixed(2)}s` : '—'}</b></span>
            <span><small>TEXT BLOCKS</small><b>{selectedShot.layout.textBlockCount}</b></span>
            <span><small>ALIGNMENT</small><b>{selectedShot.layout.alignment}</b></span>
            <span><small>LOOK</small><b>{mapping?.visual.look ?? '—'}</b></span>
            <span><small>CAPACITY</small><b className={mapping?.capacity.overflow ? 'bad' : ''}>{mapping ? (mapping.capacity.overflow ? 'OVER' : 'FIT') : '—'}</b></span>
            <span><small>MOTION</small><b>{selectedShot.motion.preset}</b></span>
          </div>
        </>
      ) : null}
      {mode === 'source' ? (
        <div className="ref-source-player">
          <video controls preload="metadata" src={projectMedia(snapshot, source.file)} />
        </div>
      ) : null}
      {mode === 'contact' ? (
        <div className="ref-contact-sheet">
          <img src={projectMedia(snapshot, analysis.contactSheet)} alt="Reference contact sheet" />
        </div>
      ) : null}
      {mode === 'structure' ? (
        structure ? (
          <div className="ref-structure-view">
            <div className="ref-structure-summary">
              <div>
                <span className="section-label">REFERENCE → SHOTSPEC</span>
                <b>{structure.status.toUpperCase()}</b>
                <small>{structure.projectRevision.slice(0, 12)} · {structure.planSha256.slice(0, 12)}</small>
                {structure.projectRevision !== snapshot.manifest.currentRevision ? (
                  <small className="warn-text">旧 revision · 需重新生成复刻候选</small>
                ) : null}
              </div>
              <div className="ref-structure-summary-metrics">
                <span><small>MEAN</small><b>{(structure.summary.meanScore * 100).toFixed(0)}</b></span>
                <span><small>MOTION</small><b>{(structure.summary.motionMatchRate * 100).toFixed(0)}%</b></span>
                <span><small>LAYOUT</small><b>{(structure.summary.layoutMatchRate * 100).toFixed(0)}%</b></span>
                <span><small>OVERFLOW</small><b>{structure.summary.overflowShots}</b></span>
              </div>
            </div>
            <div className="ref-structure-rows">
              {structure.shots.map((shot) => (
                <button
                  key={shot.targetShotId}
                  className={`ref-structure-row ${shot.structure.status}`}
                  onClick={() => onSelectReference(shot.referenceShotIds[0]!)}
                >
                  <span className={`chip ${shot.structure.status === 'match' ? 'good' : shot.structure.status === 'conflict' ? 'bad' : 'warn'}`}>
                    {shot.structure.status}
                  </span>
                  <b>{shot.targetShotId}</b>
                  <strong>{(shot.structure.score * 100).toFixed(0)}</strong>
                  <small>
                    {shot.referenceShotIds.join('+')} → {shot.target.layout} · 时长 {(shot.timing.ratio * 100).toFixed(0)}% · {shot.target.charsPerSecond.toFixed(1)} 字/秒
                  </small>
                  {shot.issues.slice(0, 2).map((issue) => (
                    <small key={`${issue.code}-${issue.message}`} className={issue.severity === 'error' ? 'bad-text' : 'warn-text'}>
                      {issue.message}
                    </small>
                  ))}
                </button>
              ))}
            </div>
            {structure.recommendations.length ? (
              <div className="ref-structure-recommendations">
                <span className="section-label">NEXT FIXES</span>
                {structure.recommendations.slice(0, 5).map((item) => <p key={item}>{item}</p>)}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="ref-fidelity-empty">
            <span className="eyebrow">STRUCTURE MATCH</span>
            <h2>还没有参考片结构报告。</h2>
            <p>生成复刻候选后，OpenStudio 会把参考镜头与 ShotSpec 的时长、版式、运动和容量逐镜对比。</p>
          </div>
        )
      ) : null}
      {mode === 'fidelity' ? (
        fidelity.report ? (
          <div className="ref-fidelity-view">
            <div className="ref-fidelity-view-head">
              <div>
                <span className="section-label">MACHINE COMPARISON EVIDENCE</span>
                <b>{fidelity.report.id.slice(0, 12)}</b>
              </div>
              <span className={`chip ${fidelity.report.status === 'pass' ? 'good' : 'bad'}`}>{fidelity.report.status}</span>
            </div>
            <div className="ref-fidelity-summary">
              <span><small>SHOTS</small><b>{fidelity.report.metrics.shotCount}</b></span>
              <span><small>OVERFLOW</small><b>{fidelity.report.metrics.overflowCount}</b></span>
              <span><small>TEXT Δ</small><b>{fidelity.report.metrics.meanTextDensityDelta.toFixed(3)}</b></span>
              <span><small>PALETTE Δ</small><b>{fidelity.report.metrics.meanPaletteDistance.toFixed(3)}</b></span>
              <span><small>LUMA Δ</small><b>{fidelity.report.metrics.meanLumaDelta.toFixed(3)}</b></span>
            </div>
            <div className="ref-motion-evidence">
              {fidelity.report.shots.map((shot) =>
                shot.motion ? (
                  <div key={shot.targetShotId}>
                    <span className="section-label">{shot.targetShotId}</span>
                    <b>{shot.motion.referencePreset} / {shot.motion.candidatePreset}</b>
                    <small>
                      Δ {shot.motion.energyDelta.toFixed(3)} · {shot.motion.candidateDirection} ·{' '}
                      {shot.motion.candidateTransitionIn}
                    </small>
                  </div>
                ) : null,
              )}
            </div>
            <div className="ref-contact-sheet">
              <img src={projectMedia(snapshot, fidelity.report.comparisonSheet)} alt="Reference fidelity comparison" />
            </div>
          </div>
        ) : (
          <div className="ref-fidelity-empty">
            <span className="eyebrow">FIDELITY GATE</span>
            <h2>还没有机器对比证据。</h2>
            <p>在右侧运行机器对比，检查镜头覆盖、时间线、容量、模板置信度和逐镜关键帧。</p>
          </div>
        )
      ) : null}
    </section>
  );
}
