export type Stage = 'script' | 'storyboard' | 'voice' | 'look' | 'review' | 'cover' | 'predict' | 'publish';
export type GateId = 'G0' | 'G1' | 'G2' | 'G3' | 'G4' | 'G5' | 'G6' | 'G7' | 'G8';
export type Platform = 'douyin' | 'bilibili' | 'channels' | 'xiaohongshu' | 'x' | 'youtube';
export type MotionPreset =
  | 'hold'
  | 'drift'
  | 'slide-left'
  | 'slide-right'
  | 'rise'
  | 'push'
  | 'reveal'
  | 'pulse'
  | 'mixed';
export type MotionDirection = 'none' | 'left' | 'right' | 'up' | 'down' | 'mixed';
export type TransitionKind = 'cut' | 'fade' | 'dissolve' | 'unknown';
export type FilmAspect = '9:16' | '16:9' | '1:1';

export type ShotMotion = {
  preset: MotionPreset;
  intensity: number;
  duration: number;
  direction: MotionDirection;
  transitionIn: 'cut' | 'fade' | 'dissolve';
  transitionOut: 'cut' | 'fade' | 'dissolve';
  transitionDuration: number;
};

export type NativeShotLayer = {
  id: string;
  kind: 'text' | 'shape' | 'line' | 'badge';
  box: { x: number; y: number; w: number; h: number };
  text?: string;
  shape?: 'rect' | 'circle';
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  radius?: number;
  color?: string;
  fontSize?: number;
  fontWeight?: number;
  align?: 'left' | 'center' | 'right';
  letterSpacing?: number;
  lineHeight?: number;
  opacity?: number;
  rotate?: number;
  enter?: 'none' | 'fade' | 'rise' | 'slide-left' | 'slide-right' | 'push' | 'reveal';
  delay?: number;
  duration?: number;
};

export type NativeShotSpec = {
  schema: 'openstudio.native-shot/1';
  summary: string;
  background?: {
    kind: 'solid' | 'gradient';
    colors: string[];
    angle?: number;
  };
  layers: NativeShotLayer[];
};

export type ProjectSummary = {
  id: string;
  title: string;
  stage: Stage;
  updatedAt: string;
  path: string;
};

export type Shot = {
  id: string;
  t0: number;
  t1: number;
  kicker: string;
  title: string;
  body: string;
  caption: string;
  accent: string;
  layout: 'statement' | 'evidence' | 'list' | 'quote';
  look: 'signal' | 'editorial' | 'paper' | 'terminal';
  motion?: ShotMotion;
  chapter?: string;
  visual?: Record<string, unknown> & {
    cues?: Array<{ t0: number; t1: number; text: string }>;
    nativeShot?: NativeShotSpec;
  };
  reference?: {
    referenceShotIds: string[];
    sourceT0: number;
    sourceT1: number;
    matchConfidence: number;
  };
};

export type TemplateInfo = {
  id: string;
  name: string;
  adapter: 'native' | 'motiongit' | 'openmotion';
  status: 'ready' | 'needs-package' | 'needs-helper' | 'planned';
  aspect: string[];
  description: string;
  look?: Shot['look'];
  editable: string;
  params: Record<string, unknown>;
  source?: string;
};

export type StylePack = {
  schema: 'openstudio.style-pack/1';
  id: string;
  name: string;
  nameEn: string;
  family: string;
  tier: 'core' | 'enhanced' | 'reference';
  summary: string;
  source: {
    project: 'vibe-knowledge' | 'vibe-knowledge-film' | 'mg-styles-15' | 'openstudio';
    repository: string;
    path: string;
    license: 'MIT' | 'Apache-2.0' | 'internal';
    attribution: string;
    assetBoundary: string;
  };
  formats: FilmAspect[];
  subjects: string[];
  keywords: string[];
  palette: string[];
  accent: string;
  typography: string[];
  composition: string[];
  motion: string[];
  camera: string[];
  sound: string[];
  signature: string;
  bestFor: string[];
  avoid: string[];
  nativeLook: Shot['look'];
  engine: {
    kind: 'native-look' | 'external-canvas' | 'metadata';
    runtime?: 'window.film.frame' | 'window.renderAt' | 'window.seek';
    executable: boolean;
    importable: boolean;
    note: string;
  };
  qualityChecks: string[];
};

export type StoryboardTemplate = {
  schema: 'openstudio.storyboard-template/1';
  id: string;
  name: string;
  nameEn: string;
  summary: string;
  duration: { min: number; max: number };
  bestFor: string[];
  beats: Array<{
    id: string;
    label: string;
    action: string;
    visual: string;
    proof: string;
    seconds?: number;
  }>;
  rules: string[];
  bestStyleIds: string[];
  source: StylePack['source'];
};

export type StylePackRecommendation = {
  schema: 'openstudio.style-recommendation/1';
  query: string;
  aspect: FilmAspect;
  generatedAt: string;
  storyboardTemplate: StoryboardTemplate | null;
  recommendations: Array<{
    pack: StylePack;
    score: number;
    reasons: string[];
    matchedSubjects: string[];
  }>;
};

export type CanvasImportReport = {
  schema: 'openstudio.canvas-import/1';
  entry: string;
  root: string;
  runtime: 'film-frame' | 'canvas-renderAt' | 'canvas-seek' | 'unknown';
  metadata: {
    width: number;
    height: number;
    fps: number;
    duration: number;
    sources: string[];
  };
  html: string;
  files: Array<{ path: string; bytes: number }>;
  inlined: string[];
  warnings: string[];
};

export type DiagnosisDimension =
  | 'structure'
  | 'shot'
  | 'rhythm'
  | 'sound'
  | 'emotion'
  | 'visual'
  | 'copy';

export type DiagnosisIssue = {
  id: string;
  rank: number;
  severity: 'critical' | 'major' | 'minor';
  dimension: DiagnosisDimension;
  shotId: string | null;
  start: number;
  end: number;
  title: string;
  evidence: string;
  problem: string;
  fix: string;
  acceptance: string;
  source: 'rule' | 'agent';
  estimatedMinutes?: number;
};

export type DiagnosisShot = {
  id: string;
  index: number;
  t0: number;
  t1: number;
  duration: number;
  keyframes: Array<{ label: 'first' | 'middle' | 'last'; at: number; file: string }>;
  text: string[];
  layout: {
    textDensity: number;
    textBlockCount: number;
    headlineCount: number;
    alignment: 'left' | 'center' | 'right' | 'mixed' | 'none';
    faceCount: number;
    faceCoverage: number;
  };
  meanLuma: number;
  contrast: number;
  motion: {
    preset: string;
    energy: number;
    direction: string;
    transitionIn: string;
    transitionOut: string;
    confidence: number;
  };
  audio: { meanDb: number | null; maxDb: number | null; silenceRatio: number } | null;
  speech: { text: string; chars: number; charsPerSecond: number } | null;
};

