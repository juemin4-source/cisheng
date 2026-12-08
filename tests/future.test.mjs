import test from 'node:test';
import assert from 'node:assert/strict';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { decodeLifeState } from '../entry/src/main/ets/model/LifeSnapshot.ts';
import { futureState } from '../entry/src/main/ets/model/Future.ts';
import { dateKey, freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { futureScenario, futureView, factTotals } from '../desktop/future-web.mjs';
import { ownerCommand } from '../desktop/web-notebook.mjs';

const DAY=86400000;
function fixture(initial=storedLife(freshBook())){
  let at=new Date(2026,11,4,11).getTime(), i=0, disk=initial;
  const repo={load:()=>decodeLifeState(JSON.stringify(disk)),save:b=>{disk=structuredClone(b);}};
  const rt={now:()=>at,id:()=>`f-${++i}`,roll:()=>0};let app=new LifeApplication(repo,rt);
  const run=(op,fields={},code='OK')=>{const reply=app.runOwner({op,...fields});assert.equal(reply.code,code,op);return reply.entityId;};
  const book=()=>app.ownerView(), view=()=>futureView(book(),at), t=id=>view().topics.find(x=>x.id===id);
  const bind=(id,fields={})=>run('bind_observation_source',{targetId:id,roomId:'life',title:'随手记录',mode:'new',mergeSources:false,...fields});
  const record=(id,fields={},code='OK')=>run('record_observation',{targetId:id,sourceId:t(id).bindingId,...fields},code);
  const answer=(id,observationValues,state='answered',code='OK')=>run('save_observation_answer',{targetId:id,state,observationValues},code);
  return {run,book,view,t,bind,record,answer,at:()=>at,advance:d=>{at+=d;},restart:()=>{app=new LifeApplication(repo,rt);},app:()=>app,disk:()=>structuredClone(disk)};
}

test('future catalog, optional observations, fixed horizon, historical snapshot and read-only scenario',()=>{
  const x=fixture();assert.equal(x.view().topics.length,36);assert.equal(x.view().mainId,'');assert.equal(x.view().calendars.length,0);
  const id=x.answer('books',{years:5,period:'年',rate:20});const before=x.disk();
  assert.equal(x.t('books').current.value,100);assert.equal(x.t('books').current.endDay,'2031-12-04');
  assert.equal(futureScenario(x.book(),{topicId:'books',values:{years:5,period:'年',rate:30}},x.at()).value,150);assert.deepEqual(x.disk(),before);
  x.advance(366*DAY);x.restart();assert(x.t('books').current.value<81);assert.equal(x.t('books').current.endDay,'2031-12-04');assert.equal(x.t('books').history[0].estimate.value,100);
  x.answer('books',{years:8},'unknown');assert.equal(x.t('books').currentAnswer,id);assert.equal(x.t('books').history[0].values.years,8);
  x.answer('books',{},'withdrawn');assert.equal(x.t('books').current,undefined);assert.equal(x.t('books').history.length,3);
  const custom=x.run('create_observation',{title:'回到海边',mode:'open'});x.run('manage_observation',{targetId:custom,state:'main'});assert.equal(x.view().mainId,custom);
  x.run('manage_observation',{targetId:custom,state:'archive'});assert.equal(x.view().mainId,'');assert.equal(x.t(custom).archived,true);
});

test('only choosing a main figure moves its home card; clearing it keeps the preference',()=>{
  const x=fixture();assert.equal(x.view().hasSelectedMain,false);
  x.answer('life',{birth:'2000-02-29',age:80});x.run('add_observations',{ids:['books','walk']});
  x.run('manage_observation',{targetId:'walk',state:'archive'});
  x.run('manage_observation',{targetId:'walk',state:'main'},'CONFLICT');
  assert.equal(x.view().hasSelectedMain,false);
  x.run('manage_observation',{targetId:'books',state:'main'});x.restart();
  assert.equal(x.view().mainId,'books');assert.equal(x.view().hasSelectedMain,true);
  x.run('manage_observation',{targetId:'life',state:'main'});
  assert.equal(x.view().mainId,'life');assert.equal(x.view().hasSelectedMain,true);
  x.run('manage_observation',{targetId:'life',state:'unmain'});x.restart();
  assert.equal(x.view().mainId,'');assert.equal(x.view().hasSelectedMain,true);
});

test('legacy active main figures count as selected and stay selected after clearing or archiving',()=>{
  for(const action of ['unmain','archive']){
    const book=freshBook();book.future={...futureState(book),mainId:'books',observations:[{topicId:'books',archived:false,pinned:false}]};
    const x=fixture(storedLife(book));assert.equal(x.view().hasSelectedMain,true);
    x.run('manage_observation',{targetId:'books',state:action});x.restart();
    assert.equal(x.view().mainId,'');assert.equal(x.view().hasSelectedMain,true);
  }
});

test('invalid physical assumptions do not save; date math and old answers stay independent',()=>{
  const x=fixture();x.run('submit_future_answer',{answerFields:[27,90,20,3,2,20,15],text:'旧快照'});assert.equal(x.t('life').current,undefined);
  x.answer('life',{birth:'2000-02-29',age:71});assert.equal(x.t('life').current.endDay,'2071-02-28');
  x.answer('seasons',{calendar:'生日'});const old=x.t('seasons').current.endDay;
  x.answer('life',{birth:'2000-02-29',age:80});assert.equal(x.t('seasons').current.endDay,old);assert.equal(x.view().calendars.length,5);
  x.answer('create',{years:2,period:'日',rate:25},'answered','INVALID_ARGUMENT');
  x.answer('mom',{years:5,period:'周',rate:3,days:3},'answered','INVALID_ARGUMENT');
  x.answer('mom',{years:5,period:'年',rate:3,days:2,pastYears:5,pastDays:20});assert.equal(x.t('mom').current.exposureDays,30);assert.equal(x.t('mom').current.pastDays,100);
});

test('special days come from the current life answer, not a profile or a separate seasons answer',()=>{
  const x=fixture();
  x.run('save_observation_birth',{diaryDay:'2000-05-12'});
  assert.equal(x.view().calendars.length,0);
  x.answer('life',{birth:'2000-05-12',age:85});
  const before=x.disk();
  const days=x.view().calendars;
  assert.deepEqual(days.map(d=>d.calendar),['夏天','星期六','星期日','生日','元旦']);
  assert(days.every(d=>Number.isInteger(d.value)&&d.value>0&&d.endDay==='2085-05-12'));
  assert.deepEqual(x.disk(),before);
  x.answer('seasons',{calendar:'夏天'});
  x.answer('life',{},'withdrawn');
  assert.equal(x.view().calendars.length,0);
  assert.equal(x.t('seasons').current.summary,'夏天');
});

test('binding and drawered time use real facts; switching, merging, undo and unbinding preserve history',()=>{
  const x=fixture();const first=x.bind('cities',{title:'城市一'});
  x.record('cities',{title:''},'INVALID_ARGUMENT');
  const a=x.record('cities',{title:'Shanghai',text:'旧记录'});assert.equal(x.book().notes.find(n=>n.id===a).kind,'count');
  x.advance(DAY);x.bind('cities',{title:'城市二',mergeSources:true,text:'旅行聊天',roomId:''});
  x.record('cities',{title:'shanghai'});x.record('cities',{title:'Suzhou'});assert.equal(x.t('cities').scope.length,2);
  assert.deepEqual(factTotals('unique',x.view().facts),{value:2,count:3,days:undefined});
  x.run('undo_observation_record',{sourceId:first,targetId:x.view().facts.find(f=>f.noteId===a).id});
  assert.equal(factTotals('unique',x.view().facts).count,2);
  x.advance(DAY);const newer=x.t('cities').bindingId;
  x.bind('cities',{mode:'existing',title:'',destinationId:x.view().sources.find(s=>s.id===first).counterId});assert.deepEqual(x.t('cities').scope,[first]);
  x.record('cities',{title:'旧工具',sourceId:newer},'NOT_FOUND');
  x.run('unbind_observation_source',{targetId:'cities'});assert.equal(x.t('cities').scope.length,0);assert.equal(x.view().facts.length,3);assert.equal(x.t('cities').bindings.length,4);
  const source=x.bind('create',{title:'写稿'}), drawerId=x.view().sources.find(s=>s.id===source).drawerId;
  const clock=x.run('start_session',{roomId:'life',drawerId,title:'实时写稿'});x.run('start_session',{roomId:'life'},'CONFLICT');x.advance(7200000);x.run('finish_session',{sessionId:clock});
  const note=x.record('create',{capacity:3600000,openedAt:x.at()-3600000,diaryDay:dateKey(x.at()),title:'补记',text:'完成开头'});
  assert.equal(factTotals('time',x.view().facts.filter(f=>f.sourceId===source)).value,3);
  const trace=x.view().facts.find(f=>f.noteId===note);x.run('undo_observation_record',{targetId:trace.id,sourceId:source});
  x.run('confirm_trace',{targetId:trace.id},'NOT_FOUND');assert.equal(x.view().facts.find(f=>f.id===trace.id).voided,true);
});

test('observation invitations are opt-in and budgeted, can be attributed without becoming diary material, and stay off Agent',()=>{
  const x=fixture();const source=x.bind('books');
  x.run('set_observation_invites',{targetId:'books',roomId:'work',recordInvite:true,repeatInvite:false,days:180});x.advance(8*DAY);
  assert(!x.app().refreshObservationInvites().changed);x.run('set_observation_invite_budget',{done:true});
  const card=x.app().refreshObservationInvites().entityId;assert(card);assert.equal(x.book().notes[0].room,'work');
  assert(!x.app().refreshObservationInvites().changed);assert.equal(x.app().ownerSearchNotes('经历').length,0);
  const record=x.record('books',{title:'真实的书',destinationId:card,roomId:'work'});const note=x.book().notes.find(n=>n.id===record);
  assert.equal(note.room,'work');assert.equal(note.replyTo,card);assert.equal(x.view().facts[0].sourceId,source);
  assert.equal(x.app().runOwner({op:'refresh_observation_invites'}).code,'FORBIDDEN');assert.equal(x.app().runAgent('any',{op:'record_observation'},'run').code,'FORBIDDEN');
  assert.equal(ownerCommand({op:'refresh_observation_invites'}),undefined);assert.equal(ownerCommand({op:'save_observation_answer',targetId:'books',observationValues:{note:{}}}),undefined);
  const ids=['coffee','walk','sport'];x.answer(ids[0],{years:10,period:'年',rate:10});x.answer(ids[1],{years:10,period:'年',rate:10});x.advance(180*DAY);
  for(const targetId of ids.slice(0,2))x.run('set_observation_invites',{targetId,roomId:'life',recordInvite:false,repeatInvite:true,days:180});
  x.answer(ids[2],{years:1,period:'月',rate:3});x.run('set_observation_invites',{targetId:ids[2],roomId:'life',recordInvite:false,repeatInvite:true,days:180});
  assert(x.app().refreshObservationInvites().changed);x.advance(8*DAY);assert(x.app().refreshObservationInvites().changed);x.advance(8*DAY);assert(!x.app().refreshObservationInvites().changed);
});

test('catalog batch and draft are opt-in; editing a count updates the original record without duplicating it',()=>{
  const x=fixture();x.run('add_observations',{ids:['walk','books','no-such-observation']},'INVALID_ARGUMENT');assert.equal(x.t('walk').active,false);
  x.run('add_observations',{ids:['walk','books']});assert.equal(x.t('walk').active,true);assert.equal(x.view().sources.length,0);
  x.run('save_observation_draft',{targetId:'books',days:1,observationValues:{years:5}});x.restart();assert.equal(x.view().drafts[0].step,1);assert.equal(x.t('books').history.length,0);
  x.answer('books',{years:5,rate:5,period:'年'});assert.equal(x.view().drafts.length,0);
  x.run('save_observation_birth',{diaryDay:'2005-06-10'});assert.equal(x.view().birth,'2005-06-10');assert.equal(x.t('life').current,undefined);
  const src=x.bind('books');const note=x.record('books',{title:'旧标题',text:'笔记'}), fact=x.view().facts.find(f=>f.noteId===note);
  x.run('edit_observation_record',{targetId:fact.id,sourceId:src,title:'新标题',text:'后补',diaryDay:'2026-12-03'});
  assert.equal(x.view().facts.length,1);assert.equal(x.view().facts[0].name,'新标题');assert.equal(x.book().notes.find(n=>n.id===note).text,'新标题 +1 本');assert.equal(x.t('books').history[0].estimate.value,25);
  const timer=x.run('start_session',{roomId:'life'});x.run('discard_session',{sessionId:timer,done:true},'CONFLICT');x.run('pause_session',{sessionId:timer});x.run('discard_session',{sessionId:timer,done:true});assert.equal(x.book().traces.length,0);
});


test('binding sets the optional record invitation without changing global or repeat settings',()=>{
  const x=fixture();
  const bind=x.bind('books',{recordInvite:true});
  assert.equal(x.t('books').bindingId,bind);
  assert.equal(x.view().invitations,false);
  assert.deepEqual(x.view().rules.map(({roomId,record,repeat,days})=>({roomId,record,repeat,days})),[{roomId:'life',record:true,repeat:false,days:180}]);
  x.run('set_observation_invites',{targetId:'books',roomId:'life',recordInvite:true,repeatInvite:true,days:365});
  const newSource=x.bind('books',{title:'读书迁移验收',roomId:'',text:'新聊天',recordInvite:false});
  assert.notEqual(newSource,bind);
  assert.deepEqual(x.view().rules.map(({roomId,record,repeat,days})=>({roomId,record,repeat,days})),[{roomId:'life',record:false,repeat:true,days:365}]);
  assert.equal(x.t('books').bindings.length,2);
  const command={op:'bind_observation_source',targetId:'books',mode:'new',roomId:'life',title:'记录',recordInvite:true};
  assert.deepEqual(ownerCommand(command),command);
  assert.equal(ownerCommand({...command,recordInvite:'true'}),undefined);
});

test('an unavailable time tool does not send a record invitation',()=>{
  const x=fixture(); const tool=x.bind('create',{recordInvite:true});
  const drawer=x.view().sources.find(s=>s.id===tool).drawerId;
  x.run('set_observation_invite_budget',{done:true}); x.advance(8*DAY);
  x.run('archive_want_drawer',{targetId:drawer,done:true});
  assert.equal(x.view().sources.find(s=>s.id===tool).recordable,false);
  assert.equal(!!x.app().refreshObservationInvites().changed,false);
  x.run('archive_want_drawer',{targetId:drawer,done:false});
  assert.equal(x.app().refreshObservationInvites().changed,true);
});

test('timing from an invitation replies in its chat while counting one source trace',()=>{
  const x=fixture(); const source=x.bind('create',{title:'创作计时'});
  const drawer=x.view().sources.find(s=>s.id===source).drawerId;
  x.run('set_observation_invites',{targetId:'create',roomId:'work',recordInvite:true,repeatInvite:false,days:180});
  x.run('set_observation_invite_budget',{done:true});x.advance(8*DAY);
  const card=x.app().refreshObservationInvites().entityId; assert(card);
  x.run('start_session',{roomId:'life',drawerId:drawer,sourceId:card},'INVALID_ARGUMENT');
  const sessionId=x.run('start_session',{roomId:'work',drawerId:drawer,sourceId:card}); x.advance(3600000);
  const trace=x.run('finish_session',{sessionId,text:'完成一节'});
  const note=x.book().notes.find(n=>n.ref===trace && n.kind==='trace');
  assert.equal(note.room,'work'); assert.equal(note.replyTo,card);
  assert.deepEqual(x.view().facts.map(f=>[f.id,f.sourceId,f.amount,f.canEdit]),[[trace,source,1,false]]);
});
