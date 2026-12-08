import test from 'node:test';
import assert from 'node:assert/strict';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { decodeLifeState } from '../entry/src/main/ets/model/LifeSnapshot.ts';
import { enginePresetView } from '../entry/src/main/ets/model/EnginePresetView.ts';
import { projectEngineAlarms } from '../entry/src/main/ets/model/EnginePresetAlarms.ts';
import { SCENES_471 } from '../entry/src/main/ets/model/Scene471Catalog.ts';
import { scene471PresetId } from '../entry/src/main/ets/model/Scene471Routing.ts';
import { rhythmSetup } from '../entry/src/main/ets/model/SceneRhythm471.ts';

const at=(d,t='09:00')=>Date.parse(`2026-12-${d}T${t}:00+08:00`), date=(d,t)=>String(at(d,t));
function rig(){
  let now=at('08','10:00'),seq=0,raw=JSON.stringify(storedLife(freshBook()));
  const repo={load:()=>decodeLifeState(raw),save:s=>{raw=JSON.stringify(s);}},rt={now:()=>now,id:()=>`k-${++seq}`,roll:()=>0};
  let app=new LifeApplication(repo,rt);const run=c=>app.runOwner(c),engine=()=>app.ownerLifeEngine();
  const fields=(schema,overrides)=>({...Object.fromEntries(schema.filter(f=>f.initial!==undefined).map(f=>[f.key,f.initial])),...overrides});
  function install(source,values,id='p'){
    const scene=SCENES_471.find(s=>s.id===source);return run({op:'install_engine_preset',enginePreset:{id,sourceSceneId:source,presetId:scene471PresetId(scene),title:scene.name,roomId:'life',utcOffsetMinutes:480,fields:fields(rhythmSetup(scene),values)}});
  }
  const view=(id='p')=>enginePresetView(app.ownerView(),engine(),id,now,run);
  const actions=(id='p')=>view(id).actions.concat(view(id).rows.flatMap(r=>r.actions));
  const cmd=(id,name,vals,target)=>({op:'act_on_engine_preset',enginePreset:{id,action:name,fields:vals,target,revision:engine().presets.find(i=>i.id===id).revision}});
  function act(name,vals={},target,id='p'){
    const a=actions(id).find(a=>a.id===name&&(target===undefined||a.targetId===target));assert.ok(a,`action not offered: ${name} ${target??''}`);
    return run(cmd(id,name,fields(a.fields,vals),a.targetId));
  }
  return {get app(){return app;},engine,view,actions,install,act,cmd,run,raw:()=>raw,restart(){app=new LifeApplication(repo,rt);},
    next:(id='p')=>engine().subjects.find(s=>s.id===id+':main').plannedAt,
    tick(t){now=t;ok(app.refreshLifeEngine());},alarms:()=>projectEngineAlarms(app.ownerView(),engine(),now),
    facts:()=>engine().observations.map(r=>r.observation)};
}
function ok(r){assert.equal(r.code,'OK',JSON.stringify(r));return r;}
function refused(x,fn){const before=x.raw();assert.notEqual(fn().code,'OK');assert.equal(x.raw(),before,'rejection must not persist any command side effects');}

test('catalog: six families, aliases, no invented medical/maintenance interval or dose',()=>{
  const rows=SCENES_471.filter(s=>['cycle','check','invite','daily','once','follow'].includes(s.kind));assert.equal(rows.length,199);assert.equal(new Set(rows.map(s=>s.canonical)).size,193);
  for(const s of rows){const d=JSON.parse(s.defaultsJson),f=rhythmSetup(s),by=k=>f.find(f=>f.key===k);
    assert.equal(f.length,new Set(f.map(f=>f.key)).size);
    if(['check','cycle'].includes(s.kind)){assert.equal(by('anchor').initial,'unknown');assert.equal(by('gap').initial,d.gap==null?undefined:String(d.gap));}
    if(s.kind==='daily')assert.deepEqual(JSON.parse(by('slots').initial).map(r=>r.days),d.times);
    if(s.kind==='follow')assert.equal(!!by('unit'),d.trackAmount);
  }
});

