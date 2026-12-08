import type { Scene471 } from './Scene471Catalog';
import type { LifeBook, LifeNote, LifeTrace } from './Journal';
import { elapsed, traceTime } from './Journal.ts';
import { HistoryAccess } from './History.ts';
import { storedLife } from './LifeContracts.ts';
import { queryEngineState } from './LifeEngine.ts';
import type { EnginePresetInstance, EngineObservationRevision, EngineState } from './LifeEngineTypes';
import type { EnginePresetView } from './EnginePresetView';
import type { PresetTxn } from './EnginePresetApplication';
import { need, reject } from './EnginePresetApplication.ts';
import { action, choice, config, conflict, data, defaults, event, field, main, memo, missing, nextDue, numeric, offset, on, row, stamp, undo, when } from './SceneRecords471Common.ts';

export const pointFields=()=>[field('point','当前断点','longtext','',true),field('nextStep','下一步','text','',true),field('fileRef','文件或资料位置（仅文字引用）','text','',true)];
export function savePoint(x:PresetTxn):void{event(x,x.id('main'),'d471Point','saved',{point:x.val('point'),nextStep:x.val('nextStep'),fileRef:x.val('fileRef')});}
interface TraceSource { trace:LifeTrace; note:LifeNote }
export function traceSources(book:LifeBook,e:EngineState,p:EnginePresetInstance,now:number,linkedOnly:boolean):TraceSource[]{
  const t=main(e,p);if(!t?.drawerId)return [];
  // Same read path as LifeApplication.runOwner(query_life_engine). Only kept, confirmed effort; visibility and instance consent further narrow the result.
  const ids=new Set(queryEngineState(storedLife(book),e,{kind:'effort',subjectId:t.id},now).engineReport?.traceIds??[]),access=new HistoryAccess(book,now);
  const linked=new Set(on(e,t.id,'d471Session').map(r=>r.observation.traceId));
  const sources:TraceSource[]=[];for(const n of book.notes){if(n.kind!=='trace'||n.room!==p.roomId||!ids.has(n.ref)||!access.noteAllowed(n))continue;
    if(linkedOnly&&p.presetId!=='LS-128'&&!linked.has(n.ref))continue;
    const trace=book.traces.find(r=>r.id===n.ref);if(!trace||trace.at>now||trace.at<p.createdAt)continue;
    sources.push({trace,note:n});ids.delete(n.ref);
  }return sources;
}
function ownedClock(book:LifeBook,e:EngineState,p:EnginePresetInstance):boolean{
  const last=on(e,p.id+':main','d471Start').slice(-1)[0];return !!book.clock?.id&&book.clock.room===p.roomId&&book.clock.id===data(last).session;
}
// Apply to the enclosing LifeApplication transaction and repository; do not create another journal.
function work(x:PresetTxn,start:boolean):string{
  const t=x.subject(x.id('main')),reply=start?x.session({op:'start_session',roomId:x.p.roomId,drawerId:t.drawerId,title:t.title.slice(0,80)}):
    x.session({op:'finish_session',sessionId:x.r.target,text:x.val('point')});
  if(reply.code!=='OK')reject(reply);if(!reply.entityId)reject();return reply.entityId;
}
function link(x:PresetTxn,traceId:string,at:number,note?:string):void{
  const body=note?JSON.stringify({note}):undefined;need(!body||body.length<=2000);
  x.cmd({op:'record_life_observation',engineObservation:{id:x.fresh('ob'),subjectId:x.id('main'),metric:'d471Session',kind:'event',outcome:'linked',traceId,at,memo:body}});
}
export function sessionAct(x:PresetTxn):void{
  const id=x.id('main');if(x.r.action==='d471Point'){savePoint(x);return;}
  if(x.r.action==='d471WorkStart'){need(!x.s.book.clock,conflict);const session=work(x,true);event(x,id,'d471Start','started',{session});return;}
  if(x.r.action==='d471WorkEnd'){
    need(ownedClock(x.s.book,x.e,x.p)&&x.s.book.clock?.id===x.r.target,conflict);
    const trace=work(x,false);link(x,trace,x.now,x.val('note'));
    if(x.val('nextStep')||x.val('fileRef'))event(x,id,'d471Point','resume',{nextStep:x.val('nextStep'),fileRef:x.val('fileRef')});return;
  }
  need(x.r.action==='d471Session');const t=traceSources(x.s.book,x.e,x.p,x.now,false).find(s=>s.trace.id===x.r.target);if(!t)reject(missing);
  need(!on(x.e,id,'d471Session').some(r=>r.observation.traceId===t.trace.id),conflict);link(x,t.trace.id,t.trace.at);
}
export function sessionView(v:EnginePresetView,book:LifeBook,e:EngineState,p:EnginePresetInstance,now:number):void{
  const t=main(e,p);if(!t)return;
  const points=on(e,t.id,'d471Point'),explicit=points.filter(r=>r.observation.outcome==='saved').slice(-1)[0],d=data(explicit);
  for(const r of points){const val=data(r);if(r.observation.outcome==='saved'||val.nextStep)d.nextStep=val.nextStep;if(r.observation.outcome==='saved'||val.fileRef)d.fileRef=val.fileRef;}
  const all=traceSources(book,e,p,now,false),links=new Set(on(e,t.id,'d471Session').map(r=>r.observation.traceId));
  const linked=all.filter(s=>links.has(s.trace.id)),latest=linked.filter(s=>s.trace.bookmark).sort((a,b)=>b.trace.at-a.trace.at)[0];
  const point=latest&&latest.trace.at>(explicit?.observation.at??0)?latest.trace.bookmark:d.point;
  v.lines.push('当前位置：'+(point||'还没有断点'),'下一步：'+(d.nextStep||'待补充'),'资料位置：'+(d.fileRef||'未填'),
    '已关联实际时长：'+(linked.reduce((n,s)=>n+traceTime(s.trace),0)/60000).toFixed(2)+' 分钟','只计算已确认时迹；单独保存断点不增加时长。');
  if(!book.clock&&book.drawers.some(d=>d.id===t.drawerId&&!d.archived))v.actions.push(action('WorkStart','开始活动'));
  else if(book.clock&&ownedClock(book,e,p)){v.status=book.clock.since?'活动进行中':'活动已暂停';v.lines.push('本次计时：'+Math.floor(elapsed(book.clock,now)/60000)+' 分钟');v.actions.push(action('WorkEnd','结束并记断点',[...pointFields(),memo()],book.clock.id));}
  else if(book.clock)v.lines.push('其他计时正在使用全局时钟。');
  v.actions.push(action('Point','单独保存断点',pointFields().map(f=>({...f,initial:f.key==='point'?point:d[f.key]}))));
  for(const s of all.slice().reverse())v.rows.push(row(s.trace.id,s.trace.title,(links.has(s.trace.id)?'已关联':'可关联')+' · '+traceTime(s.trace)/60000+' 分钟 · '+s.trace.bookmark,
    links.has(s.trace.id)?[]:[action('Session','关联本次活动',[],s.trace.id)],s.note.id));
}
export function readingText(r:EngineObservationRevision):string{return r.observation.value===undefined?data(r).value??'':String(r.observation.value);}
function readingUnit(unit:string):string{let out='u_';for(let i=0;i<unit.length;i++)out+=unit.charCodeAt(i).toString(16).padStart(4,'0');return out;}
function displayedUnit(r:EngineObservationRevision):string{
  const u=r.observation.unit;if(!u)return data(r).unit??'';
  if(u==='kg')return '千克';if(u==='km')return '公里';if(u==='page')return '页';
  return /^u_(?:[0-9a-f]{4})+$/.test(u)?String.fromCharCode(...(u.slice(2).match(/.{4}/g)??[]).map(x=>parseInt(x,16))):u;
}
export function recordAct(x:PresetTxn,s:Scene471):void{
  const id=x.id('main'),mode=defaults(s).mode,unit=config(x.p).unit,latest=on(x.e,id,'d471Reading').slice(-1)[0];
  if(x.r.action==='d471RecordUnit'){need(mode!=='text');const u=x.label('unit');need(u.length<=16&&u!==unit);config(x.p).unit=u;return;}
  if(x.r.action==='d471RecordUndo'){
    if(!latest||x.r.target!==latest.observation.id)reject(conflict);const n=on(x.e,id,'d471Note').find(r=>r.observation.id===latest.observation.id+':note');if(n)undo(x,n);undo(x,latest);return;
  }
  need(x.r.action==='d471Record');const value=x.val('value'),at=x.date('at','past');let key:string;
  if(mode==='text'||mode==='bp'){
    need(!!value);if(mode==='bp')need(/^[1-9]\d{0,2}\s*\/\s*[1-9]\d{0,2}$/.test(value));key=event(x,id,'d471Reading',mode,{value,unit:unit??''},at);
  }else{
    const n=Number(value);need(/^-?\d+(\.\d+)?$/.test(value)&&Number.isFinite(n)&&Math.abs(n)<=1e9&&(n>=0||unit==='℃')&&(unit!=='%'||n<=100));
    // An absolute measurement in LifeEngine cannot be negative. A signed temperature is a reading, not an inventory delta.
    if(n<0)key=event(x,id,'d471Reading','signed',{value:String(n),unit},at);
    else {const u=unit==='千克'&&Number.isSafeInteger(n*1e6)?'kg':unit==='公里'&&Number.isSafeInteger(n*1000)?'km':unit==='页'&&Number.isInteger(n)?'page':readingUnit(unit);key=numeric(x,id,'d471Reading',n,u,at);}
  }
  if(x.val('note'))event(x,id,'d471Note','annotation',{note:x.val('note')},at,key+':note');
}
export function recordView(v:EnginePresetView,e:EngineState,p:EnginePresetInstance,s:Scene471):void{
  const id=p.id+':main',rows=on(e,id,'d471Reading'),mode=defaults(s).mode,unit=config(p).unit??'',notes=new Map(on(e,id,'d471Note').map(n=>[n.observation.id,data(n).note]));
  v.lines.push(rows.length?'已记录 '+rows.length+' 条':'尚无实际记录');v.actions.push(action('Record','记录一次',[when(),field('value',mode==='bp'?'收缩压/舒张压':mode==='text'?'内容':'读数（'+unit+'）',mode==='text'?'longtext':mode==='bp'?'text':'number'),memo()]));
  if(mode!=='text')v.actions.push(action('RecordUnit','更改今后记录的单位',[field('unit','新单位（不换算历史）','text',unit)]));
  // Undo is last entered, not last by actual date: yesterday's supplement can be the latest entry.
  const last=rows[rows.length-1];if(last)v.actions.push(action('RecordUndo','撤销最近录入',[],last.observation.id));
  for(const r of rows.reverse().sort((a,b)=>b.observation.at-a.observation.at))v.rows.push(row(r.observation.id,(readingText(r)+' '+displayedUnit(r)).trim(),stamp(r.observation.at,offset(p))+' '+(notes.get(r.observation.id+':note')??'')));
}
export function photos(book:LifeBook,room:string,now:number):LifeNote[]{const access=new HistoryAccess(book,now);return book.notes.filter(n=>n.room===room&&n.kind==='photo'&&!!n.ref&&access.noteAllowed(n));}
export function photoAct(x:PresetTxn):void{
  if(x.r.action==='d471PhotoLater'){event(x,x.id('main'),'d471Invitation','later');nextDue(x);return;}
  need(x.r.action==='d471Photo');const original=photos(x.s.book,x.p.roomId,x.now).find(n=>n.id===x.val('photo'));if(!original)reject(missing);
  need(!on(x.e,x.id('main'),'d471Photo').some(r=>data(r).source===original.id),conflict);
  const at=x.date('at','past');event(x,x.id('main'),'d471Photo','linked',{source:original.id,note:x.val('note')},at);nextDue(x,at);
}
export function photoView(v:EnginePresetView,book:LifeBook,e:EngineState,p:EnginePresetInstance,now:number):void{
  const all=photos(book,p.roomId,now),rows=on(e,p.id+':main','d471Photo'),used=new Set(rows.map(r=>data(r).source));
  const candidates=all.filter(n=>!used.has(n.id));if(candidates.length)v.actions.push(action('Photo','加入实际照片',[choice('photo','这个聊天中的照片',candidates.map(n=>n.id),candidates.map(n=>n.text+' · '+stamp(n.at,offset(p)))),when(),memo()]));
  v.lines.push('先在本聊天添加照片，再选择要收入相册的原图。');v.actions.push(action('PhotoLater','下次再说'));
  for(const r of rows.reverse()){const d=data(r),n=all.find(n=>n.id===d.source);if(n)v.rows.push(row(r.observation.id,d.note||n.text,stamp(r.observation.at,offset(p)),[],n.id));}
}
