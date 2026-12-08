import {projectEngineAlarms} from '../entry/src/main/ets/model/EnginePresetAlarms.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import {LifeApplication} from '../entry/src/main/ets/model/LifeApplication.ts';
import {storedLife} from '../entry/src/main/ets/model/LifeContracts.ts';
import {freshBook} from '../entry/src/main/ets/model/Journal.ts';
import {decodeLifeState} from '../entry/src/main/ets/model/LifeSnapshot.ts';
import {enginePreset} from '../entry/src/main/ets/model/EnginePresetCatalog.ts';
import {enginePresetView} from '../entry/src/main/ets/model/EnginePresetView.ts';
import {SCENES_471} from '../entry/src/main/ets/model/Scene471Catalog.ts';
import {scene471PresetId} from '../entry/src/main/ets/model/Scene471Routing.ts';
import {recordsHasPendingOrders} from '../entry/src/main/ets/model/SceneRecords471.ts';

const start=Date.parse('2026-12-08T10:00:00+08:00'),day=86400000;
function rig(){
  let now=start,seq=0,raw=JSON.stringify(storedLife(freshBook()));
  const repo={load:()=>decodeLifeState(raw),save:s=>{raw=JSON.stringify(s);}};
  const rt={now:()=>now,id:()=>`r${++seq}`,roll:()=>0,mailImageExists:id=>id==='user-photo'};
  let app=new LifeApplication(repo,rt);const e=()=>app.ownerLifeEngine(),run=c=>app.runOwner(c),p=id=>e().presets?.find(t=>t.id===id);
  const ok=c=>{const r=run(c);assert.equal(r.code,'OK',JSON.stringify(c));return r;};
  const view=id=>enginePresetView(app.ownerView(),e(),id,now,run),actions=id=>{const v=view(id);return [...v.actions,...v.rows.flatMap(r=>r.actions)];};
  const install=(presetId,values={},id='p',roomId='life',sourceSceneId)=>{const def=enginePreset(presetId),fields=Object.fromEntries(def.setup.filter(f=>f.initial!==undefined).map(f=>[f.key,f.initial]));return ok({op:'install_engine_preset',enginePreset:{presetId,sourceSceneId,title:def.title,roomId,id,utcOffsetMinutes:480,fields:{...fields,...values}}});};
  const cmd=(id,action,fields={},target)=>({op:'act_on_engine_preset',enginePreset:{id,action,target,revision:p(id).revision,fields}});
  const act=(id,key,fields={},target)=>{const a=actions(id).find(a=>a.id===key&&(target===undefined||target===a.targetId));assert.ok(a,'missing '+key);return ok(cmd(id,key,{...Object.fromEntries(a.fields.filter(f=>f.initial!==undefined).map(f=>[f.key,f.initial])),...fields},a.targetId));};
  return {run,ok,e,p,view,actions,install,cmd,act,pending:id=>recordsHasPendingOrders(e(),p(id)),tick:n=>{now=n;assert.equal(app.refreshLifeEngine().code,'OK');},reboot:()=>{app=new LifeApplication(repo,rt);},book:()=>app.ownerView()};
}
const text=v=>[v.status,v.headline,...v.lines,...v.rows.map(r=>r.label+' '+r.detail)].join('\n');

test('prototype defaults and aliases: install every routed scene through the official registry, never materialize sample observations',()=>{
  const dir=new URL('../docs/user/高保真/',import.meta.url),html=readFileSync(new URL(readdirSync(dir).find(f=>f.includes('471')),dir),'utf8');
  const proto=JSON.parse(html.match(/window\.LIFE_CATALOG=(\[.*?\]);/s)[1]);const kinds=['inventory','record','checkpoint','belongings','patrol','photo','recall','report'];
  const applicable=proto.filter(s=>kinds.includes(s.kind));assert.equal(applicable.length,108);
  for(const s of applicable){const scene=SCENES_471.find(v=>v.id===s.id);assert.deepEqual(JSON.parse(scene.defaultsJson),s.defaults);
    const id=scene471PresetId(scene);if(!id.startsWith('scene-')){assert.ok(enginePreset(id));continue;}
    const x=rig(),forms=enginePreset(id).setup,values={};if(forms.some(f=>f.key==='drawer'))values.drawer='creative';if(forms.some(f=>f.key==='threshold'))values.threshold='1';
    x.install(id,values,'p','life',s.id);x.reboot();assert.ok(x.view('p').actions.length);assert.equal(x.e().observations.length,0,s.id);assert.equal(x.p('p').sourceSceneId,s.id);
  }
});

