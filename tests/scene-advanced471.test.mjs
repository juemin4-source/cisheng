import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import {LifeApplication} from '../entry/src/main/ets/model/LifeApplication.ts';
import {storedLife} from '../entry/src/main/ets/model/LifeContracts.ts';
import {freshBook} from '../entry/src/main/ets/model/Journal.ts';
import {decodeLifeState} from '../entry/src/main/ets/model/LifeSnapshot.ts';
import {enginePresetView} from '../entry/src/main/ets/model/EnginePresetView.ts';
import {engineSuppressedAt} from '../entry/src/main/ets/model/LifeEngine.ts';
import {projectEngineAlarms} from '../entry/src/main/ets/model/EnginePresetAlarms.ts';
import {enginePreset} from '../entry/src/main/ets/model/EnginePresetCatalog.ts';
import {advancedSetup} from '../entry/src/main/ets/model/SceneAdvanced471.ts';
import {findScene471} from '../entry/src/main/ets/model/Scene471Catalog.ts';
import {scene471PresetId} from '../entry/src/main/ets/model/Scene471Routing.ts';

const MIN=60000,DAY=86400000,T=Date.parse('2026-12-08T07:00:00+08:00'),str=String;
const initial=fields=>Object.fromEntries(fields.filter(f=>f.initial!==undefined).map(f=>[f.key,f.initial]));
function rig(){
  let now=T,id=0,raw=JSON.stringify(storedLife(freshBook())),broken=false;
  const rt={now:()=>now,id:()=>`e-${++id}`,roll:()=>.4},repo={load:()=>decodeLifeState(raw),save:s=>{if(broken)throw Error('disk');raw=JSON.stringify(s);}};
  let app=new LifeApplication(repo,rt);
  const run=c=>app.runOwner(c),state=()=>app.ownerLifeEngine(),book=()=>app.ownerView();
  const request=(id,presetId,fields,roomId,title,sourceSceneId)=>({op:'install_engine_preset',enginePreset:{id,roomId,presetId,sourceSceneId,fields,title,utcOffsetMinutes:480}});
  const add=(id,code,extra={},room='life',title=id)=>{const presetId=scene471PresetId(findScene471(code));return run(request(id,presetId,{...initial(enginePreset(presetId).setup),...extra},room,title,code));};
  const act=(id,action,fields={},target)=>run({op:'act_on_engine_preset',enginePreset:{id,action,fields,target,revision:state().presets.find(p=>p.id===id).revision}});
  const view=id=>enginePresetView(book(),state(),id,now,run),ops=id=>[...view(id).actions,...view(id).rows.flatMap(r=>r.actions)];
  return {run,add,act,view,ops,state,book,old:(id,code,fields,room='life',source)=>run(request(id,code,fields,room,id,source)),tick:t=>{now=t;ok(app.refreshLifeEngine());},set:t=>{now=t;},reboot:()=>{app=new LifeApplication(repo,rt);},fail:v=>broken=v,
    agent:c=>app.runAgent('visitor',c,'r'),alarms:()=>projectEngineAlarms(book(),state(),now)};
}
function ok(reply){assert.equal(reply.code,'OK',JSON.stringify(reply));return reply;}
function bad(reply){assert.notEqual(reply.code,'OK');}

test('catalog setup and install routes follow the reviewed advanced scenes; LS-166 keeps its classic route',()=>{
  const dir=new URL('../docs/user/高保真/',import.meta.url),html=readFileSync(new URL(readdirSync(dir).find(n=>n.includes('471')),dir),'utf8');
  const rows=JSON.parse(html.match(/window\.LIFE_CATALOG=(\[.*?\]);/)[1]).filter(r=>['timer','window','shift','rotation','system','mode'].includes(r.kind));
  assert.equal(rows.length,37);
  for(const src of rows){
    const s=findScene471(src.id),setup=advancedSetup(s),fields=initial(setup);
    assert.equal(s.kind,src.kind);
    const route=scene471PresetId(s);
    assert.equal(route,s.canonical==='LS-166'?'LS-166':'scene-'+s.canonical,src.id);
    if(route!=='LS-166')assert.deepEqual(enginePreset(route).setup,setup,src.id);
    if(s.kind==='timer')assert.equal(fields.minutes,src.defaults.minutes==null?undefined:String(src.defaults.minutes));
    if(s.kind==='shift')assert.equal(fields.anchorMode,src.defaults.anchorMode);
    if(s.kind==='system')assert.match(s.sourceStatus,/不进用户预设/);
  }
});

