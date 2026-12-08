import assert from 'node:assert/strict';
import test from 'node:test';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { PRESET_ALARM_TEST_ID, isPresetAlarmId, parsePresetAlarmUri, projectPresetAlarms, resolvePresetAlarm } from '../entry/src/main/ets/model/PresetAlarmPlan.ts';

const t=(d,hh='20:00')=>Date.parse(`${d}T${hh}:00+08:00`);
const D=86400000;
function fixture(){
 let now=t('2026-12-07'), i=0, state=storedLife(freshBook());
 const app=new LifeApplication({load:()=>state,save:s=>{state=s;}},{now:()=>now,id:()=>`alarm:${++i}`,roll:()=>.3});
 return {app, tick(at){now=at;return app.refreshDelegations();},
  create(id,dueAt,more={}){return app.runOwner({op:'create_life_preset',preset:{id,version:1,roomId:'life',title:'PRIVATE 账单 ¥520',dueAt,...more}});},
  run(op,targetId,more={}){const s=app.ownerDelegations();return app.runOwner({op,targetId,delegationRevision:s.occurrences.find(o=>o.id===targetId)?.revision??s.rules.find(o=>o.id===targetId)?.revision??0,...more});},
  plan(options){return projectPresetAlarms(app.ownerView(),app.ownerDelegations(),now,options);}};
}

test('OS delivery plan has no personal content and stays stable until snooze or deletion',()=>{
 const x=fixture(), due=t('2026-12-09');
 const {entityId:id}=x.create('LS-071',due), first=x.plan().alarms[0];
 assert.equal(first.at,due);assert.ok(isPresetAlarmId(first.id));assert.ok(!isPresetAlarmId(PRESET_ALARM_TEST_ID));
 assert.doesNotMatch(JSON.stringify(first),/生活|PRIVATE|账单|¥520|life\//);
 assert.equal(parsePresetAlarmUri(first.uri).entry,id);
 assert.equal(resolvePresetAlarm(x.app.ownerView(),x.app.ownerDelegations(),parsePresetAlarmUri(first.uri),due-1),'');
 x.tick(due);assert.equal(x.plan().alarms.length,0);
 assert.equal(resolvePresetAlarm(x.app.ownerView(),x.app.ownerDelegations(),parsePresetAlarmUri(first.uri),due),id);
 assert.equal(x.run('snooze_delegation',id,{deliveryAt:due+60000}).code,'OK');
 const second=x.plan().alarms[0];assert.notEqual(second.id,first.id);assert.equal(second.at,due+60000);
 const rule=x.app.ownerDelegations().rules[0];assert.equal(x.run('cancel_delegation_rule',rule.id).code,'OK');assert.equal(x.plan().alarms.length,0);
});

test('only actual completion and accepted follow-up project a fresh OS alarm',()=>{
 const x=fixture(),due=t('2026-12-09'), sheet=x.create('LS-157',due,{intervalDays:14}).entityId, refund=x.create('LS-095',due,{intervalDays:3}).entityId;
 x.tick(due);assert.equal(x.plan().alarms.length,0);
 assert.equal(x.run('complete_delegation',sheet,{occurredAt:due-3600000}).code,'OK');
 assert.equal(x.run('respond_delegation',refund,{delegationResponse:'unknown'}).code,'OK');
 assert.deepEqual(x.plan().alarms.map(a=>a.at),[due+3*D,due-3600000+14*D]);
 assert.equal(x.run('reopen_delegation',sheet).code,'OK');assert.deepEqual(x.plan().alarms.map(a=>a.at),[due+3*D]);
 const book=x.app.ownerView();book.rooms=book.rooms.filter(r=>r.id!=='life');
 assert.equal(projectPresetAlarms(book,x.app.ownerDelegations(),due).alarms.length,0);
});

test('monthly short months, stage projected before materialization, and bounded slots',()=>{
 const x=fixture();const jan=t('2027-01-31'),feb=t('2027-02-28');
 const {entityId:rule}=x.create('LS-313',jan,{utcOffsetMinutes:480,monthDay:31,advanceNotice:true});
 const full=x.plan();assert.equal(full.alarms.length,6);
 assert.ok(full.alarms.some(a=>a.at===jan-3*D));assert.ok(full.alarms.some(a=>a.at===feb));
 assert.deepEqual(x.plan(1),{alarms:[full.alarms[0]],limited:true});
 const alarm=full.alarms[0];x.tick(jan-3*D);
 assert.equal(resolvePresetAlarm(x.app.ownerView(),x.app.ownerDelegations(),parsePresetAlarmUri(alarm.uri),jan-3*D),x.app.ownerDelegations().occurrences[0].id);
 const rest=x.plan();assert.ok(rest.alarms.some(a=>a.at===jan));
 assert.equal(x.run('archive_monthly_delegation',rule).code,'OK');assert.deepEqual(x.plan().alarms.map(a=>a.at),[jan]);
});