test('purchase guard: independent orders, unknown after-stock, partial deliveries, cancel/undo, restarts and renewed units',()=>{
  const x=rig(),id='p';x.install('scene-LS-250',{threshold:'2'});assert.match(text(x.view(id)),/库存待核实/);assert.equal(x.pending(id),false);
  x.act(id,'d471Order',{amount:'3'});x.act(id,'d471Order',{amount:'2.5'});const [a,b]=x.actions(id).filter(a=>a.id==='d471Receive').map(a=>a.targetId);
  assert.equal(x.run(x.cmd(id,'d471Receive',{amount:'1'},a)).code,'INVALID_ARGUMENT');x.act(id,'d471Receive',{amount:'1',actualQty:'20'},a);x.reboot();assert.equal(x.pending(id),true);
  assert.match(text(x.view(id)),/20 袋/);assert.equal(x.run(x.cmd(id,'scene471Pause')).code,'CONFLICT');assert.equal(x.actions(id).some(a=>a.id==='d471StockUnit'),false);
  assert.notEqual(x.run(x.cmd(id,'d471Receive',{amount:'2.001'},a)).code,'OK');x.act(id,'d471Cancel',{},a);assert.equal(x.pending(id),true);
  x.act(id,'d471Unknown');x.act(id,'d471Receive',{amount:'2.5',actualQty:'5'},b);assert.equal(x.pending(id),false);
  x.act(id,'d471StockUndo');assert.match(text(x.view(id)),/库存待核实/);assert.equal(x.pending(id),true);x.act(id,'d471Cancel',{},b);assert.equal(x.pending(id),false);
  x.act(id,'d471StockUndo');assert.equal(x.pending(id),true);x.act(id,'d471Receive',{amount:'2.5',actualQty:'5'},b);
  x.act(id,'d471StockUnit',{unit:'千克',basis:'total',threshold:'1'});assert.match(text(x.view(id)),/库存待核实/);assert.match(text(x.view(id)),/旧口径/);
  x.act(id,'d471Set',{amount:'1'});assert.match(text(x.view(id)),/达到补货线/);assert.ok(x.e().cases.some(c=>c.status==='open'));x.act(id,'d471Order',{amount:'1'});assert.match(text(x.view(id)),/等待收货/);
  assert.deepEqual(Object.keys(x.p(id).sceneConfig).sort(),['offset','threshold']);
});

test('record variants, backfill and revision-safe undo: numeric bounds, BP and real series query',()=>{
  const x=rig();x.install('scene-LS-037');assert.notEqual(x.run(x.cmd('p','d471Record',{value:'120',at:'now'})).code,'OK');x.act('p','d471Record',{value:'120/80'});
  x.install('scene-LS-137',{},'pc');assert.notEqual(x.run(x.cmd('pc','d471Record',{value:'101',at:'now'})).code,'OK');
  x.install('scene-LS-036',{},'temp');x.act('temp','d471Record',{value:'-1.25'});assert.match(text(x.view('temp')),/-1.25 ℃/);
  x.install('scene-LS-301',{},'km');x.act('km','d471Record',{value:'10.5',note:'实际读数'});x.act('km','d471Record',{value:'8',at:String(start-day)});x.act('km','d471RecordUndo');x.reboot();
  const q=x.ok({op:'query_life_engine',engineQuery:{kind:'series',subjectId:'km:main',metric:'d471Reading',unit:'km'}});assert.deepEqual(q.engineReport.readings.map(y=>y.value),[10.5]);assert.match(text(x.view('km')),/实际读数/);
  assert.notEqual(x.run(x.cmd('km','d471Record',{value:'1',at:String(start+day)})).code,'OK');
});

