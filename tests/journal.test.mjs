import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshBook, copyBook, record, begin, pause, resume, finish, elapsed, invested,
  dateKey, periodStart, midnightLeft, validBudget, weekBudget, orderedRooms, markLifeIntro, diaryOn, diaryWriteTime, budgetOverage } from '../entry/src/main/ets/model/Journal.ts';

const at = (day, hour=0, minute=0) => new Date(2026, 11, day, hour, minute).getTime();
const minute = 60000;
test('first run contains spaces, not invented personal history', () => {
  const b=freshBook(); assert.equal(b.rooms.length,7); assert.equal(b.rooms[0].id,'life');
  for(const k of ['notes','traces','tasks','answers','budgets'])assert.deepEqual(b[k],[]);
  assert.equal(b.drawers[0].id,'u'); assert.equal(b.clock,null);
});
test('capture validates destination and blank input, and orders the most recent non-pinned room',()=>{
  const b=freshBook(); assert.equal(record(b,'absent','hello',1),false); assert.equal(record(b,'books','  ',1),false);
  record(b,'work','  一件事  ',at(4)); record(b,'sport','散步',at(5));
  assert.equal(b.notes[0].text,'一件事'); assert.deepEqual(orderedRooms(b).map(r=>r.id).slice(0,3),['life','sport','work']);
});
test('diary is an upsert per local day, other chat messages are not',()=>{
  const b=freshBook(); record(b,'daily','早上',at(3,8)); const id=b.notes[0].id;
  record(b,'daily','晚安',at(3,23)); record(b,'daily','隔天',at(4));
  assert.deepEqual(b.notes.map(n=>n.text),['晚安','隔天']);assert.equal(b.notes[0].id,id);
  record(b,'life','第一条',at(4,9));record(b,'life','第二条',at(4,9));assert.equal(b.notes.length,4);
});
test('a second timer cannot replace a running or paused timer',()=>{
  const b=freshBook();assert.equal(begin(b,'missing','life',at(4)),false);
  assert.equal(begin(b,'','life',at(4)),true);assert.equal(begin(b,'','books',at(4,1)),false);
  pause(b,at(4,1));assert.equal(begin(b,'','books',at(4,2)),false);assert.equal(b.clock.room,'life');
});
test('pause intervals survive relaunch and are not charged to adjacent days',()=>{
  const b=freshBook(); begin(b,'','life',at(3,23,55));pause(b,at(3,23,58));
  const relaunched=copyBook(b); assert.equal(elapsed(relaunched.clock,at(4,7)),3*minute);
  resume(relaunched,at(4,8));finish(relaunched,at(4,8,10),'');
  assert.equal(invested(relaunched,at(3),at(4)),3*minute);assert.equal(invested(relaunched,at(4),at(5)),10*minute);
  assert.equal(relaunched.clock,null); assert.equal(relaunched.notes[0].kind,'trace');
});
test('an uninterrupted cross-midnight span is split at actual local midnight',()=>{
  const b=freshBook();begin(b,'','life',at(3,23,55));finish(b,at(4,0,15),'');
  assert.equal(invested(b,at(3),at(4)),5*minute);assert.equal(invested(b,at(4),at(5)),15*minute);
});
test('finishing work is not completing a task; a bookmark stays with its own task ID',()=>{
  const b=freshBook();b.tasks.push({id:'t',title:'练琴',drawer:'ideas',done:false,bookmark:''});
  begin(b,'t','life',at(4,8));finish(b,at(4,9),'下一小节');assert.equal(b.tasks[0].done,false);
  assert.equal(b.tasks[0].bookmark,'下一小节');assert.equal(b.traces[0].task,'t');assert.equal(invested(b,at(4),at(5),'ideas'),60*minute);
  assert.equal(begin(b,'t','life',at(4,10)),true);
});
test('an unusually long session preserves raw intervals but is not counted automatically',()=>{
  const b=freshBook();begin(b,'','life',at(4));finish(b,at(4,9),'');
  assert.equal(b.traces[0].confirmed,false);assert.equal(b.traces[0].spans.length,1);assert.equal(invested(b,at(4),at(5)),0);
  b.traces[0].confirmed=true;assert.equal(invested(b,at(4),at(5)),9*60*minute);
});
test('planning is weekly with a Monday boundary; allocations cannot exceed capacity',()=>{
  assert.equal(dateKey(periodStart('本周',at(6,22))),'2026-11-30');assert.equal(dateKey(periodStart('本周',at(7))),'2026-12-07');
  const b=freshBook();b.budgets.push({week:'2026-11-30',capacity:10,allocations:[1,2]});assert.equal(weekBudget(b,at(6)).capacity,10);assert.equal(weekBudget(b,at(7)),undefined);
  assert.equal(validBudget(40,[10,20,8]),true);for(const [c,a] of [[0,[]],[169,[]],[5,[6]],[5,[-1]],[NaN,[]],[10,[Infinity]]])assert.equal(validBudget(c,a),false);
  assert.equal(midnightLeft(at(4,23,59)),minute);
});

// A reading horizon is independent of life expectancy. Older saved answers
// (before this field was introduced) keep their original calculation.
test('reading projections use the saved horizon, not the current date', async()=>{
  const { readingTotal }=await import('../entry/src/main/ets/model/Journal.ts');
  const a={id:'a',at:0,age:30,horizon:80,years:20,visits:3,books:10,wish:''};
  assert.equal(readingTotal(a),500);assert.equal(readingTotal({...a,readYears:25}),250);assert.equal(readingTotal({...a,readYears:0}),0);
});


test('first life greeting is persisted once without creating a journal entry',()=>{
  const b=freshBook(); assert.equal(markLifeIntro(b),true); assert.deepEqual(b.notes,[]);
  assert.equal(markLifeIntro(copyBook(b)),false);
  const existing=freshBook(); record(existing,'life','旧记录',at(3));
  assert.equal(markLifeIntro(existing),false); assert.equal(existing.notes.length,1);
});

test('an open diary stays on its printed day, including after midnight',()=>{
  const b=freshBook(); const open=at(3,23,55);
  record(b,'daily','旧稿',open); record(b,'daily','另一页',at(4,0,1));
  assert.equal(diaryWriteTime(open,at(3,23,59)),at(3,23,59));
  record(b,'daily','接着写',diaryWriteTime(open,at(4,0,5)));
  assert.equal(diaryOn(b,open).text,'接着写'); assert.equal(diaryOn(b,at(4)).text,'另一页');
});

test('a timer started from the diary cannot write over the diary',()=>{
  const b=freshBook(); record(b,'daily','自己的日记',at(4,7));
  assert.equal(record(b,'daily','时迹',at(4,8),'trace','trace-1'),false);
  assert.equal(finish(b,at(4,9),''),undefined);
  begin(b,'','daily',at(4,8)); const trace=finish(b,at(4,17),'');
  assert.equal(trace.confirmed,false); assert.equal(diaryOn(b,at(4)).text,'自己的日记');
  const receipt=b.notes.find(n=>n.ref===trace.id);
  assert.equal(receipt.room,'life'); assert.match(receipt.text,/待核对/);
});

test('budget feedback separates invalid inputs from an excess and tolerates arithmetic noise',()=>{
  assert.equal(budgetOverage(12,[5,9]),2);
  assert.equal(budgetOverage(0,[5,9]),undefined);
  assert.equal(budgetOverage(12,[5,-1]),undefined);
  assert.equal(budgetOverage(0.3,[0.1,0.2]),0);
});
