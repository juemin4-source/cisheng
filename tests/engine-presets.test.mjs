import assert from 'node:assert/strict';
import test from 'node:test';
import {LifeApplication} from '../entry/src/main/ets/model/LifeApplication.ts';
import {storedLife} from '../entry/src/main/ets/model/LifeContracts.ts';
import {freshBook} from '../entry/src/main/ets/model/Journal.ts';
import {decodeLifeState} from '../entry/src/main/ets/model/LifeSnapshot.ts';
import {enginePresetView,enginePresetForNote,presetRoomRows} from '../entry/src/main/ets/model/EnginePresetView.ts';
import {parsePresetAlarmUri,projectPresetAlarms} from '../entry/src/main/ets/model/PresetAlarmPlan.ts';
import {resolveEngineAlarm} from '../entry/src/main/ets/model/EnginePresetAlarms.ts';
import {presetActionForms,presetUsesRecordedTime} from '../entry/src/main/ets/model/EnginePresetCatalog.ts';

const min=60000, d=1440*min, origin=Date.parse('2026-12-08T09:00:00+08:00');
function rig(){
  let at=origin, next=0, broken=false, raw=JSON.stringify(storedLife(freshBook()));
  const repo={load:()=>decodeLifeState(raw),save:s=>{if(broken)throw Error('disk');raw=JSON.stringify(s);}};
  const runtime={now:()=>at,id:()=>`key-${++next}`,roll:()=>0.1};
  let app=new LifeApplication(repo,runtime);
  const run=cmd=>app.runOwner(cmd);
  const ok=cmd=>{const r=run(cmd);assert.equal(r.code,'OK',JSON.stringify(cmd));return r;};
  const e=()=>app.ownerLifeEngine(),book=()=>app.ownerView(), time=()=>at;
  const install=(presetId,fields={},id='p',roomId='life')=>ok({op:'install_engine_preset',enginePreset:{presetId,fields,id,roomId,title:'实用场景',utcOffsetMinutes:480}});
  const act=(action,fields={},target,id='p')=>({op:'act_on_engine_preset',enginePreset:{id,revision:e().presets.find(p=>p.id===id).revision,action,fields,target}});
  const view=(id='p',perDay=true)=>enginePresetView(book(),e(),id,at,run,perDay);
  const alarm=()=>projectPresetAlarms(book(),app.ownerDelegations(),at,60,e()).alarms;
  const paths=(id='p')=>view(id).actions.concat(view(id).rows.flatMap(r=>r.actions)).map(a=>a.id);
  const tick=t=>{at=t;assert.equal(app.refreshLifeEngine().code,'OK');};
  return {get app(){return app;},run,ok,e,book,install,act,view,alarm,paths,time,tick,set:t=>{at=t;},fail:v=>{broken=v;},reboot:()=>{app=new LifeApplication(repo,runtime);},
    action:(...args)=>ok(act(...args)), alarmOpen:(a)=>resolveEngineAlarm(book(),e(),parsePresetAlarmUri(a.uri),at)};
}
const t=(n)=>String(origin+n*d);

test('LC05 · set up, start waiting independently, open the opaque scheduled notification and confirm another person',()=>{
  const x=rig();x.install('LS-166',{minutes:'45'});
  assert.equal(x.alarm().length,0);assert.deepEqual(x.paths(),['load','stop']);
  x.action('load');const a=x.alarm()[0];assert.equal(a.at,origin+45*min);
  x.ok({op:'start_session',roomId:'work',drawerId:'work'});x.tick(a.at);
  assert.equal(x.alarmOpen(a),'p');assert.equal(x.e().subjects[0].phase,'running');assert.equal(x.book().clock.room,'work');
  const note=x.book().notes.find(n=>n.kind==='chat_rule');assert.equal(enginePresetForNote(x.book(),x.e(),note),'p');
  x.action('hang',{person:'helper'});x.reboot();assert.equal(x.alarmOpen(a),'');assert.equal(x.e().cases[0].status,'completed');
  assert.equal(x.e().observations[0].observation.performerId,'helper');assert.equal(x.book().traces.length,0);
  assert.equal(presetRoomRows(x.book(),x.e(),'life',true,x.time()).length,1);
});

test('LC06 · unknown until counted, lower threshold, order vs receipt, restart, reversible adjustment',()=>{
  const x=rig();x.install('LS-249',{threshold:'500',days:'2'});
  assert.match(x.view().lines.join(),/未知/);assert.equal(x.run(x.act('use',{grams:'1',at:'now'})).code,'CONFLICT');
  x.action('count',{grams:'620',at:'now'});x.set(origin+min);x.action('use',{grams:'200',at:'now'});
  const c=x.e().cases[0];assert.equal(c.status,'open');assert.match(x.view().lines.join(),/420 克/);
  x.action('order',{},c.id);assert.match(x.view().lines.join(),/420 克/);
  x.set(origin+2*min);x.action('receive',{grams:'300',at:'now'});assert.match(x.view().lines.join(),/720 克/);assert.equal(x.e().cases[0].status,'completed');
  const received=x.view().rows.find(r=>r.label.startsWith('实收'));x.action('void',{},received.id);x.reboot();assert.match(x.view().lines.join(),/420 克/);
  assert.equal(x.e().cases.filter(c=>c.status==='open').length,1);x.tick(origin+3*d);assert.match(x.view().lines.join(),/未知/);
});

test('LC07 · time alarm and odometer baseline coalesce, reset from actual service',()=>{
  const x=rig();x.install('LS-299',{at:'now',km:'20000',days:'180',threshold:'5000'});
  const a=x.alarm()[0];assert.equal(a.at,origin+180*d);
  x.tick(a.at);assert.equal(x.alarmOpen(a),'p');x.action('odometer',{km:'25000',at:'now'});assert.equal(x.e().cases.length,1);
  x.action('service',{km:'25100'});assert.equal(x.e().cases[0].status,'completed');assert.equal(x.alarm()[0].at,origin+360*d);
  x.tick(a.at+d);x.action('odometer',{km:'30100',at:'now'});assert.equal(x.e().cases.length,2);assert.equal(x.alarm().length,0);
});

test('LC08 · retain old passport, one deadline case, update future alarms only',()=>{
  const x=rig();x.install('LS-354',{end:t(400)});const alarms=x.alarm();assert.equal(alarms.length,4);
  x.tick(alarms[0].at);x.action('renew');assert.equal(x.e().subjects[0].endAt,Number(t(400)));
  x.tick(alarms[1].at);assert.equal(x.e().cases.length,1);
  x.action('replacePassport',{end:t(800)});x.tick(alarms[2].at);
  assert.equal(x.alarmOpen(alarms[2]),'');assert.equal(x.e().cases[0].status,'cancelled');assert.equal(x.view().rows.length,2);
});

test('LC09 · reschedule the remaining stages without losing purchases, keep original recorded notices',()=>{
  const x=rig();x.install('LS-108',{at:t(20)});const old=x.alarm()[0];assert.equal(old.at,origin+13*d);
  assert.equal(x.run(x.act('check')).code,'CONFLICT');x.action('buy');x.action('depart',{at:t(25)});
  x.tick(old.at);assert.equal(x.alarmOpen(old),'');const next=x.alarm()[0];assert.equal(next.at,origin+18*d);
  x.tick(next.at);x.action('check');assert.equal(x.alarm().length,0);assert.deepEqual(x.e().subjects[0].done,['buy','check']);
  assert.equal(x.e().observations.some(r=>r.observation.metric==='purchase'),true);
});

test('LC10 · choose a real drawer, use real sessions and reference the original checkpoint',()=>{
  const x=rig();x.install('LS-128',{drawer:'creative'});
  assert.equal(x.view().drawerId,'creative');x.ok({op:'start_session',roomId:'life',drawerId:'creative'});x.set(origin+45*min);
  x.ok({op:'finish_session',text:'继续从第三章写'});x.set(origin+46*min);x.ok({op:'start_session',roomId:'life',drawerId:'creative'});
  assert.equal(x.book().traces.length,1);assert.match(x.view().lines.join(),/45 分钟/);assert.equal(x.view().rows[0].id,'checkpoint');
});

test('LC11 · add incoming, outgoing, unknown and cancel; summarize instead of recording payments',()=>{
  const x=rig();x.install('LS-334',{at:t(1),days:'7'});
  x.action('obligation',{name:'一号',direction:'out',currency:'CNY',amount:'100.03',at:t(2)});
  x.action('obligation',{name:'二号',direction:'in',currency:'USD',amount:'20',at:t(2)});
  x.action('obligation',{name:'三号',direction:'in',currency:'CNY',at:t(4)});
  assert.match(x.view().lines.join(),/CNY.*100.03.*USD.*20.00/);assert.match(x.view().lines.join(),/金额未知：1/);
  x.action('cancelObligation',{},x.view().rows.find(r=>r.label==='一号').id);assert.doesNotMatch(x.view().lines.join(),/100.03/);
  const a=x.alarm()[0];x.tick(a.at);assert.equal(x.alarmOpen(a),'p');assert.equal(x.e().receipts.length,1);assert.equal(x.e().observations.length,0);
  assert.equal(x.alarm()[0].at,a.at+7*d);
});

