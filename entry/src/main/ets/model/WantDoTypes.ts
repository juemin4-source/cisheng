export type WantOperation = 'skip_want_intro' | 'write_first_wishes' | 'save_want_dream' | 'set_want_state' | 'link_want_dream' |
  'collect_dream_inspiration' | 'set_dream_atlas_choice' | 'set_dream_atlas_horizon' | 'record_dream_catalog_browse' | 'remove_want_dream' |
  'save_want_item' | 'convert_want_item' | 'save_want_drawer' | 'archive_want_drawer' | 'remove_empty_want_drawer' |
  'classify_want_trace' | 'save_want_plan' | 'save_want_habit' | 'archive_want_habit' | 'record_want_habit' |
  'save_want_goal_measure' | 'record_want_outcome' | 'undo_want_fact' | 'save_want_reminder' | 'refresh_want_reminders';
export interface WantCommandFields {
  parentId?: string; dreamId?: string; habitId?: string; sourceId?: string; state?: string; itemKind?: string;
  ids?: string[]; wishes?: WantWish[]; planWeek?: string; allocations?: WantAllocation[]; clearCheckpoint?: boolean;
  mode?: string; period?: string; scope?: string; unit?: string; measureFrom?: string; target?: number; step?: number; amount?: number;
  days?: number; time?: string; inspirationId?: string;
}
export interface WantWish { kind: string; title:string }
export interface WantDream { id:string; title:string; why:string; state:string; drawerIds:string[]; updatedAt:number;
  inspirationId?:string; origin?:string; loss?:string; phase?:string; keep?:boolean; boundary?:boolean }
export interface DreamAtlasPreferences { horizon:string; seen:string[] }
export interface WantCondition { mode:string; target:number; unit:string; step:number; period:string; scope:string; drawerId:string }
export interface WantConditionVersion { from:number; condition:WantCondition }
export interface WantHabit { id:string; title:string; archived:boolean; createdAt:number; versions:WantConditionVersion[] }
export interface WantFact { id:string; objectId:string; amount:number; unit:string; at:number; voided?:boolean; sourceId?:string; counterId?:string }
export interface WantMeasure { target:number; unit:string; habitId:string; from:number }
export interface WantAllocation { drawerId:string; hours:number }
export interface WantPlanLine { drawerId:string; hours:number; label:string }
export interface WantPlan { id:string; week:string; capacity:number; at:number; allocations:WantPlanLine[] }
export interface WantRule { objectId:string; roomId:string; enabled:boolean; days:number; time:string; from:number; lastKey?:string; lastDay?:string }
export interface WantMessage { objectId:string; kind:string; title:string; why?:string; value?:number; target?:number; unit?:string; factId?:string; habitId?:string }
export interface WantChange { objectId:string; at:number; text:string }
export interface WantTraceClass { drawerId:string; lineage:string[]; path:string }
export interface WantState { skipped:boolean; dreams:WantDream[]; habits:WantHabit[]; facts:WantFact[]; plans:WantPlan[]; rules:WantRule[]; journey:WantChange[]; atlas?:DreamAtlasPreferences }
