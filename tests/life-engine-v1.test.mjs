import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { decodeLifeState } from '../entry/src/main/ets/model/LifeSnapshot.ts';
import { ownerCommand } from '../desktop/web-notebook.mjs';

const config = JSON.parse(readFileSync(new URL('../docs/life-engine/once.example.json', import.meta.url), 'utf8').replace(/^\uFEFF/, ''));
const hour = 3600000;
const due = Date.parse('2026-12-08T15:00:00+08:00');
function fixture() {
  let now = due - 24 * hour;
  let raw = JSON.stringify(storedLife(freshBook()));
  let fail = false, seq = 0;
  const repo = { load: () => decodeLifeState(raw), save: state => {
    if (fail) throw new Error('simulated storage fault');
    raw = JSON.stringify(state);
  } };
  const runtime = { now: () => now, id: () => `id-${++seq}`, roll: () => 0 };
  let app = new LifeApplication(repo, runtime);
  const read = () => app.ownerDelegations().occurrences[0];
  return { get app() { return app; }, set: t => {now = t;}, restart: () => {app = new LifeApplication(repo, runtime);},
    fail: value => {fail = value;}, run: cmd => app.runOwner(cmd), inspect: read,
    create: (definition = config) => app.runOwner({op:'create_delegation', delegation:definition}),
    tick: () => app.refreshDelegations(), notes: () => app.ownerView().notes.filter(n => n.kind === 'chat_rule') };
}

test('LC01 · execute JSON configuration; repeat and restart do not send the same notice twice', () => {
  const x = fixture();
  const created = x.create(); assert.equal(created.code, 'OK');
  assert.equal(x.inspect().id, created.entityId);
  assert.equal(x.inspect().status, 'open');
  x.set(due - 1); assert.equal(x.tick().changed, undefined);
  x.set(due); assert.equal(x.tick().changed, true);
  for(let i=0; i<10; i++) assert.equal(x.tick().changed, undefined);
  x.restart(); x.set(due - hour); x.tick(); x.set(due + 1); x.tick();
  assert.equal(x.notes().length, 1);
  assert.equal(x.notes()[0].ref, created.entityId);
  assert.equal(x.app.ownerDelegations().deliveries.length, 1);
  assert.equal(x.inspect().status, 'open');
});

test('LC01 · hiding a card keeps the open transaction; snooze moves only its next delivery', () => {
  const x = fixture(); const id = x.create().entityId;
  x.set(due); x.tick();
  assert.equal(x.run({op:'remove_chat_message',targetId:x.notes()[0].id}).code, 'OK');
  assert.equal(x.inspect().status, 'open');
  const revision=x.inspect().revision;
  const snooze={op:'snooze_delegation',targetId:id,delegationRevision:revision,deliveryAt:due+2*hour};
  assert.equal(x.run(snooze).code, 'OK');
  assert.equal(x.run(snooze).code, 'CONFLICT');
  assert.equal(x.app.ownerDelegations().rules[0].definition.dueAt, due);
  x.restart(); x.set(due + 2*hour - 1); x.tick(); assert.equal(x.notes().length, 1);
  x.set(due + 2*hour); x.tick(); assert.equal(x.notes().length, 2);
  assert.deepEqual(x.notes().map(n=>n.ref), [id,id]);
  assert.equal(x.notes()[0].hidden, true);
});

test('LC01 · explicit early completion writes one fact with separate occurrence and recording time', () => {
  const x = fixture(); const id = x.create().entityId;
  x.set(due - hour);
  const complete={op:'complete_delegation',targetId:id,delegationRevision:x.inspect().revision,occurredAt:due - 2*hour};
  assert.equal(x.run(complete).code, 'OK'); x.restart();
  const committed=x.inspect();
  assert.deepEqual(committed.completion,{occurredAt:due - 2*hour,recordedAt:due - hour});
  assert.equal(x.run(complete).changed, undefined);
  assert.equal(x.run({...complete,occurredAt:due - hour}).code, 'CONFLICT');
  x.set(due); x.tick(); assert.equal(x.notes().length, 0); assert.equal(x.inspect().status, 'completed');
});