test('cycle: unknown/first/last are different sources; backfill, defer, check stale revision, one-level undo',()=>{
  const x=rig();ok(x.install('LS-436',{}));assert.equal(x.next(),undefined);assert.deepEqual(x.alarms(),[]);assert.deepEqual(x.facts(),[]);
  const stale=x.cmd('p','r471Complete',{date:date('03'),who:'helper'});ok(x.run(stale));refused(x,()=>x.run(stale));
  assert.equal(x.next(),at('17'));assert.equal(x.facts()[0].performerId,'helper');assert.equal(x.facts()[0].at,at('03'));
  for(const t of [date('03','15:00'),date('02'),date('09')])refused(x,()=>x.act('r471Complete',{date:t}));
  ok(x.act('r471Defer',{date:date('20')}));assert.equal(x.next(),at('20'));assert.match(x.view().lines.join(),/最近实际记录：2026-12-03/);
  x.restart();ok(x.act('r471CycleUndo'));assert.equal(x.next(),at('17'));assert.ok(!x.actions().some(a=>a.id==='r471CycleUndo'));
  ok(x.install('LS-157',{anchor:'first',date:date('10')},'first'));assert.equal(x.next('first'),at('10'));
  ok(x.install('LS-157',{anchor:'last',date:date('01')},'last'));assert.equal(x.next('last'),at('15'));
  assert.equal(x.engine().presets[0].sourceSceneId,'LS-436');assert.deepEqual(x.engine().presets[0].sceneConfig,{offset:'480',gap:'14',anchor:'unknown'});
  x.tick(at('17'));const item=x.engine().cases.find(c=>c.subjectId==='p:main');assert.equal(item.status,'open');ok(x.act('r471Complete',{date:date('16')}));
  assert.equal(x.engine().cases.find(c=>c.id===item.id).status,'completed');assert.equal(x.next(),at('30'));assert.match(x.view().rows.map(r=>r.label).join(),/撤销 · 推迟提醒/);
});

test('check: allowed results come from this scene; unknown and issues remain distinct from resolving them',()=>{
  const x=rig();refused(x,()=>x.install('LS-237',{}));ok(x.install('LS-237',{gap:'5',anchor:'first',date:date('08')}));
  const result=x.actions().find(a=>a.id==='r471Inspect').fields.find(f=>f.key==='result');assert.deepEqual(result.options.map(v=>v.id),['需要换盆','暂不需要','不确定']);
  refused(x,()=>x.act('r471Inspect',{result:'成功恢复'}));ok(x.act('r471Inspect',{result:'不确定',date:date('07')}));assert.match(x.view().status,/待处理/);assert.equal(x.next(),at('12'));
  ok(x.act('r471Defer',{date:date('20')}));assert.match(x.view().status,/待处理/);
  x.tick(at('09'));ok(x.act('r471Inspect',{result:'暂不需要'}));assert.doesNotMatch(x.view().status,/待处理/);
  ok(x.act('r471CycleUndo'));assert.match(x.view().status,/待处理/);assert.equal(x.next(),at('20'));assert.equal(x.facts().filter(o=>o.metric.includes('water')).length,0);
});

