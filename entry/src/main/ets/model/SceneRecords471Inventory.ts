import type { EnginePresetInstance, EngineState, EngineSubject, EngineObservationRevision } from './LifeEngineTypes';
import type { EnginePresetView } from './EnginePresetView';
import type { PresetField } from './EnginePresetCatalog';
import type { PresetTxn } from './EnginePresetApplication';
import { need, reject } from './EnginePresetApplication.ts';
import { action, choice, config, conflict, event, facts, field, group, missing, numeric, row, undo } from './SceneRecords471Common.ts';
import type { Defaults } from './SceneRecords471Common';

const basis=(v?:string)=>choice('basis','库存口径',['sealed','total'],['未开封储备','全部剩余量'],v);
const quantity=(key:string,label:string,optional=false)=>field(key,label,'number',undefined,optional);
function settings(d:Defaults):PresetField[]{return [field('unit','计量单位','text',d.unit),basis(d.basis),...(d.observeOnly?[]:[quantity('threshold','补货线（含等于）')]),quantity('qty','实际盘点数量（未知留空）',true)];}
export function inventorySetup(d:Defaults):PresetField[]{return [field('object','物品','text',d.object),...settings(d)];}
// Integer thousandths in projections: never convert between packages, grams or open/sealed stock.
function amount(x:PresetTxn,k:string,positive=false):number{const n=x.n(k,0,1000000000,false);need(/^\d+(\.\d{1,3})?$/.test(x.val(k))&&(!positive||n>0));return n;}
export function stockEpoch(x:PresetTxn,d:Defaults):void{
  const unit=x.label('unit'),scope=x.val('basis');need(unit.length<=16&&['sealed','total'].includes(scope));
  const c=config(x.p);if(!d.observeOnly)c.threshold=String(amount(x,'threshold'));
  const ep:EngineSubject={id:x.fresh('epoch'),title:unit,group:x.id('epochs'),phase:scope,revision:0};x.define(ep);
  if(x.val('qty'))numeric(x,ep.id,'d471Initial',amount(x,'qty'),'d471Qty');
}
interface Order { id:string; remaining:number }
interface Ledger { qty?:number; orders:Order[]; last?:EngineObservationRevision; canUndo:boolean; history:EngineObservationRevision[] }
function ledger(e:EngineState,ep:EngineSubject):Ledger{
  const ids=new Set([ep.id,...e.subjects.filter(t=>t.group===ep.id).map(t=>t.id)]);
  const all=facts(e,id=>ids.has(id));const after=new Map(all.filter(r=>r.observation.metric==='d471After').map(r=>[r.observation.id,r.observation.value!]));
  const ops=all.filter(r=>r.observation.metric!=='d471After'),orders=new Map<string,number>();let q:number|undefined;
  for(const r of ops){const o=r.observation,n=Math.round((o.value??0)*1000);
    switch(o.metric){
      case 'd471Initial':case 'd471Set':q=n;break;
      case 'd471Unknown':q=undefined;break;
      case 'd471Plus':if(q!==undefined)q+=n;break;
      case 'd471Minus':if(q!==undefined)q-=n;break;
      case 'd471Order':orders.set(o.subjectId,n);break;
      case 'd471Cancel':orders.set(o.subjectId,0);break;
      case 'd471Receive':orders.set(o.subjectId,(orders.get(o.subjectId)??0)-n);q=q===undefined?(after.has(o.id+':after')?Math.round(after.get(o.id+':after')!*1000):undefined):q+n;break;
    }
  }
  const latest=e.observations.filter(r=>ids.has(r.observation.subjectId)).slice(-1)[0],last=ops.slice(-1)[0];
  return {qty:q===undefined?undefined:q/1000,orders:Array.from(orders,([id,n])=>({id,remaining:n/1000})).filter(o=>o.remaining>0),last,canUndo:!!last&&last.observation.metric!=='d471Initial'&&!latest?.voided,history:ops};
}
function low(l:Ledger,p:EnginePresetInstance,d:Defaults):boolean{return !d.observeOnly&&l.qty!==undefined&&l.qty<=Number(config(p).threshold);}
export function stockGate(x:PresetTxn,d:Defaults):void{
  const ep=group(x.e,x.p,'epochs').slice(-1)[0],l=ledger(x.e,ep),t=x.subject(x.id('main'));
  const phase=l.orders.length?'ordered':low(l,x.p,d)?'low':'quiet';if(t.phase!==phase)x.change(t,{phase});
}
export function inventoryAct(x:PresetTxn,d:Defaults):void{
  const ep=group(x.e,x.p,'epochs').slice(-1)[0],l=ledger(x.e,ep),a=x.r.action;
  if(a==='d471StockUnit'){need(!l.orders.length,conflict);need(x.val('unit')!==ep.title||x.val('basis')!==ep.phase);stockEpoch(x,d);}
  else if(a==='d471StockUndo'){
    if(!l.canUndo||!l.last)reject(conflict);
    const companion=l.last.observation.id+':after';for(const r of l.last.observation.metric==='d471Receive'?facts(x.e,id=>id===ep.id).filter(r=>r.observation.id===companion):[])undo(x,r);
    undo(x,l.last);
  }else if(a==='d471Unknown')event(x,ep.id,'d471Unknown','unknown');
  else if(a==='d471Receive'||a==='d471Cancel'){
    const o=l.orders.find(o=>o.id===x.r.target);if(!o)reject(missing);
    if(a==='d471Cancel')event(x,o.id,'d471Cancel','cancelled');else{
      const n=amount(x,'amount',true);need(n<=o.remaining,conflict);const after=l.qty===undefined?amount(x,'actualQty'):undefined;
      const id=numeric(x,o.id,'d471Receive',n,'d471Qty');if(after!==undefined)numeric(x,ep.id,'d471After',after,'d471Qty',x.now,id+':after');
    }
  }else if(a==='d471Order'){
    const n=amount(x,'amount',true),id=x.fresh('order');x.define({id,title:'在途订单',group:ep.id,revision:0});numeric(x,id,a,n,'d471Qty');
  }else if(a==='d471Set'||a==='d471Plus'||a==='d471Minus'){
    const n=amount(x,'amount',a!=='d471Set');if(a!=='d471Set')need(l.qty!==undefined&&(a!=='d471Minus'||n<=l.qty),conflict);numeric(x,ep.id,a,n,'d471Qty');
  }else reject();stockGate(x,d);
}
const labels:Record<string,string>={d471Initial:'首次盘点',d471Set:'实际盘点',d471Unknown:'标记未知',d471Plus:'入库',d471Minus:'取用',d471Order:'下单',d471Cancel:'取消在途',d471Receive:'实收'};
export function inventoryView(v:EnginePresetView,e:EngineState,p:EnginePresetInstance,d:Defaults):void{
  const epochs=group(e,p,'epochs'),ep=epochs[epochs.length-1];if(!ep)return;const l=ledger(e,ep),unit=ep.title;
  v.status=l.qty===undefined?'库存待核实':low(l,p,d)?l.orders.length?'已下单，等待收货':'达到补货线':'库存已记录';
  v.headline=l.qty===undefined?'库存未知':l.qty+' '+unit;v.lines.push((ep.phase==='sealed'?'未开封储备':'全部剩余量')+' · '+v.headline,d.observeOnly?'仅核实余量':'补货线 '+config(p).threshold+' '+unit,'在途 '+(l.orders.reduce((n,o)=>n+Math.round(o.remaining*1000),0)/1000)+' '+unit);
  const f=[quantity('amount','实际数量（'+unit+'）')];v.actions.push(action('Set','实际盘点',f));
  if(l.qty!==undefined)v.actions.push(action('Plus','入库',f),action('Minus','取用',f));
  v.actions.push(action('Order','已下单',f),action('Unknown','标记库存未知'));
  if(l.canUndo)v.actions.push(action('StockUndo','撤销最近一次库存操作'));
  if(!l.orders.length)v.actions.push(action('StockUnit','更换单位或口径（重新盘点）',settings({...d,unit,basis:ep.phase})));
  for(const o of l.orders)v.rows.push(row(o.id,'在途订单','剩余 '+o.remaining+' '+unit,[action('Receive','确认实收',l.qty===undefined?[...f,quantity('actualQty','收货后实际总库存')]:f,o.id),action('Cancel','取消未收部分',[],o.id)]));
  for(const scope of epochs.slice().reverse())for(const r of (scope===ep?l:ledger(e,scope)).history.slice().reverse()){
    const o=r.observation;v.rows.push(row(o.id,labels[o.metric]??o.metric,(scope===ep?'':'旧口径 · ')+(o.value===undefined?'':o.value+' '+scope.title)));
  }
}
// Public lifecycle guard. Never infer procurement completion from a stock count, threshold, or reminder case.
export function recordsHasPendingOrders(e:EngineState,p:EnginePresetInstance):boolean{
  if(p.presetId==='LS-249'){
    const orders=facts(e,k=>k===p.id+':main').filter(r=>r.observation.metric==='inventory_order');
    return e.cases.some(c=>c.policyId===p.id+':stock'&&c.status==='open'&&orders.some(r=>r.observation.at>=c.openedAt));
  }
  return group(e,p,'epochs').some(ep=>ledger(e,ep).orders.length>0);
}