export type DiagnosisReport = {
  schema: 'openstudio.short-film-diagnosis/1';
  projectId: string;
  sourceSha256: string;
  generatedAt: string;
  source: {
    name: string;
    width: number;
    height: number;
    fps: number;
    duration: number;
    aspect: '9:16' | '16:9' | '1:1' | 'other';
    hasAudio: boolean;
  };
  overall: {
    score: number;
    verdict: string;
    strengths: string[];
    weaknesses: string[];
  };
  firstThree: string[];
  issues: DiagnosisIssue[];
  executionPlan: Array<{
    round: number;
    title: string;
    issueIds: string[];
    action: string;
    acceptance: string;
  }>;
  shots: DiagnosisShot[];
  transcript: { text: string; language: string; segments: number; source: string } | null;
  audio: {
    lufs: number | null;
    truePeak: number | null;
    silenceRatio: number;
    silenceWindows: Array<{ t0: number; t1: number }>;
  } | null;
  evidence: {
    contactSheet: string;
    reportHtml: string;
    transcriptJson: string | null;
    transcriptVtt: string | null;
    audioJson: string | null;
  };
  agent: { status: 'used' | 'not_configured' | 'failed'; model?: string; error?: string };
  exports: {
    status: 'ready' | 'partial' | 'failed';
    pdf?: string;
    pptx?: string;
    mp3?: string;
    errors: string[];
  };
  analyzer: {
    version: string;
    sceneDetector: string;
    vision: string;
    asr: string;
    asrStatus: 'pass' | 'fail' | 'not_run';
    asrError?: string;
    threshold: number;
    minShotSeconds: number;
  };
};

export type DiagnosisState = {
  source: {
    schema: 'openstudio.diagnosis-source/1';
    originalName: string;
    file: string;
    sha256: string;
    bytes: number;
    width: number;
    height: number;
    fps: number;
    duration: number;
    hasAudio: boolean;
    aspect: '9:16' | '16:9' | '1:1' | 'other';
    importedAt: string;
  } | null;
  report: DiagnosisReport | null;
};

export type TemplateIssue = {
  severity: 'warning' | 'error';
  code: string;
  message: string;
  line?: number;
};

export type TemplateSegment = {
  id: string;
  label: string;
  line?: number;
  start?: number;
  end?: number;
  duration?: number;
  visual: {
    look: Shot['look'];
    layout: Shot['layout'];
    accent: string;
    motion?: ShotMotion;
  };
  evidence: string[];
};

export type TemplateInspect = {
  schema: 'openstudio.template-inspect/1';
  templateId: string;
  adapter: 'native' | 'openmotion';
  status: 'ready' | 'blocked';
  title: string;
  description: string;
  source: {
    kind: 'catalog' | 'motion-md';
    filename?: string;
    sha256?: string;
    bytes?: number;
  };
  capabilities: {
    inspect: boolean;
    plan: boolean;
    prepare: boolean;
    preview: boolean;
    render: 'supported' | 'after-acceptance' | 'blocked';
  };
  segments: TemplateSegment[];
  counts: { timingRows: number; motionBlocks: number; colors: number };
  issues: TemplateIssue[];
  warnings: string[];
};

export type TemplatePlan = {
  schema: 'openstudio.template-plan/1';
  id: string;
  projectId: string;
  baseRevision: string;
  templateId: string;
  adapter: 'native' | 'openmotion';
  status: 'ready' | 'blocked';
  sourceHash?: string;
  summary: string;
  mapping: Array<{
    targetShotId: string;
    templateSegmentId?: string;
    visual: TemplateSegment['visual'];
    reasons: string[];
  }>;
  warnings: string[];
  issues: TemplateIssue[];
  applyTiming: boolean;
  createdAt: string;
};

export type MotionDocInput = {
  filename: string;
  content: string;
};

export type TemplateLibraryEntry = {
  schema: 'openstudio.template-library-entry/1';
  id: string;
  templateId: string;
  title: string;
  adapter: 'openmotion';
  filename: string;
  sourceHash: string;
  bytes: number;
  counts: TemplateInspect['counts'];
  importedAt: string;
  updatedAt: string;
};

export type Timeline = {
  schema: string;
  width: number;
  height: number;
  fps: number;
  duration: number;
  title: string;
  shots: Shot[];
  overrides: Record<string, Record<string, string>>;
  voice?: { src: string; volume?: number };
  music?: { src: string; volume?: number; fadeIn?: number; fadeOut?: number; duck?: boolean };
  sfx: Array<{ src: string; at: number; volume?: number }>;
  stylePack?: {
    schema: 'openstudio.timeline-style-pack/1';
    id: string;
    name: string;
    family: string;
    accent: string;
    nativeLook: Shot['look'];
    sourceProject: string;
    sourcePath: string;
    license: string;
    appliedAt: string;
  };
  custom?: {
    adapter: 'html';
    entry: string;
    driver: string;
    htmlHash?: string;
    assetHashes: Record<string, string>;
  };
};

export type VoiceTemplate = {
  id: string;
  provider: string;
  voiceId: string;
  model: string;
  kind: string;
  name: string;
  language: string | null;
  gender?: string | null;
  tags: string[];
  description: string;
  capabilities: { wordTimings: boolean; cloning: boolean };
  authSource: string;
};

export type VoiceProviderStatus = {
  id: string;
  name: string;
  configured: boolean;
  adapter: 'ready' | 'catalog-only';
  cloning: boolean;
  keysUrl: string;
  state?: string;
  error?: string;
};

export type AsrResult = {
  status: 'pass' | 'fail' | 'not_run';
  engine: string;
  model: string;
  text: string;
  cer?: number;
  coverage?: number;
  units?: number;
  duration?: number;
  error?: string;
  at?: string;
};

export type PronunciationEntry = {
  from: string;
  to: string;
  note?: string;
  enabled: boolean;
};

export type PronunciationLexicon = {
  schema: 'openstudio.pronunciation/1';
  entries: PronunciationEntry[];
};

export type PronunciationReplacement = {
  from: string;
  to: string;
  count: number;
};

export type VoiceTake = {
  id: string;
  voiceTemplateId: string;
  provider: string;
  model: string;
  voiceId: string;
  text: string;
  textHash: string;
  spokenText?: string;
  spokenTextHash?: string;
  lexiconHash?: string;
  pronunciation: PronunciationReplacement[];
  audioPath: string;
  duration: number;
  timingSource: string;
  wordTimingsPath?: string;
  asrCer: number | null;
  asr?: AsrResult;
  status: 'draft' | 'approved' | 'stale';
};

export type VoiceboxModelStatus = {
  model_name: string;
  display_name: string;
  hf_repo_id?: string | null;
  downloaded: boolean;
  downloading: boolean;
  loaded?: boolean;
  size_mb?: number | null;
  progress?: {
    percent: number;
    bytes: number;
    total: number;
    filename?: string | null;
    status: string;
    error?: string;
    updatedAt: string;
  };
};

export type VoiceboxProfile = {
  id: string;
  name: string;
  description?: string | null;
  language?: string | null;
  voice_type?: string;
  default_engine?: string | null;
  sample_count?: number;
  generation_count?: number;
};

export type VoiceRuntime = {
  schema: 'openstudio.voice-runtime/1';
  generatedAt: string;
  voicebox: {
    configured: boolean;
    available: boolean;
    state: 'ready' | 'starting' | 'unavailable' | 'missing';
    url: string;
    version: string;
    health: Record<string, unknown> | null;
    models: VoiceboxModelStatus[];
    profiles: VoiceboxProfile[];
    error?: string;
    bin?: string;
    dataDir?: string;
    modelsDir?: string;
    logPath?: string;
  };
  asr: {
    available: boolean;
    state: string;
    binary: { path: string; available: boolean; version: string; error?: string };
    model: {
      id: string;
      path: string;
      available: boolean;
      bytes: number;
      expectedBytes: number;
      sha256: string;
      license: string;
      error?: string;
    };
    models: Array<{
      id: string;
      label: string;
      bytes: number;
      path: string;
      downloaded: boolean;
      downloading: boolean;
      recommended: boolean;
    }>;
    download: {
      status: 'downloading' | 'complete' | 'error';
      modelId: string;
      source: string;
      bytes: number;
      total: number;
      percent: number;
      startedAt: string;
      endedAt?: string;
      error?: string;
      path?: string;
    } | null;
    error?: string;
  };
};

