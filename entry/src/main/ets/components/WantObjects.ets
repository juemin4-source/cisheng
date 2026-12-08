import { LifeDispatch, LifeReply, unavailableLife } from '../model/LifeContracts';
import { LifeBook, LifeOpen, LifeTask, LifeDrawer, LifeTrace, dateKey, freshBook, duration, traceTime } from '../model/Journal';
import { habitCondition, wantHabitValue, wantState, wantLineage } from '../model/WantDo';
import { WantChange, WantCondition, WantDream, WantHabit, WantFact, WantConditionVersion } from '../model/WantDoTypes';
import { dreamInspiration } from '../model/DreamCatalog';
import { dreamLoss, dreamPhases, DreamOption } from '../model/DreamAtlas';
import { DreamOpticHero, dreamRowMeta } from './DreamAtlas';
import { LifeAction, LifeHint, LifeLine, LifePanel, INK, MUTED, OLIVE } from './Paper';
import { LifeChoiceBar, LifeFormError, LifeFormField, LifeSectionTitle } from './WorkPages';

@Component
export struct WantDreamPage {
  @Prop journal: LifeBook = freshBook(); dreamId: string = ''; open: LifeOpen = () => {}; dispatch: LifeDispatch = unavailableLife;
  back: () => void = () => {};
  @State errorText: string = '';
  private item(): WantDream | undefined { return wantState(this.journal).dreams.find((d: WantDream): boolean => d.id === this.dreamId); }
  private goals(): LifeTask[] { return this.journal.tasks.filter((t: LifeTask): boolean => t.kind === 'goal' && (t.dreamIds?.includes(this.dreamId) ?? false)); }
  private changes(): WantChange[] { return wantState(this.journal).journey.filter((r: WantChange): boolean => r.objectId === this.dreamId); }
  private states: string[] = ['持续追求','进行中','搁置','完成','放下'];
  private setState(next: number): void {
    const r = this.dispatch({ op: 'set_want_state', targetId: this.dreamId, state: this.states[next] });
    this.errorText = r.code === 'OK' ? '' : '状态没有更新。';
  }
  private selectionInfo(): string {
    const d = this.item();
    if (!d) return '';
    const loss = dreamLoss.find((o: DreamOption): boolean => o.id === d.loss)?.label ?? '尚未判断';
    const phase = dreamPhases.find((o: DreamOption): boolean => o.id === d.phase)?.label ?? '尚未安排';
    return [loss, phase, d.keep ? '优先保住' : '', d.boundary ? '不可缺失' : ''].filter((v: string): boolean => !!v).join(' · ');
  }
  private confirmRemove(): void {
    this.getUIContext().showAlertDialog({ title:'从我的梦想移除？',
      message:'会解除这个梦想当前的关联并关闭它的提醒。目标、抽屉、图鉴原文和历史记录都会保留。',
      primaryButton:{value:'取消',action:()=>{}}, secondaryButton:{value:'移除梦想',action:()=>{
        const r = this.dispatch({op:'remove_want_dream',targetId:this.dreamId,done:true});
        if (r.code === 'OK') this.back(); else this.errorText = '没有移除，请重试。';
      }} });
  }
  build() {
    Column({ space: 12 }) {
      if (this.item()) {
        DreamOpticHero({marker:'梦想详情',headline:this.item()!.title,copyText:dreamRowMeta(this.item()!),variant:'dreamDetail'})
        if (dreamInspiration(this.item()!.inspirationId ?? '')) {
          LifePanel({ heading: '灵感出处 · ' + (this.item()!.inspirationId ?? '').slice(2) }) {
            LifeHint({ label: dreamInspiration(this.item()!.inspirationId ?? '')?.text ?? '' })
          }
        }
        LifePanel({ heading: '为什么想做' }) {
          Column({ space: 8 }) {
            Text(this.item()!.why || '还没写下缘由。可以留空。').fontSize(16).lineHeight(24).fontColor(this.item()!.why ? INK : MUTED).width('100%')
            LifeAction({ label: '改写', action: () => this.open('editDream',this.dreamId) })
            Text('状态').fontSize(13).fontColor(MUTED)
            Select(this.states.map((s: string): SelectOption => ({ value: s }))).selected(this.states.indexOf(this.item()!.state))
              .value(this.item()!.state).onSelect((i: number) => this.setState(i))
          }.width('100%').alignItems(HorizontalAlign.Start).padding(16)
        }
        LifePanel({ heading: '取舍与阶段' }) {
          LifeHint({ label: this.selectionInfo() })
          LifeHint({ label: '这是你对梦想的判断，不会改变执行状态，也不会创建计划。' })
          LifeLine({ label: '反向取舍', action: () => this.open('dreamReflect',this.dreamId) })
          LifeLine({ label: '阶段梦想', action: () => this.open('dreamStage',this.dreamId) })
        }
        LifeLine({label:'梦想提醒',action:()=>this.open('dreamReminder',this.dreamId)})
        LifePanel({ heading: '关联目标' }) {
          LifeLine({ label: '从梦想拆出一个目标', action: () => this.open('newDreamGoal',this.dreamId) })
          if (!this.goals().length) LifeHint({ label: '还没有关联的目标。' })
          ForEach(this.goals(), (t: LifeTask) => {
            LifeLine({ label: t.title, icon: 'star', action: () => this.open('task', t.id) })
          }, (t: LifeTask): string => t.id + t.title)
        }
        LifePanel({ heading: '关联抽屉' }) {
          if (!this.item()!.drawerIds.length) LifeHint({ label: '还没有关联的抽屉。' })
          ForEach(this.journal.drawers.filter((d: LifeDrawer): boolean => this.item()!.drawerIds.includes(d.id)), (d: LifeDrawer) => {
            LifeLine({ label: d.title, detail: d.archived ? '已归档' : '', icon: 'drawers', action: () => this.open('drawer',d.id) })
          }, (d: LifeDrawer): string => d.id + d.title + String(d.archived))
          LifeLine({ label: '管理关联', detail: '关联或解除目标与抽屉', icon: 'drawers', controlId: 'dream-links', action: () => this.open('dreamLinks',this.dreamId) })
        }
        if (this.changes().length) {
          LifePanel({ heading: '旅程' }) {
            ForEach(this.changes(), (r: WantChange) => {
              LifeHint({ label: dateKey(r.at) + ' · ' + r.text })
            }, (r: WantChange, i: number): string => String(r.at) + ':' + i)
          }
        }
        LifeAction({ label: '从我的梦想移除', action: () => this.confirmRemove() })
      } else LifeHint({ label: '没有找到这个梦想。' })
      LifeFormError({ message: this.errorText })
    }.width('100%')
  }
}