test('daily: local civil day, multiple slots, weekdays and inclusive end; each due case accepts one response',()=>{
  const x=rig();for(const vals of [{slots:'08:00、08:00'},{slots:'24:00'},{weekdays:'1,8'},{weekdays:'1,1'},{start:date('10'),end:date('09')}])refused(x,()=>x.install('LS-001',vals));
  ok(x.install('LS-004',{slots:'00:05,13:00',weekdays:'2,3',start:date('08'),end:date('09')}));
  const slot=x.actions().find(a=>a.id==='r471ConfirmSlot');assert.match(slot.targetId,/:slot:/);assert.equal(x.actions().filter(a=>a.id==='r471ConfirmSlot').length,1);
  const bad=x.cmd('p','r471ConfirmSlot',{who:'owner'},slot.targetId+'x');refused(x,()=>x.run(bad));
  ok(x.act('r471SkipSlot',{who:'helper'},slot.targetId));refused(x,()=>x.run(x.cmd('p','r471ConfirmSlot',{who:'owner'},slot.targetId)));
  ok(x.act('r471UndoSlot',{},slot.targetId));ok(x.act('r471ConfirmSlot',{who:'owner'},slot.targetId));x.restart();assert.equal(x.engine().cases.filter(c=>c.status==='completed').length,1);
  x.tick(at('09','00:06'));assert.ok(x.actions().some(a=>a.id==='r471ConfirmSlot'&&a.targetId!==slot.targetId));refused(x,()=>x.run(x.cmd('p','r471UndoSlot',{},slot.targetId)));
  x.tick(at('10'));assert.equal(x.actions().some(a=>a.id.includes('Slot')),false);assert.deepEqual(x.alarms(),[]);assert.equal(x.engine().receipts.filter(r=>r.dueAt===at('08','00:05')).length,1);
  assert.match(x.view().rows.map(r=>r.label).join(),/撤销 · 跳过时段/);
});

test('daily: editing changes occurrence identity and retires policies, not history; protected schedules cannot be paused',()=>{
  const x=rig();ok(x.install('LS-001',{}));const old=x.actions().find(a=>a.id==='r471ConfirmSlot').targetId;ok(x.act('r471ConfirmSlot',{},old));
  ok(x.act('r471Schedule',{start:date('01'),slots:'08:00、14:30'}));const current=x.actions().find(a=>a.id==='r471ConfirmSlot').targetId;assert.notEqual(old,current);assert.ok(x.engine().subjects.some(s=>s.archived));
  assert.ok(x.alarms().some(a=>a.at===at('08','14:30')));refused(x,()=>x.run(x.cmd('p','r471UndoSlot',{},old)));
  ok(x.act('scene471Pause'));refused(x,()=>x.run(x.cmd('p','r471ConfirmSlot',{who:'owner'},current)));ok(x.act('scene471Resume'));
  assert.ok(x.engine().policies.some(p=>p.enabled===false));assert.ok(x.view().rows.some(r=>r.label==='确认时段'));
  ok(x.install('LS-032',{slots:'08:00'},'care'));assert.ok(!x.actions('care').some(a=>/pause/i.test(a.id)));
});

test('once: rescheduling invalidates old case, cancel is not completion, undo restores latest reminder',()=>{
  const x=rig();ok(x.install('LS-072',{at:date('09','21:47')}));assert.equal(x.alarms()[0].at,at('09','21:47'));x.tick(at('09','21:47'));
  ok(x.act('r471OnceMove',{at:date('10','22:11')}));assert.equal(x.engine().cases[0].status,'cancelled');ok(x.act('r471OnceCancel'));assert.equal(x.alarms().length,0);assert.match(x.view().status,/取消/);
  refused(x,()=>x.run(x.cmd('p','r471OnceDone',{})));ok(x.act('r471OnceUndo'));assert.equal(x.next(),at('10','22:11'));
  x.tick(x.next());ok(x.act('r471OnceDone'));x.restart();assert.equal(x.view().status,'已完成');ok(x.act('r471OnceUndo'));assert.equal(x.engine().cases.at(-1).status,'open');
});

