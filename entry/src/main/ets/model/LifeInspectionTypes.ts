export type InspectionOperation = 'define_life_inspection_field' | 'define_life_inspection' | 'start_life_inspection' |
  'confirm_life_inspection_item' | 'close_life_inspection' | 'read_life_inspection_subject';
export type InspectionFieldKind = 'text' | 'date' | 'number' | 'choice';
export interface InspectionField {
  id: string; title: string; kind: InspectionFieldKind; unit?: string; min?: number; max?: number; choices?: string[];
}
export interface InspectionRule {
  id: string; title: string; roomId: string; subjectIds: string[]; fieldIds: string[];
}
export interface InspectionRun {
  id: string; ruleId: string; subjectIds: string[]; startedAt: number; closedAt?: number;
}
export interface InspectionValue { fieldId: string; text?: string; number?: number }
export type InspectionOutcome = 'confirmed' | 'archived';
export interface InspectionConfirmation {
  subjectId: string; subjectRevision: number; outcome: InspectionOutcome; values: InspectionValue[];
}
export interface InspectionFact extends InspectionConfirmation { id: string; runId: string; recordedAt: number }
export interface InspectionState {
  fields: InspectionField[]; rules: InspectionRule[]; runs: InspectionRun[]; facts: InspectionFact[];
}
export interface InspectionHistoryRow {
  id: string; runId: string; ruleId: string; ruleTitle: string; recordedAt: number; outcome: InspectionOutcome; values: InspectionValue[];
}
export interface InspectionSubjectView {
  subjectId: string; title: string; revision: number; archived: boolean; values: InspectionValue[]; history: InspectionHistoryRow[];
}
export interface InspectionCommandFields {
  inspectionField?: InspectionField; inspectionRule?: InspectionRule; inspectionRunId?: string; inspectionConfirmation?: InspectionConfirmation;
}