export type PreviewReview = {
  reviewed: true;
  actorId: string;
  revision: string;
  stillHashes: string[];
  at: string;
};

export type CoverVariant = {
  id: string;
  projectRevision: string;
  renderHash: string;
  source:
    | { kind: 'frame'; at: number }
    | { kind: 'project-image'; sha: string }
    | { kind: 'generated'; prompt: string; sha: string }
    | { kind: 'color'; css: string };
  platform: Platform;
  width: number;
  height: number;
  lookId: string;
  title: string;
  subtitle?: string;
  evidence?: string;
  file: string;
  hash: string;
  status: string;
  checks?: {
    titleMatches: boolean;
    textOverflow: boolean;
    safeArea: boolean;
    dimensions: boolean;
    placeholder: boolean;
    passed: boolean;
    evidence?: boolean;
    lintErrors?: string[];
    lintWarnings?: string[];
  };
};

export type CoverSelection = {
  main: string;
  byPlatform: Record<string, string>;
  approvedAt: string;
  boundRevision: string;
  boundRenderHash: string;
  boundCoverHash: string;
};

export type GateRun = {
  id: string;
  gate: GateId;
  revision: string;
  status: 'pass' | 'fail' | 'blocked' | 'not_run';
  checks: Array<{ name: string; status: string; detail: string }>;
  startedAt: string;
  endedAt: string;
};

export type RenderResult = {
  id: string;
  status: 'running' | 'completed' | 'failed';
  output: string;
  outputHash: string;
  revision: string;
  width: number;
  height: number;
  fps: number;
  duration: number;
  hasAudio: boolean;
  bytes: number;
  error?: string;
  checks: Array<{ name: string; status: string; detail: string }>;
};

export type Candidate = {
  id: string;
  baseRevision: string;
  acceptedRevision?: string;
  status: string;
  origin: 'manual' | 'reference' | 'agent' | 'template';
  referencePlanHash?: string;
  agentRunId?: string;
  templateBinding?: {
    templateId: string;
    adapter: 'native' | 'motiongit' | 'openmotion';
    planHash: string;
    sourceHash?: string;
  };
  shotIds: string[];
  preview: string;
  diff: string[];
  createdAt: string;
};

export type OperationReceipt = {
  id: string;
  actor: { kind: 'human' | 'agent'; id: string };
  baseRevision: string;
  revision: string;
  intent: string;
  changed: string[];
  at: string;
};

export type ContentPrediction = {
  id: string;
  scriptHash: string;
  videoHash: string;
  coverHash: string;
  titleHash: string;
  rubricVersion: string;
  confidence: string;
  prediction: Record<string, unknown>;
  immutableAt: string;
  publish?: { platform: string; url: string; publishedAt: string };
  retro?: Record<string, unknown>;
};

export type ReferenceBox = { x: number; y: number; w: number; h: number };

export type ReferenceTextRegion = {
  id: string;
  text: string;
  confidence: number;
  box: ReferenceBox;
  role: 'headline' | 'body' | 'caption' | 'kicker' | 'logo' | 'unknown';
};

export type ReferencePaletteColor = { hex: string; ratio: number };

export type ReferenceFrame = {
  at: number;
  file: string;
  width: number;
  height: number;
  textRegions: ReferenceTextRegion[];
  faces: Array<{ confidence: number; box: ReferenceBox }>;
  palette: ReferencePaletteColor[];
  meanLuma: number;
  contrast: number;
};

export type ReferenceSource = {
  schema: 'openstudio.reference-source/1';
  originalName: string;
  file: string;
  sha256: string;
  bytes: number;
  width: number;
  height: number;
  fps: number;
  duration: number;
  hasAudio: boolean;
  aspect: '9:16';
  importedAt: string;
};

export type ReferenceShot = {
  id: string;
  index: number;
  t0: number;
  t1: number;
  duration: number;
  cutConfidence: number;
  keyframes: Array<{ label: 'first' | 'middle' | 'last'; at: number; file: string }>;
  frames: ReferenceFrame[];
  text: string[];
  motion: {
    preset: MotionPreset;
    energy: number;
    direction: MotionDirection;
    magnitude: number;
    coherence: number;
    lumaMotion: number;
    transitionIn: TransitionKind;
    transitionOut: TransitionKind;
    transitionDuration: number;
    confidence: number;
    samples: Array<{
      at: number;
      energy: number;
      shiftX: number;
      shiftY: number;
      lumaDelta: number;
    }>;
  };
  layout: {
    textDensity: number;
    textBlockCount: number;
    headlineCount: number;
    alignment: 'left' | 'center' | 'right' | 'mixed' | 'none';
    topBand: number;
    middleBand: number;
    bottomBand: number;
    faceCount: number;
    faceCoverage: number;
    palette: ReferencePaletteColor[];
  };
};

export type ReferenceAnalysis = {
  schema: 'openstudio.reference/1';
  sourceSha256: string;
  duration: number;
  cutTimes: number[];
  shots: ReferenceShot[];
  contactSheet: string;
  report: string;
  analyzer: {
    version: string;
    sceneDetector: string;
    ocr: string;
    threshold: number;
    minShotSeconds: number;
  };
  analyzedAt: string;
};

export type ReferenceState = {
  source: ReferenceSource | null;
  analysis: ReferenceAnalysis | null;
  plan: ReplicaPlan | null;
  fidelity: ReferenceFidelityState;
  structure: ReferenceStructureReport | null;
};

export type ReferenceStructureIssue = {
  code: string;
  severity: 'warning' | 'error';
  message: string;
};

export type ReferenceStructureShot = {
  targetShotId: string;
  referenceShotIds: string[];
  reference: {
    t0: number;
    t1: number;
    duration: number;
    cutConfidence: number;
    textBlockCount: number;
    alignment: 'left' | 'center' | 'right' | 'mixed' | 'none';
    textDensity: number;
    faceCount: number;
    motionPreset: string;
    motionDirection: string;
    motionEnergy: number;
    motionConfidence: number;
    transitionIn: string;
    transitionOut: string;
  };
  target: {
    t0: number;
    t1: number;
    duration: number;
    look: Shot['look'];
    layout: Shot['layout'];
    charCount: number;
    charsPerSecond: number;
    titleChars: number;
    bodyChars: number;
    captionChars: number;
  };
  timing: {
    ratio: number;
    delta: number;
    status: 'match' | 'review' | 'conflict';
  };
  structure: {
    expectedLayout: Shot['layout'];
    layoutScore: number;
    motionScore: number;
    copyScore: number;
    cutScore: number;
    score: number;
    status: 'match' | 'review' | 'conflict';
    reasons: string[];
  };
  issues: ReferenceStructureIssue[];
};

export type ReferenceStructureReport = {
  schema: 'openstudio.reference-structure/1';
  projectRevision: string;
  sourceSha256: string;
  planSha256: string;
  createdAt: string;
  status: 'pass' | 'review' | 'fail';
  summary: {
    shotCount: number;
    referenceShotCount: number;
    matched: number;
    review: number;
    conflict: number;
    meanScore: number;
    durationDeltaRatio: number;
    overflowShots: number;
    groupedShots: number;
    motionMatchRate: number;
    layoutMatchRate: number;
  };
  shots: ReferenceStructureShot[];
  findings: string[];
  recommendations: string[];
};

