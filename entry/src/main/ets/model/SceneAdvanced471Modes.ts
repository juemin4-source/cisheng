import type { Scene471 } from './Scene471Catalog';
import type { LifeBook } from './Journal';
import type { EngineMode, EngineModeEffect, EnginePresetInstance, EngineState } from './LifeEngineTypes';
import type { EnginePresetView } from './EnginePresetView';
import type { PresetTxn } from './EnginePresetApplication';
import type { PresetField } from './EnginePresetCatalog';
import { need, reject } from './EnginePresetApplication.ts';
import { presetActive, presetPolicies, presetLatest } from './EnginePresetView.ts';
import { scene471Paused, scene471Pausable, scene471SetPaused } from './Scene471Lifecycle.ts';
import { engineModeAt } from './LifeEngine.ts';
import { action, choice, config, configure, current, DAY, defaults, field, main, memo, stamp } from './SceneAdvanced471Shared.ts';

const departures=['scene-LS-415','scene-LS-417','scene-LS-418','scene-LS-419','scene-LS-420','scene-LS-421','scene-LS-422','scene-LS-423'];
export function modeSetup(s:Scene471):PresetField[] {
  return s.canonical==='LS-416'?[]:[field('start','开始生效时间','date','now'),field('end','结束生效时间','date'),field('policies','本聊天要临时静默的规则（选择静默，不做交接）','policies')];
}
function effects(e:EngineState,p:EnginePresetInstance,raw:string):EngineModeEffect[]{
  const out:EngineModeEffect[]=[],seen=new Set<string>();
  for(const part of raw.split(',')){
    const bits=part.split('/'),rule=e.policies.find(r=>r.id===bits[0]&&r.roomId===p.roomId);
    need(bits.length===2&&bits[1]==='mute'&&!!rule&&rule.enabled!==false&&rule.importance!=='essential'&&rule.kind!=='session_start'&&!seen.has(bits[0]));
    const owner=e.presets?.find(q=>bits[0].startsWith(q.id+':'));
    need(!owner||owner.roomId===p.roomId&&scene471Pausable(e,owner));
    seen.add(bits[0]);out.push({policyId:bits[0],action:'mute'});
  }
  need(out.length>0&&out.length<=60);return out;
}
export function modeInstall(x:PresetTxn,s:Scene471):void {
  if(s.canonical==='LS-416'){configure(x.p,{zone:String(x.r.utcOffsetMinutes??0)});main(x,'return');return;}
  const start=x.date('start'),end=x.date('end','future');need(end>start);effects(x.e,x.p,x.val('policies'));
  configure(x.p,{zone:String(x.r.utcOffsetMinutes??0),start:String(start),end:String(end),policies:x.val('policies')});main(x,'ready');
}
function ownMode(e:EngineState,p:EnginePresetInstance):EngineMode|undefined {return e.modes?.find(m=>m.id===p.id+':trip');}
function exits(e:EngineState,p:EnginePresetInstance,now:number):EnginePresetInstance[]{
  return (e.presets??[]).filter(q=>{
    if(q.id===p.id||q.roomId!==p.roomId||q.stoppedAt!==undefined||(q.presetId!=='LS-416'&&!departures.includes(q.presetId)))return false;
    const m=ownMode(e,q);return !!m&&m.from<=now&&now<m.until&&m.effects.every(f=>e.policies.some(r=>r.id===f.policyId&&r.roomId===q.roomId));
  });
}
// Same prospective close as the dedicated travel handler. Never reconstruct policy switches from a snapshot.
export function endMode(x:PresetTxn,p:EnginePresetInstance):void {
  const m=ownMode(x.e,p);if(!m||m.until<=x.now)reject({code:'CONFLICT'});
  if(m.from>=x.now)x.e.modes=x.e.modes?.filter(y=>y.id!==m.id);
  else x.cmd({op:'set_life_mode',engineMode:{...m,until:x.now}});
  p.stoppedAt=x.now;
}
export function modeAct(x:PresetTxn,s:Scene471):void {
  const c=config(x.p),a=x.r.action;
  if(s.canonical==='LS-416'){
    need(a==='a471Return');const other=exits(x.e,x.p,x.now).find(y=>y.id===x.r.target);if(!other)reject({code:'CONFLICT'});
    endMode(x,other);other.revision++;memo(x,'a471_return',other.id);return;
  }
  if(a==='a471ModeEnd'){endMode(x,x.p);return;}
  need(a==='a471ModeEnable');current(!ownMode(x.e,x.p)&&Number(c.end)>x.now);
  x.cmd({op:'set_life_mode',engineMode:{id:x.id('trip'),revision:0,from:Math.max(Number(c.start),x.now),until:Number(c.end),priority:10,effects:effects(x.e,x.p,c.policies)}});
}
function related(e:EngineState,p:EnginePresetInstance,v:EnginePresetView,ids:string[],detail:string):void {
  for(const q of e.presets??[]){if(q.roomId===p.roomId&&q.stoppedAt===undefined&&ids.includes(q.presetId.replace(/^scene-/,'')))v.rows.push({id:q.id,label:q.title??q.presetId,detail,actions:[],page:'presetEngine',sourceId:q.id});}
}
export function modeView(e:EngineState,p:EnginePresetInstance,s:Scene471,now:number,v:EnginePresetView):void {
  if(s.canonical==='LS-416'){
    const active=exits(e,p,now);v.headline=active.length?`${active.length} 个生效中的模式可结束`:'当前聊天没有待结束的模式';
    v.lines.push('确认返回只结束选中的覆盖。其他模式和原规则保持原状。');
    for(const q of active){const m=ownMode(e,q)!;v.rows.push({id:q.id,label:q.title??'旅行模式',detail:'原定至 '+stamp(m.until,p),actions:[action('Return','确认返回，结束此模式',q.id)]});}
    for(const r of presetLatest(e,p.id+':main','a471_return').slice(0,10)){const q=e.presets?.find(y=>y.roomId===p.roomId&&y.id===r.observation.memo);v.lines.push(stamp(r.observation.at,p)+' 已确认返回并结束 '+(q?.title??'所选模式'));}
    related(e,p,v,['LS-459'],'打开已有的旅行照片安排');return;
  }
  const c=config(p),m=ownMode(e,p);v.headline=m?(now<m.from?'已启用，等待生效':now<m.until?'临时模式生效中':'覆盖已结束'):'尚未启用';
  v.lines.push(stamp(m?.from??Number(c.start),p)+' — '+stamp(m?.until??Number(c.end),p));
  for(const part of c.policies.split(',')){const r=e.policies.find(y=>y.id===part.split('/')[0]&&y.roomId===p.roomId);if(r)v.rows.push({id:r.id,label:r.title,detail:r.enabled===false?'原规则已停用':m&&engineModeAt(e,r,now)?.mode.id===m.id?'此模式正在静默':'未由此模式静默',actions:[]});}
  if(p.stoppedAt!==undefined)v.headline='临时模式已停止';
  if((m?.until??Number(c.end))<=now){v.status='已到期';v.active=false;}
  if(!m&&Number(c.end)>now)v.actions.push(action('ModeEnable','启用指定规则的临时免扰'));
  if(m&&m.until>now)v.actions.push(action('ModeEnd',now<m.from?'取消待生效模式':'结束临时模式'));
  if(s.canonical==='LS-420')related(e,p,v,['LS-079','LS-080','LS-081'],'在原排班中调整单日班次');
  if(s.canonical==='LS-415')related(e,p,v,['LS-108','LS-112','LS-458'],'打开已有出发准备事项，不自动建单或交接');
}

