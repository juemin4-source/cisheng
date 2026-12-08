import type { LifeBook } from './Journal';
import type { EnginePresetInstance, EngineState, EngineSubject } from './LifeEngineTypes';
import type { EnginePresetView } from './EnginePresetView';
import type { PresetAction, PresetField } from './EnginePresetCatalog';
import { batch3Action, batch3Forms } from './PlusBatch3Catalog.ts';
import { B3_DAY,b3BreakTarget,b3CollisionToken,b3Conflicts,b3Day,b3Gaps,b3IsMonthly,b3Schedule,b3Slot } from './PlusBatch3.ts';
import { b3ReportAllows,b3TurnInfo } from './PlusBatch3Application.ts';
import { HistoryAccess, historyRecords } from './History.ts';
import { traceTime } from './Journal.ts';
const when=(at:number|undefined):string=>at?new Date(at).toLocaleString('zh-CN',{hour12:false}):'未设置';
const money=(amount:number|undefined,currency:string):string=>amount===undefined?'金额待核实':`${currency} ${(amount/100).toFixed(2)}`;
const result=(key:string|undefined):string=>({done:'已确认',unknown:'不确定',skipped:'未服用',removed:'已撤销安排',ok:'暂不需要护理',needs:'需要护理',cared:'已护理',undo:'撤销完成',accepted:'已接手',returned:'已交回',paid:'记录实付',verified:'已核实金额',paid_off:'确认提前结清',left:'实际离职',rescheduled:'已调整搬家日',delivered:'已实际交付',delayed:'延后提醒',cancelled:'确认已取消',intend:'打算取消',keep:'继续保留',not_done:'未达成',omit:'这天不记',rest:'准备休息',skip:'本轮略过',delay:'稍后提醒'} as Record<string,string>)[key??'']??'已记录';
export function batch3View(book:LifeBook,e:EngineState,p:EnginePresetInstance,s:EngineSubject,now:number,v:EnginePresetView):void{
  const c=p.batch3;if(!c)return;const id=p.id,kind=p.presetId;
  const add=(a:string,label:string,target?:string,fields?:PresetField[]):void=>{if(v.active)v.actions.push(batch3Action(a,label,target,fields));};
  const row=(key:string,label:string,detail:string,actions:PresetAction[]=[],page?:string,sourceId?:string):void=>{
    v.rows.push({id:key,label,detail,actions:v.active?actions:[],page,sourceId});
  };
  const fields=(act:string,key:string,initial:string):PresetField[]=>batch3Forms[act].map(x=>x.key===key?{...x,initial}:x);
  const children=(group:string):EngineSubject[]=>e.subjects.filter(t=>t.group===id+':'+group);
  const facts=(subject:string,metric:string)=>e.observations.filter(o=>!o.voided&&o.observation.subjectId===subject&&o.observation.metric===metric).slice().reverse();
  const history=(subject:string,metric:string):void=>{
    for(const o of facts(subject,metric).slice(0,50))row(o.observation.id,result(o.observation.outcome),when(o.observation.at)+(o.observation.memo?' · '+o.observation.memo.replace('\n',' · '):''));
  };
  const remind=e.policies.find(t=>t.id===id+':b3digest');
  const receipts=e.receipts.filter(r=>r.policyId===remind?.id).slice().reverse();
  const ask=(key:string,label:string,target?:string):PresetAction=>batch3Action(key,label,target);
  switch(kind){
    case 'LS-239':case 'LS-030':{
      const feed=kind==='LS-239';v.headline=s.title;
      v.lines.push(`计划：${when(s.startAt)} 起${s.endAt?'，至 '+when(s.endAt):''}`);
      const summary=facts(s.id,'b3_plan_memo')[0]?.observation.memo;if(summary)v.lines.push('我的备忘 · '+summary);
      for(const item of children('routine')){
        const at=item.plannedAt??0,minute=new Date(at+c.offset*60000).toISOString().slice(11,16);
        row(item.id,feed?item.title+' · '+minute:minute,'每日计划');
      }
      const cases=e.cases.filter(t=>t.policyId.startsWith(id+':')&&t.cycle.startsWith('calendar:')).slice().reverse();
      if(!cases.some(t=>t.status==='open'))v.lines.push('目前没有可确认的时点。');
      for(const item of cases.slice(0,60)){
        const fact=e.observations.find(t=>t.observation.id===item.completionId)?.observation;
        const label=e.subjects.find(t=>t.id===item.subjectId)?.title??v.title;
        row(item.id,label,when(Number(item.cycle.slice(9)))+' · '+(item.status==='open'?'待确认':fact?(feed&&fact.outcome==='done'?'已喂食':!feed&&fact.outcome==='done'?'已按计划服用':result(fact.outcome))+(fact.memo?' · '+fact.memo:''):'未确认'),
          item.status==='open'?[ask(feed?'b3Feed':'b3Dose',feed?'记录这餐':'记录这次',item.id)]:[]);
      }break;
    }
    case 'MY-catbath':
      v.headline=s.title+'的护理检查';
      for(const t of children('care')){
        const last=facts(t.id,'b3_care')[0]?.observation;
        row(t.id,t.title,last?result(last.outcome)+' · '+when(last.at):'尚未检查',[ask('b3Check','记录检查',t.id),ask('b3Care','记录实际护理',t.id)]);
        history(t.id,'b3_care');
      }break;
    case 'LS-391':
      v.headline=s.phase==='handoff_pending'?'等待接手确认':s.phase==='handoff_active'?'正在照护':'已交回';
      v.lines.push(`${s.title} · ${c.person??''} · ${when(s.startAt)} 至 ${when(s.endAt)}`);
      if(s.phase==='handoff_pending'&&now>=(s.startAt??Infinity)&&now<=(s.endAt??0))add('b3Accept','确认已接手');
      if(s.phase==='handoff_active')add('b3Return','确认已交回');
      for(const t of children('handoff'))row(t.id,t.title,t.phase==='done'?'已核实':'待核实',s.phase==='handoff_active'?[ask(t.phase==='done'?'b3UndoPart':'b3Part',t.phase==='done'?'撤销':'核实完成',t.id)]:[]);
      history(s.id,'b3_handoff');break;
    case 'MY-bill':case 'LS-314':{
      const all=e.obligations.filter(o=>o.subjectId===s.id).slice().sort((a,b)=>a.dueAt-b.dueAt),open=all.filter(o=>!o.cancelled&&(o.amountMinor===undefined||(o.settledMinor??0)<o.amountMinor));
      const paid=all.filter(o=>!o.cancelled&&o.id.startsWith(id+':period:')&&o.amountMinor!==undefined&&o.amountMinor===(o.settledMinor??0));
      v.headline=s.phase==='paid_off'?'已确认提前结清':open.length?'下一期待核实 · '+when(open[0].dueAt):'当前没有待核实账期';
      if(c.count&&s.phase!=='paid_off')v.lines.push(`共 ${c.count} 期 · 已结 ${paid.length} 期`);
      for(const o of all.filter(x=>x.id!==id+':payoff').slice(-36)){
        const editable=!o.cancelled&&s.phase==='billing';
        const actions=editable?[ask('b3Known','核实应付金额',o.id)]:[];
        if(editable&&(o.amountMinor===undefined||(o.settledMinor??0)<o.amountMinor))actions.push(ask('b3Due','记录实际付款',o.id));
        row(o.id,when(o.dueAt),o.cancelled?'未来账期已取消':money(o.amountMinor,o.currency)+' · 已付 '+money(o.settledMinor??0,o.currency),actions);
      }
      if(kind==='LS-314'&&s.phase==='billing'&&paid.length<(c.count??0))add('b3PaidOff','确认实际提前结清');
      history(s.id,'b3_bill');const payoff=all.find(o=>o.id===id+':payoff');if(payoff)row(payoff.id,'结清付款',money(payoff.settledMinor,payoff.currency));break;
    }
    case 'LS-325':{
      const people=children('split');v.headline=people.length+' 人共同分摊';v.lines.push(people.map(t=>`${t.title} ${Number(t.phase)/100}%`).join('、'));
      add('b3Split','记一笔共同支出',undefined,batch3Forms.b3Split.map(f=>f.key==='person'?{...f,kind:'choice',options:people.map(t=>({id:t.title,label:t.title})),initial:people[0]?.title}:f));
      for(const bill of children('bills').slice().reverse().slice(0,25)){
        const o=e.obligations.find(z=>z.id===bill.id),payer=facts(bill.id,'b3_split')[0]?.observation.memo;
        row(bill.id,bill.title,when(bill.actualAt)+' · '+(payer??'')+'实付 '+money(o?.amountMinor,c.currency??'CNY'));
        for(const part of e.subjects.filter(t=>t.group===bill.id)){
          const amount=facts(part.id,'b3_share_minor')[0]?.observation.value;
          row(part.id,part.title,money(amount,c.currency??'CNY')+' · '+(part.phase==='settled'?'已结':'待结'),part.phase==='pending'?[ask('b3Settle','确认已结算',part.id)]:[]);
          for(const h of facts(part.id,'b3_settle'))row(h.observation.id,'结算确认',when(h.observation.at));
        }
      }break;
    }
    case 'LS-352':{
      const active=children('subs').filter(t=>t.phase!=='cancelled'),totals=new Map<string,number>();let unknown=0;
      v.headline=active.length+' 个尚未确认取消的订阅';add('b3Sub','添加订阅');
      for(const t of children('subs').slice().sort((a,b)=>(a.endAt??Infinity)-(b.endAt??Infinity))){
        const [currency,period]=(facts(t.id,'b3_sub_config')[0]?.observation.memo??'CNY|month').split('|');
        const amount=facts(t.id,'b3_sub_minor')[0]?.observation.value;
        if(t.phase!=='cancelled'){if(amount===undefined)unknown++;else totals.set(currency,(totals.get(currency)??0)+amount*(period==='month'?12:1));}
        row(t.id,t.title,when(t.endAt)+' · '+money(amount,currency)+(period==='month'?'/月':'/年')+' · '+(t.phase==='unknown'?'待核实':result(t.phase)),
          t.phase==='cancelled'?[ask('b3SubState','更正状态',t.id)]:[ask('b3SubState','核对去留',t.id),ask('b3SubDate','调整续费日',t.id)]);
        history(t.id,'b3_sub_state');
      }
      totals.forEach((value,currency)=>v.lines.push('年费估算 · '+money(value,currency)));if(unknown)v.lines.push(`${unknown} 项费用未知`);break;
    }
    case 'LS-084':case 'LS-083':{
      const spans=b3Schedule(e,book,p.roomId),free=kind==='LS-084',from=free?Math.max(s.startAt??now,now):now,to=free?s.endAt??now:now+(p.windowDays??14)*B3_DAY;
      const known=spans.filter(t=>t.to>from&&t.from<to);add('b3Appointment','登记已有安排');
      if(!known.length)v.headline='这个时窗没有可计算的安排';
      else if(free){
        const gaps=b3Gaps(spans,from,to,c.minutes??30,c.buffer??0);v.headline=gaps.length?`${gaps.length} 段已知空档`:'没有满足条件的已知空档';
        for(const g of gaps){
          const selection=batch3Forms.b3Reserve.map(f=>f.key==='start'?{...f,initial:String(g.from<=now?Math.ceil((now+60000)/60000)*60000:g.from)}:f.key==='end'?{...f,initial:String(Math.min(g.to,Math.max(g.from,Math.ceil((now+60000)/60000)*60000)+(c.minutes??30)*60000))}:f);
          row('gap:'+g.id,'候选空档',when(g.from)+' 至 '+when(g.to),[batch3Action('b3Reserve','预留这段时间',g.id,selection)]);
        }
      }else{
        const seen=new Set(facts(s.id,'b3_conflict').map(r=>r.observation.memo));
        const conflicts=b3Conflicts(spans,from,to,c.buffer??0).filter(t=>!seen.has(b3CollisionToken(t)));v.headline=conflicts.length?`${conflicts.length} 组已知冲突`:'未发现未确认的冲突';
        for(const t of conflicts)row(t.id,t.left.title+' × '+t.right.title,when(t.from)+' 至 '+when(t.to),[ask('b3Dismiss','知道了，保留重叠',t.id)]);
      }
      v.lines.push(`只检查本聊天 ${known.length} 个已登记区间 · 不读取系统日历`);
      for(const a of known){
        const edit=batch3Forms.b3MoveSlot.map(f=>({...f,initial:f.key==='name'?a.title:f.key==='start'?String(a.from):String(a.to)}));
        row(a.id,a.title,when(a.from)+' 至 '+when(a.to),a.owner===id?[batch3Action('b3MoveSlot','手动调整时段',a.id,edit),ask('b3RemoveSlot','撤销这个安排',a.id)]:[],a.owner===id?undefined:'presetEngine',a.owner===id?undefined:a.owner);
      }
      break;
    }
    case 'LS-017':case 'LS-016':{
      const target=b3BreakTarget(e,book);
      v.headline=target?.subject.id===s.id?(target.at<=now?'可以歇一下':'计时进行中'):'等待所选抽屉计时';
      v.lines.push(`计时 ${c.minutes??0} 分钟后提醒 · 建议休息 ${c.rest??0} 分钟`);if(c.person)v.lines.push(c.person);
      if(!book.clock&&s.drawerId&&v.active)v.drawerId=s.drawerId;
      if(target?.subject.id===s.id&&target.at<=now){
        add('b3Break','处理这次提醒',target.key,batch3Forms.b3Break.map(f=>({...f,options:f.options?.filter(o=>!(o.id==='delay'&&target.delayed)&&!(o.id==='done'&&kind==='LS-017'))})));
      }else if(book.clock&&target&&target.subject.id!==s.id)v.lines.push('当前计时已由另一条休息规则负责。');
      for(const h of facts(s.id,'b3_break'))row(h.observation.id,result(h.observation.outcome),when(h.observation.at));break;
    }
    case 'LS-397':case 'LS-406':case 'LS-410':{
      const move=kind==='LS-397',exit=kind==='LS-406',parts=children(move?'move':exit?'exit':'sale'),todo=parts.filter(t=>t.phase!=='done').length;
      v.headline=move?'计划搬家 · '+when(s.endAt):exit?(s.actualAt?'实际离职 · '+when(s.actualAt):'计划离职 · '+when(s.endAt)):(s.actualAt?'已交付 · '+when(s.actualAt):s.title+' · 尚未交付');
      if(move)add('b3PlanMove','调整搬家时间');
      if(exit&&!s.actualAt)add('b3Left','确认实际离职');
      if(exit&&todo){add('b3Later','稍后跟进');v.lines.push('下次核实 · '+when(s.plannedAt));}
      if(!exit&&!move){
        const income=e.obligations.filter(t=>t.subjectId===s.id&&t.direction==='in'&&!t.cancelled);
        const received=income.reduce((n,o)=>n+(o.settledMinor??0),0);const currency=c.currency??'CNY';
        v.lines.push('约定 '+money(c.amount,currency)+' · 实收 '+money(received,currency));
        if(!s.actualAt&&!todo)add('b3Delivered','确认实际交付');if(c.amount===undefined||received<c.amount)add('b3Income','记录实际收款');
        for(const o of income.slice().reverse())row(o.id,'实收',money(o.settledMinor,currency)+' · '+when(o.dueAt));
        const linked=e.presets?.find(p=>p.id===c.source);if(linked)row(linked.id,'已关联车辆保养',s.actualAt?'已停止提醒，保留历史':linked.title??'车辆保养',[],'presetEngine',linked.id);
      }
      v.lines.push(`${todo} 项待核实`);
      for(const t of parts){row(t.id,t.title,(t.phase==='done'?'已核实':'待核实')+(move?' · '+when(t.plannedAt):''),kind==='LS-410'&&s.actualAt?[]:[ask(t.phase==='done'?'b3UndoPart':'b3Part',t.phase==='done'?'撤销确认':'确认完成',t.id)]);history(t.id,'b3_checklist');}
      history(s.id,move?'b3_move':exit?'b3_exit':'b3_sale');break;
    }
    case 'MY-rotation':{
      const turn=b3TurnInfo(e,id,now);v.headline=turn?'当前轮到 '+turn.title:'暂无参与人';
      v.lines.push('提醒时间 · '+when(s.plannedAt));v.lines.push('顺序 · '+children('rotation').map(t=>t.title).join(' → '));
      if((s.plannedAt??Infinity)<=now){add('b3Turn','记录实际执行人',undefined,fields('b3Turn','person',turn?.title??'我'));}
      add('b3Later','延后提醒');for(const h of facts(s.id,'b3_turn'))row(h.observation.id,'预定 → 实际',`${h.observation.memo??''} · ${when(h.observation.at)}`);history(s.id,'b3_delay');break;
    }
    case 'LS-149':{
      const days=c.days??7,latest=receipts[0];
      const edge=(at:number):number=>b3Slot(at,0,c.offset);
      const end=edge(latest?.dueAt??latest?.at??now),from=end-days*B3_DAY;
      const entries=historyRecords(book,now,new HistoryAccess(book,now)).filter(t=>t.trace?.drawer===s.drawerId);
      const inWindow=(l:number,r:number)=>entries.filter(t=>{
        const trace=t.trace;if(!trace)return false;
        if(trace.revisedTimingAt!==undefined)return trace.revisedTimingAt>=l&&trace.revisedTimingAt<r;
        return trace.spans.length>0?trace.spans.some(y=>y.from<r&&y.to>l):trace.at>=l&&trace.at<r;
      });
      const records=inWindow(from,end),pending=records.filter(t=>!t.trace?.confirmed).length;
      const total=records.reduce((n,t)=>n+(t.trace?.confirmed?traceTime(t.trace,from,end):0),0);
      v.headline=records.length===0?'这个区间没有时迹':records.length===pending?'时长待确认':`${(total/3600000).toFixed(1)} 小时`;
      v.lines.push(`${when(from)} 至 ${when(end)} · ${records.length} 条时迹 · ${pending} 条待确认`);
      if(!latest)v.lines.push('预览 · 最近完整日期');
      for(const t of records)row(t.id,t.title,t.trace?.confirmed?`${(traceTime(t.trace,from,end)/60000).toFixed(1)} 分钟`:'待确认',[],'trace',t.target);
      for(const r of receipts.slice(0,12)){
        const upper=edge(r.dueAt??r.at),lower=upper-days*B3_DAY,old=inWindow(lower,upper);
        const amount=old.reduce((n,t)=>n+(t.trace?.confirmed?traceTime(t.trace,lower,upper):0),0);
        row(r.key,'往期简报 · '+when(upper),`${old.length} 条时迹 · 已确认 ${(amount/3600000).toFixed(1)} 小时`,facts(s.id,'b3_seen').some(t=>t.observation.memo===r.key)?[]:[ask('b3Read','标记已查看',r.key)]);
      }break;
    }
    case 'LS-144':{
      const end=b3Slot(now,0,c.offset)+B3_DAY;
      const sources=(e.presets??[]).filter(t=>c.sources?.includes(t.id)&&b3ReportAllows(book,e,t,p.roomId,now));
      let shown=0;
      for(const t of sources){
        const cases=e.cases.filter(o=>o.policyId.startsWith(t.id+':')&&o.status==='open'&&e.policies.some(y=>y.id===o.policyId&&y.enabled!==false));
        const due=e.receipts.filter(r=>r.caseId&&cases.some(x=>x.id===r.caseId)).map(r=>r.dueAt??r.at);
        const obligations=e.obligations.filter(o=>o.subjectId.startsWith(t.id+':')&&!o.cancelled&&(o.amountMinor===undefined||(o.settledMinor??0)<o.amountMinor)&&o.dueAt<end).map(o=>o.dueAt);
        const cutoff=Math.min(...due,...obligations);const status=cutoff<b3Slot(now,0,c.offset)?'逾期':cutoff<end?'今天到期':'等待或进行中';
        row('yn:'+t.id,t.title??'生活委托',status,[],'presetEngine',t.id);shown++;
      }
      v.headline=shown?`${shown} 项已选委托`:'没有可显示的委托';break;
    }
    case 'MY-privatehabit':{
      const today=String(b3Day(now,c.offset)),all=facts(s.id,'b3_private'),current=all.find(r=>r.observation.memo===today);
      v.headline=current?(current.observation.outcome==='done'?'今天达成':result(current.observation.outcome)):'今天还没有记录';add('b3Private',current?'更改今天的记录':'记录今天');
      const days=new Set<string>();for(const r of all){const day=r.observation.memo??'';if(days.has(day))continue;days.add(day);row(r.observation.id,when(r.observation.at),r.observation.outcome==='done'?'达成':result(r.observation.outcome));}break;
    }
    case 'MY-fan':{
      const light=c.mode==='light';v.headline='来自模拟粉丝的纸条';v.lines.push(light?'“路过给你点个赞，今天也可以慢慢来。”':'“今天肯为自己留一点时间，就值得被看见。”');
      add(remind?.enabled===false?'b3FanResume':'b3FanPause',remind?.enabled===false?'恢复纸条':'暂停纸条');
      for(const r of receipts.slice(0,20))row(r.key,'模拟粉丝 · 本机纸条',when(r.at),facts(s.id,'b3_seen').some(t=>t.observation.memo===r.key)?[]:[ask('b3Read','标记已读',r.key)]);break;
    }
  }
  if(v.active)add('stop','停止这项委托（保留历史）');
}