test('LC01 · after 30 days offline an expired notice is not sent and the real transaction is still open', () => {
  const x = fixture(); x.create(); x.restart(); x.set(due+30*24*hour);
  assert.equal(x.tick().changed, true);
  assert.equal(x.inspect().notice, 'expired'); assert.equal(x.inspect().status, 'open');
  x.set(due); x.tick(); assert.equal(x.notes().length, 0);
  assert.equal(x.run({op:'complete_delegation',targetId:x.inspect().id,delegationRevision:x.inspect().revision,occurredAt:due-1}).code, 'OK');
});

test('LC01 · a failed write commits neither delivery nor card, retry uses the same identity', () => {
  const x=fixture(); x.create(); x.set(due); x.fail(true);
  assert.equal(x.tick().code, 'STORAGE_ERROR');
  assert.equal(x.inspect().notice, 'scheduled'); assert.deepEqual(x.notes(), []);
  assert.deepEqual(x.app.ownerDelegations().deliveries, []);
  x.restart(); x.fail(false); assert.equal(x.tick().changed, true);
  assert.equal(x.notes().length, 1);
});

test('LC01 · renamed independent scenario uses the exact same profile; values and trusted boundaries are checked', () => {
  const x=fixture();
  for(const bad of [{version:2},{graceMinutes:-1},{dueAt:'2026-12-08'},{roomId:'daily'},{actions:['arbitrary']}, {title:'  '}]) assert.notEqual(x.create({...config,...bad}).code, 'OK');
  const alt = {...config,title:'把借来的镜头交还',roomId:'books',dueAt:due+hour};
  assert.equal(x.create(alt).code, 'OK');
  assert.equal(x.run({op:'refresh_delegations'}).code, 'FORBIDDEN');
  assert.equal(x.app.runAgent('test-agent',{op:'create_delegation',delegation:alt},'test-request').code, 'FORBIDDEN');
  assert.equal(ownerCommand({op:'create_delegation',delegation:alt}), undefined);
  x.set(due+hour); x.tick(); assert.equal(x.notes()[0].text, alt.title); assert.equal(x.notes()[0].room, alt.roomId);
});

test('The planner runner executes another JSON profile against a disposable clock', async () => {
  const {runDelegationConfig} = await import('../scripts/run-life-config.mjs');
  const plan = {...config,title:'归还镜头',roomId:'books',dueAt:due+hour};
  const outcome = runDelegationConfig(plan,{start:due,ticks:[due,due+hour,due+hour]});
  assert.deepEqual(outcome.checks.map(x=>!!x.changed),[false,true,false]);
  assert.deepEqual(outcome.notes.map(x=>[x.text,x.room]),[['归还镜头','books']]);
  assert.throws(()=>runDelegationConfig({...plan,version:2},{start:due,ticks:[due+hour]}),/INVALID_ARGUMENT/);
});

test('Legacy snapshots still load; malformed or future delegation state is not silently discarded', () => {
  const old = freshBook();
  assert.equal(decodeLifeState(JSON.stringify(old)).delegations, undefined);
  const base = storedLife(old);
  const badStates = [null, {version:2,rules:[],occurrences:[],deliveries:[]}, {version:1,rules:[{id:'orphan', definition:config}],occurrences:[],deliveries:[]}];
  for (const delegations of badStates) assert.throws(()=>decodeLifeState(JSON.stringify({...base,delegations})),/委托/);
});

const D = s => Date.parse(s+'+08:00');
const plan = (kind, title, dueAt, extra={}) => ({kind,version:1,title,roomId:'life',dueAt,graceMinutes:720,...extra});
function cmd(x, op, o, extra={}) {return x.run({op,targetId:o.id,delegationRevision:o.revision,...extra});}
function onlyOpen(x) {const xs=x.app.ownerDelegations().occurrences.filter(o=>o.status==='open');assert.equal(xs.length,1);return xs[0];}

