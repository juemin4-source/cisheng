import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chatAssetPattern, chatState, defaultChat, counterTotal, chatFact } from '../entry/src/main/ets/model/Chat.ts';
import { dateKey, diaryDayAt } from '../entry/src/main/ets/model/Journal.ts';
import { defaultProactive } from '../entry/src/main/ets/model/Proactive.ts';

const str = v => typeof v === 'string';
const bool = v => typeof v === 'boolean';
const int = Number.isSafeInteger;
const list = v => Array.isArray(v) && v.every(str);
function shape(value, required, optional = {}) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(k => Object.hasOwn(required,k) || Object.hasOwn(optional,k)) &&
    Object.entries(required).every(([k, check]) => check(value[k])) &&
    Object.entries(optional).every(([k, check]) => !Object.hasOwn(value,k) || check(value[k]));
}
export const configShape = c => shape(c, { avatar:str, background:str, backgroundAsset:str, shortcuts:list, drawerId:str, counterId:str,
  countDelta:int, timerTitle:str, timerDrawerId:str, timerMinutes:int, revision:int, observations:bool });
const counterShape = c => shape(c, { title:str, unit:str, mode:str, step:int, initial:int, disabled:bool, revision:int });
const captureShape = c => shape(c, {kind:str, detail:str, comment:str, objectId:str, dueAt:int});
const windowShape = w => shape(w,{ enabled:bool, start:int, end:int });
const greetingsShape = g => shape(g,{morning:windowShape, evening:windowShape, notifications:bool});
const schemas = {
  configure_chat:[{roomId:str,title:str,chatConfig:configShape},{chatMaterial:bool,chatRecall:bool,expectedMailRevision:int}],
  pin_chat:[{roomId:str,done:bool}],mute_chat:[{roomId:str,done:bool}],hide_chat:[{roomId:str,done:bool}],remove_chat:[{roomId:str,done:bool},{destinationId:str}],
  reply_message:[{roomId:str,targetId:str,text:str}],forward_message:[{targetId:str,destinationId:str}],move_message:[{targetId:str,destinationId:str}],
  remove_chat_message:[{targetId:str}],purge_chat_message:[{targetId:str,done:bool}],favorite_message:[{targetId:str,done:bool}],
  save_counter:[{chatCounter:counterShape},{targetId:str}],add_count_event:[{roomId:str,targetId:str,capacity:int}],undo_count_event:[{targetId:str}],
  link_chat_task:[{roomId:str,targetId:str,taskId:str}],unlink_chat_task:[{targetId:str}],
  capture_chat_record:[{roomId:str,title:str,captureRecord:captureShape},{targetId:str,drawerId:str}],rename_chat_object:[{targetId:str,title:str}],
  clear_file_chat:[{done:bool}],set_greetings:[{greetings:greetingsShape}],confirm_trace:[{targetId:str},{correctedMs:int}],
};
export function chatCommand(body) {
  const schema=Object.hasOwn(schemas,body?.op) ? schemas[body.op] : undefined;
  if(schema && shape(body,{op:str,...schema[0]},schema[1]))return body;
}

export const maxChatAsset=24*1024*1024;
const media={ 'audio/ogg':'ogg', 'audio/webm':'webm', 'audio/mp4':'mp4', 'video/mp4':'vmp4', 'video/webm':'vwebm', 'application/octet-stream':'file' };
export const chatUploadMime=mime=>Object.hasOwn(media,mime);
function validVoice(bytes,ext){
  if(ext==='ogg')return bytes.subarray(0,4).toString()==='OggS';
  if(ext==='webm')return bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
  return ext==='mp4' && bytes.subarray(4,8).toString()==='ftyp';
}
export function privateChatAssets(directory){
  const folder=join(directory,'chat-media');
  const path=id=>str(id)&&chatAssetPattern.test(id)?join(folder,id):null;
  return {
    save(bytes,mime){
      const ext=Object.hasOwn(media,mime)?media[mime]:'';
      if(!ext || !bytes?.length || bytes.length>maxChatAsset || (ext!=='file'&&!validVoice(bytes,ext.startsWith('v')?ext.slice(1):ext)))return;
      const id=createHash('sha256').update(bytes).digest('hex')+'.'+ext;
      mkdirSync(folder,{recursive:true});
      try{writeFileSync(path(id),bytes,{flag:'wx',mode:0o600});}catch(error){if(error.code!=='EEXIST')throw error;}
      return id;
    },
    exists(id){const file=path(id);return !!file&&existsSync(file);},
    read(id){const file=path(id);if(!file)return;try{
      const ext=id.split('.').at(-1);
      return {bytes:readFileSync(file),type:Object.keys(media).find(k=>media[k]===ext),attachment:ext==='file'};
    }catch(error){if(error.code!=='ENOENT')throw error;}}
  };
}