test('LC12 · same name means separate batches; unknown single digest; consume cancels next watch',()=>{
  const x=rig();x.install('LS-272',{at:t(1),days:'3'});
  x.action('batch',{name:'牛奶',end:t(3)});x.action('batch',{name:'牛奶',end:t(10)});x.action('batch',{name:'鸡蛋'});
  assert.equal(x.view().rows.filter(r=>r.label==='牛奶').length,2);assert.match(x.view().lines.join(),/1 批 · 日期未知 1/);
  const a=x.alarm()[0];x.tick(a.at);assert.equal(x.e().receipts.length,1);assert.equal(x.e().receipts[0].unknownIds.length,1);assert.equal(x.e().receipts[0].subjectIds.length,1);
  const ids=[...x.e().receipts[0].unknownIds,...x.e().receipts[0].subjectIds];for(const id of ids)x.action('consume',{},id);
  assert.equal(x.alarm()[0].at,origin+7*d);
});

test('quick-record schemas require the actual contact result and mood, while only observed times can default',()=>{
  for(const [action,fact] of [['contact','contact'],['moodRecord','feeling']]){
    assert.equal(presetActionForms[action].find(f=>f.key===fact).initial,undefined);
    assert.notEqual(presetActionForms[action].find(f=>f.key===fact).optional,true);
  }
  for(const action of ['contact','moodRecord','count','use','receive','off','correct','cleaningDone']){
    assert.equal(presetUsesRecordedTime(presetActionForms[action].find(f=>f.key==='at')),true,action);
  }
  for(const action of ['shift','reschedule','depart','obligation']){
    assert.equal(presetUsesRecordedTime(presetActionForms[action].find(f=>f.key==='at')),false,action);
  }
  const x=rig();x.install('LS-046',{at:t(1),days:'14',cooldown:'7'});
  x.install('LS-039',{cadence:'0'},'mood');
  for(const [action,id] of [['contact','p'],['moodRecord','mood']]){
    assert.equal(x.run(x.act(action,{at:'now'},undefined,id)).code,'INVALID_ARGUMENT');
  }
  assert.equal(x.e().observations.length,0);
});

test('inventory can record zero in the configured unit and rejects a future or negative fact',()=>{
  const x=rig();x.install('LS-249',{stockUnit:'袋',threshold:'1',days:'7'});
  for(const fields of [{grams:'0',at:t(1)},{grams:'-1',at:'now'}]){
    assert.equal(x.run(x.act('count',fields)).code,'INVALID_ARGUMENT');
  }
  assert.equal(x.e().observations.length,0);
  x.action('count',{grams:'0',at:'now'});
  assert.match(x.view().lines.join(),/库存：0 袋/);
});

test('LC13 · missed call is not confirmation; actual contact moves the appointment and pause cancels it',()=>{
  const x=rig();x.install('LS-046',{at:t(1),days:'14',cooldown:'7'});x.action('contact',{contact:'missed',at:'now'});
  assert.match(x.view().lines.join(),/尚无记录/);assert.equal(x.alarm()[0].at,origin+d);
  x.action('contact',{contact:'call',at:'now'});assert.equal(x.alarm()[0].at,origin+14*d);
  x.action('pause');assert.equal(x.alarm().length,0);x.action('resume');const a=x.alarm()[0];x.tick(a.at);
  assert.equal(x.alarmOpen(a),'p');assert.equal(x.e().cases.length,0);
});

test('LC13 · both contact intervals reject zero and out-of-range values without creating anything',()=>{
  const x=rig();
  const fields={at:t(1),days:'14',cooldown:'7'};
  const cmd={op:'install_engine_preset',enginePreset:{id:'p',presetId:'LS-046',roomId:'life',title:'联系父母',fields}};
  for(const [key,value] of [['days','0'],['days','3651'],['days','1.5'],['cooldown','0'],['cooldown','366'],['cooldown','1.5']]){
    assert.equal(x.run({...cmd,enginePreset:{...cmd.enginePreset,fields:{...fields,[key]:value}}}).code,'INVALID_ARGUMENT');
  }
  assert.equal(x.e().presets?.length??0,0);assert.equal(x.e().policies.length,0);assert.equal(x.e().subjects.length,0);assert.equal(x.alarm().length,0);
  x.install('LS-046',{...fields,days:'1',cooldown:'1'});
  const p=x.e().policies.find(p=>p.kind==='absence');
  assert.equal(p.afterDays,1);assert.equal(p.cooldownDays,1);assert.equal(x.alarm()[0].at,origin+d);
});

test('LC14 · explicit source, excludes hidden content, no-candidate silence and explicit adoption only',()=>{
  const x=rig();x.set(origin-200*d);const msg=x.ok({op:'send_message',roomId:'work',text:'旧灵感，保留'}).entityId;
  x.ok({op:'send_message',roomId:'books',text:'不在授权的来源'});x.set(origin);
  x.install('LS-152',{at:t(1),source:'work',days:'180',cooldown:'7'});const a=x.alarm()[0];x.tick(a.at);
  assert.equal(x.e().receipts[0].sourceId,msg);assert.equal(x.view().rows[0].noteId,msg);assert.equal(x.book().want?.dreams.length??0,0);
  const row=x.view().rows[0];x.action('adopt',{name:'继续写完这篇'},row.id);x.reboot();assert.equal(x.book().want.dreams.length,1);
  x.ok({op:'set_history_source',targetId:'room:work',done:false});assert.equal(x.view().rows.length,0);assert.equal(x.alarm().length,0);
});

test('LC15 · overnight time selection data, shift change and recording actual end produce distinct schedules',()=>{
  const x=rig();x.install('LS-079',{planned:'30',actual:'20'});x.action('shift',{name:'周五夜班',start:String(origin+3*d-10*60*min),at:t(3)});
  assert.equal(x.run(x.act('shift',{name:'冲突',start:String(origin+3*d-8*60*min),at:t(3)})).code,'CONFLICT');
  const row=x.view().rows[0], old=x.alarm()[0];assert.equal(old.at,origin+3*d+30*min);
  x.action('reschedule',{start:String(origin+4*d-10*60*min),at:t(4)},row.id);x.tick(old.at);assert.equal(x.alarmOpen(old),'');
  x.set(origin+4*d-10*min);x.action('off',{at:'now'},row.id);assert.deepEqual(x.alarm().map(a=>a.at),[origin+4*d+10*min,origin+4*d+30*min]);
  x.tick(origin+4*d+10*min);assert.equal(x.e().receipts.length,1);
});

test('LC16 · pages are absolute and finishing is explicit; re-read starts a distinct time window',()=>{
  const x=rig();x.install('LS-136',{pages:'300',drawer:'study'});x.action('pages',{pages:'120'});
  x.ok({op:'start_session',roomId:'life',drawerId:'study'});x.set(origin+90*min);x.ok({op:'finish_session',text:'读完前半'});
  assert.equal(x.run(x.act('pages',{pages:'100'})).code,'CONFLICT');x.action('pages',{pages:'300'});
  assert.equal(x.e().subjects[0].phase,'reading');assert.match(x.view().lines.join(),/90 分钟/);
  x.action('finishReading',{},x.e().cases[0].id);x.tick(origin+d);x.action('reread');
  assert.equal(x.e().subjects.length,2);assert.match(x.view().lines.join(),/0 分钟/);assert.equal(x.book().traces.length,1);
});

test('LC17 · replace primary role, explicitly inherit backup but leave old warranty on its original device',()=>{
  const x=rig();x.install('LS-370',{name:'旧电脑',at:t(2),end:t(4)});const first=x.alarm()[0];
  x.action('replaceComputer',{name:'新电脑',at:t(5),end:t(10)});x.reboot();
  assert.notEqual(x.e().roles[0].subjectId,'p:main');assert.equal(x.e().replacements[0].inherit.length,1);
  assert.deepEqual(x.alarm().map(a=>a.at),[4,5,10].map(n=>origin+n*d));x.tick(first.at);assert.equal(x.alarmOpen(first),'');
  x.tick(origin+4*d);assert.equal(x.e().cases[0].subjectId,'p:main');assert.equal(x.view().rows.some(r=>r.detail.includes('主力电脑')),true);
});

test('LC18 · explicit selected scope, handoff, suppression, early exit and billing unaffected',()=>{
  const x=rig();x.install('LS-166',{minutes:'60'},'washing');x.action('load',{},undefined,'washing');
  x.ok({op:'create_life_preset',preset:{id:'LS-071',version:1,roomId:'life',title:'包裹',dueAt:origin+90*min}});
  x.install('LS-416',{at:'now',end:t(3),policies:'washing:wash/handoff'});
  assert.deepEqual(x.alarm().map(a=>a.at),[origin+90*min]);assert.equal(x.e().receipts.some(r=>r.key.includes('handoff')),true);
  x.set(origin+30*min);x.action('exit');assert.deepEqual(x.alarm().map(a=>a.at),[origin+60*min,origin+90*min]);
  assert.equal(x.view().active,false);
});

