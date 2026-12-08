import { dateKey } from './Journal.ts';
import { taskState,applyWant } from './WantDo.ts';
import { nearPlanCatalogueJson } from './NearPlanCatalogue.ts';
import type { LifeBook,LifeTask } from './Journal';
import type { LifeCode,LifeCommand,LifeReply,LifeRuntime } from './LifeContracts';
import type { NearBlock,NearBlockSpec,NearPeriod,NearPlan,NearPlanState,NearSchedule,NearTemplate } from './NearPlanTypes';

export const nearBuiltIns:NearTemplate[]=JSON.parse(nearPlanCatalogueJson) as NearTemplate[];
export interface NearChoice { id:string; label:string }
export const nearBlockKinds:NearChoice[]=[
  {id:'text',label:'文字'},{id:'list',label:'清单'},{id:'table',label:'表格'},{id:'calendar',label:'日历'},{id:'tree',label:'树形'},{id:'timeline',label:'时间轴'},
  {id:'board',label:'看板'},{id:'metric',label:'数值'},{id:'week',label:'周安排'},{id:'day',label:'日安排'},{id:'gantt',label:'甘特图'},{id:'pert',label:'三点估算'},
  {id:'grid',label:'并列栏目'},{id:'matrix',label:'交叉影响'},{id:'habit',label:'习惯记录'},{id:'range',label:'日期范围'},
  {id:'countdown',label:'倒计时'},{id:'rolling',label:'渐进规划'},{id:'mandala',label:'九宫格'}];
