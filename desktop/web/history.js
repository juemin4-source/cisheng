import { lifeAmbient } from './workspace.js';

const kinds={time:'时迹',count:'计数',text:'聊天记录',letter:'信箱与日记',photo:'图片',object:'位置与物品',answer:'未来回答'};
const periods=['今日','本周','本月','今年','自选','全部'];
const weekdays=['日','一','二','三','四','五','六'];
const date=d=>new Date(`${d}T12:00:00Z`);
const day=d=>d.toISOString().slice(0,10);
const month=d=>d.slice(0,7);
const shift=(d,n)=>{const a=date(d);a.setUTCDate(a.getUTCDate()+n);return day(a);};
function monthShift(d,n){const a=date(`${month(d)}-01`);a.setUTCMonth(a.getUTCMonth()+n);return day(a);}
function bounds(pivot,period){
  if(period==='今日')return [pivot,pivot];
  if(period==='本周'){const start=shift(pivot,-(date(pivot).getUTCDay()+6)%7);return [start,shift(start,6)];}
  if(period==='本月')return [`${month(pivot)}-01`,shift(monthShift(pivot,1),-1)];
  if(period==='今年')return [`${pivot.slice(0,4)}-01-01`,`${pivot.slice(0,4)}-12-31`];
  return ['',''];
}
const number=n=>new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format(n);
const duration=ms=>{const m=Math.max(0,Math.floor(ms/60000));return m>=60?`${Math.floor(m/60)} 小时 ${m%60} 分`:(m?`${m} 分`:`${Math.floor(Math.max(0,ms)/1000)} 秒`);};
function h(tag,cls,...args){const e=document.createElement(tag);if(cls)e.className=cls;e.append(...args.flat(Infinity).filter(x=>x!=null&&x!==false));return e;}
const text=(s,cls='history-muted')=>h('p',cls,s);
const box=(...c)=>h('section','history-box',c);
const row=(...c)=>h('div','history-row',c);
function btn(label,action,{selected,disabled,title,cls=''}={}){const e=h('button',`history-btn ${cls}`,label);e.type='button';e.disabled=!!disabled;if(selected!==undefined)e.setAttribute('aria-pressed',selected);if(title)e.setAttribute('aria-label',title);e.addEventListener('click',action);return e;}
function picker(label,options,value,action){const s=h('select','');for(const [v,t] of options){const o=new Option(t,v);s.add(o);}s.value=value;s.addEventListener('change',()=>action(s.value));return h('label','history-field',label,s);}
function input(label,type,value,props={}){const e=h('input','');Object.assign(e,{type,value,...props});return [h('label','history-field',label,e),e];}
const callout=(title,body,...actions)=>h('div','history-empty',h('h3','',title),text(body),actions);