test('LC02 · actual local completion schedules the next slot; backfill, revoke, and correct without rewriting deliveries', () => {
  const x=fixture(); x.set(D('2026-12-01T12:00:00'));
  x.create(plan('after_completion','换床单',D('2026-12-15T15:00:00'),{intervalDays:14}));
  x.set(D('2026-12-15T15:00:00'));x.tick();
  const slot=onlyOpen(x);
  assert.equal(cmd(x,'snooze_delegation',slot,{deliveryAt:D('2026-12-15T17:00:00')}).code,'OK');
  assert.equal(onlyOpen(x).dueAt,slot.dueAt);
  x.set(D('2026-12-20T16:00:00'));
  assert.equal(cmd(x,'complete_delegation',onlyOpen(x),{occurredAt:D('2026-12-18T15:00:00'),performerId:'family'}).code,'OK');
  assert.equal(onlyOpen(x).dueAt,D('2027-01-01T15:00:00'));
  assert.equal(x.app.ownerView().traces.length,0);
  const completion=x.app.ownerDelegations().occurrences.find(o=>o.id===slot.id);
  assert.equal(cmd(x,'reopen_delegation',completion).code,'OK');
  assert.equal(onlyOpen(x).id,slot.id);
  x.restart();assert.equal(x.app.ownerDelegations().deliveries.length,1);
  assert.equal(cmd(x,'complete_delegation',onlyOpen(x),{occurredAt:D('2026-12-12T15:00:00')}).code,'OK');
  assert.equal(onlyOpen(x).dueAt,D('2026-12-26T15:00:00'));
  const timer=x.run({op:'start_session',roomId:'life'});x.set(D('2026-12-20T16:15:00'));
  const trace=x.run({op:'finish_session',sessionId:timer.entityId});assert.equal(trace.code,'OK');
  assert.equal(cmd(x,'complete_delegation',onlyOpen(x),{occurredAt:D('2026-12-20T16:15:00'),traceId:trace.entityId}).code,'OK');
  x.restart();assert.equal(x.app.ownerView().traces.length,1);
});

test('LC03 · local month periods are independent; amounts may be missing and catching up never bulk-notifies', () => {
  const x=fixture();x.set(D('2026-12-01T09:00:00'));
  x.create(plan('monthly','信用卡还款',D('2026-12-25T09:00:00'),{monthDay:25,utcOffsetMinutes:480,currency:'CNY',noticeDays:[20,7,1,0]}));
  x.set(D('2026-12-05T09:00:00'));x.tick();const first=onlyOpen(x);assert.equal(first.amountMinor,undefined);
  x.set(D('2026-12-18T09:00:00'));x.tick();assert.equal(x.notes().length,2);
  x.set(D('2027-01-05T09:00:00'));x.tick();x.restart();
  const [dec,jan]=x.app.ownerDelegations().occurrences;
  assert.equal(dec.id,first.id);assert.equal(jan.dueAt,D('2027-01-25T09:00:00'));assert.notEqual(dec.id,jan.id);
  assert.equal(cmd(x,'record_delegation_amount',dec,{amountMinor:30000}).code,'OK');
  const active=()=>x.app.ownerDelegations().occurrences[0];
  assert.equal(cmd(x,'record_delegation_amount',active(),{amountMinor:10000,delegationEntryId:'payment-1',occurredAt:D('2026-12-24T09:00:00')}).code,'OK');
  assert.equal(active().status,'open');assert.equal(active().payments.length,1);
  assert.equal(cmd(x,'complete_delegation',active(),{occurredAt:D('2026-12-25T09:00:00')}).code,'OK');
  assert.equal(onlyOpen(x).id,jan.id);
  const y=fixture();y.set(D('2026-12-01T09:00:00'));y.create(plan('monthly','周期付款',D('2026-12-31T09:00:00'),{monthDay:31,utcOffsetMinutes:480,currency:'CNY',noticeDays:[1,0]}));
  y.set(D('2027-02-28T09:00:00'));y.tick();assert.equal(y.notes().length,1);
  assert.deepEqual(y.app.ownerDelegations().occurrences.map(o=>o.dueAt),['2026-12-31','2027-01-31','2027-02-28'].map(d=>D(d+'T09:00:00')));
});

test('LC04 · unknown creates one later follow-up; responsibility changes the destination not the transaction', () => {
  const x=fixture();x.create(plan('follow_up','等待退款',due,{intervalDays:3}));x.set(due);x.tick();
  const first=onlyOpen(x);assert.equal(cmd(x,'respond_delegation',first,{delegationResponse:'unknown'}).code,'OK');
  assert.equal(cmd(x,'assign_delegation',onlyOpen(x),{destinationId:'books'}).code,'OK');
  x.restart();x.set(due+72*hour);x.tick();assert.deepEqual(x.notes().map(n=>[n.room,n.ref]),[['life',first.id],['books',first.id]]);
  const complete={occurredAt:due+hour};assert.equal(cmd(x,'complete_delegation',onlyOpen(x),complete).code,'OK');
  x.set(due+144*hour);x.tick();assert.equal(x.notes().length,2);
  const y=fixture();y.create(plan('follow_up','等待外部结果',due,{intervalDays:3}));
  assert.equal(cmd(y,'respond_delegation',onlyOpen(y),{delegationResponse:'declined'}).code,'OK');
  y.set(due);y.tick();assert.equal(y.notes().length,0);assert.equal(y.inspect().completion,undefined);
});