export type TemplateFitIssue = {
  code: string;
  severity: 'warning' | 'error';
  shotId?: string;
  message: string;
};

export type TemplateCapacityProfile = {
  source: 'declared' | 'derived' | 'unknown';
  minShotSeconds: number;
  maxShotSeconds: number;
  maxTitleChars: number;
  maxBodyChars: number;
  maxCaptionChars: number;
  maxOnScreenChars: number;
  maxListItems: number;
  maxListItemChars: number;
};

export type TemplateShotFit = {
  shotId: string;
  title: string;
  duration: number;
  chars: { title: number; body: number; caption: number; onScreen: number };
  usage: {
    title: number;
    body: number;
    caption: number;
    onScreen: number;
    duration: number;
  };
  status: 'fit' | 'tight' | 'overflow';
  issues: TemplateFitIssue[];
};

export type TemplateRecommendation = {
  templateId: string;
  name: string;
  adapter: 'native' | 'motiongit' | 'openmotion';
  look?: Shot['look'];
  status: 'eligible' | 'blocked';
  rank?: number;
  score: number;
  scores: {
    semantic: number;
    visual: number;
    capacity: number;
    structure: number;
    history: number;
  };
  reasons: string[];
  issues: TemplateFitIssue[];
  capacity?: TemplateCapacityProfile;
  shots: TemplateShotFit[];
};

export type TemplateRankingReport = {
  schema: 'openstudio.template-ranking/1';
  projectId: string;
  projectRevision: string;
  source: 'timeline' | 'reference-plan';
  sourceRevision: string;
  sourcePlanHash?: string;
  sourceWarnings: string[];
  aspect: FilmAspect;
  shotCount: number;
  generatedAt: string;
  summary: {
    recommendedTemplateId: string | null;
    eligible: number;
    blocked: number;
    overflowShots: number;
    topReasons: string[];
  };
  eligible: TemplateRecommendation[];
  blocked: TemplateRecommendation[];
};

export type AutoFitIssue = {
  code: string;
  severity: 'warning' | 'error';
  shotId?: string;
  message: string;
};

export type AutoFitSplit = {
  sourceShotId: string;
  childShotIds: string[];
  split: boolean;
  before: {
    status: 'fit' | 'tight' | 'overflow';
    duration: number;
    chars: { title: number; body: number; caption: number; onScreen: number };
  };
  after: {
    statuses: Array<'fit' | 'tight' | 'overflow'>;
    maxChars: number;
    maxDuration: number;
  };
};

export type TemplateAutoFitReport = {
  schema: 'openstudio.template-auto-fit/1';
  projectId: string;
  projectRevision: string;
  templateId: string;
  templateName: string;
  adapter: 'native' | 'motiongit' | 'openmotion';
  look?: Shot['look'];
  status: 'ready' | 'blocked';
  score: number;
  createdAt: string;
  before: { shots: number; duration: number; overflowShots: number };
  after: { shots: number; duration: number; splitShots: number };
  splits: AutoFitSplit[];
  issues: AutoFitIssue[];
  warnings: string[];
  candidateId?: string;
  planHash?: string;
};

export type ReplicaPlanShot = {
  targetShotId: string;
  referenceShotIds: string[];
  source: { t0: number; t1: number; duration: number };
  target: { t0: number; t1: number; duration: number };
  script: { text: string; title: string; body: string; caption: string; charCount: number };
  visual: {
    look: Shot['look'];
    layout: Shot['layout'];
    accent: string;
    lookScores: Array<{ look: Shot['look']; score: number }>;
    alignment: 'left' | 'center' | 'right' | 'mixed' | 'none';
    textDensity: number;
    faceCount: number;
    reasons: string[];
    motion: {
      preset: MotionPreset;
      sourcePreset: MotionPreset;
      intensity: number;
      duration: number;
      direction: MotionDirection;
      transitionIn: 'cut' | 'fade' | 'dissolve';
      transitionOut: 'cut' | 'fade' | 'dissolve';
      transitionDuration: number;
      confidence: number;
      reasons: string[];
    };
  };
  capacity: { chars: number; charsPerSecond: number; estimatedSeconds: number; overflow: boolean };
  confidence: number;
};

export type ReplicaPlan = {
  schema: 'openstudio.replica-plan/1';
  sourceSha256: string;
  projectRevision: string;
  createdAt: string;
  timingMode: 'reference';
  targetDuration: number;
  candidateId?: string;
  warnings: string[];
  shots: ReplicaPlanShot[];
};

export type ReferenceFidelityCheck = {
  id: string;
  name: string;
  status: 'pass' | 'fail' | 'blocked';
  detail: string;
};

export type ReferenceFidelityShot = {
  targetShotId: string;
  referenceShotIds: string[];
  referenceImage: string;
  candidateImage: string;
  at: number;
  lumaReference: number;
  lumaCandidate: number;
  lumaDelta: number;
  contrastDelta: number;
  textDensityReference: number;
  textDensityCandidate: number;
  textDensityDelta: number;
  textBlocksReference: number;
  textBlocksCandidate: number;
  paletteDistance: number;
  motion?: {
    referencePreset: MotionPreset;
    candidatePreset: MotionPreset;
    presetMatch: boolean;
    referenceEnergy: number;
    candidateEnergy: number;
    energyDelta: number;
    referenceDirection: MotionDirection;
    candidateDirection: MotionDirection;
    directionMatch: boolean;
    referenceLumaMotion: number;
    candidateLumaMotion: number;
    lumaMotionDelta: number;
    referenceTransitionIn: TransitionKind;
    candidateTransitionIn: TransitionKind;
    transitionInMatch: boolean;
    referenceTransitionOut: TransitionKind;
    candidateTransitionOut: TransitionKind;
    transitionOutMatch: boolean;
  };
};

export type ReferenceFidelityReport = {
  schema: 'openstudio.reference-fidelity/1';
  id: string;
  projectRevision: string;
  sourceSha256: string;
  planSha256: string;
  candidateId: string;
  candidateFilmHash: string;
  status: 'pass' | 'fail' | 'blocked';
  checks: ReferenceFidelityCheck[];
  shots: ReferenceFidelityShot[];
  metrics: {
    shotCount: number;
    referenceShotCount: number;
    overflowCount: number;
    meanLumaDelta: number;
    meanTextDensityDelta: number;
    meanPaletteDistance: number;
    meanMotionEnergyDelta: number;
    motionPresetMatchRate: number;
    transitionMatchRate: number;
  };
  evidence: string[];
  comparisonSheet: string;
  report: string;
  toolVersion: string;
  createdAt: string;
};

export type ReferenceFidelitySignoff = {
  schema: 'openstudio.reference-signoff/1';
  id: string;
  reportId: string;
  reportHash: string;
  planSha256: string;
  candidateId: string;
  candidateFilmHash: string;
  sourceSha256: string;
  actorId: string;
  role: 'owner';
  statement: string;
  at: string;
};

export type ReferenceFidelityState = {
  report: ReferenceFidelityReport | null;
  signoff: ReferenceFidelitySignoff | null;
};

export type AgentConfig = {
  schema: 'openstudio.agent-config/1';
  configured: boolean;
  baseUrl: string;
  model: string;
  keyConfigured: boolean;
  source: 'environment' | 'settings' | 'mixed' | 'none';
  updatedAt: string | null;
};