export function createHistoryUI({root,request,post,getToday,active,exit,visit,authLost}){
  let state=null, stack=[], view=null, detail=null, serial=0, pendingChange=false, refreshQueued=false, returnFocus, pollBusy=false;
  const workspace=()=>document.getElementById('workspace');
  const today=()=>view?.today||getToday();
  const url=p=>`/ui/v2/history?${new URLSearchParams(Object.entries(p).filter(([,v])=>v!==''&&v!==undefined&&v!==false))}`;
  const defaults=d=>({page:'browse',mode:'day',selected:d,pivot:d,period:'今日',from:'',to:'',q:'',source:'',kind:'',tool:'',category:'',status:'',observation:'',unit:'',weekDay:'',favorite:false,offset:0,compareFrom:'',compareTo:''});
  const range=()=>state.period==='自选'?[state.from,state.to]:bounds(state.pivot,state.period);
  function params(){
    if(state.page==='detail'||state.page==='edit')return {id:state.id};
    if(['privacy','add'].includes(state.page))return {view:'setup'};
    const [from,to]=range();
    return {day:state.page==='browse'&&state.mode==='day'?state.selected:'',from,to,q:state.q,source:state.source,kind:state.kind,tool:state.tool,category:state.category,state:state.status,observation:state.observation,unit:state.unit,weekDay:state.weekDay,
      favorite:state.favorite?'1':'',offset:state.offset??0,view:['stats','counter'].includes(state.page)?'stats':'',compareFrom:state.page==='stats'?state.compareFrom:'',compareTo:state.page==='stats'?state.compareTo:''};
  }
  function focus(){root.querySelector('h2')?.focus({preventScroll:true});}
  function draw(backScroll=null,focusHeading=false){
    if(!active()||!state)return;
    const y=workspace().scrollTop;
    if(!view&&!['detail','edit'].includes(state.page))return;
    const heading={browse:'历史回顾',stats:'统计与观察',privacy:'可见性与权限',edit:'修正时迹',add:'补记时迹',counter:'计数与积累',detail:detail?`${kinds[detail.kind]}详情`:'原始记录',date:'定位日期'}[state.page];
    const header=h('header','history-head',row(btn('‹ 返回',back),h('h2','',heading),h('div','history-head-tools',state.page==='browse'?[
      btn('搜索',()=>push({page:'browse',mode:'range',period:'全部',search:true,q:'',tool:'',category:'',status:''}) ),btn('可见性与权限',()=>push({page:'privacy'}))]:null)));
    header.querySelector('h2').tabIndex=-1;
    root.replaceChildren(header,{browse,stats,counter:counterHistory,privacy,detail:recordDetail,edit:editTrace,add:editTrace,date:datePicker}[state.page]());
    workspace().scrollTop=backScroll??y;
    if(focusHeading)focus();
    if(state.search&&state.page==='browse'&&focusHeading)root.querySelector('[type=search]')?.focus({preventScroll:true});
  }
  function loading(){root.replaceChildren(h('header','history-head',row(btn('‹ 返回',back),h('h2','','历史回顾'))),h('p','history-muted','正在读取可见的历史记录…'));root.setAttribute('aria-busy','true');}
  async function load({append=false,scroll=null,heading=false,quiet=false}={}){
    if(!state||!active())return;
    const n=++serial, page=state.page;
    if(page==='date'){draw(scroll,heading);return;}
    if(!quiet&&!append)loading();
    try {
      const {payload}=await request(url(params()));
      if(n!==serial||!active())return;
      if(page==='detail'||page==='edit')detail=payload;
      else if(append){view={...payload,entries:[...view.entries,...payload.entries]};}
      else view=payload;
      draw(scroll,heading);
    } catch(e){
      if(n!==serial||!active())return;
      if(e.message==='LOGIN_REQUIRED'){authLost();return;}
      if(quiet){if(['detail','edit'].includes(page)&&e.message==='NOT_FOUND'){detail=null;draw();}else if(page!=='detail')root.replaceChildren(row(btn('‹ 返回',back),h('h2','','历史回顾')),callout('无法核验可见性','刷新失败，已隐藏旧结果。',btn('重新加载',()=>void load({heading:true}))));return;}
      if(append)state.offset=Math.max(0,state.offset-60);
      if(['detail','edit'].includes(page)&&e.message==='NOT_FOUND'){detail=null;draw(scroll,heading);return;}
      root.replaceChildren(row(btn('‹ 返回',back),h('h2','','历史回顾')),callout(e.message==='NOT_FOUND'?'当前服务还未载入历史模块':'暂时无法读取历史',e.message==='NOT_FOUND'?'请在电脑上重启《此生》的本地服务，再刷新页面。':'返回聊天不会丢失原来的输入。',btn('重新加载',()=>void load({heading:true}))));
    } finally {if(n===serial)root.removeAttribute('aria-busy');}
  }
  function open(options={}){
    state=defaults(getToday());stack=[];view=null;detail=null;
    if(options.range)Object.assign(state,{mode:'range',period:'全部',kind:options.kind??''});
    if(options.id){stack.push({state:{...state},scroll:0});Object.assign(state,{page:'detail',id:options.id});}
    void load({scroll:0,heading:true});
  }
  function reset(){++serial;state=null;stack=[];view=null;detail=null;pendingChange=false;returnFocus=null;root.replaceChildren();root.removeAttribute('aria-busy');}
  function patch(values,{top=false,repaint=false}={}){const scroll=top?0:workspace().scrollTop;state={...state,offset:0,...values};if(repaint){draw(scroll);return;}void load({scroll});}
  function push(values){stack.push({state:{...state,offset:0},scroll:workspace().scrollTop});state={...state,offset:0,...values};void load({scroll:0,heading:true});}
  function back(){
    const item=stack.pop();if(!item){reset();exit();return;}
    state=item.state;void load({scroll:item.scroll,heading:true});
  }
  function suspend(){returnFocus=workspace().scrollTop;++serial;}
  function resume(){if(state)void load({scroll:returnFocus??workspace().scrollTop,heading:true});}
  function refresh(){
    // State sync arrives for other devices too; only replace currently painted facts when a fresh response differs.
    if(!state||!active()||['date','edit','add'].includes(state.page)||pendingChange||root.hasAttribute('aria-busy'))return;
    if(pollBusy){refreshQueued=true;return;}
    const q=params(), turn=serial;pollBusy=true;
    if(q.offset)q.offset=0;
    void request(url(q)).then(({payload})=>{
      if(turn!==serial||!active())return;
      const previous=state.page==='detail'?detail:view;
      if(JSON.stringify(previous)===JSON.stringify(payload)||state.offset&&JSON.stringify(previous?.entries.slice(0,60))===JSON.stringify(payload.entries)&&JSON.stringify(previous?.stats)===JSON.stringify(payload.stats)&&JSON.stringify(previous?.sources)===JSON.stringify(payload.sources)&&previous?.total===payload.total)return;
      if(state.page==='detail')detail=payload;else{state.offset=0;view=payload;}
      draw();
    }).catch(e=>{if(turn!==serial||!active())return;if(e.message==='LOGIN_REQUIRED')authLost();else if(state.page==='detail'&&e.message==='NOT_FOUND'){detail=null;draw();}}).finally(()=>{pollBusy=false;if(refreshQueued){refreshQueued=false;refresh();}});
  }
  const openItem=r=>push({page:'detail',id:r.id});
  const attrs=()=>({kind:'',source:'',tool:'',category:'',status:'',observation:'',unit:'',weekDay:'',q:'',search:false,favorite:false,period:'今日',from:'',to:'',compareFrom:'',compareTo:''});
  const setDate=d=>{if(d&&d<=today())patch({...attrs(),mode:'day',selected:d,pivot:d});};
  const saveDate=d=>{if(d&&d<=today()){stack.pop();state={...defaults(d)};void load({scroll:0,heading:true});}};
  function moveMonth(n){const m=month(monthShift(state.selected,n));if(m>month(today()))return;setDate(view.days.filter(d=>month(d)===m).at(-1)||`${m}-01`);}
  function calendar(){
    const d=state.selected,a=date(d), m=month(d),start=`${m}-01`,offset=(date(start).getUTCDay()+6)%7, yes=new Set(view.days), count=date(shift(monthShift(d,1),-1)).getUTCDate();
    const cells=[...['一','二','三','四','五','六','日'].map(x=>h('span','history-weekday',x)),...Array.from({length:offset},()=>h('span','history-blank'))];
    for(let i=1;i<=count;i++){
      const k=`${m}-${String(i).padStart(2,'0')}`;
      const el=btn(String(i),()=>setDate(k),{selected:k===d,disabled:k>today(),title:`${k}${yes.has(k)?' 有记录':''}${k===today()?' 今天':''}`,cls:`history-day${yes.has(k)?' has-record':''}${k===today()?' is-today':''}`});
      if(k===today())el.setAttribute('aria-current','date');cells.push(el);
    }
    return box(h('div','history-cal-head',btn('‹',()=>moveMonth(-1),{title:'上个月'}),btn(`${a.getUTCFullYear()} 年 ${a.getUTCMonth()+1} 月 ▾`,()=>push({page:'date',year:a.getUTCFullYear()}),{title:'定位日期 · 年份与月份'}),btn('›',()=>moveMonth(1),{title:'下个月',disabled:m>=month(today())})),
      h('div','history-calendar',cells),h('div','history-between',text('● 有记录的日期'),btn('今天',()=>setDate(today()))));
  }
  function datePicker(){
    const y=state.year,max=Number(today().slice(0,4));
    const [d,f]=input('直接跳转日期','date',state.selected,{min:'1000-01-01',max:today(),required:true});
    const [year,yearField]=input('年份','number',y,{min:1000,max,step:1});
    yearField.addEventListener('change',()=>{if(yearField.checkValidity())patch({year:Number(yearField.value)},{repaint:true});});
    const form=h('form','history-row',d,h('button','history-btn','跳转'));form.addEventListener('submit',e=>{e.preventDefault();saveDate(f.value);});
    return box(form,row(btn('‹',()=>patch({year:y-1},{repaint:true}),{disabled:y<=1000,title:'上一年'}),year,btn('›',()=>patch({year:y+1},{repaint:true}),{disabled:y>=max,title:'下一年'})),h('div','history-months',Array.from({length:12},(_,i)=>{
      const m=`${y}-${String(i+1).padStart(2,'0')}`,days=view.days.filter(k=>month(k)===m);
      const b=btn(`${i+1} 月`,()=>saveDate(days.at(-1)||`${m}-01`),{disabled:m>month(today())});b.append(h('small','',days.length?`${days.length} 天有记录`:'无记录'));return b;
    })));
  }
  function factRow(r){
    const meta=r.kind==='time'?(r.confirmed?duration(r.windowMs):r.status==='excluded'?'已排除统计':'时长待核对'):r.kind==='count'?`${r.amount>0?'+':''}${number(r.amount)} ${r.unit}`:r.kind==='answer'?'过去留下的表达 · 不计入事实统计':'';
    const timeLabel=r.day===r.localDay?r.clock:'跨日';
    const el=btn([h('span','history-fact-top',`${timeLabel?timeLabel+' · ':''}${r.sourceName} · ${kinds[r.kind]}${r.favorite?' · ★':''}`),h('strong','',r.title),r.body?text(r.body,'history-fact-body'):null,meta?h('small','history-fact-meta',meta):null],()=>openItem(r),{cls:'history-fact'});
    return el;
  }
  function timeline(dayMode=false){
    const entries=view.entries??[], wrap=h('div','history-timeline');
    if(!entries.length){wrap.append(dayMode?callout('这一天没有留下记录','不代表这一天什么也没发生。',view.days.length?btn('回到最近有记录的一天',()=>setDate(view.days.at(-1))):null):callout('没有符合条件的记录','可以换个区间、来源或关键词再试。',btn('清除筛选',()=>patch({...attrs(),period:'全部'}))));return wrap;}
    let last='';for(const r of entries){if(!dayMode&&last!==r.day){wrap.append(h('div','history-day-divider',h('h3','',r.day),btn('回到这一天',()=>push({...attrs(),page:'browse',mode:'day',selected:r.day,pivot:r.day}))));last=r.day;}wrap.append(factRow(r));}
    if(entries.length<view.total)wrap.append(btn('加载更多记录',e=>{if(root.hasAttribute('aria-busy'))return;root.setAttribute('aria-busy','true');state.offset+=60;void load({append:true});}));
    return wrap;
  }
  function stepRange(n){
    const p=state.period,d=state.pivot;
    const next=p==='今日'?shift(d,n):p==='本周'?shift(d,7*n):p==='本月'?monthShift(d,n):`${Number(d.slice(0,4))+n}-01-01`;
    if(next<=today())patch({pivot:next});
  }
  function rangeControls(withSearch){
    const [from,to]=range(),p=state.period;
    const controls=[row(periods.map(x=>btn(x,()=>patch({period:x,...(x==='自选'?{from:from||state.pivot,to:(to&&to<today()?to:today())}: {})}),{selected:p===x})))];
    if(p==='自选'){
      const [labelA,a]=input('开始日期','date',state.from,{max:today(),required:true});const [labelB,b]=input('结束日期','date',state.to,{max:today(),required:true});
      const form=h('form','history-row',labelA,labelB,h('button','history-btn','应用区间'));form.addEventListener('submit',e=>{e.preventDefault();if(a.value>b.value){b.setCustomValidity('结束日期不能早于开始日期');b.reportValidity();return;}patch({from:a.value,to:b.value});});b.addEventListener('input',()=>b.setCustomValidity(''));a.addEventListener('input',()=>b.setCustomValidity(''));controls.push(form);
    } else if(from)controls.push(h('div','history-between',btn('‹',()=>stepRange(-1),{title:'上一段时间',disabled:from<='1000-01-01'}),h('span','',from===to?from:`${from} 至 ${to>today()?today():to}`),btn('›',()=>stepRange(1),{title:'下一段时间',disabled:to>=today()})));
    else controls.push(text('查看所有有记录的日期'));
    if(withSearch){
      const [label,q]=input('搜索历史','search',state.q,{maxLength:200,placeholder:'写下记得的片段、标题或内容'});
      const form=h('form','history-row history-search',label,h('button','history-btn','查找'),state.q?btn('清除关键词',()=>patch({q:''})):null);form.addEventListener('submit',e=>{e.preventDefault();patch({q:q.value.trim(),search:false});});controls.push(form);
    }
    return controls;
  }
  function dayTrack(s){
    const d=state.selected, segments=view.track??[];
    const list=segments.map(s=>h('li','',`${s.label} · ${s.title}`));
    const occupied=Array.from({length:96},(_,i)=>segments.some(s=>s.start<(i+1)*15&&s.end>i*15));
    const track=h('div','history-day-bar',occupied.map(t=>h(t?'span':'i','')));track.setAttribute('aria-hidden','true');
    return !s.duration&&!s.pending?null:h('details','history-track',h('summary','',`当天的时间记录 · ${s.duration?duration(s.duration):'时长待核对'}`),list.length?[track,h('ol','history-segments',list)]:text('没有可绘制的确认片段。'),text('只绘制确认片段，不代表全天生活。'),btn('查看当天的时间去向',()=>push({page:'stats',period:'今日',pivot:d})));
  }
  function browse(){
    const d=state.selected, isDay=state.mode==='day', dates=view.days, idx=dates.findLastIndex(x=>x<d), after=dates.find(x=>x>d);
    const sourceOptions=[['','全部来源'],...view.sources.map(x=>[x.id,x.name])];
    return h('div','history-flow',lifeAmbient(h('div','history-intro',h('p','eyebrow','生活档案'),h('h3','','回到那一天'),text('从你留下的记录里，翻看过去的生活。')),'mineral'),
      row(btn('按日期',()=>{if(!isDay)setDate(d);},{selected:isDay}),btn('按区间',()=>{if(isDay)patch({...attrs(),mode:'range',pivot:d});},{selected:!isDay}),btn('我的收藏',()=>patch({...attrs(),mode:'range',period:'全部',favorite:!state.favorite}),{selected:state.favorite})),
      isDay?h('div','history-day-layout',calendar(),h('div','history-story',h('div','history-between',h('div','',text(`${d.slice(0,4)} 年${d===today()?' · 今天':''}`),h('h3','',`${Number(d.slice(5,7))} 月 ${Number(d.slice(8))} 日 · 星期${weekdays[date(d).getUTCDay()]}`),text(`${view.total} 条已留下的记录`)),row(btn('‹',()=>setDate(dates[idx]),{title:'上一有记录日期',disabled:idx<0}),btn('›',()=>setDate(after),{title:'下一有记录日期',disabled:!after}))),timeline(true),dayTrack(view.stats))):
      h('div','history-flow',box(rangeControls(true),row(picker('记录类型',[['','全部类型'],...Object.entries(kinds)],state.kind,kind=>patch({kind})),picker('来源',sourceOptions,state.source,source=>patch({source}))),
        state.tool||state.category||state.status||state.unit||state.observation||state.weekDay?btn('清除统计下钻筛选',()=>patch({tool:'',category:'',status:'',unit:'',observation:'',weekDay:''})):null),text(`${view.total} 条匹配记录 · 按发生时间倒序`),timeline()),
      row(isDay?btn('浏览全部历史记录',()=>patch({...attrs(),mode:'range',period:'全部',pivot:d},{top:true})):null,btn('统计与观察',()=>push({page:'stats',period:isDay?'本周':state.period,pivot:isDay?d:state.pivot,search:false}))));
  }
  function drilled(values={}){push({page:'browse',mode:'range',...values});}
  function counterHistory(){
    const c=view.cumulative.find(t=>t.id===state.tool&&t.unit===state.unit&&t.source===state.source);
    const current=view.stats.tools.find(t=>t.id===state.tool&&t.unit===state.unit&&t.source===state.source);
    if(!c)return callout('计数工具在当前区间没有可见记录','可改变时间范围，或回到统计查看其他工具。',box(rangeControls(false)));
    return h('div','history-flow',box(h('h3','',c.name),rangeControls(false),h('p','history-number',`${number(current?.amount??0)} ${c.unit} · 本期净变化`),text(`截至期末累计 ${number(c.amount)} ${c.unit} · ${current?.count??0} 条有效流水${c.distinct?` · ${c.distinct} 个不同对象`:''}`)),
      box(h('h3','','累计变化'),view.counterSeries.length?view.counterSeries.map(d=>text(`${d.day} · ${d.delta>0?'+':''}${number(d.delta)} ${c.unit} · 累计 ${number(d.total)} ${c.unit}`)):text('这个区间还没有新的计数。')),
      box(h('h3','','计数流水'),timeline()));
  }
  function plannedWeeks(){
    const weeks=Map.groupBy(view.plans??[],p=>p.week);
    return [...weeks].slice(0,12).map(([week,versions])=>{
      const latest=versions[0],initial=versions.at(-1), actual=view.planActual??{};
      const items=new Map([...initial.allocations,...latest.allocations].map(a=>[a.drawerId,a.label]));
      return h('details','history-plan',h('summary','',`${week} · 周容量 ${latest.capacity} 小时`),
        text(`原计划 ${initial.allocations.reduce((n,a)=>n+a.hours,0)} 小时 · 最新计划 ${latest.allocations.reduce((n,a)=>n+a.hours,0)} 小时 · ${versions.length} 个可见版本`),
        [...items].map(([id,name])=>text(`${name}：原计划 ${initial.allocations.find(a=>a.drawerId===id)?.hours??0} 小时 · 最新 ${latest.allocations.find(a=>a.drawerId===id)?.hours??0} 小时 · 已确认 ${duration((actual[`${week}:${latest.id}`]?.[id]??actual[`${week}:${initial.id}`]?.[id])??0)}`)),
        btn('查看该周实际记录',()=>drilled({period:'自选',from:week,to:shift(week,6)>today()?today():shift(week,6),kind:'time',status:'confirmed'})));
    });
  }
  function stats(){
    const s=view.stats,comp=view.comparison, todayDate=today(), [from,to]=range();
    const compareMode=!!state.compareFrom, chart=view.trend??[], max=Math.max(1,...chart.map(d=>d.ms));
    const [l,a]=input('对照开始','date',state.compareFrom,{max:todayDate,required:true}),[r,b]=input('对照结束','date',state.compareTo,{max:todayDate,required:true});
    const form=h('form','history-row',l,r,h('button','history-btn','比较两个区间'),compareMode?btn('取消比较',()=>patch({compareFrom:'',compareTo:''})):null);
    form.addEventListener('submit',e=>{e.preventDefault();if(a.value>b.value){b.setCustomValidity('结束日期不能早于开始日期');b.reportValidity();return;}patch({compareFrom:a.value,compareTo:b.value});});[a,b].forEach(x=>x.addEventListener('input',()=>b.setCustomValidity('')));
    const compare=comp?h('div','history-comparison',text(`本期 ${from||'最早记录'} — ${to&&to<todayDate?to:todayDate}：${duration(s.duration)} / ${s.facts} 条事实`),text(`对照 ${state.compareFrom} — ${state.compareTo}：${duration(comp.duration)} / ${comp.facts} 条事实`),...[...new Map([...s.tools,...comp.tools].map(c=>[JSON.stringify([c.id,c.source,c.unit]),c]))].map(([key,c])=>{
      const same=t=>JSON.stringify([t.id,t.source,t.unit])===key;return text(`${c.name}：本期 ${number(s.tools.find(same)?.amount??0)} ${c.unit} / 对照 ${number(comp.tools.find(same)?.amount??0)} ${c.unit}`);
    }),text('比较只反映已留下的可见记录，不判断好坏。')):null;
    return h('div','history-flow',box(rangeControls(false),text('统计与历史回顾共用同一可见性规则；只统计已留下的事实。')),
      box(h('div','history-between',h('h3','','时间去向'),btn('补记时迹',()=>push({page:'add'}))),h('p','history-number',duration(s.duration)),row(btn(`已确认时迹 · ${s.classes.reduce((n,c)=>n+c.count,0)} 条`,()=>drilled({kind:'time',status:'confirmed'})),btn(`待核对 · ${s.pending} 条`,()=>drilled({kind:'time',status:'pending'})),btn(`已排除 · ${s.excluded} 条`,()=>drilled({kind:'time',status:'excluded'}))),
        s.classes.length?s.classes.map(c=>btn(`${c.name} · ${duration(c.ms)}`,()=>drilled({kind:'time',category:c.id,status:'confirmed'}),{cls:'history-stat-row'})):text('这个区间还没有已确认的投入时长。')),
      box(h('h3','','投入走势'),chart.length?h('ol','history-trend',chart.map(d=>{const meter=h('meter','');meter.max=max;meter.value=d.ms;meter.setAttribute('aria-label',`${d.key} ${duration(d.ms)}`);return h('li','',btn(`${d.key} · ${duration(d.ms)}`,()=>{
        if(d.key.length===10)push({...attrs(),page:'browse',mode:'day',selected:d.key,pivot:d.key});else drilled({period:'本月',pivot:`${d.key}-01`,kind:'time',status:'confirmed'});
      }),meter); })):text('没有确认时长，暂不画走势。')),
      box(h('h3','','一周节律'),(view.rhythm??[]).some(Boolean)?row([1,2,3,4,5,6,0].map(i=>btn(`周${weekdays[i]} · ${duration(view.rhythm[i])}`,()=>drilled({kind:'time',status:'confirmed',weekDay:String(i)}),{disabled:!view.rhythm[i]}))):text('没有已确认的时长可用来观察节律。')),
      box(h('h3','','生活观察'),(view.observations??[]).length?view.observations.map(o=>btn(`${o.name} · ${o.facts} 条有效事实`,()=>drilled({observation:o.id}),{cls:'history-stat-row'})):text('这一段没有观察关联的可见事实。')),
      box(h('h3','','生活积累'),(view.cumulative??[]).length?(view.cumulative??[]).map(c=>{
        const n=s.tools.find(t=>t.id===c.id&&t.unit===c.unit&&t.source===c.source);return btn([h('strong','',c.name),h('span','',`${number(n?.amount??0)} ${c.unit} · 本期净变化`),h('small','',`截至期末累计 ${number(c.amount)} ${c.unit}${c.distinct?` · ${c.distinct} 个不同对象`:''}${c.mode==='unique'?' · 按对象去重':''}`)],()=>push({page:'counter',kind:'count',tool:c.id,source:c.source,unit:c.unit,offset:0}),{cls:'history-stat-row'});
      }):text('在聊天或「想做」留下计数后，会按工具和单位分别出现。'),text('撤销不计入；不会把不同单位加总。')),
      box(h('h3','','计划与实际'),view.plans?.length?plannedWeeks():text('当前范围没有可比较的已保存周计划。'),text('计划不是事实；比较只统计已确认投入。')),
      box(h('h3','','比较两个区间'),form,compare));
  }
  async function setSource(id,on,control){
    if(pendingChange){control.checked=!on;return;}pendingChange=true;control.disabled=true;const turn=serial;
    try{await request('/ui/v2/command',post({op:'set_history_source',targetId:id,done:on}));if(turn===serial&&active())await load({scroll:workspace().scrollTop});}
    catch(e){if(turn!==serial||!active())return;if(e.message==='LOGIN_REQUIRED'){authLost();return;}control.checked=!on;root.querySelector('[role=status]').textContent='未能保存，请重试。';}
    finally{pendingChange=false;control.disabled=false;}
  }
  function privacy(){
    const status=h('p','history-muted');status.setAttribute('role','status');
    return h('div','history-flow',box(h('h3','','谁可以看到这些历史？'),text('当前只有这本手帐的本人可查看，包括已扫码连接的本人设备。没有家庭成员账户；这里的开关不会给他人授权。')),
      box(h('h3','','纳入历史回顾的来源'),text('关闭会同时移除日历标记、搜索结果、统计和历史里的原始记录入口，不会删除原模块内容。'),status,
        view.sources.map(s=>{const e=h('input','');e.type='checkbox';e.checked=s.enabled;e.addEventListener('change',()=>void setSource(s.id,e.checked,e));return h('label','history-toggle',s.name,e);}),h('span','history-muted')),
      box(h('h3','','统一查询规则'),text('草稿、未投递或密封信件、隐藏或删除的记录、已撤销的事实不进入档案。引用不会生成第二条事实；未来回答作为过去的表达，不计入事实统计。'),text('以手帐所在时区的日期为准；跨日确认片段按实际交集累计，旧版无片段时迹归入原日期；待核对时长不计入已确认时长。')));
  }
  async function historyChange(body,status,control,onSaved){
    if(pendingChange)return;pendingChange=true;control.disabled=true;status.textContent='正在保存…';const turn=serial;
    try{const {payload}=await request('/ui/v2/history/command',post(body));if(turn===serial&&active())onSaved(payload);}
    catch(err){if(turn===serial&&active()){
      if(err.message==='LOGIN_REQUIRED')authLost();else if(err.message==='NOT_FOUND'){detail=null;draw();}else status.textContent=err.message==='CONFLICT'?'另一个设备刚保存了修改。返回详情重新读取后再试。':'没有保存成功，请核对日期、分类和时长后重试。';
    }} finally {pendingChange=false;control.disabled=false;}
  }
  function editTrace(){
    const adding=state.page==='add';
    if(!adding&&!detail)return callout('这条记录已不可见','可能已撤销或不再纳入历史回顾。',btn('返回上一页',back));
    const roomChoices=adding?view.sources.filter(s=>s.enabled&&s.id.startsWith('room:')&&s.id!=='room:daily').map(s=>[s.id.slice(5),s.name]):[];
    if(adding&&!roomChoices.length)return callout('没有纳入档案的聊天','请选择一个允许纳入历史回顾的聊天后再来补记。',btn('返回上一页',back));
    const d=`${state.pivot}T09:00:00`;
    const e=adding?{title:'',editAt:d<view.editAt?d:view.editAt,category:'u',status:'pending',rawMs:0,body:'',categories:view.categories}:detail;
    const [title,titleField]=input('名称','text',e.title,{maxLength:80}),[when,whenField]=input('发生时间（手帐时区）','datetime-local',e.editAt,{required:true,step:1});
    const states=[['confirmed','确认时长'],['pending','暂时不知道时长'],['excluded','排除统计']];
    const folders=picker('归属分类',e.categories.filter(x=>!x.archived||x.id===e.category).map(x=>[x.id,x.name]),e.category,()=>{});
    const room=adding?picker('来源聊天',roomChoices,roomChoices.some(([id])=>id==='life')?'life':roomChoices[0][0],()=>{}):null;
    const [mins,elapsed]=input('确认投入（分钟）','number',Math.round((e.duration??e.rawMs)*100/60000)/100,{min:0,step:.01});
    const local=picker('统计状态',states,e.status,v=>setState(v));
    function setState(v){mins.hidden=v!=='confirmed';elapsed.required=v==='confirmed';}
    setState(e.status);
    const memo=h('textarea','');memo.rows=3;memo.maxLength=2000;memo.value=e.body;
    const status=h('p','history-muted');status.setAttribute('role','status');
    const submit=h('button','history-btn',adding?'保存补记':'保存修正');submit.type='submit';
    const form=h('form','history-form',title,when,room,folders,local,mins,h('label','history-field','备注',memo),text(adding?'补记不会虚构计时片段；确认时长按发生日期归集。':'修改发生时间或时长后，旧计时片段还在，统计按新发生日期归集。'),status,row(btn('取消',back),submit));
    form.addEventListener('submit',ev=>{ev.preventDefault();const value=local.querySelector('select').value;let ms;
      if(value==='confirmed')ms=e.confirmed&&elapsed.valueAsNumber===Math.round(e.duration*100/60000)/100?e.duration:Math.round(elapsed.valueAsNumber*60000);
      const data={title:titleField.value,text:memo.value,drawerId:folders.querySelector('select').value,status:value,occurredAt:whenField.value,correctedMs:ms};
      if(adding)void historyChange({...data,op:'add_trace',roomId:room.querySelector('select').value},status,submit,reply=>{
        state={...state,page:'detail',id:`trace:${reply.entityId}`};void load({scroll:0,heading:true});
      });else void historyChange({...data,id:e.id,op:'revise_trace',revision:e.rev},status,submit,back);
    });
    return box(form);
  }
  function recordDetail(){
    if(!detail)return callout('这条记录已不可见','可能已删除、撤销或不再纳入历史回顾。',btn('返回上一页',back));
    const e=detail, source=e.target, status=h('p','history-muted');status.setAttribute('role','status');
    const original=btn('打开原始来源',async()=>{const turn=serial;original.disabled=true;try{
      const {payload}=await request(url({id:e.id}));if(turn===serial&&active())visit(payload.target);
    }catch(err){if(turn===serial&&active()){if(err.message==='LOGIN_REQUIRED')authLost();else if(err.message==='NOT_FOUND'){detail=null;draw();}else status.textContent='暂时无法核验来源，请重试。';}}finally{original.disabled=false;}},{disabled:!source||source.type==='trace'&&!source.note});
    const verification=e.kind==='time'?btn('修正时迹',()=>push({page:'edit'})):null;
    const undo=e.reverse?btn('撤销这条计数',()=>{
      if(!window.confirm('撤销后，这条记录会从档案和统计移除。确定撤销？'))return;
      void historyChange({id:e.id,op:'revoke_count'},status,undo,back);
    }):null;
    const photos=e.images?.slice(0,24).map((alt,index)=>{
      const image=h('img','history-image');image.loading='lazy';image.alt=alt;
      image.src=`/ui/v2/history/image?${new URLSearchParams({id:e.id,index})}`;
      image.addEventListener('error',()=>image.replaceWith(text('原图片已不可用。')),{once:true});return image;
    });
    return box(text(`${e.localDay}${e.clock?' '+e.clock:''} · ${e.sourceName} · ${kinds[e.kind]}`),h('h3','',e.title),e.body?text(e.body,'history-detail-copy'):null,photos,
      e.kind==='time'?text(`${e.categoryName} · ${e.confirmed?`已确认 ${duration(e.duration)}`:e.status==='excluded'?'已排除统计':'时长待核对'} · 原始计时 ${duration(e.rawMs)}`):null,
      e.kind==='count'?text(`${e.toolName} · ${e.amount>0?'+':''}${number(e.amount)} ${e.unit}`):null,
      e.kind==='answer'?text('这是过去留下的表达，不是一条发生过的未来事实。'):null,
      e.segments?.length?h('ul','history-detail-segments',e.segments.map(([a,b],i)=>h('li','',`${e.segmentLabels[i]} · ${duration(b-a)}`))):null,
      e.kind==='time'?h('details','history-plan',h('summary','','修正历史'),e.revisionHistory?.length?e.revisionHistory.toReversed().map(r=>text(`${r.changed} · 原记录 ${r.when} · ${r.title} · ${r.category??'未分类'}${r.elapsedMs===undefined?'':` · ${duration(r.elapsedMs)}`}`)):text('这条时迹还没有修正过。')):null,
      status,row(verification,undo,source&&(source.type!=='trace'||source.note)?original:null));
  }
  return {open,reset,refresh,suspend,resume,back};
}
