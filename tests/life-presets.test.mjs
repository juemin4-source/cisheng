import {PLUS_V02_BATCH3} from '../entry/src/main/ets/model/PlusBatch3Catalog.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { decodeLifeState } from '../entry/src/main/ets/model/LifeSnapshot.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { LIFE_PRESETS, presetMinor, presetOccurrenceForNote, searchLifePresets } from '../entry/src/main/ets/model/LifePresets.ts';
import { phoneLanSnapshot } from '../entry/src/main/ets/model/PhoneLan.ts';

import { projectPresetAlarms } from '../entry/src/main/ets/model/PresetAlarmPlan.ts';

const at=(date,hh='20:00')=>Date.parse(`${date}T${hh}:00+08:00`);
const day=86400000;
function fixture(start=at('2026-12-07')){
  let now=start, seq=0, fail=false, raw=JSON.stringify(storedLife(freshBook()));
  const repo={load:()=>decodeLifeState(raw),save:s=>{if(fail)throw Error('write failure');raw=JSON.stringify(s);}};
  const rt={now:()=>now,id:()=>`test:${++seq}`,roll:()=>0.1};
  let app=new LifeApplication(repo,rt);
  return { get app(){return app;}, restart(){app=new LifeApplication(repo,rt);}, fail(v){fail=v;}, tick(t=now){now=t;return app.refreshDelegations();},
    create(id,dueAt,fields={}){return app.runOwner({op:'create_life_preset',preset:{id,version:1,title:'测试提醒',roomId:'life',dueAt,...fields}});},
    notes:()=>app.ownerView().notes.filter(n=>n.id.startsWith('delegation-notice:')),
    state:()=>app.ownerDelegations(), item:id=>app.ownerDelegations().occurrences.find(o=>o.id===id),
    action(op,id,fields={}){const o=app.ownerDelegations().occurrences.find(row=>row.id===id);return app.runOwner({op,targetId:id,delegationRevision:o.revision,...fields});}};
}

test('preset registry is an explicit mapping; catalog search and money parse do not activate drafts',()=>{
  assert.deepEqual(LIFE_PRESETS.filter(p=>p.benchmark).map(p=>[p.benchmark,p.id]),[['LC01','LS-071'],['LC02','LS-157'],['LC03','LS-313'],['LC04','LS-095'],['LC05','LS-166'],['LC06','LS-249'],['LC07','LS-299'],['LC08','LS-354'],['LC09','LS-108'],['LC10','LS-128'],['LC11','LS-334'],['LC12','LS-272'],['LC13','LS-046'],['LC14','LS-152'],['LC15','LS-079'],['LC16','LS-136'],['LC17','LS-370'],['LC18','LS-416'],['LC19','LS-034'],['LC20','LS-384']]);
  assert.deepEqual(LIFE_PRESETS.filter(p=>!p.benchmark).map(p=>p.id),['LS-279','MY-waiting','LS-096','LS-342','LS-285','MY-deadline','MY-gameevent','LS-233','LS-368','LS-121','LS-376','LS-065','LS-058','LS-231','LS-230','LS-383','LS-140','LS-039','LS-085','LS-053',...PLUS_V02_BATCH3.map(p=>p.id)]);
  assert.deepEqual(searchLifePresets('家务 换床单').map(p=>p.id),['LS-157']);
  assert.deepEqual(searchLifePresets('猫粮').map(p=>p.id),['LS-249']);
  assert.equal(searchLifePresets('LS-471').length,0);
  assert.equal(presetMinor(''),undefined);
  assert.equal(presetMinor('1.03'),103);
  assert.equal(presetMinor('0'),0);
  for(const invalid of ['-1','1.001','1e3','10000000000.01'])assert.equal(presetMinor(invalid),undefined);
  const x=fixture(), due=at('2026-12-08');
  assert.equal(x.create('LS-000',due).code,'INVALID_ARGUMENT');
  assert.equal(x.create('LS-071',due,{version:2}).code,'INVALID_ARGUMENT');
  assert.equal(x.create('LS-071',due,{intervalDays:1}).code,'INVALID_ARGUMENT');
  assert.equal(x.create('LS-157',due).code,'INVALID_ARGUMENT');
  assert.equal(x.create('LS-157',due,{intervalDays:0}).code,'INVALID_ARGUMENT');
  assert.equal(x.create('LS-313',due,{monthDay:9,utcOffsetMinutes:480,advanceNotice:false}).code,'INVALID_ARGUMENT');
  assert.equal(x.create('LS-071',due,{roomId:'daily'}).code,'NOT_FOUND');
  assert.equal(x.create('LS-071',at('2026-12-07')).code,'INVALID_ARGUMENT');
  assert.equal(x.state().rules.length,0);
});

