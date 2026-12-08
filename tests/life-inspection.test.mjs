import assert from 'node:assert/strict';
import test from 'node:test';
import {LifeApplication} from '../entry/src/main/ets/model/LifeApplication.ts';
import {storedLife} from '../entry/src/main/ets/model/LifeContracts.ts';
import {freshBook} from '../entry/src/main/ets/model/Journal.ts';
import {decodeLifeState} from '../entry/src/main/ets/model/LifeSnapshot.ts';

function fixture(){
  let time=Date.parse('2026-12-07T11:00:00+08:00'), seq=0, failing=false;
  let raw=JSON.stringify(storedLife(freshBook()));
  const repo={load:()=>decodeLifeState(raw),save:next=>{if(failing)throw Error('simulated disk failure');raw=JSON.stringify(next);}};
  const runtime={now:()=>time,id:()=>`inspection-fact-${++seq}`,roll:()=>0};
  let app=new LifeApplication(repo,runtime);
  const run=(op,attrs={})=>app.runOwner({op,...attrs});
  const ok=(op,attrs)=>{const reply=run(op,attrs);assert.equal(reply.code,'OK',op);return reply;};
  const field=(id,title,kind,attrs={})=>ok('define_life_inspection_field',{inspectionField:{id,title,kind,...attrs}});
  const subject=(id,title='原味酸奶',group='inspection-object')=>ok('define_life_subject',{engineSubject:{id,title,group,revision:0}});
  const rule=(id,subjectIds,fieldIds)=>ok('define_life_inspection',{inspectionRule:{id,title:id==='food'?'检查食品期限':'原对象核实',roomId:'life',subjectIds,fieldIds}});
  const start=(ruleId,runId)=>run('start_life_inspection',{targetId:ruleId,inspectionRunId:runId});
  const view=id=>ok('read_life_inspection_subject',{targetId:id}).inspectionSubject;
  const confirm=(runId,subjectId,subjectRevision,values,outcome='confirmed')=>run('confirm_life_inspection_item',{
    targetId:runId,inspectionConfirmation:{subjectId,subjectRevision,outcome,values}});
  return {get app(){return app;},run,ok,start,subject,rule,view,field,confirm,
    time:()=>time,advance:ms=>{time+=ms;},restart:()=>{app=new LifeApplication(repo,runtime);},
    fail:flag=>{failing=flag;},raw:()=>raw};
}
const number=(fieldId,n)=>({fieldId,number:n});
const text=(fieldId,v)=>({fieldId,text:v});

test('same-name food batches isolated; multiple fields are one fact linked to original run and owner audit',()=>{
  const x=fixture();x.subject('batch-a');x.subject('batch-b');
  x.field('expiry','标注有效期','date');x.field('count','剩余量','number',{unit:'份',min:0,max:20});
  x.field('decision','处理决定','choice',{choices:['优先使用','丢弃']});
  x.rule('food',['batch-a','batch-b'],['expiry','count','decision']);
  assert.equal(x.start('food','round-1').changed,true);
  assert.equal(x.start('food','round-1').changed,undefined);
  assert.equal(x.start('food','parallel-round').code,'CONFLICT');
  const result=[number('count',2),text('decision','优先使用'),text('expiry','2026-12-15')];
  const reply=x.confirm('round-1','batch-a',0,result);assert.equal(reply.changed,true);
  assert.equal(x.app.ownerLifeEngine().observations.length,0);
  assert.equal(x.app.ownerLifeEngine().inspection.facts.length,1);
  assert.equal(x.view('batch-a').history[0].ruleTitle,'检查食品期限');
  assert.equal(x.view('batch-a').history[0].runId,'round-1');
  assert.equal(x.view('batch-a').history[0].recordedAt,x.time());
  assert.equal(x.view('batch-a').history[0].id,reply.entityId);
  assert.deepEqual(x.view('batch-a').values,[text('expiry','2026-12-15'),number('count',2),text('decision','优先使用')]);
  assert.deepEqual(x.view('batch-b').history,[]);
  const before=x.raw();
  assert.deepEqual(x.confirm('round-1','batch-a',0,result.slice().reverse()),{code:'OK',entityId:reply.entityId});
  assert.equal(x.raw(),before);
  assert.equal(JSON.parse(before).audit.at(-1).actorId,'local-owner');
  assert.equal(JSON.parse(before).audit.at(-1).entityId,reply.entityId);
  assert.equal(JSON.parse(before).audit.at(-1).operation,'confirm_life_inspection_item');
  assert.equal(x.confirm('round-1','batch-a',0,[number('count',3),result[1],result[2]]).code,'CONFLICT');
  x.restart();assert.deepEqual(x.confirm('round-1','batch-a',0,result),{code:'OK',entityId:reply.entityId});
  assert.equal(x.confirm('round-1','batch-b',0,[text('expiry','2026-12-05'),number('count',0),text('decision','丢弃')]).changed,true);
  assert.equal(x.start('food','round-2').changed,true);
  assert.equal(x.confirm('round-2','batch-a',1,[text('expiry','2026-12-15'),number('count',1),text('decision','优先使用')]).changed,true);
  assert.equal(x.view('batch-a').values[1].number,1);
  assert.equal(x.view('batch-a').history[1].values[1].number,2);
});