test('LC19 · gram/kilogram originals and precision, correction not a delta; day modes',()=>{
  const x=rig();x.install('LS-034',{days:'7'});x.action('weigh',{reading:'70.1',unit:'kg',at:'now'});
  x.set(origin+60*min);x.action('weigh',{reading:'69000',unit:'g',at:'now'});const id=x.view().rows[0].id;
  x.action('correct',{reading:'71000',unit:'g',at:'keep'},id);x.reboot();
  assert.match(x.view().lines.join(),/平均 71 kg · 1 条/);assert.match(x.view('p',false).lines.join(),/平均 70.55 kg · 2 条/);
  assert.equal(x.e().observations.filter(r=>r.observation.id===id).length,2);assert.match(x.view().rows[0].label,/71000 g/);
});

test('LC20 · transfer separate from performer, failure/stale retry cannot partially settle, fee and warranty appear on the same case',()=>{
  const x=rig();x.install('LS-384',{name:'打印机',days:'4'});const c=x.e().cases[0], a=x.alarm()[0];
  x.action('assign',{person:'helper'},c.id);x.set(origin+2*d);
  const close=x.act('close',{person:'provider',amount:'239',end:t(90)},c.id), snapshot=x.e();x.fail(true);
  assert.equal(x.run(close).code,'STORAGE_ERROR');x.fail(false);x.reboot();assert.deepEqual(x.e(),snapshot);
  x.ok(close);assert.equal(x.run(close).code,'CONFLICT');x.tick(a.at);assert.equal(x.alarmOpen(a),'');assert.equal(x.e().closeouts.length,1);
  assert.equal(x.e().assignments[0].to,'helper');assert.equal(x.e().closeouts[0].performerId,'provider');assert.match(x.view().lines.join(),/239.00/);
});

test('preset installation is atomic, local owner only; no exposing behavior via phone workbench or agent',()=>{
  const x=rig();const cmd={op:'install_engine_preset',enginePreset:{id:'p',roomId:'life',presetId:'LS-299',title:'汽车保养',fields:{at:'now',km:'20000',days:'0',threshold:'5000'}}};
  assert.equal(x.run(cmd).code,'INVALID_ARGUMENT');assert.equal(x.e().subjects.length,0);assert.equal(x.e().observations.length,0);
  cmd.enginePreset.fields.days='180';x.fail(true);assert.equal(x.run(cmd).code,'STORAGE_ERROR');assert.equal(x.e().policies.length,0);
  x.fail(false);assert.equal(x.app.runAgent('test',cmd,'a').code,'FORBIDDEN');assert.equal(x.app.runPhoneWorkbench('harmony:lan:test',cmd,'a','0'.repeat(64)).code,'FORBIDDEN');
  x.ok(cmd);assert.equal(x.run(cmd).code,'CONFLICT');assert.equal(x.e().subjects.length,1);x.ok({op:'hide_chat',roomId:'life',done:true});
  assert.equal(x.alarm().length,0);assert.equal(x.view(),undefined);
});

test('scan reminders are not replayed later on the same day after exiting a travel mute',()=>{
  const x=rig();x.install('LS-334',{at:t(1),days:'7'},'finance');
  x.install('LS-416',{at:'now',end:t(4),policies:'finance:scan/mute'},'mode');
  x.set(origin+d+60*min);x.action('exit',{},undefined,'mode');
  assert.equal(x.e().receipts.length,0);assert.equal(x.alarm()[0].at,origin+2*d);
  x.tick(origin+2*d);assert.equal(x.e().receipts.length,1);
});

test('a primary-computer role reminder follows the next explicitly scheduled device; no duplicated booking',()=>{
  const x=rig();x.install('LS-370',{name:'旧电脑',end:t(15)});
  x.action('backup',{at:t(3)});const original=x.alarm()[0];assert.equal(original.at,origin+3*d);
  x.action('replaceComputer',{name:'新电脑',end:t(20),at:t(4)});
  assert.deepEqual(x.alarm().map(a=>a.at),[4,15,20].map(n=>origin+n*d));
  x.tick(original.at);assert.equal(x.alarmOpen(original),'');
  x.tick(origin+4*d);assert.equal(x.e().cases[0].subjectId,x.e().roles[0].subjectId);
});

test('same-time inventory amendments respect committed order, including IDs that do not sort numerically',()=>{
  const x=rig();x.install('LS-249',{threshold:'100',days:'10'});
  x.action('count',{grams:'200',at:'now'});
  for(let i=0;i<15;i++)x.action('use',{grams:'1',at:'now'});
  assert.match(x.view().lines.join(),/185 克/);x.action('count',{grams:'220',at:'now'});
  x.reboot();assert.match(x.view().lines.join(),/220 克/);
});

test('repair can complete with zero expense and no guarantee date without fabricating a date',()=>{
  const x=rig();x.install('LS-384',{name:'打印机',days:'4'});
  x.action('close',{person:'owner',amount:'0'},x.e().cases[0].id);x.reboot();
  assert.equal(x.e().closeouts[0].coverageUntil,undefined);assert.equal(x.e().closeouts[0].expenseMinor,0);
  assert.match(x.view().lines.join(),/无保修日期/);
});

test('My Life · loans separate due date, check-in, actual return and history',()=>{
  const x=rig();x.install('LS-279',{contact:'小李',start:'now',followAt:t(1),days:'3'});
  assert.match(x.view().lines.join(),/约定归还：未填写/);
  const old=x.alarm()[0];x.action('localLoanDue',{end:t(5)});assert.equal(x.alarm()[0].at,old.at);
  x.action('localLoanDue',{end:''});assert.equal(x.alarm()[0].at,old.at);
  x.tick(old.at);assert.equal(x.alarmOpen(old),'p');
  const note=x.book().notes.find(n=>n.kind==='chat_rule');assert.equal(enginePresetForNote(x.book(),x.e(),note),'p');
  x.action('localContinue');assert.equal(x.alarm()[0].at,origin+4*d);assert.equal(x.alarmOpen(old),'');
  const done=x.act('localDone',{at:'now'});x.ok(done);x.reboot();assert.equal(x.run(done).code,'CONFLICT');
  assert.equal(x.e().observations.filter(o=>o.observation.metric==='returned').length,1);
  assert.equal(x.view().active,false);assert.equal(x.alarm().length,0);assert.ok(x.view().rows.some(r=>r.label==='已归还'));
});

test('My Life · waiting can stop without a reply and feedback keeps each version isolated',()=>{
  const x=rig();x.install('MY-waiting',{contact:'编辑',followAt:t(1),days:'2'},'wait');
  x.install('LS-096',{contact:'团队',version:'v1',start:'now',followAt:t(2),days:'2'},'old');
  x.install('LS-096',{contact:'团队',version:'v2',start:'now',followAt:t(3),days:'2'},'new');
  x.action('stop',{},undefined,'wait');x.action('localDone',{at:'now'},undefined,'new');x.reboot();
  assert.equal(x.e().observations.length,1);assert.equal(x.e().observations[0].observation.subjectId,'new:main');
  assert.match(x.view('wait').status,/已停止/);assert.match(x.view('old').lines.join(),/版本：v1/);
  assert.deepEqual(x.alarm().map(a=>a.at),[Number(t(2))]);
});

test('My Life · dates validate advance days; rescheduling retracts old alarms and retains one history',()=>{
  for(const [key,meta] of [['MY-deadline',{}],['MY-gameevent',{contact:'游戏',zone:'+08:00'}]]){
    const x=rig();x.install(key,{end:t(12),advance:'7、1',...meta});
    const before=x.alarm();assert.deepEqual(before.map(a=>a.at),[5,11,12].map(n=>Number(t(n))));
    x.tick(before[0].at);assert.equal(x.alarmOpen(before[0]),'p');
    const due=key==='MY-gameevent'?'gameDue':'localDue';
    const cmd=(advance)=>{const c=x.act(due,{end:t(20),advance});if(due==='gameDue')c.enginePreset.utcOffsetMinutes=480;return c;};
    const state=JSON.stringify(x.e());assert.equal(x.run(cmd('1,1')).code,'INVALID_ARGUMENT');assert.equal(JSON.stringify(x.e()),state);
    x.ok(cmd(''));x.reboot();x.tick(before[1].at);assert.equal(x.alarmOpen(before[1]),'');
    assert.deepEqual(x.alarm().map(a=>a.at),[Number(t(20))]);assert.equal(x.view().rows.filter(r=>r.label==='已发出提醒').length,1);
  }
});

test('My Life · lease renewal preserves past lease term, original dates and separate notification deadline',()=>{
  const x=rig();x.install('LS-285',{end:t(20),cutoff:t(9),advance:'5'});
  assert.deepEqual(x.alarm().map(a=>a.at),[9,15,20].map(n=>Number(t(n))));
  x.tick(Number(t(9)));x.action('localUndecided');assert.equal(x.view().active,true);
  const existing=x.alarm()[0]; x.action('localLeaseRenew',{end:t(350),cutoff:t(300),advance:'14,7'});x.reboot();
  assert.deepEqual(x.e().subjects.filter(s=>s.group==='p:group').map(s=>[s.endAt,s.phase]),[[Number(t(20)),'closed'],[Number(t(350)),'open']]);
  x.tick(existing.at);assert.equal(x.alarmOpen(existing),'');assert.ok(x.view().rows.some(r=>r.label.includes('已续签')));
});

