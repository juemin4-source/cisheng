import { canConnectRoom, roomDrawerIds, roomHasDrawer, roomDefaultDrawer } from './ChatDrawers.ts';
import { dateKey, MAX_COUNTDOWN_MINUTES } from './Journal.ts';
import type { LifeBook, LifeNote } from './Journal';
import { freshMail } from './Mail.ts';
import type { LifeCommand, LifeReply, LifeRuntime } from './LifeContracts';
import type { DiaryBlock } from './MailTypes';
import type { ChatConfig, ChatCounter, ChatFact, ChatObject, ChatState } from './ChatTypes';

const builtins=['life','daily','books','files','work','sport','things'];
export const chatTools=['photo','camera','voice','file','timer','intent','count','place','thing','reminder','future','diary','quote'];
export const chatAssetPattern=/^[a-f0-9]{64}\.(file|ogg|webm|mp4|vmp4|vwebm)$/;
const backgrounds=['paper','plain','sage','rose'];
function token(value: string): boolean { return typeof value==='string' && /^[A-Za-z0-9_:-]{1,100}$/.test(value); }
function text(value: string, max: number, blank: boolean = false): boolean { return typeof value==='string'&&value.length<=max&&(blank||!!value.trim()); }
function integer(value: number, lo: number, hi: number): boolean { return Number.isSafeInteger(value)&&value>=lo&&value<=hi; }
function ok(id: string = '', changed: boolean = true): LifeReply { return {code:'OK',entityId:id,changed:changed}; }
function freshChat(): ChatState { return {configs:[],facts:[],counters:[],objects:[],favorites:[]}; }
export function chatState(book: LifeBook): ChatState { return book.chat??freshChat(); }
export function defaultChat(roomId: string): ChatConfig { return {roomId:roomId, avatar:'',background:'paper',backgroundAsset:'',shortcuts:[],drawerId:'',counterId:'',countDelta:1,timerTitle:'',timerDrawerId:'',timerMinutes:0,observations:false,pinned:roomId==='life',muted:false,hidden:false,revision:0}; }
function setConfig(s: ChatState, c: ChatConfig): void { s.configs=s.configs.filter(x=>x.roomId!==c.roomId);s.configs.push(c); }
function chatConfig(s: ChatState,id: string): ChatConfig { return s.configs.find(x=>x.roomId===id)??defaultChat(id); }
export function chatFact(book: LifeBook,n: LifeNote): ChatFact | undefined { return book.chat?.facts.find(f=>f.id===(n.factId??n.id)); }
export function counterTotal(s: ChatState, c: ChatCounter, day: string = ''): number {
  if(c.futureMode==='unique'){
    const names=new Set<string>();
    for(const f of s.facts)if(!f.voided&&f.counterId===c.id&&f.futureName&&(!day||dateKey(f.at)===day))names.add(f.futureName.trim().toLowerCase());
    return names.size;
  }
  return (day?0:c.initial)+s.facts.reduce((sum: number,f: ChatFact): number=>sum+(!f.voided&&f.counterId===c.id&&(!day||dateKey(f.at)===day)?f.delta:0),0);
}
function validConfig(b: LifeBook,s: ChatState,c: ChatConfig): boolean {
  return text(c.avatar,72,true)&&(!c.avatar||c.avatar.length<=8||/^[a-f0-9]{64}\.(png|jpg|webp)$/.test(c.avatar))&&backgrounds.includes(c.background)&&Array.isArray(c.shortcuts)&&c.shortcuts.length<=3&&
    new Set(c.shortcuts).size===c.shortcuts.length&&c.shortcuts.every(k=>chatTools.includes(k))&&
    (c.drawerId===''||b.drawers.some(d=>d.id===c.drawerId))&&(c.counterId===''||s.counters.some(x=>x.id===c.counterId&&!x.disabled))&&
    (c.timerDrawerId===''||b.drawers.some(d=>d.id===c.timerDrawerId))&&integer(c.countDelta,-100000,100000)&&c.countDelta!==0&&text(c.timerTitle,80,true)&&integer(c.timerMinutes,0,MAX_COUNTDOWN_MINUTES);
}
function setRoomPrefs(b: LifeBook, id: string, material: boolean, recall: boolean): void {
  const m=b.mail??freshMail(b);
  m.prefs.materialExcluded=m.prefs.materialExcluded.filter(x=>x!==id);
  if(!material)m.prefs.materialExcluded.push(id);
  m.prefs.recallExcludedRooms=m.prefs.recallExcludedRooms.filter(x=>x!==id);
  if(!recall)m.prefs.recallExcludedRooms.push(id);
  m.prefsRevision++;b.mail=m;
}
function removeMark(b: LifeBook,id: string): void { if(b.mail)b.mail.marked=b.mail.marked.filter(x=>x!==id); }
function canTarget(n: LifeNote | undefined): boolean { return !!n && n.room!=='daily' && n.hidden!==true; }
export function visibleChatNote(book:LifeBook,id:string):LifeNote|undefined {
  const note=book.notes.find(n=>n.id===id);
  return note&&canTarget(note)&&visibleRoom(book,chatState(book),note.room)?note:undefined;
}
export function chatNoteLabel(book:LifeBook,n:LifeNote):string{
  if(n.kind==='intent'||n.kind==='task'||n.kind==='task_completed'){
    const id=n.kind==='intent'?chatFact(book,n)?.taskId:n.ref;
    const task=id?book.tasks.find(t=>t.id===id):undefined;
    if(task)return task.title+(n.kind==='task_completed'?' · 已完成':'');
  }
  return n.text;
}
export function fileChatCleanupCandidates(book:LifeBook):LifeNote[] {
  const state=chatState(book);
  return book.notes.filter(n=>n.room==='files'&&!n.hidden&&['file','photo','voice','video'].includes(n.kind)&&
    !state.favorites.some(f=>f.id===n.id)&&!book.mail?.marked.includes(n.id));
}
function visibleRoom(b: LifeBook,s: ChatState,id: string): boolean { return id!=='daily'&&b.rooms.some(r=>r.id===id)&&!chatConfig(s,id).hidden; }
const taskSourceKinds=['text','photo','video','voice','file','trace','count','place','thing','quote','reminder','reference'];
function taskChat(b: LifeBook,s: ChatState,id: string): boolean { return id!=='files'&&visibleRoom(b,s,id); }
function taskSource(b: LifeBook,s: ChatState,n: LifeNote): boolean {
  return canTarget(n)&&taskChat(b,s,n.room)&&taskSourceKinds.includes(n.kind)&&chatFact(b,n)?.kind!=='intent';
}
export function canLinkChatTask(b: LifeBook,n: LifeNote): boolean { return taskSource(b,chatState(b),n); }
function taskCard(s: ChatState,n: LifeNote): ChatFact | undefined {
  return n.kind==='intent'&&n.factId?s.facts.find(f=>f.id===n.factId&&f.kind==='intent'):undefined;
}
export function chatTaskSessionSource(b: LifeBook, room: string, source: string, taskId: string): boolean {
  const s=chatState(b), n=b.notes.find(x=>x.id===source);
  return !!n&&!n.hidden&&n.room===room&&taskChat(b,s,room)&&taskCard(s,n)?.taskId===taskId;
}
function appendFactNote(b: LifeBook,s: ChatState,f: ChatFact,rt: LifeRuntime): string {
  const kind=f.kind;
  const label=kind==='count'?(f.futureName||f.title)+' '+(f.delta>0?'+':'')+f.delta+' '+f.unit:f.title;
  const id=rt.id();
  b.notes.push({id:id,room:f.roomId,kind:kind,text:label,ref:f.assetId||f.taskId,at:f.at,factId:f.id});
  const source=b.notes.find(n=>n.id===f.sourceId&&n.room===f.roomId&&!n.hidden);
  if(source&&source.kind==='future_invite'){const note=b.notes[b.notes.length-1];note.replyTo=source.id;note.replyText=source.text;}
  s.facts.push(f);return id;
}
function factTemplate(id: string, room: string, kind: string, title: string, now: number): ChatFact {
  return {id:id,roomId:room,kind:kind,title:title,at:now,detail:'',comment:'',sourceId:'',counterId:'',delta:0,unit:'',voided:false,objectId:'',assetId:'',taskId:'',dueAt:0,delivered:false};
}

