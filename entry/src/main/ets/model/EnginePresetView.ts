import { scene471Paused, scene471LifecycleView } from './Scene471Lifecycle.ts';
import { scene471View } from './Scene471Runtime.ts';
import { scene471Definition } from './Scene471Routing.ts';
import { batch3View } from './PlusBatch3View.ts';
import { b3PaidPeriod } from './PlusBatch3.ts';
import { plusBirthdayRound, plusBirthdayYear, plusCalendarAnchors, plusCalendarChecklistDone, plusStoragePath, plusStoragePlaces, plusWordChange, plusWordSummary } from './PlusCadence.ts';
import { inspectionRunPending, inspectionObjectGroup } from './LifeInspection.ts';
import { engineCheckpointNote, hobbyActivityAt } from './LifeEngine.ts';
import type { EngineCase, EngineObservationRevision, EnginePolicy, EnginePresetInstance, EngineQuery, EngineReceipt, EngineReport, EngineState, EngineSubject } from './LifeEngineTypes';
import type { LifeBook, LifeNote } from './Journal';
import type { LifeDispatch } from './LifeContracts';
import type { PresetAction } from './EnginePresetCatalog';
import { enginePreset, presetActionForms, presetAction } from './EnginePresetCatalog.ts';
import { canConnectRoom } from './ChatDrawers.ts';
import { HistoryAccess } from './History.ts';