export const nearStages:NearChoice[]=[{id:'active',label:'正在推进'},{id:'idea',label:'还想做'},{id:'paused',label:'暂时搁置'},{id:'done',label:'已经告一段落'}];
export const nearBoardStates:string[]=['想做','进行中','完成','等待中','搁置','收集箱','放下'];
export const nearCommon:string[]=['t4-1','t4-2','t4-4','t4-11','t4-10','t4-51'];
export const nearWeekdays:string[]=['一','二','三','四','五','六','日'];
export function nearState(book:LifeBook):NearPlanState {return book.nearPlans??{plans:[],templates:[],favorites:[],recent:[]};}
export function nearTemplates(book:LifeBook):NearTemplate[]{return nearBuiltIns.concat(nearState(book).templates);}
export function nearPlan(book:LifeBook,id:string):NearPlan|undefined {return nearState(book).plans.find(p=>p.id===id);}
export function nearTasks(book:LifeBook,p:NearPlan,blockId:string=''):LifeTask[]{
  const ids=blockId?p.blocks.find(b=>b.id===blockId)?.taskIds??[]:p.taskIds;
  return ids.map(id=>book.tasks.find(t=>t.id===id&&t.kind!=='goal')).filter((t):t is LifeTask=>!!t);
}
export function nearNext(book:LifeBook,p:NearPlan):string {
  if(p.checkpoint)return '下次从这里继续：'+p.checkpoint.split('\n')[0];
  const tasks=nearTasks(book,p).filter(t=>['想做','进行中'].includes(taskState(t)));
  const next=tasks.find(t=>taskState(t)==='进行中')??tasks[0];
  return next?'下一件事：'+next.title:'';
}
export function nearHeading(id:string):string {return nearStages.find(s=>s.id===id)?.label??'还想做';}
export function nearDate(s:string):boolean {
  if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||s<'1900-01-01'||s>'2199-12-31')return false;
  const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;
}
const iso=(d:Date):string=>d.toISOString().slice(0,10);
export function nearShift(day:string,n:number):string {const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return iso(d);}
export function nearPeriod(kind:string,seed:string,end:string=''):NearPeriod {
  const d=new Date(seed+'T00:00:00Z'),y=d.getUTCFullYear(),m=d.getUTCMonth();
  if(kind==='week'){const start=nearShift(seed,-((d.getUTCDay()+6)%7));return {kind,start,end:nearShift(start,6)};}
  if(kind==='month'||kind==='quarter'||kind==='year'){
    const width=kind==='year'?12:kind==='quarter'?3:1,month=Math.floor(m/width)*width;
    return {kind,start:iso(new Date(Date.UTC(y,month,1))),end:iso(new Date(Date.UTC(y,month+width,0)))};
  }
  return {kind,start:seed,end:kind==='custom'&&end?end:seed};
}
export function nearBrowse(seed:string,kind:string,direction:number):string {
  if(kind==='month'){const d=new Date(seed+'T00:00:00Z');return iso(new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+direction,1)));}
  return nearShift(seed,(kind==='week'?7:1)*direction);
}
export function nearDays(p:NearPeriod):string[]{const list:string[]=[];for(let d=p.start;d<=p.end&&list.length<31;d=nearShift(d,1))list.push(d);return list;}
export function nearViewType(kind:string):boolean {return ['day','week','calendar','board','gantt'].includes(kind);}
export function nearColumns(b:NearBlockSpec):string[] {
  if(b.type==='tree')return ['节点','上级（行号）','关系'];
  if(b.type==='metric')return ['单位','起点','目标','当前值'];
  if(b.type==='pert')return ['特别顺利','通常情况','不太顺利'];
  if(b.type==='habit')return ['活动',...nearWeekdays];
  if(b.type==='range')return ['开始日期','结束日期'];
  if(b.type==='countdown')return ['目标日期'];
  if(b.type==='matrix')return b.labels??['计划 A','计划 B','计划 C'];
  if(b.type==='timeline')return b.columns??['日期 / 阶段','安排 / 成果'];
  if(b.type==='table')return b.columns??['名称','说明'];
  return ['内容'];
}
export function nearRowLabels(b:NearBlockSpec):string[] {
  if(b.type==='grid')return b.labels??['方向一','方向二'];
  if(b.type==='rolling')return b.labels??['现在','接下来','再往后','最终'];
  if(b.type==='mandala')return b.labels??['方向一','方向二','方向三','方向四','核心目标','方向五','方向六','方向七','方向八'];
  if(b.type==='matrix')return nearColumns(b);
  return [];
}
export function nearBlankCells(b:NearBlockSpec):string[][] {
  if(nearViewType(b.type)||b.type==='list'&&b.actionable)return [];
  const count=nearRowLabels(b).length||Math.max(1,Math.min(12,b.rows??(['table','timeline','tree','list','habit'].includes(b.type)?3:1)));
  const cols=nearColumns(b).length;
  return Array.from({length:count},()=>Array.from({length:cols},()=>''));
}
export function nearGantt(tasks:LifeTask[]):NearPeriod|undefined{
  const dates:string[]=tasks.flatMap(t=>t.nearSchedule?.start?[t.nearSchedule.start,t.nearSchedule.end||t.nearSchedule.start]:[]).sort();
  return dates.length?{kind:'custom',start:dates[0],end:dates[dates.length-1]}:undefined;
}
export function nearDayIndex(day:string):number {return Date.parse(day+'T00:00:00Z')/86400000;}
export function nearComputed(b:NearBlock,day:string):string {
  const r=b.cells[0]??[];
  if(b.type==='countdown'&&nearDate(r[0])){const days=nearDayIndex(r[0])-nearDayIndex(day);return days===0?'就是今天':days<0?'已过 '+(-days)+' 天':'还剩 '+days+' 天';}
  if(b.type==='metric'&&r[2]&&r[3])return r[3]+' / '+r[2]+(r[0]?' '+r[0]:'');
  if(b.type==='pert'&&r.length===3&&r.every(v=>v!==''&&Number.isFinite(Number(v))))return '估算 '+String(Math.round((Number(r[0])+4*Number(r[1])+Number(r[2]))/6*100)/100);
  return '';
}
function cloneBlocks(blocks:NearBlock[]):NearBlock[]{return JSON.parse(JSON.stringify(blocks)) as NearBlock[];}
function fromSpec(b:NearBlockSpec,rt:LifeRuntime):NearBlock {
  return {id:rt.id(), type:b.type,title:b.title,columns:b.columns?.slice(),labels:b.labels?.slice(),rows:b.rows,actionable:b.actionable,cells:nearBlankCells(b),taskIds:[]};
}
const fail=(code:LifeCode='INVALID_ARGUMENT'):LifeReply=>({code});
const ok=(id:string,changed:boolean=true):LifeReply=>({code:'OK',entityId:id,changed});
const text=(v:string|undefined,max:number,empty:boolean=false):boolean=>typeof v==='string'&&v.length<=max&&(empty||!!v.trim());
function schedule(start:string,end:string,time:string):NearSchedule|undefined{
  if((start&&!nearDate(start))||(end&&(!nearDate(end)||!start||end<start))||(time&&(!start||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))))return undefined;
  return {start,end,time};
}
function validRows(b:NearBlock,rows:string[][]):boolean {
  if(!Array.isArray(rows)||!rows.length||rows.length>60||nearViewType(b.type)||b.type==='list'&&b.actionable)return false;
  if(!['table','timeline','tree','list','habit'].includes(b.type)&&rows.length!==nearBlankCells(b).length)return false;
  const n=nearColumns(b).length;
  if(!rows.every(row=>Array.isArray(row)&&row.length===n&&row.every(v=>text(v,b.type==='text'?12000:1400,true))))return false;
  const r=rows[0];
  if(b.type==='range'&&!schedule(r[0],r[1],''))return false;
  if(b.type==='countdown'&&r[0]&&!nearDate(r[0]))return false;
  if(b.type==='metric'||b.type==='pert'){
    const values=b.type==='metric'?r.slice(1):r;
    if(values.some(v=>v&&!(/^-?\d+(\.\d+)?$/.test(v)&&Number.isFinite(Number(v))&&(b.type!=='pert'||Number(v)>=0))))return false;
  }
  if(b.type==='tree'&&rows.some((row,i)=>!!row[1]&&(!/^\d+$/.test(row[1])||Number(row[1])>i)))return false;
  if(b.type==='habit'&&rows.some(row=>row.slice(1).some(v=>!!v&&v!=='1')))return false;
  return true;
}

