import { compile } from './runtime.mjs';
function parseScript(source,validate){
  if(typeof source!=="string"||source.length>2000000)throw Error("invalid source size");
  const pack={schema:1,facts:[],scopes:[],events:[]};
  let event=null,node=null,line=0;
  const ids=new Map(),locations=new Map();
  function err(msg){throw Error("第 "+line+" 行"+(event?" ["+event.id+"]":"")+"："+msg)}
  function require(v,msg){if(!v)err(msg)}
  function tokens(s){return s.trim().split(/\s+/)}
  function number(s,min,max){const n=Number(s);require(/^\d+$/.test(s)&&Number.isSafeInteger(n)&&n>=min&&n<=max,"整数超出范围："+s);return n}
  function time(s,end=false){require(/^(\d{2}):(\d{2})$/.test(s),"时间格式应为 HH:MM");const [h,m]=s.split(":").map(Number);require(m<60&&(h<24||end&&h===24&&m===0),"无效时间："+s);return h*60+m}
  function duration(s,min=0){const m=/^(\d+)(m|h|d)$/.exec(s);require(m,"时长应为 15m、2h 或 7d");const v=Number(m[1])*({m:1,h:60,d:1440}[m[2]]);require(Number.isSafeInteger(v)&&v>=min&&v<=5256000,"无效时长");return v}
  function condition(s){const m=/^(\S+)\s+(eq|neq|gte|lte|lt|gt|exists)(?:\s+(.+))?$/.exec(s);require(m,"条件格式：事实名 eq/gte/exists [JSON值]");let c={fact:m[1],op:m[2]};if(c.fact.startsWith("local.")){c.source="local";c.fact=c.fact.slice(6)}else if(c.fact.startsWith("fact.")){c.source="fact";c.fact=c.fact.slice(5)}else if(c.fact.startsWith("flag.")){c.source="flag";c.fact=c.fact.slice(5)}if(c.op!=="exists"){require(m[3]!==undefined,"缺少条件值");try{c.value=JSON.parse(m[3])}catch{err("条件值必须是 JSON 字面量")}}else require(m[3]===undefined,"exists 不接受值");return c}
  function arrow(s){const i=s.lastIndexOf(" -> ");require(i>=0,"缺少 -> 后续节点");const text=s.slice(0,i).trim(),next=s.slice(i+4).trim();require(text&&next&&!/\s/.test(next),"无效跳转");return {text,next}}
  function closeNode(){if(!node)return;if(node.type==="say")require(node.lines.length,"say 节点没有台词");if(node.type==="choice")require(node.options.length>=2,"choice 至少需要两个选项");node=null}
  function closeEvent(){closeNode();if(!event)return;require(event.trigger&&event.entry&&event.nodes.length,"缺少 trigger 或节点");event=null}
  for(const raw of source.split(/\r?\n/)){
    line++;const s=raw.trim();if(!s||s.startsWith("#"))continue;
    if(s.startsWith("@")){
      closeNode();const [cmd,...args]=tokens(s), rest=args.join(" ");
      if(cmd==="@facts"||cmd==="@scopes"||cmd==="@locals"){require(!event,"注册表必须在事件外");const target=cmd==="@facts"?pack.facts:cmd==="@scopes"?pack.scopes:(pack.locals??=[]);require(args.length,"注册表不能为空");target.push(...args);continue}
      if(cmd==="@flag"){require(!event&&args.length>=4,"标记格式：@flag ID scope global/subject JSON数组");let values;try{values=JSON.parse(args.slice(3).join(" "))}catch{err("标记取值应为 JSON 数组")}(pack.flags??=[]).push({id:args[0],scope:args[1],subject:args[2],values});continue}
      if(cmd==="@arcdef"){require(!event&&args.length>=5,"arcdef 格式：ID scope subject stage1 stage2 ...");(pack.arcs??=[]).push({id:args[0],scope:args[1],subject:args[2],stages:args.slice(3)});continue}
      if(cmd==="@capability"){require(!event&&args.length===4,"capability 格式：ID version scope subject");(pack.capabilities??=[]).push({id:args[0],version:number(args[1],1,999999),scope:args[2],subject:args[3]});continue}
      if(cmd==="@asset"){require(!event&&args.length===3,"资源格式：@asset ID 类型 版本");(pack.assets??=[]).push({id:args[0],kind:args[1],version:number(args[2],1,999999)});continue}
      if(cmd==="@event"){closeEvent();require(args.length===1&&!ids.has(args[0]),"无效或重复事件 ID");event={id:args[0],version:1,subject:"global",scope:"daily",weight:100,priority:10,cooldownMinutes:0,ttlMinutes:1440,conditions:[],entry:"",nodes:[]};ids.set(event.id,line);pack.events.push(event);continue}
      if(cmd==="@end"){require(event&&args.length===0,"无效 @end");closeEvent();continue}
      require(event,"事件外的指令");require(!event.nodes.length,"事件参数必须写在节点之前");
      switch(cmd){
        case "@version":require(args.length===1,"版本格式错误");event.version=number(rest,1,999999);break;
        case "@salience":require(args.length>=3,"salience 格式：分数 条件");(event.salience??=[]).push({bonus:number(args[0],1,100),condition:condition(args.slice(1).join(" "))});break;
        case "@arc":require(args.length===2,"arc 格式：ID stage");event.arc={id:args[0],stage:args[1]};break;
        case "@style":require(args.length===4,"style 格式：主题 渠道 注意力成本 打扰等级");event.style={topic:args[0],channel:args[1],cost:number(args[2],1,10),interrupt:number(args[3],0,3)};break;
        case "@mutex":require(args.length===1,"互斥组格式错误");event.mutex=rest;break;
        case "@scope":require(args.length===1,"范围格式错误");event.scope=rest;break;
        case "@subject":require(args.length===1&&["global","subject"].includes(rest),"主体应为 global 或 subject");event.subject=rest;break;
        case "@weight":require(args.length===1,"权重格式错误");event.weight=number(rest,1,10000);break;
        case "@priority":require(args.length===1,"优先级格式错误");event.priority=number(rest,0,100);break;
        case "@cooldown":event.cooldownMinutes=duration(rest);break;
        case "@ttl":event.ttlMinutes=duration(rest,1);break;
        case "@if":event.conditions.push(condition(rest));break;
        case "@if-json":{let c;try{c=JSON.parse(rest)}catch{err("条件必须是 JSON 对象")}event.conditions.push(c);break}
        case "@trigger":require(!event.trigger,"重复触发器");if(args[0]==="window"){require(args.length===3,"window 需要起止时刻");event.trigger={kind:"window",start:time(args[1]),end:time(args[2],true)}}else if(args[0]==="signal"){require(args.length===2,"signal 需要事件名");event.trigger={kind:"signal",name:args[1]}}
          else if(args[0]==="weekly"){require(args.length===4,"weekly 格式：1,5 08:00 10:00");event.trigger={kind:"calendar",rule:"weekly",days:args[1].split(",").map(x=>number(x,0,6)),start:time(args[2]),end:time(args[3],true)}}
          else if(args[0]==="monthly"){require(args.length===5,"monthly 格式：31 skip/last 08:00 10:00");event.trigger={kind:"calendar",rule:"monthly",day:number(args[1],1,31),missing:args[2],start:time(args[3]),end:time(args[4],true)}}
          else if(args[0]==="annual"){require(args.length===5&&/^\d{2}-\d{2}$/.test(args[1]),"annual 格式：02-29 skip/last 08:00 10:00");const [m,d]=args[1].split("-");event.trigger={kind:"calendar",rule:"annual",month:number(m,1,12),day:number(d,1,31),missing:args[2],start:time(args[3]),end:time(args[4],true)}}
          else{require(rest==="followup","未知触发类型");event.trigger={kind:"followup"}}break;
        default:err("未知参数 "+cmd)
      }continue
    }
    if(s.startsWith("::")){
      closeNode();require(event,"节点必须在事件中");const [id,type,...args]=tokens(s.slice(2));require(id&&type&&!event.nodes.some(n=>n.id===id),"无效或重复节点");
      node={id,type};locations.set(event.id+"/"+id,line);
      if(!event.entry)event.entry=id;
      switch(type){
        case "say":require(args.length===2&&args[0]==="->"||args.length===3&&args[0]==="shuffle"&&args[1]==="->","say 格式：:: id say [shuffle] -> next");node.next=args[args.length-1];node.lines=[];if(args.length===3)node.selection="shuffle";break;
        case "advance":require(args.length===3&&args[1]==="->","advance 格式：stage/complete -> end");node.to=args[0]==="complete"?null:args[0];node.next=args[2];break;
        case "offer":{const m=/^(\S+) (\d+)s (.+) -> (\S+) else (\S+) decline (\S+)$/.exec(args.join(" "));require(m,"offer 格式：能力 秒数 标签 -> success else failure decline declined");node.capability=m[1];node.timeoutMs=number(m[2],1,300)*1000;node.label=m[3];node.success=m[4];node.failure=m[5];node.decline=m[6];break}
        case "mark":{const x=arrow(args.join(" "));const m=/^(\S+)\s+(.+)$/.exec(x.text);require(m,"mark 格式：标记 JSON值/clear -> next");node.flag=m[1];if(m[2]==="clear")node.clear=true;else try{node.value=JSON.parse(m[2])}catch{err("标记值必须为 JSON 字面量")}node.next=x.next;break}
        case "choice":require(!args.length||args.length===2&&args[0]==="save","choice 格式：choice [save 变量]");node.options=[];if(args.length)node.saveAs=args[1];break;
        case "wait":{require(args.length===3&&args[1]==="->","wait 格式：2s -> next");const m=/^(\d+)(ms|s)$/.exec(args[0]);require(m,"wait 单位为 ms 或 s");node.ms=number(m[1],1,300000)*(m[2]==="s"?1000:1);node.next=args[2];break}
        case "cue":require(args.length===5&&args[3]==="->","cue 格式：类型 资源ID 动作 -> next");node.kind=args[0];node.asset=args[1];node.action=args[2];node.next=args[4];break;
        case "cue-await":{require(args.length===7&&args[3]==="->"&&args[5]==="else","cue-await 格式：voice ID 30s -> success else failure");const m=/^(\d+)(ms|s)$/.exec(args[2]);require(m,"等待回执时间格式");node.type="cue";node.kind=args[0];node.asset=args[1];node.action="play";node.next=args[4];node.await={timeoutMs:number(m[1],1,300000)*(m[2]==="s"?1000:1),failure:args[6]};break}
        case "set":{const x=arrow(args.join(" "));const m=/^(\S+)\s+(.+)$/.exec(x.text);require(m,"set 格式：变量 JSON值 -> next");node.name=m[1];try{node.value=JSON.parse(m[2])}catch{err("set 值必须为 JSON 字面量")}node.next=x.next;break}
        case "random":require(!args.length,"random 后面写权重分支");node.paths=[];break;
        case "branch-json":{const m=/^(.+)\s+\?\s+(\S+)\s+:\s+(\S+)$/.exec(args.join(" "));require(m,"branch-json 格式：JSON ? yes : no");node.type="branch";try{node.condition=JSON.parse(m[1])}catch{err("条件必须是 JSON 对象")}node.yes=m[2];node.no=m[3];break}
        case "branch":{const m=/^(.+)\s+\?\s+(\S+)\s+:\s+(\S+)$/.exec(args.join(" "));require(m,"branch 格式：条件 ? yes : no");node.condition=condition(m[1]);node.yes=m[2];node.no=m[3];break}
        case "schedule":require((args.length===4&&args[2]==="->")||(args.length===6&&args[2]==="carry"&&args[4]==="->"),"schedule 格式：事件ID 2h [carry 变量,变量] -> next");node.event=args[0];node.delayMinutes=duration(args[1],1);node.next=args[args.length-1];if(args.length===6)node.carry=args[3].split(",");break;
        case "end":require(!args.length,"end 不接受参数");break;
        default:err("未知节点类型 "+type)
      }event.nodes.push(node);continue
    }
    require(node,"台词或选项必须在节点中");
    if(node.type==="say"&&s.startsWith("> ")){node.lines.push(s.slice(2));continue}
    if(node.type==="choice"&&s.startsWith("- ")){const a=arrow(s.slice(2));const m=/^(\S+)\s+(.+)$/.exec(a.text);require(m,"选项格式：- ID 文案 -> next");node.options.push({id:m[1],label:m[2],next:a.next});continue}
    if(node.type==="random"&&s.startsWith("- ")){const x=arrow(s.slice(2));node.paths.push({weight:number(x.text,1,10000),next:x.next});continue}
    err("此节点不接受该内容")
  }
  closeEvent();
  if(new Set(pack.facts).size!==pack.facts.length||new Set(pack.scopes).size!==pack.scopes.length)err("注册表有重复项");
  // Attach event/line context to structural errors where possible.
  for(const d of pack.events){const nodes=new Set(d.nodes.map(n=>n.id));for(const n of d.nodes){const edges=n.type==="offer"?[n.success,n.failure,n.decline]:n.type==="advance"?[n.next]:n.type==="cue"&&n.await?[n.next,n.await.failure]:["say","schedule","wait","cue","set","mark"].includes(n.type)?[n.next]:n.type==="branch"?[n.yes,n.no]:n.type==="choice"?n.options.map(o=>o.next):n.type==="random"?n.paths.map(p=>p.next):[];for(const edge of edges)if(!nodes.has(edge))throw Error("第 "+locations.get(d.id+"/"+n.id)+" 行 ["+d.id+"]：目标节点不存在 "+edge)}}
  try{return validate(pack)}catch(e){throw Error("剧本包校验失败："+e.message)}
}