test('expiry/stock/review patrol and belongings: duplicate names, explicit unknown, no prior-round carryover',()=>{
  const x=rig();x.install('scene-LS-273');x.act('p','d471ItemAdd',{name:'同一批名',expiry:String(start+day)});x.act('p','d471ItemAdd',{name:'同一批名'});
  const [a,b]=x.view('p').rows.filter(r=>r.label==='同一批名').map(r=>r.id);assert.match(text(x.view('p')),/临近日期/);assert.match(text(x.view('p')),/期限未知/);
  x.act('p','d471ItemResult',{result:'未知'},a);assert.equal(x.run(x.cmd('p','d471FinishRound')).code,'CONFLICT');x.act('p','d471ItemResult',{result:'需处理'},b);x.act('p','d471FinishRound');
  x.reboot();assert.match(text(x.view('p')),/本轮待核实 2 项/);assert.match(x.view('p').rows.at(-1).detail,/需处理/);
  x.install('scene-LS-268',{},'stock');x.act('stock','d471ItemAdd',{name:'胶纸',qty:'0',unit:'卷'});assert.match(text(x.view('stock')),/0 卷/);x.act('stock','d471ItemUpdate',{qty:''});assert.match(text(x.view('stock')),/数量未知/);
  x.install('scene-LS-350',{},'review');assert.equal(x.actions('review').find(a=>a.id==='d471ItemAdd').fields.length,1);
  x.install('scene-LS-377',{},'books');x.act('books','d471ItemAdd',{name:'书',place:'上层',note:'签名本'});x.act('books','d471ItemUpdate',{place:'书桌'});x.act('books','d471ItemResult',{result:'已移出'});
  assert.equal(x.actions('books').some(a=>a.id==='d471FinishRound'),false);x.act('books','d471ItemRestore');assert.match(text(x.view('books')),/书桌/);assert.match(text(x.view('books')),/签名本/);
});

test('photo/recall: only original visible notes, explicit sources, date and cooldown; source removal invalidates open card',()=>{
  const x=rig();x.install('scene-LS-443',{},'album');x.install('scene-LS-142',{},'log');x.install('scene-LS-142',{},'private','work');x.act('log','d471Record',{value:'项目进度',at:String(start-40*day)});
  const pic=x.ok({op:'send_photo',roomId:'life',targetId:'user-photo',text:'真实照片'}).entityId;
  x.act('album','d471Photo',{photo:pic,note:'第一张',at:String(start-50*day)});assert.equal(x.view('album').rows[0].noteId,pic);x.act('album','d471PhotoLater');assert.equal(x.view('album').rows.length,1);
  x.install('scene-LS-066',{sources:'album,log'},'r');assert.notEqual(x.run(x.cmd('r','d471Sources',{sources:'private'})).code,'OK');
  x.install('scene-LS-038',{},'health');assert.notEqual(x.run(x.cmd('r','d471Sources',{sources:'health'})).code,'OK');
  x.act('r','d471RecallShow');assert.equal(x.view('r').rows[0].noteId,pic);x.act('r','d471Sources',{sources:'log'});assert.match(text(x.view('r')),/不可用/);assert.doesNotMatch(text(x.view('r')),/第一张/);
  x.act('r','d471RecallClose');x.act('r','d471RecallShow');assert.match(text(x.view('r')),/项目进度/);x.act('r','d471RecallClose');assert.equal(x.actions('r').some(a=>a.id==='d471RecallShow'),false);
  x.act('r','d471Candidate',{value:'今天写下的',at:'now'});assert.equal(x.actions('r').some(a=>a.id==='d471RecallShow'),false);x.tick(start+90*day);assert.ok(x.actions('r').some(a=>a.id==='d471RecallShow'));
});