test('LC02 · independently confirmed actions can share a single activity fact',()=>{
  const x=fixture(); const earlier=D('2026-12-01T12:00:00');x.set(earlier);
  x.create(plan('after_completion','Task A',D('2026-12-15T15:00:00'),{intervalDays:14}));
  x.create(plan('after_completion','Task B',D('2026-12-15T15:00:00'),{intervalDays:14}));
  x.set(D('2026-12-12T14:45:00'));const started=x.run({op:'start_session',roomId:'life'});const performed=D('2026-12-12T15:00:00');x.set(performed);
  const trace=x.run({op:'finish_session',sessionId:started.entityId}).entityId;
  for(const o of x.app.ownerDelegations().occurrences)assert.equal(cmd(x,'complete_delegation',o,{occurredAt:performed,performerId:'owner',traceId:trace}).code,'OK');
  x.restart();assert.equal(x.app.ownerView().traces.length,1);
  assert.deepEqual(x.app.ownerDelegations().occurrences.filter(o=>o.status==='completed').map(o=>o.completion.traceId),[trace,trace]);
});

test('LC03 · payment retries, scheduled changes and archive preserve period identity and unsettled tail',()=>{
  const x=fixture();x.set(D('2026-12-01T09:00:00'));
  const key=x.create(plan('monthly','Monthly',D('2026-12-25T09:00:00'),{monthDay:25,utcOffsetMinutes:480,currency:'CNY',noticeDays:[20,7,1,0]})).entityId;
  x.set(D('2026-12-05T09:00:00'));x.tick();const dec=x.inspect();
  assert.equal(cmd(x,'record_delegation_amount',dec,{amountMinor:4000}).code,'OK');
  const before=x.inspect(),part={amountMinor:1000,delegationEntryId:'payment',occurredAt:D('2026-12-05T09:00:00')};
  assert.equal(cmd(x,'record_delegation_amount',before,part).code,'OK');
  assert.equal(cmd(x,'record_delegation_amount',before,part).changed,undefined);
  assert.equal(x.inspect().payments.length,1);
  assert.equal(x.run({op:'amend_monthly_delegation',targetId:key,delegationRevision:0,delegationMonthDay:28}).code,'OK');
  x.set(D('2027-01-08T09:00:00'));x.tick();
  assert.deepEqual(x.app.ownerDelegations().occurrences.map(o=>o.dueAt),[D('2026-12-25T09:00:00'),D('2027-01-28T09:00:00')]);
  assert.equal(x.run({op:'archive_monthly_delegation',targetId:key,delegationRevision:1}).code,'OK');
  x.restart();x.set(D('2027-03-08T09:00:00'));x.tick();
  assert.equal(x.app.ownerDelegations().occurrences.length,2);
  assert.equal(x.inspect().status,'open');assert.equal(x.inspect().amountMinor,4000);
});

test('LC04 · expected and confirmed amounts are distinct and stopping follow-up does not book a refund',()=>{
  const x=fixture();x.create(plan('follow_up','Expected funds',due,{intervalDays:3,currency:'CNY',expectedMinor:30000}));
  x.set(due);x.tick();const item=x.inspect();
  assert.equal(cmd(x,'complete_delegation',item,{occurredAt:due}).code,'INVALID_ARGUMENT');
  assert.equal(cmd(x,'complete_delegation',item,{occurredAt:due,amountMinor:29500}).code,'OK');x.restart();
  assert.equal(cmd(x,'complete_delegation',item,{occurredAt:due,amountMinor:29500}).changed,undefined);
  assert.equal(x.inspect().completion.actualMinor,29500);
  assert.equal(x.app.ownerDelegations().rules[0].definition.expectedMinor,30000);
  const y=fixture();y.create(plan('follow_up','Stop',due,{intervalDays:3,currency:'CNY',expectedMinor:30000}));
  assert.equal(cmd(y,'respond_delegation',onlyOpen(y),{delegationResponse:'not_needed'}).code,'OK');y.set(due);y.tick();
  assert.equal(y.inspect().completion,undefined);assert.equal(y.notes().length,0);
});