function inspectPack(pack){
 const links=new Set();let nodes=0,lines=0,options=0;const perEvent=[];
 for(const d of pack.events){let l=0,o=0;for(const n of d.nodes){if(n.type==="say")l+=n.lines.length;if(n.type==="choice")o+=n.options.length;if(n.type==="schedule")links.add(n.event)}nodes+=d.nodes.length;lines+=l;options+=o;perEvent.push({id:d.id,version:d.version,trigger:d.trigger.kind,nodes:d.nodes.length,lines:l,options:o})}
 return {events:pack.events.length,nodes,lines,options,orphanFollowups:pack.events.filter(d=>d.trigger.kind==="followup"&&!links.has(d.id)).map(d=>d.id),perEvent}
}

function checkUpgrade(previous,next){
 const old=new Map(previous.events.map(d=>[d.id,d]));
 const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
 for(const name of ["arcs","capabilities"]){const oldRegistry=new Map((previous[name]??[]).map(x=>[x.id,x]));for(const x of next[name]??[]){const prior=oldRegistry.get(x.id);if(prior&&JSON.stringify(canonical(prior))!==JSON.stringify(canonical(x)))throw Error(x.id+": registry identity immutable; use new ID")}}
 const oldFlags=new Map((previous.flags??[]).map(x=>[x.id,x]));
 for(const f of next.flags??[]){const p=oldFlags.get(f.id);if(p&&JSON.stringify(canonical(p))!==JSON.stringify(canonical(f)))throw Error(f.id+": flag schema immutable; use new ID")}
 const priorAssets=new Map((previous.assets??[]).map(x=>[x.id,x])),nextAssets=new Map((next.assets??[]).map(x=>[x.id,x]));
 for(const [id,x] of nextAssets){const prior=priorAssets.get(id);if(prior&&(x.version<prior.version||x.version===prior.version&&x.kind!==prior.kind))throw Error(id+": asset revision rollback or kind changed without bump")}
 for(const d of next.events){const prior=old.get(d.id);if(!prior)continue;if(d.version<prior.version)throw Error(d.id+": version rollback");if(d.version===prior.version){if(JSON.stringify(canonical(d))!==JSON.stringify(canonical(prior)))throw Error(d.id+": content changed without version bump");for(const n of d.nodes.filter(n=>n.type==="cue"))if(JSON.stringify(canonical(priorAssets.get(n.asset)))!==JSON.stringify(canonical(nextAssets.get(n.asset))))throw Error(d.id+": referenced asset changed without event version bump")}}
 return true
}
export { parseScript, inspectPack, checkUpgrade };
export const compileScript = source => parseScript(source,compile);
