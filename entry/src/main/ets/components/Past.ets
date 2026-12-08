import { LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { LifeBook, LifeOpen, LifeDrawer, LifeTrace, LifeTraceRevision, LifeSpan, freshBook, duration, dateKey, diaryDayAt, periodStart, spanTime, traceTime, stamp, hhmmss } from '../model/Journal';
import { HistoryAccess, HistoryRecord, HistorySource, historyRecords, historyInWindow, historyTime } from '../model/History';
import { LifePanel, LifeAction, LifeHint, LifeLine, INK, OLIVE, MUTED } from './Paper';

const kinds:string[]=['','time','count','text','letter','photo','object','answer'];
const kindLabels:string[]=['全部类型','时迹','计数与成果','聊天记录','信与日记','照片','对象记录','未来回答'];
interface HistoryRange { from:number; to:number }
export interface PastState { period:string; source:string; kind:string; q:string; from:string; to:string; limit:number; stats:boolean; drawer:string; monthShift:number; y:number }
export function firstPast():PastState{return {period:'本周',source:'',kind:'',q:'',from:'',to:'',limit:40,stats:false,drawer:'',monthShift:0,y:0};}

interface CalendarDay { key:string; label:string; marked:boolean }
export function copyPast(s:PastState,y:number):PastState{return {period:s.period,source:s.source,kind:s.kind,q:s.q,
  from:s.from,to:s.to,limit:s.limit,stats:s.stats,drawer:s.drawer,monthShift:s.monthShift,y:y};}

@Component
export struct PastHome {
  @Prop journal:LifeBook=freshBook(); @Prop initial:PastState=firstPast(); open:LifeOpen=()=>{};
  remember:(s:PastState)=>void=()=>{};
  @State private view:PastState=firstPast();
  private now:number=Date.now();
  private readBook:LifeBook|undefined;
  private indexed:HistoryRecord[]=[];
  private sourceIndex:HistorySource[]=[];
  private ensureIndex():void{
    if(this.readBook===this.journal)return;
    this.readBook=this.journal;
    const access=new HistoryAccess(this.journal,this.now);
    this.indexed=historyRecords(this.journal,this.now,access);this.sourceIndex=access.sources.filter(s=>s.enabled);
  }
  private month():Date{
    const base=new Date(this.now);return new Date(base.getFullYear(),base.getMonth()+this.view.monthShift,1);
  }
  private calendarDays():CalendarDay[]{
    this.ensureIndex();
    const start=this.month(),days:CalendarDay[]=[];
    const offset=(start.getDay()+6)%7,last=new Date(start.getFullYear(),start.getMonth()+1,0).getDate();
    for(let i=0;i<offset;i++)days.push({key:'pad-'+i,label:'',marked:false});
    const available=this.indexed.filter(r=>!this.view.source||r.source===this.view.source);
    for(let i=1;i<=last;i++){
      const from=new Date(start.getFullYear(),start.getMonth(),i),to=new Date(start.getFullYear(),start.getMonth(),i+1);
      days.push({key:dateKey(from.getTime()),label:String(i),marked:available.some(r=>historyInWindow(r,from.getTime(),to.getTime()))});
    }
    return days;
  }
  private changeMonth(delta:number):void{this.view.monthShift=Math.min(0,this.view.monthShift+delta);this.save(false);}
  private useCalendar():void{
    this.view.period='日历';
    if(!this.view.from||this.view.from!==this.view.to){this.view.monthShift=0;this.pickDay(dateKey(this.now));return;}
    const at=new Date(diaryDayAt(this.view.from)),now=new Date(this.now);
    if(Number.isFinite(at.getTime()))this.view.monthShift=Math.min(0,(at.getFullYear()-now.getFullYear())*12+at.getMonth()-now.getMonth());
    this.save();
  }
  private monthLabel():string{const d=this.month();return d.getFullYear()+' 年 '+(d.getMonth()+1)+' 月';}
  private pickDay(day:string):void{this.view.from=day;this.view.to=day;this.save();}
  private countSummary():string{
    const counts=new Map<string,number>();
    for(const row of this.rows())if(row.kind==='count'&&row.amount!==undefined&&row.unit)counts.set(row.unit,(counts.get(row.unit)??0)+row.amount);
    const labels:string[]=[];for(const entry of counts)labels.push(entry[1]+' '+entry[0]);return labels.join(' · ');
  }
  aboutToAppear():void{this.view=copyPast(this.initial,this.initial.y);this.now=Date.now();}
  private sources():HistorySource[]{this.ensureIndex();return this.sourceIndex;}
  private window():HistoryRange{
    if(this.view.period==='全部')return {from:0,to:this.now+1};
    if(this.view.period!=='自定'&&this.view.period!=='日历')return {from:periodStart(this.view.period,this.now),to:this.now+1};
    const from=new Date(diaryDayAt(this.view.from)),to=new Date(diaryDayAt(this.view.to));
    from.setHours(0,0,0,0);to.setHours(0,0,0,0);to.setDate(to.getDate()+1);
    return {from:from.getTime(),to:Math.min(to.getTime(),this.now+1)};
  }
  private rows():HistoryRecord[]{
    this.ensureIndex();
    const r=this.window(),terms=this.view.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return this.indexed.filter((x:HistoryRecord):boolean=>historyInWindow(x,r.from,r.to)&&(!this.view.source||x.source===this.view.source)&&
      (!this.view.kind||x.kind===this.view.kind)&&(!this.view.drawer||x.trace?.drawer===this.view.drawer)&&
      terms.every(t=>(x.title+' '+x.body+' '+(x.unit??'')).toLowerCase().includes(t)));
  }
  private save(reset:boolean=true):void{if(reset)this.view.limit=40;this.view=copyPast(this.view,this.view.y);this.remember(this.view);}
  private choices():SelectOption[]{const opts:SelectOption[]=[{value:'全部来源'}];return opts.concat(this.sources().map((s:HistorySource):SelectOption=>({value:s.name})));}
  private sourceName(id:string):string{return this.sources().find(s=>s.id===id)?.name??'';}
  private elapsedFor(x:HistoryRecord):number{const r=this.window();return historyTime(x,r.from,r.to);}
  private detail(x:HistoryRecord):string{
    const extra=x.trace?(x.trace.confirmed?duration(this.elapsedFor(x)):x.trace.revisedStatus==='excluded'?'已排除':'待核对，不计入统计'):
      x.amount!==undefined?String(x.amount)+' '+(x.unit??''):(x.body===x.title?'':x.body.trim().slice(0,95));
    return dateKey(x.at)+' · '+this.sourceName(x.source)+(extra?' · '+extra:'');
  }
  @Builder statistics(){
    if(this.countSummary())LifePanel({heading:'计数与成果 · 按单位分开'}){LifeHint({label:this.countSummary()})}
    LifePanel({heading:'已确认时迹 · 当前筛选'}){
      LifeHint({label:duration(this.rows().reduce((v:number,x:HistoryRecord):number=>v+this.elapsedFor(x),0))+' · '+this.rows().filter(x=>x.trace?.confirmed).length+' 段'})
      ForEach(this.journal.drawers.filter(d=>this.rows().some(x=>x.trace?.confirmed&&x.trace?.drawer===d.id)),(d:LifeDrawer)=>{
        LifeLine({label:d.title,detail:duration(this.rows().filter(x=>x.trace?.drawer===d.id).reduce((v:number,x:HistoryRecord):number=>v+this.elapsedFor(x),0)),
          action:()=>{this.view.kind='time';this.view.drawer=d.id;this.view.stats=false;this.save();}})
      },(d:LifeDrawer):string=>d.id)
      LifeLine({label:'查看待核对与已确认时迹',action:()=>{this.view.kind='time';this.view.stats=false;this.save();}})
    }
  }
  build(){Column({space:10}){
    Row({space:8}){
      LifeAction({label:'时间线',primary:!this.view.stats,action:()=>{this.view.stats=false;this.save(false);}})
      LifeAction({label:'统计',primary:this.view.stats,action:()=>{this.view.stats=true;this.save(false);}})
      LifeAction({label:'来源管理',action:()=>this.open('historySources','')})
    }.width('100%')
    Flex({wrap:FlexWrap.Wrap}){ForEach(['今日','本周','本月','今年','全部','日历','自定'],(s:string)=>{
      LifeAction({label:s,primary:this.view.period===s,action:()=>{if(s==='日历')this.useCalendar();else{this.view.period=s;this.save();}}}).margin({right:5,bottom:5})
    },(s:string):string=>s)}.width('100%')
    if(this.view.period==='日历')LifePanel({heading:this.monthLabel()}){
      Row({space:8}){LifeAction({label:'上月',action:()=>this.changeMonth(-1)});LifeAction({label:'下月',inactive:this.view.monthShift>=0,action:()=>this.changeMonth(1)});Text(this.view.from).fontSize(13).fontColor(INK)}.padding(8)
      Flex({wrap:FlexWrap.Wrap}){
        ForEach(['一','二','三','四','五','六','日'],(name:string)=>{Text(name).width('14.28%').textAlign(TextAlign.Center).fontSize(12).fontColor(MUTED)},(name:string):string=>name)
        ForEach(this.calendarDays(),(d:CalendarDay)=>{
          if(d.label)Button(d.label+(d.marked?' ·':''),{type:ButtonType.Normal}).fontSize(12).fontColor(d.key===this.view.from?Color.White:INK)
            .backgroundColor(d.key===this.view.from?OLIVE:Color.Transparent).width('14.28%').height(36).padding(0)
            .enabled(d.key<=dateKey(this.now)).accessibilityText(d.key+(d.marked?' · 有可见记录':'')).onClick(()=>this.pickDay(d.key))
          else Blank().width('14.28%').height(36)
        },(d:CalendarDay):string=>d.key+String(d.marked))
      }.padding(7).width('100%')
    }
    if(this.view.period==='自定'){
      Row({space:6}){
        TextInput({text:this.view.from,placeholder:'起日 YYYY-MM-DD'}).layoutWeight(1).maxLength(10).onChange(s=>{this.view.from=s;this.save();})
        TextInput({text:this.view.to,placeholder:'止日 YYYY-MM-DD'}).layoutWeight(1).maxLength(10).onChange(s=>{this.view.to=s;this.save();})
      }.width('100%')
      if(!(this.window().from<this.window().to))LifeHint({label:'填写有效的开始、结束日期。'})
    }
    TextInput({text:this.view.q,placeholder:'搜索这段时间里的记录'}).id('history-query').onChange(s=>{this.view.q=s;this.save();})
    Row({space:7}){
      Select(this.choices()).value(this.sourceName(this.view.source)||'全部来源').layoutWeight(1)
        .onSelect(i=>{this.view.source=i===0?'':this.sources()[i-1]?.id??'';this.save();})
      Select(kindLabels.map((s:string):SelectOption=>({value:s}))).value(kindLabels[Math.max(0,kinds.indexOf(this.view.kind))]).layoutWeight(1)
        .onSelect(i=>{this.view.kind=kinds[i];this.view.drawer='';this.save();})
    }.width('100%')
    if(this.view.drawer)LifeAction({label:'清除抽屉筛选 · '+(this.journal.drawers.find(d=>d.id===this.view.drawer)?.title??''),action:()=>{this.view.drawer='';this.save();}})
    if(this.view.stats)this.statistics()
    else LifePanel({heading:'生活时间线 · '+this.rows().length+' 条'}){
      if(!this.rows().length)LifeHint({label:'这段筛选范围内没有记录。试试放宽日期或来源。'})
      ForEach(this.rows().slice(0,this.view.limit),(x:HistoryRecord)=>{
        LifeLine({label:x.title,detail:this.detail(x),icon:x.kind==='time'?'clock':x.kind==='letter'?'daily':'chat',action:()=>this.open(x.page,x.target)})
      },(x:HistoryRecord):string=>x.id+':'+this.detail(x)+':'+x.title)
      if(this.view.limit<this.rows().length)LifeAction({label:'继续查看',action:()=>{this.view.limit+=40;this.save(false);}}).margin(12)
    }
    LifeAction({label:'补记时迹',action:()=>this.open('traceEdit','')})
  }.width('100%')}
}

@Component
export struct HistorySourcesPage {
  @Prop journal:LifeBook=freshBook();dispatch:LifeDispatch=unavailableLife;
  @State feedback:string='';
  build(){Column({space:10}){
    LifePanel({heading:'曾经 · 来源管理'}){
      LifeHint({label:'关闭后，来源与依赖它的记录不参与曾经的搜索、时间线或统计，不会删除原记录。'})
      ForEach(new HistoryAccess(this.journal,Date.now()).sources,(s:HistorySource)=>{
        LifeLine({label:s.name,detail:s.enabled?'收录中 · 点击关闭':'已关闭 · 点击恢复',action:()=>{
          const r=this.dispatch({op:'set_history_source',targetId:s.id,done:!s.enabled});this.feedback=r.code==='OK'?'':'未保存，稍后重试。';}})
      },(s:HistorySource):string=>s.id+String(s.enabled))
    }
    if(this.feedback)LifeHint({label:this.feedback})
  }.width('100%')}
}

@Component
export struct TraceCard {
  @Prop journal:LifeBook=freshBook(); traceId:string=''; dispatch:LifeDispatch=unavailableLife; open:LifeOpen=()=>{};
  private item():LifeTrace|undefined{return this.journal.traces.find((s:LifeTrace):boolean=>s.id===this.traceId&&!s.futureVoid);}
  private original():string{return this.journal.notes.find(n=>n.kind==='trace'&&n.ref===this.traceId&&!n.hidden&&!this.journal.chat?.configs.some(c=>c.hidden&&c.roomId===n.room))?.id??'';}
  build(){Column({space:10}){if(this.item()){
    LifePanel({heading:'时迹 · '+(this.item()!.confirmed?'已确认':this.item()!.revisedStatus==='excluded'?'已排除统计':'待核对')}){
      Column({space:9}){
        Text(this.item()!.title).fontSize(20).fontColor(INK)
        Text(hhmmss(this.item()!.confirmed?traceTime(this.item()!):spanTime(this.item()!.spans))).fontSize(30).fontColor(OLIVE)
        Text('归入 '+(this.journal.drawers.find(d=>d.id===this.item()!.drawer)?.title??'未分类')+' · 收工于 '+stamp(this.item()!.at)).fontSize(13).fontColor(MUTED)
        if(this.item()!.bookmark)Text('断点 · '+this.item()!.bookmark).fontSize(15).fontColor(INK)
        LifeAction({label:'修正 / 核对时迹',controlId:'trace-revise',action:()=>this.open('traceEdit',this.traceId)})
      }.width('100%').padding(14).alignItems(HorizontalAlign.Start)
    }
    if(this.item()!.spans.length)LifePanel({heading:'原始计时时段'}){
      ForEach(this.item()!.spans,(s:LifeSpan)=>{LifeHint({label:stamp(s.from)+' → '+stamp(s.to)})},(s:LifeSpan):string=>String(s.from)+':'+String(s.to))
    }
    if(this.item()!.revisions?.length)LifePanel({heading:'修订前状态'}){
      ForEach(this.item()!.revisions??[],(r:LifeTraceRevision)=>{LifeHint({label:stamp(r.at)+' 修订前 · '+r.title+' · '+stamp(r.occurredAt)+' · '+(r.elapsedMs===undefined?'未计入':duration(r.elapsedMs))})},(r:LifeTraceRevision,i:number):string=>String(r.at)+':'+i)
    }
    if(this.original())LifeLine({label:'回到聊天中的原时迹',action:()=>this.open('roomNote',this.original())})
  }else LifeHint({label:'原时迹已不可用。'})}.width('100%')}
}

@Component
export struct TraceEditor {
  @Prop journal:LifeBook=freshBook(); traceId:string='';dispatch:LifeDispatch=unavailableLife; back:()=>void=()=>{};open:LifeOpen=()=>{};
  @State private name:string=''; @State private memo:string=''; @State private when:string=''; @State private seconds:string='';
  @State private status:string='confirmed'; @State private drawer:string='u'; @State private room:string='life'; @State private feedback:string='';
  private revision:number=0;
  private initialSeconds:string=''; private initialMs:number=0;
  aboutToAppear():void{
    const trace=this.journal.traces.find(t=>t.id===this.traceId);
    const d=new Date(trace?.revisedTimingAt??trace?.spans[0]?.from??trace?.at??Date.now());
    this.when=dateKey(d.getTime())+'T'+d.toTimeString().slice(0,8);this.name=trace?.title??'';this.memo=trace?.bookmark??'';
    this.status=trace?.revisedStatus??(trace&&!trace.confirmed?'pending':'confirmed');this.drawer=trace?.drawer??'u';
    this.revision=trace?.revisions?.length??0;this.initialMs=trace?(trace.confirmed?traceTime(trace):trace.correctedMs??spanTime(trace.spans)):0;
    this.seconds=String(this.initialMs/1000);this.initialSeconds=this.seconds;
  }
  private drawers():LifeDrawer[]{return this.journal.drawers.filter(d=>!d.archived||d.id===this.drawer);}
  private rooms():HistorySource[]{return new HistoryAccess(this.journal,Date.now()).sources.filter(s=>s.enabled&&s.id.startsWith('room:')&&s.id!=='room:daily');}
  private saveEdit():void{
    if(!this.traceId&&!this.rooms().some(s=>s.id==='room:'+this.room)){this.feedback='请先选择本次时迹的聊天来源。';return;}
    if(this.status==='confirmed'&&!/^\d+(\.\d{1,3})?$/.test(this.seconds.trim())){this.feedback='请输入有效的秒数，最多三位小数。';return;}
    const amount=this.seconds===this.initialSeconds?this.initialMs:Math.round(Number(this.seconds)*1000);
    const reply=this.dispatch({op:this.traceId?'revise_history_trace':'add_history_trace',targetId:this.traceId||undefined,
      title:this.name,drawerId:this.drawer,text:this.memo,historyOccurredAt:this.when.trim().replace(' ','T'),historyStatus:this.status,
      historyRevision:this.revision,correctedMs:this.status==='confirmed'?amount:undefined,roomId:this.traceId?undefined:this.room});
    if(reply.code==='OK'){this.back();return;}
    this.feedback=reply.code==='CONFLICT'?'时迹已有新修订。请返回后重新打开。':'未保存。请核对日期、时长、抽屉与来源。';
  }
  build(){Column({space:10}){
    LifeHint({label:'原始计时时段不变；确认后的时长才计入统计。排除不会删除记录。'})
    TextInput({text:this.name,placeholder:'时迹标题'}).maxLength(80).onChange(s=>{this.name=s;})
    TextInput({text:this.when,placeholder:'发生时间 YYYY-MM-DD HH:mm:ss'}).onChange(s=>{this.when=s;})
    Select(this.drawers().map((d:LifeDrawer):SelectOption=>({value:d.title}))).value(this.drawers().find(d=>d.id===this.drawer)?.title??'选择抽屉').onSelect(i=>{this.drawer=this.drawers()[i].id;})
    if(!this.traceId&&this.rooms().length)Select(this.rooms().map((s:HistorySource):SelectOption=>({value:s.name}))).value(this.rooms().find(s=>s.id==='room:'+this.room)?.name??'选择聊天来源').onSelect(i=>{this.room=this.rooms()[i].id.slice(5);})
    Row({space:7}){ForEach(['confirmed','pending','excluded'],(s:string)=>{LifeAction({label:s==='confirmed'?'确认计入':s==='pending'?'待核对':'排除统计',primary:this.status===s,action:()=>{this.status=s;}})},(s:string):string=>s)}
    if(this.status==='confirmed')TextInput({text:this.seconds,placeholder:'确认时长（秒）'}).accessibilityText('确认时长（秒）').onChange(s=>{this.seconds=s;})
    TextArea({text:this.memo,placeholder:'断点或备注'}).height(86).maxLength(2000).onChange(s=>{this.memo=s;})
    if(this.feedback)LifeHint({label:this.feedback})
    LifeAction({label:'保存时迹',primary:true,controlId:'trace-save',action:()=>this.saveEdit()})
  }.width('100%')}
}
