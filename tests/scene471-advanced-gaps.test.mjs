import assert from 'node:assert/strict';
import test from 'node:test';
import {LifeApplication} from '../entry/src/main/ets/model/LifeApplication.ts';
import {storedLife} from '../entry/src/main/ets/model/LifeContracts.ts';
import {freshBook} from '../entry/src/main/ets/model/Journal.ts';
import {defaultChat} from '../entry/src/main/ets/model/Chat.ts';
import {decodeLifeState} from '../entry/src/main/ets/model/LifeSnapshot.ts';
import {enginePreset} from '../entry/src/main/ets/model/EnginePresetCatalog.ts';
import {enginePresetView} from '../entry/src/main/ets/model/EnginePresetView.ts';
import {projectEngineAlarms} from '../entry/src/main/ets/model/EnginePresetAlarms.ts';

const MIN=60000, DAY=1440*MIN, D=Date.parse('2026-12-08T00:00:00+08:00'), T=D+7*60*MIN;
const ok=r=>{assert.equal(r.code,'OK',JSON.stringify(r));return r;};
function fixture(){
  let raw=JSON.stringify(storedLife(freshBook())),now=T,seq=0;
  const repo={load:()=>decodeLifeState(raw),save:s=>{raw=JSON.stringify(s);}},rt={now:()=>now,id:()=>`gap-${++seq}`,roll:()=>0.5};
  let app=new LifeApplication(repo,rt);
  const run=c=>app.runOwner(c),engine=()=>app.ownerLifeEngine(),book=()=>app.ownerView();
  const view=id=>enginePresetView(book(),engine(),id,now,run);
  const install=(id,code,overrides={},roomId='life')=>{
    const presetId='scene-'+code,def=enginePreset(presetId);
    const fields=Object.fromEntries(def.setup.filter(f=>f.initial!==undefined).map(f=>[f.key,f.initial]));
    return run({op:'install_engine_preset',enginePreset:{id,presetId,roomId,title:def.title,utcOffsetMinutes:480,fields:{...fields,...overrides}}});
  };
  const rawAct=(id,action,fields={},target)=>run({op:'act_on_engine_preset',enginePreset:{id,action,target,fields,revision:engine().presets.find(p=>p.id===id).revision}});
  const act=(id,action,fields={},target)=>{
    const v=view(id),a=[...v.actions,...v.rows.flatMap(row=>row.actions)].find(a=>a.id===action&&a.targetId===target);
    assert.ok(a,`not offered: ${action} ${target??''}`);return ok(rawAct(id,action,fields,target));
  };
  return {run,engine,book,install,view,act,rawAct,set:t=>{now=t;},tick:t=>{now=t;return ok(app.refreshLifeEngine());},
    reboot:()=>{app=new LifeApplication(repo,rt);},alarms:()=>projectEngineAlarms(book(),engine(),now),snapshot:()=>raw};
}
const days=(r,id)=>r.engine().subjects.filter(t=>t.group===id+':shifts');
const key=(id,day)=>`${id}:shift:${day}`;

test('custom timer and standard session share the seven-day limit, one clock and one explicit finish',()=>{
  const r=fixture(),start=ms=>r.run({op:'start_session',roomId:'life',countdownMs:ms});
  for(const minutes of ['0','1.5','10081'])assert.equal(r.install('bad','LS-172',{minutes}).code,'INVALID_ARGUMENT');
  for(const minutes of [1,1441,10080]){
    const id='p'+minutes;ok(r.install(id,'LS-172',{minutes:String(minutes)}));r.act(id,'a471Start');
    const clock=r.book().clock;assert.equal(clock.countdownMs,minutes*MIN);assert.notEqual(start(MIN).code,'OK');
    if(minutes!==10080){ok(r.run({op:'pause_session',sessionId:clock.id}));ok(r.run({op:'discard_session',sessionId:clock.id,done:true}));}
  }
  const sid=r.book().clock.id;r.set(T+DAY);r.act('p10080','a471PauseTimer',{},sid);r.reboot();r.tick(T+3*DAY);
  assert.equal(ok(r.run({op:'get_active_session'})).session.elapsedMs,DAY);r.act('p10080','a471ResumeTimer',{},sid);
  r.tick(T+9*DAY);assert.match(r.view('p10080').headline,/已到时/);assert.equal(r.book().clock.id,sid);assert.equal(r.book().traces.length,0);
  r.act('p10080','a471EndTimer',{},sid);assert.equal(r.book().clock,null);assert.equal(r.book().traces.length,1);
  assert.equal(r.book().traces[0].spans.reduce((a,s)=>a+s.to-s.from,0),7*DAY);
  for(const ms of [-1,7*DAY+1,1.5])assert.equal(start(ms).code,'INVALID_ARGUMENT');ok(start(7*DAY));
  const chat=defaultChat('');chat.timerMinutes=10080;ok(r.run({op:'create_room',title:'七天',chatConfig:chat}));
  chat.timerMinutes++;assert.notEqual(r.run({op:'create_room',title:'超限',chatConfig:chat}).code,'OK');
});

