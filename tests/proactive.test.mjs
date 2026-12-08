import test from 'node:test';
import assert from 'node:assert/strict';
import { freshBook, copyBook, markLifeIntro } from '../entry/src/main/ets/model/Journal.ts';
import { defaultProactive, dueGreeting, greetingBannerId, greetingTime, parseGreetingTime, proactiveSettingsError, readProactive, unreadProactive } from '../entry/src/main/ets/model/Proactive.ts';

const at=(day,hour,minute=0)=>new Date(2026,11,day,hour,minute).getTime();
function opted() {
  const b=freshBook(); b.proactive=defaultProactive();
  b.proactive.morning.enabled=true; b.proactive.evening.enabled=true; return b;
}
function deliver(b,time,reading=false,roll=0) {
  const n=dueGreeting(b,time,reading,roll);
  if(n)b.notes.push(n);
  return n;
}

test('older books and new defaults deliver nothing without explicit opt-in',()=>{
  const b=freshBook(); assert.equal(dueGreeting(b,at(4,8),false),undefined);
  b.proactive=defaultProactive(); assert.equal(dueGreeting(b,at(4,8),false),undefined);
  b.proactive.evening.enabled=true;
  assert.equal(dueGreeting(b,at(4,8),false),undefined);
  assert.equal(dueGreeting(b,at(4,21),false,0)?.ref,'S007_01');
});
test('local windows include the start, exclude the end, and do not backfill',()=>{
  const b=opted();
  assert.equal(dueGreeting(b,at(4,6,59),false),undefined);
  assert.equal(dueGreeting(b,at(4,7),false,0)?.ref,'S001_01');
  assert.equal(dueGreeting(b,at(4,10),false),undefined);
  assert.equal(deliver(b,at(4,21))?.ref,'S007_01');
  assert.equal(dueGreeting(b,at(4,23,30),false),undefined);
  assert.equal(dueGreeting(b,at(5,0),false),undefined);
  b.proactive.morning={enabled:true,start:690,end:720};
  assert.equal(dueGreeting(b,at(5,11,30),false,0)?.ref,'S001_01');
});
test('delivery identity is persisted by type and local date across reload and rescheduling',()=>{
  const b=opted(); const first=deliver(b,at(4,8)); assert.equal(first.kind,'proactive');
  const restored=copyBook(b);
  assert.equal(dueGreeting(restored,at(4,8,1),false),undefined);
  restored.proactive.morning.enabled=false;
  assert.equal(dueGreeting(restored,at(4,8,2),false),undefined);
  restored.proactive.morning={enabled:true,start:480,end:600};
  assert.equal(dueGreeting(restored,at(4,9),false),undefined);
  const evening=deliver(restored,at(4,22)); assert.notEqual(evening.id,first.id);
  assert.notEqual(dueGreeting(restored,at(5,8),false,0)?.id,first.id);
});
test('only eligible lines participate in weighting, with no unsafe cooldown fallback',()=>{
  const b=opted();
  assert.equal(dueGreeting(b,at(1,8),false,0)?.ref,'S001_01');
  assert.equal(dueGreeting(b,at(1,8),false,0.999)?.ref,'S001_07');
  assert.deepEqual([1,2,3,4,5].map(d=>deliver(b,at(d,22))?.ref),['S007_01','S007_03','S007_04','S007_01','S007_06']);
  assert.equal(dueGreeting(b,at(6,22),false,0),undefined);
});
test('incoming messages are separate from user activity and unread status persists',()=>{
  const b=opted(); deliver(b,at(4,8)); deliver(b,at(4,22),true);
  assert.equal(unreadProactive(b),1);
  assert.equal(markLifeIntro(b),true);
  const restored=copyBook(b);
  assert.equal(unreadProactive(restored),1);
  assert.equal(readProactive(restored),true); assert.equal(unreadProactive(restored),0);
  assert.equal(readProactive(restored),false);
  assert.equal(restored.notes.length,2);
});
test('greeting settings reject invalid time order and overlapping enabled windows',()=>{
  for(const [raw,min] of [['07:00',420],['7:00',420],['23:59',1439],['24:00',1440],['24:01',-1],['09:60',-1],['',-1]])assert.equal(parseGreetingTime(raw),min);
  assert.equal(greetingTime(1440),'24:00');
  const b=opted(); assert.equal(proactiveSettingsError(b.proactive),'');
  b.proactive.evening.start=550; assert.match(proactiveSettingsError(b.proactive),/重叠/);
  b.proactive.evening.enabled=false; assert.equal(proactiveSettingsError(b.proactive),'');
  b.proactive.morning.end=60; assert.match(proactiveSettingsError(b.proactive),/结束要晚于开始/);
});


test('system notifications are a separate opt-in limited to genuine greeting deliveries',()=>{
  const b=opted();
  const morning=deliver(b,at(4,8)); const evening=deliver(b,at(4,22));
  assert.equal(greetingBannerId(b.proactive,morning),undefined);
  delete b.proactive.notifications;
  assert.equal(greetingBannerId(b.proactive,morning),undefined);
  b.proactive.notifications=true;
  const morningId=greetingBannerId(b.proactive,morning); const eveningId=greetingBannerId(b.proactive,evening);
  assert.ok(morningId>=1000); assert.equal(eveningId,morningId+1);
  assert.equal(greetingBannerId(copyBook(b).proactive,morning),morningId);
  assert.notEqual(greetingBannerId(b.proactive,deliver(b,at(5,8))),morningId);
  assert.equal(greetingBannerId(b.proactive,{...morning,kind:'text'}),undefined);
  assert.equal(greetingBannerId(b.proactive,{...morning,room:'daily'}),undefined);
  assert.equal(greetingBannerId(b.proactive,{...morning,id:'proactive:r01::morning'}),undefined);
});