test('follow: partial, unknown/zero/changed total, money precision, bounded settlement, stop and stacked undo',()=>{
  const x=rig();ok(x.install('LS-104',{object:'押金',mode:'deadline',dueDate:date('09')}));assert.equal(x.next(),at('09'));assert.match(x.view().lines.join(),/0 \/ 未知 CNY/);
  refused(x,()=>x.run(x.cmd('p','r471FollowDone',{})));refused(x,()=>x.act('r471Part',{amount:'0.001'}));ok(x.act('r471Part',{amount:'0.10',note:'第一笔'}));
  refused(x,()=>x.act('r471FollowTotal',{amount:'0.09'}));ok(x.act('r471FollowTotal',{amount:'0.30'}));refused(x,()=>x.act('r471Part',{amount:'0.21'}));
  ok(x.act('r471Part',{amount:'0.20'}));assert.equal(x.view().status,'已确认结果');assert.equal(x.next(),undefined);
  ok(x.act('r471FollowUndo'));assert.match(x.view().lines.join(),/0.1 \/ 0.3 CNY/);ok(x.act('r471FollowStop'));assert.match(x.view().status,/未确认结清/);
  ok(x.act('r471FollowUndo'));ok(x.act('r471FollowUndo'));assert.match(x.view().lines.join(),/0.1 \/ 未知/);ok(x.act('r471FollowUndo'));x.restart();assert.match(x.view().lines.join(),/0 \/ 未知/);
  ok(x.act('r471FollowTotal',{amount:'0'}));ok(x.act('r471FollowDone'));assert.match(x.view().rows.map(r=>r.detail).join(),/第一笔/);assert.ok(!('total' in x.engine().presets[0].sceneConfig));
  ok(x.install('LS-280',{object:'螺丝刀',mode:'memo'},'out'));assert.match(x.view('out').lines.join(),/向对方.*件/);assert.equal(x.next('out'),undefined);
});

test('follow: ask/deadline/memo; waiting is not contact or a reply, and reminders are not facts',()=>{
  const x=rig();refused(x,()=>x.install('LS-096',{object:'稿件',mode:'deadline'}));ok(x.install('LS-464',{object:'稿件',person:'客户',first:date('09')},'ask'));ok(x.install('LS-096',{object:'另一份稿件',mode:'memo'},'memo'));
  x.tick(at('10'));assert.deepEqual(x.facts(),[]);ok(x.act('r471FollowWait',{},undefined,'ask'));assert.equal(x.next('ask'),at('17'));
  ok(x.act('r471FollowWait',{},undefined,'memo'));assert.equal(x.next('memo'),undefined);assert.deepEqual(x.facts().map(o=>o.metric),['r471FollowWait','r471FollowWait']);
  ok(x.act('r471FollowDone',{},undefined,'ask'));assert.equal(x.view('memo').status,'等待实际结果');assert.equal(x.engine().presets.find(p=>p.id==='ask').sourceSceneId,'LS-464');
});

test('invite: last actual overrides first, cooldown is not an activity; old backfill does not move the clock backwards',()=>{
  const x=rig();ok(x.install('LS-048',{first:date('21'),last:date('01'),gap:'7',cool:'3'}));assert.equal(x.next(),at('08'));ok(x.act('r471InviteLater'));assert.equal(x.next(),at('11'));assert.match(x.view().lines.join(),/最近实际记录：2026-12-01/);
  ok(x.act('r471InviteActual',{date:date('06')}));assert.equal(x.next(),at('13'));ok(x.act('r471InviteLater'));ok(x.act('r471InviteActual',{date:date('03')}));assert.equal(x.next(),at('11'));assert.match(x.view().lines.join(),/最近实际记录：2026-12-06/);
  refused(x,()=>x.act('r471InviteActual',{date:date('03')}));refused(x,()=>x.act('r471InviteActual',{date:date('09')}));
});

test('LS-157 and LS-096: new alias installs coexist with original delegation and versioned engine history after restart',()=>{
  const x=rig();ok(x.run({op:'create_life_preset',preset:{id:'LS-157',version:1,roomId:'life',title:'旧床单委托',dueAt:at('09'),intervalDays:14}}));
  ok(x.run({op:'install_engine_preset',enginePreset:{id:'old',presetId:'LS-096',title:'客户一稿',roomId:'life',utcOffsetMinutes:480,fields:{contact:'甲',version:'v1',start:date('05'),followAt:date('09'),days:'3'}}}));
  ok(x.act('localDone',{at:date('08')},undefined,'old'));const delegation=structuredClone(x.app.ownerDelegations()),old=structuredClone(x.engine().observations);
  ok(x.install('LS-436',{},'bed'));ok(x.install('LS-464',{object:'客户二稿'},'new'));ok(x.act('r471FollowDone',{},undefined,'new'));x.restart();
  assert.deepEqual(x.app.ownerDelegations(),delegation);assert.deepEqual(x.engine().observations.filter(r=>r.observation.subjectId==='old:main'),old);
  assert.equal(old[0].observation.metric,'reply_received');assert.deepEqual(x.view('new').rows.map(r=>r.label),['已收到结果']);assert.equal(x.next('bed'),undefined);
});