test('real refresh rolls relative to local midnight and cycle start; a years-long jump does not replay missing months',()=>{
  const r=fixture();ok(r.install('s','LS-080',{sequence:'白班,夜班,休息'}));
  assert.equal(r.view('s').rows.length,8);assert.equal(days(r,'s').length,6);assert.equal(r.rawAct('s','a471ExtendShifts').code,'CONFLICT');
  const initial=days(r,'s').map(t=>t.id),jump=D+1000*DAY;
  r.tick(jump+7*60*MIN);r.reboot();
  const rows=r.view('s').rows;assert.deepEqual(rows.map(r=>r.id),Array.from({length:10},(_,i)=>key('s',jump+(i-2)*DAY)));
  assert.equal(rows[2].label.endsWith('夜班'),true);assert.ok(r.alarms().some(a=>a.at===jump+(22*60-30)*MIN));
  const created=days(r,'s').filter(t=>!initial.includes(t.id));assert.deepEqual(created.map(t=>t.id),rows.filter(row=>row.detail!=='休息日').map(row=>row.id));
  assert.ok(created.every(t=>rows.some(row=>row.id===t.id)));assert.ok(!r.engine().cases.some(c=>initial.includes(c.subjectId)));
  const before=r.snapshot();assert.ok(!r.tick(jump+7*60*MIN).changed);assert.equal(r.snapshot(),before);
  r.tick(jump+(22*60-30)*MIN);const target=key('s',jump),alarm=r.engine().cases.find(c=>c.subjectId===target);
  assert.ok(alarm);assert.equal(r.engine().receipts.filter(x=>x.caseId===alarm.id).length,1);r.act('s','a471ConfirmShift',{},target);
  const n=days(r,'s').length;r.tick(jump+DAY);assert.ok(days(r,'s').length<=n+1);assert.equal(r.engine().cases.find(c=>c.id===alarm.id).status,'completed');
});

test('actual end is not inferred on a night shift; far day override, partial window reads and history survive reboot',()=>{
  const r=fixture();ok(r.install('n','LS-081',{sequence:'夜班,休息',anchorMode:'actualEnd'}));
  const future=D+365*DAY,nearby=days(r,'n').length;assert.equal(r.alarms().length,0);
  // The preceding night ends at 06:00 on this rest day, even far outside the stored pages.
  ok(r.install('w','LS-082',{from:String(future),to:String(future),open:'00:00',close:'23:00'}));
  assert.match(r.view('w').rows[0].detail,/06:00 — .*23:00/);assert.equal(days(r,'n').length,nearby);
  r.act('n','a471OverrideDate',{day:String(future),type:'白班'});assert.equal(days(r,'n').length,nearby+1);
  assert.deepEqual(r.view('w').rows.map(y=>y.detail.slice(11)),['06:00 — 2027-12-08 08:00','17:00 — 2027-12-08 23:00']);
  r.reboot();r.tick(future+6*60*MIN);
  assert.equal(days(r,'n').filter(t=>t.id===key('n',future)).length,1);assert.equal(days(r,'n').find(t=>t.id===key('n',future)).title,'白班');
  const night=key('n',future-DAY);assert.match(r.view('n').rows.find(y=>y.id===night).detail,/22:00 — .*06:00.*等待实际收工/);
  r.act('n','a471ShiftEnd',{at:'now'},night);assert.ok(r.alarms().some(a=>a.at===future+(6*60+30)*MIN));
  r.tick(future+(6*60+30)*MIN);r.act('n','a471ConfirmShift',{},night);r.tick(future+120*DAY);r.reboot();
  assert.match(r.view('n').rows.find(y=>y.id===night).detail,/实际收工.*已确认/);assert.equal(days(r,'n').find(t=>t.id===night).actualAt,future+6*60*MIN);
});

test('future start, all-rest sequences, paused and stopped presets do not fill the intervening dates',()=>{
  const r=fixture(),future=D+350*DAY;ok(r.install('later','LS-081',{start:String(future),sequence:'白班'}));
  ok(r.install('rest','LS-080',{sequence:'休息'}));ok(r.install('paused','LS-080'));ok(r.install('off','LS-081'));
  r.act('paused','scene471Pause');r.act('off','stop');const paused=days(r,'paused').length,off=days(r,'off').length;
  r.tick(future-8*DAY);assert.equal(days(r,'later').length,0);r.tick(future-7*DAY);assert.equal(days(r,'later').length,1);
  r.tick(future+DAY);assert.equal(days(r,'rest').length,0);assert.equal(days(r,'paused').length,paused);assert.equal(days(r,'off').length,off);
  r.act('paused','scene471Resume');assert.ok(days(r,'paused').length>paused);assert.ok(days(r,'paused').length<=paused+10);
  assert.equal(r.engine().observations.length,0);assert.equal(r.book().clock,null);
});
