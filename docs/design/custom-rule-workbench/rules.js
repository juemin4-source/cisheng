'use strict';
// Offline design vocabulary only. These values are not LifeApplication commands.
const Rules=(()=>{
 const NOW='2026-12-07T10:00', DAY=86400000, MIN=60000;
 const kinds={once:'指定时间',period:'按周期',after:'完成后再提醒',relative:'某个事件前后',timeline:'围绕事件安排准备项',follow:'跟进等待中的事情',pool:'从一组记录筛选／召回',inspect:'逐项核实已有对象',condition:'满足条件时'};
 const actionLabels={ack:'知道了',complete:'确认完成',snooze:'延后',skip:'跳过本次'};
 const metricKinds={number:'数值读数',delta:'累计量较基准增加',age:'距上次记录'};
 const followStates={waiting:'还在等',resolved:'已经解决',stopped:'停止跟进'},currencies=['CNY','USD','EUR','HKD'];
 const recordKinds={text:'备注',number:'数值',choice:'选项',check:'勾选'};
 const cadence={daily:'每天',weekly:'每周指定星期',weeklySplit:'按星期分别安排',monthly:'每月指定日'};
 const weekdays=['日','一','二','三','四','五','六'];
 const maxList=8, num=(s,min,max,integer=true)=>typeof s==='string'&&/^[-+]?\d+(?:\.\d+)?$/.test(s)&&Number.isFinite(+s)&&+s>=min&&+s<=max&&(!integer||Number.isInteger(+s));
 const timestamp=(s)=>Date.parse(s+(s.length===10?'T00:00Z':'Z'));
 const dateStr=n=>new Date(n).toISOString().slice(0,10);
 const clockStr=n=>new Date(n).toISOString().slice(11,16);
 const fullDate=n=>`${dateStr(n)} ${clockStr(n)}`;
 const validTime=s=>/^(0\d|1\d|2[0-3]):[0-5]\d$/.test(s);
 const validDate=s=>typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(timestamp(s))&&dateStr(timestamp(s))===s;
 const validDateTime=s=>typeof s==='string'&&s.length===16&&s[10]==='T'&&validDate(s.slice(0,10))&&validTime(s.slice(11));
 const label=(s,n=80)=>typeof s==='string'&&s.trim().length>0&&s.length<=n;
 const condition=()=>({source:'',kind:'number',compare:'gte',value:'',unit:'',fresh:''});
 const offset=()=>({side:'before',amount:'1',unit:'days'});
 const milestone=(id=1)=>({id,name:'',...offset()});
 const dateOverride=()=>({date:'',mode:'skip',slots:['']});
 const field=()=>({title:'',kind:'text',unit:'',choices:''});
 const blank=()=>({name:'',scope:'',kind:'once',trigger:{at:'',cadence:'daily',slots:[''],week:[1],daySlots:weekdays.map(()=>[]),overrides:[],monthDay:'1',shortMonth:'end',starts:'',ends:'',days:'14',firstAt:'',capture:'instant',items:[milestone()],counterparty:'',followAt:'',currency:'CNY',expected:'',poolName:'',poolTag:'',poolMode:'query',poolWindow:'past',poolStatus:'any',poolDays:'30',cooldown:'14',poolMeasure:'list',subjectIds:[],fieldIds:[],anchor:'',anchorAt:'',basis:'planned',offsets:[offset()],conditions:[condition()],combine:'any'},actions:['ack','snooze'],fields:[]});
 const sample=()=>({completed:'',started:'',anchor:'',finished:{},followState:'waiting',lastCheck:'',settled:'',poolRows:'',observed:[{value:'',at:'',base:'',baseAt:''},{value:'',at:'',base:'',baseAt:''}],open:false});
 function validSlots(slots){return slots.length>=1&&slots.length<=maxList&&slots.every(validTime)&&new Set(slots).size===slots.length;}
 function cents(s){if(typeof s!=='string'||!/^\d{1,9}(\.\d{1,2})?$/.test(s))return null;const [x,y='']=s.split('.');return +x*100 + +(y+'00').slice(0,2);}
 function choices(s){return s.split(/[,，、]/).map(x=>x.trim()).filter(Boolean)}
 function validate(d){
  const t=d.trigger, out=[];
  const require=(good,note)=>{if(!good)out.push(note);};
  require(label(d.name),'填写提醒标题。');require(typeof d.scope==='string'&&d.scope.length<=80,'对象名称过长。');
  require(Object.hasOwn(kinds,d.kind),'选择受支持的触发方式。');
  if(d.kind!=='inspect'){
   require(d.actions.length>0&&new Set(d.actions).size===d.actions.length&&d.actions.every(a=>Object.hasOwn(actionLabels,a)),'至少选择一种有效处理动作。');
   require(d.fields.length<=maxList,'最多配置 8 个记录字段。');
   if(d.fields.length){
    require(d.actions.includes('complete'),'结果字段只能在明确确认完成时填写。');
    require(d.fields.every(f=>label(f.title,40)&&Object.hasOwn(recordKinds,f.kind)&&(f.kind!=='number'||label(f.unit,20))&&(f.kind!=='choice'||choices(f.choices).length>=2&&choices(f.choices).length<=10&&new Set(choices(f.choices)).size===choices(f.choices).length)),'结果字段需要名称；数值需单位，选项需 2–10 个不重复的值。');
    require(new Set(d.fields.map(f=>f.title.trim())).size===d.fields.length,'同一条规则的结果字段不能同名。');
   }
  }
  switch(d.kind){
   case 'inspect':
    require(Inspection.idSet(t.subjectIds,40)&&t.subjectIds.length,'选择 1–40 个已有对象。');
    require(Inspection.idSet(t.fieldIds,8)&&t.fieldIds.length,'选择 1–8 个要核实的对象字段。');break;
   case 'once':require(validDateTime(t.at),'填写有效的提醒日期与时间。');break;
   case 'period':
    require(Object.hasOwn(cadence,t.cadence),'选择有效的重复周期。');
    if(t.cadence==='weeklySplit'){
     require(t.daySlots.some(x=>x.length>0),'请给至少一天添加常规时段。');
     require(t.daySlots.every(x=>!x.length||validSlots(x)),'同一天的时段不能为空、重复或超过 8 个。');
     require(t.overrides.length<=maxList&&t.overrides.every(x=>validDate(x.date)&&(!t.starts||x.date>=t.starts)&&(!t.ends||x.date<=t.ends)),'临时调整需要有效日期，并且必须在周期起止范围内。');
     require(new Set(t.overrides.map(x=>x.date)).size===t.overrides.length,'同一天只能有一条临时调整。');
     require(t.overrides.every(x=>x.mode==='skip'||x.mode==='replace'&&validSlots(x.slots)),'改时段需要 1–8 个有效且不重复的时段。');
    }else require(validSlots(t.slots),'时段不能为空、重复或超过 8 个。');
    require((!t.starts||validDate(t.starts))&&(!t.ends||validDate(t.ends))&&(!t.starts||!t.ends||t.starts<=t.ends),'周期起止日期不正确。');
    if(t.cadence==='weekly')require(t.week.length>=1&&t.week.every(x=>Number.isInteger(x)&&x>=0&&x<=6)&&new Set(t.week).size===t.week.length,'每周至少选一天。');
    if(t.cadence==='monthly')require(num(t.monthDay,1,31)&&['end','skip'].includes(t.shortMonth),'每月日期必须为 1–31，选择短月处理方式。');
    break;
   case 'after':require(num(t.days,1,3650),'完成后的间隔需要 1–3650 天。');require(['instant','duration'].includes(t.capture),'完成记录方式无效。');require(d.actions.includes('complete'),'完成后循环必须允许确认完成。');require(!t.firstAt||validDateTime(t.firstAt),'首次提醒时间无效。');break;
   case 'pool':
    require(label(t.poolName)&&t.poolTag.length<=40&&['query','recall'].includes(t.poolMode)&&['past','future','today','week','month','year'].includes(t.poolWindow)&&['any','open','done'].includes(t.poolStatus)&&num(t.poolDays,1,3650),'填写范围名称、时间窗口和有效筛选。');
    require(t.poolMode!=='recall'||num(t.cooldown,1,3650)&&num(t.days,1,3650)&&validDateTime(t.firstAt)&&t.poolWindow==='past','召回需要首次时间、频率、冷却天数，且只能取历史。');
    require(['list','sum'].includes(t.poolMeasure),'请选择列出还是分单位汇总。');break;
   case 'follow':
    require(label(d.scope)&&(!t.counterparty||label(t.counterparty)),'请写明在跟进什么；相关方可选填。');
    require(validDateTime(t.followAt)&&num(t.days,1,3650),'填写第一次跟进时间，以及下次重询间隔。');
    require(!t.expected||currencies.includes(t.currency)&&cents(t.expected)>0,'应结金额需为正数（至多两位小数），并指定币种。');break;
   case 'timeline':
    require(label(t.anchor)&&(!t.anchorAt||validDateTime(t.anchorAt)),'填写事件名称与有效日期；未知日期可留空。');
    require(d.actions.includes('complete'),'准备项必须允许确认完成。');
    require(t.items.length>=1&&t.items.length<=maxList&&t.items.every(x=>Number.isInteger(x.id)&&x.id>0&&x.id<=9999&&label(x.name,80)&&['before','after'].includes(x.side)&&['days','hours','minutes'].includes(x.unit)&&num(x.amount,0,365)),'请给 1–8 个准备项填写名称与有效偏移。');
    require(new Set(t.items.map(x=>x.id)).size===t.items.length&&new Set(t.items.map(x=>x.name.trim())).size===t.items.length,'准备项不能同名。');
    break;
   case 'relative':
    require(label(t.anchor,80)&&['planned','actual','deadline'].includes(t.basis),'填写依赖的事件与时间依据。');
    require(!t.anchorAt||validDateTime(t.anchorAt),'事件日期无效。');
    require(t.offsets.length>=1&&t.offsets.length<=maxList&&t.offsets.every(x=>['before','after'].includes(x.side)&&['days','hours','minutes'].includes(x.unit)&&num(x.amount,0,365)),'请填写有效的前后偏移（0–365）。');
    require(new Set(t.offsets.map(toOffset)).size===t.offsets.length,'两条提醒不能落在同一时点。');break;
   case 'condition':
    require(['any','all'].includes(t.combine)&&t.conditions.length>=1&&t.conditions.length<=2,'当前只组合一或两项条件。');
    require(t.conditions.every(c=>label(c.source)&&Object.hasOwn(metricKinds,c.kind)&&(['gte','lte'].includes(c.compare))&&(c.kind==='age'?num(c.value,1,3650):num(c.value,c.kind==='delta'?0:-1e8,1e8,false)&&(c.kind!=='delta'||c.compare==='gte')&&label(c.unit,20)&&(!c.fresh||num(c.fresh,1,3650)))),'每项要有来源和阈值；数值读数需要单位，距上次记录以天为单位。');break;
  }
  return out;
 }
 const toOffset=x=>(x.side==='before'?-1:1)*Number(x.amount)*({days:1440,hours:60,minutes:1}[x.unit]);
 function poolEntries(raw){
  const lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(lines.length>40)return null;
  const refs=new Set(), rows=[];
  for(const line of lines){
   const cols=line.split('|').map(x=>x.trim());
   const [ref,name,date,status,tag='',seen='',amount='',unit='']=cols;
   if(cols.length<4||cols.length>8||!label(ref,40)||refs.has(ref)||!label(name,80)||!validDate(date)||!['待处理','已处理'].includes(status)||tag.length>40||seen&&!validDate(seen)||amount&&!num(amount,-1e8,1e8,false)||unit.length>20)return null;
   refs.add(ref);rows.push({ref,name,date,status,tag,seen,amount,unit});
  }
  return rows;
 }
 function inPoolWindow(stamp,today,window,days){
  const now=new Date(today), candidate=new Date(stamp), diff=(stamp-today)/DAY;
  switch(window){
   case 'today':return diff===0;
   case 'week':{const monday=today-((now.getUTCDay()+6)%7)*DAY;return stamp>=monday&&stamp<monday+7*DAY;}
   case 'month':return now.getUTCFullYear()===candidate.getUTCFullYear()&&now.getUTCMonth()===candidate.getUTCMonth();
   case 'year':return now.getUTCFullYear()===candidate.getUTCFullYear();
   case 'past':return diff<=0&&diff>=-days;
   case 'future':return diff>=0&&diff<=days;
   default:return false;
  }
 }
 function hash(s){let val=2166136261;for(const c of s)val=Math.imul(val^c.charCodeAt(0),16777619);return val>>>0;}
 const basisLabel={planned:'计划时间',actual:'实际时间',deadline:'截止时间'};
 function projection(d,s){
  const errors=validate(d);if(errors.length)return {errors};
  const t=d.trigger, now=timestamp(NOW);let status='', message='', dates=[], facts=[];
  function add(stamp,key){dates.push({stamp:fullDate(stamp),key:key||`${d.kind}:${fullDate(stamp)}`,past:stamp<now});}
  switch(d.kind){
   case 'inspect':status=`${t.subjectIds.length} 个对象 · ${t.fieldIds.length} 个核实字段`;message='手动开始；只把明确确认的结果记回对应对象。';break;
   case 'once':status='定时一次';add(timestamp(t.at));message='同一时间只排一项。';break;
   case 'period':{
    status=cadence[t.cadence];
    const start=t.starts&&t.starts>dateStr(now)?timestamp(t.starts):timestamp(dateStr(now));
    const exceptions = new Map(t.cadence==='weeklySplit'?t.overrides.map(x=>[x.date,x]):[]);
    for(let i=0;i<366*3&&dates.length<8;i++){
     const day=start+i*DAY, key=dateStr(day);if(t.ends&&key>t.ends)break;
     const utc=new Date(day), max=new Date(Date.UTC(utc.getUTCFullYear(),utc.getUTCMonth()+1,0)).getUTCDate();
     if(t.cadence==='weekly'&&!t.week.includes(utc.getUTCDay()))continue;
     if(t.cadence==='monthly'&&utc.getUTCDate()!==(t.shortMonth==='end'?Math.min(+t.monthDay,max):+t.monthDay))continue;
     const override=exceptions.get(key);
     const slots=override?(override.mode==='skip'?[]:override.slots):t.cadence==='weeklySplit'?t.daySlots[utc.getUTCDay()]:t.slots;
     for(const time of [...slots].sort()){
      const stamp=timestamp(key+'T'+time);if(stamp<now)continue;
      if(dates.length<8){add(stamp,`period:${key}T${time}`);if(override)dates.at(-1).override=true;}
     }
    }
    message=dates.length?'每个日期的时段独立确认；一条配置，不把多时段拆成多份规则。':'在本次预览范围内没有未来时段。';break;
   }
   case 'after':
    status='按实际完成滚动';
    if(t.capture==='duration'&&s.started&&(!validDateTime(s.completed)||!validDateTime(s.started)||timestamp(s.started)>=timestamp(s.completed)||timestamp(s.completed)>now))message='起止时间需要先开始后结束，且不可把未来当作实际完成。未写入完成。';
    else if(validDateTime(s.completed)&&timestamp(s.completed)<=now){
     add(timestamp(s.completed)+Number(t.days)*DAY,'after:completed');message='以下次到期 = 实际完成时刻 + 间隔；延后本次不改基准。';
     if(t.capture==='duration')facts.push(['完成记录',s.started?`实际投入 ${(timestamp(s.completed)-timestamp(s.started))/MIN} 分钟`:'补录完成时刻；未填写投入时长',true]);
    }
    else if(t.firstAt){add(timestamp(t.firstAt),'after:first');message='第一次按手动约定提醒，不算已经完成；确认实际完成后再按间隔滚动。';}
    else message='没有可用的实际完成记录，等待核实，不拿今天当作已完成。';break;
   case 'pool':{
    const recall=t.poolMode==='recall', today=timestamp(dateStr(now));
    status=t.poolName.trim()+' · '+(recall?'历史召回':'集合预览');
    if(recall){const first=timestamp(t.firstAt);const interval=+t.days*DAY;add(now<=first?first:first+Math.ceil((now-first)/interval)*interval,'pool:window');}
    const entries=poolEntries(s.poolRows);
    if(entries===null){message='样本格式无效，或存在重复编号；不输出筛选结果。';break;}
    const candidates=entries.filter(row=>{
     if(!inPoolWindow(timestamp(row.date),today,t.poolWindow,+t.poolDays))return false;
     if(t.poolTag.trim()&&row.tag!==t.poolTag.trim())return false;
     if(t.poolStatus==='open'&&row.status!=='待处理'||t.poolStatus==='done'&&row.status!=='已处理')return false;
     return !recall||!row.seen||(today-timestamp(row.seen))/DAY>=+t.cooldown;
    }).sort((a,b)=>a.date.localeCompare(b.date)|| (a.ref<b.ref?-1:a.ref===b.ref?0:1));
    if(recall){
     const choice=candidates.length?candidates[hash(dateStr(now)+'|'+t.poolName+'|'+t.poolTag)%candidates.length]:null;
     message=choice?`在 ${candidates.length} 条满足筛选与冷却的历史记录里，示例召回 1 条。预览不写真实召回历史。`:'没有符合范围和冷却的历史记录，本次不召回。';
     if(choice)facts.push([choice.name,`来自 ${choice.date} · ${choice.ref}`,true]);
    }else{
     message=`命中 ${candidates.length} 条，仅展示样本；不为集合生成新的待办。`;
     facts=candidates.map(x=>[x.name,`${x.date} · ${x.status} · ${x.ref}`,true]);
     if(t.poolMeasure==='sum'){
      const totals=new Map();let unknown=0;
      for(const x of candidates){if(!x.amount||!x.unit){unknown++;continue;}totals.set(x.unit,(totals.get(x.unit)||0)+Number(x.amount));}
      facts.push(...Array.from(totals,([unit,value])=>['单位 '+unit,`已知合计 ${Number(value.toFixed(6))} ${unit}`,true]));
      if(unknown)facts.push(['未知数值',`${unknown} 条未录入数值或单位，不按零加入合计`,null]);
     }
    }break;
   }
   case 'follow':{
    status='状态跟进 · '+followStates[s.followState];
    if(t.counterparty)facts.push(['相关方',t.counterparty.trim(),true]);
    if(t.expected){
     const expected=cents(t.expected),settled=cents(s.settled);
     facts.push(['款项核实',settled===null?'实际结清额未知':settled>expected?'已登记额超出预期，需核实':`已确认 ${s.settled} ${t.currency} · 待核实差额 ${((expected-settled)/100).toFixed(2)} ${t.currency}`,settled===null||settled>expected?null:settled===expected]);
    }
    if(s.followState!=='waiting'){message=s.followState==='stopped'?'已停止：不再安排跟进；不把停止当作完成。':'已解决：未来不再提醒。';break;}
    if(s.lastCheck&&(!validDateTime(s.lastCheck)||timestamp(s.lastCheck)>now)){message='最后询问必须是已经发生的时间；暂不重排。';break;}
    add(s.lastCheck?timestamp(s.lastCheck)+Number(t.days)*DAY:timestamp(t.followAt),'follow:one');
    message=s.lastCheck?'继续等待：从实际最后一次询问起算，只保留一个待跟进项。':'等待第一次跟进，不自动联络相关方。';break;
   }
   case 'timeline':{
    const at=s.anchor||t.anchorAt;
    status=t.anchor.trim()+' · 独立准备项';
    for(const item of t.items){
     const done=s.finished[item.id];
     if(validDateTime(done)&&timestamp(done)<=now){facts.push([item.name,`已完成于 ${fullDate(timestamp(done))} · 不随改期移动`,true]);continue;}
     if(done)facts.push([item.name,'无效完成时间（不可填未来） · 仍待处理',null]);
     if(validDateTime(at)){
      add(timestamp(at)+toOffset(item)*MIN,`timeline:${item.id}`);
      dates.at(-1).label=item.name;
     }else if(!done)facts.push([item.name,'等待确认事件日期',null]);
    }
    dates.sort((a,b)=>a.stamp.localeCompare(b.stamp));
    message='改事件日期只移动未完成项；已完成的时间原样保留。';break;
   }
   case 'relative':{
    const at=s.anchor||t.anchorAt;
    status=t.anchor.trim()+' · '+basisLabel[t.basis];
    if(validDateTime(at)&&(t.basis!=='actual'||timestamp(at)<=now)){
     for(const v of t.offsets.map(toOffset).sort((a,b)=>a-b))add(timestamp(at)+v*MIN,'relative:one-case');
     message='同一事件下的多次提示，共用一个发生项；不是多条独立的待办。';
    }else message='等待填写这次事件的' + basisLabel[t.basis] + '；未知时不约通知。';break;
   }
   case 'condition':{
    status=t.combine==='any'?'任一条件成立':'所有条件成立';
    const tested=t.conditions.map((c,i)=>{
     const o=s.observed[i], valid=validDateTime(o.at)&&timestamp(o.at)<=now;
     if(!valid)return [null,'没有有效记录'];
     if(c.kind==='age'){
      const count=Math.floor((now-timestamp(o.at))/DAY);
      return [count>=Number(c.value),`距上次 ${count} 天 / 要求满 ${c.value} 天`];
     }
     if(!num(o.value,-1e8,1e8,false))return [null,'没有有效读数'];
     if(c.fresh&&now-timestamp(o.at)>+c.fresh*DAY)return [null,'读数过期，等待重新核实'];
     if(c.kind==='delta'){
      if(!validDateTime(o.baseAt)||!num(o.base,0,1e8,false)||timestamp(o.baseAt)>timestamp(o.at)||+o.value<+o.base)return [null,'缺可核实的同单位基准，或计量已重置'];
      const increase=Math.round((+o.value-+o.base)*1e6)/1e6;
      return [increase>=+c.value,`较基准 +${increase} ${c.unit} / 要求 ≥ ${c.value} ${c.unit}`];
     }
     return [c.compare==='gte'?+o.value>=+c.value:+o.value<=+c.value,`${o.value} ${c.unit} / ${c.compare==='gte'?'≥':'≤'} ${c.value} ${c.unit}`];
    });
    facts=tested.map(([ok,n],i)=>[t.conditions[i].source,n,ok]);
    const vals=tested.map(r=>r[0]);
    const ready=t.combine==='any'?(vals.includes(true)?true:vals.includes(null)?null:false):(vals.includes(false)?false:vals.includes(null)?null:true);
    message=ready===true?(s.open?'条件已满足，已有待处理项，不再新建。':'条件已满足：将开一项待处理，不生成预测日期。'):ready===false?'条件尚未满足。':'暂不能判断：数据待核实，不按零计算。';break;
   }
  }
  return {errors,status,message,dates,facts};
 }
 function fromJSON(rule){
  if(!rule||typeof rule!=='object'||rule.schema!==1||rule.channel!==(rule.kind==='inspect'?'local':'chat')||!Object.hasOwn(kinds,rule.kind))throw Error('不支持的规则格式');
  const d=blank();d.kind=rule.kind;
  function str(v,limit=120){if(typeof v!=='string'||v.length>limit)throw Error('配置格式无效');return v;}
  d.name=str(rule.name);d.scope=str(rule.scope);
  if(!Array.isArray(rule.actions)||rule.actions.length>4||!Array.isArray(rule.fields)||rule.fields.length>maxList)throw Error('动作或字段格式无效');
  d.actions=rule.actions.map(v=>str(v,20));d.fields=rule.fields.map(f=>({title:str(f.title),kind:str(f.kind),unit:str(f.unit),choices:str(f.choices,180)}));
  const t=rule.trigger;const groups={once:['at'],period:['cadence','monthDay','shortMonth','starts','ends'],after:['days','firstAt','capture'],timeline:['anchor','anchorAt'],follow:['counterparty','followAt','days','currency','expected'],pool:['poolName','poolTag','poolMode','poolWindow','poolStatus','poolDays','poolMeasure','cooldown','firstAt','days'],relative:['anchor','anchorAt','basis'],condition:['combine'],inspect:[]};
  if(!t||typeof t!=='object')throw Error('缺少触发条件');
  for(const k of groups[d.kind])if(t[k]!==undefined)d.trigger[k]=str(t[k]);
  if(d.kind==='inspect'){
   if(!Inspection.idSet(t.subjectIds,40)||!Inspection.idSet(t.fieldIds,8))throw Error('对象或字段引用格式无效');
   d.trigger.subjectIds=[...t.subjectIds];d.trigger.fieldIds=[...t.fieldIds];
  }
  if(d.kind==='period'){
   const strings=slots=>{if(!Array.isArray(slots)||slots.length>maxList)throw Error('时段格式无效');return slots.map(x=>str(x,5));};
   if(d.trigger.cadence==='weeklySplit'){
    if(!Array.isArray(t.daySlots)||t.daySlots.length!==7||!Array.isArray(t.overrides)||t.overrides.length>maxList)throw Error('分日时段格式无效');
    d.trigger.daySlots=t.daySlots.map(strings);
    d.trigger.overrides=t.overrides.map(x=>({date:str(x.date,10),mode:str(x.mode,10),slots:strings(x.slots)}));
   }else{
    if(!Array.isArray(t.week)||t.week.length>7)throw Error('周期设置格式无效');
    d.trigger.slots=strings(t.slots);d.trigger.week=[...t.week];
   }
  }
  if(d.kind==='timeline'){
   if(!Array.isArray(t.items)||t.items.length>maxList)throw Error('准备项格式无效');
   d.trigger.items=t.items.map(x=>({id:x.id,name:str(x.name,80),side:str(x.side),amount:str(x.amount),unit:str(x.unit)}));
  }
  if(d.kind==='relative'){
   if(!Array.isArray(t.offsets)||t.offsets.length>maxList)throw Error('事件偏移格式无效');
   d.trigger.offsets=t.offsets.map(x=>({side:str(x.side),amount:str(x.amount),unit:str(x.unit)}));
  }
  if(d.kind==='condition'){
   if(!Array.isArray(t.conditions)||t.conditions.length>2)throw Error('条件格式无效');
   d.trigger.conditions=t.conditions.map(x=>({source:str(x.source),kind:str(x.kind),compare:str(x.compare),value:str(x.value),unit:str(x.unit),fresh:str(x.fresh)}));
  }
  if(validate(d).length)throw Error(validate(d)[0]);
  return d;
 }
 function snapshot(d){
  const out={schema:1,channel:'chat',name:d.name.trim(),scope:d.scope.trim(),kind:d.kind,trigger:{},actions:Object.keys(actionLabels).filter(a=>d.actions.includes(a)),fields:d.fields.map(f=>({title:f.title.trim(),kind:f.kind,unit:f.kind==='number'?f.unit.trim():'',choices:f.kind==='choice'?choices(f.choices).join('、'):''}))};
  const t=d.trigger;
  if(d.kind==='inspect'){out.trigger={subjectIds:[...t.subjectIds],fieldIds:[...t.fieldIds]};out.scope='';out.channel='local';out.actions=['complete'];out.fields=[];}
  if(d.kind==='once')out.trigger={at:t.at};
  if(d.kind==='period')out.trigger={cadence:t.cadence,starts:t.starts,ends:t.ends,...(t.cadence==='weeklySplit'?{
   daySlots:t.daySlots.map(x=>[...x].sort()),overrides:[...t.overrides].sort((a,b)=>a.date.localeCompare(b.date)).map(x=>({date:x.date,mode:x.mode,slots:x.mode==='skip'?[]:[...x.slots].sort()})),
  }:{slots:[...t.slots].sort(),week:t.cadence==='weekly'?[...t.week].sort():[],...(t.cadence==='monthly'?{monthDay:t.monthDay,shortMonth:t.shortMonth}:{})})};
  if(d.kind==='after')out.trigger={days:t.days,firstAt:t.firstAt,...(t.capture==='duration'?{capture:t.capture}:{})};
  if(d.kind==='pool')out.trigger={poolName:t.poolName.trim(),poolTag:t.poolTag.trim(),poolMode:t.poolMode,poolWindow:t.poolWindow,poolStatus:t.poolStatus,...(['past','future'].includes(t.poolWindow)?{poolDays:t.poolDays}:{}),...(t.poolMode==='recall'?{cooldown:t.cooldown,firstAt:t.firstAt,days:t.days}:{poolMeasure:t.poolMeasure})};
  if(d.kind==='follow')out.trigger={counterparty:t.counterparty.trim(),followAt:t.followAt,days:t.days,...(t.expected?{expected:t.expected,currency:t.currency}:{})};
  if(d.kind==='timeline')out.trigger={anchor:t.anchor.trim(),anchorAt:t.anchorAt,items:t.items.map(x=>({...x,name:x.name.trim()}))};
  if(d.kind==='relative')out.trigger={anchor:t.anchor.trim(),...(t.anchorAt?{anchorAt:t.anchorAt}:{}),basis:t.basis,offsets:t.offsets.map(o=>({...o}))};
  if(d.kind==='condition')out.trigger={combine:t.combine,conditions:t.conditions.map(c=>({...c,source:c.source.trim(),unit:c.kind!=='age'?c.unit.trim():'',fresh:c.kind!=='age'?c.fresh:'',compare:c.kind==='number'?c.compare:'gte'}))};
  return out;
 }
 function reuse(rule){
  const d=fromJSON(rule),t=d.trigger;
  if(d.kind==='inspect')t.subjectIds=[];
  d.name='';d.scope='';t.at='';t.starts='';t.ends='';t.firstAt='';t.anchor='';t.anchorAt='';t.counterparty='';t.followAt='';t.expected='';
  t.slots=t.slots.map(()=> '');t.daySlots=t.daySlots.map(row=>row.map(()=>''));t.overrides=[];
  t.items=t.items.map(x=>({...x,name:''}));t.poolName='';t.poolTag='';
  t.conditions=t.conditions.map(c=>({...c,source:''}));
  return d;
 }
 function cleanSample(value){
  const d=sample(); if(!value||typeof value!=='object')return d;
  for(const k of ['completed','started','anchor','lastCheck'])if(validDateTime(value[k]))d[k]=value[k];
  if(value.finished&&typeof value.finished==='object')for(const [k,v] of Object.entries(value.finished).slice(0,maxList))if(/^[1-9]\d{0,3}$/.test(k)&&validDateTime(v))d.finished[k]=v;
  if(Object.hasOwn(followStates,value.followState))d.followState=value.followState;
  if(cents(value.settled)!==null)d.settled=value.settled;
  if(typeof value.poolRows==='string'&&value.poolRows.length<=5000)d.poolRows=value.poolRows;
  d.open=value.open===true;
  if(Array.isArray(value.observed))d.observed=d.observed.map((empty,i)=>{
   const row=value.observed[i];return row?{at:validDateTime(row.at)?row.at:'',value:num(row.value,-1e8,1e8,false)?row.value:'',baseAt:validDateTime(row.baseAt)?row.baseAt:'',base:num(row.base,0,1e8,false)?row.base:''}:empty;
  });return d;
 }
 return {NOW,kinds,actionLabels,metricKinds,followStates,currencies,recordKinds,cadence,weekdays,maxList,blank,sample,condition,offset,milestone,dateOverride,field,validate,projection,snapshot,fromJSON,choices,reuse,cleanSample,validDate};
})();
