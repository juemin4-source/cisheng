export interface HarmonyBookIdentity { id: string; label: string }
export interface HarmonyPairLink { origin: string; notebookId: string; code: string }
export interface HarmonyBinding { origin: string; notebook: HarmonyBookIdentity; deviceId: string }
export interface HarmonyRoomView { id: string; title: string }
export interface HarmonyLineView { id: string; text: string; kind: string; timeLabel: string; replyText: string }
export interface HarmonyChatView { revision: string; rooms: HarmonyRoomView[]; lines: HarmonyLineView[]; older: boolean }
export interface HarmonyDraftWrite { requestId: string; deviceId: string; roomId: string; text: string; targetId: string }
export interface HarmonySendBody { op: string; roomId: string; text: string; targetId?: string }
export interface HarmonyPairBody { notebookId: string; code: string }
export interface HarmonyPairReply { code: string; notebook: HarmonyBookIdentity; token: string; deviceId: string }

export function harmonyUuid(id: string): boolean { return typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id); }
export function harmonySecret(value: string): boolean { return typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value); }
export function harmonyOrigin(value: string): boolean {
  if (typeof value !== 'string' || value.length > 280) return false;
  const match = /^https:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)*)(?::([1-9][0-9]{0,4}))?$/.exec(value);
  return !!match && (!match[2] || Number(match[2]) <= 65535);
}
export function parseHarmonyPair(value: string): HarmonyPairLink | undefined {
  if (value.length > 400 || /\s/.test(value)) return undefined;
  const split=value.split('/#life-harmony=');
  if (split.length !== 2 || !harmonyOrigin(split[0])) return undefined;
  const args=split[1].split('.');
  if (args.length !== 2 || !harmonyUuid(args[0]) || !harmonySecret(args[1])) return undefined;
  return { origin:split[0], notebookId:args[0], code:args[1] };
}

export function harmonySendBody(draft: HarmonyDraftWrite): HarmonySendBody {
  return draft.targetId ? { op:'reply_message', roomId:draft.roomId, text:draft.text, targetId:draft.targetId } :
    { op:'send_message', roomId:draft.roomId, text:draft.text };
}

export function readHarmonyBinding(binding: HarmonyBinding): HarmonyBinding {
  if (!binding || !harmonyOrigin(binding.origin) || !binding.notebook || !harmonyUuid(binding.notebook.id) ||
      !harmonyUuid(binding.deviceId) || typeof binding.notebook.label !== 'string') throw new Error('bad shared notebook binding');
  return binding;
}

export function readHarmonyDraft(draft: HarmonyDraftWrite): HarmonyDraftWrite {
  if (!draft || !harmonyUuid(draft.deviceId) || !harmonyUuid(draft.requestId) || typeof draft.roomId !== 'string' ||
      !draft.roomId || typeof draft.targetId !== 'string' || typeof draft.text !== 'string' || !draft.text.trim() || draft.text.length > 4000) throw new Error('bad pending message');
  return draft;
}