test('owner-only preset: atomic save, foreground check, chat card, unchanged sync privacy and restart dedupe',()=>{
  const x=fixture(), due=at('2026-12-08');
  const cmd={op:'create_life_preset',preset:{id:'LS-071',version:1,roomId:'life',title:'取快递',dueAt:due}};
  assert.equal(x.app.runPhoneWorkbench('harmony:lan:test',cmd,'r1','0'.repeat(64)).code,'FORBIDDEN');
  assert.equal(x.app.runOwner({op:'refresh_delegations'}).code,'FORBIDDEN');
  x.fail(true);assert.equal(x.app.runOwner(cmd).code,'STORAGE_ERROR');assert.equal(x.state().occurrences.length,0);
  x.fail(false);const created=x.app.runOwner(cmd);assert.equal(created.code,'OK');assert.equal(x.app.ownerHasDelegationSchedule(),true);
  x.tick(due-1);assert.equal(x.notes().length,0);
  x.fail(true);assert.equal(x.tick(due).code,'STORAGE_ERROR');assert.equal(x.notes().length,0);assert.equal(x.state().deliveries.length,0);
  x.fail(false);x.tick();assert.equal(x.notes().length,1);
  const note=x.notes()[0];assert.equal(note.text,'取快递');assert.equal(note.room,'life');
  assert.equal(presetOccurrenceForNote(x.state(),note),created.entityId);
  assert.equal(presetOccurrenceForNote(x.state(),{...note,room:'daily'}),'');
  const snapshot=phoneLanSnapshot(x.app);assert.ok(snapshot.book.notes.some(n=>n.id===note.id));
  assert.equal(snapshot.book.delegations,undefined);assert.equal(snapshot.delegations,undefined);
  x.restart();x.tick();assert.equal(x.notes().length,1);assert.equal(x.state().deliveries.length,1);
  assert.equal(x.action('snooze_delegation',created.entityId,{deliveryAt:due+1800000}).code,'OK');
  assert.equal(x.item(created.entityId).dueAt,due);
  x.tick(due+1800000);assert.equal(x.notes().length,2);
  assert.equal(x.action('complete_delegation',created.entityId,{occurredAt:due+1800000}).code,'OK');
  assert.equal(x.item(created.entityId).status,'completed');
});

test('bed linen uses actual time, stops with history intact and cannot restart via a stale undo',()=>{
  const x=fixture(), due=at('2026-12-10');
  const id=x.create('LS-157',due,{intervalDays:14}).entityId;
  const occurred=at('2026-12-09','08:30');x.tick(due);
  assert.equal(x.action('complete_delegation',id,{occurredAt:occurred}).code,'OK');
  const next=x.state().occurrences.find(o=>o.status==='open');assert.equal(next.dueAt,occurred+14*day);
  const rule=x.state().rules[0];
  assert.equal(x.app.runOwner({op:'cancel_delegation_rule',targetId:rule.id,delegationRevision:0}).code,'OK');
  assert.equal(x.item(next.id).status,'closed');assert.equal(x.item(id).status,'completed');
  assert.equal(x.action('reopen_delegation',id).code,'CONFLICT');
  x.restart();x.tick(next.dueAt);assert.equal(x.notes().length,1);
});