export function addFutureCount(b: LifeBook,id: string,room: string,delta: number,at: number,name: string,memo: string,days: number | undefined,invitation: string,rt: LifeRuntime): LifeReply {
  const s=chatState(b), co=s.counters.find(x=>x.id===id&&!x.disabled&&x.mode==='event');
  if(!co||!taskChat(b,s,room))return {code:'NOT_FOUND'};
  if(!integer(delta,1,100000))return {code:'INVALID_ARGUMENT'};
  if((co.futureMode==='named'||co.futureMode==='unique')&&(!name||delta!==1))return {code:'INVALID_ARGUMENT'};
  const f=factTemplate(rt.id(),room,'count',co.title,at);f.counterId=id;f.delta=delta;f.unit=co.unit;f.futureName=name;f.futureDays=days;f.comment=memo;f.sourceId=invitation;
  return ok(appendFactNote(b,s,f,rt));
}

function purge(b: LifeBook,s: ChatState,n: LifeNote): LifeReply {
  const key=n.kind==='reference'?'':n.factId;
  const trace=n.kind==='trace'?n.ref:'';
  const linked=new Set<string>([n.id]);
  for (const x of b.notes) if ((key&&x.factId===key)||(trace&&(x.sourceTrace===trace||x.kind==='trace'&&x.ref===trace)))linked.add(x.id);
  for (const item of s.favorites) if ((key&&item.note.factId===key)||(trace&&(item.note.sourceTrace===trace||item.note.kind==='trace'&&item.note.ref===trace)))linked.add(item.id);
  let count=0;
  while(count!==linked.size) { count=linked.size; for(const x of b.notes)if(x.kind==='reference'&&x.sourceId&&linked.has(x.sourceId))linked.add(x.id);
    for(const f of s.favorites)if(f.note.kind==='reference'&&f.note.sourceId&&linked.has(f.note.sourceId))linked.add(f.id); }
  const fact=s.facts.find(f=>f.id===key);
  if(fact?.kind==='count'&&!fact.voided){
    const co=s.counters.find(c=>c.id===fact.counterId);
    if(co?.mode==='stock'&&counterTotal(s,co)-fact.delta<0)return {code:'CONFLICT'};
  }
  if(key)s.facts=s.facts.filter(f=>f.id!==key);
  if(trace)b.traces=b.traces.filter(t=>t.id!==trace);
  // A chat card is a reference to a task, not ownership of its records.
  const clock=b.clock;if(clock?.sourceId&&linked.has(clock.sourceId))clock.sourceId=undefined;
  const unhook=(x: LifeNote): void=>{ if(x.replyTo&&linked.has(x.replyTo)){x.replyTo=undefined;x.replyText=undefined;}
    if(x.sourceId&&linked.has(x.sourceId))x.sourceId=undefined; };
  b.notes=b.notes.filter(x=>!linked.has(x.id));for(const x of b.notes)unhook(x);
  s.favorites=s.favorites.filter(x=>!linked.has(x.id));for(const x of s.favorites){unhook(x.note);if(x.fact?.sourceId&&linked.has(x.fact.sourceId))x.fact.sourceId='';}
  for(const f of s.facts)if(linked.has(f.sourceId))f.sourceId='';
  if(b.mail){
    const m=b.mail;
    m.marked=m.marked.filter(x=>!linked.has(x));m.recallExcluded=m.recallExcluded.filter(x=>!linked.has(x));
    m.letters=m.letters.filter(l=>!(l.sourceKind==='record'&&linked.has(l.sourceId)));
    for(const p of m.pages){
      let modified=false;
      for(const sec of p.draft.sections.concat(p.saved?.sections??[])){
        const left: DiaryBlock[]=[];
        for(const x of sec.blocks){
          const ids=x.sourceIds;
          if(!ids?.some(id=>linked.has(id))){left.push(x);continue;}
          modified=true;
          x.sourceIds=ids.filter(id=>!linked.has(id));
          x.sources=x.sources?.filter(source=>!linked.has(source.id));
          if(x.sourceIds.length)left.push(x);
        }
        sec.blocks=left;
      }
      if(modified)p.revision++;
    }
  }
  return ok(n.id);
}