const HABIT_MODES: string[] = ['打卡','计数','计时'];
const HABIT_MODE_IDS: string[] = ['check','count','time'];
const HABIT_PERIODS: string[] = ['每天','每周','每月'];
const HABIT_PERIOD_IDS: string[] = ['day','week','month'];

@Component
export struct WantHabitPage {
  @Prop journal: LifeBook = freshBook(); habitId: string = ''; open: LifeOpen = () => {}; dispatch: LifeDispatch = unavailableLife;
  @State errorText: string = '';
  private item(): WantHabit | undefined { return wantState(this.journal).habits.find((h: WantHabit): boolean => h.id === this.habitId); }
  private cond(): WantCondition | undefined { const h = this.item(); return h ? habitCondition(h,Date.now()) : undefined; }
  private valueLabel(): string {
    const h = this.item(), c = this.cond();
    if (!h || !c) return '';
    return Number(wantHabitValue(this.journal,h,Date.now()).toFixed(2)) + ' / ' + c.target + ' ' + c.unit;
  }
  private record(): void {
    const c = this.cond();
    if (!c) return;
    let r: LifeReply;
    if (c.mode === 'time') {
      const clock = this.journal.clock;
      if (clock && clock.habitId !== this.habitId) { this.errorText = '请先结束正在运行的计时。'; return; }
      if (!clock) {
        r = this.dispatch({ op: 'start_session', roomId: 'life', habitId: this.habitId });
        if (r.code !== 'OK') { this.errorText = '没有开始计时。'; return; }
      }
      this.open('now','life');
    } else {
      r = this.dispatch({ op: 'record_want_habit', targetId: this.habitId });
      this.errorText = r.code === 'OK' ? '' : '本次没有记录成功。';
    }
  }
  private pause(done: boolean): void {
    const r = this.dispatch({ op: 'archive_want_habit', targetId: this.habitId, done: done });
    this.errorText = r.code === 'OK' ? '' : '请先结束这项习惯的计时。';
  }
  @State private undoId:string='';
  private records():WantFact[]{return wantState(this.journal).facts.filter(f=>f.objectId===this.habitId).slice().reverse();}
  private timeRecords():LifeTrace[]{
    const h=this.item();if(!h)return [];
    return this.journal.traces.filter(t=>{
      if(t.futureVoid)return false;
      const c=habitCondition(h,t.at);return t.habitId===h.id||c.mode==='time'&&c.scope==='drawer'&&
        !t.habitId&&(t.lineage??wantLineage(this.journal,t.drawer)).includes(c.drawerId);
    }).slice().reverse();
  }
  private undo(id:string):void{
    const r=this.dispatch({op:'undo_want_fact',targetId:id});
    this.errorText=r.code==='OK'?'':'没有撤销，请检查是否已有后续记录。';this.undoId='';
  }
  build() {
    Column({ space: 12 }) {
      if (this.item()) {
        LifeSectionTitle({ label: this.item()!.title, trailing: '编辑', action: () => this.open('editHabit',this.habitId) })
        LifePanel({ heading: this.item()!.archived ? '已暂停' : HABIT_PERIODS[HABIT_PERIOD_IDS.indexOf(this.cond()?.period ?? 'day')] + '习惯' }) {
          Column({ space: 12 }) {
            Text(this.valueLabel()).fontFamily('serif').fontSize(36).fontColor(OLIVE)
            if (!this.item()!.archived) {
              LifeAction({ label: this.cond()?.mode === 'count' ? '记录 +' + this.cond()!.step : this.cond()?.mode === 'time' ? '打开计时' : '记录完成',
                primary: true, action: () => this.record() })
            }
          }.padding(16).alignItems(HorizontalAlign.Start).width('100%')
        }
        LifeAction({ label: this.item()!.archived ? '恢复习惯' : '暂停习惯', action: () => this.pause(!this.item()!.archived) })
        LifeLine({label:'习惯提醒',action:()=>this.open('habitReminder',this.habitId)})
        LifePanel({heading:'原始记录'}){
          if(!this.records().length&&!this.timeRecords().length)LifeHint({label:'还没有实际记录。'})
          ForEach(this.records(),(f:WantFact)=>{
            LifeHint({label:dateKey(f.at)+' · '+f.amount+' '+f.unit+(f.voided?' · 已撤销':'')})
            if(!f.voided&&this.undoId!==f.id)LifeAction({label:'撤销这一条…',action:()=>{this.undoId=f.id;}}).margin(7)
            else if(!f.voided)Row({space:6}){LifeAction({label:'取消',action:()=>{this.undoId='';}});LifeAction({label:'确认撤销',action:()=>this.undo(f.id)})}.padding(7)
          },(f:WantFact):string=>f.id+String(f.voided))
          ForEach(this.timeRecords(),(t:LifeTrace)=>{
            LifeLine({label:t.title,detail:dateKey(t.at)+' · '+(t.confirmed?duration(traceTime(t)):t.revisedStatus==='excluded'?'已排除':'待核对'),action:()=>this.open('trace',t.id)})
          },(t:LifeTrace):string=>t.id+String(t.confirmed))
        }
        LifePanel({heading:'历次计量口径'}){
          ForEach(this.item()!.versions,(v:WantConditionVersion)=>{
            LifeHint({label:dateKey(v.from)+' 起 · '+HABIT_PERIODS[HABIT_PERIOD_IDS.indexOf(v.condition.period)]+' '+v.condition.target+' '+v.condition.unit})
          },(v:WantConditionVersion,i:number):string=>String(v.from)+':'+i)
        }

      } else LifeHint({ label: '没有找到这个习惯。' })
      LifeFormError({ message: this.errorText })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct WantHabitEdit {
  @Prop journal: LifeBook = freshBook(); habitId: string = ''; dispatch: LifeDispatch = unavailableLife;
  saved: (id: string) => void = () => {}; back: () => void = () => {};
  @State nameText: string = ''; @State targetText: string = '1'; @State stepText: string = '1'; @State unitText: string = '';
  @State modeText: string = '打卡'; @State periodText: string = '每天'; @State errorText: string = '';
  @State private drawer:string='u'; @State private scope:string='explicit';
  private drawers():LifeDrawer[]{return this.journal.drawers.filter(d=>!d.archived||d.id===this.drawer);}
  private original(): WantCondition | undefined {
    const h = wantState(this.journal).habits.find((item: WantHabit): boolean => item.id === this.habitId);
    return h ? habitCondition(h,Date.now()) : undefined;
  }
  aboutToAppear(): void {
    const c = this.original();
    if (!c) return;
    this.nameText = wantState(this.journal).habits.find((h: WantHabit): boolean => h.id === this.habitId)?.title ?? '';
    this.drawer=c.drawerId||'u';this.scope=c.scope;
    this.targetText = String(c.target); this.stepText = String(c.step); this.unitText = c.unit;
    this.modeText = HABIT_MODES[HABIT_MODE_IDS.indexOf(c.mode)]; this.periodText = HABIT_PERIODS[HABIT_PERIOD_IDS.indexOf(c.period)];
  }
  private commit(): void {
    const r = this.dispatch({ op: 'save_want_habit', targetId: this.habitId, title: this.nameText, text: this.unitText,
      mode: HABIT_MODE_IDS[HABIT_MODES.indexOf(this.modeText)], period: HABIT_PERIOD_IDS[HABIT_PERIODS.indexOf(this.periodText)],
      target: Number(this.targetText), step: Number(this.stepText), drawerId:this.drawer, scope:this.modeText==='计时'?this.scope:'explicit' });
    if (r.code === 'OK' && r.entityId) {
      if (this.habitId) this.back(); else this.saved(r.entityId);
    } else this.errorText = r.code === 'CONFLICT' ? '已有记录的习惯不能更改计量方式或单位。' : '请检查名称、目标和计量单位。';
  }
  build() {
    Column({ space: 12 }) {
      LifePanel() {
        Column({ space: 12 }) {
          LifeFormField({ caption: '习惯名称', contentText: this.nameText, changeText: (s: string) => { this.nameText = s; } })
          LifeChoiceBar({ labels: HABIT_MODES, active: this.modeText, selectChoice: (s: string) => { this.modeText = s; } })
          LifeChoiceBar({ labels: HABIT_PERIODS, active: this.periodText, selectChoice: (s: string) => { this.periodText = s; } })
          if(this.modeText==='计时'){
            LifeChoiceBar({labels:['只计习惯计时','纳入抽屉时迹'],active:this.scope==='drawer'?'纳入抽屉时迹':'只计习惯计时',selectChoice:(v:string)=>{this.scope=v==='纳入抽屉时迹'?'drawer':'explicit';}})
            Select(this.drawers().map((d:LifeDrawer):SelectOption=>({value:d.title}))).value(this.drawers().find(d=>d.id===this.drawer)?.title??'选择抽屉').onSelect(i=>{this.drawer=this.drawers()[i].id;})
          }
          LifeFormField({ caption: this.modeText === '计时' ? '目标分钟' : '目标数量', numeric: true, contentText: this.targetText, changeText: (s: string) => { this.targetText = s; } })
          if (this.modeText === '计数') {
            LifeFormField({ caption: '单位', contentText: this.unitText, example: '例如：杯', limit: 20, changeText: (s: string) => { this.unitText = s; } })
            LifeFormField({ caption: '每次增加', numeric: true, contentText: this.stepText, changeText: (s: string) => { this.stepText = s; } })
          }
        }.width('100%').padding(16)
      }
      LifeFormError({ message: this.errorText })
      LifeAction({ label: '保存习惯', primary: true, action: () => this.commit() })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}
