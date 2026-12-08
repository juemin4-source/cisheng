import { runTests } from './runtime.mjs';
for (const name of runTests()) console.log('PASS',name);
console.log('All prototype regressions passed.');