test('global timer: same-title isolation, rollback, external finish, real elapsed spans and only one trace',()=>{
  const r=rig();ok(r.add('timer','LS-018'));ok(r.add('other','LS-018',{},'life','timer'));bad(r.add('invalid','LS-172'));
  for(const minutes of ['1441','10080'])ok(r.add('t'+minutes,'LS-172',{minutes}));
  assert.equal(r.add('huge','LS-172',{minutes:'10081'}).code,'INVALID_ARGUMENT');
  r.fail(true);assert.equal(r.act('timer','a471Start').code,'STORAGE_ERROR');assert.equal(r.book().clock,null);r.fail(false);
  ok(r.act('timer','a471Start'));const sid=r.book().clock.id;assert.equal(r.book().clock.countdownMs,30*MIN);r.reboot();
  bad(r.act('other','a471PauseTimer',{},sid));bad(r.act('timer','a471EndTimer',{},'foreign'));bad(r.act('other','a471Start'));
  r.set(T+5*MIN);ok(r.act('timer','a471PauseTimer',{},sid));r.set(T+45*MIN);assert.match(r.view('timer').lines.join(),/1500 秒/);
  ok(r.act('timer','a471ResumeTimer',{},sid));r.set(T+71*MIN);assert.match(r.view('timer').headline,/等待确认/);assert.equal(r.book().traces.length,0);
  ok(r.act('timer','a471EndTimer',{},sid));assert.equal(r.book().traces.length,1);assert.equal(r.book().traces[0].spans.length,2);assert.equal(r.book().clock,null);bad(r.act('timer','a471EndTimer',{},sid));
  ok(r.act('other','a471Start'));ok(r.run({op:'finish_session',sessionId:r.book().clock.id}));ok(r.run({op:'start_session',roomId:'work',title:'private'}));assert.equal(r.ops('other').some(a=>a.id==='a471EndTimer'),false);assert.doesNotMatch(JSON.stringify(r.view('other')),/private/);r.reboot();
});

test('shift is a real group anchor; night crosses midnight, actual end is not inferred; overrides are day-specific',()=>{
  const r=rig();ok(r.add('s','LS-081',{sequence:'夜班,休息',anchorMode:'actualEnd'}));assert.equal(r.alarms().length,0);
  const rows=r.view('s').rows;assert.match(rows[0].detail,/22:00 — 2026-12-09 06:00/);assert.match(rows[0].detail,/等待实际收工/);assert.equal(rows.length,8); // installation day through local day +7
  ok(r.act('s','a471Override',{type:'白班'},rows[1].id));assert.equal(r.view('s').rows[3].detail,'休息日');
  r.tick(T+23*60*MIN);bad(r.act('s','a471ShiftEnd',{at:str(T+25*60*MIN)},rows[0].id));ok(r.act('s','a471ShiftEnd',{at:'now'},rows[0].id));
  assert.ok(r.alarms().some(a=>a.at===T+(23*60+30)*MIN));bad(r.act('s','a471ConfirmShift',{},rows[0].id));r.tick(T+(23*60+30)*MIN);ok(r.act('s','a471ConfirmShift',{},rows[0].id));
  assert.equal(r.state().cases.filter(c=>c.status==='completed').length,1);bad(r.act('s','a471ConfirmShift',{},rows[0].id));r.reboot();
  r.tick(T+40*DAY);const later='s:shift:'+Date.parse('2027-01-17T00:00:00+08:00');
  assert.ok(r.state().subjects.some(t=>t.id===later&&t.title==='夜班'));assert.ok(r.view('s').rows.some(row=>row.id===later));
  assert.equal(r.ops('s').some(a=>a.id==='a471ExtendShifts'),false);assert.equal(r.act('s','a471ExtendShifts').code,'CONFLICT');
  bad(r.add('invalid','LS-080',{offset:'-1441'}));bad(r.add('badcycle','LS-080',{sequence:'不存在'}));
});

test('windows combine registered legacy and cycling shifts, enforce visibility, recheck both ends on reservation',()=>{
  const r=rig(),m=n=>str(T+n*MIN);ok(r.old('legacy','LS-079',{planned:'5'}));ok(r.act('legacy','shift',{start:m(180),at:m(240),name:'正式会议'}));
  ok(r.add('other','LS-082',{to:'now'},'work'));ok(r.act('other','a471Busy',{name:'不可见',start:m(120),end:m(240)}));
  ok(r.add('w','LS-082',{to:'now',open:'09:00',close:'12:00'}));const gaps=()=>r.view('w').rows.filter(t=>t.actions.some(a=>a.id==='a471Reserve'));
  assert.equal(gaps().length,2);assert.match(gaps()[0].detail,/09:00 — .*10:00/);const stale=gaps()[0].id;
  ok(r.add('w2','LS-082',{to:'now'}));ok(r.act('w2','a471Busy',{name:'新的占用',start:m(150),end:m(160)}));bad(r.act('w','a471Reserve',{name:'过期空档'},stale));
  const fresh=gaps()[0].id;ok(r.act('w','a471Reserve',{name:'实际预留'},fresh));bad(r.act('w','a471Reserve',{name:'重复'},fresh));
  let appointment=r.view('w').rows.find(y=>y.label==='实际预留');bad(r.act('w2','a471RemoveBusy',{},appointment.id));ok(r.act('w','a471RemoveBusy',{},appointment.id));assert.equal(r.book().traces.length,0);
  ok(r.add('s','LS-080',{sequence:'白班'}));assert.equal(gaps().length,0);assert.doesNotMatch(JSON.stringify(r.view('w')),/不可见/);r.reboot();
});

