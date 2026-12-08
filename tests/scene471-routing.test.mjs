import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCENES_471, findScene471, searchScene471 } from '../entry/src/main/ets/model/Scene471Catalog.ts';
import { scene471PresetId, scene471Matches, scene471Definition, searchScene471Cards } from '../entry/src/main/ets/model/Scene471Routing.ts';
import { LIFE_PRESETS, lifePreset } from '../entry/src/main/ets/model/LifePresets.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { decodeLifeState } from '../entry/src/main/ets/model/LifeSnapshot.ts';
import { enginePresetView } from '../entry/src/main/ets/model/EnginePresetView.ts';
import { projectPresetAlarms } from '../entry/src/main/ets/model/PresetAlarmPlan.ts';
const src=readFileSync(new URL('../docs/user/高保真/THIS_LIFE_生活预设471场景完整版_v01.html',import.meta.url),'utf8');
const source=JSON.parse(/window\.LIFE_CATALOG\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/.exec(src)[1]);
test('471 distinct source ids resolve to static validated definitions; alias entries share definitions, never instances',()=>{
 assert.equal(new Set(SCENES_471.map(s=>s.id)).size,471);assert.equal(new Set(SCENES_471.map(scene471PresetId)).size,454);assert.equal(SCENES_471.filter(s=>s.kind==='system').length,9);
 for(const x of source){const s=findScene471(x.id);assert.equal(s.name,x.name);assert.equal(s.canonical,x.canonical);assert.deepEqual(JSON.parse(s.defaultsJson),x.defaults??{});const id=scene471PresetId(s);assert.ok(scene471Matches(s,id));assert.equal(lifePreset(id)?.id,id,s.id);if(id.startsWith('scene-'))assert.equal(scene471Definition(id)?.id,s.canonical);}
 assert.ok(searchScene471('LS-436').some(s=>s.name==='换床单'));assert.equal(scene471PresetId(findScene471('LS-436')),scene471PresetId(findScene471('LS-157')));assert.equal(scene471Definition('scene-LS-436'),undefined);
 for(const p of LIFE_PRESETS)assert.equal(lifePreset(p.id).id,p.id);
});
test('all seventeen aliases and their old names still find exactly one card for their definition',()=>{
 const aliases=SCENES_471.filter(s=>s.id!==s.canonical);assert.equal(aliases.length,17);
 for(const alias of aliases){
  const canonical=findScene471(alias.canonical);
  for(const q of [alias.name,canonical.name,alias.id]){
   const cards=searchScene471Cards(q).filter(s=>s.canonical===canonical.id);
   assert.deepEqual(cards.map(s=>s.id),[canonical.id],`${q} (${alias.id})`);
  }
 }
});
const T=Date.UTC(2026,11,8,9),DAY=86400000;
function local(){let at=T,raw=JSON.stringify(storedLife(freshBook())),i=0;const repo={load:()=>decodeLifeState(raw),save:s=>{raw=JSON.stringify(s);}},rt={now:()=>at,id:()=>`auto-${++i}`,roll:()=>0};let app=new LifeApplication(repo,rt);return {get app(){return app},now:t=>at=t,restart:()=>{app=new LifeApplication(repo,rt)},engine:()=>app.ownerLifeEngine(),snapshot:()=>raw,cmd:c=>app.runOwner(c),act:(id,action,revision,fields={},target)=>app.runOwner({op:'act_on_engine_preset',enginePreset:{id,action,revision,fields,target}}),view:id=>enginePresetView(app.ownerView(),app.ownerLifeEngine(),id,at,c=>app.runOwner(c)),alarms:()=>projectPresetAlarms(app.ownerView(),app.ownerDelegations(),at,60,app.ownerLifeEngine()).alarms};}
const check=(id,sourceSceneId,room='life')=>({op:'install_engine_preset',enginePreset:{id,presetId:'scene-LS-368',sourceSceneId,title:'独立核实',roomId:room,fields:{gap:'7',anchor:'first',date:String(T+DAY)},utcOffsetMinutes:0}});
test('source provenance and persisted independent instances; a scoped client cannot install a local owner mechanism',()=>{
 const x=local(),wrong=check('q','LS-026');const initial=x.snapshot();assert.equal(x.cmd(wrong).code,'INVALID_ARGUMENT');assert.equal(x.snapshot(),initial);
 const a=check('q','LS-368');assert.equal(x.app.runPhoneWorkbench('harmony:lan:desk',a,'req1','0'.repeat(64)).code,'FORBIDDEN');assert.equal(x.cmd(a).code,'OK');assert.equal(x.cmd(check('other','LS-368','work')).code,'OK');x.restart();assert.equal(x.engine().presets.length,2);assert.equal(x.engine().presets[0].sourceSceneId,'LS-368');assert.equal(x.engine().policies.length,2);
});
test('pause suppresses only selected instance; resume does not replay an anchor missed one minute ago',()=>{
 const x=local();for(const [id,r] of [['a','life'],['b','work']])assert.equal(x.cmd(check(id,'LS-368',r)).code,'OK');assert.ok(x.view('a').actions.some(a=>a.id==='scene471Pause'));
 assert.equal(x.act('a','scene471Pause',0).code,'OK');assert.equal(x.act('a','scene471Pause',0).code,'CONFLICT');x.restart();assert.deepEqual(x.view('a').actions.map(a=>a.id),['scene471Resume']);assert.ok(x.alarms().every(a=>!a.uri.includes('a%3A')));
 x.now(T+DAY+60000);x.app.refreshLifeEngine();assert.ok(x.engine().receipts.some(r=>r.policyId.startsWith('b:')));assert.equal(x.act('a','scene471Resume',1).code,'OK');assert.ok(x.engine().receipts.every(r=>!r.policyId.startsWith('a:')));x.restart();assert.equal(x.engine().presets[0].pauses[0].until,T+DAY+60000);assert.ok(x.engine().policies.every(p=>p.enabled!==false));
});
test('forged catalog source on the legacy create path does not write a delegation',()=>{const x=local(),args={id:'LS-071',title:'取件',version:1,roomId:'life',dueAt:T+DAY};assert.equal(x.cmd({op:'create_life_preset',preset:{...args,sourceSceneId:'LS-157'}}).code,'INVALID_ARGUMENT');assert.equal(x.cmd({op:'create_life_preset',preset:{...args,sourceSceneId:'LS-071'}}).code,'OK');x.restart();assert.equal(x.app.ownerDelegations().rules[0].sourceSceneId,'LS-071');});
