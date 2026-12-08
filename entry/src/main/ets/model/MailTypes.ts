export type LetterType = 'welcome' | 'future' | 'reminder' | 'recall' | 'summary' | 'idea';
export type LetterFolder = 'in' | 'later' | 'archive';
export type DiaryKind = 'fields' | 'free' | 'fragment' | 'mood' | 'photo' | 'letter' | 'scrap';
export interface DiarySlot { id: string; question: string; mode: string; theme: string }
export interface DiaryTemplate { id: string; name: string; description: string; kind: DiaryKind; slots: DiarySlot[]; version: number }
export interface DiaryExtra { theme: string; question: string; index: number }
export interface MailSource {
  id: string; day: string; at: number; roomId: string; room: string; kind: string; title: string; text: string;
  group: string; value: number; unit: string; assetId?: string; traceId?: string;
}
export interface DiaryBlock {
  id: string; kind: string; text?: string; caption?: string; assetId?: string; name?: string;
  sourceIds?: string[]; sources?: MailSource[];
}
export interface DiarySection { id: string; title?: string; blocks: DiaryBlock[] }
export interface DiaryContent { sections: DiarySection[]; mood: number; recipient: string; extra?: DiaryExtra; extraAnswer: string }
export interface DiaryPage {
  id: string; day: string; specialty: string; invited: boolean; revision: number;
  template: DiaryTemplate; draft: DiaryContent; saved?: DiaryContent; pending: boolean; keepTemplate?: boolean;
}
export interface DiarySearchHit { id: string; day: string; specialty: string; templateName: string; content: DiaryContent }
export interface MailPreferences {
  template: string; time: string; invite: boolean; weekdays: number[]; pauseUntil: string;
  bonus: boolean; bonusFrequency: string; vary: boolean; notify: boolean;
  material: boolean; materialExcluded: string[]; recallExcludedRooms: string[];
  nativeAutomatic?: boolean; allowRecall: boolean; recall: boolean; summary: boolean; idea: boolean; weeklyLimit: number;
}
export interface FutureContent { day: string; title: string; text: string; sealed: boolean; kind: string; taskId: string }
export interface FutureDraft { revision: number; content: FutureContent }
export interface ScheduledLetter extends FutureContent { id: string; status: string; deliveredOn?: string }
export interface MailLetter {
  id: string; type: LetterType; title: string; body: string; quote: string; day: string; sourceLabel: string;
  sourceKind: string; sourceId: string; sourceDay?: string; read: boolean; folder: LetterFolder; starred: boolean;
}
export interface MailState {
  prefs: MailPreferences; prefsRevision: number; custom: DiaryTemplate; pages: DiaryPage[]; letters: MailLetter[];
  marked: string[]; recallExcluded: string[]; scheduled: ScheduledLetter[]; futureDraft: FutureDraft;
}
export type MailOperation = 'open_diary' | 'create_special_diary' | 'update_diary_draft' | 'save_diary_page' |
  'discard_diary_draft' | 'select_diary_template' | 'save_mail_preferences' | 'mark_diary_source' |
  'exclude_recall_source' | 'purge_mail_source' | 'remove_mail_source' | 'read_letter' | 'move_letter' | 'star_letter' |
  'update_future_draft' | 'schedule_letter' | 'reschedule_letter' | 'cancel_letter' | 'refresh_mail';
