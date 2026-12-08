import { readFileSync,writeFileSync } from 'node:fs';
import { compileScript,inspectPack,checkUpgrade } from './authoring.mjs';
const [input,output,previous]=process.argv.slice(2);
if(!input||!output){console.error('Usage: node compile.mjs input.story output.json [previous.json]');process.exit(2)}
try{
 const p=compileScript(readFileSync(input,'utf8'));
 if(previous)checkUpgrade(JSON.parse(readFileSync(previous,'utf8')),p);
 const report=inspectPack(p);
 if(report.orphanFollowups.length)throw Error('Unreferenced followups: '+report.orphanFollowups.join(', '));
 writeFileSync(output,JSON.stringify(p,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
}catch(e){console.error(e.message);process.exitCode=1}