export function applyNearPlan(b:LifeBook,c:LifeCommand,at:number,rt:LifeRuntime):LifeReply {
  const input=c.nearPlan;
  if(input!==undefined&&(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['revision','templateId','goalIds','start','end','time','blockId','blockType','cells','columns','taskUpdatedAt'].includes(k))||
    [input.templateId,input.start,input.end,input.time,input.blockId,input.blockType].some(v=>v!==undefined&&typeof v!=='string')))return fail();
  const state=nearState(b),p=nearPlan(b,c.targetId??''),template=nearTemplates(b).find(t=>t.id===input?.templateId),title=c.title?.trim()??'';
  const bump=(plan:NearPlan):LifeReply=>{plan.revision++;plan.updatedAt=at;return ok(plan.id);};
  if(c.op==='favorite_near_plan_template'){
    if(!template||typeof c.done!=='boolean')return fail();
    state.favorites=state.favorites.filter(id=>id!==template.id);if(c.done)state.favorites.push(template.id);b.nearPlans=state;return ok(template.id);
  }
  if(c.op==='create_near_plan'||c.op==='edit_near_plan'){
    const fresh=c.op==='create_near_plan',drawer=c.drawerId??p?.drawerId??'',goals=input?.goalIds??p?.goalIds??[];
    if(!fresh&&(!p||p.revision!==input?.revision))return fail(p?'CONFLICT':'NOT_FOUND');
    if(fresh&&!template||!text(title,100)||!Array.isArray(goals)||goals.length>40||new Set(goals).size!==goals.length||goals.some(id=>!b.tasks.some(t=>t.id===id&&t.kind==='goal')))return fail();
    if(drawer&&(drawer==='u'||!b.drawers.some(d=>d.id===drawer&&(!d.archived||drawer===p?.drawerId))))return fail('NOT_FOUND');
    let when=p?.period;
    const kind=fresh?template?.periodKind:p?.period?.kind;
    if(kind&&(fresh||input?.start!==undefined)){
      const from=input?.start??dateKey(at),until=input?.end??'';
      if(!nearDate(from)||until&&(!nearDate(until)||until<from))return fail();
      when=nearPeriod(kind,from,until);
    }
    if(p&&!fresh){p.title=title;p.drawerId=drawer;p.goalIds=goals.slice();p.period=when;return bump(p);}
    if(!template||state.plans.length>=1000)return fail();
    const plan:NearPlan={id:rt.id(),title,drawerId:drawer,goalIds:goals.slice(),templateId:template.id,state:'idea',period:when,revision:0,updatedAt:at,checkpoint:'',entries:[],taskIds:[],blocks:template.blocks.map(v=>fromSpec(v,rt))};
    state.plans.push(plan);state.recent=[template.id,...state.recent.filter(id=>id!==template.id)].slice(0,12);b.nearPlans=state;return ok(plan.id);
  }
  if(!p)return fail('NOT_FOUND');
  if(p.revision!==input?.revision)return fail('CONFLICT');
  const block=p.blocks.find(v=>v.id===input?.blockId);
  if(input?.blockId&&!block)return fail('NOT_FOUND');
  switch(c.op){
    case 'set_near_plan_state': {
      const next=c.state??'';if(!nearStages.some(v=>v.id===next))return fail();
      if(p.state===next)return ok(p.id,false);
      p.entries.push({at,text:nearHeading(p.state)+' → '+nearHeading(next),kind:'状态'});p.state=next;return bump(p);
    }
    case 'save_near_plan_checkpoint':if(!text(c.text,1600,true))return fail();p.checkpoint=c.text?.trim()??'';return bump(p);
    case 'add_near_plan_note':if(!text(c.text,1600)||p.entries.length>=4000)return fail();p.entries.push({at,text:c.text!.trim(),kind:'记录'});return bump(p);
    case 'save_near_plan_template': {
      if(!text(title,80)||!p.blocks.length||state.templates.length>=120)return fail();
      const id=rt.id();state.templates.push({id,name:title,category:'我的模板',desc:'只保存版式，不包含任何事项或填写内容。',periodKind:p.period?.kind,
        blocks:p.blocks.map(v=>({type:v.type,title:v.title,columns:v.columns?.slice(),labels:v.labels?.slice(),actionable:v.actionable,rows:v.rows}))});return ok(id);
    }
    case 'edit_near_plan_layout': {
      const mode=c.mode??'',index=block?p.blocks.indexOf(block):-1;
      if(mode==='append'){
        if(!template||p.blocks.length+template.blocks.length>40)return fail();
        p.layoutUndo=cloneBlocks(p.blocks);p.blocks.push(...template.blocks.map(v=>fromSpec(v,rt)));
        state.recent=[template.id,...state.recent.filter(id=>id!==template.id)].slice(0,12);return bump(p);
      }
      if(mode==='add'){
        const k=nearBlockKinds.find(v=>v.id===input?.blockType);if(!k||p.blocks.length>=40)return fail();
        p.layoutUndo=cloneBlocks(p.blocks);p.blocks.push(fromSpec({type:k.id,title:k.label,actionable:k.id==='list'},rt));return bump(p);
      }
      if(!block||!['remove','up','down','rename'].includes(mode)||mode==='rename'&&!text(title,100))return fail();
      if(mode==='up'&&index===0||mode==='down'&&index===p.blocks.length-1)return ok(p.id,false);
      p.layoutUndo=cloneBlocks(p.blocks);
      if(mode==='remove')p.blocks.splice(index,1);
      else if(mode==='rename')block.title=title;
      else{p.blocks.splice(index,1);p.blocks.splice(index+(mode==='up'?-1:1),0,block);}
      return bump(p);
    }
    case 'undo_near_plan_layout':if(!p.layoutUndo)return fail('CONFLICT');p.blocks=p.layoutUndo;p.layoutUndo=undefined;return bump(p);
    case 'write_near_plan_block': {
      if(!block||!input?.cells)return fail();
      const cols=input.columns;
      if(cols!==undefined&&(!['table','timeline'].includes(block.type)||!Array.isArray(cols)||!cols.length||cols.length>8||!cols.every(v=>text(v,80))))return fail();
      const revised:NearBlock={...block,columns:cols??block.columns};
      if(!validRows(revised,input.cells))return fail();
      block.columns=cols?.slice()??block.columns;block.cells=input.cells.map(r=>r.slice());p.layoutUndo=undefined;return bump(p);
    }
    case 'create_near_plan_task':case 'link_near_plan_task':case 'unlink_near_plan_task':case 'schedule_near_plan_task': {
      if(block&&(block.type!=='list'||!block.actionable))return fail();
      const create=c.op==='create_near_plan_task', link=c.op==='link_near_plan_task', unlink=c.op==='unlink_near_plan_task';
      const task=b.tasks.find(t=>t.id===c.taskId&&t.kind!=='goal');
      if(!create&&(!task||!link&&!p.taskIds.includes(task.id)))return fail('NOT_FOUND');
      if((create||link)&&p.taskIds.length>=250&&(!task||!p.taskIds.includes(task.id)))return fail();
      if(unlink&&task){
        if(block)block.taskIds=block.taskIds.filter(id=>id!==task.id);
        else{p.taskIds=p.taskIds.filter(id=>id!==task.id);for(const x of p.blocks)x.taskIds=x.taskIds.filter(id=>id!==task.id);}
        p.layoutUndo=undefined;return bump(p);
      }
      const modify=c.op==='schedule_near_plan_task'||create&&!!(input?.start||input?.end||input?.time);
      const dates=modify?schedule(input?.start??'',input?.end??'',input?.time??''):undefined;
      if(modify&&!dates)return fail();
      if(create){
        if(c.taskId||c.state&&(c.state==='完成'||!nearBoardStates.includes(c.state)))return fail();
        const made=applyWant(b,{op:'save_want_item',title,drawerId:p.drawerId||'u',itemKind:'item'},at,rt);
        if(made.code!=='OK'||!made.entityId)return made;
        const t=b.tasks.find(v=>v.id===made.entityId)!;if(dates)t.nearSchedule=dates;
        if(c.state&&c.state!=='想做')applyWant(b,{op:'set_want_state',targetId:t.id,state:c.state},at,rt);
        p.taskIds.push(t.id);if(block)block.taskIds.push(t.id);bump(p);return ok(t.id);
      }
      if(task&&link){
        if(!p.taskIds.includes(task.id))p.taskIds.push(task.id);
        if(block&&!block.taskIds.includes(task.id))block.taskIds.push(task.id);
        return bump(p);
      }
      if(task&&dates){
        if(input?.taskUpdatedAt!==(task.updatedAt??0))return fail('CONFLICT');
        task.nearSchedule=dates.start?dates:undefined;task.updatedAt=Math.max(at,(task.updatedAt??0)+1);return bump(p);
      }
      return fail();
    }
    default:return fail();
  }
}