export const builtinChatIds=new Set(['life','daily','books','files','work','sport','things']);
export function projectChat(book,at,audit){
  const s=chatState(book), prefs=book.mail?.prefs;
  return {
    prefsRevision:book.mail?.prefsRevision??0,
    settings:book.rooms.map(room=>{
      const config=s.configs.find(x=>x.roomId===room.id)??defaultChat(room.id);
      return {...config,builtin:builtinChatIds.has(room.id),material:prefs?.material!==false&&!prefs?.materialExcluded.includes(room.id),
        recall:prefs?.allowRecall===true&&!prefs?.recallExcludedRooms.includes(room.id),
        materialAllowed:!prefs?.materialExcluded.includes(room.id), recallAllowed:!prefs?.recallExcludedRooms.includes(room.id)};
    }),
    facts:s.facts,
    favorites:s.favorites,
    counters:s.counters.map(c=>({...c,total:counterTotal(s,c),today:counterTotal(s,c,dateKey(at)),locked:!!c.futureMode||book.future?.sources.some(src=>src.counterId===c.id)||s.facts.some(f=>f.counterId===c.id),lastAt:s.facts.findLast(f=>f.counterId===c.id&&!f.voided)?.at})),
    objects:s.objects.map(o=>({...o,history:s.facts.filter(f=>f.objectId===o.id).slice().reverse()})),
    rules:book.notes.filter(n=>['proactive','chat_rule','want_reminder','future_invite'].includes(n.kind)).slice(-80).reverse(),
    audit, greetings:book.proactive??webDefaultGreetings(),
    removed:book.notes.filter(n=>n.hidden&&!['daily'].includes(n.room)).slice().reverse(),
  };
}
export function webDefaultGreetings(){const settings=defaultProactive();settings.morning.enabled=true;settings.evening.enabled=true;return settings;}
const asGroup=kind=>['photo','voice','file','video'].includes(kind)?'media':kind==='text'||kind==='reference'?'message':'fact';
export function searchChat(book,query,{roomId='',type='',day=''}={}){
  if(!str(query)||!query.trim()||query.length>200||!['','room','message','media','favorite','fact','counter','object'].includes(type)||
    (day&&!Number.isFinite(diaryDayAt(day)))||(roomId&&!book.rooms.some(r=>r.id===roomId&&roomId!=='daily')))return;
  const q=query.trim().toLocaleLowerCase(), matches=[], s=chatState(book);
  const add=(group,id,room,at,text,detail='')=>{
    if((type&&type!==group)||(roomId&&roomId!==room)||(day&&(!at||dateKey(at)!==day))||!`${text} ${detail}`.toLocaleLowerCase().includes(q))return;
    matches.push({group,id,roomId:room,at,text,detail});
  };
  for(const r of book.rooms)if(r.id!=='daily')add('room',r.id,r.id,0,r.title);
  const visibleFacts=new Set();
  const tasks=new Map(book.tasks.map(t=>[t.id,t]));
  for(const n of book.notes)if(!n.hidden&&!['proactive','chat_rule','future_invite'].includes(n.kind)&&n.room!=='daily'){
    const f=chatFact(book,n);if(n.kind!=='reference'&&f)visibleFacts.add(f.id);
    const liveTitle=n.kind==='intent'&&f?.taskId?tasks.get(f.taskId)?.title:undefined;
    add(asGroup(n.kind),n.id,n.room,n.at,liveTitle??n.text,[f?.voided?'已撤销':null,f?.detail,f?.comment,n.replyText].filter(Boolean).join(' · '));
  }
  for(const f of s.facts)if(!visibleFacts.has(f.id)&&!f.voided)add('fact',f.id,f.roomId,f.at,f.title,f.detail);
  for(const a of s.favorites)add('favorite',a.id,a.note.room,a.at,a.note.text,a.fact?.detail);
  for(const c of s.counters){const scope=roomId&&s.configs.some(cfg=>cfg.roomId===roomId&&cfg.counterId===c.id)?roomId:'';add('counter',c.id,scope,0,c.title,c.unit);}
  for(const o of s.objects){const last=s.facts.findLast(f=>f.objectId===o.id);add('object',o.id,last?.roomId??'',last?.at??0,o.title,last?.detail);}
  return {total:matches.length,matches:matches.sort((a,b)=>b.at-a.at).slice(0,100)};
}
