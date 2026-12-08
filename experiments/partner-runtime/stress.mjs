import * as lib from './runtime.mjs';
function stress(lib,days=30,profiles=4,selectionPolicy="legacy"){
 const events=Array.from({length:500},(_,i)=>({id:"synthetic_"+i,version:1,scope:"daily",subject:"global",weight:1+(i%10),priority:10,cooldownMinutes:1440,ttlMinutes:120,conditions:[],trigger:{kind:"window",start:420+Math.floor(i/100)*180,end:480+Math.floor(i/100)*180},entry:"a",nodes:[{id:"a",type:"say",lines:["Synthetic "+i],next:"z"},{id:"z",type:"end"}]}));
 const p=lib.prepare({schema:1,facts:[],scopes:["daily"],events}),counts=new Set();let starts=0,dup=0,maxAttempts=0;
 for(let profile=0;profile<profiles;profile++){let state=lib.initial(profile+1);const c={allowedScopes:["daily"],offsetMinutes:0,dailyBudget:3,quiet:false,debug:true,selectionPolicy,silenceWeight:20,global:{},subjects:{}};for(let day=0;day<days;day++){c.quiet=(day+profile)%11===0;for(const hour of [7,10,13,16,19]){const now=Date.UTC(2027,0,1)+(day*1440+hour*60)*60000;const x=lib.transition(p,state,{kind:"tick",now},c);state=x.state;for(const l of x.log)if(l.event==="start"){counts.add(l.definition);starts++}}}dup+=state.inbox.length-new Set(state.inbox.map(x=>x.id)).size;maxAttempts=Math.max(maxAttempts,state.attempts.length)}
 return {selectionPolicy,definitions:500,profiles,days,starts,uniqueDefinitions:counts.size,duplicateOutputs:dup,maxAttemptsPerProfile:maxAttempts}
}
console.log(JSON.stringify([stress(lib),stress(lib,30,4,"balanced")],null,2));