test('checkpoint duration comes from confirmed original trace; report requires linked source and freezes its aggregate',()=>{
  const x=rig();x.install('scene-LS-129',{drawer:'creative',point:'初稿'});x.install('scene-LS-150',{sources:'p'},'report');x.act('p','d471Point',{point:'精修',nextStep:'上色'});assert.match(text(x.view('report')),/没有可汇总/);
  x.ok({op:'start_session',roomId:'life',drawerId:'creative',title:'角色'});x.tick(start+1800000);const trace=x.ok({op:'finish_session',text:'眼睛的高光'}).entityId;
  assert.match(text(x.view('report')),/没有可汇总/);x.act('p','d471Session',{},trace);x.reboot();assert.match(text(x.view('report')),/30.00 分钟/);assert.match(text(x.view('p')),/眼睛的高光/);
  assert.equal(x.book().traces.length,1);x.act('report','d471ReportSave');assert.equal(x.view('report').rows.filter(r=>r.label.startsWith('保存的简报')).length,1);x.act('report','d471Sources',{sources:''});assert.doesNotMatch(text(x.view('report')),/30.00 分钟/);
});

test('reports use actual payments vs expected obligations, group currencies, keep unknowns, and never pull unselected bills',()=>{
  const x=rig(),next=String(start+day);
  const bill=(id,currency,amount)=>x.install('MY-bill',{name:id,next,dueDay:'9',currency,...(amount?{amount}:{})},id);
  bill('rent','CNY','200');bill('cloud','USD','15');bill('meter','CNY');bill('secret','CNY','800');
  x.install('scene-LS-340',{sources:'rent,cloud,meter'},'future');x.install('scene-LS-326',{sources:'rent,cloud,meter'},'past');
  x.act('rent','b3Due',{at:'now',amount:'25.35'},'rent:period:0');let v=text(x.view('future'));
  assert.match(v,/合计 CNY · 待付：174.65 · 1 笔金额未知/);assert.match(v,/合计 USD · 待付：15.00/);assert.doesNotMatch(v,/800|secret/);
  assert.match(text(x.view('past')),/CNY · 已付：25.35/);assert.doesNotMatch(text(x.view('past')),/USD · 已付/);x.act('past','d471ReportSave');
  x.act('rent','b3Due',{at:'now',amount:'5'},'rent:period:0');x.reboot();const saved=x.view('past').rows.find(r=>r.label.startsWith('保存的简报'));
  assert.match(text(x.view('past')),/合计 CNY · 已付：30.35/);assert.match(saved.detail,/25.35/);assert.doesNotMatch(saved.detail,/30.35/);
  const global=x.ok({op:'query_life_engine',engineQuery:{kind:'finances',from:start,to:start+2*day}});assert.ok(global.engineReport.currencies.find(v=>v.currency==='CNY').dueMinor>80000);
});

test('calendar and waiting use selected real instances, not preset names or other-room facts',()=>{
  const x=rig();x.install('MY-waiting',{contact:'客户',followAt:String(start+day),days:'3'},'reply');
  x.install('scene-LS-145',{sources:'reply'},'calendar');assert.match(text(x.view('calendar')),/12-09.*已登记安排/);
  x.install('scene-LS-147',{sources:'reply'},'wait');assert.match(text(x.view('wait')),/等待跟进/);x.act('reply','localDone',{at:'now'});
  assert.doesNotMatch(text(x.view('wait')),/等待跟进/);
});

test('mixed-unit history keeps the original display unit; hidden photos disappear even from an open recall card',()=>{
  const x=rig();x.install('scene-LS-035');x.act('p','d471Record',{value:'7.5'});x.act('p','d471RecordUnit',{unit:'分钟'});x.act('p','d471Record',{value:'420'});
  assert.deepEqual(x.view('p').rows.map(r=>r.label),['420 分钟','7.5 小时']);
  x.install('scene-LS-443',{},'album');const pic=x.ok({op:'send_photo',roomId:'life',targetId:'user-photo',text:'不会保留副本'}).entityId;
  x.act('album','d471Photo',{photo:pic});x.install('scene-LS-066',{minAge:'0',sources:'album'},'r');x.act('r','d471RecallShow');x.ok({op:'remove_chat_message',targetId:pic});
  assert.equal(x.view('album').rows.length,0);assert.equal(x.view('r').rows.length,0);assert.match(text(x.view('r')),/不可用/);x.act('r','d471RecallClose');assert.equal(x.actions('r').some(a=>a.id==='d471RecallShow'),false);
});

