import {prepare, initial, transition} from "./runtime.mjs";
const MIN=60000, DAY=86400000;
export const OFFSET=480;
export const localTime=(day,hm="12:00",offset=OFFSET)=>Date.parse(day+"T"+hm+":00Z")-offset*MIN;
export const localLabel=(at,offset=OFFSET)=>new Date(at+offset*MIN).toISOString().slice(0,16).replace("T"," ");
export const scopes=["daily","work","records","discover","memory"];
export const factKeys=["confirmed","seconds","late","beforeHours","totalHours","hasCheckpoint","checkpoint","firstCount","hasLocation","linked","finished","saved","years","date","delivered","visible","recallAllowed","sourceDate","nextDate","waiting","compared","drawerCountBefore","drawerCount","isFriday","isLeap"];
const eq=(fact,value)=>({fact,op:"eq",value});
const num=(fact,op,value)=>({fact,op,value});
const variants=(...lines)=>lines.map((x,i)=>({text:x,weight:i===0?70:15}));
const rule=(id,title,signal,scope,subject,conditions,lines,opts={})=>({id,title,trigger:{kind:"signal",name:signal},scope,subject,conditions,variants:variants(...lines),priority:10,weight:100,cooldownMinutes:0,channel:"inline",...opts});
export const defaults=[
 { ...rule("morning","早安","unused","daily","global",[],["早。","早安。","早上好。"],{channel:"chat"}),trigger:{kind:"window",start:420,end:600}},
 { ...rule("evening","晚安","unused","daily","global",[],["晚安。","明天见。"],{channel:"chat"}),trigger:{kind:"window",start:1260,end:1410}},
 rule("finish","普通收工","session.finished","work","subject",[eq("confirmed",true)],["收工！","下班！","本次营业结束。"],{variants:[{text:"",weight:65},{text:"收工！",weight:22},{text:"下班！",weight:10},{text:"本次营业结束。",weight:3}]}),
 rule("short","很短的计时","session.finished","work","subject",[eq("confirmed",true),num("seconds","lte",8)],["这就结束了？","啊？"],{priority:30,variants:[{text:"",weight:70},{text:"这就结束了？",weight:25},{text:"啊？",weight:5}]}),
 rule("late","凌晨收工","session.finished","work","subject",[eq("confirmed",true),eq("late",true)],["……几点了都。","收工。"],{priority:20,variants:[{text:"",weight:65},{text:"……几点了都。",weight:20},{text:"收工。",weight:15}]}),
 rule("anomaly","时迹待核对","session.finished","work","subject",[eq("confirmed",false)],["是不是忘关计时器了？","这段先核对一下。"],{priority:80,variants:[{text:"",weight:80},{text:"是不是忘关计时器了？",weight:10},{text:"这段先核对一下。",weight:10}]}),
 rule("resume","接上创作断点","session.started","work","subject",[eq("hasCheckpoint",true),{fact:"checkpoint",op:"exists"}],["上次做到这儿：{{fact.checkpoint|查看原记录}}。"],{entry:"打开原断点"}),
 rule("hundred","累计记录100小时","session.finished","work","subject",[eq("confirmed",true),num("beforeHours","lt",100),num("totalHours","gte",100)],["等等，一百小时了？","100小时！"],{priority:70,once:true,entry:"看抽屉统计"}),
 rule("counter","首次使用计数器","count.added","discover","subject",[eq("firstCount",true)],["对了，单位可以自己改。","次数、页数什么的，都能记。"],{once:true,entry:"设置计数器"}),
 rule("location","保存物品位置","thing.saved","records","subject",[eq("hasLocation",true)],["下次找不到就来搜。","记了。"],{variants:[{text:"",weight:60},{text:"下次找不到就来搜。",weight:30},{text:"记了。",weight:10}],entry:"查看物品"}),
 rule("link","聊天关联抽屉","drawer.linked","discover","subject",[eq("linked",true)],["连上了。以后可以从这儿去抽屉。"],{once:true,entry:"查看关联"}),
 rule("task","完成长期事项","task.completed","records","subject",[eq("finished",true)],["完事儿！","这事儿终于完了。"],{entry:"查看事项"}),
 rule("diary","保存日记","diary.saved","records","global",[eq("saved",true)],["写完啦。","记了。"],{variants:[{text:"",weight:75},{text:"写完啦。",weight:20},{text:"记了。",weight:5}]}),
 rule("letter10","预约十年后的信","letter.scheduled","records","subject",[num("years","gte",10),{fact:"date",op:"exists"}],["好家伙，十年。","那就十年后见。"],{entry:"查看预约"}),
 rule("letterDue","未来来信已经投递","letter.delivered","memory","subject",[eq("delivered",true),eq("visible",true)],["有封以前写的信。"],{once:true,channel:"mail",entry:"打开来信"}),
 rule("recall","去年今日","history.recall","memory","subject",[eq("visible",true),eq("recallAllowed",true),{fact:"sourceDate",op:"exists"}],["去年的今天。","{{fact.sourceDate|以前的某一天}}。"],{once:true,channel:"mail",entry:"查看原记录"}),
 rule("cycle","换床单重新计算周期","cycle.completed","records","subject",[{fact:"nextDate",op:"exists"}],["下次换床单：{{fact.nextDate|查看安排}}。"],{entry:"查看下一次"}),
 rule("refund","退款进入等待","follow.waiting","records","subject",[eq("waiting",true),{fact:"nextDate",op:"exists"}],["先放着，{{fact.nextDate|约好的日子}}再查。"],{entry:"查看等待事项"}),
 rule("compare","重新回答未来问题","observation.answered","discover","subject",[eq("compared",true)],["看看上次怎么答的？"],{entry:"并排查看"}),
 { ...rule("friday","周五傍晚","unused","daily","global",[],["星期五！"],{variants:[{text:"",weight:85},{text:"星期五！",weight:15}],channel:"ambient"}),trigger:{kind:"calendar",rule:"weekly",days:[5],start:1020,end:1260}},
 { ...rule("leap","闰日","unused","daily","global",[],["今天白赚一天。","二月，多了一天。"],{channel:"ambient",priority:40}),trigger:{kind:"calendar",rule:"annual",month:2,day:29,missing:"skip",start:0,end:1440}},
 rule("drawer100","第100个抽屉","drawer.created","records","global",[num("drawerCountBefore","lt",100),num("drawerCount","gte",100)],["要不再买个柜子？","一百个抽屉。"],{once:true})
];
const p=(id,ruleId,day,hm,facts,receipt,subject="demo-project")=>({id,ruleId,day,hm,facts,receipt,subject});
export const presets=[
 p("morning","morning","2028-02-25","08:00",{},"打开应用"),
 p("evening","evening","2028-02-25","22:00",{},"打开应用"),
 p("finish","finish","2028-02-25","14:00",{confirmed:true,seconds:5040,late:false,beforeHours:12,totalHours:13.4},"已记录本次时迹 · 1h 24m"),
 p("short","short","2028-02-25","14:00",{confirmed:true,seconds:5,late:false,beforeHours:1,totalHours:1.001},"已记录本次时迹 · 5s"),
 p("late","late","2028-02-25","03:00",{confirmed:true,seconds:7200,late:true,beforeHours:22,totalHours:24},"已记录本次时迹 · 2h"),
 p("anomaly","anomaly","2028-02-25","18:00",{confirmed:false,seconds:32400,late:false},"时迹待核对 · 不计入确认统计"),
 p("resume","resume","2028-02-25","09:00",{hasCheckpoint:true,checkpoint:"接着改技能特效"},"计时已开始"),
 p("hundred","hundred","2028-02-25","16:00",{confirmed:true,seconds:7200,late:false,beforeHours:99,totalHours:101},"已记录本次时迹 · 2h"),
 p("counter","counter","2028-02-25","14:00",{firstCount:true},"计数已记录","books"),
 p("location","location","2028-02-25","14:00",{hasLocation:true},"已记录：备用钥匙 · 玄关第二格","keys"),
 p("link","link","2028-02-25","14:00",{linked:true},"关联已保存","room-drawer"),
 p("task","task","2028-02-25","14:00",{finished:true},"事项已完成","old-task"),
 p("diary","diary","2028-02-25","21:00",{saved:true},"日记已保存"),
 p("letter10","letter10","2028-02-25","14:00",{years:10,date:"2038-02-25"},"预约日期：2038-02-25（模拟）","letter-1"),
 p("letterDue","letterDue","2038-02-25","09:00",{delivered:true,visible:true},"正式来信已由模拟业务投递","letter-1"),
 p("recall","recall","2028-02-25","14:00",{visible:true,recallAllowed:true,sourceDate:"2027-02-25"},"已取得授权的历史记录","old-photo"),
 p("cycle","cycle","2028-02-25","14:00",{nextDate:"2028-03-10"},"本次完成已记录；模拟业务给出下一日期","sheet"),
 p("refund","refund","2028-02-25","14:00",{waiting:true,nextDate:"2028-02-28"},"等待状态已保存","refund-1"),
 p("compare","compare","2028-02-25","14:00",{compared:true},"新回答已保存，旧回答仍保留","topic-1"),
 p("friday","friday","2028-02-25","18:00",{},"打开应用"),
 p("leap","leap","2028-02-29","12:00",{},"打开应用"),
 p("drawer100","drawer100","2028-02-25","14:00",{drawerCountBefore:99,drawerCount:100},"抽屉已创建")
];
export const clone=x=>JSON.parse(JSON.stringify(x));
function check(ok,msg){if(!ok)throw Error(msg)}
export function compileContent(rows){
 check(Array.isArray(rows)&&rows.length>0&&rows.length<=500,"内容数量不合法");
 const flags=[],events=[];
 for(const r of rows){
   check(typeof r.title==="string"&&r.title.trim()&&["inline","chat","mail","ambient"].includes(r.channel),"标题或渠道错误");
   check(Array.isArray(r.variants)&&r.variants.length>=1&&r.variants.length<=16&&r.variants.every(x=>typeof x.text==="string"&&x.text.length<=1000&&Number.isInteger(x.weight)&&x.weight>=0&&x.weight<=10000),"文案或权重错误："+r.id);
   const v=r.variants.filter(x=>x.weight>0);check(v.length>0,"至少一个正权重："+r.id);
   const conditions=clone(r.conditions),nodes=[],z={id:"z",type:"end"};
   const flag="seen."+r.id;
   if(r.once){flags.push({id:flag,scope:r.scope,subject:r.subject,values:[true]});conditions.push({op:"not",condition:{source:"flag",fact:flag,op:"exists"}})}
   const paths=v.map((x,i)=>({weight:x.weight,next:x.text?"v"+i:"z"}));
   const mark=r.once&&v.some(x=>x.text);
   v.forEach((x,i)=>{if(x.text)nodes.push({id:"v"+i,type:"say",lines:[x.text],next:mark?"m":"z"})});
   if(mark)nodes.push({id:"m",type:"mark",flag,value:true,next:"z"});
   const entry=paths.length===1?paths[0].next:"a";
   if(paths.length>1)nodes.unshift({id:"a",type:"random",paths});
   nodes.push(z);
   events.push({id:r.id,version:1,scope:r.scope,subject:r.subject,trigger:clone(r.trigger),conditions,entry,nodes,weight:r.weight,priority:r.priority,cooldownMinutes:r.cooldownMinutes,ttlMinutes:1440,style:{topic:r.scope,channel:r.channel==="mail"?"letter":r.channel==="chat"?"chat":"scene",cost:1,interrupt:r.channel==="chat"||r.channel==="mail"?1:0}});
 }
 return prepare({schema:1,facts:factKeys,scopes,flags,events});
}
export function createLab(seed=12345){return {state:initial(seed),seq:0,logs:[],outputs:[],receipts:[]}}
export function execute(rows,pack,lab,preset,opts={}){
 const row=rows.find(r=>r.id===preset.ruleId);check(row,"未找到情境定义");
 const now=localTime(preset.day,preset.hm,opts.offset??OFFSET);check(Number.isFinite(now),"日期不合法");
 const subject=preset.subject||"demo-project",facts=clone(preset.facts??{});
 const context={global:facts,subjects:{[subject]:facts},allowedScopes:opts.allowedScopes??scopes,offsetMinutes:opts.offset??OFFSET,dailyBudget:opts.dailyBudget??30,quiet:!!opts.quiet,silenceWeight:opts.silenceWeight??0,selectionPolicy:"legacy",debug:true,...(opts.director?{director:opts.director}:{})};
 const id=opts.signalId??"lab-"+(lab.seq+1);
 const input=row.trigger.kind==="signal"?{kind:"signal",name:row.trigger.name,subject,signalId:id,now}:{kind:"tick",now};
 const result=transition(pack,lab.state,input,context);
 const map=new Map(rows.map(r=>[r.id,r]));
 const fresh=result.state.inbox.slice(lab.state.inbox.length).map(m=>{const i=result.state.instances.find(i=>i.id===m.instance);const d=map.get(i.definition);return {...m,definition:i.definition,channel:d.channel,title:d.title,entry:d.entry??""}});
 const receipt={at:now,preset:preset.id,subject,text:preset.receipt??"模拟业务操作",id};
 return {state:result.state,seq:lab.seq+1,logs:result.log,outputs:[...lab.outputs,...fresh],receipts:[...lab.receipts,receipt],fresh,receipt};
}
export function simulate(rows,days=7,seed=12345,opts={}){
 check([1,7,30,365].includes(days),"天数不合法");const pack=compileContent(rows);let lab=createLab(seed),counts={},channels={},attempts=0,silent=0;
 const base=Date.UTC(2028,0,1);let hours=0;
 for(let i=0;i<days;i++){
   const day=new Date(base+i*DAY).toISOString().slice(0,10),next=hours+2;
   const entries=[["morning","08:00",{}],["finish","14:00",{confirmed:true,seconds:7200,late:false,beforeHours:hours,totalHours:next}],["friday","18:00",{}],["evening","22:00",{}]];
   for(const [id,hm,facts] of entries){const sample=presets.find(p=>p.id===id);lab=execute(rows,pack,lab,{...sample,day,hm,facts},opts);attempts++;if(!lab.fresh.length)silent++;for(const x of lab.fresh){counts[x.definition]=(counts[x.definition]??0)+1;channels[x.channel]=(channels[x.channel]??0)+1}}
   hours=next;
 }
 return {days,attempts,silent,outputs:lab.outputs.length,counts,channels,duplicateIds:lab.outputs.length-new Set(lab.outputs.map(x=>x.id)).size,tail:lab.outputs.slice(-15)};
}
