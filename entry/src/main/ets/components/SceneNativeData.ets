import { SCENES_471, findScene471 } from '../model/Scene471Catalog';
import { scene471AliasesCoverPreset, scene471DiscoveryCard, scene471DiscoveryId, scene471DiscoveryMatches, scene471PresetId, searchScene471Cards } from '../model/Scene471Routing';
import { canConnectRoom } from '../model/ChatDrawers';
import type { LifeBook } from '../model/Journal';
import type { Scene471 } from '../model/Scene471Catalog';
import type { PresetField } from '../model/EnginePresetCatalog';
import type { PlusPlanRow } from '../model/PlusCadence';
import { plusSeriesText } from '../model/PlusCadence';
import { b3Slots } from '../model/PlusBatch3';
import { plusDefaultTravelItems } from '../model/PlusTravelPlan';
import type { MyLifeConfigured, MyLifeGuideState, MyLifeSavedSetup } from '../model/MyLifeGuide';
import { myLifeSavedSetups, myLifeSearch } from '../model/MyLifeGuide';
import type { MyLifeSample } from '../model/MyLifeCatalog';

// UI projections only. The source scene is a catalog identity; an instance ID is never a preset ID.
export interface SceneNativeFilter { query:string; category:string; classic:boolean }
export function sceneNativeFilter():SceneNativeFilter {return {query:'',category:'',classic:false};}
export function sceneNativeScene(id:string):Scene471|undefined {
  const scene=findScene471(id);
  return scene&&scene471DiscoveryId(id)===id?scene471DiscoveryCard(scene):scene;
}
const maintenancePresets:string[]=SCENES_471.filter((s:Scene471):boolean=>s.kind==='system').map(scene471PresetId);
export function sceneNativeMaintenance(id:string):boolean {return maintenancePresets.includes(id);}
export function sceneNativeScope(s:Scene471,scope:string):boolean {
  if(s.kind==='system'||scope==='system')return s.kind==='system'&&scope==='system';
  return scope==='all'||(scope==='tool'&&s.tool)||(scope==='service'&&!s.tool);
}
export function sceneNativeResults(scope:string,query:string,category:string):Scene471[] {
  return searchScene471Cards(query).filter((s:Scene471):boolean=>sceneNativeScope(s,scope)&&(!category||s.category===category));
}
export function sceneNativeSearchOriginals(query:string):MyLifeSample[] {
  const cards=sceneNativeResults('all',query,'');
  return myLifeSearch(query).filter(s=>!scene471AliasesCoverPreset(cards,s.presetId));
}
export function sceneNativeCategories(scope:string):string[] {
  return Array.from(new Set<string>(sceneNativeResults(scope,'','').map((s:Scene471):string=>s.category)));
}
// Two discovery views of the same public scene catalog, not separate preset definitions.
interface SceneDiscoverySpec { id:string; title:string; icon:string; keys:string[]; featured?:string[]; scenes?:string }
export interface SceneDiscoveryGroup { id:string; title:string; icon:string; examples:string }
// Group by what the person is doing. Mixed source categories use explicit scene overrides;
// mechanism (daily, cycle, follow, etc.) is intentionally not part of discovery.
const actionSpecs:SceneDiscoverySpec[]=[
  {id:'clean',title:'打扫、洗护和收纳',icon:'life',keys:['卧室寝具','衣物与洗护','客厅与公共空间','厨房','卫生间','家电维护','家务安排','收藏与物品','居住与生活'],
    scenes:'024 026 027 028 076 308 309 310 390 447 454 461',featured:['LS-026','LS-157']},
  {id:'health',title:'吃饭、睡觉和看病',icon:'life',keys:['饮食饮水','作息休息','个人护理','健康照护','兴趣与情绪'],
    scenes:'081 419',featured:['LS-005','LS-041']},
  {id:'supplies',title:'买东西、补货和借还',icon:'list',keys:['生活库存','有效期管理','物品借还'],
    scenes:'071 078 091 098 105 214 311 449',featured:['LS-250','LS-279']},
  {id:'repair',title:'修东西、换设备和保养',icon:'work',keys:['设备维护','物品与资产','物品生命周期','数字资产'],
    scenes:'013 101 103 299 300 301 302 375 393 410 448',featured:['LS-385','LS-299']},
  {id:'paperwork',title:'交钱、续费和办证',icon:'list',keys:['财务与账单','合同与订阅','证件与文件','房屋设备','财务与承诺'],
    scenes:'077 088 089 090 095 104 107 124 303 304 305 306 307 374 401 402 446 460',featured:['LS-316','LS-354']},
  {id:'family',title:'联系亲友、过节和照护',icon:'life',keys:['人际关系','宠物日常','植物养护','家庭与照护','个人照顾','物品与照护'],
    scenes:'073 102 113 117 391 394 398 400 408 409 414 421 458',featured:['LS-054','LS-242']},
  {id:'work',title:'上班、上学和做项目',icon:'work',keys:['期限与承诺','等待跟进','事后处理','项目与学习','信息整理','工作与财务','工作与创作'],
    scenes:'072 079 080 082 083 084 109 110 111 115 116 119 361 367 395 396 399 403 404 405 406 407 412 418 420',featured:['LS-109','LS-086']},
  {id:'out',title:'出门、旅行和搬家',icon:'calendar',keys:['日程安排','事前准备','交通与车辆','生活阶段','临时生活模式','生活变化','临时生活'],
    scenes:'014 097 123 270 392',featured:['LS-108','LS-114']}
];
function sceneActionId(scene:Scene471):string {
  // A source alias is the same task, even if its original life category differs.
  const source=scene.id===scene.canonical?scene:sceneNativeScene(scene.canonical)??scene;
  const number=source.id.slice(3);
  return actionSpecs.find((g:SceneDiscoverySpec):boolean=>(' '+(g.scenes??'')+' ').includes(' '+number+' '))?.id??
    actionSpecs.find((g:SceneDiscoverySpec):boolean=>g.keys.includes(source.category))?.id??'';
}
const lifeSpecs:SceneDiscoverySpec[]=[
  {id:'self',title:'作息与自我照顾',icon:'life',keys:['饮食饮水','作息休息','个人护理','健康照护','兴趣与情绪','个人照顾'],featured:['LS-026']},
  {id:'home',title:'居家与家务',icon:'life',keys:['卧室寝具','衣物与洗护','客厅与公共空间','厨房','卫生间','家电维护','家务安排','房屋设备','居住与生活'],featured:['LS-157']},
  {id:'care',title:'亲友、家庭与宠物',icon:'life',keys:['人际关系','家庭与照护','宠物日常','植物养护']},
  {id:'money',title:'账单、合同与证件',icon:'list',keys:['财务与账单','合同与订阅','证件与文件','财务与承诺']},
  {id:'work',title:'工作、学习与创作',icon:'work',keys:['项目与学习','信息整理','工作与财务','工作与创作']},
  {id:'schedule',title:'日程、承诺与跟进',icon:'calendar',keys:['日程安排','期限与承诺','等待跟进','事前准备','事后处理']},
  {id:'things',title:'物品、库存与设备',icon:'list',keys:['生活库存','有效期管理','物品借还','设备维护','数字资产','收藏与物品','物品生命周期','物品与资产','物品与照护']},
  {id:'changes',title:'出行与生活变化',icon:'star',keys:['交通与车辆','生活阶段','临时生活模式','生活变化','临时生活']}
];
function discoveryId(axis:string,spec:SceneDiscoverySpec):string {return axis+'-'+spec.id;}
function discoveryRows(axis:string,spec:SceneDiscoverySpec,query:string):Scene471[] {
  const rows=sceneNativeResults('all',query,'').filter((s:Scene471):boolean=>(axis==='action'?sceneActionId(s)===spec.id:spec.keys.includes(s.category)));
  const featured=spec.featured??[];
  return featured.length?[...rows.filter((s:Scene471):boolean=>featured.includes(s.id)),...rows.filter((s:Scene471):boolean=>!featured.includes(s.id))]:rows;
}
function discoveryGroups(axis:string,specs:SceneDiscoverySpec[]):SceneDiscoveryGroup[] {
  return specs.map((spec:SceneDiscoverySpec):SceneDiscoveryGroup=>{
    const rows=discoveryRows(axis,spec,''), examples:string[]=[];
    const seen=new Set<string>();
    for(const s of rows){
      if(seen.has(s.canonical)||examples.includes(s.name))continue;
      seen.add(s.canonical);examples.push(s.name);
      if(examples.length===2)break;
    }
    return {id:discoveryId(axis,spec),title:spec.title,icon:spec.icon,examples:examples.join('、')};
  });
}
export const SCENE_DISCOVERY_ACTIONS:SceneDiscoveryGroup[]=discoveryGroups('action',actionSpecs);
export const SCENE_DISCOVERY_LIFE:SceneDiscoveryGroup[]=discoveryGroups('life',lifeSpecs);
export function sceneDiscoveryTitle(id:string):string {
  return SCENE_DISCOVERY_ACTIONS.find((g:SceneDiscoveryGroup):boolean=>g.id===id)?.title??
    SCENE_DISCOVERY_LIFE.find((g:SceneDiscoveryGroup):boolean=>g.id===id)?.title??'生活场景';
}
export function sceneDiscoveryResults(id:string,query:string):Scene471[] {
  const action=actionSpecs.find((s:SceneDiscoverySpec):boolean=>discoveryId('action',s)===id);
  if(action)return discoveryRows('action',action,query);
  const life=lifeSpecs.find((s:SceneDiscoverySpec):boolean=>discoveryId('life',s)===id);
  return life?discoveryRows('life',life,query):[];
}
export function sceneNativeInstances(s:Scene471,room:string,rows:MyLifeConfigured[]):MyLifeConfigured[] {
  return rows.filter((r:MyLifeConfigured):boolean=>!!room&&r.roomId===room&&scene471DiscoveryMatches(s,r.presetId));
}
// Prefer the chat the catalog was opened from; otherwise use the normal Life chat.
export function sceneNativeInitialRoom(book:LifeBook,preferred:string):string {
  if(canConnectRoom(book,preferred))return preferred;
  if(canConnectRoom(book,'life'))return 'life';
  return book.rooms.find(r=>canConnectRoom(book,r.id))?.id??'';
}
export function sceneNativeSetup(s:Scene471,room:string):string {return scene471PresetId(s)+'|'+room+'|'+s.id;}
export function sceneNativeSavedSetups(guide:MyLifeGuideState,room:string):MyLifeSavedSetup[] {
  const rows=myLifeSavedSetups(guide).filter((r:MyLifeSavedSetup):boolean=>!room||r.routeId.split('|')[1]===room);
  const drafts=guide.setupDrafts??{};
  for(const key of Object.keys(drafts)){
    const parts=key.split('|');if(parts.length!==3||!parts[1])continue;
    const scene=sceneNativeScene(parts[2]),draft=drafts[key];
    if(draft&&typeof draft.title==='string'&&draft.fields&&scene&&scene.kind!=='system'&&sceneNativeSetup(scene,parts[1])===key&&draft.roomId&&(!room||draft.roomId===room)){
      rows.push({routeId:key,presetId:parts[0],label:draft.title.trim()||scene.name});
    }
  }
  return rows;
}

