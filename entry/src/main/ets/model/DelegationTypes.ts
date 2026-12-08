export type DelegationOperation = 'create_delegation' | 'snooze_delegation' | 'complete_delegation' | 'refresh_delegations' |
  'create_life_preset' | 'cancel_delegation_rule' | 'reopen_delegation' | 'respond_delegation' | 'assign_delegation' | 'record_delegation_amount' | 'amend_monthly_delegation' | 'archive_monthly_delegation';
export type DelegationKind = 'once' | 'after_completion' | 'monthly' | 'follow_up';
export interface DelegationDefinition {
  kind: DelegationKind; version: 1; title: string; roomId: string; dueAt: number; graceMinutes: number;
  intervalDays?: number; utcOffsetMinutes?: number; monthDay?: number; billDay?: number; noticeDays?: number[]; currency?: string; expectedMinor?: number;
}
export interface DelegationRule { id: string; definition: DelegationDefinition; roomId?: string; revision?: number; archivedAt?: number; presetId?: string; sourceSceneId?:string }
export interface DelegationCompletion { occurredAt: number; recordedAt: number; performerId?: string; traceId?: string; actualMinor?: number }
export interface DelegationPayment { id: string; amountMinor: number; occurredAt: number }
export interface DelegationOccurrence {
  id: string; ruleId: string; status: 'open' | 'completed' | 'superseded' | 'closed'; revision: number;
  notice: 'scheduled' | 'sent' | 'expired' | 'closed'; noticeIndex: number; deliveryAt: number;
  completion?: DelegationCompletion; cycleKey?: string; dueAt?: number; stage?: number; response?: 'unknown' | 'declined' | 'not_needed';
  amountMinor?: number; payments?: DelegationPayment[]; revoked?: DelegationCompletion[];
}
export interface DelegationDelivery { id: string; occurrenceId: string; noticeIndex: number; roomId: string; at: number }
export interface DelegationState { version: 1; rules: DelegationRule[]; occurrences: DelegationOccurrence[]; deliveries: DelegationDelivery[] }