export type AgentRun = {
  schema: 'openstudio.agent-run/1';
  id: string;
  projectId: string;
  intent: 'storyboard' | 'native-shot';
  shotId?: string;
  mode: 'treatment' | 'resegment';
  baseRevision: string;
  status: 'running' | 'ready' | 'failed';
  provider: { baseUrl: string; model: string };
  input: { scriptHash: string; titleHash: string; shotIds: string[] };
  attempts: number;
  phase: string;
  message: string;
  candidateId?: string;
  outputHash?: string;
  error?: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  startedAt: string;
  endedAt?: string;
};

export type Diagnostics = {
  schema: 'openstudio.diagnostics/1';
  product: 'OpenStudio';
  version: string;
  contractVersion: string;
  generatedAt: string;
  runtime: { platform: string; arch: string; node: string; pid: number; uptimeSeconds: number };
  paths: { dataDir: string; templateLibrary: string; logsHint: string };
  projects: { count: number };
  templateLibrary: { count: number };
  tools: {
    chrome: { path: string; available: boolean };
    ffmpeg: { available: boolean; version?: string; error?: string };
    ffprobe: { available: boolean; version?: string; error?: string };
  };
  agent: {
    configured: boolean;
    model: string;
    baseUrl: string;
    keyConfigured: boolean;
    source: AgentConfig['source'];
  };
  voice: {
    voiceboxConnected: boolean;
    voicebox: {
      configured: boolean;
      available: boolean;
      state: string;
      version: string;
      url: string;
      profiles: number;
      models: Array<{
        name: string;
        downloaded: boolean;
        downloading: boolean;
        loaded: boolean;
        sizeMb: number | null;
      }>;
      bin: string;
      dataDir: string;
      modelsDir: string;
      logPath: string;
      error: string;
    };
    asr: {
      available: boolean;
      state: string;
      engine: string;
      binary: string;
      binaryVersion: string;
      model: string;
      modelPath: string;
      modelAvailable: boolean;
      modelBytes: number;
      modelExpectedBytes: number;
      download: VoiceRuntime['asr']['download'];
      error: string;
    };
    voicesCatalog: { path: string; available: boolean } | null;
    providers: Array<{ id: string; configured: boolean; adapter: string; cloning: boolean }>;
  };
  templates: {
    motiongitPackagesConfigured: boolean;
    motiongitHelperConfigured: boolean;
    openmotionRuntimeConfigured: boolean;
  };
  tasks: {
    busy: boolean;
    waiting: number;
    current: { label: string; startedAt: string } | null;
    recovered?: number;
    recent?: Array<{
      id: string;
      label: string;
      state: string;
      queuedAt: string;
      startedAt?: string;
      endedAt?: string;
      error?: string;
      retryable?: boolean;
      retriedAt?: string;
    }>;
  };
  warnings: string[];
};

export type Snapshot = {
  manifest: {
    id: string;
    title: string;
    stage: Stage;
    currentRevision: string;
    format: { aspect: FilmAspect; width: number; height: number; fps: number; language: 'zh' };
    lineage?: { rootProjectId: string; sourceProjectId: string; aspect: FilmAspect };
    frozen: { scriptHash?: string; renderHash?: string; coverHash?: string; titleHash?: string };
    locks: { shots: string[]; covers: string[]; tracks: string[]; elements: string[] };
  };
  script: string;
  timeline: Timeline;
  brand: Record<string, unknown>;
  voice: {
    catalog: VoiceTemplate[];
    selectedVoiceId: string | null;
    takes: VoiceTake[];
    lexicon: PronunciationLexicon;
    lexiconHash: string;
  };
  covers: { variants: CoverVariant[]; selection: CoverSelection | null };
  gates: GateRun[];
  signoffs: Array<{ id: string; boundRevision: string; boundHashes: string[]; at: string }>;
  render: RenderResult | null;
  candidates: Candidate[];
  operations: OperationReceipt[];
  previews: { files: string[]; review: PreviewReview | null };
  reference: ReferenceState;
  content: {
    prediction: ContentPrediction | null;
    publishPackage: string | null;
    publishPackageValid: boolean;
    retroReminder: {
      predictionId: string;
      platform?: string;
      url?: string;
      publishedAt?: string;
      dueAt: string;
      windowDays: number;
      status: string;
      completedAt?: string;
    } | null;
  };
  previewUrl: string;
};

export type PlatformMatrixStatus =
  | 'ready'
  | 'review'
  | 'needs-project'
  | 'needs-render'
  | 'needs-cover'
  | 'needs-signoff'
  | 'needs-prediction'
  | 'needs-gate';

export type PlatformMatrixProject = {
  id: string;
  title: string;
  aspect: FilmAspect;
  revision: string;
  current: boolean;
  renderReady: boolean;
  coverReady: boolean;
  signed: boolean;
  predictionReady: boolean;
  packageReady: boolean;
};

export type PlatformMatrixEntry = {
  platform: Platform;
  preferredAspect: FilmAspect;
  supportedAspects: FilmAspect[];
  status: PlatformMatrixStatus;
  projectId: string | null;
  projectTitle: string | null;
  aspect: FilmAspect | null;
  revision: string | null;
  renderHash: string | null;
  coverHash: string | null;
  preset: { aspect: string; titleLimit: number; maxSeconds: number };
  issues: Array<{ code: string; severity: 'info' | 'warning' | 'error'; detail: string }>;
  variantAction?: { aspect: FilmAspect; label: string };
};

export type PlatformMatrixReport = {
  schema: 'openstudio.platform-matrix/1';
  rootProjectId: string;
  sourceProjectId: string;
  generatedAt: string;
  projects: PlatformMatrixProject[];
  platforms: PlatformMatrixEntry[];
  missingAspects: FilmAspect[];
  summary: { platforms: number; ready: number; needsProject: number; needsWork: number };
};

export type FamilyPlatformPackage = {
  platform: string;
  projectId: string;
  projectTitle: string;
  aspect: string;
  revision: string;
  renderHash: string;
  coverHash: string;
  predictionId: string;
  video: string;
  cover: string;
  metadata: string;
  preset: { aspect: string; titleLimit: number; maxSeconds: number };
};

export type FamilyPublishPackage = {
  schema: 'openstudio.family-publish-package/1';
  createdAt: string;
  rootProjectId: string;
  sourceProjectId: string;
  projects: Array<{
    id: string;
    title: string;
    aspect: string;
    revision: string;
    renderHash: string;
    coverHash: string;
    predictionId: string;
  }>;
  platforms: Record<string, FamilyPlatformPackage>;
  note: string;
};

export type PreflightReport = {
  schema: 'openstudio.preflight/1';
  projectId: string;
  revision: string;
  generatedAt: string;
  readyForPackage: boolean;
  blockers: Array<{ code: string; gate?: GateId; owner: boolean; detail: string }>;
  gates: Record<GateId, string>;
  ownerActions: Array<{ code: string; gate?: GateId; owner: boolean; detail: string }>;
  render: {
    status: string;
    outputHash: string;
    width: number;
    height: number;
    fps: number;
    duration: number;
    checks: Array<{ name: string; status: string; detail: string }>;
  } | null;
  previews: { count: number; reviewed: boolean };
  voice: { approved: boolean };
  cover: {
    selected: CoverSelection | null;
    selectedHash: string | null;
    recommendedMain: string | null;
    recommendedByPlatform: Partial<Record<Platform, string>>;
  };
  signoff: Record<string, unknown> | null;
  prediction: { present: boolean; current: boolean; id: string | null };
  platformMatrix: Array<{
    platform: Platform;
    status: 'ready' | 'warning' | 'blocked';
    cover: string | null;
    issues: Array<{ code: string; severity: 'warning' | 'info'; detail: string }>;
    preset: { aspect: string; titleLimit: number; maxSeconds: number };
  }>;
};

