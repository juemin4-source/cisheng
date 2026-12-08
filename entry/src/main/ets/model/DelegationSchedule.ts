import type { DelegationDefinition } from './DelegationTypes';

export const DELEGATION_DAY=86400000;
export function delegationMonth(at:number,offset:number):number {
  const d=new Date(at+offset*60000);
  return d.getUTCFullYear()*12+d.getUTCMonth();
}
export function delegationMonthDue(d:DelegationDefinition,serial:number):number {
  const year=Math.floor(serial/12), month=serial%12, offset=d.utcOffsetMinutes??0;
  const first=new Date(d.dueAt+offset*60000);
  const last=new Date(Date.UTC(year,month+1,0)).getUTCDate();
  return Date.UTC(year,month,Math.min(d.monthDay??1,last),first.getUTCHours(),first.getUTCMinutes())-offset*60000;
}