// Maintenance projections only. A receipt is an in-book event, not evidence that the OS delivered anything.
function diagnose(book:LifeBook,e:EngineState,p:EnginePresetInstance,s:Scene471,now:number,v:EnginePresetView):void {
  const code=s.canonical, gap=Number(config(p).gap??defaults(s).gap??30), cutoff=now-gap*DAY;
  v.lines.push('仅检查当前聊天的本地手帐；核实候选不是自动处置。');
  if(code==='LS-429'||code==='LS-430'||code==='LS-431'){
    v.headline=code==='LS-429'?'系统通知权限未经核实':code==='LS-430'?'没有跨端同步确认凭据':'没有备份恢复确认凭据';
    if(code==='LS-429')v.lines.push('手帐通知偏好：'+(book.proactive?.notifications===undefined?'未设置':book.proactive.notifications?'开启':'关闭')+'；不代表平台授权。');
    if(code==='LS-430')v.lines.push('本机记录存在不表示另一台设备已经接收。');
    if(code==='LS-431')v.lines.push('当前手帐可读取不表示备份文件存在或可恢复。');return;
  }
  const ps=(e.presets??[]).filter(q=>q.id!==p.id&&q.roomId===p.roomId&&!/^scene-LS-4(2[4-9]|3[0-2])$/.test(q.presetId));
  for(const q of ps){
    const rules=presetPolicies(e,q),ids=new Set(rules.map(r=>r.id)),open=e.cases.filter(t=>ids.has(t.policyId)&&t.status==='open'),active=presetActive(e,q,now);
    const enabled=rules.filter(r=>r.enabled!==false),quiet=enabled.filter(r=>['mute','handoff'].includes(engineModeAt(e,r,now)?.effect.action??''));
    const paused=scene471Paused(e,q,now),state=paused?'已主动暂停':!active?'已停止或结束':!rules.length?'无引擎提醒规则':!enabled.length?'全部规则已停用':quiet.length===enabled.length?'当前规则全部被临时覆盖':'使用中';
    const subs=e.subjects.filter(t=>t.id.startsWith(q.id+':')),subIds=new Set(subs.map(t=>t.id));
    // Automatic materialization can advance phaseAt each day; it is not an owner response.
    const last=e.observations.filter(t=>subIds.has(t.observation.subjectId)&&t.recordedAt<=now).reduce((n,t)=>Math.max(n,t.recordedAt),subs.reduce((n,t)=>Math.max(n,t.actualAt!==undefined&&t.actualAt<=now?t.actualAt:0),Math.max(q.createdAt,(q.lastOwnerActionAt??0)<=now?q.lastOwnerActionAt??0:0)));
    let detail='';
    if(code==='LS-424')detail=state+' · '+enabled.length+' 条启用规则，'+open.length+' 个待处理事项';
    if(code==='LS-425'&&active&&last<cutoff&&open.some(t=>enabled.some(r=>r.id===t.policyId)))detail='当前有未处理事项；最近可见记录 '+stamp(last,p);
    if(code==='LS-426'&&(paused||active&&rules.length>0&&(!enabled.length||quiet.length===enabled.length)))detail=state+'；须在原委托核实，不自动恢复';
    if(code==='LS-427'&&last<cutoff)detail='最近可见记录 '+stamp(last,p)+'；长时间无记录不等于过时';
    if(code==='LS-428'){
      const broken=rules.filter(r=>r.subjectId&&!e.subjects.some(t=>t.id===r.subjectId)||r.roleId&&!e.roles?.some(t=>t.id===r.roleId));
      if(broken.length)detail=broken.length+' 条规则找不到引用对象';
      else if(open.some(t=>!e.subjects.some(y=>y.id===t.subjectId)))detail='待处理事项缺少主体';
      else if(open.some(t=>rules.some(r=>r.id===t.policyId&&r.enabled===false)))detail='仍有未关闭事项，但对应提醒规则已停用；请在原委托核实';
      else if(e.receipts.some(r=>ids.has(r.policyId)&&r.noteId&&!book.notes.some(n=>n.id===r.noteId)))detail='有本地回执找不到对应聊天条目，不据此推断通知送达';
    }
    if(code==='LS-432'&&ps.some(y=>y.id!==q.id&&y.presetId===q.presetId&&y.title===q.title))detail='同源同名候选；可能是两个不同对象';
    if(detail)v.rows.push({id:q.id,label:q.title??q.presetId,detail,actions:[],page:'presetEngine',sourceId:q.id});
  }
  v.headline=v.rows.length+' 项本地检查结果';
}