const native = (
  window as unknown as {
    openstudio?: {
      apiBase: string;
      token: string;
      platform: string;
      version?: string;
      logsPath?: string;
      revealLogs?: () => Promise<void>;
    };
  }
).openstudio;

export const API_BASE =
  native?.apiBase ??
  (import.meta.env.VITE_OPENSTUDIO_API as string | undefined) ??
  'http://127.0.0.1:4317/api/v1';
export const API_TOKEN =
  native?.token ??
  (import.meta.env.VITE_OPENSTUDIO_TOKEN as string | undefined) ??
  'dev-local-token';
export const PLATFORM = native?.platform ?? 'web';
export const EXPECTED_CONTRACT_VERSION = '2026-12-08.1';

export function mediaUrl(relative: string) {
  const base = API_BASE.replace(/\/api\/v1$/, '');
  const clean = relative.startsWith('/') ? relative : `/${relative}`;
  const joiner = clean.includes('?') ? '&' : '?';
  return `${base}${clean}${joiner}token=${encodeURIComponent(API_TOKEN)}`;
}

export function previewUrl(
  snapshot: Snapshot,
  options?: { previewId?: string; time?: number; paused?: boolean; fps?: number },
) {
  const base = API_BASE.replace(/\/api\/v1$/, '');
  const query = new URLSearchParams({
    token: API_TOKEN,
    v: snapshot.manifest.currentRevision,
  });
  if (options?.previewId) {
    query.set('preview_id', options.previewId);
    query.set('t', String(options.time ?? 0));
    query.set('paused', options.paused === false ? '0' : '1');
    query.set('fps', String(options.fps ?? snapshot.timeline.fps));
  }
  return `${base}${snapshot.previewUrl}?${query.toString()}`;
}

export function downloadUrl(snapshot: Snapshot) {
  const base = API_BASE.replace(/\/api\/v1$/, '');
  return `${base}/api/v1/projects/${encodeURIComponent(snapshot.manifest.id)}/export/video?token=${encodeURIComponent(API_TOKEN)}&download=1`;
}

export function coverDownloadUrl(snapshot: Snapshot, relative: string) {
  const path = relative
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return mediaUrl(`/api/v1/projects/${encodeURIComponent(snapshot.manifest.id)}/media/${path}?download=1`);
}

export function diagnosisMediaUrl(
  projectId: string,
  relative: string,
  download = false,
) {
  const path = relative
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return mediaUrl(
    `/api/v1/projects/${encodeURIComponent(projectId)}/media/${path}${download ? '?download=1' : ''}`,
  );
}

export function projectEventsUrl(projectId: string) {
  const base = API_BASE.replace(/\/api\/v1$/, '');
  return `${base}/api/v1/projects/${encodeURIComponent(projectId)}/events?token=${encodeURIComponent(API_TOKEN)}`;
}

async function responseValue<T>(response: Response): Promise<T> {
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) {
    const error = data && typeof data === 'object' && 'error' in data ? (data as { error: string }).error : `HTTP ${response.status}`;
    throw new Error(error);
  }
  return data as T;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'x-openstudio-token': API_TOKEN,
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...(init.headers ?? {}),
    },
  });
  return responseValue<T>(response);
}

const json = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