// New form defaults only. Reopening a saved form never normalizes or overwrites its values.
export function sceneNativeInitialFields(schema:PresetField[],presetId:string,saved:Record<string,string>|undefined):Record<string,string> {
  const fields:Record<string,string>={};
  for(const f of schema)if(f.initial!==undefined)fields[f.key]=f.initial;
  if(presetId==='LS-166')fields['otherMinutes']='30、60';
  if(presetId==='LS-108')fields['items']=JSON.stringify(plusDefaultTravelItems());
  if(presetId==='LS-249'&&!saved){fields['stockUnit']='袋';fields['scope']='sealed';fields['threshold']='';fields['grams']='';}
  if(presetId==='LS-230'){
    const kitchen:PlusPlanRow={id:'1',name:'厨房',days:'7'};
    const bath:PlusPlanRow={id:'2',name:'卫生间',days:'7'};
    fields['items']=JSON.stringify([kitchen,bath]);
  }
  if(presetId==='LS-085'||presetId==='LS-053'){
    const first:PlusPlanRow={id:'1',name:'',days:''};fields['items']=JSON.stringify([first]);
  }
  if(presetId==='LS-030'||presetId==='LS-239'){
    fields['slots']='[]';
  }
  if(presetId==='LS-325')fields['people']=JSON.stringify([{id:'1',name:'我',days:'50'},{id:'2',name:'',days:'50'}]);
  if(saved){for(const k of Object.keys(saved))fields[k]=saved[k];}
  return fields;
}
export function sceneNativeSlotsReady(schema:PresetField[],presetId:string,draft:Record<string,string>):boolean {
  const named=presetId==='LS-239';
  return schema.every((f:PresetField):boolean=>f.kind!=='timeSlots'||(f.optional===true&&!draft[f.key])||
    b3Slots(plusSeriesText(draft[f.key]??'',named?'@':''),named).length>0);
}
