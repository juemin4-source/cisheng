import type { Scene471 } from './Scene471Catalog';
import { findScene471 } from './Scene471Catalog.ts';
import type { LifeBook } from './Journal';
import { traceTime } from './Journal.ts';
import { minorOf } from './SceneEvents471Core.ts';
import { HistoryAccess } from './History.ts';
import type { EnginePolicy, EngineState, EnginePresetInstance } from './LifeEngineTypes';
import { engineAnchor, engineAnchorCycle, engineLocalDay } from './LifeEngine.ts';
import { b3Schedule } from './PlusBatch3.ts';
import { plusCalendarAnchors } from './PlusCadence.ts';
import type { PresetTxn } from './EnginePresetApplication';
import { need } from './EnginePresetApplication.ts';
import type { EnginePresetView } from './EnginePresetView';
import { b3ReportAllows } from './PlusBatch3Application.ts';
import { photos, readingText, traceSources } from './SceneRecords471Entries.ts';
import { action, config, conflict, DAY, data, defaults, event, facts, field, main, missing, nextDue, offset, on, row, stamp, when } from './SceneRecords471Common.ts';

type P=EnginePresetInstance;
function sourceScene(p:P):Scene471|undefined{return findScene471(p.presetId.replace(/^scene-/,''));}
export function scene471AllowedSources(book:LifeBook,e:EngineState,p:P,s:Scene471,now:number):P[]{
  const recall=s.kind==='recall';if(recall&&book.mail?.prefs.recallExcludedRooms.includes(p.roomId))return [];
  return (e.presets??[]).filter(t=>{const scene=sourceScene(t);
    if(t.id===p.id||scene?.kind==='report'||!b3ReportAllows(book,e,{...t,presetId:t.presetId.replace(/^scene-/,'')},p.roomId,now))return false;
    return !recall||!!scene&&(scene.kind==='photo'||scene.kind==='checkpoint'||scene.kind==='record'&&defaults(scene).mode==='text');
  });
}
function selected(book:LifeBook,e:EngineState,p:P,s:Scene471,now:number):P[]{const ids=(config(p).sources??'').split(',');return scene471AllowedSources(book,e,p,s,now).filter(t=>ids.includes(t.id));}
export function setSources(x:PresetTxn,s:Scene471):void{
  const raw=x.val('sources'),ids=raw?raw.split(','):[],ok=scene471AllowedSources(x.s.book,x.e,x.p,s,x.now);
  need(ids.length<=30&&new Set(ids).size===ids.length&&ids.every(id=>ok.some(t=>t.id===id)),missing);config(x.p).sources=ids.join(',');
}
function sourceAction(v:EnginePresetView,book:LifeBook,e:EngineState,p:P,s:Scene471,now:number):void{
  const ids=selected(book,e,p,s,now).map(t=>t.id);const options=scene471AllowedSources(book,e,p,s,now).map(t=>({id:t.id,label:t.title??t.presetId}));
  v.actions.push(action('Sources','选择授权来源',[{...field('sources','限本聊天已授权实例','multiChoice',ids.join(','),true),options}]));
}
interface Candidate {id:string; at:number; text:string; label:string; noteId?:string}
function recallState(book:LifeBook,e:EngineState,p:P,s:Scene471,now:number){
  const id=p.id+':main',cfg=config(p),items=new Map<string,Candidate>(),permitted=!book.mail?.prefs.recallExcludedRooms.includes(p.roomId)&&new HistoryAccess(book,now).allowed('room:'+p.roomId);
  if(permitted){
    for(const r of on(e,id,'d471Candidate'))items.set(r.observation.id,{id:r.observation.id,at:r.observation.at,text:data(r).value,label:'手动加入'});
    for(const t of selected(book,e,p,s,now)){
      const label=t.title??t.presetId,k=sourceScene(t)?.kind;
      if(k==='record')for(const r of on(e,t.id+':main','d471Reading'))items.set(r.observation.id,{id:r.observation.id,at:r.observation.at,text:readingText(r),label});
      if(k==='photo'){const originals=photos(book,p.roomId,now);for(const r of on(e,t.id+':main','d471Photo')){const d=data(r),n=originals.find(n=>n.id===d.source);if(n&&!book.mail?.recallExcluded.includes(n.id))items.set('photo:'+n.id,{id:'photo:'+n.id,at:r.observation.at,text:d.note||n.text,label,noteId:n.id});}}
      if(k==='checkpoint'){
        const notes=new Map(on(e,t.id+':main','d471Session').map(r=>[r.observation.traceId,data(r).note]));
        for(const a of traceSources(book,e,t,now,true)){const text=notes.get(a.trace.id)||a.trace.bookmark;if(text&&!book.mail?.recallExcluded.includes(a.note.id))items.set('trace:'+a.trace.id,{id:'trace:'+a.trace.id,at:a.trace.at,text,label,noteId:a.note.id});}
      }
    }
  }
  const logs=on(e,id,'d471Recall'),last=logs[logs.length-1],shown=new Map<string,number>(),day=engineLocalDay(now,offset(p));
  logs.forEach(r=>{if(r.observation.outcome==='show')shown.set(data(r).source,engineLocalDay(r.observation.at,offset(p)));});
  const eligible=Array.from(items.values()).filter(t=>day-engineLocalDay(t.at,offset(p))>=Number(cfg.minAge)&&day-(shown.get(t.id)??-Infinity)>=Number(cfg.cool));
  const opened=last?.observation.outcome==='show';return {items,eligible,opened,shown,current:opened?items.get(data(last).source):undefined};
}
// Only invitations emitted by the source-scoped recall adapter use this predicate. A missing or
// revoked source never degrades to a scan of all notes. Notifications contain no candidate data.
export function recallInviteFrom(book:LifeBook,e:EngineState,rule:EnginePolicy,now:number):number {
  const suffix=':recall-invite';if(!rule.id.endsWith(suffix))return 0;
  const p=e.presets?.find(x=>x.id===rule.id.slice(0,-suffix.length)&&x.roomId===rule.roomId),s=p&&sourceScene(p);
  if(!p||s?.kind!=='recall'||p.stoppedAt!==undefined)return Infinity;
  const z=recallState(book,e,p,s,now);if(z.opened||!z.items.size)return Infinity;
  const c=config(p),off=offset(p),age=Number(c.minAge),cool=Number(c.cool);let earliest=Infinity;
  for(const t of z.items.values()){
    const day=Math.max(engineLocalDay(t.at,off)+age,(z.shown.get(t.id)??-Infinity)+cool);
    earliest=Math.min(earliest,day*DAY-off*60000);
  }
  const last=e.receipts.reduce((max,r)=>r.policyId===rule.id?Math.max(max,r.at):max,0);
  return Math.max(earliest,main(e,p)?.plannedAt??Infinity,last?last+Number(c.gap)*DAY:0);
}
export function recallAct(x:PresetTxn,s:Scene471):void{
  const id=x.id('main'),a=x.r.action;if(a==='d471Sources'){setSources(x,s);return;}
  if(a==='d471Candidate'){const v=x.val('value');need(!!v);event(x,id,'d471Candidate','manual',{value:v},x.date('at','past'));return;}
  const z=recallState(x.s.book,x.e,x.p,s,x.now);
  if(a==='d471RecallClose'){need(z.opened,conflict);event(x,id,'d471Recall','close');nextDue(x);return;}
  need(a==='d471RecallShow'&&!z.opened&&z.eligible.length>0,conflict);
  const pick=z.eligible[Math.min(z.eligible.length-1,Math.floor(x.rt.roll()*z.eligible.length))];event(x,id,'d471Recall','show',{source:pick.id});
}
export function recallView(v:EnginePresetView,book:LifeBook,e:EngineState,p:P,s:Scene471,now:number):void{
  const z=recallState(book,e,p,s,now);v.lines.push((defaults(s).sourceLabel??'旧记录')+' · 授权候选 '+z.items.size+' 条 · 符合年代和冷却条件 '+z.eligible.length+' 条');
  v.status=z.opened?(z.current?'有一份旧记录可以重温':'原记录已不可用'):!z.eligible.length?'没有合适候选，保持安静':(main(e,p)?.plannedAt??Infinity)<=now?'可以翻出旧记录':'等待下次邀请';
  if(z.current){const t=z.current;v.rows.push(row(t.id,t.label,t.text+' · '+stamp(t.at,offset(p)),[],t.noteId));}
  if(z.opened)v.actions.push(action('RecallClose','合上旧记录'));else if(z.eligible.length)v.actions.push(action('RecallShow','翻出一份旧记录'));
  v.actions.push(action('Candidate','手动加入授权候选',[when(),field('value','原内容','longtext')]));sourceAction(v,book,e,p,s,now);
}
interface Total {minor:number;known:number;unknown:number}
interface Summary { source:string; label:string; detail:string }
function moneyLine(k:string,g:Total):string{return k+'：'+(g.known?(g.minor/100).toFixed(2):'金额未知')+' · '+g.unknown+' 笔金额未知';}
function report(book:LifeBook,e:EngineState,p:P,s:Scene471,now:number){
  const c=config(p),off=offset(p),startDay=engineLocalDay(now,off)-(c.scope==='past'?Number(c.window)-1:0),from=startDay*DAY-off*60000,to=from+Number(c.window)*DAY;
  const sources=selected(book,e,p,s,now),mode=defaults(s).mode,future=c.scope==='future',lines:Summary[]=[],seenTrace=new Set<string>();
  const totals=new Map<string,Total>();let durationMs=0;
  const inside=(at:number)=>at>=from&&at<to;
  for(const t of sources){const id=t.id+':',title=t.title??t.presetId,subjects=e.subjects.filter(y=>y.id.startsWith(id)),obs=facts(e,k=>k.startsWith(id)).filter(r=>inside(r.observation.at)),add=(detail:string)=>lines.push({source:t.id,label:title,detail});
    if(mode==='duration'){
      if(sourceScene(t)?.kind==='checkpoint')for(const {trace} of traceSources(book,e,t,now,true)){
        if(inside(trace.at)&&!seenTrace.has(trace.id)){add(stamp(trace.at,off)+' · '+(traceTime(trace)/60000).toFixed(2)+' 分钟');seenTrace.add(trace.id);durationMs+=traceTime(trace);}
      }
      if(sourceScene(t)?.kind==='timer'){
        // Do not guess ownership from matching titles or wall-clock times. Read a trace only via the issuing timer's reference.
        const access=new HistoryAccess(book,now),ids=new Set(obs.map(r=>r.observation.traceId).filter(id=>!!id));
        // A timer may start before this report window and finish inside it, including from the global clock screen.
        const sessions=new Set(on(e,t.id+':main','a471_session').map(r=>r.observation.memo).filter(id=>!!id));
        for(const trace of book.traces){const note=book.notes.find(n=>n.ref===trace.id&&n.kind==='trace'&&n.room===p.roomId);
          if(!(ids.has(trace.id)||!!trace.originSessionId&&sessions.has(trace.originSessionId))||!inside(trace.at)||seenTrace.has(trace.id)||!trace.confirmed||trace.futureVoid||!access.noteAllowed(note))continue;
          add(stamp(trace.at,off)+' · '+(traceTime(trace)/60000).toFixed(2)+' 分钟');durationMs+=traceTime(trace);seenTrace.add(trace.id);
        }
      }
      continue;
    }
    if(mode==='finance'){
      // The global finances query intentionally has no instance filter. Do not use it for an opt-in report.
      const groups=new Map<string,Total>();
      const money=(currency:string,flow:string,minor?:number)=>{const key=currency+' · '+flow,g=groups.get(key)??{minor:0,known:0,unknown:0};if(minor===undefined)g.unknown++;else{g.minor+=minor;g.known++;}groups.set(key,g);};
      for(const o of e.obligations.filter(o=>o.subjectId.startsWith(id)&&!o.cancelled&&inside(o.dueAt))){const settled=o.settledMinor??0;
        if(future){if(o.amountMinor===undefined||o.amountMinor>settled)money(o.currency,o.direction==='in'?'待收':'待付',o.amountMinor===undefined?undefined:o.amountMinor-settled);}
        // Only a directly recorded cash transaction has occurredAt == dueAt. Never date a bill payment by its due date.
        else if(o.amountMinor===settled&&(o.id===id+'payoff'||o.id.startsWith(id+'income:')||obs.some(r=>r.observation.subjectId===o.subjectId&&r.observation.metric==='b3_split'&&r.observation.outcome==='paid')))money(o.currency,o.direction==='in'?'已收':'已付',settled);
      }
      if(!future)for(const r of obs){const o=r.observation;if(o.metric==='bill_payment'&&o.kind==='delta'){const ob=e.obligations.find(y=>y.id===o.subjectId&&y.subjectId===o.subjectId&&!y.cancelled);if(ob&&(o.unit===ob.currency||o.unit==='k'+ob.currency))money(ob.currency,'已付',minorOf(o));}
        if(o.metric==='b3_bill'&&o.outcome==='paid'){const m=/^([^\n]+)\n(\d+) ([A-Z]{3})$/.exec(o.memo??'');if(m&&e.obligations.some(y=>y.id===m[1]&&y.subjectId===o.subjectId&&y.currency===m[3]))money(m[3],'已付',Number(m[2]));}}
      const src=sourceScene(t),unit=config(t).unit??'';
      if(src?.kind==='follow'&&defaults(src).trackAmount&&/^[A-Z]{3}$/.test(unit)){
        const out=defaults(src).direction==='out',sub=main(e,t);
        const ledger=on(e,t.id+':main');let received=0,total:number|undefined;
        for(const r of ledger){const o=r.observation;if(o.value===undefined||o.unit!==unit)continue;const minor=Math.round(o.value*100);
          if(o.metric==='r471Part'){received+=minor;if(!future&&inside(o.at))money(unit,out?'已付':'已收',minor);}
          if(o.metric==='r471InitialTotal'||o.metric==='r471FollowTotal')total=minor;
        }
        if(future&&sub?.phase==='ready'&&sub.plannedAt&&inside(sub.plannedAt))money(unit,out?'待付':'待收',total===undefined?undefined:Math.max(0,total-received));
      }
      groups.forEach((g,k)=>{add(moneyLine(k,g));const total=totals.get(k)??{minor:0,known:0,unknown:0};total.minor+=g.minor;total.known+=g.known;total.unknown+=g.unknown;totals.set(k,total);});continue;
    }
    if(mode==='waiting'&&!(sourceScene(t)?.kind==='follow'||t.presetId==='MY-waiting'))continue;
    if(!future&&mode==='waiting'){const wait=subjects.find(y=>!y.archived&&['waiting','open','external_wait','ready'].includes(y.phase??''));if(wait)add('等待跟进'+(wait.plannedAt?' · '+stamp(wait.plannedAt,off):''));continue;}
    if(future){
      if(t.pauses?.some(i=>i.from<=now&&(i.until===undefined||i.until>now)))continue;
      const dates=new Set<number>();const slots=b3Schedule(e,book,p.roomId).filter(slot=>slot.owner===t.id&&slot.from<to&&slot.to>from);
      for(const sub of subjects)if((sub.group===id+'shifts'||sub.group===id+'busy')&&!sub.archived&&sub.startAt&&sub.endAt&&sub.startAt<to&&sub.endAt>from&&!slots.some(y=>y.id===sub.id))slots.push({id:sub.id,title:sub.title,from:sub.startAt,to:sub.endAt,owner:t.id});
      for(const slot of slots)add(slot.title+' · '+stamp(slot.from,off)+' – '+stamp(slot.to,off));
      for(const rule of e.policies.filter(y=>y.id.startsWith(id)&&y.enabled!==false&&y.kind==='anchor')){
        for(const sub of subjects.filter(y=>!y.archived&&(y.id===rule.subjectId||y.group===rule.group)&&(!rule.phase||rule.phase===y.phase))){
          const base=engineAnchor(rule,sub);if(base===undefined||slots.some(slot=>slot.id===sub.id))continue;
          for(const at of plusCalendarAnchors(rule,base,now)){if(inside(at)&&!e.cases.some(k=>k.policyId===rule.id&&k.subjectId===sub.id&&k.status==='completed'&&k.cycle===engineAnchorCycle(rule,sub,at)))dates.add(at);}
        }
      }
      for(const at of Array.from(dates).sort((a,b)=>a-b))add(stamp(at,off)+' · 已登记安排');continue;
    }
    const actual=obs.filter(r=>!['d471After','d471Note','d471Reviewed'].includes(r.observation.metric));if(actual.length)add(actual.length+' 条实际记录');
    else if(e.cases.some(k=>k.policyId.startsWith(id)&&k.status==='open'))add('有待核实事项');
  }
  const totalsText=Array.from(totals,([k,g])=>'合计 '+moneyLine(k,g));if(seenTrace.size)totalsText.push('实际时长合计：'+(durationMs/60000).toFixed(2)+' 分钟');
  return {from,to,sources,lines,totalsText};
}
export function reportAct(x:PresetTxn,s:Scene471):void{
  if(x.r.action==='d471Sources'){setSources(x,s);return;}need(x.r.action==='d471ReportSave');
  const z=report(x.s.book,x.e,x.p,s,x.now),id=event(x,x.id('main'),'d471Report','saved',{from:String(z.from),to:String(z.to)});
  for(const l of z.lines)event(x,x.id('main'),'d471Summary','summary',{report:id,source:l.source,detail:l.detail});nextDue(x);
}
export function reportView(v:EnginePresetView,book:LifeBook,e:EngineState,p:P,s:Scene471,now:number):void{
  const z=report(book,e,p,s,now),off=offset(p),tag=defaults(s).reportTag;if(tag)v.lines.push('建议选择与「'+tag+'」有关的来源（不会自动关联）');
  v.lines.push(stamp(z.from,off).slice(0,10)+' – '+stamp(z.to-1,off).slice(0,10)+' · '+z.sources.length+' 个授权来源');if(!z.lines.length)v.lines.push('所选来源在此范围内没有可汇总的记录。');
  v.lines.push(...z.totalsText);z.lines.forEach((l,i)=>v.rows.push(row('summary:'+i,l.label,l.detail)));
  const id=p.id+':main',summaries=on(e,id,'d471Summary');for(const r of on(e,id,'d471Report').reverse()){
    const d=data(r),text=summaries.map(data).filter(a=>a.report===r.observation.id&&z.sources.some(t=>t.id===a.source)).map(a=>z.sources.find(t=>t.id===a.source)?.title+' · '+a.detail);
    v.rows.push(row(r.observation.id,'保存的简报 · '+stamp(r.observation.at,off),stamp(Number(d.from),off).slice(0,10)+' – '+stamp(Number(d.to)-1,off).slice(0,10)+'\n'+(text.join('\n')||'无可显示的授权明细')));
  }
  v.actions.push(action('ReportSave','保存本期简报'));sourceAction(v,book,e,p,s,now);
}