test('every newly routed rhythm catalog entry installs through LifeApplication, opens independently and survives restore',()=>{
  const rows=SCENES_471.filter(s=>['daily','once','follow','invite','cycle','check'].includes(s.kind)&&scene471PresetId(s).startsWith('scene-'));
  assert.ok(rows.length>=180);
  for(const scene of rows){
    const x=rig();const input={cycle:{gap:'4'},check:{gap:'3'},invite:{},daily:{slots:'14:30'},once:{at:date('09')},follow:{object:'手动核实'}}[scene.kind];
    ok(x.install(scene.id,input));x.restart();assert.equal(x.engine().presets[0].sourceSceneId,scene.id);assert.ok(x.view().active,scene.id);assert.ok(x.actions().some(a=>a.id.startsWith('r471')),scene.id);
  }
});

test('scope: no installation in a non-connectable room, no cross-instance slot or undo, no schema smuggling',()=>{
  const x=rig();const setup={id:'p',presetId:'scene-LS-157',roomId:'files',title:'独立实例',fields:{gap:'5',anchor:'unknown'}};
  refused(x,()=>x.run({op:'install_engine_preset',enginePreset:setup}));ok(x.install('LS-001',{slots:'09:00'}));ok(x.install('LS-001',{slots:'09:00'},'other'));
  const slot=x.actions().find(a=>a.id==='r471ConfirmSlot').targetId;
  refused(x,()=>x.run(x.cmd('other','r471ConfirmSlot',{who:'owner'},slot)));
  refused(x,()=>x.run(x.cmd('p','r471ConfirmSlot',{who:'owner',roomId:'files'},slot)));
  ok(x.act('r471ConfirmSlot',{},slot));refused(x,()=>x.run(x.cmd('other','r471UndoSlot',{},slot)));
  assert.ok(!x.view('other').rows.some(r=>r.label==='确认时段'));
});

test('LS-096: prior sending, actual inquiry, waiting, rescheduling and receiving are different facts',()=>{
  const x=rig();refused(x,()=>x.install('LS-096',{object:'修改意见',priorAction:'交了初稿'}));
  ok(x.install('LS-096',{object:'修改意见',priorAction:'交了初稿',priorAt:date('02'),first:date('09')}));
  assert.equal(x.next(),at('09'));assert.deepEqual(x.facts().map(o=>[o.metric,o.at,o.memo]),[['r471PriorAction',at('02'),'交了初稿']]);
  assert.ok(!x.actions().some(a=>a.id==='r471FollowUndo'));assert.ok(!('priorAction' in x.engine().presets[0].sceneConfig));
  x.tick(at('10'));ok(x.act('r471FollowLater',{date:date('16')}));assert.equal(x.next(),at('16'));
  refused(x,()=>x.act('r471FollowAsked',{date:date('01')}));ok(x.act('r471FollowAsked',{date:date('06'),note:'电话确认对方已收到'}));
  assert.equal(x.next(),at('13'));refused(x,()=>x.act('r471FollowAsked',{date:date('06')}));assert.equal(x.view().status,'等待实际结果');
  ok(x.act('r471FollowUndo'));assert.equal(x.next(),at('16'));x.restart();assert.match(x.view().rows.map(r=>r.label).join(),/撤销 · 已实际询问.*另约核实时间.*设置前的实际行动/);
});