test('My Life · trial cancellation intent is not cancellation and missing price is not zero',()=>{
  const x=rig();x.install('LS-342',{end:t(15),cutoff:t(11),renewal:'unknown',advance:'3'});
  assert.match(x.view().lines.join(),/金额：未知/);x.action('localIntentCancel');assert.equal(x.alarm().length,3);
  assert.ok(x.view().rows.some(r=>r.label.includes('尚未确认取消')));x.action('localCancelled',{at:'now'});
  assert.equal(x.view().active,false);assert.equal(x.alarm().length,0);assert.ok(x.view().rows.some(r=>r.label==='已取消'));
});

test('My Life · soil check and watering are separate; only inspection sets its next time',()=>{
  const x=rig();x.install('LS-233',{followAt:t(1),days:'7'});x.tick(Number(t(1)));x.action('localSoil',{result:'moist',at:'now'});
  assert.equal(x.alarm()[0].at,Number(t(8)));assert.deepEqual(x.e().observations.map(o=>o.observation.metric),['soil_check']);
  x.tick(Number(t(2)));x.action('localWater',{at:'now'});x.reboot();assert.equal(x.alarm()[0].at,Number(t(8)));
  assert.ok(x.view().rows.some(r=>r.label==='土壤仍湿'));assert.ok(x.view().rows.some(r=>r.label==='已浇水'));
});

test('My Life · restore verification remains due on a partial test, confirmed recovery restarts the cycle',()=>{
  const x=rig();x.install('LS-368',{followAt:t(1),days:'30'});x.tick(Number(t(1)));
  x.action('localRestore',{result:'partial',at:'now'});assert.equal(x.e().cases.filter(c=>c.status==='open').length,1);assert.equal(x.alarm().length,0);
  x.action('localLater',{followAt:t(2)});x.tick(Number(t(2)));x.action('localRestore',{result:'verified',at:'now'});
  x.reboot();assert.equal(x.alarm()[0].at,Number(t(32)));assert.equal(x.e().observations.length,2);
});


test('A · project review starts only at explicit task completion and preserves the written review',()=>{
  const x=rig(), task=x.ok({op:'save_want_item',title:'项目收尾',drawerId:'work'}).entityId;
  x.install('LS-121',{task,delay:'1',reference:'工作底稿'});
  assert.equal(x.alarm().length,0);
  assert.equal(x.run(x.act('reviewEnd',{at:'now'})).code,'CONFLICT');
  x.ok({op:'start_session',roomId:'work',taskId:task});x.set(origin+min);
  x.ok({op:'finish_session',done:false});assert.equal(x.alarm().length,0);
  x.ok({op:'set_want_state',targetId:task,state:'完成'});
  x.ok({op:'set_want_state',targetId:task,state:'完成'});
  const a=x.alarm()[0];assert.equal(a.at,origin+d+min);
  x.tick(a.at);x.tick(a.at);assert.equal(x.e().cases.length,1);
  const c=x.e().cases[0];x.action('reviewWrite',{memo:'第一次交付 · 下一次先整理反馈'},c.id);
  x.reboot();assert.equal(x.view().active,false);assert.match(x.view().rows.map(r=>r.detail).join(),/整理反馈/);
  assert.equal(x.view().rows.find(r=>r.page==='task').sourceId,task);
});

test('A · collectibles reuse the registered objects, resume individual verification and never bulk complete',()=>{
  const x=rig();
  for(const [id,title] of [['a','邮票册'],['b','摄影集']])x.ok({op:'define_life_subject',engineSubject:{id,title,group:'inspection-object',revision:0}});
  x.install('LS-376',{objects:'a,b',position:'location',followAt:t(1),days:'30'});
  x.tick(origin+d);x.action('checkStart');x.action('checkConfirm',{result:'ok',position:'书房第一层'},'a');
  x.reboot();assert.match(x.view().lines.join(),/1 \/ 2/);assert.equal(x.run(x.act('checkFinish')).code,'CONFLICT');
  assert.equal(x.run(x.act('checkConfirm',{result:'ok'},'a')).code,'CONFLICT');
  assert.equal(x.run(x.act('checkConfirm',{result:'issue'},'b')).code,'INVALID_ARGUMENT');
  x.action('checkConfirm',{result:'issue',memo:'暂未找到'},'b');x.action('checkFinish');
  x.reboot();assert.equal(x.e().inspection.facts.length,2);assert.equal(x.e().subjects.filter(s=>s.group==='inspection-object').length,2);
  assert.match(x.view().rows.map(r=>r.detail).join(),/书房第一层/);
  assert.equal(x.alarm()[0].at,origin+31*d);
});

test('A · wish revisit uses only actual dreams, preserves cooldown, and never falls back to a chat',()=>{
  const x=rig();x.set(origin-40*d);
  const dream=x.ok({op:'save_want_dream',title:'去看极光'}).entityId;
  const omit=x.ok({op:'save_want_dream',title:'不想再提'}).entityId;
  x.ok({op:'send_message',roomId:'life',text:'旧聊天不是梦想'});
  x.set(origin);x.install('LS-065',{at:t(1),age:'30',days:'2',repeat:'7',exclude:omit});
  x.tick(origin+d);assert.equal(x.e().receipts[0].sourceId,dream);
  assert.equal(x.view().rows[0].sourceId,dream);assert.equal(x.view().rows[0].page,'dream');
  x.tick(origin+3*d);assert.equal(x.e().receipts.length,1);
  x.action('wishHide',{},x.e().receipts[0].key);x.reboot();
  x.tick(origin+30*d);assert.equal(x.e().receipts.length,1);assert.equal(x.alarm().length,0);
});

test('A · hobby first observes without inventing inactivity and uses completed timing without cloning it',()=>{
  const x=rig();x.install('LS-058',{drawer:'work',at:t(1),days:'3',cooldown:'2'});
  x.tick(origin+d);assert.equal(x.e().receipts.length,0);assert.match(x.view().lines.join(),/从启用此预设后开始观察/);
  x.set(origin+2*d);x.ok({op:'start_session',roomId:'work',drawerId:'work'});x.set(origin+2*d+min);x.ok({op:'finish_session'});
  x.tick(origin+3*d);assert.equal(x.e().receipts.length,0);assert.equal(x.e().observations.length,0);
  x.tick(origin+5*d);assert.equal(x.e().receipts.length,1);
  x.action('hobbyDone',{at:'now'});x.action('hobbyLater',{followAt:t(10)});
  x.tick(origin+8*d);assert.equal(x.e().receipts.length,1);assert.equal(x.book().traces.length,1);
  x.reboot();assert.equal(x.alarm()[0].at,origin+10*d);
});

test('A · seasonal checklist preserves upcoming date and completed history as distinct rounds',()=>{
  const x=rig();x.install('LS-231',{area:'卧室',items:'清洁滤网、检查柜内湿度',followAt:t(1),nextAt:t(9)});
  x.tick(origin+d);x.action('checkStart');
  x.action('checkConfirm',{result:'ok'},'p:item0');x.reboot();assert.equal(x.run(x.act('checkFinish')).code,'CONFLICT');
  x.action('checkConfirm',{result:'ok'},'p:item1');x.action('checkFinish');
  const a=x.alarm()[0];assert.equal(a.at,origin+9*d);x.tick(a.at);x.action('checkStart');
  assert.match(x.view().lines.join(),/0 \/ 2/);assert.equal(x.e().inspection.facts.length,2);
});

test('A · backup result with a checklist cannot be prematurely called verified',()=>{
  const x=rig();x.install('LS-368',{followAt:t(1),days:'30',items:'校验样本能打开'});
  x.tick(origin+d);assert.equal(x.run(x.act('localRestore',{result:'verified',at:'now'})).code,'CONFLICT');
  x.action('checkStart');x.action('checkConfirm',{result:'ok'},'p:item0');x.action('checkFinish');x.action('localRestore',{result:'verified',at:'now'});
  x.reboot();assert.match(x.view().rows.map(r=>r.label).join(),/可恢复/);assert.equal(x.alarm()[0].at,origin+31*d);
});


test('A · official wall time is converted from UTC offset and separate reminders leave the deadline intact',()=>{
  const x=rig();x.install('MY-gameevent',{contact:'某游戏',end:t(12),zone:'+09:00',advance:'1'});
  const end=Number(t(12))-60*min;
  assert.equal(x.e().subjects[0].endAt,end);assert.deepEqual(x.alarm().map(a=>a.at),[end-d,end]);
  x.action('deadlineLater',{followAt:t(10)});
  assert.equal(x.e().subjects[0].endAt,end);assert.deepEqual(x.alarm().map(a=>a.at),[Number(t(10)),end-d,end]);
  assert.match(x.view().lines.join(),/UTC\+09:00/);
});

test('A · waiting can reference a real message from its own room only; contents remain a reference',()=>{
  const x=rig(), note=x.ok({op:'send_message',roomId:'life',text:'等设计反馈'}).entityId;
  const cmd={op:'install_engine_preset',enginePreset:{id:'wrong',presetId:'MY-waiting',roomId:'work',title:'不跨聊天引用',fields:{contact:'对方',note,followAt:t(1),days:'2'}}};
  assert.equal(x.run(cmd).code,'NOT_FOUND');
  x.install('MY-waiting',{contact:'对方',note,content:'反馈',followAt:t(1),days:'2'});
  assert.equal(x.view().rows.find(r=>r.noteId)?.noteId,note);assert.equal(x.book().notes.filter(n=>n.text==='等设计反馈').length,1);
});


