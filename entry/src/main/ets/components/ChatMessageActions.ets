import { common } from '@kit.AbilityKit';
import { LifeNote } from '../model/Journal';
import { exportDocument } from '../model/Attachments';
import { exportPhoto } from '../model/DiaryPhotos';
import { exportChatMedia } from '../model/ChatMedia';

export function isChatSystemMessage(note: LifeNote): boolean {
  return ['proactive','chat_rule','future_invite','diary_invite','want_reminder'].includes(note.kind);
}

export function canFavoriteChatMessage(note: LifeNote): boolean {
  return note.kind!=='future_invite' && note.kind!=='diary_invite';
}

export function isChatAttachment(note: LifeNote): boolean {
  return ['file','photo','video','voice'].includes(note.kind);
}

export function saveChatAttachment(context: common.UIAbilityContext, note: LifeNote): Promise<boolean> {
  if (note.kind==='file') return exportDocument(context,note.ref,note.text);
  if (note.kind==='photo') return exportPhoto(context,note.ref);
  return exportChatMedia(context,note.ref,note.kind);
}