export const api = {
  health: () =>
    request<{ ok: boolean; contractVersion: string; voiceProviders: string[]; features: string[] }>('/health'),
  diagnostics: () => request<Diagnostics>('/diagnostics'),
  retryTask: (taskId: string) =>
    request<{ retriedTaskId: string; response: unknown }>(
      `/tasks/${encodeURIComponent(taskId)}/retry`,
      json({}),
    ),
  listProjects: () => request<{ projects: ProjectSummary[] }>('/projects'),
  createProject: (input: {
    title: string;
    script?: string;
    format?: { aspect?: FilmAspect; width?: number; height?: number; fps?: number };
  }) =>
    request<Snapshot>('/projects', json(input)),
  createProjectVariant: (
    id: string,
    input: { baseRevision: string; aspect: FilmAspect; title?: string },
  ) =>
    request<{
      project: Snapshot;
      sourceProjectId: string;
      sourceRevision: string;
    }>(`/projects/${encodeURIComponent(id)}/variants`, json(input)),
  getProject: (id: string) => request<Snapshot>(`/projects/${encodeURIComponent(id)}`),
  updateScript: (
    id: string,
    input: { baseRevision: string; script?: string; title?: string; actor?: string; kind?: 'human' | 'agent'; intent?: string },
  ) => request<Snapshot>(`/projects/${encodeURIComponent(id)}/script`, json(input)),
  undo: (id: string, baseRevision: string) =>
    request<Snapshot>(`/projects/${encodeURIComponent(id)}/undo`, json({ baseRevision, actor: 'owner' })),
  updateTimeline: (id: string, input: { baseRevision: string; timeline: Timeline }) =>
    request<Snapshot>(`/projects/${encodeURIComponent(id)}/timeline`, json(input)),
  freeze: (id: string, baseRevision: string) =>
    request<Snapshot>(`/projects/${encodeURIComponent(id)}/freeze`, json({ baseRevision })),
  setStage: (id: string, baseRevision: string, stage: Stage) =>
    request<Snapshot>(`/projects/${encodeURIComponent(id)}/stage`, json({ baseRevision, stage })),
  extractBrand: (id: string, baseRevision: string, url: string) =>
    request<Snapshot>(`/projects/${encodeURIComponent(id)}/brand/extract`, json({ baseRevision, url })),
  updateLocks: (
    id: string,
    baseRevision: string,
    locks: { shots?: string[]; tracks?: string[]; elements?: string[]; covers?: string[] },
  ) => request<Snapshot>(`/projects/${encodeURIComponent(id)}/locks`, json({ baseRevision, locks })),
  voiceCatalog: () => request<{ voices: VoiceTemplate[] }>('/voice/catalog'),
  voiceProviders: () => request<{ providers: VoiceProviderStatus[] }>('/voice/providers'),
  voiceRuntime: () => request<VoiceRuntime>('/voice/runtime'),
  downloadVoiceboxModel: (modelName: string, consent: boolean) =>
    request<{
      status: 'ready' | 'downloading';
      model: VoiceboxModelStatus;
    }>('/voice/runtime/voicebox/model', json({ modelName, consent })),
  downloadAsrModel: (consent: boolean) =>
    request<{
      status: 'downloading' | 'complete';
      download: VoiceRuntime['asr']['download'];
    }>('/voice/runtime/asr/model', json({ consent })),
  createVoiceClone: (input: {
    name: string;
    referenceText: string;
    filename: string;
    audioBase64: string;
    consent: boolean;
  }) =>
    request<{ profile: VoiceboxProfile; template: VoiceTemplate | null }>(
      '/voice/clones',
      json(input),
    ),
  setVoiceProviderKey: (provider: string, input: { key: string; region?: string }) =>
    request<{ providers: VoiceProviderStatus[] }>(
      `/voice/providers/${encodeURIComponent(provider)}/key`,
      { method: 'PUT', body: JSON.stringify(input) },
    ),
  templates: () => request<{ templates: TemplateInfo[]; contractVersion: string }>('/templates'),
  stylePacks: (query: { q?: string; family?: string; source?: string; tier?: string; nativeLook?: string; limit?: number } = {}) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') params.set(key, String(value));
    }
    const serialized = params.toString();
    const suffix = serialized ? `?${serialized}` : '';
    return request<{
      schema: 'openstudio.style-pack-list/1';
      generatedAt: string;
      total: number;
      families: string[];
      packs: StylePack[];
    }>(`/style-packs${suffix}`);
  },
  stylePack: (id: string) =>
    request<StylePack>(`/style-packs/${encodeURIComponent(id)}`),
  recommendStylePacks: (input: {
    text: string;
    aspect?: FilmAspect;
    limit?: number;
    templateId?: string;
  }) => request<StylePackRecommendation>('/style-packs/recommend', json(input)),
  storyboardTemplates: () =>
    request<{
      schema: 'openstudio.storyboard-template-list/1';
      generatedAt: string;
      templates: StoryboardTemplate[];
    }>('/style-packs/storyboard-templates'),
  templateRecommendations: (
    id: string,
    source: 'auto' | 'timeline' | 'plan' = 'auto',
    stylePackId?: string,
  ) => {
    const params = new URLSearchParams({ source });
    if (stylePackId) params.set('stylePackId', stylePackId);
    return request<TemplateRankingReport>(
      `/projects/${encodeURIComponent(id)}/templates/recommendations?${params.toString()}`,
    );
  },
  inspectCanvasImport: (input: {
    files: Array<{ path: string; base64: string }>;
    entry?: string;
    root?: string;
  }) =>
    request<CanvasImportReport>('/custom-film/inspect', json(input)),
  installCustomFilm: (
    id: string,
    input: {
      baseRevision: string;
      html: string;
      timeline: Timeline;
      driver?: string;
      files?: Array<{ path: string; base64: string }>;
    },
  ) =>
    request<Snapshot>(`/projects/${encodeURIComponent(id)}/custom-film`, json(input)),
  autoFitTemplate: (
    id: string,
    input: { baseRevision: string; templateId?: string },
  ) =>
    request<{
      report: TemplateAutoFitReport;
      candidate: Candidate | null;
      snapshot: Snapshot;
    }>(`/projects/${encodeURIComponent(id)}/templates/auto-fit`, json(input)),
  autoNativeShot: (id: string, shotId: string, baseRevision: string, stylePackId?: string) =>
    request<{
      spec: NativeShotSpec;
      candidate: Candidate;
      snapshot: Snapshot;
    }>(
      `/projects/${encodeURIComponent(id)}/shots/${encodeURIComponent(shotId)}/native-shot/auto`,
      json({ baseRevision, ...(stylePackId ? { stylePackId } : {}) }),
    ),
  applyNativeShot: (
    id: string,
    shotId: string,
    input: { baseRevision: string; spec: NativeShotSpec },
  ) =>
    request<{
      spec: NativeShotSpec;
      candidate: Candidate;
      snapshot: Snapshot;
    }>(
      `/projects/${encodeURIComponent(id)}/shots/${encodeURIComponent(shotId)}/native-shot`,
      json(input),
    ),
  templateLibrary: () => request<{ templates: TemplateLibraryEntry[] }>('/templates/library'),
  importTemplateLibrary: (motionDoc: MotionDocInput) =>
    request<{ entry: TemplateLibraryEntry; inspect: TemplateInspect }>(
      '/templates/library/import',
      json({ motionDoc }),
    ),
  deleteTemplateLibrary: (id: string) =>
    request<{ deleted: boolean; id: string }>(
      `/templates/library/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),
  inspectTemplate: (
    id: string,
    input: { templateId: string; motionDoc?: MotionDocInput },
  ) =>
    request<TemplateInspect>(
      `/projects/${encodeURIComponent(id)}/templates/inspect`,
      json(input),
    ),
  planTemplate: (
    id: string,
    input: { templateId: string; baseRevision: string; motionDoc?: MotionDocInput },
  ) =>
    request<TemplatePlan>(
      `/projects/${encodeURIComponent(id)}/templates/plan`,
      json(input),
    ),
  prepareTemplate: (
    id: string,
    input: { templateId: string; baseRevision: string; motionDoc?: MotionDocInput },
  ) =>
    request<{ plan: TemplatePlan; candidate: Candidate; snapshot: Snapshot }>(
      `/projects/${encodeURIComponent(id)}/templates/prepare`,
      json(input),
    ),
  agentConfig: () => request<AgentConfig>('/agent/config'),
  updateAgentConfig: (input: { baseUrl?: string; model?: string; apiKey?: string }) =>
    request<AgentConfig>('/agent/config', { method: 'PUT', body: JSON.stringify(input) }),
  agentRuns: (id: string) =>
    request<{ runs: AgentRun[] }>(`/projects/${encodeURIComponent(id)}/agent/runs`),
  agentStoryboard: (
    id: string,
    input: {
      baseRevision: string;
      instructions?: string;
      mode?: 'treatment' | 'resegment';
      stylePackId?: string;
      storyboardTemplateId?: string;
    },
  ) =>
    request<{ run: AgentRun; candidate: Candidate; snapshot: Snapshot }>(
      `/projects/${encodeURIComponent(id)}/agent/storyboard`,
      json(input),
    ),
  agentNativeShot: (
    id: string,
    input: {
      baseRevision: string;
      shotId: string;
      instructions?: string;
      stylePackId?: string;
    },
  ) =>
    request<{
      run: AgentRun;
      spec: NativeShotSpec;
      candidate: Candidate;
      snapshot: Snapshot;
    }>(
      `/projects/${encodeURIComponent(id)}/agent/native-shot`,
      json(input),
    ),
  reference: (id: string) => request<ReferenceState>(`/projects/${encodeURIComponent(id)}/reference`),
  referenceReport: (id: string) =>
    request<{ analysis: ReferenceAnalysis; report: string; contactSheet: string }>(
      `/projects/${encodeURIComponent(id)}/reference/report`,
    ),
  analyzeReference: (
    id: string,
    input: { threshold?: number; minShotSeconds?: number; force?: boolean } = {},
  ) => request<ReferenceState>(`/projects/${encodeURIComponent(id)}/reference/analyze`, json(input)),
  referencePlan: (id: string) =>
    request<ReplicaPlan>(`/projects/${encodeURIComponent(id)}/reference/plan`),
  planReference: (
    id: string,
    input: { baseRevision?: string; createCandidate?: boolean; force?: boolean } = {},
  ) =>
    request<{
      plan: ReplicaPlan;
      candidate: Candidate | null;
      snapshot: Snapshot;
      structureReport: ReferenceStructureReport;
    }>(
      `/projects/${encodeURIComponent(id)}/reference/plan`,
      json(input),
    ),
  referenceStructure: (id: string) =>
    request<ReferenceStructureReport>(
      `/projects/${encodeURIComponent(id)}/reference/structure-report`,
    ),
  compareReference: (id: string) =>
    request<ReferenceState>(`/projects/${encodeURIComponent(id)}/reference/compare`, json({})),
  signoffReference: (id: string, statement: string) =>
    request<ReferenceState>(
      `/projects/${encodeURIComponent(id)}/reference/signoff`,
      json({ statement, actorId: 'owner' }),
    ),
  diagnosis: (id: string) =>
    request<DiagnosisState>(`/projects/${encodeURIComponent(id)}/diagnosis`),
  importDiagnosis: async (id: string, file: File, force = false) => {
    const response = await fetch(
      `${API_BASE}/projects/${encodeURIComponent(id)}/diagnosis/import${force ? '?force=1' : ''}`,
      {
        method: 'POST',
        headers: {
          'x-openstudio-token': API_TOKEN,
          'content-type': file.type || 'application/octet-stream',
          'x-openstudio-filename': encodeURIComponent(file.name),
        },
        body: await file.arrayBuffer(),
      },
    );
    return responseValue<DiagnosisState>(response);
  },
  analyzeDiagnosis: (
    id: string,
    input: {
      threshold?: number;
      minShotSeconds?: number;
      force?: boolean;
      useAgent?: boolean;
      formats?: Array<'pdf' | 'pptx' | 'mp3'>;
    } = {},
  ) =>
    request<DiagnosisState>(
      `/projects/${encodeURIComponent(id)}/diagnosis/analyze`,
      json(input),
    ),
  exportDiagnosis: (
    id: string,
    formats: Array<'pdf' | 'pptx' | 'mp3'> = ['pdf', 'pptx', 'mp3'],
  ) =>
    request<DiagnosisState>(
      `/projects/${encodeURIComponent(id)}/diagnosis/exports`,
      json({ formats }),
    ),
  importReference: async (id: string, file: File, force = false) => {
    const response = await fetch(
      `${API_BASE}/projects/${encodeURIComponent(id)}/reference/import${force ? '?force=1' : ''}`,
      {
        method: 'POST',
        headers: {
          'x-openstudio-token': API_TOKEN,
          'content-type': file.type || 'application/octet-stream',
          'x-openstudio-filename': encodeURIComponent(file.name),
        },
        body: await file.arrayBuffer(),
      },
    );
    return responseValue<ReferenceState>(response);
  },
  synthesize: (
    id: string,
    input: { baseRevision: string; text: string; voiceTemplateId: string; actor?: string; kind?: 'human' | 'agent' },
  ) =>
    request<{ snapshot: Snapshot; take: VoiceTake }>(`/projects/${encodeURIComponent(id)}/voice/synthesize`, json(input)),
  voiceLexicon: (id: string) =>
    request<{ lexicon: PronunciationLexicon; hash: string; affectedTakes: string[] }>(
      `/projects/${encodeURIComponent(id)}/voice/lexicon`,
    ),
  updateVoiceLexicon: (
    id: string,
    input: { baseRevision: string; lexicon: PronunciationLexicon; actor?: string; kind?: 'human' | 'agent' },
  ) =>
    request<{
      snapshot: Snapshot;
      lexicon: PronunciationLexicon;
      hash: string;
      affectedTakes: string[];
    }>(`/projects/${encodeURIComponent(id)}/voice/lexicon`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  previewVoiceLexicon: (
    id: string,
    input: { text: string; lexicon: PronunciationLexicon },
  ) =>
    request<{
      original: string;
      spokenText: string;
      replacements: PronunciationReplacement[];
      hash: string;
    }>(`/projects/${encodeURIComponent(id)}/voice/lexicon/preview`, json(input)),
  importVoice: (id: string, input: { baseRevision: string; text: string; filename: string; audioBase64: string }) =>
    request<{ snapshot: Snapshot; take: VoiceTake }>(`/projects/${encodeURIComponent(id)}/voice/import`, json(input)),
  approveTake: (id: string, takeId: string) =>
    request<Snapshot>(`/projects/${encodeURIComponent(id)}/voice/takes/${encodeURIComponent(takeId)}/approve`, json({})),
  recheckTakeAsr: (id: string, takeId: string) =>
    request<{ take: VoiceTake; snapshot: Snapshot }>(
      `/projects/${encodeURIComponent(id)}/voice/takes/${encodeURIComponent(takeId)}/asr`,
      json({}),
    ),
  previews: (id: string, times?: number[]) =>
    request<{ files: string[]; times: number[] }>(`/projects/${encodeURIComponent(id)}/previews`, json({ times })),
  reviewPreviews: (id: string) =>
    request<{ review: PreviewReview; snapshot: Snapshot }>(
      `/projects/${encodeURIComponent(id)}/previews/review`,
      json({ actorId: 'owner' }),
    ),
  render: (id: string, fps?: number) =>
    request<RenderResult>(`/projects/${encodeURIComponent(id)}/render`, json({ fps })),
  generateCovers: (id: string) =>
    request<{ covers: CoverVariant[] }>(`/projects/${encodeURIComponent(id)}/covers`, json({})),
  updateCover: (
    id: string,
    coverId: string,
    input: { title?: string; subtitle?: string; lookId?: string; at?: number; evidence?: string },
  ) =>
    request<{ variant: CoverVariant; variants: CoverVariant[] }>(
      `/projects/${encodeURIComponent(id)}/covers/${encodeURIComponent(coverId)}`,
      json(input),
    ),
  selectCover: (id: string, main: string, byPlatform: Record<string, string>) =>
    request<Snapshot>(
      `/projects/${encodeURIComponent(id)}/covers/select`,
      json({ main, byPlatform, actorId: 'owner' }),
    ),
  runGate: (id: string, gate: GateId) =>
    request<GateRun>(`/projects/${encodeURIComponent(id)}/gates/${gate}/run`, json({})),
  runAllGates: (id: string) =>
    request<{ gates: GateRun[] }>(`/projects/${encodeURIComponent(id)}/gates/run-all`, json({})),
  signoff: (id: string, gate: GateId, statement: string) =>
    request<{ id: string }>(`/projects/${encodeURIComponent(id)}/gates/${gate}/signoff`, json({ statement, actorId: 'owner' })),
  createCandidate: (id: string, input: { baseRevision: string; script: string; shotIds?: string[] }) =>
    request<Candidate>(`/projects/${encodeURIComponent(id)}/candidates`, json(input)),
  acceptCandidate: (id: string, candidateId: string) =>
    request<Snapshot>(`/projects/${encodeURIComponent(id)}/candidates/${encodeURIComponent(candidateId)}/accept`, json({})),
  rejectCandidate: (id: string, candidateId: string) =>
    request<Candidate>(`/projects/${encodeURIComponent(id)}/candidates/${encodeURIComponent(candidateId)}/reject`, json({})),
  predict: (
    id: string,
    input: { rubricVersion: string; confidence: string; prediction: Record<string, unknown> },
  ) => request<ContentPrediction>(`/projects/${encodeURIComponent(id)}/content/predict`, json(input)),
  publishPackage: (id: string, platforms: Platform[]) =>
    request<{ path: string; manifest: Record<string, unknown> }>(
      `/projects/${encodeURIComponent(id)}/publish/package`,
      json({ platforms }),
    ),
  preflight: (id: string) =>
    request<PreflightReport>(`/projects/${encodeURIComponent(id)}/preflight`),
  platformMatrix: (id: string) =>
    request<PlatformMatrixReport>(`/projects/${encodeURIComponent(id)}/platform-matrix`),
  platformPackage: (id: string) =>
    request<{ package: { path: string; manifest: FamilyPublishPackage } | null }>(
      `/projects/${encodeURIComponent(id)}/platform-matrix/package`,
    ),
  createPlatformPackage: (id: string, platforms: Platform[]) =>
    request<{ path: string; manifest: FamilyPublishPackage }>(
      `/projects/${encodeURIComponent(id)}/platform-matrix/package`,
      json({ platforms }),
    ),
  recordPublish: (id: string, input: { platform: string; url: string; publishedAt?: string }) =>
    request<Record<string, unknown>>(`/projects/${encodeURIComponent(id)}/content/publish`, json(input)),
  appendRetro: (id: string, retro: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/projects/${encodeURIComponent(id)}/content/retro`, json({ retro })),
};
