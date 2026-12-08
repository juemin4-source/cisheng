import type { LifeNote } from './Journal';
export type ChatOperation = 'configure_chat' | 'pin_chat' | 'mute_chat' | 'hide_chat' | 'remove_chat' | 'reply_message' | 'forward_message' | 'move_message' |
  'remove_chat_message' | 'purge_chat_message' | 'favorite_message' | 'save_counter' | 'add_count_event' | 'undo_count_event' |
  'capture_chat_record' | 'link_chat_task' | 'unlink_chat_task' | 'rename_chat_object' | 'clear_file_chat' | 'refresh_chat_rules' | 'set_chat_drawer_link' | 'set_chat_counter' | 'create_task_from_message';
export interface ChatConfig { roomId: string; avatar: string; background: string; backgroundAsset: string; shortcuts: string[]; drawerId: string; drawerIds?: string[]; counterId: string; countDelta: number; timerTitle: string; timerDrawerId: string; timerMinutes: number; observations: boolean; pinned: boolean; muted: boolean; hidden: boolean; revision: number }
export interface ChatCounter { id: string; title: string; unit: string; mode: string; step: number; initial: number; disabled: boolean; revision: number; futureMode?: string }
export interface ChatFact { id: string; roomId: string; at: number; kind: string; title: string; detail: string; comment: string; sourceId: string; counterId: string; delta: number; unit: string; voided: boolean; objectId: string; assetId: string; taskId: string; dueAt: number; delivered: boolean; drawerId?: string; futureName?: string; futureDays?: number }
export interface ChatObject { id: string; title: string }
export interface ChatFavorite { id: string; at: number; note: LifeNote; fact?: ChatFact }
export interface ChatState { configs: ChatConfig[]; facts: ChatFact[]; counters: ChatCounter[]; objects: ChatObject[]; favorites: ChatFavorite[] }
export interface CaptureRecord { kind: string; detail: string; comment: string; objectId: string; dueAt: number }