test('old forms do not overwrite renamed or archived subjects; failed archive does not partially persist',()=>{
  const x=fixture();x.subject('lens-a','定焦镜头');x.subject('lens-b','定焦镜头');
  x.field('location','存放位置','text');x.rule('position',['lens-a','lens-b'],['location']);x.rule('retire',['lens-b'],['location']);
  x.start('position','location-round');x.start('retire','archive-round');
  x.ok('transition_life_subject',{targetId:'lens-a',engineRevision:0,engineChange:{title:'随行镜头'}});
  assert.equal(x.confirm('location-round','lens-a',0,[text('location','旧地址')]).code,'CONFLICT');
  assert.equal(x.view('lens-a').title,'随行镜头');
  assert.equal(x.confirm('location-round','lens-a',1,[text('location','客厅 / 矮柜')]).changed,true);
  x.fail(true);
  assert.equal(x.confirm('archive-round','lens-b',0,[],'archived').code,'STORAGE_ERROR');
  assert.equal(x.view('lens-b').archived,false);
  assert.equal(x.app.ownerLifeEngine().inspection.facts.length,1);
  x.fail(false);
  assert.equal(x.confirm('archive-round','lens-b',0,[],'archived').changed,true);
  assert.equal(x.confirm('location-round','lens-b',0,[text('location','不能写回')]).code,'CONFLICT');
  assert.equal(x.view('lens-b').archived,true);
  assert.deepEqual(x.view('lens-b').values,[]);
  assert.equal(x.view('lens-b').history[0].outcome,'archived');
  assert.equal(x.app.ownerLifeEngine().inspection.facts.length,2);
  assert.equal(x.run('close_life_inspection',{targetId:'location-round'}).changed,true);
  assert.equal(x.run('close_life_inspection',{targetId:'location-round'}).changed,undefined);
  x.restart();
  assert.equal(x.start('position','next-location-round').changed,true);
  assert.deepEqual(x.app.ownerLifeEngine().inspection.runs.at(-1).subjectIds,['lens-a']);
  assert.equal(x.view('lens-a').values[0].text,'客厅 / 矮柜');
});

test('field/date/range/scope are validated before committing; one run does not archive preset objects',()=>{
  const x=fixture();x.subject('a');x.subject('b');x.subject('existing','已有预设对象','pantry');
  x.field('expiry','日期','date');x.field('count','数量','number',{unit:'份',min:0});
  x.rule('food',['a','existing'],['expiry','count']);x.start('food','run');
  const bad=[
    [text('expiry','2026-02-29'),number('count',1)],
    [text('expiry','2026-12-31'),number('count',-1)],
    [text('expiry','2026-12-31'),number('count','1')],
    [text('expiry','2026-12-31'),number('count',Infinity)],
    [text('expiry','2026-12-31')],
    [text('expiry','2026-12-31'),text('expiry','2026-12-30')],
  ];
  const before=x.raw();
  for(const v of bad)assert.equal(x.confirm('run','a',0,v).code,'INVALID_ARGUMENT');
  const valid=[text('expiry','2026-12-31'),number('count',0)];
  assert.equal(x.confirm('run','b',0,valid).code,'NOT_FOUND');
  assert.equal(x.confirm('run','existing',0,[],'archived').code,'FORBIDDEN');
  assert.equal(x.raw(),before);
  assert.equal(x.run('close_life_inspection',{targetId:'run'}).changed,true);
  assert.equal(x.confirm('run','a',0,valid).code,'CONFLICT');
  assert.deepEqual(x.view('a').history,[]);
  assert.equal(x.run('define_life_inspection',{inspectionRule:{id:'bad',title:'不正确的引用',roomId:'life',subjectIds:['a'],fieldIds:['missing']}}).code,'NOT_FOUND');
});

test('external scopes still cannot read/write; decoder rejects duplicate and broken references',()=>{
  const x=fixture();x.subject('a');x.field('health','状态','text');x.rule('check',['a'],['health']);x.start('check','run');
  const read={op:'read_life_inspection_subject',targetId:'a'};
  const submit={op:'confirm_life_inspection_item',targetId:'run',inspectionConfirmation:{subjectId:'a',subjectRevision:0,outcome:'confirmed',values:[text('health','完好')]}};
  assert.equal(x.app.runAgent('outside',read,'external-1').code,'FORBIDDEN');
  assert.equal(x.app.runAgent('outside',submit,'external-2').code,'FORBIDDEN');
  assert.equal(x.app.runPhoneWorkbench('harmony:lan:demo',submit,'retry-1','a'.repeat(64)).code,'FORBIDDEN');
  assert.equal(x.app.runOwnerClient('web:demo',read,'retry-1','a'.repeat(64)).code,'FORBIDDEN');
  assert.equal(x.app.runOwner(submit).changed,true);
  const state=JSON.parse(x.raw());assert.doesNotThrow(()=>decodeLifeState(x.raw()));
  const fact=state.lifeEngine.inspection.facts[0];
  state.lifeEngine.inspection.facts.push({...fact,id:'forged-second'});
  assert.throws(()=>decodeLifeState(JSON.stringify(state)),/Invalid inspection fact reference/);
  state.lifeEngine.inspection.facts.pop();state.lifeEngine.inspection.runs[0].ruleId='missing';
  assert.throws(()=>decodeLifeState(JSON.stringify(state)),/Invalid inspection run scope/);
});
