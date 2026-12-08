import { LifeBook, LifeOpen, LifeTask, dateKey, diaryDayAt, freshBook } from '../model/Journal';
import { LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { FutureContent, ScheduledLetter } from '../model/MailTypes';
import { mailView } from '../model/Mail';
import { LifeAction, LifeHint, LifeLine, LifePanel, INK, MUTED, CARD } from './Paper';

function blankLetter(): FutureContent { return {day:'',title:'',text:'',sealed:false,kind:'future',taskId:''}; }
function tomorrow(): Date { const t=new Date(); t.setDate(t.getDate()+1); return t; }
function calendarValue(day:string): Date { return day && Number.isFinite(diaryDayAt(day)) ? new Date(diaryDayAt(day)) : tomorrow(); }
function status(l: ScheduledLetter): string { return l.status==='pending'?'待抵达':l.status==='delivered'?'已抵达':'已取消'; }

@Component
export struct LifeLetterCompose {
  @Prop journal: LifeBook = freshBook(); @Prop contextKey: string = '';
  @State private form: FutureContent = blankLetter();
  @State private feedback: string = '';
  @State private attached: boolean = false;
  @State private confirming: boolean = false;
  private baseline: string = '';
  private revision: number = 0;
  private timer: number = -1;
  dispatch: LifeDispatch = unavailableLife;
  open: LifeOpen = () => {};
  register: (flush: () => boolean) => void = () => {};
  unregister: () => void = () => {};
  scheduled: (entity: string) => void = () => {};
  aboutToAppear(): void {
    const draft=mailView(this.journal,Date.now(),'').futureDraft;
    this.form=JSON.parse(JSON.stringify(draft.content)) as FutureContent; this.revision=draft.revision;
    this.baseline=JSON.stringify(this.form); this.register(()=>this.flush());
  }
  aboutToDisappear(): void {
    this.stopTimer(); this.unregister();
  }
  private stopTimer():void { if(this.timer!==-1){clearTimeout(this.timer);this.timer=-1;} }
  private contextNote():string {
    if (!this.contextKey.startsWith('note:')) return '';
    return this.journal.notes.find(n=>n.id===this.contextKey.slice(5)&&n.kind==='text'&&n.room!=='daily')?.text ?? '';
  }
  private contextTask(): LifeTask | undefined {
    if (!this.contextKey.startsWith('task:')) return undefined;
    return this.journal.tasks.find(t=>t.id===this.contextKey.slice(5)&&!t.done);
  }
  private edit(field:string,value:string):void {
    const f=JSON.parse(JSON.stringify(this.form)) as FutureContent;
    if (field==='day') f.day=value;
    else if (field==='title') f.title=value;
    else if (field==='text') f.text=value;
    else if (field==='kind') { f.kind=value; if (value==='future') f.taskId=''; else f.sealed=false; }
    else if (field==='task') { f.kind='reminder'; f.taskId=value; f.sealed=false; }
    else f.sealed=value==='on';
    this.form=f; this.feedback=''; this.confirming=false;
    this.stopTimer(); this.timer=setTimeout(()=>{this.flush();},450);
  }
  private append():void {
    const note=this.contextNote();
    if (!note || this.attached) return;
    const next=this.form.text+(this.form.text?'\n\n':'')+note;
    if (next.length>12000) { this.feedback='附加后会超过正文长度，原草稿未改动。'; return; }
    this.edit('text',next); this.attached=true;
  }
  private flush():boolean {
    this.stopTimer();
    const payload=JSON.stringify(this.form);
    if (payload===this.baseline) return true;
    const r=this.dispatch({op:'update_future_draft',expectedMailRevision:this.revision,futureContent:this.form});
    if (r.code==='OK') { if(r.changed)this.revision++; this.baseline=payload; return true; }
    this.feedback=r.code==='CONFLICT'?'草稿在别处更新了，当前内容没有覆盖它。先复制这次编辑，或重新载入。':'没有存为草稿，请重试。';
    return false;
  }
  private submit():void {
    const f=this.form;
    if (!f.day || f.day<=dateKey(Date.now()) || (f.kind==='future'&&!f.text.trim()) ||
      (f.kind==='reminder'&&!this.journal.tasks.some(t=>t.id===f.taskId&&!t.done))) {
      this.feedback='请选择一个未来日期，并写下正文或关联未完成事项。当前仍是草稿。'; return;
    }
    if (!this.confirming) { this.confirming=true; return; }
    this.stopTimer();
    const r=this.dispatch({op:'schedule_letter',expectedMailRevision:this.revision,futureContent:f});
    if(r.code==='OK'&&r.entityId){this.baseline=JSON.stringify(f);this.scheduled(r.entityId);}
    else { this.confirming=false; this.feedback=r.code==='CONFLICT'?'草稿已经更新，没有预约。':'没有预约，请检查日期、正文或关联事项。'; }
  }
  private reset():void { const f=mailView(this.journal,Date.now(),'').futureDraft; this.stopTimer();
    this.form=JSON.parse(JSON.stringify(f.content)) as FutureContent;this.revision=f.revision;this.baseline=JSON.stringify(this.form);
    this.attached=false;this.confirming=false;this.feedback='';
  }
  build() {
    Column({space:12}) {
      LifeHint({label:'返回会保留草稿；只有确认后，才会从预约中投递。'})
      Flex({wrap:FlexWrap.Wrap}) {
        LifeAction({label:'未来信',primary:this.form.kind==='future',action:()=>this.edit('kind','future')}).margin({right:6,bottom:6})
        LifeAction({label:'事项提醒',primary:this.form.kind==='reminder',action:()=>this.edit('kind','reminder')}).margin({bottom:6})
      }.width('100%')
      LifePanel({heading:'寄达日期 · '+(this.form.day||'尚未选择')}) {
        CalendarPicker({selected:calendarValue(this.form.day)}).accessibilityText('选择寄达日期').id('mail-date').margin(12)
          .onChange((day:Date)=>this.edit('day',dateKey(day.getTime())))
        if (!this.form.day) LifeAction({label:'选明天',controlId:'mail-tomorrow',action:()=>this.edit('day',dateKey(tomorrow().getTime()))}).margin(12)
      }
      if (this.contextTask() && this.form.taskId!==this.contextTask()!.id) {
        LifeAction({label:'关联此事项：'+this.contextTask()!.title,action:()=>this.edit('task',this.contextTask()!.id)})
      }
      if (this.form.kind==='reminder') {
        LifePanel({heading:'关联未完成事项'}) {
          if (!this.journal.tasks.some(t=>!t.done)) LifeHint({label:'暂没有可关联的事项。'})
          ForEach(this.journal.tasks.filter(t=>!t.done),(t:LifeTask)=>{
            LifeLine({label:t.title,detail:t.id===this.form.taskId?'已关联':'关联这项',icon:'drawers',action:()=>this.edit('task',t.id)})
          },(t:LifeTask):string=>t.id+':'+String(t.id===this.form.taskId))
        }
      }
      LifePanel({heading:'信纸'}) {
        Column({space:10}) {
          TextInput({text:this.form.title,placeholder:'标题（选填）'}).maxLength(80).id('mail-compose-title').onChange((s:string)=>this.edit('title',s))
          TextArea({text:this.form.text,placeholder:this.form.kind==='reminder'?'写一句提醒（选填）':'想对未来的自己说什么？'}).maxLength(12000)
            .constraintSize({minHeight:150}).id('mail-compose-text').onChange((s:string)=>this.edit('text',s))
          if (this.contextNote() && !this.attached) {
            Text(this.contextNote()).maxLines(3).fontSize(13).fontColor(MUTED).width('100%')
            LifeAction({label:'附上这条聊天文字（追加）',action:()=>this.append()})
          }
          if (this.form.kind==='future') {
            Row({space:10}) {
              Text('封存至寄达日').fontSize(14).fontColor(INK).layoutWeight(1)
              Toggle({type:ToggleType.Switch,isOn:this.form.sealed}).id('mail-compose-sealed').accessibilityText('封存至寄达日')
                .onChange((v:boolean)=>this.edit('sealed',v?'on':'off'))
            }.width('100%')
            Text('封存只是在界面隐藏正文，不是加密。').fontSize(13).fontColor(MUTED).width('100%')
          }
        }.padding(12).width('100%')
      }
      if (this.confirming) {
        LifeHint({label:'确认在 '+this.form.day+' 寄出？到期后的下一次前台检查会投递。'})
        Row({space:8}) {
          LifeAction({label:'继续编辑',action:()=>{this.confirming=false;}})
          LifeAction({label:'确认预约',controlId:'mail-compose-confirm',primary:true,action:()=>this.submit()})
        }
      } else LifeAction({label:'预约寄出',controlId:'mail-compose-schedule',primary:true,action:()=>this.submit()})
      if (this.feedback) LifeHint({label:this.feedback})
      if (this.feedback.includes('别处更新')) LifeAction({label:'重新载入已存草稿',action:()=>this.reset()})
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct LifeLetterSchedules {
  @Prop journal: LifeBook = freshBook(); @Prop history: boolean = false;
  selectTab: (history: boolean) => void = () => {};
  open: LifeOpen = () => {};
  private items():ScheduledLetter[] {
    return mailView(this.journal,Date.now(),'').scheduled.filter(x=>this.history?x.status!=='pending':x.status==='pending')
      .sort((a,b)=>this.history?b.day.localeCompare(a.day):a.day.localeCompare(b.day));
  }
  build() {
    Column({space:12}) {
      Row({space:8}) {
        LifeAction({label:'待抵达',primary:!this.history,controlId:'mail-schedule-pending',action:()=>this.selectTab(false)})
        LifeAction({label:'预约历史',primary:this.history,controlId:'mail-schedule-history',action:()=>this.selectTab(true)})
      }
      LifePanel({heading:this.history?'已抵达或取消':'待抵达预约'}) {
        if (!this.items().length) LifeHint({label:this.history?'还没有历史预约。':'还没有待抵达的预约。'})
        ForEach(this.items(),(l:ScheduledLetter)=>{
          LifeLine({label:l.title,detail:l.day+' · '+status(l)+(l.sealed&&l.status!=='delivered'?' · 封存':''),icon:'mail',action:()=>this.open('letterSchedule',l.id)})
        },(l:ScheduledLetter):string=>l.id+':'+l.status+':'+l.day)
      }
      LifeAction({label:'写给未来',action:()=>this.open('letterCompose','')})
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct LifeLetterSchedule {
  @Prop journal: LifeBook = freshBook(); @Prop scheduleId: string = '';
  @State private peek: boolean = false;
  @State private confirm: string = '';
  @State private selectedDay: string = '';
  @State private feedback: string = '';
  dispatch: LifeDispatch = unavailableLife;
  open: LifeOpen = () => {};
  private item(): ScheduledLetter | undefined { return this.journal.mail?.scheduled.find(l=>l.id===this.scheduleId); }
  private manage(cancel:boolean):void {
    if(!cancel&&(!this.selectedDay||this.selectedDay<=dateKey(Date.now()))) { this.feedback='请另选一个未来日期。'; return; }
    const r=this.dispatch(cancel?{op:'cancel_letter',targetId:this.scheduleId}:{op:'reschedule_letter',targetId:this.scheduleId,diaryDay:this.selectedDay});
    this.feedback=r.code==='OK'?(cancel?'已取消，仍可在预约历史找到。':'已改期。'):'没有更改。请检查日期或预约的状态。';
    if (r.code==='OK') {this.confirm='';this.selectedDay='';this.peek=false;}
  }
  @Builder detail(l:ScheduledLetter) {
    Column({space:12}) {
      Text(status(l)+' · 原定 '+l.day+(l.deliveredOn?' · '+l.deliveredOn+' 投递':'')).fontSize(13).fontColor(MUTED)
      Text(l.title).fontSize(25).fontFamily('serif').fontColor(INK)
      if (!l.sealed || l.status==='delivered' || this.peek) Text(l.text).fontSize(16).lineHeight(25).fontColor(INK).width('100%')
      else LifeHint({label:'这封信已封存。封存不是加密。'})
    }.width('100%').alignItems(HorizontalAlign.Start).padding(18).backgroundColor(CARD).borderRadius(20)
    if (l.sealed && l.status!=='delivered' && !this.peek) LifeAction({label:'提前查看封存内容',controlId:'mail-peek',action:()=>{this.confirm='peek';}})
    if (l.status==='pending') {
      Row({space:8}) {
        LifeAction({label:'改期',controlId:'mail-reschedule',action:()=>{this.confirm='date'; this.selectedDay='';}})
        LifeAction({label:'取消预约',controlId:'mail-cancel-schedule',action:()=>{this.confirm='cancel';}})
      }
    }
    if (l.status==='delivered') LifeAction({label:'读已抵达的信',action:()=>this.open('mailLetter','delivery:'+l.id)})
    if (l.taskId && this.journal.tasks.some(t=>t.id===l.taskId)) LifeLine({label:'回到关联事项',icon:'drawers',action:()=>this.open('task',l.taskId)})
    if (this.confirm) {
      LifePanel({heading:this.confirm==='peek'?'现在查看正文？':this.confirm==='date'?'另选一个寄达日期':'确认取消这次预约？'}) {
        if (this.confirm==='date') {
          CalendarPicker({selected:calendarValue(this.selectedDay||l.day)}).accessibilityText('选择改期日期').margin(12)
            .onChange((d:Date)=>{this.selectedDay=dateKey(d.getTime());})
          LifeAction({label:'在原日期上延后一天',controlId:'mail-reschedule-next',action:()=>{
            const next=calendarValue(l.day); next.setDate(next.getDate()+1); this.selectedDay=dateKey(next.getTime());
          }}).margin(12)
        } else LifeHint({label:this.confirm==='peek'?'只在本页显示正文，不改变寄达日期。':'不会寄出；预约历史仍保留。'})
        Flex({wrap:FlexWrap.Wrap}) {
          LifeAction({label:'返回',controlId:'mail-schedule-dismiss',action:()=>{this.confirm='';}}).margin({right:6,bottom:6})
          LifeAction({label:this.confirm==='peek'?'现在查看':this.confirm==='date'?'确认改期':'确认取消预约',controlId:'mail-schedule-confirm',primary:true,
            action:()=>{if(this.confirm==='peek'){this.peek=true;this.confirm='';}else this.manage(this.confirm==='cancel');}}).margin({bottom:6})
        }.padding(12)
      }
    }
  }
  build() {
    Column({space:12}) {
      if (this.item()) this.detail(this.item()!)
      else LifeHint({label:'找不到这条预约。'})
      if (this.feedback) LifeHint({label:this.feedback})
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}
