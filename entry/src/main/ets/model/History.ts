import type { LifeBook, LifeNote, LifeTrace } from './Journal.ts';
import type { ChatFact, ChatCounter } from './ChatTypes.ts';
import type { DiaryContent } from './MailTypes.ts';
import type { WantFact } from './WantDoTypes.ts';
import { dateKey, diaryDayAt, spanTime, traceTime } from './Journal.ts';
import { wantLineage } from './WantDo.ts';
import { futureTopics } from './Future.ts';

// Owner projection only. Both clients use these predicates before search or aggregation.
export interface HistorySource { id: string; name: string; enabled: boolean }
export interface HistoryRecord {
  id: string; kind: string; source: string; at: number; title: string; body: string;
  page: string; target: string; trace?: LifeTrace; amount?: number; unit?: string;
}
export interface HistoryVisibility {
  id: string; hidden?: boolean; locked?: boolean; deleted?: boolean; draft?: boolean|DiaryContent; sealed?: boolean;
  void?: boolean; voided?: boolean; delivery?: string; availableAt?: number;
}
export function historyVisible(x: HistoryVisibility|undefined|null, now: number): boolean {
  return !!x&&!x.hidden&&!x.locked&&!x.deleted&&x.draft!==true&&x.sealed!==true&&!x.void&&!x.voided&&
    x.delivery!=='pending'&&x.delivery!=='sealed'&&!(x.availableAt!==undefined&&x.availableAt>now);
}
export function historyCatalog(book: LifeBook): HistorySource[] {
  const ids: HistorySource[]=book.rooms.map((r):HistorySource=>({id:'room:'+r.id,name:r.title,enabled:true}));
  ids.push({id:'mail',name:'收件箱',enabled:true},{id:'future',name:'未来',enabled:true},
    {id:'want',name:'想做',enabled:true},{id:'unassigned',name:'未归属时迹',enabled:true});
  return ids;
}
export class HistoryAccess {
  private sourceAccess: Map<string,boolean>=new Map<string,boolean>();
  private hiddenRooms:Set<string>=new Set<string>();
  readonly notes: Map<string,LifeNote>=new Map<string,LifeNote>();
  readonly facts: Map<string,ChatFact>=new Map<string,ChatFact>();
  readonly counters: Map<string,ChatCounter>=new Map<string,ChatCounter>();
  readonly wantFacts: Map<string,WantFact>=new Map<string,WantFact>();
  readonly sources:HistorySource[]=[];
  private traces:Map<string,LifeTrace>=new Map<string,LifeTrace>();
  private book:LifeBook;
  private now:number;
  constructor(book:LifeBook, now:number){
    this.book=book;this.now=now;
    for(const c of book.chat?.configs??[])if(c.hidden)this.hiddenRooms.add('room:'+c.roomId);
    for(const s of historyCatalog(book))if(!this.hiddenRooms.has(s.id)){
      s.enabled=!book.historyHiddenSources?.includes(s.id); this.sources.push(s);this.sourceAccess.set(s.id,s.enabled);
    }
    for(const n of book.notes)this.notes.set(n.id,n);
    for(const f of book.chat?.facts??[])this.facts.set(f.id,f);
    for(const c of book.chat?.counters??[])this.counters.set(c.id,c);
    for(const f of book.want?.facts??[])this.wantFacts.set(f.id,f);
    for(const t of book.traces)this.traces.set(t.id,t);
  }
  allowed=(id:string):boolean=>this.sourceAccess.get(id)===true;
  visible=(x:HistoryVisibility|undefined|null):boolean=>historyVisible(x,this.now);
  classAllowed=(ids:string[]):boolean=>ids.every((initial:string):boolean=>{
    let id=initial; const seen=new Set<string>();
    while(id&&!seen.has(id)){
      seen.add(id); const drawer=this.book.drawers.find(d=>d.id===id); if(!drawer)break;
      if(!this.visible(drawer))return false; id=drawer.parentId??'';
    }
    return true;
  });
  noteAllowed=(n:LifeNote|undefined,seen:Set<string>=new Set<string>()):boolean=>{
    if(!n||!this.visible(n)||n.at>this.now||!this.allowed('room:'+n.room)||seen.has(n.id))return false;
    if(n.room==='files'&&!this.book.mail?.marked?.includes(n.id))return false;
    const f=n.factId?this.facts.get(n.factId):undefined;
    if(n.factId&&(!f||!this.visible(f)||!this.allowed('room:'+f.roomId)||(!!f.counterId&&!this.visible(this.counters.get(f.counterId)))))return false;
    if(n.want?.factId&&!this.visible(this.wantFacts.get(n.want.factId)))return false;
    if(n.kind==='trace'){
      const t=this.traces.get(n.ref); if(!t||!this.visible(t)||t.futureVoid||!this.classAllowed([t.drawer].concat(t.lineage??wantLineage(this.book,t.drawer))))return false;
    }
    seen.add(n.id);
    for(const id of [n.replyTo,n.sourceId,f?.sourceId])if(id&&!this.noteAllowed(this.notes.get(id),new Set<string>(seen)))return false;
    return true;
  };
}