export interface PresetViewRow { id:string; label:string; detail:string; actions:PresetAction[]; noteId?:string; page?:string; sourceId?:string; searchable?:boolean }
export interface PlusViewTile { label:string; detail:string }
interface CleaningViewBatch { id:string; areas:string[]; at:number; who:string }
function plusFeeling(code:string|undefined):string {return presetActionForms.moodRecord[0].options?.find(x=>x.id===code)?.label??'未标注';}
export interface EnginePresetView { title:string; status:string; active:boolean; lines:string[]; actions:PresetAction[]; rows:PresetViewRow[]; drawerId?:string; headline?:string; progress?:number; tiles?:PlusViewTile[]; hasSearch?:boolean }
const DAY=86400000;
const time=(t:number|undefined):string=>{
  if(t===undefined)return '未填写';const d=new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
};
const number=(n:number):string=>String(Math.round(n*1000)/1000);
const person=(id:string|undefined):string=>id==='owner'?'我':id==='helper'?'家人／朋友':id==='provider'?'维修人员':'未指定';
const action=(id:string,label:string,targetId?:string):PresetAction=>presetAction(id,label,presetActionForms[id]??[],targetId);
export function presetPolicies(e:EngineState,p:EnginePresetInstance):EnginePolicy[]{return e.policies.filter(y=>y.id.startsWith(p.id+':')&&y.roomId===p.roomId);}
export function presetCaseRows(e:EngineState,p:EnginePresetInstance):EngineCase[]{
  const keys=new Set(presetPolicies(e,p).map(y=>y.id));return e.cases.filter(c=>keys.has(c.policyId));
}
export function presetLatest(e:EngineState,subjectId:string,metric:string):EngineObservationRevision[]{
  const map=new Map<string,EngineObservationRevision>();for(const row of e.observations){const o=row.observation;if(o.subjectId===subjectId&&o.metric===metric){map.delete(o.id);map.set(o.id,row);}}
  return Array.from(map.values()).reverse().filter(o=>!o.voided).sort((a,b)=>b.observation.at-a.observation.at||b.recordedAt-a.recordedAt);
}
export function presetInstanceForPolicy(e:EngineState,policyId:string):EnginePresetInstance|undefined {
  const rule=e.policies.find(p=>p.id===policyId);return rule?e.presets?.find(p=>rule.id.startsWith(p.id+':')&&rule.roomId===p.roomId):undefined;
}
export function enginePresetForNote(book:LifeBook,e:EngineState,note:LifeNote):string {
  if(note.kind!=='chat_rule'||note.hidden||!canConnectRoom(book,note.room))return '';
  const receipt=e.receipts.find(r=>r.noteId===note.id), p=receipt?presetInstanceForPolicy(e,receipt.policyId):undefined;
  return p?.roomId===note.room?p.id:'';
}
export function canRespondToEngineNote(book:LifeBook,e:EngineState,note:LifeNote,now:number):boolean {
  const id=enginePresetForNote(book,e,note);if(!id)return false;
  const instance=e.presets?.find(p=>p.id===id);if(!instance||!presetActive(e,instance,now))return false;
  const receipt=e.receipts.find(r=>r.noteId===note.id);if(!receipt)return false;
  if(e.policies.find(p=>p.id===receipt.policyId)?.enabled===false)return false;
  if(receipt.caseId){
    const item=e.cases.find(c=>c.id===receipt.caseId);
    const policy=e.policies.find(p=>p.id===receipt.policyId);
    if(policy&&item?.cycle.startsWith('calendar:')&&(plusCalendarChecklistDone(e,policy,Number(item.cycle.slice(9)))||b3PaidPeriod(e,policy,Number(item.cycle.slice(9)))))return false;
    return item?.status==='open'&&!e.receipts.some(r=>r.caseId===receipt.caseId&&(r.stage??0)>(receipt.stage??0));
  }
  // Scans and handoffs without a case still link to their commission, not a new actionable receipt.
  return false;
}
export function presetRoomRows(book:LifeBook,e:EngineState,room:string,history:boolean,now:number):EnginePresetInstance[]{
  if(!canConnectRoom(book,room))return [];
  return (e.presets??[]).filter(p=>p.presetId!=='MY-privatehabit'&&p.roomId===room&&history===!presetActive(e,p,now)).slice().reverse();
}
const followPresetIds=['LS-279','MY-waiting','LS-096'];
const deadlinePresetIds=['LS-342','LS-285','MY-deadline','MY-gameevent','LS-121'];
const checkPresetIds=['LS-233','LS-368'];
const localOutcomes:Record<string,string>={
  returned:'已归还',reply_received:'已收到回复',trial_continued:'决定继续使用',trial_cancelled:'已取消',
  trial_intent_keep:'决定继续 · 尚未确认付款',trial_paid:'已确认付款',trial_intent_cancel:'打算取消 · 尚未确认取消',lease_renewed:'已续签并建立新租期',lease_left:'已结束租约',lease_undecided:'暂未决定',
  deadline_done:'已办理',game_done:'已处理',plant_water:'已浇水',dry:'土壤偏干',moist:'土壤仍湿',unknown:'土壤状态不确定',
  verified:'验证通过 · 可恢复',partial:'部分可恢复 · 仍需跟进',failed:'验证未通过 · 仍需跟进',untested:'还没验证',
};
function localPresetTerminal(e:EngineState,p:EnginePresetInstance):boolean {
  if(p.presetId==='LS-285')return !e.subjects.some(s=>s.group===p.id+':group'&&s.phase==='open');
  return (followPresetIds.includes(p.presetId)||deadlinePresetIds.includes(p.presetId))&&e.subjects.some(s=>s.id===p.id+':main'&&s.phase==='closed');
}
export function presetActive(e:EngineState,p:EnginePresetInstance,now:number):boolean {
  if(scene471Paused(e,p,now)||p.stoppedAt!==undefined||localPresetTerminal(e,p))return false;
  const scene=scene471Definition(p.presetId);
  if(scene&&(scene.kind==='once'||scene.kind==='follow')&&['done','cancelled','stopped'].includes(e.subjects.find(s=>s.id===p.id+':main')?.phase??''))return false;
  if(p.batch3){const s=e.subjects.find(t=>t.id===p.id+':main');if(s?.phase==='closed_b3'||s?.phase==='paid_off'||p.presetId==='LS-030'&&now>(s?.endAt??Infinity)+43200000)return false;}
  if(p.presetId==='LS-416')return (e.modes?.find(m=>m.id===p.id+':trip')?.until??0)>now;
  if(p.presetId==='LS-166')return e.subjects.find(s=>s.id===p.id+':main')?.phase!=='hanging';
  if(p.presetId==='LS-085')return e.subjects.find(s=>s.id===p.id+':main')?.phase!=='closed';
  if(p.presetId==='LS-384')return !['normal','repair_returned','repair_cancelled'].includes(e.subjects.find(s=>s.id===p.id+':main')?.phase??'');
  if(p.presetId==='LS-108'&&e.subjects.some(s=>s.id===p.id+':main'&&s.phase==='travel_plan'))
    return e.subjects.some(s=>s.group===p.id+':group'&&s.phase==='pending');
  return !(p.presetId==='LS-108'&&e.subjects.find(s=>s.id===p.id+':main')?.done?.includes('check'));
}
export function enginePresetTitle(e:EngineState,p:EnginePresetInstance):string {
  return p.title??e.subjects.find(s=>s.id===p.id+':main')?.title??enginePreset(p.presetId)?.title??'生活预设';
}
import type { DelegationState } from './DelegationTypes';
export function enginePresetView(book:LifeBook,e:EngineState,id:string,now:number,dispatch:LifeDispatch,perDay:boolean=true,delegations?:DelegationState):EnginePresetView|undefined {
  const v=baseEnginePresetView(book,e,id,now,dispatch,perDay,delegations),p=e.presets?.find(i=>i.id===id);
  return v&&p?scene471LifecycleView(e,p,now,v):undefined;
}
function baseEnginePresetView(book:LifeBook,e:EngineState,id:string,now:number,dispatch:LifeDispatch,perDay:boolean=true,delegations?:DelegationState):EnginePresetView|undefined {
  const p=e.presets?.find(y=>y.id===id);if(!p||!canConnectRoom(book,p.roomId))return undefined;
  const scene=scene471Definition(p.presetId);if(scene)return scene471View(book,e,p,scene,now,delegations);
  const preset=enginePreset(p.presetId);if(!preset)return undefined;
  const main=e.subjects.find(s=>s.id===id+':main'), allCases=presetCaseRows(e,p), open=allCases.filter(c=>c.status==='open');
  const subject=(key:string):EngineSubject|undefined=>e.subjects.find(s=>s.id===key);
  const group=e.subjects.filter(s=>s.group===id+':group');
  const policies=presetPolicies(e,p), active=presetActive(e,p,now), enabled=policies.some(y=>y.enabled!==false), view:EnginePresetView={
    title:enginePresetTitle(e,p),status:active?'进行中':p.stoppedAt!==undefined?'已停止':'已结束',active,lines:[preset.summary],actions:[],rows:[]
  };
  if(main&&p.batch3){batch3View(book,e,p,main,now,view);return view;}
  const add=(key:string,label:string,target?:string):void=>{if(active)view.actions.push(action(key,label,target));};
  const report=(engineQuery:EngineQuery):EngineReport=>dispatch({op:'query_life_engine',engineQuery}).engineReport??{};
  const measure=(key:string,metric:string,unit:string,freshnessDays?:number):number|undefined=>report({kind:'measurement',subjectId:key,metric,unit,freshnessDays}).value;
  const rows=(key:string,label:string,detail:string,actions:PresetAction[]=[],noteId?:string):void=>{view.rows.push({id:key,label,detail,actions:active?actions:[],noteId});};
  const cases=(operations:string,stringLabel:string):void=>{
    for(const c of allCases.slice().reverse())rows(c.id,subject(c.subjectId)?.title??view.title,(c.status==='open'?'待处理':c.status==='completed'?'已确认':'已结束')+' · '+time(c.openedAt),c.status==='open'?[action(operations,stringLabel,c.id)]:[]);
  };
  const scan=policies.find(y=>y.id===id+':scan');
  const receiptRows:EngineReceipt[]=e.receipts.filter(r=>policies.some(y=>y.id===r.policyId)).slice().reverse();
  if(main&&p.presetId==='LS-230'){
    const areas=e.subjects.filter(s=>s.group===id+':areas'&&!s.archived);
    const due=areas.filter(s=>(s.endAt??Infinity)<=now);
    view.headline=due.length?`${due.length} 个区域待清洁`:'目前没有到期区域';
    if(active)view.actions.push(presetAction('cleaningDone','记录这次清洁',presetActionForms.cleaningDone.map(f=>f.key==='zones'?
      {...f,options:areas.map(s=>({id:s.id,label:s.title}))}:f)));
    const history=new Map<string,CleaningViewBatch>();
    for(const area of areas){
      const every=presetLatest(e,area.id,'clean_interval')[0]?.observation.value??0;
      rows(area.id,area.title,`${every} 天一次 · ${due.includes(area)?'待清洁':'下次 '+time(area.endAt)}`,[]);
      for(const fact of presetLatest(e,area.id,'cleaned')){
        const o=fact.observation,key=o.outcome??o.id;const found=history.get(key);
        if(found)found.areas.push(area.title);else history.set(key,{id:key,areas:[area.title],at:o.at,who:person(o.performerId)});
      }
    }
    for(const h of Array.from(history.values()).sort((a,b)=>b.at-a.at).slice(0,40))rows(h.id,h.areas.join('、'),time(h.at)+' · '+h.who+'完成',[action('cleaningUndo','撤销这次清洁',h.id)]);
    add('stop','停止清洁提醒');return view;
  }
  if(main&&p.presetId==='LS-383'){
    const places=plusStoragePlaces(e,id);
    add('storageItem','记下物品');add('storagePlace','新位置');
    view.hasSearch=true;
    for(const object of e.subjects.filter(s=>s.group===inspectionObjectGroup&&!s.archived)){
      const history=presetLatest(e,object.id,'storage_location');const latest=history[0]?.observation;
      const atPlace=places.some(s=>s.id===latest?.outcome),unknown=latest?.outcome==='unknown'&&latest.id.startsWith(id+':location:');
      if(!latest||!atPlace&&!unknown)continue;
      const current=plusStoragePath(e,latest.outcome??'');
      const note=latest.memo?' · '+latest.memo:'';
      view.rows.push({id:object.id,label:object.title,detail:current+note+' · 最近核实 '+time(latest.at),searchable:true,
        actions:active?[presetAction('storageMove','移动 / 核实',presetActionForms.storageMove.map(f=>f.key==='place'?{...f,initial:atPlace?latest.outcome:'',optional:false}:f.key==='memo'?{...f,initial:latest.memo}:f),object.id),
          ...(atPlace?[action('storageUnknown','标为未知',object.id)]:[])]:[]});
      for(const h of history.slice(1,7)){
        const previous=h.observation;rows(previous.id,object.title,time(previous.at)+' · 原位置：'+plusStoragePath(e,previous.outcome??''));
        view.rows[view.rows.length-1].searchable=true;
      }
    }
    if(!view.rows.length)view.lines.push('还没有物品记录。');
    add('stop','归档这个空间');return view;
  }
  if(main&&p.presetId==='LS-140'){
    const ctx=p.localContext, unit=ctx?.writingUnit??'字';
    const initial=presetLatest(e,main.id,'writing_initial')[0]?.observation.value??0;
    const facts=presetLatest(e,main.id,'writing_change');
    const sum=plusWordSummary(initial,facts.slice().reverse().map(plusWordChange));
    view.headline=String(sum.total)+' '+unit;view.tiles=[{label:'累计新增',detail:'+'+String(sum.added)},{label:'累计删除',detail:'−'+String(sum.removed)}];
    view.lines.push('初始基准 '+String(initial)+' '+unit+' · 已知净增 '+String(sum.added-sum.removed)+' '+unit);
    if(ctx?.writingGoal){view.progress=Math.min(100,sum.total/ctx.writingGoal*100);view.lines.push(`目标 ${ctx.writingGoal} ${unit} · ${Math.round(sum.total/ctx.writingGoal*100)}%`);}
    if(active&&main.drawerId&&book.drawers.some(d=>d.id===main.drawerId&&!d.archived))view.drawerId=main.drawerId;
    add('writingChange','记一次增删');add('writingTotal','核对当前总数');
    for(const entry of facts.slice(0,40)){const change=plusWordChange(entry);const description=change.total===undefined?`新增 ${change.added} · 删除 ${change.removed}`:`总数核对为 ${change.total} ${unit}`;rows(entry.observation.id,description,time(entry.observation.at));}
    add('stop','归档这份稿件');return view;
  }
  if(main&&p.presetId==='LS-039'){
    const facts=presetLatest(e,main.id,'mood'), rule=policies.find(r=>r.id===id+':mood');
    const latest=facts[0]?.observation;
    view.status=active?'心情手记':'已归档';view.headline=latest?plusFeeling(latest.outcome):'今天是什么样的一天？';
    if(latest?.memo)view.lines.push(latest.memo);
    const next=rule&&main.plannedAt!==undefined?plusCalendarAnchors(rule,main.plannedAt,now).find(at=>at>now):undefined;
    view.lines.push(next!==undefined?'下次邀请：'+time(next):'想到就记，不用每天都写。');
    add('moodRecord','记下此刻的心情');
    const current=open.find(c=>c.policyId===rule?.id);if(current)add('moodSkip','这次不写',current.id);
    for(const fact of facts.slice(0,40)){const o=fact.observation;rows(o.id,plusFeeling(o.outcome),time(o.at)+(o.memo?' · '+o.memo:''));}
    add('stop','归档心情手记');return view;
  }
  if(main&&p.presetId==='LS-085'){
    const items=e.subjects.filter(s=>s.group===id+':deliveries'), accepted=items.filter(s=>s.phase==='accepted').length;
    view.headline=`${accepted} / ${items.length} 项已验收`;view.progress=items.length?accepted/items.length*100:0;view.lines.push('约定交付 '+time(main.endAt));
    for(const item of items){
      const actions:PresetAction[]=[];
      const stage=item.phase==='accepted'?'已验收':item.phase==='sent'?'已发出，等验收':item.phase==='revise'?'需修改后再发':'待交付';
      if(item.phase==='sent')actions.push(action('deliveryAccept','验收通过',item.id),action('deliveryRevise','需要修改',item.id),action('deliveryWait','继续等待',item.id));
      else if(item.phase==='accepted')actions.push(action('deliveryReopen','重新核实',item.id));else actions.push(action('deliverySend','确认已送出',item.id));
      rows(item.id,item.title,stage+(item.phase==='sent'?' · 下次核实 '+time(item.plannedAt):''),actions);
      for(const fact of presetLatest(e,item.id,'delivery_stage').slice(0,15)){
        const o=fact.observation;const label=o.outcome==='sent'?'已送出':o.outcome==='accepted'?'验收通过':o.outcome==='revise'?'需要修改':'重新核实';
        rows(o.id,item.title+' · '+label,time(o.at)+(o.memo?' · '+o.memo:''));
      }
    }
    if(items.length&&accepted===items.length)add('deliveryClose','结束交付');add('stop','停止交付跟进');return view;
  }
  if(main&&p.presetId==='LS-053'){
    const rule=policies.find(r=>r.id===id+':birthday');
    const at=rule?plusBirthdayRound(rule,main.plannedAt??0,now):undefined, offset=rule?.utcOffsetMinutes??0;
    const year=at===undefined?'':String(plusBirthdayYear(at,offset));
    view.headline=at===undefined?'待核实公历日期':new Date(at+offset*60000).toISOString().slice(0,10);
    view.lines.push('每年的准备独立计算。非闰年不为 2 月 29 日自动改期。');
    if(at!==undefined&&rule)view.lines.push('开始准备：'+time(at+(rule.offsetsMinutes?.[0]??0)*60000));
    for(const task of e.subjects.filter(s=>s.group===id+':birthday-items')){
      const facts=presetLatest(e,task.id,'birthday_ready'), ready=facts.some(r=>r.observation.outcome===year);
      rows(task.id,task.title,year+' 年 · '+(ready?'已准备':'待准备'),year?[action(ready?'birthdayUndo':'birthdayDone',ready?'撤销完成':'确认完成',task.id)]:[]);
      for(const fact of facts.filter(r=>r.observation.outcome!==year).slice(0,10))rows(fact.observation.id,task.title,fact.observation.outcome+' 年 · '+time(fact.observation.at)+' 已准备');
    }
    add('stop','停止生日提醒');return view;
  }

  if(p.presetId==='LS-121'&&main){
    const task=book.tasks.find(t=>t.id===p.localContext?.taskId);
    const drawer=book.drawers.find(d=>d.id===main.drawerId&&!d.archived);
    if(task)view.rows.push({id:'source-task',label:task.title,detail:'触发来源 · 事项',page:'task',sourceId:task.id,actions:[]});
    if(drawer)view.rows.push({id:'source-drawer',label:drawer.title,detail:'关联抽屉',page:'drawer',sourceId:drawer.id,actions:[]});
    if(p.localContext?.reference)view.lines.push('资料索引：'+p.localContext.reference);
    if(main.phase==='waiting'){
      view.lines.push('等项目实际结束');if(!task||task.done)add('reviewEnd','确认项目实际结束');
    }else if(main.actualAt!==undefined){
      view.lines.push('实际结束：'+time(main.actualAt));if(active){view.lines.push('复盘提醒：'+time(main.plannedAt));add('reviewLater','另选复盘时间');add('reviewCorrect','修正实际结束日期');}
    }
    for(const item of open)rows(item.id,'项目待复盘',time(item.openedAt),[action('reviewStructured','写一次复盘',item.id),action('reviewSkip','不做这次复盘',item.id)]);
    for(const o of presetLatest(e,main.id,'project_review'))rows(o.observation.id,'复盘 · '+time(o.observation.at),o.observation.memo??'');
    for(const o of presetLatest(e,main.id,'review_abandoned'))rows(o.observation.id,'不做本次复盘',time(o.observation.at));
    add('stop','停止此预设');return view;
  }
  if(p.presetId==='LS-065'&&scan){
    const allow=scan.sourceDreamIds??[], excluded=p.localContext?.excludedIds??[];
    view.lines.push((allow.length?'关注 '+String(allow.length)+' 项梦想':'关注全部梦想')+' · 排除 '+String(excluded.length)+' 项');
    view.lines.push('至少写下 '+String(scan.minAgeDays)+' 天 · 两次提醒间隔 '+String(scan.cooldownDays)+' 天');
    if(!receiptRows.length)view.lines.push('还没有重访记录，暂无合适内容时不会发消息。');
    if(active)view.actions.push(presetAction('wishScope','调整关注范围',presetActionForms.wishScope.map(f=>({...f,initial:(f.key==='dreams'?allow:excluded).join(',')}))));
    for(const r of receiptRows){
      const dream=book.want?.dreams.find(d=>d.id===r.sourceId);
      view.rows.push({id:r.key,label:dream?.title??'原愿望已移除',detail:time(r.at)+(dream&&excluded.includes(dream.id)?' · 已不再提示':''),
        page:dream?'dream':undefined,sourceId:dream?.id,actions:active&&dream&&!excluded.includes(dream.id)?[action('wishHide','不再提示这个愿望',r.key)]:[]});
    }
    add('stop','停止此预设');return view;
  }
  if(p.presetId==='LS-058'&&main&&scan){
    if(active&&!enabled)view.status='邀请已暂停';
    const drawer=book.drawers.find(d=>d.id===main.drawerId&&!d.archived), activity=hobbyActivityAt(book,e,main,now);
    view.lines.push(activity>0?'最近活动记录：'+time(activity):'尚无活动记录，从启用此预设后开始观察。');
    view.lines.push('观察间隔 '+String(scan.afterDays)+' 天 · 提醒冷却 '+String(scan.cooldownDays)+' 天');
    if((main.plannedAt??0)>now)view.lines.push('提醒暂停至 '+time(main.plannedAt));
    if(drawer){view.rows.push({id:'source-hobby',label:drawer.title,detail:'活动记录来源',page:'drawer',sourceId:drawer.id,actions:[]});if(active)view.drawerId=drawer.id;}
    for(const o of presetLatest(e,main.id,'hobby_activity'))rows(o.observation.id,'手动确认做过',time(o.observation.at));
    for(const r of receiptRows)rows(r.key,'已发出活动记录提醒',time(r.at));
    add('hobbyDone','做过了，记一下');if(enabled)add('hobbyLater','稍后再提醒');add(enabled?'hobbyPause':'hobbyResume',enabled?'先暂停':'恢复邀请');add('stop','停止此预设');return view;
  }
  const inspection=e.inspection,rule=inspection?.rules.find(r=>r.id===id+':list');
  if(main&&inspection&&rule){
    const season=p.presetId==='LS-231',restore=p.presetId==='LS-368';
    const runs=inspection.runs.filter(r=>r.ruleId===rule.id).slice().reverse(), current=runs[0];
    if(p.localContext?.contact)view.lines.push('维护区域：'+p.localContext.contact);
    if(main.plannedAt!==undefined)view.lines.push('本次节点：'+time(main.plannedAt));
    if(season)view.lines.push(main.endAt!==undefined?'下个换季节点：'+time(main.endAt):'下个换季节点未设置');
    if(active&&(!current||current.closedAt!==undefined)&&main.phase!=='no_next')add('checkStart',restore?'开始核实恢复清单':season?'开始换季检查':'开始逐件盘点');
    if(active&&season)add('checkNext',main.phase==='checking'?'安排下个换季节点':'设置本次换季节点');
    if(current&&current.closedAt===undefined){
      const pending=inspectionRunPending(inspection,current);
      view.lines.push('本轮已核实 '+String(current.subjectIds.length-pending.length)+' / '+String(current.subjectIds.length)+' 项');
      if(!pending.length)add('checkFinish','结束本轮核实');
      if(!restore&&pending.some(key=>subject(key)?.archived===true))add('checkAbandon','结束本轮，保留未核实项');
      for(const target of pending){
        const object=subject(target), shared=presetLatest(e,target,'storage_location')[0];
        const checkFields=presetActionForms.checkConfirm.filter(f=>f.key!=='position'||!shared&&rule.fieldIds.includes('life-preset-object-position'));
        rows('pending:'+target,object?.title??'原对象不可用','待核实'+(shared?' · '+plusStoragePath(e,shared.observation.outcome??''):''),object&&!object.archived?[presetAction('checkConfirm','核实这项',checkFields,target)]:[]);
      }
    }
    for(const r of runs){
      const facts=inspection.facts.filter(f=>f.runId===r.id).slice().reverse();
      if(r.closedAt!==undefined)rows('history:'+r.id,'核实历史',time(r.closedAt)+' · 已核实 '+String(facts.length)+' / '+String(r.subjectIds.length)+' 项');
      for(const f of facts){
        const text=f.values.map(v=>v.text??'').filter(t=>t&&t!=='无备注'&&t!=='未记录').join(' · '), object=subject(f.subjectId);
        view.rows.push({id:f.id,label:object?.title??'原对象不可用',detail:time(f.recordedAt)+' · '+text,actions:[],page:object?.group==='inspection-object'?'inspectionObject':undefined,sourceId:object?.id});
      }
    }
    if(!restore){add('stop','停止此预设');return view;}
  }
  if((followPresetIds.includes(p.presetId)||deadlinePresetIds.includes(p.presetId)||checkPresetIds.includes(p.presetId))&&main){
    const config=p.localContext;
    const follow=followPresetIds.includes(p.presetId), deadline=deadlinePresetIds.includes(p.presetId), check=checkPresetIds.includes(p.presetId);
    const loan=p.presetId==='LS-279', lease=p.presetId==='LS-285', trial=p.presetId==='LS-342', plant=p.presetId==='LS-233', game=p.presetId==='MY-gameevent';
    const current=lease?group.find(s=>s.phase==='open')??group[group.length-1]??main:main;
    if(config?.contact)view.lines.push((loan?'借给：':game?'游戏：':'跟进对象：')+config.contact);
    if(config?.version)view.lines.push('版本：'+config.version);
    if(config?.zone&&game&&config.timeOffset!==undefined&&current.endAt!==undefined){
      const dt=new Date(current.endAt+config.timeOffset*60000).toISOString().slice(0,16).replace('T',' ');
      view.lines.push('公告时间：'+dt+' UTC'+(config.zone==='Z'?'':config.zone));
    }else if(config?.zone)view.lines.push('来源说明：'+config.zone);
    if(config?.reference)view.lines.push(config.reference);
    const source=config?.noteId?book.notes.find(n=>n.id===config.noteId&&n.room===p.roomId):undefined;
    if(source&&new HistoryAccess(book,now).noteAllowed(source)&&!book.mail?.recallExcluded.includes(source.id))rows('reply-source','原消息','打开当时的聊天记录',[],source.id);
    if(main.startAt!==undefined)view.lines.push((loan?'借出时间：':'发送时间：')+time(main.startAt));
    if(loan||deadline)view.lines.push((loan?'约定归还：':lease?'租约到期：':trial?'试用结束：':'截止时间：')+time(current.endAt));
    if(loan&&active&&current.endAt!==undefined&&now>=current.endAt)view.lines.push('已到约定归还时间 · 尚未确认归还');
    if((follow||check)&&active)view.lines.push((current.plannedAt!==undefined&&current.plannedAt<=now?'已到待处理时间：':'下次提醒：')+time(current.plannedAt));
    if(lease||trial){
      const cutoff=subject(current.id+':notice')?.endAt;
      view.lines.push((lease?'通知期限：':'取消期限：')+time(cutoff));
    }
    if(trial){
      view.lines.push('自动续费：'+(config?.renewal==='yes'?'会':config?.renewal==='no'?'不会':'待核实'));
      const c=config?.currency??'CNY';
      view.lines.push('预计续费金额：'+(config?.amountMinor===undefined?'未知':(c==='CNY'?'¥':c+' ')+(config.amountMinor/100).toFixed(2)));
      const intent=['trial_intent_keep','trial_intent_cancel'].flatMap(metric=>presetLatest(e,current.id,metric)).sort((a,b)=>b.observation.at-a.observation.at||b.recordedAt-a.recordedAt)[0];
      if(intent&&active)view.headline=localOutcomes[intent.observation.metric];
      const paid=presetLatest(e,current.id,'trial_paid_amount')[0]?.observation.value;
      if(paid!==undefined)view.lines.push(`实际已付 ${c} ${(paid/100).toFixed(2)}`);
    }
    if(follow){
      add('localDone',loan?'确认已归还':'确认收到回复');add('localLater','另选下次跟进时间');
      if(current.plannedAt!==undefined&&current.plannedAt<=now)add('localContinue','继续等，'+String(config?.intervalDays??3)+' 天后再问');
      if(loan)add('localLoanDue','修改约定归还时间');
    }else if(lease){
      add('localLeaseRenew','确认续签，设置新租期');add('localDone','确认已结束租约');add('localUndecided','记录暂未决定');
    }else if(trial){
      add('trialKeep','继续使用（不代表已付款）');add('trialPaid','确认已付款');add('localIntentCancel','打算取消');add('localCancelled','确认已取消');
    }else if(deadline){
      add('localDone',game?'确认已处理活动':'确认已办理');add(game?'gameDue':'localDue','改截止时间');add('deadlineLater','另外约一次提醒，不改截止');
      if(current.plannedAt!==undefined)view.lines.push('另约的提醒：'+time(current.plannedAt));
    }else{
      add(plant?'localSoil':'localRestore',plant?'记录检查土壤':'记录恢复验证结果');
      if(plant)add('localWater','记录实际浇水');
      add('localLater','另外约一次提醒');
    }
    for(const item of group.slice().reverse()){
      for(const fact of e.observations.filter(o=>o.observation.subjectId===item.id&&o.observation.kind==='event'&&!o.voided).slice().reverse()){
        const o=fact.observation, label=localOutcomes[o.metric]??localOutcomes[o.outcome??''];
        if(label)rows(o.id,label,time(o.at)+(lease?' · 本期到期 '+time(item.endAt):''));
      }
    }
    for(const receipt of receiptRows)rows(receipt.key,'已发出提醒',time(receipt.at));
    add('stop','停止此预设');return view;
  }
  switch(p.presetId){
    case 'LS-166':{
      if(main?.phase==='wash_tool'&&p.localContext?.washMinutes){
        const runs=group.filter(item=>item.id!==main.id);
        const running=runs.find(item=>item.phase==='running');
        if(active&&running){
          const due=(running.plannedAt??now)+(policies.find(y=>y.subjectId===running.id)?.offsetsMinutes?.[0]??0)*60000;
          view.lines.push((due>now?'洗衣机正在运行，预计检查 ':'可以检查是否能晾晒 · ')+time(due));
          add('hang','确认已经晾晒',running.id);
        }else if(active){
          view.lines.push('衣物放好后，选择洗衣机的档位。机器等待不计入个人投入。');
          if(book.drawers.some(d=>d.id===main.drawerId&&!d.archived))view.drawerId=main.drawerId;
          for(const duration of p.localContext.washMinutes)add('startWash','开始 '+String(duration)+' 分钟档',String(duration));
        }
        for(const run of runs.slice().reverse().slice(0,30)){
          const done=presetLatest(e,run.id,'laundry')[0];
          if(done)rows(run.id,'已确认晾晒',person(done.observation.performerId)+' · '+time(done.observation.at));
        }break;
      }
      const phase=main?.phase;view.lines.push(phase==='loading'?'待放入衣物并启动预设':phase==='hanging'?'已确认晾晒':open.length?'可以检查是否能晾晒':'正在等待洗衣机');
      if(phase==='running')view.lines.push('预计检查 '+time((main?.phaseAt??0)+(policies[0]?.offsetsMinutes?.[0]??0)*60000));
      const done=presetLatest(e,id+':main','laundry')[0];if(done)view.lines.push('实际晾晒：'+person(done.observation.performerId)+' · '+time(done.observation.at));
      if(phase==='loading'&&book.drawers.some(d=>d.id===main?.drawerId&&!d.archived))view.drawerId=main?.drawerId;
      if(phase==='loading')add('load','已放好衣物，开始等待');if(phase==='running')add('hang','确认已经晾晒');break;
    }
    case 'LS-249':{
      const policy=policies.find(y=>y.id===id+':stock'), label=p.localContext?.stockUnit??'克';
      const sealed=p.localContext?.stockScope==='sealed';
      const qty=measure(id+':main','inventory',policy?.unit??'g',policy?.freshnessDays);
      view.lines.push('当前'+(sealed?'未开封储备':'库存')+'：'+(qty===undefined?'未知（待盘点）':number(qty)+' '+label));
      if(policy)view.lines.push('低于 '+number(policy.threshold??0)+' '+label+' 提醒补货 · 盘点有效 '+policy.freshnessDays+' 天');
      const lastOrder=presetLatest(e,id+':main','inventory_order')[0];
      const inTransit=!!lastOrder&&open.some(c=>lastOrder.observation.at>=c.openedAt);
      if(open.length)view.lines.push(inTransit?'已下单，等待收货。下单没有计入库存。':'有一笔补货待处理。实际收货后才计入库存。');
      add('count','盘点库存（'+label+'）');
      if(qty!==undefined){add('use',sealed?'记开封（'+label+'）':'记消耗（'+label+'）');add('receive','记实际收货（'+label+'）');}
      if(open.length&&!inTransit)add('order','标记已下单',open[0].id);
      for(const o of presetLatest(e,id+':main','inventory').slice(0,30))rows(o.observation.id,(o.observation.kind==='absolute'?'盘点':(o.observation.value??0)<0?(sealed?'开封':'消耗'):'实收')+' '+number(Math.abs(o.observation.value??0))+' '+label,time(o.observation.at),[action('void','撤销此笔',o.observation.id)]);
      if(lastOrder)view.lines.push('最近下单：'+time(lastOrder.observation.at));break;
    }
    case 'LS-299':{
      const km=measure(id+':main','distance','km'), at=presetLatest(e,id+':main','service')[0]?.observation.at;
      view.lines.push('累计里程：'+(km===undefined?'未知':number(km)+' 公里'),'上次保养：'+time(at));
      if(at)view.lines.push('按时间下次到期：'+time(at+(policies[0]?.afterDays??0)*DAY));
      if(open.length)view.lines.push('保养待处理');add('odometer','记录累计里程');add('service','确认已保养，设置新基线');break;
    }
    case 'LS-354':{
      const offsets=policies.find(y=>y.id===id+':passport')?.offsetsMinutes??[];if(offsets.length)view.lines.push('按证件有效期提醒：'+offsets.map(n=>n===0?'当天':'提前 '+String(-n/1440)+' 天').join('、'));
      for(const s of group.slice().reverse())rows(s.id,s.archived?'旧护照':s.phase==='renewing'?'新证办理中':'当前护照','有效期 '+time(s.endAt)+(s.archived?' · 已归档':''));
      if(group.some(s=>!s.archived&&s.phase==='valid'))add('renew','标记正在办理');add('replacePassport','已拿到新护照');break;
    }
    case 'LS-108':
      if(main?.phase==='travel_plan'){
        view.lines.push('出发：'+time(main.plannedAt));
        for(const item of group.filter(y=>y.id.startsWith(id+':packing-'))){
          const done=presetLatest(e,item.id,'travel_done')[0];
          const offset=policies.find(y=>y.subjectId===item.id)?.offsetsMinutes?.[0]??0;
          const detail=done?'已完成 · '+time(done.observation.at):'提醒 · '+time((item.plannedAt??0)+offset*60000);
          rows(item.id,item.title,detail,item.phase==='pending'?[action('travelDone','确认准备好',item.id)]:[]);
        }
        add('depart','调整出发时间');break;
      }
      view.lines.push('出发：'+time(main?.plannedAt),main?.done?.includes('buy')?'✓ 用品已备齐':'○ 准备旅行用品',main?.done?.includes('check')?'✓ 行李已检查':'○ 最终检查行李');
      if(!main?.done?.includes('buy'))add('buy','确认用品已备齐');else if(!main.done.includes('check'))add('check','确认完成行李检查');add('depart','调整出发时间');break;
    case 'LS-128':case 'LS-136':{
      const s=p.presetId==='LS-128'?main:e.subjects.filter(y=>y.group===id+':reading').slice(-1)[0];if(!s)break;
      view.drawerId=active&&s.phase!=='finished'&&book.drawers.some(d=>d.id===s.drawerId&&!d.archived)?s.drawerId:undefined;
      const effort=report({kind:'effort',subjectId:s.id});const drawer=book.drawers.find(d=>d.id===s.drawerId);
      view.lines.push('抽屉：'+(drawer?.title??'不可用'),'实际累计：'+number((effort.value??0)/60000)+' 分钟（已确认时迹）');
      if(p.presetId==='LS-128'&&effort.checkpoint){
        const source=engineCheckpointNote(book,s.drawerId??'',p.roomId,now);
        if(source)rows('checkpoint','上一次的断点','与此聊天关联的原始时迹',[],source);
      }
      if(p.presetId==='LS-136'){
        const page=measure(s.id,'pages','page'), target=policies.find(y=>y.subjectId===s.id)?.threshold;
        view.lines.push('进度：'+(page===undefined?'尚未记录':String(page))+' / '+String(target??0)+' 页');
        if(s.phase==='finished')add('reread','开始新一轮重读');
        else if(open.some(c=>c.subjectId===s.id))add('finishReading','确认读完',open.find(c=>c.subjectId===s.id)?.id);else add('pages','记录读到的页码');
        for(const past of e.subjects.filter(y=>y.group===id+':reading'&&y.phase==='finished').slice().reverse()){
          const old=report({kind:'effort',subjectId:past.id});rows(past.id,'已读完的一轮',time(past.endAt)+' · '+number((old.value??0)/60000)+' 分钟');
        }
      }break;
    }
    case 'LS-334':{
      const finance=report({kind:'finances',instanceId:p.id,from:now,to:now+30*DAY});view.lines.push('金额未知：'+String(finance.unknownCount??0)+' 笔');
      for(const c of finance.currencies??[])view.lines.push(c.currency+'  ·  应付 '+(c.dueMinor/100).toFixed(2)+'  /  应收 '+(c.incomingMinor/100).toFixed(2));
      add('obligation','登记一笔应收／应付');
      for(const o of e.obligations.filter(y=>group.some(s=>s.id===y.subjectId)).slice().reverse())rows(o.id,subject(o.subjectId)?.title??'款项',
        (o.cancelled?'已取消':o.direction==='in'?'应收':'应付')+' · '+o.currency+' '+(o.amountMinor===undefined?'未知':(o.amountMinor/100).toFixed(2))+' · '+time(o.dueAt),o.cancelled?[]:[action('cancelObligation','取消这笔义务',o.id)]);break;
    }
    case 'LS-272':{
      const utc=(scan?.utcOffsetMinutes??0)*60000, today=Math.floor((now+utc)/DAY);
      const batches=group.filter(s=>s.phase==='active');
      view.lines.push('临期／已过期：'+String(batches.filter(s=>s.endAt!==undefined&&Math.floor(((s.endAt??0)+utc)/DAY)<=today+(scan?.afterDays??0)).length)+' 批 · 日期未知 '+String(batches.filter(s=>s.endAt===undefined).length)+' 批');
      add('batch','登记一批食品');
      for(const s of group.slice().reverse())rows(s.id,s.title,(s.phase==='consumed'?'已用完':'有效期 '+time(s.endAt)),s.phase==='active'?[action('batchExpiry','改有效期',s.id),action('consume','确认用完',s.id)]:[]);break;
    }
    case 'LS-046':{
      const latest=presetLatest(e,id+':main','contact');const confirmed=latest.find(o=>o.observation.outcome==='confirmed');
      view.lines.push('最近已确认联系：'+(confirmed?time(confirmed.observation.at):'尚无记录'));if(!enabled&&active)view.status='已暂停';
      add('contact','记录这次联系');add(enabled?'pause':'resume',enabled?'暂停邀请':'恢复邀请');
      for(const l of latest.slice(0,30))rows(l.observation.id,l.observation.outcome==='not_reached'?'未接通':l.observation.performerId==='visit'?'见面':l.observation.performerId==='call'?'通话':'已联系',time(l.observation.at));break;
    }
    case 'LS-152':{
      const access=new HistoryAccess(book,now);if(!enabled&&active)view.status='已暂停';
      view.lines.push('召回范围：'+(book.rooms.find(r=>r.id===scan?.sourceRooms?.[0])?.title??'不可用'));add(enabled?'pause':'resume',enabled?'暂停召回':'恢复召回');
      for(const r of receiptRows.slice(0,30)){
        const note=book.notes.find(n=>n.id===r.sourceId);
        if(!note||!scan?.sourceRooms?.includes(note.room)||!access.noteAllowed(note)||book.mail?.prefs.recallExcludedRooms.includes(note.room)||book.mail?.recallExcluded.includes(note.id))continue;
        rows(r.key,note.text.slice(0,100),time(note.at)+(r.adoptionId?' · 已转成梦想':''),r.adoptionId?[]:[action('adopt','采用为梦想',r.key),action('project','采用为项目',r.key)],note.id);
      }break;
    }
    case 'LS-079':
      add('shift','添加一个班次');
      for(const s of group.slice().reverse())rows(s.id,s.title,s.archived?'已取消／休息':'计划：'+time(s.startAt)+' → '+time(s.plannedAt)+' · 实际下班：'+time(s.actualAt),s.archived||s.actualAt?[]:
        [action('reschedule','调班',s.id),action('off','记录实际下班',s.id),action('rest','取消此班',s.id)]);break;
    case 'LS-370':{
      const current=e.roles?.find(r=>r.id===id+':primary')?.subjectId;
      for(const s of group.slice().reverse())rows(s.id,s.title,(s.id===current?'主力电脑':'旧设备')+' · 保修至 '+time(s.endAt)+' · 备份 '+time(s.plannedAt));
      add('replaceComputer','更换主力电脑');add('backup','安排下一次主力电脑备份');cases('doneBackup','确认检查已完成');break;
    }
    case 'LS-416':{
      const m=e.modes?.find(y=>y.id===id+':trip');if(m){view.status=active?(m.from>now?'尚未开始':'旅行模式中'):view.status;
        view.lines.push(time(m.from)+' 至 '+time(m.until));for(const f of m.effects)rows(f.policyId,e.policies.find(y=>y.id===f.policyId)?.title??'提醒规则',f.action==='handoff'?'照护交接提示':'静默');}
      add('extend','调整结束时间');add('exit',m&&m.from>now?'取消旅行模式':'现在退出旅行模式');break;
    }
    case 'LS-034':{
      const window=p.windowDays??7;
      const r=report({kind:'series',subjectId:id+':main',metric:'mass',unit:'kg',from:Math.max(1,now-window*DAY),perDay,utcOffsetMinutes:-new Date(now).getTimezoneOffset()});
      view.lines.push('最近 '+String(window)+' 天：'+(r.average===undefined?'暂无测量':'平均 '+number(r.average)+' kg · '+String(r.readings?.length??0)+' 条'),perDay?'同日取末次':'同日逐条统计');add('weigh','新增测量');
      for(const o of presetLatest(e,id+':main','mass').slice(0,50))rows(o.observation.id,number(o.observation.value??0)+' '+(o.observation.unit??''),time(o.observation.at)+(o.revision?' · 已更正':''),[action('correct','更正此笔',o.observation.id)]);break;
    }
    case 'LS-384':{
      const state=main?.phase??'';
      if(main&&state.startsWith('repair_')){
        const labels:Record<string,string>={repair_prepared:'尚未送修',repair_sent:'等待维修方回复',repair_quoted:'已报价 · 等你确认',repair_approved:'已同意维修',repair_ready:'修好待取回',repair_returned:'已取回',repair_cancelled:'已确认取消'};
        const currency=p.localContext?.currency??'CNY';
        const money=(value:number|undefined):string=>value===undefined?'未记录':currency+' '+(value/100).toFixed(2);
        view.headline=labels[state];view.lines.push('维修方：'+(p.localContext?.vendor??'待核实'));
        const quotes=presetLatest(e,main.id,'repair_quote'),paid=presetLatest(e,main.id,'repair_paid')[0];
        if(quotes.length)view.lines.push('最近报价（不是付款）：'+money(quotes[0].observation.value));
        if(paid)view.lines.push('实际付款：'+money(paid.observation.value),'保修至：'+time(main.endAt));
        if(active&&state!=='repair_prepared')view.lines.push('下次核实：'+time(main.plannedAt));
        if(state==='repair_prepared')add('repairSend','确认已送修');
        if(['repair_sent','repair_quoted','repair_approved'].includes(state)){add('repairQuote','记录报价');add('repairReady','对方通知修好');}
        if(state==='repair_quoted')add('repairApprove','同意维修');
        if(state==='repair_ready')add('repairPickup','确认已取回');
        if(active&&state!=='repair_prepared')add('repairWait','还在等，调整下次跟进');
        if(state!=='repair_ready')add('repairCancel','确认取消');
        for(const quote of quotes)rows(quote.observation.id,'报价 '+money(quote.observation.value),time(quote.observation.at));
        const outcomes:Record<string,string>={sent:'已送修',approved:'同意维修',ready:'对方通知修好',returned:'确认取回',cancelled:'已取消'};
        for(const f of presetLatest(e,main.id,'repair_step')){const o=f.observation;rows(o.id,outcomes[o.outcome??'']??'维修记录',time(o.at)+(o.memo?' · '+o.memo:''));}
        break;
      }
      const current=allCases[0], close=e.closeouts?.find(x=>x.caseId===current?.id);
      view.lines.push((main?.title??'设备')+' · '+(close?'已修复／收回':'外部维修中'));
      if(current)view.lines.push('现在跟进：'+person(current.assigneeId));
      if(close)view.lines.push('执行人：'+person(close.performerId),'维修费：¥'+(close.expenseMinor/100).toFixed(2),'保修截至：'+(close.coverageUntil===undefined?'无保修日期':time(close.coverageUntil)));
      if(current?.status==='open'){add('assign','转交跟进',current.id);add('close','已收回，记录维修结果',current.id);}break;
    }
  }
  if(p.presetId!=='LS-416')add('stop',p.presetId==='LS-108'?'取消旅行准备':'停止此预设');
  return view;
}
