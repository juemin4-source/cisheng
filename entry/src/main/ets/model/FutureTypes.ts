export interface FutureTopic { id: string; title: string; unit: string; mode: string; icon: string; group: string; question: string }
export interface FutureInputs {
  birth?: string; age?: number; years?: number; rate?: number; period?: string; days?: number;
  pastYears?: number; pastDays?: number; calendar?: string; endDay?: string; note?: string;
}
export interface FutureAnswer {
  id: string; topicId: string; at: number; status: string; values: FutureInputs; endDay?: string;
  birthAtAnswer?: string; lifeAgeAtAnswer?: number; step?: number;
}
export interface FutureDraft { topicId: string; values: FutureInputs; step: number; at: number }
export interface FutureObservation { topicId: string; archived: boolean; pinned: boolean }
export interface FutureBinding { at: number; sourceId: string; merge: boolean }
export interface FutureBindingHistory { topicId: string; versions: FutureBinding[] }
export interface FutureSource { id: string; title: string; roomId: string; mode: string; unit: string; counterId?: string; drawerId?: string; createdAt: number }
export interface FutureInviteRule { topicId: string; record: boolean; repeat: boolean; days: number; roomId: string; at: number }
export interface FutureDelivery { topicId: string; kind: string; noteId: string; at: number }
export interface FutureWantLink { topicId: string; targetId: string; kind: string }
export interface FutureState {
  custom: FutureTopic[]; observations: FutureObservation[]; answers: FutureAnswer[]; mainId: string; hasSelectedMain?: boolean;
  bindings: FutureBindingHistory[]; sources: FutureSource[]; rules: FutureInviteRule[];
  invitations: boolean; deliveries: FutureDelivery[]; wantLinks: FutureWantLink[]; drafts?: FutureDraft[]; birth?: string; defaultRepeatDays?: number;
}
export interface FutureEstimate { value?: number; unit: string; summary: string; endDay?: string; birth?: string; passed?: number; exposureDays?: number; pastDays?: number; age?: number; horizon?: number; extra?: number }
export interface FutureCalendarEstimate extends FutureEstimate { calendar: string }
export interface FutureFactTotals { value: number; count: number; days?: number }
export interface FutureFactView { id: string; sourceId: string; roomId: string; noteId?: string; name: string; memo: string; at: number; amount: number; days?: number; voided: boolean; pending?: boolean; canUndo?: boolean; canEdit?: boolean; startAt?: number }
export interface FutureMessage { topicId: string; kind: string; sourceId?: string }
export interface FutureCommandFields { observationValues?: FutureInputs; mergeSources?: boolean; recordInvite?: boolean; repeatInvite?: boolean }
export type FutureOperation = 'create_observation' | 'add_observations' | 'manage_observation' | 'save_observation_draft' | 'save_observation_birth' | 'save_observation_answer' | 'bind_observation_source' |
  'unbind_observation_source' | 'record_observation' | 'edit_observation_record' | 'undo_observation_record' | 'set_observation_invites' |
  'set_observation_invite_budget' | 'add_observation_want' | 'refresh_observation_invites';