test('PLUS v02 · 库存按实际计量单位保存；下单与收货不重复',()=>{
  const x=rig();x.install('LS-249',{stockUnit:'袋',scope:'sealed',threshold:'1',days:'7'});
  assert.match(x.view().lines.join(),/未开封储备.*未知/);
  x.action('count',{grams:'1.5',at:'now'});
  x.set(origin+min);x.action('use',{grams:'1',at:'now'});
  const item=x.e().cases[0];assert.match(x.view().lines.join(),/0.5 袋/);
  x.action('order',{},item.id);assert.match(x.view().lines.join(),/已下单，等待收货/);
  assert.equal(x.run(x.act('order',{},item.id)).code,'CONFLICT');
  assert.equal(x.e().observations.filter(r=>r.observation.metric==='inventory').length,2);
  x.set(origin+2*min);x.action('receive',{grams:'2',at:'now'});x.reboot();
  assert.match(x.view().lines.join(),/2.5 袋/);assert.equal(x.e().cases[0].status,'completed');
});

test('PLUS v02 · 旅行每项有独立时间，改期后未完成项可重新提醒，完成历史不动',()=>{
  const x=rig(), items=[{label:'准备证件',hours:'72'},{label:'收好行李',hours:'24'},{label:'锁门',hours:'0'}];
  x.install('LS-108',{at:t(10),items:JSON.stringify(items)});
  assert.deepEqual(x.alarm().map(a=>a.at),[origin+7*d,origin+9*d,origin+10*d]);
  x.tick(origin+7*d);x.action('travelDone',{},'p:packing-0');
  const done=x.e().observations[0].observation;
  const old=x.alarm()[0];x.tick(old.at);assert.equal(x.alarmOpen(old),'p');
  x.action('depart',{at:t(15)});assert.equal(x.alarmOpen(old),'');
  x.reboot();assert.deepEqual(x.alarm().map(a=>a.at),[origin+14*d,origin+15*d]);
  x.tick(origin+14*d);x.action('travelDone',{},'p:packing-1');x.action('travelDone',{},'p:packing-2');
  assert.equal(x.e().observations.filter(r=>r.observation.metric==='travel_done').length,3);
  assert.deepEqual(x.e().observations[0].observation,done);
  assert.equal(x.view().active,false);assert.equal(x.alarm().length,0);
});


test('PLUS v02 · 常用洗衣档位可以重复使用，每次等待和晾晒分别记录',()=>{
  const x=rig();x.install('LS-166',{minutes:'45',otherMinutes:'30、60'});
  assert.deepEqual(x.paths(),['startWash','startWash','startWash','stop']);
  assert.equal(x.run(x.act('startWash',{},'91')).code,'INVALID_ARGUMENT');
  x.action('startWash',{},'30');
  assert.equal(x.run(x.act('startWash',{},'45')).code,'CONFLICT');
  const first=x.alarm()[0];assert.equal(first.at,origin+30*min);x.tick(first.at);
  const hang1=x.view().actions.find(a=>a.id==='hang').targetId;
  x.action('hang',{person:'helper'},hang1);assert.equal(x.alarm().length,0);
  x.action('startWash',{},'60');assert.equal(x.alarm()[0].at,origin+90*min);
  const hang2=x.view().actions.find(a=>a.id==='hang').targetId;
  assert.notEqual(hang1,hang2);assert.equal(x.run(x.act('hang',{person:'owner'},hang1)).code,'CONFLICT');
  x.action('hang',{person:'owner'},hang2);x.reboot();assert.equal(x.view().rows.length,2);
  assert.equal(x.e().observations.filter(o=>o.observation.metric==='laundry').length,2);assert.equal(x.book().traces.length,0);
});

const plusRows=(...items)=>JSON.stringify(items.map(([name,days],i)=>({id:String(i+1),name,days:days??''})));
test('PLUS 家庭清洁合并提醒；处理的区域独立滚动，撤销只撤本次批次',()=>{
  const x=rig(),first=origin+d;
  x.install('LS-230',{followAt:String(first),items:plusRows(['厨房','7'],['卫生间','14'])});
  assert.ok(x.alarm().some(a=>a.at===first));
  x.tick(first);x.tick(first);
  assert.equal(x.e().receipts.filter(r=>r.policyId==='p:sweep').length,1);
  assert.equal(x.e().receipts[0].subjectIds.length,2);
  const cleaningForm=x.view().actions.find(a=>a.id==='cleaningDone').fields;
  const zones=cleaningForm.find(f=>f.key==='zones');
  assert.deepEqual(zones.options.map(o=>o.label),['厨房','卫生间']);
  assert.equal(zones.initial,undefined,'due areas must not be implicitly recorded');
  assert.equal(cleaningForm.find(f=>f.key==='person').initial,'owner');
  assert.equal(cleaningForm.find(f=>f.key==='at').initial,'now');
  assert.notEqual(x.run(x.act('cleaningDone',{zones:'',person:'owner',at:'now'})).code,'OK');
  const invalid=x.act('cleaningDone',{zones:'p:area-1,foreign',person:'owner',at:'now'});
  assert.notEqual(x.run(invalid).code,'OK');
  assert.equal(x.e().observations.filter(r=>r.observation.metric==='cleaned').length,0);
  x.action('cleaningDone',{zones:'p:area-1',person:'owner',at:'now'});
  const due=id=>x.e().subjects.find(s=>s.id===id).endAt;
  assert.equal(due('p:area-1'),first+7*d);
  assert.equal(due('p:area-2'),first);
  x.reboot();x.action('cleaningUndo',{},x.view().rows.find(r=>r.actions.some(a=>a.id==='cleaningUndo')).id);
  assert.equal(due('p:area-1'),first);
});

test('PLUS 物品位置与巡视引用同一实物，移动保留原位置；拒绝跨空间伪造路径',()=>{
  const x=rig();x.install('LS-383',{home:'家'});
  x.action('storagePlace',{name:'书房',place:'p:place-home'});
  const study=x.e().subjects.find(s=>s.title==='书房').id;
  x.action('storagePlace',{name:'抽屉',place:study});
  const drawer=x.e().subjects.find(s=>s.title==='抽屉').id;
  x.action('storageItem',{name:'硬盘',place:drawer,memo:'黑色盒子',at:'now'});
  const object=x.e().subjects.find(s=>s.title==='硬盘');
  assert.equal(object.group,'inspection-object');
  assert.match(x.view().rows.find(r=>r.id===object.id).detail,/家 › 书房 › 抽屉/);
  x.install('LS-376',{objects:object.id,position:'location'},'audit');
  x.action('checkStart',{},undefined,'audit');
  assert.ok(x.view('audit').rows.some(r=>r.label==='硬盘'));
  x.set(origin+min);
  x.action('storageMove',{place:study,at:'now'},object.id);
  assert.equal(x.e().subjects.filter(s=>s.title==='硬盘').length,1);
  assert.ok(x.view().rows.some(r=>r.detail.includes('原位置：家 › 书房 › 抽屉')));
  assert.notEqual(x.run(x.act('storageMove',{place:'other:place-home',at:'now'},object.id)).code,'OK');
  x.action('storageUnknown',{},object.id);x.reboot();
  assert.match(x.view().rows.find(r=>r.id===object.id).detail,/位置待核实/);
});

test('PLUS 稿件的新增、删除和核对分开；负值拒绝、同版本重发不重复写',()=>{
  const x=rig();x.install('LS-140',{unit:'字',initial:'6000',goal:'8000'});
  x.action('writingChange',{added:'3000',removed:'5000',at:'now'});
  assert.equal(x.view().headline,'4000 字');
  assert.equal(x.view().progress,50);
  assert.deepEqual(x.view().tiles.map(t=>t.detail),['+3000','−5000']);
  assert.notEqual(x.run(x.act('writingChange',{added:'0',removed:'4001',at:'now'})).code,'OK');
  x.set(origin+min);const confirm=x.act('writingTotal',{total:'4200',at:'now'});x.ok(confirm);
  assert.equal(x.run(confirm).code,'CONFLICT');x.reboot();assert.equal(x.view().headline,'4200 字');
  assert.deepEqual(x.view().tiles.map(t=>t.detail),['+3000','−5000']);
});

test('PLUS 心情无自动补录，跳过不计为完成；提醒仍滚动且不带备注',()=>{
  const x=rig(),first=origin+d;
  x.install('LS-039',{cadence:'1',followAt:String(first)});
  const alarm=x.alarm()[0];assert.equal(alarm.at,first);
  x.tick(first);assert.equal(x.alarmOpen(alarm),'p');
  const skip=x.view().actions.find(a=>a.id==='moodSkip');x.action('moodSkip',{},skip.targetId);
  assert.equal(x.alarmOpen(alarm),'');assert.equal(x.e().observations.length,0);
  assert.equal(x.alarm()[0].at,first+d);
  x.tick(first+d);x.action('moodRecord',{feeling:'mixed',memo:'私密备注',at:'now'});
  assert.equal(x.view().headline,'复杂');assert.equal(x.e().observations.length,1);
  assert.ok(x.book().notes.every(n=>!n.text.includes('私密备注')));
  x.reboot();assert.equal(x.alarm()[0].at,first+2*d);
  x.install('LS-039',{cadence:'0'},'manual');assert.ok(x.e().policies.every(p=>!p.id.startsWith('manual:')));
});