test('checkpoint start/end use the real singleton clock; invalid end rolls back and a different scene cannot finish it',()=>{
  const x=rig();x.install('scene-LS-129',{drawer:'creative'},'a');x.install('scene-LS-131',{drawer:'creative'},'b');
  x.act('a','d471WorkStart');const clock=x.book().clock;assert.equal(clock.drawerId,'creative');assert.ok(clock.id);assert.equal(x.actions('b').some(o=>o.id==='d471WorkEnd'||o.id==='d471WorkStart'),false);
  x.reboot();x.tick(start+20*60000);assert.equal(x.run(x.cmd('b','d471WorkEnd',{},clock.id)).code,'CONFLICT');assert.equal(x.run(x.cmd('a','d471WorkEnd',{note:'x'.repeat(2001)},clock.id)).code,'INVALID_ARGUMENT');
  assert.equal(x.book().clock.id,clock.id);assert.equal(x.book().traces.length,0);
  x.act('a','d471WorkEnd',{point:'第三幕开头',note:'调整幕间节奏',nextStep:'写第四幕',fileRef:'手稿 / A'});assert.equal(x.book().clock,null);assert.equal(x.book().traces.length,1);
  const trace=x.book().traces[0];assert.equal(trace.bookmark,'第三幕开头');const fact=x.e().observations.find(r=>r.observation.metric==='d471Session');assert.equal(fact.observation.traceId,trace.id);assert.doesNotMatch(fact.observation.memo,/第三幕开头/);
  x.install('scene-LS-153',{sources:'a',minAge:'0'},'r');x.act('r','d471RecallShow');assert.match(text(x.view('r')),/调整幕间节奏/);assert.ok(x.view('r').rows[0].noteId);
  assert.match(text(x.view('a')),/20.00 分钟/);assert.match(text(x.view('a')),/写第四幕/);assert.match(text(x.view('b')),/0.00 分钟/);
});

test('timer effort is attributable across restart and global Stop, never guessed by title or duplicated into report',()=>{
  const x=rig();x.install('scene-LS-018',{},'clockA');x.install('scene-LS-018',{},'clockB');x.install('scene-LS-150',{sources:'clockA'},'weekly');
  x.act('clockA','a471Start');const sessionId=x.book().clock.id;x.reboot();x.tick(start+1800000);const trace=x.ok({op:'finish_session',sessionId}).entityId;
  x.act('clockB','a471Start');x.tick(start+5400000);x.act('clockB','a471EndTimer');x.reboot();
  assert.equal(x.book().traces.length,2);assert.equal(x.book().traces.find(t=>t.id===trace).originSessionId,sessionId);
  assert.match(text(x.view('weekly')),/合计：30.00 分钟/);assert.doesNotMatch(text(x.view('weekly')),/60.00 分钟/);
  x.ok({op:'set_history_source',targetId:'room:life',done:false});assert.doesNotMatch(text(x.view('weekly')),/30.00 分钟/);
});

test('recall invites only for consented, age-eligible material; empty/revoked pool has no delivery or OS alarm',()=>{
  const x=rig();x.install('scene-LS-066',{gap:'3',minAge:'30',cool:'90',first:String(start+day)},'rec');
  const alarms=()=>projectEngineAlarms(x.book(),x.e(),start).filter(a=>a.ruleId==='rec:recall-invite');assert.deepEqual(alarms(),[]);
  x.act('rec','d471Candidate',{value:'只留在手帐内',at:String(start-45*day)});assert.ok(alarms().some(a=>a.at===start+day));
  x.ok({op:'set_history_source',targetId:'room:life',done:false});assert.deepEqual(alarms(),[]);x.tick(start+day);assert.equal(x.e().receipts.length,0);
  x.ok({op:'set_history_source',targetId:'room:life',done:true});x.tick(start+day+1000);assert.equal(x.e().receipts.length,1);assert.ok(!x.book().notes.some(n=>n.text.includes('只留在手帐内')));
  x.act('rec','d471RecallShow');x.act('rec','d471RecallClose');x.tick(start+7*day);assert.equal(x.e().receipts.length,1);
});
