import { canConnectRoom } from './ChatDrawers.ts';
import { futureBinding } from './Future.ts';
import { defaultProactive } from './Proactive.ts';
import type { LifeApplication } from './LifeApplication';
import type { LifeCommand, LifeOperation, LifeSessionView } from './LifeContracts';
import type { LifeBook, LifeNote } from './Journal';
import type { ChatFact, ChatFavorite } from './ChatTypes';
import type { FutureSource } from './FutureTypes';

export interface PhoneLanOffer { address: string; desktopId: string; code: string; certificate: string }
export interface PhoneLanBinding { address:string; desktopId:string; certificate:string; token:string; revoked:boolean; attachmentIds?:string[] }
export interface PhoneAttachment { id:string; roomId:string; kind:string; name:string; at:number }
export interface PhoneAttachmentSource { item:PhoneAttachment; localName:string }
export interface PhoneLanSnapshot { attachments?:PhoneAttachment[]; book: LifeBook; revision: number; session: LifeSessionView | null; at: number }
export interface PhoneLanJob { kind: string; id: string; command?: LifeCommand; revision?: number; ticket?: string }
export interface PhoneLanResult { id: string; code: string; entityId: string; ticket?: string }
const pairPattern=/^thislife-lan:2:([0-9.]{7,15}):([1-9][0-9]{0,4}):([a-f0-9-]{36}):([A-Za-z0-9_-]{43}):([A-Za-z0-9_-]{250,780})$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const safeId=/^[A-Za-z0-9_:-]{1,100}$/;
export function parsePhoneLanOffer(raw: string): PhoneLanOffer | undefined {
  if (raw.length > 920) return undefined;
  const m=pairPattern.exec(raw);
  if (!m || m[0]!==raw || Number(m[2])>65535 || !uuid.test(m[3])) return undefined;
  const ip=m[1].split('.').map((part: string): number=>Number(part));
  if (ip.length!==4 || ip.join('.')!==m[1] || ip.some((n: number): boolean=>!Number.isInteger(n)||n<0||n>255)) return undefined;
  if (!(ip[0]===10 || (ip[0]===192&&ip[1]===168) || (ip[0]===172&&ip[1]>=16&&ip[1]<=31))) return undefined;
  return {address:m[1]+':'+m[2],desktopId:m[3],code:m[4],certificate:m[5]};
}
const media = ['file','photo','voice','video'];
function workbenchRoom(book:LifeBook,id:string): boolean { return canConnectRoom(book,id); }
function restrictedNote(n: LifeNote, b: LifeBook): boolean {
  return !workbenchRoom(b,n.room)||!!n.hidden||media.includes(n.kind)||n.kind==='diary_invite';
}
// Byte access is independent of the notebook projection and requires an in-memory selection for this connection.
export function phoneAttachment(book:LifeBook,id:string):PhoneAttachmentSource | undefined {
  if(!safeId.test(id))return undefined;
  const n=book.notes.find(x=>x.id===id);
  if(!n||n.hidden||n.room==='daily'||(n.room==='files'?
    !book.rooms.some(r=>r.id==='files')||book.chat?.configs.some(c=>c.roomId==='files'&&c.hidden):!workbenchRoom(book,n.room)))return undefined;
  if(n.sourceId||n.factId)return undefined;
  const photo=n.kind==='photo'&&/^[a-f0-9]{64}\.(png|jpg|webp)$/.test(n.ref);
  const file=n.kind==='file'&&/^[a-z0-9]+-[a-z0-9]+$/.test(n.ref);
  if(!photo&&!file)return undefined;
  const kind=photo?n.ref.endsWith('.jpg')?'jpeg':n.ref.slice(n.ref.lastIndexOf('.')+1):'file';
  const name=photo?n.text.slice(0,100)+'.'+(kind==='jpeg'?'jpg':kind):n.text.slice(0,255);
  return {item:{id:n.id,roomId:n.room,kind:kind,name:name,at:n.at},localName:(photo?'diary-image-':'att-')+n.ref};
}
/** Scoped projection only. The phone keeps mail, attachments, hidden chat, audit and Agent grants. */
export function phoneWorkbenchBook(book: LifeBook): LifeBook {
  const excluded=new Set<string>();
  const facts=new Map<string,ChatFact>();
  for(const f of book.chat?.facts??[])facts.set(f.id,f);
  const candidate = (n:LifeNote): boolean => {
    const f=facts.get(n.factId??'');
    return !restrictedNote(n,book)&&(!f||(!f.assetId&&workbenchRoom(book,f.roomId)&&!media.includes(f.kind)));
  };
  for(const n of book.notes)if(!candidate(n))excluded.add(n.id);
  const notes=new Map<string,LifeNote>();
  for(const n of book.notes)notes.set(n.id,n);
  // Forwarded messages may copy a source's text. A source that disappeared is not implicitly public.
  const wantSources=new Map<string,string>();for(const f of book.want?.facts??[])if(f.sourceId)wantSources.set(f.id,f.sourceId);
  const ownTraceIds=new Set<string>();const privateTraceIds=new Set<string>();
  for(const n of book.notes)if(n.kind==='trace'){
    if(candidate(n))ownTraceIds.add(n.ref);else privateTraceIds.add(n.ref);
  }
  const allowedTrace=(id:string):boolean=>!privateTraceIds.has(id)||ownTraceIds.has(id);
  const memo=new Map<string,boolean>();
  const sourceAllowed = (id:string, seen:Set<string>):boolean=>{
    if(!id)return true;
    if(seen.has(id)||seen.size>=64)return false;
    const saved=memo.get(id);if(saved!==undefined)return saved;
    const n=notes.get(id);
    if(!n||excluded.has(id)||(n.kind==='reference'&&!n.sourceId)||(n.sourceTrace&&!allowedTrace(n.sourceTrace)))return false;
    seen.add(id);
    const allowed=sourceAllowed(n.sourceId??'',seen)&&sourceAllowed(facts.get(n.factId??'')?.sourceId??'',seen)&&
      sourceAllowed(wantSources.get(n.want?.factId??'')??'',seen);
    seen.delete(id);memo.set(id,allowed);return allowed;
  };
  const visible=book.notes.filter((n:LifeNote):boolean=>sourceAllowed(n.id,new Set<string>()));
  const visibleById=new Map<string,LifeNote>();for(const n of visible)visibleById.set(n.id,n);
  const rawById=new Map<string,string>();for(const n of visible)rawById.set(n.id,n.text.slice(0,400));
  const redactQuote=(n:LifeNote):LifeNote=>{
    const reply=visibleById.get(n.replyTo??'');
    n.replyTo=reply?.id;n.replyText=reply?rawById.get(reply.id):undefined;if(n.diaryRevision!==undefined)n.diaryRevision=undefined;return n;
  };
  const filteredRooms=book.rooms.filter(r=>workbenchRoom(book,r.id));
  const availableRooms=new Set<string>(filteredRooms.map(r=>r.id));
  book.rooms=filteredRooms;book.notes=visible.map(redactQuote);
  const finalIds=new Set<string>(book.notes.map(n=>n.id));
  book.traces=book.traces.filter(t=>allowedTrace(t.id));
  book.mail=undefined;
  if(book.chat){
    book.chat.configs=book.chat.configs.filter(c=>availableRooms.has(c.roomId));
    // Asset ids are not usable by the desktop and private backgrounds/portraits stay on device.
    for(const c of book.chat.configs){c.backgroundAsset='';if(c.avatar.length>8)c.avatar='';}
    book.chat.facts=book.chat.facts.filter((f:ChatFact):boolean=>availableRooms.has(f.roomId)&&!f.assetId&&!media.includes(f.kind)&&(!f.sourceId||finalIds.has(f.sourceId)));
    const usableFacts=new Set<string>(book.chat.facts.map(f=>f.id));
    book.chat.favorites=book.chat.favorites.filter((f:ChatFavorite):boolean=>finalIds.has(f.id)&&availableRooms.has(f.note.room)&&(!f.note.sourceId||finalIds.has(f.note.sourceId))&&(!f.note.sourceTrace||allowedTrace(f.note.sourceTrace))&&(!f.fact||usableFacts.has(f.fact.id)));
    for(const f of book.chat.favorites)f.note=redactQuote(f.note);
    const objects=new Set<string>(book.chat.facts.map(f=>f.objectId));book.chat.objects=book.chat.objects.filter(o=>objects.has(o.id));
  }
  if(book.future){
    book.future.sources=book.future.sources.filter((s:FutureSource):boolean=>availableRooms.has(s.roomId));
    const ids=new Set<string>(book.future.sources.map(s=>s.id));
    for(const h of book.future.bindings)h.versions=h.versions.map(v=>ids.has(v.sourceId)?v:{at:v.at,sourceId:'',merge:false});
    book.future.deliveries=book.future.deliveries.filter(d=>finalIds.has(d.noteId));
    book.future.rules=book.future.rules.filter(r=>availableRooms.has(r.roomId));
  }
  if(book.want){
    // Desktop already sees basic dreams, not the separate personal reflection fields.
    book.want.atlas=undefined;
    for(const d of book.want.dreams){d.inspirationId=undefined;d.origin=undefined;d.loss=undefined;d.phase=undefined;d.keep=undefined;d.boundary=undefined;}
    book.want.rules=book.want.rules.filter(r=>availableRooms.has(r.roomId));
    book.want.facts=book.want.facts.filter(f=>!f.sourceId||finalIds.has(f.sourceId));
  }
  // New plan prose is local until a dedicated paired-owner contract ships.
  book.nearPlans=undefined;
  for(const task of book.tasks)task.nearSchedule=undefined;
  const prefs=book.proactive??defaultProactive();
  prefs.notifications=false;book.proactive=prefs;
  if(book.clock&&(!availableRooms.has(book.clock.room)||(book.clock.sourceId&&!finalIds.has(book.clock.sourceId))))book.clock=null;
  return book;
}
export function phoneLanSnapshot(app:LifeApplication):PhoneLanSnapshot {
  const book=phoneWorkbenchBook(app.ownerView());
  const session=book.clock?app.runOwner({op:'get_active_session'}).session??null:null;
  return {book:book,revision:app.ownerAuditLast(),session:session,at:Date.now()};
}
const workbenchOps: LifeOperation[] = [
  'send_message','reply_message','edit_message','create_room','pin_chat','mute_chat','configure_chat',
  'favorite_message','forward_message','move_message','remove_chat_message','set_chat_drawer_link','set_chat_counter',
  'save_counter','add_count_event','undo_count_event','capture_chat_record','rename_chat_object','link_chat_task','unlink_chat_task','create_task_from_message',
  'create_drawer','create_task','set_task_done','start_session','pause_session','resume_session','finish_session','discard_session','confirm_trace','set_week_budget',
  'skip_want_intro','write_first_wishes','save_want_dream','set_want_state','link_want_dream','save_want_item','convert_want_item','save_want_drawer',
  'archive_want_drawer','remove_empty_want_drawer','classify_want_trace','save_want_plan','save_want_habit','archive_want_habit','record_want_habit',
  'save_want_goal_measure','record_want_outcome','undo_want_fact','save_want_reminder',
  'create_observation','add_observations','manage_observation','save_observation_draft','save_observation_birth','save_observation_answer','bind_observation_source',
  'unbind_observation_source','record_observation','edit_observation_record','undo_observation_record','set_observation_invites','set_observation_invite_budget','add_observation_want',
  'set_history_source','add_history_trace','revise_history_trace','submit_future_answer'
];
const noteOps: LifeOperation[] = ['reply_message','edit_message','favorite_message','forward_message','move_message','remove_chat_message','link_chat_task','unlink_chat_task','create_task_from_message'];
export function phoneLanIntent(job: PhoneLanJob): string { return JSON.stringify(job.command??{}); }
export function phoneAllowsCommand(book:LifeBook,c:LifeCommand):boolean {
  if(!workbenchOps.includes(c.op)||c.chatMaterial!==undefined||c.chatRecall!==undefined||c.expectedMailRevision!==undefined||c.inspirationId!==undefined)return false;
  if(c.roomId&&!book.rooms.some(r=>r.id===c.roomId))return false;
  if(c.chatConfig&&(c.chatConfig.avatar.length>8||c.chatConfig.backgroundAsset))return false;
  if(c.op==='save_want_reminder'&&!c.roomId&&!book.rooms.some(r=>r.id==='life'))return false;
  const note=(id:string|undefined):boolean=>!!id&&book.notes.some(n=>n.id===id);
  if(noteOps.includes(c.op)&&!note(c.targetId))return false;
  if((c.op==='forward_message'||c.op==='move_message')&&!book.rooms.some(r=>r.id===c.destinationId)) return false;
  if(c.captureRecord&&(media.includes(c.captureRecord.kind)||(!!c.targetId&&!note(c.targetId))))return false;
  if(c.op==='start_session'&&c.sourceId&&!note(c.sourceId))return false;
  if((c.op==='pause_session'||c.op==='resume_session'||c.op==='finish_session'||c.op==='discard_session')&&(!book.clock||!c.sessionId))return false;
  if((c.op==='confirm_trace'||c.op==='classify_want_trace'||c.op==='revise_history_trace')&&!book.traces.some(t=>t.id===c.targetId))return false;
  if(c.op==='undo_count_event'&&!note(c.targetId)&&!book.chat?.facts.some(f=>f.id===c.targetId))return false;
  if(c.op==='undo_want_fact'&&!book.want?.facts.some(f=>f.id===c.targetId))return false;
  if(c.op==='edit_observation_record'||c.op==='undo_observation_record'){
    if(!book.future?.sources.some(s=>s.id===c.sourceId))return false;
    if(!book.chat?.facts.some(f=>f.id===c.targetId)&&!book.traces.some(t=>t.id===c.targetId))return false;
  }
  if(c.op==='record_observation'&&(!book.future||futureBinding(book.future,c.targetId??'')?.id!==c.sourceId))return false;
  if(c.op==='record_observation'&&c.destinationId&&!note(c.destinationId))return false;
  if(c.op==='record_want_habit'&&c.sourceId&&!note(c.sourceId))return false;
  if(c.op==='set_history_source'&&c.targetId!=='want'&&c.targetId!=='future'&&c.targetId!=='unassigned'&&!book.rooms.some(r=>'room:'+r.id===c.targetId))return false;
  return true;
}
export function applyPhoneLanJob(app: LifeApplication, desktopId: string, job: PhoneLanJob, digest: string): PhoneLanResult {
  const result: PhoneLanResult={id:job.id,code:'INVALID_ARGUMENT',entityId:''};
  if (!uuid.test(desktopId) || !safeId.test(job.id)) return result;
  const scope='harmony:lan:'+desktopId;
  if (job.kind==='receipt') {
    const receipt=app.ownerClientReceipt(scope,job.id);
    return {id:job.id,code:receipt.code,entityId:receipt.entityId??''};
  }
  const command=job.command;
  if(job.kind!=='command'||!command||!Number.isSafeInteger(job.revision))return result;
  const book=app.ownerView();
  const binding=book.future?futureBinding(book.future,command.targetId??''):undefined;
  if(binding&&!workbenchRoom(book,binding.roomId)&&['bind_observation_source','unbind_observation_source','set_observation_invites'].includes(command.op))return {id:job.id,code:'FORBIDDEN',entityId:''};
  const oldConfig=command.op==='configure_chat'?book.chat?.configs.find(c=>c.roomId===command.roomId):undefined;
  const oldAvatar=oldConfig?.avatar??'', oldBackground=oldConfig?.backgroundAsset??'';
  if(!phoneAllowsCommand(phoneWorkbenchBook(book),command))return {id:job.id,code:'FORBIDDEN',entityId:''};
  // A retry of an already committed request is checked against the original digest by LifeApplication.
  if(job.revision!==app.ownerAuditLast()&&app.ownerClientReceipt(scope,job.id).code!=='OK')return {id:job.id,code:'CONFLICT',entityId:''};
  // Hash the command as received; protected appearance values are carried forward only at execution.
  const config=command.chatConfig;
  const allowed:LifeCommand=config&&oldConfig?{
    ...command,chatConfig:{...config,avatar:oldAvatar.length>8?oldAvatar:config.avatar,backgroundAsset:oldBackground}
  }:command;
  const reply=app.runPhoneWorkbench(scope,allowed,job.id,digest);
  return {id:job.id,code:reply.code,entityId:reply.entityId??''};
}