test('PLUS 逐项交付、修改、重发才可验收；结束项目不波及其他提醒',()=>{
  const x=rig();x.install('LS-085',{end:String(origin+8*d),lead:'3',days:'2',items:plusRows(['初稿'],['源文件'])});
  assert.equal(x.alarm()[0].at,origin+5*d);
  assert.equal(x.run(x.act('deliveryAccept',{at:'now'},'p:delivery-1')).code,'CONFLICT');
  x.action('deliverySend',{version:'v1',at:'now'},'p:delivery-1');
  assert.equal(x.alarm()[0].at,origin+2*d);
  x.action('deliveryRevise',{memo:'需要修改',at:'now'},'p:delivery-1');
  assert.equal(x.alarm()[0].at,origin+5*d);
  x.action('deliverySend',{version:'v2',at:'now'},'p:delivery-1');x.action('deliveryAccept',{at:'now'},'p:delivery-1');
  assert.equal(x.view().progress,50);assert.equal(x.run(x.act('deliveryClose')).code,'CONFLICT');
  x.action('deliverySend',{at:'now'},'p:delivery-2');x.action('deliveryAccept',{at:'now'},'p:delivery-2');x.action('deliveryClose');
  assert.equal(x.view().active,false);assert.equal(x.alarm().length,0);
  assert.ok(x.e().observations.some(r=>r.observation.memo==='v1'));
});

test('PLUS 公历生日按年独立，2 月 29 日不会折算成 2 月 28 日',()=>{
  const x=rig();x.install('LS-053',{birthday:String(Date.parse('2000-02-29T12:00:00+08:00')),lead:'7',items:plusRows(['准备礼物'])});
  const alarm=x.alarm()[0];assert.equal(alarm.at,Date.parse('2028-02-22T09:00:00+08:00'));
  x.tick(alarm.at);assert.equal(x.alarmOpen(alarm),'p');x.action('birthdayDone',{},'p:birthday-1');
  assert.equal(x.run(x.act('birthdayDone',{},'p:birthday-1')).code,'CONFLICT');
  x.action('birthdayUndo',{},'p:birthday-1');x.action('birthdayDone',{},'p:birthday-1');
  x.tick(Date.parse('2028-03-01T09:00:00+08:00'));x.reboot();
  assert.match(x.view().headline,/2032-02-29/);assert.ok(x.view().rows.some(r=>r.detail.includes('2028 年')));
});

test('PLUS 设备维修：没送修不排跟进，报价不是支付，修好不是已经取回',()=>{
  const x=rig();x.install('LS-384',{name:'显示器',vendor:'服务点',followAt:String(origin+d),days:'3',currency:'USD'});
  assert.equal(x.view().headline,'尚未送修');assert.equal(x.alarm().length,0);
  x.action('repairSend',{at:'now'});assert.equal(x.alarm()[0].at,origin+d);
  x.action('repairQuote',{amount:'30.10',at:'now'});
  assert.match(x.view().lines.join(' '),/报价（不是付款）：USD 30\.10/);
  assert.equal(x.run(x.act('repairPickup',{amount:'20',person:'owner',at:'now'})).code,'CONFLICT');
  x.action('repairApprove');x.action('repairReady');assert.equal(x.view().active,true);
  x.action('repairPickup',{amount:'28',person:'owner',at:'now',end:String(origin+90*d)});x.reboot();
  assert.equal(x.view().headline,'已取回');assert.equal(x.view().active,false);
  assert.match(x.view().lines.join(' '),/实际付款：USD 28\.00/);
  assert.equal(x.e().obligations.length,0);assert.equal(x.alarm().length,0);
});

test('PLUS 试用继续意向和实际付款分开；改回准备取消可恢复未发生的提醒',()=>{
  const x=rig();x.install('LS-342',{end:String(origin+7*d),cutoff:String(origin+5*d),renewal:'yes',amount:'5',currency:'EUR',advance:'1'});
  assert.ok(x.alarm().some(a=>a.at===origin+4*d));
  x.action('trialKeep');assert.equal(x.view().active,true);
  assert.ok(!x.alarm().some(a=>a.at===origin+4*d));
  x.action('localIntentCancel');assert.ok(x.alarm().some(a=>a.at===origin+4*d));
  x.action('trialPaid',{amount:'6.23',at:'now'});x.reboot();
  assert.equal(x.view().active,false);assert.match(x.view().lines.join(' '),/实际已付 EUR 6\.23/);
  assert.ok(!x.e().obligations.length);
});

test('PLUS 手动爱好记录可以暂停邀请；已有活动证据不受暂停影响',()=>{
  const x=rig();x.install('LS-058',{at:String(origin+d),last:String(origin-10*d),days:'7',cooldown:'7'});
  assert.equal(x.alarm()[0].at,origin+d);
  x.action('hobbyPause');assert.equal(x.alarm().length,0);
  x.action('hobbyDone',{at:'now'});x.action('hobbyResume');
  assert.equal(x.alarm()[0].at,origin+7*d);
  assert.equal(x.e().observations.filter(o=>o.observation.metric==='hobby_activity').length,2);
});

test('PLUS 复盘支持三个切面，修正实际结束时间不会保留过时排程',()=>{
  const x=rig();x.install('LS-121',{delay:'1'});
  x.action('reviewEnd',{at:'now'});assert.equal(x.alarm()[0].at,origin+d);
  x.action('reviewCorrect',{at:String(origin-7*d)});assert.equal(x.alarm().length,0);
  const write=x.view().rows.flatMap(r=>r.actions).find(a=>a.id==='reviewStructured');assert.ok(write);
  x.action('reviewStructured',{good:'交付稳定',nextStep:'提前沟通'},write.targetId);
  assert.ok(x.view().rows.some(r=>r.detail.includes('做得不错：交付稳定\n下一次：提前沟通')));
});

const plan3=(...names)=>JSON.stringify(names.map((name,i)=>({id:String(i+1),name,days:''})));
const options3=(x,id,instance='p')=>[...x.view(instance).actions,...x.view(instance).rows.flatMap(r=>r.actions)].find(a=>a.id===id);
const dec=(date,hm='09:00')=>Date.parse(`${date}T${hm}:00+08:00`);

test('PLUS III · medication times create separate case facts and generic notifications; uncertain does not become taken',()=>{
  const x=rig();x.install('LS-030',{name:'测试药物',slots:'09:30、21:00',start:t(0),end:t(2)});
  const alarm=x.alarm()[0];assert.equal(alarm.at,origin+30*min);
  x.tick(alarm.at);assert.equal(x.alarmOpen(alarm),'p');
  const caseId=options3(x,'b3Dose').targetId;
  x.action('b3Dose',{result:'unknown'},caseId);
  assert.equal(x.run(x.act('b3Dose',{result:'done'},caseId)).code,'CONFLICT');
  assert.ok(x.book().notes.some(n=>n.text==='有一项记录可确认'));
  assert.ok(x.book().notes.every(n=>!n.text.includes('测试药物')));
  x.reboot();assert.match(x.view().rows.find(r=>r.id===caseId).detail,/不确定/);
  x.tick(origin+12*60*min);assert.notEqual(options3(x,'b3Dose').targetId,caseId);
  x.tick(origin+4*d);assert.equal(x.alarm().length,0);
});

test('PLUS III · feeding confirms each named meal once, preserves the caregiver and does not decrement stock',()=>{
  const x=rig();x.install('LS-239',{name:'小猫',slots:'早餐@09:00、晚餐@20:00',start:t(0)});
  const a=options3(x,'b3Feed');x.action(a.id,{person:'小宁',result:'done'},a.targetId);
  assert.equal(x.run(x.act(a.id,{person:'小宁',result:'done'},a.targetId)).code,'CONFLICT');
  assert.equal(x.e().observations.filter(o=>o.observation.metric==='inventory').length,0);
  assert.match(x.view().rows.find(r=>r.id===a.targetId).detail,/已喂食 · 小宁/);
  x.tick(origin+11*60*min);assert.notEqual(options3(x,'b3Feed').targetId,a.targetId);
});

test('PLUS III · cat care check and action are distinct; no imposed bathing cadence',()=>{
  const x=rig();x.install('MY-catbath',{name:'小猫',items:plan3('梳毛','看爪尖')});assert.equal(x.alarm().length,0);
  const a=options3(x,'b3Check');x.action(a.id,{result:'needs',memo:'待处理'},a.targetId);
  assert.match(x.view().rows.find(r=>r.id===a.targetId).detail,/需要护理/);
  x.action('b3Care',{at:'now'},a.targetId);assert.equal(x.e().observations.filter(o=>o.observation.outcome==='cared').length,1);
  assert.equal(x.e().observations.filter(o=>o.observation.outcome==='needs').length,1);
});