export function applyChat(book: LifeBook,c: LifeCommand,now: number,rt: LifeRuntime): LifeReply {
  const s=chatState(book), out=apply(book,s,c,now,rt);
  if(out.changed)book.chat=s;return out;
}
function apply(b: LifeBook,s: ChatState,c: LifeCommand,now: number,rt: LifeRuntime): LifeReply {
  const id=c.targetId??'',room=c.roomId??'',dest=c.destinationId??'', title=c.title??'', value=c.text??'';
  const row=b.rooms.find(r=>r.id===room), n=b.notes.find(x=>x.id===id);
  switch(c.op){
    case 'configure_chat': {
      if(!row)return {code:'NOT_FOUND'};
      const p=c.chatConfig, old=chatConfig(s,room);
      if(!p||!text(title,80)||!validConfig(b,s,p)||typeof p.observations!=='boolean')return {code:'INVALID_ARGUMENT'};
      if((p.avatar.length>8&&rt.mailImageExists?.(p.avatar)!==true)||(p.backgroundAsset&&(!/^[a-f0-9]{64}\.(png|jpg|webp)$/.test(p.backgroundAsset)||rt.mailImageExists?.(p.backgroundAsset)!==true)))return {code:'INVALID_ARGUMENT'};
      if(old.revision!==p.revision||(c.expectedMailRevision!==undefined&&c.expectedMailRevision!==(b.mail?.prefsRevision??0)))return {code:'CONFLICT'};
      row.title=title.trim();
      setConfig(s,{roomId:room,avatar:p.avatar.trim(),background:p.background,backgroundAsset:p.backgroundAsset,shortcuts:p.shortcuts.slice(),drawerId:p.drawerId,drawerIds:old.drawerIds,
        counterId:p.counterId,countDelta:p.countDelta,timerTitle:p.timerTitle.trim(),timerDrawerId:p.timerDrawerId,timerMinutes:p.timerMinutes,observations:p.observations,revision:old.revision+1,pinned:old.pinned,muted:old.muted,hidden:old.hidden});
      if(c.chatMaterial!==undefined&&c.chatRecall!==undefined&&room!=='daily'&&room!=='files')setRoomPrefs(b,room,c.chatMaterial,c.chatRecall);
      return ok(room);
    }
    case 'set_chat_drawer_link': {
      if(!canConnectRoom(b,room))return {code:'NOT_FOUND'};
      const cfg=chatConfig(s,room), drawer=c.drawerId??'', action=c.linkAction;
      const ids=roomDrawerIds(cfg);
      if(action==='clear_default'){
        cfg.drawerIds=ids;cfg.drawerId='';cfg.timerDrawerId='';
      }else if(action==='unlink'){
        if(!ids.includes(drawer))return ok(room,false);
        cfg.drawerIds=ids.filter(x=>x!==drawer);
        if(cfg.drawerId===drawer)cfg.drawerId='';
        if(cfg.timerDrawerId===drawer)cfg.timerDrawerId='';
      }else if(action==='link'||action==='default'){
        if(!b.drawers.some(d=>d.id===drawer&&!d.archived&&d.id!=='u'))return {code:'NOT_FOUND'};
          if(!ids.includes(drawer))ids.push(drawer);
        cfg.drawerIds=ids;
        if(action==='default'){cfg.drawerId=drawer;cfg.timerDrawerId='';}
      }else return {code:'INVALID_ARGUMENT'};
      cfg.revision++;setConfig(s,cfg);return ok(room);
    }
    case 'set_chat_counter': {
      if(!canConnectRoom(b,room))return {code:'NOT_FOUND'};
      const cfg=chatConfig(s,room), co=s.counters.find(x=>x.id===id&&!x.disabled&&!x.futureMode&&!b.future?.sources.some(src=>src.counterId===x.id));
      if(!id){cfg.counterId='';cfg.countDelta=1;}
      else if(co){cfg.counterId=co.id;cfg.countDelta=co.step;}
      else return {code:'NOT_FOUND'};
      cfg.revision++;setConfig(s,cfg);return ok(room);
    }
    case 'pin_chat': case 'mute_chat': case 'hide_chat': {
      if(!row)return {code:'NOT_FOUND'};
      if(typeof c.done!=='boolean'||(c.op==='hide_chat'&&room==='daily'))return {code:'INVALID_ARGUMENT'};
      const config=chatConfig(s,room);
      if(c.op==='pin_chat')config.pinned=c.done;else if(c.op==='mute_chat')config.muted=c.done;else config.hidden=c.done;
      config.revision++;setConfig(s,config);return ok(room);
    }
    case 'remove_chat': {
      if(!row)return {code:'NOT_FOUND'};
      if(builtins.includes(room)||c.done!==true)return {code:'FORBIDDEN'};
      if(dest && (dest===room||!visibleRoom(b,s,dest)))return {code:'INVALID_ARGUMENT'};
      if(!dest&&b.clock?.room===room)return {code:'CONFLICT'};
      for(const note of b.notes)if(note.room===room){
        if(dest)note.room=dest;else {note.hidden=true; removeMark(b,note.id);}
      }
      if(dest){if(b.clock?.room===room)b.clock.room=dest; for(const f of s.facts)if(f.roomId===room)f.roomId=dest;}
      for(const rule of b.want?.rules??[])if(rule.roomId===room){
        rule.roomId=dest||'life';
        if(!dest)rule.enabled=false;
      }
      for(const source of b.future?.sources??[])if(source.roomId===room)source.roomId=dest||'life';
      for(const rule of b.future?.rules??[])if(rule.roomId===room){rule.roomId=dest||'life';if(!dest){rule.record=false;rule.repeat=false;}}
      b.rooms=b.rooms.filter(r=>r.id!==room);s.configs=s.configs.filter(x=>x.roomId!==room);
      if(b.mail){b.mail.prefs.materialExcluded=b.mail.prefs.materialExcluded.filter(x=>x!==room);b.mail.prefs.recallExcludedRooms=b.mail.prefs.recallExcludedRooms.filter(x=>x!==room);b.mail.prefsRevision++;}
      return ok(room);
    }
    case 'reply_message': {
      if(!n||!canTarget(n)||n.room!==room||!visibleRoom(b,s,room))return {code:'NOT_FOUND'};
      if(!text(value,4000))return {code:'INVALID_ARGUMENT'};
      const newId=rt.id();b.notes.push({id:newId,room:room,text:value.trim(),at:now,kind:'text',ref:'',replyTo:n.id,replyText:n.text.slice(0,400)});return ok(newId);
    }
    case 'forward_message': case 'move_message': {
      if(!n||!canTarget(n)||!visibleRoom(b,s,n.room))return {code:'NOT_FOUND'};
      if(n.kind==='proactive'||n.kind==='chat_rule'||n.kind==='want_reminder'||n.kind==='future_invite'||n.kind==='diary_invite'||!visibleRoom(b,s,dest)||dest===n.room)return {code:'FORBIDDEN'};
      if(c.op==='move_message'){n.room=dest;return ok(id);}
      const newId=rt.id();
      b.notes.push({id:newId,room:dest,text:n.text,at:now,kind:'reference',ref:'',sourceId:n.id,factId:n.factId,sourceTrace:n.kind==='trace'?n.ref:n.sourceTrace});return ok(newId);
    }
    case 'remove_chat_message': {
      if(!n||!canTarget(n))return {code:'NOT_FOUND'};
      n.hidden=true;removeMark(b,id);return ok(id);
    }
    case 'purge_chat_message': {
      if(c.done!==true)return {code:'INVALID_ARGUMENT'};
      const source=n??s.favorites.find(f=>f.id===id)?.note;
      if(!source||source.room==='daily'||source.kind==='proactive'||source.kind==='chat_rule'||source.kind==='future_invite'||source.kind==='diary_invite')return {code:'FORBIDDEN'};
      return purge(b,s,source);
    }
    case 'favorite_message': {
      if(typeof c.done!=='boolean')return {code:'INVALID_ARGUMENT'};
      if(c.done){
        if(!n||!canTarget(n)||(n.kind==='future_invite'||n.kind==='diary_invite'))return {code:'NOT_FOUND'};
        if(s.favorites.some(f=>f.id===id))return ok(id,false);
        const fact=chatFact(b,n);
        s.favorites.push({id:id,at:now,note:JSON.parse(JSON.stringify(n)) as LifeNote,fact:fact?JSON.parse(JSON.stringify(fact)) as ChatFact:undefined});
      }else s.favorites=s.favorites.filter(f=>f.id!==id);
      return ok(id);
    }
    case 'save_counter': {
      const p=c.chatCounter, existing=s.counters.find(x=>x.id===id);
      if(id&&!existing||room&&(id||!canConnectRoom(b,room)))return {code:'NOT_FOUND'};
      if(!p||!text(p.title,60)||!text(p.unit,12)||!['sum','stock','event'].includes(p.mode)||!integer(p.step,1,100000)||
        !integer(p.initial,0,1000000000)||typeof p.disabled!=='boolean')return {code:'INVALID_ARGUMENT'};
      if(existing&&existing.revision!==p.revision)return {code:'CONFLICT'};
      if(existing&&(existing.futureMode||b.future?.sources.some(src=>src.counterId===id)||s.facts.some(f=>f.counterId===id))&&(p.mode!==existing.mode||p.unit.trim()!==existing.unit||p.initial!==existing.initial))return {code:'CONFLICT'};
      const next: ChatCounter={id:existing?.id??rt.id(),title:p.title.trim(),unit:p.unit.trim(),mode:p.mode,initial:p.mode==='stock'?p.initial:0,step:p.step,disabled:p.disabled,revision:(existing?.revision??0)+1,futureMode:existing?.futureMode};
      s.counters=s.counters.filter(x=>x.id!==next.id);s.counters.push(next);
      if(next.disabled)for(const cfg of s.configs)if(cfg.counterId===next.id){cfg.counterId='';cfg.revision++;}
      if(room&&!next.disabled){const cfg=chatConfig(s,room);cfg.counterId=next.id;cfg.countDelta=next.step;cfg.revision++;setConfig(s,cfg);}
      return ok(next.id);
    }
    case 'add_count_event': {
      const co=s.counters.find(x=>x.id===id&&!x.disabled), delta=c.capacity??0;
      if(!co||!visibleRoom(b,s,room)||room==='files')return {code:'NOT_FOUND'};
      if(co.futureMode==='named'||co.futureMode==='unique')return {code:'INVALID_ARGUMENT'};
      if(!integer(delta,-100000,100000)||delta===0||co.mode==='event'&&delta<0)return {code:'INVALID_ARGUMENT'};
      if(co.mode==='stock'&&counterTotal(s,co)+delta<0)return {code:'CONFLICT'};
      if(c.drawerId&&!roomHasDrawer(b,room,c.drawerId))return {code:'NOT_FOUND'};
      const f=factTemplate(rt.id(),room,'count',co.title,now);f.counterId=id;f.delta=delta;f.unit=co.unit;
      f.drawerId=(c.drawerId??(chatConfig(s,room).counterId===id?roomDefaultDrawer(b,room):''))||undefined;
      return ok(appendFactNote(b,s,f,rt));
    }
    case 'undo_count_event': {
      const f=s.facts.find(x=>x.id===(n?.factId??id)&&x.kind==='count');
      if(!f)return {code:'NOT_FOUND'};if(f.voided)return ok(f.id,false);
      const co=s.counters.find(x=>x.id===f.counterId);
      if(co?.mode==='stock'&&counterTotal(s,co)-f.delta<0)return {code:'CONFLICT'};
      f.voided=true;
      for(const x of b.notes)if(x.factId===f.id)removeMark(b,x.id);
      return ok(f.id);
    }
    case 'link_chat_task': {
      const taskId=c.taskId??'';
      if(!token(taskId)||!token(id)||!token(room))return {code:'INVALID_ARGUMENT'};
      if(!n||n.room!==room||!taskSource(b,s,n))return {code:'NOT_FOUND'};
      const task=b.tasks.find(t=>t.id===taskId);if(!task)return {code:'NOT_FOUND'};
      const previous=s.facts.find(f=>f.kind==='intent'&&f.sourceId===id&&f.taskId===taskId);
      const card=previous?b.notes.find(x=>x.kind==='intent'&&x.factId===previous.id):undefined;
      if(card)return ok(card.id,false);
      const f=factTemplate(rt.id(),room,'intent',task.title,now);f.sourceId=id;f.taskId=taskId;
      return ok(appendFactNote(b,s,f,rt));
    }
    case 'unlink_chat_task': {
      if(!token(id))return {code:'INVALID_ARGUMENT'};
      const f=n?taskCard(s,n):undefined;
      if(!n||!f)return {code:'NOT_FOUND'};
      if(!f.taskId)return ok(id,false);
      f.taskId='';n.ref='';
      for(const item of s.favorites)if(item.fact?.id===f.id){item.fact.taskId='';if(item.note.kind==='intent')item.note.ref='';}
      const clock=b.clock;if(clock?.sourceId===n.id)clock.sourceId=undefined;
      return ok(id);
    }
    case 'capture_chat_record': {
      const p=c.captureRecord, drawer=c.drawerId??'';
      if(!p||!visibleRoom(b,s,room)||!text(title,4000)||!text(p.detail,600,true)||!text(p.comment,1200,true)||!text(p.objectId,100,true)||
        !['intent','quote','place','thing','reminder','file','voice','video'].includes(p.kind))return {code:'INVALID_ARGUMENT'};
      if(room==='files'&&!['file','voice','video'].includes(p.kind))return {code:'FORBIDDEN'};
      if(drawer&&!b.drawers.some(d=>d.id===drawer))return {code:'NOT_FOUND'};
      if(id&&!['file','voice','video'].includes(p.kind)&&(!n||!canTarget(n)||n.room!==room))return {code:'NOT_FOUND'};
      const f=factTemplate(rt.id(),room,p.kind,title.trim(),now);f.detail=p.detail.trim();f.comment=p.comment.trim();
      if(p.kind==='intent'){
        if(!text(title,80))return {code:'INVALID_ARGUMENT'};
        f.taskId=rt.id();b.tasks.push({id:f.taskId,title:f.title,drawer:drawer||'u',done:false,bookmark:'',createdAt:now});
      } else if(p.kind==='thing'){
        if(!f.detail||!text(title,100))return {code:'INVALID_ARGUMENT'};
        const obj=s.objects.find(o=>o.id===p.objectId);
        if(p.objectId&&!obj)return {code:'NOT_FOUND'};
        const next: ChatObject=obj??{id:rt.id(),title:f.title};if(!obj)s.objects.push(next);
        f.objectId=next.id;f.title=next.title;
      } else if(p.kind==='reminder'){
        if(!integer(p.dueAt,now+1,now+315360000000))return {code:'INVALID_ARGUMENT'};
        f.dueAt=p.dueAt;
      } else if(p.kind==='file'||p.kind==='voice'||p.kind==='video'){
        if(!chatAssetPattern.test(id)||!(p.kind==='file'?id.endsWith('.file'):p.kind==='video'?/\.v(?:mp4|webm)$/.test(id):/\.(?:ogg|mp4|webm)$/.test(id))||rt.chatAssetExists?.(id)!==true)return {code:'INVALID_ARGUMENT'};
        f.assetId=id;
      }
      if(!f.assetId)f.sourceId=id;
      return ok(appendFactNote(b,s,f,rt));
    }
    case 'rename_chat_object': {
      const o=s.objects.find(x=>x.id===id);if(!o)return {code:'NOT_FOUND'};
      if(!text(title,100))return {code:'INVALID_ARGUMENT'};o.title=title.trim();return ok(id);
    }
    case 'clear_file_chat': {
      if(c.done!==true)return {code:'INVALID_ARGUMENT'};
      const items=fileChatCleanupCandidates(b);
      for(const item of items)item.hidden=true;
      return ok('files',items.length>0);
    }
    case 'refresh_chat_rules': {
      let changed=false;
      for(const f of s.facts)if(f.kind==='reminder'&&f.dueAt<=now&&!f.delivered){
        const parent=b.notes.find(x=>x.factId===f.id&&x.kind==='reminder');
        const to=parent?.room??f.roomId;
        if(b.rooms.some(r=>r.id===to))b.notes.push({id:'remind:'+f.id,room:to,text:f.title,kind:'chat_rule',at:now,ref:'reminder',sourceId:parent?.id??''});
        f.delivered=true;changed=true;
      }
      for(const config of s.configs){
        if(config.hidden||!config.observations||['daily','files'].includes(config.roomId))continue;
        const weekAgo=now-7*86400000;
        if(b.notes.some(n=>n.room===config.roomId&&n.kind==='chat_rule'&&n.ref==='observation'&&n.at>=weekAgo))continue;
        const recent=b.notes.filter(n=>n.room===config.roomId&&!n.hidden&&n.kind==='trace'&&n.at>=weekAgo);
        const confirmed=recent.filter(n=>b.traces.some(t=>t.id===n.ref&&t.confirmed));
        if(confirmed.length<3||!confirmed.some(n=>dateKey(n.at)===dateKey(now)))continue;
        const stamp='observe:'+config.roomId+':'+dateKey(now);
        if(b.notes.some(n=>n.id===stamp))continue;
        b.notes.push({id:stamp,room:config.roomId,text:'最近七天在这里留下了 '+String(confirmed.length)+' 段已确认的时迹。',kind:'chat_rule',ref:'observation',at:now});
        changed=true;
      }
      return ok('',changed);
    }
    default:return {code:'INVALID_ARGUMENT'};
  }
}