export function historyRecords(book:LifeBook,now:number,access:HistoryAccess=new HistoryAccess(book,now)):HistoryRecord[]{
  const records:HistoryRecord[]=[];
  const add=(r:HistoryRecord):void=>{if(access.allowed(r.source)&&Number.isFinite(r.at)&&r.at<=now)records.push(r);};
  const traceNotes=new Map<string,LifeNote>(),factNotes=new Map<string,LifeNote>(),wantNotes=new Map<string,LifeNote>();
  for(const n of book.notes){
    if(n.kind==='trace'&&!traceNotes.has(n.ref))traceNotes.set(n.ref,n);
    if(n.factId&&n.kind!=='reference'&&!factNotes.has(n.factId))factNotes.set(n.factId,n);
    if(n.kind==='want_fact'&&n.want?.factId&&!wantNotes.has(n.want.factId))wantNotes.set(n.want.factId,n);
  }
  for(const t of book.traces){
    const n=traceNotes.get(t.id);
    if(!access.visible(t)||t.futureVoid||(n&&!access.noteAllowed(n))||!access.classAllowed([t.drawer].concat(t.lineage??wantLineage(book,t.drawer))))continue;
    add({id:'trace:'+t.id,kind:'time',source:n?'room:'+n.room:'unassigned',at:t.revisedTimingAt??t.spans[0]?.from??t.at,
      title:t.title,body:t.bookmark,page:'trace',target:t.id,trace:t});
  }
  for(const f of access.facts.values()){
    const n=factNotes.get(f.id);
    if(!n||n.kind==='chat_rule'||!access.noteAllowed(n))continue;
    const kind=f.kind==='count'?'count':f.kind==='photo'?'photo':f.kind==='place'||f.kind==='thing'?'object':'text';
    add({id:'fact:'+f.id,kind:kind,source:'room:'+f.roomId,at:f.at,title:f.futureName||f.title,body:[f.detail,f.comment].filter(Boolean).join(' · '),
      page:'roomNote',target:n.id,amount:kind==='count'?f.delta:undefined,unit:f.unit});
  }
  for(const f of access.wantFacts.values()){
    const n=wantNotes.get(f.id),origin=f.sourceId?access.notes.get(f.sourceId):undefined;
    if(!access.visible(f)||(n&&!access.noteAllowed(n))||(f.sourceId&&!access.noteAllowed(origin)))continue;
    if(origin&&(['count','trace','want_fact'].includes(origin.kind)||(origin.factId&&access.facts.get(origin.factId)?.kind==='count')))continue;
    const label=book.want?.habits.find(h=>h.id===f.objectId)?.title??book.tasks.find(t=>t.id===f.objectId)?.title;
    if(label)add({id:'want:'+f.id,kind:'count',source:'want',at:f.at,title:label,body:'',page:n?'roomNote':book.want?.habits.some(h=>h.id===f.objectId)?'habit':'task',target:n?.id??f.objectId,amount:f.amount,unit:f.unit});
  }
  const diaryDays=new Set<string>((book.mail?.pages??[]).filter(p=>!!p.saved&&!p.specialty).map(p=>p.day));
  for(const n of book.notes){
    if(['reference','proactive','chat_rule','want_reminder','future_invite','diary_invite','trace'].includes(n.kind)||n.factId||n.sourceTrace||n.want?.factId||!access.noteAllowed(n))continue;
    const daily=n.room==='daily'; if(daily&&(n.kind!=='text'||diaryDays.has(dateKey(n.at))))continue;
    add({id:'note:'+n.id,kind:daily?'letter':n.kind==='photo'?'photo':n.kind==='count'?'count':'text',source:'room:'+n.room,at:n.at,
      title:n.text.trim().split('\n')[0].slice(0,90)||'聊天记录',body:n.text,page:daily?'room':'roomNote',target:daily?'daily':n.id,
      amount:n.kind==='count'?1:undefined,unit:n.kind==='count'?'次':undefined});
  }
  for(const p of book.mail?.pages??[]){
    if(!p.saved||p.day>dateKey(now)||!access.visible(p))continue;
    const text=p.saved.sections.flatMap(s=>s.blocks.filter(b=>b.kind==='text'||b.kind==='image').map(b=>b.text||b.caption||'')).concat([p.saved.extraAnswer]).join('\n');
    add({id:'diary:'+p.id,kind:'letter',source:'room:daily',at:Math.min(diaryDayAt(p.day),now),title:p.template.name,body:text,page:'diaryRead',target:p.id});
  }
  const indexed=new Set<string>();const diaryIds=new Set<string>();const traceIds=new Set<string>();
  for(const r of records){if(r.trace)traceIds.add(r.trace.id);if(r.page==='roomNote')indexed.add(r.target);if(r.id.startsWith('diary:')||(r.source==='room:daily'&&r.id.startsWith('note:')))diaryIds.add(r.id.slice(r.id.indexOf(':')+1));}
  for(const n of traceNotes.values())if(traceIds.has(n.ref))indexed.add(n.id);
  for(const l of book.mail?.letters??[]){
    if(!access.visible(l)||l.day>dateKey(now)||l.type==='welcome'||l.type==='summary')continue;
    if(l.id.startsWith('delivery:')&&!book.mail?.scheduled.some(s=>s.id===l.id.slice(9)&&s.status==='delivered'))continue;
    if(l.sourceKind==='record'&&(!indexed.has(l.sourceId)||!access.noteAllowed(access.notes.get(l.sourceId))))continue;
    if(l.sourceKind==='diary'&&!diaryIds.has(l.sourceId))continue;
    if(l.sourceKind==='task'&&!access.allowed('want'))continue;
    add({id:'letter:'+l.id,kind:'letter',source:'mail',at:Math.min(diaryDayAt(l.day),now),title:l.title,body:l.body+'\n'+l.quote,page:'mailLetter',target:l.id});
  }
  const topics=futureTopics(book);
  for(const a of book.answers)if(access.visible(a))add({id:'legacy:'+a.id,kind:'answer',source:'future',at:a.at,title:'历次回答',body:a.wish,page:'legacyAnswer',target:a.id});
  for(const a of book.future?.answers??[]){
    const topic=topics.find(t=>t.id===a.topicId);
    if(topic&&access.visible(a)&&a.status!=='draft')add({id:'answer:'+a.id,kind:'answer',source:'future',at:a.at,title:topic.title,body:a.values.note??'',page:'futureSnapshot',target:a.id});
  }
  return records.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
}

export function historyTime(row:HistoryRecord,from:number,to:number):number{
  return row.trace?.confirmed?traceTime(row.trace,from,to):0;
}
export function historyInWindow(row:HistoryRecord,from:number,to:number):boolean{
  if(row.at>=from&&row.at<to)return true;
  if(row.trace?.confirmed)return historyTime(row,from,to)>0;
  return !!row.trace&&row.trace.revisedTimingAt===undefined&&spanTime(row.trace.spans,from,to)>0;
}