test('PLUS III · handoff is explicit, not a grant; early return preserves unchecked responsibilities',()=>{
  const x=rig();x.install('LS-391',{name:'小猫',person:'小宁',start:t(1),end:t(4),items:plan3('检查食盆','晚餐')});
  assert.equal(x.run(x.act('b3Accept',{at:'now'})).code,'CONFLICT');
  x.tick(origin+d);x.action('b3Accept',{at:'now'});const part=options3(x,'b3Part');x.action(part.id,{},part.targetId);
  x.action('b3Return',{at:'now'});assert.equal(x.view().active,false);assert.equal(x.alarm().length,0);
  assert.match(x.view().rows.find(t=>t.label==='晚餐').detail,/待核实/);
  assert.ok(x.book().notes.every(n=>!n.text.includes('小宁')));
});

test('PLUS III · bill uses short-month clamp, unknown amount, one obligation and partial payment history',()=>{
  const x=rig();const first=dec('2027-01-31');x.set(dec('2027-01-01'));
  x.install('MY-bill',{name:'房租',next:String(first),dueDay:'31',currency:'CNY'});
  assert.equal(x.alarm()[0].at,first);assert.equal(x.e().obligations[0].amountMinor,undefined);
  x.action('b3Known',{amount:'10.00'},'p:period:0');x.action('b3Due',{amount:'4',at:'now'},'p:period:0');
  assert.equal(x.run(x.act('b3Due',{amount:'7',at:'now'},'p:period:0')).code,'CONFLICT');
  x.action('b3Due',{amount:'6',at:'now'},'p:period:0');assert.equal(x.e().obligations.filter(t=>t.dueAt===first).length,1);
  assert.equal(x.alarm()[0].at,dec('2027-02-28'));
  x.reboot();assert.equal(x.e().obligations[0].settledMinor,1000);
});

test('PLUS III · mortgage keeps old paid period, cancels future on explicit payoff only',()=>{
  const x=rig();x.install('LS-314',{next:t(1),dueDay:'9',currency:'CNY',count:'3',amount:'100'});
  x.action('b3Due',{amount:'100',at:'now'},'p:period:0');x.tick(origin+2*d);
  x.action('b3PaidOff',{at:'now',amount:'190'});assert.equal(x.view().active,false);assert.equal(x.alarm().length,0);
  assert.equal(x.e().obligations.find(t=>t.id==='p:period:0').settledMinor,10000);
  assert.equal(x.e().obligations.find(t=>t.id==='p:period:1').cancelled,true);
  assert.equal(x.e().obligations.find(t=>t.id==='p:payoff').settledMinor,19000);
});

test('PLUS III · shared expense reconciles integer cents and does not introduce duplicate obligations',()=>{
  const x=rig();x.install('LS-325',{people:'小宁:33、我:33、小乐:34',currency:'CNY'});
  assert.equal(x.run(x.act('b3Split',{name:'饭费',person:'其他',amount:'10.01',at:'now'})).code,'INVALID_ARGUMENT');
  x.action('b3Split',{name:'饭费',person:'小宁',amount:'10.01',at:'now'});
  const splits=x.e().observations.filter(o=>o.observation.metric==='b3_share_minor').map(o=>o.observation.value);
  assert.deepEqual(splits,[330,330,341]);assert.equal(x.e().obligations.length,1);
  const a=options3(x,'b3Settle');x.action(a.id,{at:'now'},a.targetId);assert.equal(x.run(x.act(a.id,{at:'now'},a.targetId)).code,'CONFLICT');x.reboot();
});

test('PLUS III · subscription decision differs from cancellation; annual costs are per currency',()=>{
  const x=rig();x.install('LS-352',{next:t(1),days:'30'});
  x.action('b3Sub',{name:'月订阅',end:t(5),currency:'CNY',amount:'10',period:'month'});
  x.action('b3Sub',{name:'年订阅',end:t(10),currency:'USD',amount:'9',period:'year'});
  const a=x.view().rows.find(o=>o.label==='月订阅').actions[0];x.action(a.id,{result:'intend'},a.targetId);
  assert.match(x.view().lines.join(),/120\.00.*USD 9\.00/);x.action(a.id,{result:'cancelled'},a.targetId);
  assert.doesNotMatch(x.view().lines.join(),/CNY 120/);assert.match(x.view().rows.find(o=>o.id===a.targetId).detail,/确认已取消/);
});

test('PLUS III · free time does not claim an empty local schedule is free; only reserves a still-valid gap',()=>{
  const x=rig(),start=origin+d,end=start+4*60*min;const f={start:String(start),end:String(end),minutes:'30',buffer:'0'};
  x.install('LS-084',f);assert.match(x.view().headline,/没有可计算/);
  const busy={name:'按时开会',start:String(start+60*min),end:String(start+120*min)};x.action('b3Appointment',busy);
  const a=options3(x,'b3Reserve');assert.ok(a);
  assert.equal(x.run(x.act('b3Reserve',busy,a.targetId)).code,'CONFLICT');
  x.action('b3Reserve',{name:'留给阅读',start:String(start),end:String(start+30*min)},a.targetId);
  assert.ok(x.view().rows.some(r=>r.label==='留给阅读'));assert.equal(x.run(x.act('b3Reserve',{name:'重复',start:String(start),end:String(start+30*min)},a.targetId)).code,'CONFLICT');
});

test('PLUS III · overlap uses half-open intervals, acknowledgment neither moves nor deletes events',()=>{
  const x=rig();x.install('LS-083',{next:t(1),days:'3',buffer:'0',window:'7'});
  const add=(name,h,i)=>x.action('b3Appointment',{name,start:String(origin+h*min),end:String(origin+i*min)});
  add('A',60,90);add('B',90,120);assert.match(x.view().headline,/未发现/);
  add('C',85,95);assert.match(x.view().headline,/2 组/);const a=options3(x,'b3Dismiss');x.action(a.id,{},a.targetId);
  assert.match(x.view().headline,/1 组/);assert.equal(x.e().subjects.filter(s=>s.phase==='appointment').length,3);
});

test('PLUS III · focus excludes pauses; breaks use the real session and do not finish or duplicate a trace',()=>{
  const x=rig();const drawer=x.book().drawers[0].id;
  x.install('LS-017',{drawer,minutes:'10',rest:'5'});x.install('LS-016',{drawer,minutes:'15',rest:'3',memo:'散步'},'movement');
  x.ok({op:'start_session',roomId:'life',drawerId:drawer,title:'写作'});
  assert.equal(x.alarm().filter(a=>a.at===origin+10*min).length,1);
  x.set(origin+5*min);x.ok({op:'pause_session'});assert.equal(x.alarm().length,0);x.tick(origin+15*min);assert.equal(x.e().receipts.length,0);
  x.ok({op:'resume_session'});const alarm=x.alarm()[0];assert.equal(alarm.at,origin+20*min);
  x.tick(alarm.at);assert.equal(x.alarmOpen(alarm),'p');const a=options3(x,'b3Break');x.action(a.id,{result:'rest'},a.targetId);
  assert.ok(x.book().clock);assert.equal(x.book().traces.length,0);assert.equal(x.alarmOpen(alarm),'');
  x.tick(origin+27*min);assert.equal(x.e().receipts.length,1);
});

test('PLUS III · movement snoozes once, then records explicit action, not detected activity',()=>{
  const x=rig();const drawer=x.book().drawers[0].id;
  x.install('LS-016',{drawer,minutes:'10',rest:'3',memo:'起来走走'});x.ok({op:'start_session',roomId:'life',drawerId:drawer,title:'看书'});
  x.tick(origin+10*min);let a=options3(x,'b3Break');x.action(a.id,{result:'delay'},a.targetId);
  x.tick(origin+15*min);a=options3(x,'b3Break');assert.equal(x.run(x.act(a.id,{result:'delay'},a.targetId)).code,'CONFLICT');
  x.action(a.id,{result:'done'},a.targetId);x.tick(origin+20*min);assert.equal(x.e().receipts.length,2);
  assert.equal(x.book().traces.length,0);assert.equal(x.e().observations.filter(o=>o.observation.outcome==='done').length,1);
});

test('PLUS III · moving reschedules only pending steps, leaving completed facts and other rules alone',()=>{
  const x=rig();x.install('LS-397',{at:t(4),items:JSON.stringify([{label:'打包',hours:'24'},{label:'交接',hours:'12'}])});
  const items=x.e().subjects.filter(t=>t.group==='p:move');x.action('b3Part',{},items[0].id);
  x.action('b3PlanMove',{end:t(6)});const after=x.e().subjects.filter(t=>t.group==='p:move');
  assert.equal(after[0].plannedAt,items[0].plannedAt);assert.equal(after[1].plannedAt,items[1].plannedAt+2*d);
  assert.equal(x.alarm().length,1);
});

test('PLUS III · leaving a job does not close unresolved expenses and handover work',()=>{
  const x=rig();x.install('LS-406',{end:t(4),lead:'1',days:'7',items:plan3('交回设备','核实报销')});
  x.tick(origin+4*d);x.action('b3Left',{at:'now'});assert.match(x.view().headline,/实际离职/);
  assert.equal(x.alarm()[0].at,origin+11*d);assert.ok(options3(x,'b3Part'));
  x.action('b3Later',{next:t(8)});assert.equal(x.alarm()[0].at,origin+8*d);
});