test('return ends only the selected real same-room mode including legacy; overlapping coverage survives',()=>{
  const r=rig();ok(r.old('base','LS-079',{planned:'5'}));const end=str(T+DAY);ok(r.old('old','LS-416',{at:'now',end,policies:'base:planned/mute'}));ok(r.old('work-base','LS-079',{planned:'15'},'work'));ok(r.old('private','LS-416',{at:'now',end,policies:'work-base:planned/mute'},'work'));
  ok(r.add('trip','LS-415',{end,policies:'base:planned/mute'}));ok(r.add('back','LS-416'));assert.deepEqual(r.view('back').rows.map(y=>y.id),['old']);ok(r.act('trip','a471ModeEnable'));r.set(T+MIN);
  bad(r.act('back','a471Return',{},'private'));ok(r.act('back','a471Return',{},'old'));bad(r.act('back','a471Return',{},'old'));let e=r.state(),rule=e.policies.find(y=>y.id==='base:planned');assert.ok(engineSuppressedAt(e,rule,T+MIN));assert.equal(r.view('old').active,false);assert.deepEqual(r.view('back').rows.map(y=>y.id),['trip']);
  ok(r.act('back','a471Return',{},'trip'));e=r.state();assert.ok(!engineSuppressedAt(e,rule,T+MIN));assert.notEqual(e.policies.find(r=>r.id===rule.id).enabled,false);assert.ok(engineSuppressedAt(e,rule,T));assert.equal(e.modes.find(x=>x.id==='private:trip').until,T+DAY);r.reboot();assert.equal(r.view('back').rows.length,0);
  bad(r.add('cross','LS-417',{end,policies:'work-base:planned/mute'}));
});

test('owner maintenance: pause/restore exact instance using shared lifecycle, review snapshots and safe duplicate merge',()=>{
  const r=rig();ok(r.add('a','LS-080',{},'life','同一名称'));ok(r.add('b','LS-080',{},'life','同一名称'));ok(r.add('c','LS-080',{},'work','同一名称'));
  ok(r.add('dedupe','LS-432'));ok(r.add('restore','LS-426'));ok(r.add('inventory','LS-424'));assert.deepEqual(r.view('dedupe').rows.map(y=>y.id),['a','b']);bad(r.act('dedupe','a471Merge',{keep:'c'},'a'));
  ok(r.act('dedupe','a471Merge',{keep:'b'},'a'));assert.equal(r.state().presets.find(t=>t.id==='a').pauses.length,1);assert.notEqual(r.state().policies.find(t=>t.id==='a:shiftNotice').enabled,false);
  ok(r.act('restore','a471ScheduleResume',{at:str(T+DAY)},'a'));r.tick(T+DAY);assert.match(r.view('a').status,/暂停/);ok(r.act('restore','a471ResumeCandidate',{},'a'));assert.ok(r.view('a').active);assert.equal(r.state().presets.find(t=>t.id==='a').pauses[0].until,T+DAY);
  ok(r.act('inventory','a471Review',{note:'只查看，不删除'}));r.reboot();assert.match(JSON.stringify(r.view('inventory')),/只查看，不删除/);assert.equal(r.state().subjects.find(t=>t.id==='inventory:main').plannedAt,T+181*DAY);
  const cmd={op:'install_engine_preset',enginePreset:{id:'external',presetId:'scene-LS-429',roomId:'life',title:'external',fields:{first:'now',gap:'30'}}};assert.equal(r.agent(cmd).code,'FORBIDDEN');
});

test('all nine diagnostics are local; external evidence stays human-labelled and does not grant capabilities',()=>{
  const r=rig();for(let n=424;n<=432;n++)ok(r.add('sys'+n,'LS-'+n));
  for(const n of [429,430,431]){const id='sys'+n;assert.match(r.view(id).headline,/未经核实|没有/);ok(r.act(id,'a471External',{result:'issue',note:'本人检查发现问题'}));ok(r.act(id,'a471Review'));assert.match(JSON.stringify(r.view(id)),/人工记录/);}
  bad(r.act('sys428','a471External',{result:'ok'}));assert.equal(r.book().proactive,undefined);r.reboot();
});

