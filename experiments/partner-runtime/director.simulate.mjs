import * as lib from './runtime.mjs';
function simulateDirector(lib,profiles=8,days=14){
 const styles=[{topic:"work",weight:700,cost:1,interrupt:0},{topic:"hobby",weight:100,cost:1,interrupt:0},{topic:"memory",weight:100,cost:1,interrupt:0},{topic:"rest",weight:100,cost:1,interrupt:0}];
 const p=lib.prepare({schema:1,facts:[],scopes:["daily"],events:styles.map(x=>({id:x.topic,version:1,scope:"daily",subject:"global",weight:x.weight,priority:10,cooldownMinutes:0,ttlMinutes:60,conditions:[],style:{topic:x.topic,channel:"chat",cost:x.cost,interrupt:x.interrupt},trigger:{kind:"signal",name:"opportunity"},entry:"a",nodes:[{id:"a",type:"say",lines:[x.topic],next:"z"},{id:"z",type:"end"}]}))});
 const output=[];
 for(const policy of ["legacy","diversity","paced"]){
  let starts=0,repeats=0,pairs=0,maxHour=0,duplicates=0;const topics={};
  for(let profile=0;profile<profiles;profile++){
   let s=lib.initial(profile+1),last=null;const times=[];
   const c={allowedScopes:["daily"],offsetMinutes:0,dailyBudget:50,quiet:false,global:{},subjects:{},...(policy==="legacy"?{}:{director:{attention:"free",hourBudget:policy==="paced"?2:100,minGapMs:policy==="paced"?20*60000:0,topicWindow:6,maxInterrupt:3}})};
   for(let day=0;day<days;day++)for(const h of [8,12,16,20])for(const minute of [0,5,10,30]){
    const now=Date.UTC(2027,0,1)+(day*1440+h*60+minute)*60000;
    const r=lib.transition(p,s,{kind:"signal",name:"opportunity",signalId:`d${day}h${h}m${minute}`,now},c);s=r.state;
    for(const l of r.log.filter(x=>x.event==="start")){starts++;topics[l.definition]=(topics[l.definition]??0)+1;if(last!==null){pairs++;if(last===l.definition)repeats++}last=l.definition;times.push(now);maxHour=Math.max(maxHour,times.filter(x=>now-x<3600000).length)}
   }
   duplicates+=s.inbox.length-new Set(s.inbox.map(x=>x.id)).size
  }
  output.push({policy,profiles,days,starts,topics,adjacentSameTopic:repeats,adjacentPairs:pairs,repeatRate:Number((repeats/pairs).toFixed(4)),maxStartsInRollingHour:maxHour,duplicateOutputs:duplicates})
 }
 return output
}
console.log(JSON.stringify(simulateDirector(lib),null,2));