test('PLUS III · sale pauses only the selected maintenance after checked delivery, preserving the payment fact',()=>{
  const x=rig();x.install('LS-299',{at:'now',km:'1',days:'180',threshold:'1000'},'car');
  x.install('LS-410',{name:'旧车',items:plan3('交钥匙'),source:'car',currency:'CNY',amount:'50'});
  assert.equal(x.run(x.act('b3Delivered',{at:'now'})).code,'CONFLICT');
  x.action('b3Income',{at:'now',amount:'30'});assert.ok(x.e().policies.find(p=>p.id.startsWith('car:')).enabled!==false);
  x.action('b3Part',{},options3(x,'b3Part').targetId);x.action('b3Delivered',{at:'now'});
  assert.ok(x.e().policies.filter(p=>p.id.startsWith('car:')).every(p=>p.enabled===false));assert.equal(x.e().obligations[0].settledMinor,3000);
  x.action('b3Income',{at:'now',amount:'20'});assert.equal(x.run(x.act('b3Income',{at:'now',amount:'1'})).code,'CONFLICT');
});

test('PLUS III · completion rotation records actual caregiver separately; delay does not advance',()=>{
  const x=rig();x.install('MY-rotation',{name:'家务',people:plan3('我','小宁'),next:t(1),days:'1',mode:'done'});
  assert.match(x.view().headline,/轮到 我/);x.action('b3Later',{next:t(2)});assert.match(x.view().headline,/轮到 我/);
  x.tick(origin+2*d);x.action('b3Turn',{person:'小乐'});assert.match(x.view().headline,/轮到 小宁/);
  assert.match(x.view().rows.find(r=>r.label==='预定 → 实际').detail,/我 → 小乐/);
  assert.equal(x.run(x.act('b3Turn',{person:'小乐'})).code,'CONFLICT');
});

test('PLUS III · effort digest clips cross-midnight spans and opens the original verified trace',()=>{
  const x=rig();const drawer=x.book().drawers[0].id;
  x.set(dec('2026-12-08','23:50'));x.install('LS-149',{drawer,next:String(dec('2026-12-09')),days:'1'});
  x.ok({op:'start_session',roomId:'life',drawerId:drawer,title:'跨午夜写作'});
  x.set(dec('2026-12-09','00:10'));x.ok({op:'finish_session'});x.tick(dec('2026-12-09'));
  const r=x.view().rows.find(r=>r.page==='trace');assert.match(r.detail,/10\.0 分钟/);assert.equal(r.sourceId,x.book().traces[0].id);
  assert.equal(x.book().traces.length,1);
});

test('PLUS III · daily digest permits only explicit same-room nonprivate selections and deep-links without cloning',()=>{
  const x=rig();x.install('MY-privatehabit',{name:'私人的选项',privacy:'local'},'private');x.install('MY-bill',{name:'电费',next:t(1),dueDay:'9',currency:'CNY'},'bill');
  const cmd={op:'install_engine_preset',enginePreset:{id:'p',presetId:'LS-144',roomId:'life',title:'简报',fields:{sources:'bill,private',next:t(1)},utcOffsetMinutes:480}};
  assert.equal(x.run(cmd).code,'NOT_FOUND');assert.equal(x.e().presets.length,2);
  x.install('LS-144',{sources:'bill',next:t(1)});x.tick(origin+d);const row=x.view().rows[0];assert.equal(row.sourceId,'bill');assert.match(row.detail,/今天到期/);
  assert.ok(x.book().notes.every(n=>!n.text.includes('私人的选项')));assert.equal(x.e().presets.length,3);
});

test('PLUS III · private habit no notification or chat card; days without entries not counted as failures',()=>{
  const x=rig();x.install('MY-privatehabit',{name:'小改变',privacy:'local'});assert.equal(x.alarm().length,0);
  x.action('b3Private',{result:'done'});x.tick(origin+2*d);assert.match(x.view().headline,/还没有记录/);
  x.fail(true);assert.equal(x.run(x.act('b3Private',{result:'not_done'})).code,'STORAGE_ERROR');
  x.fail(false);x.action('b3Private',{result:'omit'});x.reboot();assert.equal(x.view().rows.length,2);
  assert.ok(!presetRoomRows(x.book(),x.e(),'life',false,origin+2*d).some(p=>p.id==='p'));assert.equal(x.e().receipts.length,0);
});

test('PLUS III · local fictional fan identifies itself and obeys pause and cooldown without contacting anyone',()=>{
  const x=rig();x.install('MY-fan',{next:t(1),days:'3',tone:'light'});
  x.tick(origin+d);assert.match(x.view().headline,/模拟粉丝/);assert.equal(x.e().receipts.length,1);
  x.tick(origin+2*d);assert.equal(x.e().receipts.length,1);
  x.action('b3FanPause');assert.equal(x.alarm().length,0);x.tick(origin+4*d);assert.equal(x.e().receipts.length,1);
  x.action('b3FanResume');assert.equal(x.e().receipts.length,2);assert.ok(x.book().notes.filter(n=>n.kind==='chat_rule').every(n=>n.text.startsWith('模拟粉丝')));
});

// The native editors submit their ordered rows rather than relying on comma-separated text.
test('PLUS III · native time-slot rows serve multiple pets and keep each meal independent',()=>{
  const x=rig();x.install('LS-239',{name:'栗子',pets:plan3('花卷'),slots:JSON.stringify([{id:'1',name:'早餐',days:'09:00'}]),start:t(0)});
  const active=x.view().rows.filter(r=>r.actions.some(a=>a.id==='b3Feed'));
  assert.equal(active.length,2);assert.match(active.map(r=>r.label).join(),/栗子.*花卷|花卷.*栗子/);
  x.action('b3Feed',{person:'我',result:'done'},active[0].id);assert.equal(x.view().rows.filter(r=>r.actions.some(a=>a.id==='b3Feed')).length,1);
});

test('PLUS III · medication long-term mode permits blank end and keeps planning notes out of delivery',()=>{
  const x=rig();x.install('LS-030',{name:'我的方案',memo:'纸面已有计划',slots:JSON.stringify([{id:'1',name:'',days:'09:00'}]),start:t(0)});
  assert.match(x.view().lines.join(),/已有计划/);assert.ok(x.book().notes.every(n=>!n.text.includes('已有计划')));
  x.tick(origin+3*d);assert.ok(options3(x,'b3Dose'));
});

test('PLUS III · first mortgage due date is exact; later days use monthly schedule with independent advance',()=>{
  const x=rig();x.set(dec('2027-01-01'));
  const first=dec('2027-01-29');x.install('LS-314',{next:String(first),dueDay:'31',advance:'3',count:'2',currency:'CNY'});
  assert.deepEqual(x.alarm().map(a=>a.at),[first-3*d,first]);
  x.tick(dec('2027-02-02'));
  assert.ok(x.e().obligations.some(o=>o.dueAt===dec('2027-02-28')));
  assert.deepEqual(x.alarm().map(a=>a.at),[dec('2027-02-25'),dec('2027-02-28')]);
});

test('PLUS III · fractional native share rows support zero shares without assigning them rounding residue',()=>{
  const x=rig();x.install('LS-325',{people:JSON.stringify([{id:'1',name:'我',days:'33.33'},{id:'2',name:'甲',days:'66.67'},{id:'3',name:'乙',days:'0'}]),currency:'CNY'});
  x.action('b3Split',{name:'固定账单分摊',amount:'0.01',person:'我',at:'now'});
  assert.deepEqual(x.e().observations.filter(o=>o.observation.metric==='b3_share_minor').map(o=>o.observation.value),[0,1,0]);
});

test('PLUS III · editing a real appointment invalidates its old conflict acknowledgment',()=>{
  const x=rig();x.install('LS-083',{next:t(1),days:'7',window:'14',buffer:'0'});
  const at=(h)=>String(origin+h*min);
  x.action('b3Appointment',{name:'A',start:at(60),end:at(100)});
  x.action('b3Appointment',{name:'B',start:at(90),end:at(110)});
  x.action('b3Dismiss',{},options3(x,'b3Dismiss').targetId);
  assert.match(x.view().headline,/未发现/);
  const b=x.view().rows.find(r=>r.label==='B');x.action('b3MoveSlot',{name:'B改期',start:at(89),end:at(110)},b.id);
  assert.match(x.view().headline,/1 组/);x.action('b3RemoveSlot',{},b.id);assert.match(x.view().headline,/未发现/);
  assert.equal(x.e().subjects.find(t=>t.id===b.id).archived,true);
});

test('PLUS III · late snooze waits five active minutes from choice; disabling its source does not duplicate the session',()=>{
  const x=rig(),drawer=x.book().drawers[0].id;
  x.install('LS-016',{drawer,minutes:'10',rest:'3',memo:'散步'});x.install('LS-017',{drawer,minutes:'12',rest:'3'},'second');
  x.ok({op:'start_session',roomId:'life',drawerId:drawer,title:'实际时迹'});x.tick(origin+20*min);
  x.action('b3Break',{result:'delay'},options3(x,'b3Break').targetId);
  assert.equal(x.alarm()[0].at,origin+25*min);x.tick(origin+21*min);assert.equal(x.e().receipts.length,1);
  x.action('stop');x.tick(origin+26*min);assert.equal(x.e().receipts.length,1);assert.equal(x.alarm().length,0);
});
