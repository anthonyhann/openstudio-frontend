import type {
  AsrResult,
  Candidate,
  ContentPrediction,
  CoverSelection,
  CoverVariant,
  GateRun,
  FamilyPublishPackage,
  NativeShotSpec,
  PronunciationLexicon,
  ReferenceStructureReport,
  RenderResult,
  TemplateAutoFitReport,
  TemplateRankingReport,
  Timeline,
  VoiceTake,
  VoiceTemplate,
} from '../api';
import type { components } from './generated/openapi';

type Generated = components['schemas'];
type Expect<T extends true> = T;
type Extends<Actual, Expected> = Actual extends Expected ? true : false;

export type VoiceTemplateContract = Expect<Extends<Generated['VoiceTemplate'], VoiceTemplate>>;
export type VoiceTakeContract = Expect<Extends<Generated['VoiceTake'], VoiceTake>>;
export type AsrResultContract = Expect<Extends<Generated['AsrResult'], AsrResult>>;
export type PronunciationLexiconContract = Expect<
  Extends<Generated['PronunciationLexicon'], PronunciationLexicon>
>;
export type TimelineContract = Expect<Extends<Generated['Timeline'], Timeline>>;
export type CoverVariantContract = Expect<Extends<Generated['CoverVariant'], CoverVariant>>;
export type CoverSelectionContract = Expect<
  Extends<Generated['CoverSelection'], CoverSelection>
>;
export type GateRunContract = Expect<Extends<Generated['GateRun'], GateRun>>;
export type RenderResultContract = Expect<Extends<Generated['RenderResult'], RenderResult>>;
export type CandidateContract = Expect<Extends<Generated['Candidate'], Candidate>>;
export type ContentPredictionContract = Expect<
  Extends<Generated['ContentPrediction'], ContentPrediction>
>;
export type TemplateRankingContract = Expect<
  Extends<Generated['TemplateRankingReport'], TemplateRankingReport>
>;
export type ReferenceStructureContract = Expect<
  Extends<Generated['ReferenceStructureReport'], ReferenceStructureReport>
>;
export type TemplateAutoFitContract = Expect<
  Extends<Generated['TemplateAutoFitReport'], TemplateAutoFitReport>
>;
export type NativeShotContract = Expect<Extends<Generated['NativeShot'], NativeShotSpec>>;
export type FamilyPublishPackageContract = Expect<
  Extends<Generated['FamilyPublishPackage'], FamilyPublishPackage>
>;
