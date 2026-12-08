// Planning layout and links only: tasks, goals, drawers and traces keep their original identities.
export interface NearSchedule {start:string; end:string; time:string}
export interface NearBlockSpec {type:string; title:string; columns?:string[]; labels?:string[]; rows?:number; actionable?:boolean}
export interface NearSampleBlock extends NearBlockSpec { sample?:string[][] }
export interface NearTemplate {id:string; name:string; category:string; desc:string; periodKind?:string; blocks:NearSampleBlock[]}
export interface NearBlock extends NearBlockSpec {id:string; cells:string[][]; taskIds:string[]}
export interface NearPeriod {kind:string; start:string; end:string}
export interface NearEntry {at:number; text:string; kind:string}
export interface NearPlan {id:string; title:string; state:string; drawerId:string; goalIds:string[]; templateId:string;
  period?:NearPeriod; checkpoint:string; entries:NearEntry[]; taskIds:string[]; blocks:NearBlock[];
  revision:number; updatedAt:number; layoutUndo?:NearBlock[]}
export interface NearPlanState {plans:NearPlan[]; templates:NearTemplate[]; favorites:string[]; recent:string[]}
export interface NearPlanInput {revision?:number; templateId?:string; goalIds?:string[]; start?:string; end?:string; time?:string;
  blockId?:string; blockType?:string; cells?:string[][]; columns?:string[]; taskUpdatedAt?:number}
export type NearPlanOperation = 'create_near_plan'|'edit_near_plan'|'set_near_plan_state'|'save_near_plan_checkpoint'|'add_near_plan_note'|
  'edit_near_plan_layout'|'write_near_plan_block'|'undo_near_plan_layout'|'create_near_plan_task'|'link_near_plan_task'|
  'unlink_near_plan_task'|'schedule_near_plan_task'|'save_near_plan_template'|'favorite_near_plan_template';
