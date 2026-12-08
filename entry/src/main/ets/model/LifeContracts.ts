import type { InspectionSubjectView } from './LifeInspectionTypes';
import type { LifePresetInput } from './LifePresets';
import type { EngineFields, EngineOperation, EngineState, EngineReport } from './LifeEngineTypes';
import type { DelegationOperation, DelegationState, DelegationDefinition } from './DelegationTypes';
import type { FutureCommandFields, FutureOperation } from './FutureTypes';
import type { NearPlanInput, NearPlanOperation } from './NearPlanTypes';
import type { WantCommandFields, WantOperation } from './WantDoTypes';
import type { ChatOperation, ChatConfig, ChatCounter, CaptureRecord } from './ChatTypes';
// Application contracts. Neither the GUI nor an Agent writes a LifeBook snapshot.
import type { LifeBook, LifeNote, LifeProactiveSettings, LifeTrace } from './Journal';

import type { DiaryContent, DiaryTemplate, FutureContent, LetterFolder, MailOperation, MailPreferences } from './MailTypes';

export const LIFE_API_VERSION = 1;

export type LifeActorKind = 'owner' | 'agent' | 'system';
export type LifeCode = 'OK' | 'INVALID_ARGUMENT' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'DUPLICATE_REQUEST' | 'STORAGE_ERROR';
export type LifeOperation = 'send_message' | 'write_diary' | 'send_photo' | 'attach_file' | 'record_count' | 'edit_message' |
  'create_room' | 'create_drawer' | 'create_task' | 'set_task_done' | 'start_session' | 'pause_session' |
  'resume_session' | 'finish_session' | 'discard_session' | 'confirm_trace' | 'set_week_budget' | 'submit_future_answer' |
  'read_welcome' | 'mark_life_intro' | 'set_greetings' | 'refresh_greetings' | 'get_active_session' |
  'get_finished_session' | 'search_memories' | 'read_events' | 'grant_agent' | 'revoke_agent' | 'set_history_source' | 'revise_history_trace' | 'add_history_trace' | MailOperation | ChatOperation | WantOperation | FutureOperation | DelegationOperation | EngineOperation | NearPlanOperation;

export interface LifeAgentGrant {
  id: string;
  operations: LifeOperation[];
  roomIds: string[];
  drawerIds: string[];
  eventTypes: LifeEventType[];
  label?: string; expiresAt?: number; keyHash?: string;
}
export type LifeEventType = 'session.finished' | 'session.anomaly_detected' | 'task.completed';
export interface LifeEvent {
  id: string; type: LifeEventType; at: number; entityId: string; roomId: string; drawerId: string;
}
export interface LifeAuditEntry {
  sequence: number; at: number; actor: LifeActorKind; actorId: string; operation: string;
  outcome: LifeCode; entityId: string; requestId: string; intentDigest?: string; actorLabel?: string;
}
export interface LifeStoredState {
  format: number; book: LifeBook; grants: LifeAgentGrant[]; events: LifeEvent[]; audit: LifeAuditEntry[]; delegations?: DelegationState; lifeEngine?: EngineState;
}
export interface LifeRepository { load(): LifeStoredState; save(next: LifeStoredState): void }
export interface LifeRuntime { now: () => number; id: () => string; roll: () => number; mailImageExists?: (id: string) => boolean; chatAssetExists?: (id: string) => boolean }
export interface LifeCommand extends WantCommandFields, FutureCommandFields, EngineFields {
  op: LifeOperation;
  nearPlan?: NearPlanInput;
  preset?: LifePresetInput; delegation?: DelegationDefinition; delegationRevision?: number; occurredAt?: number; deliveryAt?: number;
  performerId?: string; traceId?: string; delegationResponse?: string; amountMinor?: number; delegationEntryId?: string; delegationMonthDay?: number;
  roomId?: string; drawerId?: string; targetId?: string; taskId?: string; sessionId?: string;
  text?: string; title?: string; openedAt?: number; done?: boolean;
  diaryDay?: string; expectedDiaryRevision?: number; expectedMailRevision?: number;
  templateId?: string; diaryContent?: DiaryContent; customTemplate?: DiaryTemplate; mailPreferences?: MailPreferences;
  nativeMail?: boolean; letterFolder?: LetterFolder; futureContent?: FutureContent;
  capacity?: number; amounts?: number[]; answerFields?: number[]; greetings?: LifeProactiveSettings;
  chatConfig?: ChatConfig; chatCounter?: ChatCounter; captureRecord?: CaptureRecord;
  linkMode?: 'existing' | 'same_name'; linkedId?: string; linkAction?: 'link' | 'unlink' | 'default' | 'clear_default';
  destinationId?: string; chatMaterial?: boolean; chatRecall?: boolean; countdownMs?: number; correctedMs?: number;
  historyOccurredAt?: string; historyStatus?: string; historyRevision?: number;
  viewingLife?: boolean; grant?: LifeAgentGrant; query?: string; afterEventId?: string; limit?: number;
}
export interface LifeSessionView {
  id: string; roomId: string; drawerId: string; taskId: string; taskTitle: string; running: boolean; elapsedMs: number; countdownMs?: number; habitId?: string;
}
export interface LifeFinishedSessionView {
  id: string; title: string; drawerId: string; taskId: string; finishedAt: number;
  confirmedElapsedMs?: number; confirmed: boolean; bookmark: string;
}
export interface LifeMemoryHit { id: string; roomId: string; text: string; at: number }
export interface LifeReply {
  code: LifeCode; changed?: boolean; entityId?: string; trace?: LifeTrace; greeting?: LifeNote;
  session?: LifeSessionView; sessionRecord?: LifeFinishedSessionView; memories?: LifeMemoryHit[]; events?: LifeEvent[]; cursor?: string;
  budgetExcess?: number; engineReport?: EngineReport; inspectionSubject?: InspectionSubjectView;
}
export type LifeDispatch = (command: LifeCommand) => LifeReply;
export type LifeSearchNotes = (query: string) => LifeNote[];
export const unavailableLife: LifeDispatch = () => ({ code: 'STORAGE_ERROR' });

export function storedLife(book: LifeBook): LifeStoredState {
  return { format: 2, book: book, grants: [], events: [], audit: [] };
}