test('LS-461 installs scene rotation, while stored MY-rotation still exposes the classic actions',()=>{
  const r=rig();ok(r.add('r','LS-461'));
  const people=JSON.stringify([{id:'1',name:'我',days:''},{id:'2',name:'家人',days:''}]);
  ok(r.old('classic','MY-rotation',{name:'打扫',people,next:str(T+DAY),days:'7',mode:'done'},'life'));r.reboot();
  assert.deepEqual(r.state().presets.map(p=>[p.presetId,p.sourceSceneId]),[['scene-LS-461','LS-461'],['MY-rotation',undefined]]);
  assert.ok(r.ops('classic').some(a=>a.id==='b3Later'));assert.ok(!r.ops('classic').some(a=>a.id==='a471Swap'));
  ok(r.act('r','a471Swap',{who:'家人'}));ok(r.act('r','a471Defer',{at:str(T+DAY)}));assert.equal(r.state().observations.length,0);
  r.tick(T+DAY);ok(r.act('r','a471TurnDone',{who:'我',at:'now'}));const row=r.view('r').rows[0];
  assert.match(row.label,/预定 家人 → 实际 我/);assert.match(r.view('r').headline,/我/);
  ok(r.act('r','a471UndoTurn',{},row.id));assert.match(r.view('r').headline,/家人/);assert.equal(r.view('r').rows.length,0);assert.equal(r.state().observations.at(-1).voided,true);
});

test('reviewed LS-083 route binds conflict acknowledgement to both interval versions; touching is not a conflict',()=>{
  const r=rig();ok(r.add('check','LS-083',{to:'now'}));assert.equal(r.state().presets[0].presetId,'scene-LS-083');
  const busy=(name,start,end)=>ok(r.act('check','a471Busy',{name,start:str(T+start*MIN),end:str(T+end*MIN)}));
  const conflicts=()=>r.ops('check').filter(a=>a.id==='a471AllowOverlap');
  const moveB=change=>{const sub=r.state().subjects.find(t=>t.title==='B');ok(r.run({op:'transition_life_subject',targetId:sub.id,engineRevision:sub.revision,engineChange:change}));};
  busy('A',45,90);busy('B',75,100);busy('C',100,110);assert.equal(conflicts().length,1);
  const stale=conflicts()[0].targetId;moveB({endAt:T+95*MIN});assert.equal(r.act('check','a471AllowOverlap',{},stale).code,'CONFLICT');
  ok(r.act('check','a471AllowOverlap',{},conflicts()[0].targetId));assert.equal(conflicts().length,0);
  moveB({startAt:T+70*MIN});assert.equal(conflicts().length,1);assert.equal(r.state().subjects.filter(t=>t.phase==='appointment').length,3);
});

test('maintenance distinguishes stale records, real open cases and disabled policies; a foreign candidate is never mutable',()=>{
  const r=rig();ok(r.add('plan','LS-080'));ok(r.add('foreign','LS-080',{},'work'));for(const n of [424,425,426,427,428])ok(r.add('sys'+n,'LS-'+n,{gap:'1'}));
  assert.ok(!r.view('sys425').rows.some(t=>t.id==='plan'));r.tick(T+2*DAY);assert.ok(r.view('sys425').rows.some(t=>t.id==='plan'));assert.ok(r.view('sys427').rows.some(t=>t.id==='plan'));
  ok(r.run({op:'set_life_policy_enabled',targetId:'plan:shiftNotice',done:false}));assert.ok(r.view('sys428').rows.some(t=>/已停用/.test(t.detail)));assert.ok(!r.view('sys425').rows.some(t=>t.id==='plan'));
  bad(r.act('sys426','a471ResumeCandidate',{},'plan'));bad(r.act('sys424','a471PauseCandidate',{},'foreign'));ok(r.act('sys424','a471PauseCandidate',{},'plan'));ok(r.act('sys426','a471ResumeCandidate',{},'plan'));assert.equal(r.state().policies.find(y=>y.id==='plan:shiftNotice').enabled,false);
});

test('mode installation and activation revalidate eligibility; cannot mute essential reminders or pending obligations',()=>{
  const r=rig(),end=str(T+2*DAY);ok(r.add('base','LS-080'));ok(r.add('trip','LS-417',{policies:'base:shiftNotice/mute',end}));
  ok(r.run({op:'record_life_obligation',engineObligation:{id:'ob',subjectId:'base:main',direction:'out',dueAt:T+DAY,currency:'CNY',amountMinor:500}}));bad(r.act('trip','a471ModeEnable'));assert.equal(r.state().modes?.length??0,0);
  ok(r.run({op:'define_life_policy',enginePolicy:{id:'protected',kind:'digest',importance:'essential',title:'不可静默',version:1,roomId:'life',cooldownDays:1,startsAt:T+DAY,graceMinutes:60}}));bad(r.add('b','LS-417',{policies:'protected/mute',end}));
});
