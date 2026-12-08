import { LifeDesignPreferences, defaultDesignPreferences, designTone, designSize } from '../model/DesignPreferences';
import { LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { LifeBook, freshBook, MAX_COUNTDOWN_MINUTES, LifeClock, elapsed, duration, spanTime, traceTime, hhmmss, midnightLeft, LifeTask, LifeSpan, stamp } from '../model/Journal';
import { linkedRooms, roomDefaultDrawer } from '../model/ChatDrawers';
import { LifeAction, LifeHint, art, CARD, INK, LINE, MUTED, OLIVE, LEAF } from './Paper';
function displayedClockTime(clock: LifeClock | null, at: number): number {
  const passed = elapsed(clock, at);
  return clock?.countdownMs === undefined ? passed : Math.ceil(Math.max(0, clock.countdownMs - passed)/1000)*1000;
}

@Component
export struct NowStrip {
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop compactChat: boolean = false;
  @Prop journal:LifeBook=freshBook(); @Prop workMode: boolean = false; @Prop controlId: string = ''; action:()=>void=()=>{};
  @State moment:number=Date.now(); private ticker:number=-1;
  aboutToAppear():void{this.moment=Date.now(); this.ticker=setInterval(()=>{this.moment=Date.now();},1000);}
  aboutToDisappear():void{clearInterval(this.ticker);}
  build() {
    if (this.compactChat) {
      Row({space: 6}) {
        Image(art('clock')).width(15).height(15).accessibilityLevel('no')
        Text('距今日结束').fontSize(designSize(this.designPrefs.size).caption).fontColor(designTone(this.designPrefs.tone).muted)
        Text(hhmmss(midnightLeft(this.moment))).fontSize(designSize(this.designPrefs.size).caption)
          .fontColor(designTone(this.designPrefs.tone).ink).fontWeight(FontWeight.Medium)
        Blank()
        Image(art('back')).width(13).height(13).rotate({angle:180})
          .accessibilityLevel('no')
      }.id(this.controlId).height(36).width('100%').padding({left: 15, right: 15})
        .backgroundColor(designTone(this.designPrefs.tone).surface)
        .border({ width: { bottom: 0.5 }, color: designTone(this.designPrefs.tone).line }).onClick(this.action)
    } else if (this.workMode && !this.journal.clock) {
      Row({ space: 8 }) {
        Image(art('clock')).width(32).height(32).padding(7).border({ radius: 16, width: 1, color: LINE }).accessibilityLevel('no')
        Text('现在想做什么？').fontSize(13).fontColor(INK).layoutWeight(1)
        LifeAction({ label: '开始', primary: true, action: this.action })
      }.width('100%').padding({ left: 8, right: 6, top: 4, bottom: 4 }).backgroundColor(CARD).borderRadius(23)
    } else {
      Row({ space: 8 }) {
        Image(art('clock')).width(19).height(19).objectFit(ImageFit.Contain).accessibilityLevel('no')
        Text(this.journal.clock ? (this.journal.clock.since ? '此刻 · 计时中  ' : '此刻 · 暂停中  ') + hhmmss(elapsed(this.journal.clock,this.moment)) :
          '此刻 · 今日自然剩余  '+hhmmss(midnightLeft(this.moment))).fontSize(12).fontColor(INK).fontWeight(FontWeight.Medium).layoutWeight(1)
        Text('▸').fontSize(13).fontColor(OLIVE)
      }.id(this.controlId).height(43).width('100%').padding({ left: 8, right: 12 }).backgroundColor(LEAF).borderRadius(16).onClick(this.action)
    }
  }
}
@Component
export struct ChatClockStrip {
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop journal:LifeBook=freshBook(); dispatch:LifeDispatch=unavailableLife; review:()=>void=()=>{};
  @State private moment:number=Date.now(); @State private feedback:string=''; private ticker:number=-1;
  aboutToAppear():void{this.ticker=setInterval(()=>{this.moment=Date.now();},1000);}
  aboutToDisappear():void{clearInterval(this.ticker);}
  private toggleClock():void{
    const c=this.journal.clock;if(!c)return;
    const r=this.dispatch({op:c.since?'pause_session':'resume_session',sessionId:c.id});
    this.feedback=r.code==='OK'?'':'未切换，请重试。';this.moment=Date.now();
  }
  build(){Column({space:4}){
    Row({space:7}){
      Image(art('clock')).width(16).height(16).accessibilityLevel('no')
      Text((!this.journal.clock?.since?'已暂停':this.journal.clock.countdownMs===undefined?'计时中':
        displayedClockTime(this.journal.clock,this.moment)>0?'倒计时':'倒计时已到')+'  '+
        hhmmss(displayedClockTime(this.journal.clock,this.moment)))
        .fontSize(designSize(this.designPrefs.size).caption).fontWeight(FontWeight.Medium)
        .fontColor(designTone(this.designPrefs.tone).action).layoutWeight(1).maxLines(1)
      LifeAction({label:this.journal.clock?.since?'暂停':'继续',controlId:'chat-clock-toggle',action:()=>this.toggleClock()})
      LifeAction({label:'收工',controlId:'chat-clock-finish',action:this.review})
    }.width('100%')
    if(this.feedback)LifeHint({label:this.feedback})
  }.id('chat-active-clock').width('100%').padding({left:15,right:12,top:2,bottom:4})
    .backgroundColor(designTone(this.designPrefs.tone).soft)}
}

const DIAL_TICKS: number[] = Array.from({length:60}, (_: Object, index: number): number => index);

@Component
export struct NowDesk {
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop journal:LifeBook=freshBook(); roomId:string='life'; drawerId:string=''; dispatch:LifeDispatch=unavailableLife;
  back:()=>void=()=>{}; beginReview:boolean=false; open:(page:string,id:string)=>void=()=>{};
  @State private moment:number=Date.now(); @State private memo:string=''; @State private chosen:string='u';
  @State private roomChoice:string='life'; @State private warning:string=''; @State private name:string=''; @State private hours:string=''; @State private minutes:string='25'; @State private seconds:string='';
  @State private countdown:boolean=false; @State private reviewing:boolean=false; @State private discard:boolean=false;
  @State private actualSeconds:string=''; @State private editLength:boolean=false; @State private finishDrawer:string='u';
  @State private receipt:string=''; @State private receiptDetail:string=''; @State private receiptId:string='';
  private reviewId:string|undefined; private ticker:number=-1;
  aboutToAppear():void{
    this.chosen=this.drawerId||roomDefaultDrawer(this.journal,this.roomId,true)||'u';this.roomChoice=this.roomChoices()[0]??'life';this.name=this.drawerId?this.drawerName(this.drawerId):'';
    this.moment=Date.now();this.ticker=setInterval(()=>{this.moment=Date.now();},1000);
    if(this.beginReview)this.freezeClock();
  }
  aboutToDisappear():void{clearInterval(this.ticker);}
  private roomChoices():string[]{return linkedRooms(this.journal,this.drawerId).map(r=>r.id).concat(['life']).filter((r,i,a)=>a.indexOf(r)===i);}
  private choices():string[]{return this.journal.drawers.filter(d=>!d.archived).map(d=>d.id);}
  private finishChoices():string[]{const id=this.journal.clock?.drawerId;return this.journal.drawers.filter(d=>!d.archived||d.id===id).map(d=>d.id);}
  private drawerName(id:string):string{return this.journal.drawers.find(d=>d.id===id)?.title??'未分类';}
  private roomName(id:string):string{return this.journal.rooms.find(r=>r.id===id)?.title??'生活';}
  private passed():number{return elapsed(this.journal.clock,this.moment);}
  private draftMs():number {
    const h=this.hours.trim(), m=this.minutes.trim(), s=this.seconds.trim();
    if (!/^\d*$/.test(h)||!/^\d*$/.test(m)||!/^\d*$/.test(s)||Number(m)>59||Number(s)>59) return 0;
    const ms=(Number(h)*3600+Number(m)*60+Number(s))*1000;
    return Number.isSafeInteger(ms)&&ms<=MAX_COUNTDOWN_MINUTES*60000?ms:0;
  }
  private displayClock():number {
    const c=this.journal.clock;
    const ms=c?displayedClockTime(c,this.moment):this.countdown?this.draftMs():0;
    return ms;
  }
  private phase():string {
    const c=this.journal.clock;
    if (!c) return '准备开始';
    if (!c.since) return '已暂停';
    if (c.countdownMs===undefined) return '正在计时';
    return this.displayClock()>0?'倒计时 · 剩余':'倒计时已到';
  }
  private dialValue():number {
    const c=this.journal.clock;
    if (c?.countdownMs!==undefined) return c.countdownMs>0?100*Math.max(0,1-this.passed()/c.countdownMs):0;
    if (c) return (this.passed()%60000)/600;
    return this.countdown&&this.draftMs()>0?100:0;
  }
  private activeTitle():string {
    return this.journal.tasks.find(t=>t.id===this.journal.clock?.task)?.title||this.journal.clock?.title||'无名时迹';
  }
  private setPreset(min:number):void {
    this.hours='';this.minutes=String(min);this.seconds='';this.warning='';
  }
  private toggle():void{
    const active=this.journal.clock;
    const ms=this.draftMs();
    if(!active&&this.countdown&&!ms){
      this.warning='请设置 1 秒至 168 小时的时长，分和秒填 0–59。';return;
    }
    const r=active?this.dispatch({op:active.since?'pause_session':'resume_session',sessionId:active.id}):
      this.dispatch({op:'start_session',roomId:this.drawerId?this.roomChoice:this.roomId,drawerId:this.chosen,title:this.name,countdownMs:this.countdown?ms:undefined});
    this.moment=Date.now();this.warning=r.code==='OK'?'':'无法开始或切换计时，请检查抽屉和当前计时。';
  }
  private freezeClock():void{
    const c=this.journal.clock;if(!c)return;
    if(c.since&&this.dispatch({op:'pause_session',sessionId:c.id}).code!=='OK'){this.warning='计时未冻结，请重试。';return;}
    this.reviewId=c.id;this.finishDrawer=c.drawerId??this.journal.tasks.find(t=>t.id===c.task)?.drawer??'u';
    this.memo=this.journal.tasks.find((t:LifeTask):boolean=>t.id===c.task)?.bookmark??this.journal.drawers.find(d=>d.id===this.finishDrawer)?.checkpoint??'';
    this.actualSeconds='';this.editLength=false;this.discard=false;this.warning='';this.reviewing=true;
  }
  private cancelReview():void{this.reviewing=false;this.discard=false;this.warning='';if(this.beginReview)this.back();}
  private stop():void{
    const c=this.journal.clock;if(!c||c.id!==this.reviewId&&this.reviewId!==undefined||c.since){this.warning='计时已变化，请回到当前活动后重新核对。';return;}
    const ms=Math.round(Number(this.actualSeconds)*1000);
    if(this.editLength&&(!/^\d+(\.\d{1,3})?$/.test(this.actualSeconds.trim())||ms>spanTime(c.spans))){this.warning='时长必须介于 0 和原始时长之间，最多三位小数。';return;}
    const r=this.dispatch({op:'finish_session',sessionId:c.id,text:this.memo,drawerId:this.finishDrawer,correctedMs:this.editLength?ms:undefined});
    if(r.code!=='OK'||!r.trace){this.warning='时迹未保存，核对内容仍保留。';return;}
    this.receiptId=r.trace.id;
    this.receipt=r.trace.confirmed?'收工啦，已记下 '+duration(traceTime(r.trace)):'已保存为待核对';
    this.receiptDetail=r.trace.confirmed?'归入「'+this.drawerName(this.finishDrawer)+'」 · 已发到「'+this.roomName(c.room)+'」':'本次记录保留，确认前不计入统计。';
    this.reviewing=false;this.warning='';
  }
  private dropClock():void{
    const c=this.journal.clock;if(!c?.id||c.id!==this.reviewId){this.warning='计时已变化，不能丢弃。';return;}
    const r=this.dispatch({op:'discard_session',sessionId:c.id,done:true});if(r.code==='OK')this.back();else this.warning='无法丢弃这次计时。';
  }
  @Builder private fieldLabel(label:string) {
    Text(label).fontSize(designSize(this.designPrefs.size).caption).fontColor(designTone(this.designPrefs.tone).muted)
  }
  @Builder private actionButton(label:string, id:string, primary:boolean, act:()=>void) {
    Button(label, {type:ButtonType.Capsule})
      .id(id).height(46).layoutWeight(1).padding({left:8,right:8})
      .fontSize(designSize(this.designPrefs.size).body).fontWeight(FontWeight.Medium)
      .fontColor(primary?Color.White:designTone(this.designPrefs.tone).ink)
      .backgroundColor(primary?designTone(this.designPrefs.tone).action:designTone(this.designPrefs.tone).soft)
      .onClick(act)
  }
  @Builder private dial() {
    Stack({alignContent:Alignment.Center}) {
      Column().width(242).height(242)
        .backgroundColor(designTone(this.designPrefs.tone).surface)
        .border({radius:121,width:1,color:designTone(this.designPrefs.tone).line}).accessibilityLevel('no')
      Column().width(198).height(198)
        .border({radius:99,width:0.5,color:designTone(this.designPrefs.tone).line}).accessibilityLevel('no')
      Progress({value:this.dialValue(),total:100,type:ProgressType.Ring}).width(223).height(223)
        .style({strokeWidth:2,enableSmoothEffect:!this.designPrefs.reduce})
        .color(designTone(this.designPrefs.tone).muted).backgroundColor(designTone(this.designPrefs.tone).line).accessibilityLevel('no')
      ForEach(DIAL_TICKS,(i:number)=>{
        Column() {
          Column().width(i%5===0?1.2:0.75).height(i%5===0?5:3)
            .backgroundColor(i%5===0?designTone(this.designPrefs.tone).muted:designTone(this.designPrefs.tone).line)
        }.height(250).width(3).rotate({angle:i*6}).accessibilityLevel('no').hitTestBehavior(HitTestMode.None)
      },(i:number):string=>String(i))
      Column({space:7}) {
        this.fieldLabel(this.phase())
        Text(hhmmss(this.displayClock()).slice(this.displayClock()<3600000?3:0))
          .id('now-clock-display').fontSize(this.displayClock()<3600000?43:34).fontWeight(FontWeight.Medium)
          .fontFamily('monospace').letterSpacing(-0.8).fontColor(designTone(this.designPrefs.tone).ink)
        this.fieldLabel(this.journal.clock?'实际投入 · '+hhmmss(this.passed()):this.countdown?'设定这次投入的时长':'从零开始，记下这段时间')
      }
    }.width(252).height(252)
  }
  @Builder private timeField(label:string, id:string, value:string, onValue:(s:string)=>void) {
    Column({space:3}) {
      TextInput({text:value,placeholder:'00'}).id(id).accessibilityText(label).type(InputType.Number)
        .maxLength(id==='now-hours'?3:2).height(42).textAlign(TextAlign.Center).fontSize(17).onChange(onValue)
      this.fieldLabel(label)
    }.layoutWeight(1)
  }
  @Builder private draft() {
    Column({space:10}) {
      this.fieldLabel('这段时间用来做什么')
      TextInput({text:this.name,placeholder:'写下活动名称（选填）'}).id('now-title').maxLength(80).height(44).onChange(s=>{this.name=s;})
      Row({space:5}) {
        this.actionButton('正计时','now-mode-free',!this.countdown,()=>{this.countdown=false;this.warning='';})
        this.actionButton('倒计时','now-mode-countdown',this.countdown,()=>{this.countdown=true;this.warning='';})
      }.width('100%').padding(3).borderRadius(28).backgroundColor(designTone(this.designPrefs.tone).soft)
      if(this.countdown){
        Row({space:8}) {
          this.timeField('小时','now-hours',this.hours,(s:string)=>{this.hours=s;this.warning='';})
          this.timeField('分钟','now-minutes',this.minutes,(s:string)=>{this.minutes=s;this.warning='';})
          this.timeField('秒','now-seconds',this.seconds,(s:string)=>{this.seconds=s;this.warning='';})
        }.width('100%')
        Row({space:6}) {
          ForEach([5,25,45],(min:number)=>{
            this.actionButton(String(min)+' 分钟','now-preset-'+min,this.draftMs()===min*60000,()=>this.setPreset(min))
          },(min:number):string=>String(min))
        }.width('100%')
      }
      Row({space:8}) {
        Text(this.drawerId?'抽屉 · '+this.drawerName(this.chosen):'归属抽屉').fontSize(13)
          .fontColor(designTone(this.designPrefs.tone).muted).layoutWeight(1).maxLines(2)
        if(this.drawerId){
          Select(this.roomChoices().map((id:string):SelectOption=>({value:this.roomName(id)})))
            .value(this.roomName(this.roomChoice)).onSelect(i=>{this.roomChoice=this.roomChoices()[i];})
        }else{
          Select(this.choices().map((id:string):SelectOption=>({value:this.drawerName(id)})))
            .value(this.drawerName(this.chosen)).onSelect(i=>{this.chosen=this.choices()[i];})
        }
      }.width('100%')
      if(!this.drawerId) this.fieldLabel('收工后发到「'+this.roomName(this.roomId)+'」')
      else this.fieldLabel('选择收工后发往的聊天')
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
  @Builder private review() {
    Column({space:12}) {
      this.fieldLabel('收工核对 · 已冻结')
      Text(hhmmss(this.passed())).fontSize(37).fontFamily('monospace').fontWeight(FontWeight.Medium)
        .fontColor(designTone(this.designPrefs.tone).ink)
      Text(this.activeTitle()).fontSize(18).fontWeight(FontWeight.Medium).fontColor(designTone(this.designPrefs.tone).ink)
      this.fieldLabel('确认后只记一条时迹，不会自动完成事项。')
      Row({space:6}) {
        Text('归属抽屉').fontSize(13).fontColor(designTone(this.designPrefs.tone).muted).layoutWeight(1)
        if(this.journal.clock?.task) this.fieldLabel(this.drawerName(this.finishDrawer))
        else Select(this.finishChoices().map((id:string):SelectOption=>({value:this.drawerName(id)})))
          .value(this.drawerName(this.finishDrawer)).onSelect(i=>{this.finishDrawer=this.finishChoices()[i];})
      }.width('100%')
      this.fieldLabel('计入的投入区间')
      if(!this.journal.clock?.spans.length) this.fieldLabel('没有已记下的区间')
      ForEach(this.journal.clock?.spans??[],(s:LifeSpan)=>{this.fieldLabel(stamp(s.from)+' → '+stamp(s.to))},(s:LifeSpan):string=>String(s.from)+':'+s.to)
      Row() {
        LifeAction({label:this.editLength?'使用原始时长':'修正实际时长',action:()=>{
          this.editLength=!this.editLength;this.warning='';
          this.actualSeconds=this.editLength?String(spanTime(this.journal.clock?.spans??[])/1000):'';
        }})
      }
      if(this.editLength)TextInput({text:this.actualSeconds,placeholder:'确认投入的秒数'}).onChange(s=>{this.actualSeconds=s;})
      if(this.passed()>28800000)LifeHint({label:'超过 8 小时的时迹会保留，核对之前不计入统计。'})
      this.fieldLabel('留个断点（选填）')
      TextArea({text:this.memo,placeholder:'下次从哪里继续？'}).height(78).maxLength(600).onChange(s=>{this.memo=s;})
      if(this.warning)LifeHint({label:this.warning})
      Row({space:8}) {
        this.actionButton('暂不收工','now-cancel-review',false,()=>this.cancelReview())
        this.actionButton('收工并保存','now-save',true,()=>this.stop())
      }.width('100%')
      this.fieldLabel('暂不收工会保留本次活动，并继续保持暂停。')
      if(!this.discard)LifeAction({label:'丢弃计时…',action:()=>{this.discard=true;}})
      else Row({space:8}) {
        LifeAction({label:'保留',action:()=>{this.discard=false;}})
        LifeAction({label:'确认丢弃 · 不留时迹',action:()=>this.dropClock()})
      }
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
  build(){
    Column({space:12}) {
      Column({space:12}) {
        if(this.receipt){
          this.fieldLabel('时迹回执')
          Text(this.receipt).id('now-receipt').fontSize(21).fontWeight(FontWeight.Medium).fontColor(designTone(this.designPrefs.tone).ink)
          this.fieldLabel(this.receiptDetail)
          Row({space:8}) {
            this.actionButton('查看时迹','now-receipt-history',false,()=>this.open('trace',this.receiptId))
            this.actionButton('完成','now-receipt-done',true,this.back)
          }.width('100%')
        }else if(this.reviewing){
          this.review()
        }else{
          if(!this.journal.clock){this.draft()}
          else Column({space:4}) {
            this.fieldLabel((this.journal.clock.countdownMs===undefined?'正计时':'倒计时')+' · '+this.drawerName(this.journal.clock.drawerId??'u'))
            Text(this.activeTitle()).fontSize(designSize(this.designPrefs.size).label+4).fontWeight(FontWeight.Medium)
              .maxLines(2).textOverflow({overflow:TextOverflow.Ellipsis}).textAlign(TextAlign.Center).fontColor(designTone(this.designPrefs.tone).ink)
          }.width('100%')
          this.dial()
          if(this.journal.clock?.countdownMs!==undefined&&this.displayClock()===0)
            LifeHint({label:'倒计时已到。仍会记录实际投入，直到你暂停或收工。'})
          if(this.warning)LifeHint({label:this.warning})
          if(!this.journal.clock){
            Row(){this.actionButton('开始计时','now-start',true,()=>this.toggle())}.width('100%')
          }else{
            Row({space:8}) {
              this.actionButton(this.journal.clock.since?'暂停':'继续','now-toggle',false,()=>this.toggle())
              this.actionButton('收工','now-review',true,()=>this.freezeClock())
            }.width('100%')
            this.fieldLabel((this.journal.clock.since?'离开页面不会中断':'暂停期间不计入投入')+' · '+this.roomName(this.journal.clock.room))
          }
        }
      }.width('100%').padding(16).backgroundColor(designTone(this.designPrefs.tone).surface)
        .border({radius:24,width:0.75,color:designTone(this.designPrefs.tone).line})
      if(!this.reviewing&&!this.receipt){
        Row({space:7}) {
          this.actionButton('查看抽屉','now-drawers',false,()=>this.open('drawers',''))
          this.actionButton('时迹回顾','now-history',false,()=>this.open('past','time'))
        }.width('100%')
      }
    }.width('100%').constraintSize({maxWidth:480})
  }
}
