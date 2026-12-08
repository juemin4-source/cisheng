import { readFileSync } from 'node:fs';
import { compile, initial, transition } from './runtime.mjs';
const pack=compile(JSON.parse(readFileSync(new URL('./events.json',import.meta.url),'utf8')));
const MIN=60000, start=Date.UTC(2027,0,1);
const distribution={}, statuses={};let messages=0, choices=0, total=0;
for(let profile=0;profile<20;profile++){
 let s=initial(profile+1);
 const c={allowedScopes:profile%5===0?['daily']:['daily','work'],offsetMinutes:0,dailyBudget:1+profile%4,quiet:false,silenceWeight:25,global:{},subjects:{a:{minutes:90,active:true},b:{minutes:45,active:true}}};
 function send(input){const r=transition(pack,s,input,c);s=r.state;for(const l of r.log)if(l.event==='start')distribution[l.definition]=(distribution[l.definition]||0)+1;}
 for(let day=0;day<30;day++){
   c.quiet=(day+profile)%9===0;
   for(const hour of [8,12,14,17,22]){
     const now=start+(day*1440+hour*60)*MIN;
     send({kind:'tick',now});
     if(hour===17)send({kind:'signal',now,name:'session.finished',signalId:'s'+day,subject:day%2?'a':'b'});
     for(const i of s.instances.filter(i=>i.status==='waiting')){
       const d=pack.events.find(d=>d.id===i.definition);const n=d.nodes.find(n=>n.id===i.node);
       if(n&&((day+profile)%3!==0)){send({kind:'choose',now,instance:i.id,choiceId:i.id+':'+i.node+':choice',option:n.options[(day+profile)%n.options.length].id});choices++;}
     }
   }
 }
 total+=s.instances.length;messages+=s.inbox.length;
 if(new Set(s.inbox.map(m=>m.id)).size!==s.inbox.length)throw Error('duplicate output');
 for(const i of s.instances)statuses[i.status]=(statuses[i.status]||0)+1;
}
console.log(JSON.stringify({profiles:20,daysPerProfile:30,totalInstances:total,messages,choices,distribution,statuses,unseenDefinitions:pack.events.filter(d=>!distribution[d.id]).map(d=>d.id)},null,2));