export function systemSetup(s:Scene471):PresetField[]{return [field('first','首次人工核实时间','date','now'),field('gap','核实间隔（天）','number',String(defaults(s).gap))];}
export function systemInstall(x:PresetTxn,s:Scene471):void {
  need(/^LS-4(2[4-9]|3[0-2])$/.test(s.canonical));configure(x.p,{zone:String(x.r.utcOffsetMinutes??0),gap:String(x.n('gap',1,3650))});
  const sub=main(x,'maintenance',x.date('first')),rule=x.standard('review','anchor',s.name+' · 请人工核实');rule.anchor='planned';rule.subjectId=sub.id;rule.repeatOnMove=true;rule.offsetsMinutes=[0];x.policy(rule);
  if(s.canonical==='LS-426'){const r=x.standard('resumeReview','anchor','到计划恢复时间，请核实');r.anchor='planned';r.group=x.id('resumeChecks');r.phase='waiting';r.offsetsMinutes=[0];r.repeatOnMove=true;x.policy(r);}
}
function candidateView(book:LifeBook,e:EngineState,p:EnginePresetInstance,s:Scene471,now:number):EnginePresetView {
  const v:EnginePresetView={title:s.name,active:true,status:'内部维护',lines:[],actions:[],rows:[]};diagnose(book,e,p,s,now,v);return v;
}
function sameReminders(e:EngineState,p:EnginePresetInstance,q:EnginePresetInstance,now:number):EnginePresetInstance[]{
  return (e.presets??[]).filter(y=>y.roomId===p.roomId&&y.id!==q.id&&y.presetId===q.presetId&&y.title===q.title&&presetActive(e,y,now)&&scene471Pausable(e,y)&&presetPolicies(e,y).some(r=>r.enabled!==false));
}
const external=['LS-429','LS-430','LS-431'],retire=['LS-424','LS-425','LS-427','LS-432'];
const externalValues=['unknown','ok','issue'],externalLabels=['尚未核实','本人已核实正常','本人发现问题'];
function resumeCheck(x:PresetTxn,target:string){return x.e.subjects.find(t=>t.group===x.id('resumeChecks')&&t.id===x.id('resume:'+target));}
function cancelOpenChecks(x:PresetTxn,subject:string):void {
  for(const c of x.e.cases){if(c.subjectId===subject&&c.policyId.startsWith(x.id(''))&&c.status==='open'){c.status='cancelled';c.revision++;}}
}
export function systemAct(x:PresetTxn,s:Scene471):void {
  const a=x.r.action,code=s.canonical,sub=x.subject(x.id('main')),preview=candidateView(x.s.book,x.e,x.p,s,x.now);
  if(a==='a471Review'){
    const note=x.val('note');need(note.length<=400);
    // A bounded snapshot of this review, not a copy of the underlying tasks or reminder facts.
    const sample=preview.rows.slice(0,8).map(r=>r.id),data=JSON.stringify({count:preview.rows.length,sample,note,summary:preview.headline,external:presetLatest(x.e,sub.id,'a471_external')[0]?.observation.outcome});
    x.tick();const open=x.e.cases.find(c=>c.subjectId===sub.id&&c.policyId===x.id('review')&&c.status==='open');
    const fact={id:x.fresh('reviewed'),subjectId:sub.id,metric:'a471_review',kind:'event' as const,at:x.now,outcome:'confirmed',memo:data};
    if(open)x.cmd({op:'complete_life_case',targetId:open.id,engineRevision:open.revision,engineObservation:fact});else x.cmd({op:'record_life_observation',engineObservation:fact});
    x.change(sub,{plannedAt:x.now+Number(config(x.p).gap)*DAY});return;
  }
  if(a==='a471External'){
    const outcome=x.val('result'),note=x.val('note');need(external.includes(code)&&externalValues.includes(outcome)&&note.length<=400);
    x.cmd({op:'record_life_observation',engineObservation:{id:x.fresh('manual'),subjectId:sub.id,metric:'a471_external',kind:'event',at:x.now,outcome,memo:note||undefined}});return;
  }
  if(code==='LS-426'&&a==='a471CloseResumeCheck'){
    const plan=x.selected();current(plan.group===x.id('resumeChecks')&&plan.phase==='waiting');
    const q=x.e.presets?.find(y=>y.id===plan.id.slice(x.id('resume:').length)&&y.roomId===x.p.roomId);
    current(!q||q.stoppedAt!==undefined||!scene471Paused(x.e,q,x.now));x.change(plan,{phase:'reviewed'});return;
  }
  const q=x.e.presets?.find(y=>y.id===x.r.target&&y.roomId===x.p.roomId&&y.id!==x.p.id);if(!q||!preview.rows.some(r=>r.id===q.id))reject({code:'CONFLICT'});
  if(a==='a471PauseCandidate'&&retire.includes(code)){
    current(presetActive(x.e,q,x.now));scene471SetPaused(x,q,true);memo(x,'a471_maintenance','暂停 '+q.id);return;
  }
  if(code==='LS-426'&&scene471Paused(x.e,q,x.now)){
    const plan=resumeCheck(x,q.id);
    if(a==='a471ResumeCandidate'){scene471SetPaused(x,q,false);if(plan?.phase==='waiting')x.change(plan,{phase:'reviewed'});memo(x,'a471_maintenance','确认恢复 '+q.id);return;}
    if(a==='a471ScheduleResume'){
      const at=x.date('at','future');if(plan){cancelOpenChecks(x,plan.id);x.change(plan,{plannedAt:at,phase:'waiting'});}else x.define({id:x.id('resume:'+q.id),group:x.id('resumeChecks'),title:q.title??q.presetId,revision:0,phase:'waiting',plannedAt:at});return;
    }
  }
  if(code==='LS-432'&&a==='a471Merge'){
    current(presetActive(x.e,q,x.now)&&sameReminders(x.e,x.p,q,x.now).some(y=>y.id===x.val('keep')));
    scene471SetPaused(x,q,true);memo(x,'a471_maintenance','归并 '+q.id+' → '+x.val('keep')+'；只暂停重复提醒，历史仍在原实例');return;
  }
  reject();
}
export function systemView(book:LifeBook,e:EngineState,p:EnginePresetInstance,s:Scene471,now:number,v:EnginePresetView):void {
  const candidates=candidateView(book,e,p,s,now),sub=e.subjects.find(t=>t.id===p.id+':main'),code=s.canonical;
  v.status=p.stoppedAt===undefined?'内部维护':'已停止';v.headline=candidates.headline;v.lines.push(...candidates.lines);
  for(const row of candidates.rows){
    const q=e.presets?.find(y=>y.id===row.id);if(!q)continue;
    if(retire.includes(code)&&presetActive(e,q,now)&&scene471Pausable(e,q)){
      row.actions.push(action('PauseCandidate','暂停这项非关键提醒',q.id));
      if(code==='LS-432'){const keeps=sameReminders(e,p,q,now);if(keeps.length)row.actions.push(action('Merge','暂停此重复项并关联保留项',q.id,[choice('keep','保留哪一个实例',keeps.map(t=>t.id),keeps.map(t=>(t.title??t.presetId)+' · '+t.id))]));}
    }
    if(code==='LS-426'&&scene471Paused(e,q,now)){
      row.actions.push(action('ResumeCandidate','确认恢复提醒',q.id),action('ScheduleResume','登记计划恢复时间',q.id,[field('at','到时再次核实','date')]));
      const plan=e.subjects.find(t=>t.id===p.id+':resume:'+q.id&&t.phase==='waiting');if(plan?.plannedAt)row.detail+=' · 计划 '+stamp(plan.plannedAt,p);
    }
    v.rows.push(row);
  }
  if(code==='LS-426')for(const plan of e.subjects.filter(t=>t.group===p.id+':resumeChecks'&&t.phase==='waiting')){
    const q=e.presets?.find(y=>y.id===plan.id.slice((p.id+':resume:').length)&&y.roomId===p.roomId);
    if(!q||q.stoppedAt!==undefined||!scene471Paused(e,q,now))v.rows.push({id:plan.id,label:plan.title,detail:'对象已不再暂停，可关闭计划核实；不会改动原对象',actions:[action('CloseResumeCheck','关闭这次计划核实',plan.id)]});
  }
  if(sub?.plannedAt)v.lines.push('下次人工核实 '+stamp(sub.plannedAt,p));
  v.actions.push(action('Review','保存本次核实',undefined,[field('note','核实备注（可空）','text',undefined,true)]));
  if(external.includes(code))v.actions.push(action('External','记录本人实际核实结果',undefined,[choice('result','人工核实结果',externalValues,externalLabels,'unknown'),field('note','核实依据（可空）','text',undefined,true)]));
  for(const metric of ['a471_external','a471_review','a471_maintenance'])for(const r of presetLatest(e,p.id+':main',metric).slice(0,20)){
    const o=r.observation;let detail=o.memo??'';
    if(metric==='a471_external')detail=(externalLabels[externalValues.indexOf(o.outcome??'')]??'未标明')+'（人工记录） '+detail;
    if(metric==='a471_review'){try{const data=JSON.parse(detail) as {summary:string;note:string;sample:string[]};detail=data.summary+(data.note?' · '+data.note:'')+(data.sample.length?' · 样本 '+data.sample.join('、'):'');}catch{detail='无法读取这条核实快照，原记录保留。';}}
    v.rows.push({id:o.id,label:stamp(o.at,p)+' · '+(metric==='a471_external'?'人工核实':metric==='a471_review'?'核实快照':'维护操作'),detail,actions:[]});
  }
}