test('refund records only explicit partial/full actuals and delays only after a response',()=>{
  const x=fixture(),due=at('2026-12-08');
  const id=x.create('LS-095',due,{intervalDays:3}).entityId;x.tick(due);
  assert.equal(x.state().rules[0].definition.expectedMinor,undefined);
  assert.equal(x.action('record_delegation_amount',id,{amountMinor:1200,occurredAt:due,delegationEntryId:'paid1'}).code,'OK');
  assert.equal(x.action('record_delegation_amount',id,{amountMinor:1200,occurredAt:due,delegationEntryId:'paid1'}).changed,undefined);
  assert.equal(x.item(id).status,'open');assert.equal(x.item(id).payments.length,1);
  assert.equal(x.action('respond_delegation',id,{delegationResponse:'unknown'}).code,'OK');
  assert.equal(x.item(id).deliveryAt,due+3*day);
  x.tick(due+3*day);assert.equal(x.notes().length,2);
  assert.equal(x.action('complete_delegation',id,{occurredAt:due+3*day,amountMinor:1199}).code,'INVALID_ARGUMENT');
  assert.equal(x.action('complete_delegation',id,{occurredAt:due+3*day,amountMinor:1950}).code,'OK');
  x.restart();assert.equal(x.item(id).completion.actualMinor,1950);
  assert.equal(x.item(id).payments[0].amountMinor,1200);
});

test('monthly credit card keeps independent periods and continues due-stage checking for archived open periods',()=>{
  const x=fixture(at('2027-01-01')), jan=at('2027-01-31');
  const monthly=x.create('LS-313',jan,{monthDay:31,utcOffsetMinutes:480,advanceNotice:true});
  x.tick(jan-3*day);const first=x.state().occurrences[0];assert.equal(first.notice,'sent');assert.equal(first.amountMinor,undefined);
  assert.equal(x.action('record_delegation_amount',first.id,{amountMinor:50000}).code,'OK');
  assert.equal(x.action('record_delegation_amount',first.id,{amountMinor:20000,occurredAt:jan-3*day,delegationEntryId:'part1'}).code,'OK');
  const feb=at('2027-02-28');x.tick(feb-3*day);
  const [a,b]=x.state().occurrences;assert.notEqual(a.id,b.id);assert.equal(a.status,'open');assert.equal(a.amountMinor,50000);assert.equal(b.dueAt,feb);assert.equal(b.amountMinor,undefined);
  assert.equal(x.app.runOwner({op:'archive_monthly_delegation',targetId:monthly.entityId,delegationRevision:0}).code,'OK');
  assert.equal(x.app.ownerHasDelegationSchedule(),true);x.tick(feb);
  assert.equal(x.item(b.id).stage,1);assert.equal(x.item(b.id).notice,'sent');
  x.tick(at('2027-04-01'));assert.equal(x.state().occurrences.length,2);
});


test('PLUS v02 · 退款结束主动跟进可继续记账，但不再产出提醒',()=>{
  const x=fixture(), due=at('2026-12-08');
  const id=x.create('LS-095',due,{intervalDays:3,expectedMinor:10000}).entityId;x.tick(due);
  const rule=x.state().rules[0];
  assert.equal(x.action('respond_delegation',id,{delegationResponse:'unknown'}).code,'OK');
  assert.equal(projectPresetAlarms(x.app.ownerView(),x.state(),due).alarms.length,1);
  assert.equal(x.app.runOwner({op:'cancel_delegation_rule',targetId:rule.id,delegationRevision:0}).code,'OK');
  x.restart();assert.equal(projectPresetAlarms(x.app.ownerView(),x.state(),due).alarms.length,0);
  x.tick(due+6*day);assert.equal(x.notes().length,1);assert.equal(x.item(id).status,'open');
  assert.equal(x.action('respond_delegation',id,{delegationResponse:'unknown'}).code,'CONFLICT');
  assert.equal(x.action('record_delegation_amount',id,{amountMinor:4000,occurredAt:due,delegationEntryId:'manual1'}).code,'OK');
  assert.equal(x.action('complete_delegation',id,{occurredAt:due+6*day,amountMinor:10000}).code,'OK');
  assert.equal(x.item(id).payments[0].amountMinor,4000);assert.equal(x.item(id).completion.actualMinor,10000);
});
