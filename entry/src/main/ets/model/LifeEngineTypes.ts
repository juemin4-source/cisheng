import type { Batch3Context } from './PlusBatch3';
import type { InspectionCommandFields, InspectionOperation, InspectionState } from './LifeInspectionTypes';

export type EngineOperation = InspectionOperation | 'define_life_subject' | 'transition_life_subject' | 'record_life_observation' |
  'revise_life_observation' | 'define_life_policy' | 'set_life_policy_enabled' | 'complete_life_case' |
  'install_engine_preset' | 'act_on_engine_preset' | 'record_life_obligation' | 'cancel_life_obligation' | 'query_life_engine' | 'refresh_life_engine' | 'adopt_life_recall' | 'define_life_role' | 'replace_life_role' | 'set_life_mode' | 'assign_life_case' | 'settle_life_case';
export interface EngineStep { id: string; requires: string[] }
export interface EngineSubject {
  id: string; title: string; group: string; revision: number; archived?: boolean; phase?: string;
  steps?: EngineStep[]; done?: string[]; plannedAt?: number; actualAt?: number; endAt?: number; startAt?: number;
  drawerId?: string; phaseAt?: number;
}
export interface EngineSubjectChange {
  title?: string; phase?: string; stepId?: string; plannedAt?: number; actualAt?: number; endAt?: number; startAt?: number; clearDates?: boolean; clearEnd?: boolean; archived?: boolean;
}
export type ObservationKind = 'absolute' | 'delta' | 'event';
export interface EngineObservation {
  id: string; subjectId: string; metric: string; kind: ObservationKind; at: number; value?: number; unit?: string; outcome?: string;
  performerId?: string; traceId?: string; memo?: string;
}
export interface EngineObservationRevision {
  observation: EngineObservation; recordedAt: number; revision: number; voided: boolean; canonical?: number; dimension?: string;
}
export type EnginePolicyKind = 'anchor' | 'threshold' | 'watch' | 'absence' | 'recall' | 'session_start' | 'digest' | 'session_elapsed';
export interface EnginePolicy {
  id: string; version: 1; kind: EnginePolicyKind; title: string; roomId: string; graceMinutes: number;
  subjectId?: string; roleId?: string; group?: string; anchor?: 'planned' | 'actual' | 'end' | 'phase'; offsetsMinutes?: number[]; phase?: string; repeatOnMove?: boolean; calendarRepeat?:'daily'|'weekly'|'yearly'|'monthly'|'interval'; calendarUntil?:number; calendarDay?:number; calendarGap?:number; calendarChecklistGroup?:string;
  metric?: string; unit?: string; compare?: 'gte' | 'lt'; threshold?: number; freshnessDays?: number;
  afterDays?: number; combine?: 'any' | 'all'; baselineMetric?: string; cycleMetric?: string; completionPhase?: string;
  cooldownDays?: number; repeatAfterDays?: number; minAgeDays?: number; sourceRooms?: string[]; drawerId?: string; utcOffsetMinutes?: number;
  sourceDreamIds?: string[]; startsAt?: number; importance?: 'normal' | 'essential'; enabled?: boolean;
}
export interface EngineCase {
  id: string; policyId: string; subjectId: string; cycle: string; status: 'open' | 'completed' | 'cancelled';
  revision: number; openedAt: number; completionId?: string; assigneeId?: string;
}
export interface EngineReceipt { key: string; noteId?: string; policyId: string; caseId?: string; at: number; stage?: number; dueAt?: number; sourceId?: string; adoptionId?: string; subjectIds?: string[]; unknownIds?: string[] }
export interface EngineObligation {
  id: string; subjectId: string; direction: 'in' | 'out'; dueAt: number; currency: string; amountMinor?: number; settledMinor?: number; cancelled?: boolean;
}
export interface EngineMoneyTotal { currency: string; dueMinor: number; incomingMinor: number }
export interface EngineQuery {
  kind: 'series' | 'measurement' | 'finances' | 'effort' | 'latest'; instanceId?: string; subjectId?: string; metric?: string; unit?: string;
  from?: number; to?: number; perDay?: boolean; utcOffsetMinutes?: number; outcome?: string; freshnessDays?: number;
}
export interface EngineReading { id: string; at: number; value: number }
export interface EngineReport {
  value?: number; unknown?: boolean; at?: number; resultId?: string; readings?: EngineReading[]; average?: number;
  currencies?: EngineMoneyTotal[]; unknownCount?: number; checkpoint?: string; traceIds?: string[];
}
export interface EngineState {
  version: 1; subjects: EngineSubject[]; observations: EngineObservationRevision[]; policies: EnginePolicy[];
  cases: EngineCase[]; receipts: EngineReceipt[]; obligations: EngineObligation[];
  inspection?: InspectionState;
  presets?: EnginePresetInstance[]; roles?: EngineRole[]; replacements?: EngineReplacementReceipt[]; modes?: EngineMode[]; closeouts?: EngineCloseoutReceipt[]; assignments?: EngineAssignment[];
}
export interface EngineFields extends InspectionCommandFields {
  enginePreset?: EnginePresetRequest;
  engineSubject?: EngineSubject; engineChange?: EngineSubjectChange; engineObservation?: EngineObservation;
  enginePolicy?: EnginePolicy; engineObligation?: EngineObligation; engineQuery?: EngineQuery;
  engineRevision?: number; engineVoid?: boolean;
  engineRole?: EngineRole; engineReplacement?: EngineReplacement; engineMode?: EngineMode; engineCloseout?: EngineCloseout; engineAssignee?: string;
}
export interface EngineRole { id: string; subjectId: string; revision: number }
export interface EngineInheritance { fromId: string; policy: EnginePolicy }
export interface EngineReplacement {
  id: string; roleId: string; expectedRevision: number; previousId: string; nextId: string; inherit: EngineInheritance[];
}
export interface EngineReplacementReceipt extends EngineReplacement { at: number }
export interface EngineModeEffect { policyId: string; action: 'mute' | 'allow' | 'handoff' | 'cadence'; days?: number }
export interface EngineMode {
  id: string; revision: number; from: number; until: number; priority: number; effects: EngineModeEffect[];
}
export interface EngineCloseout {
  id: string; caseId: string; caseRevision: number; subjectRevision: number; occurredAt: number; performerId: string;
  phase: string; resultMetric: string; currency: string; expenseMinor: number; coverageUntil?: number;
}
export interface EngineCloseoutReceipt extends EngineCloseout { at: number; subjectId: string }
export interface EngineAssignment { caseId: string; from?: string; to: string; at: number; revision: number }

export interface EnginePresetContext { washMinutes?:number[]; stockUnit?:string; stockScope?:string; contact?:string; version?:string; zone?:string; renewal?:string; amountMinor?:number; intervalDays?:number; taskId?:string; reference?:string; noteId?:string; timeOffset?:number; excludedIds?:string[]; writingUnit?:string; writingGoal?:number; currency?:string; vendor?:string }
export interface PresetPauseInterval { from:number; until?:number }
export interface EnginePresetInstance { lastOwnerActionAt?:number; pauses?:PresetPauseInterval[]; id:string; presetId:string; sourceSceneId?:string; sceneConfig?:Record<string,string>; roomId:string; title?:string; revision:number; stoppedAt?:number; windowDays?:number; createdAt:number; localContext?:EnginePresetContext; batch3?:Batch3Context }
export interface EnginePresetRequest { id:string; presetId?:string; sourceSceneId?:string; roomId?:string; title?:string; utcOffsetMinutes?:number; action?:string; revision?:number; target?:string; fields:Record<string,string> }
