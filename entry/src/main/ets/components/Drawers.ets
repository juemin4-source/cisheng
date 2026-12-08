import { canConnectRoom, linkedRooms, roomDefaultDrawer } from '../model/ChatDrawers';
import { goalOutcomeText } from './WantProgress';
import { LifeDispatch, LifeReply, unavailableLife } from '../model/LifeContracts';
import { LifeBook, LifeOpen, LifeTask, LifeDrawer, LifeTrace, LifeRoom, LifeNote, freshBook, dateKey, periodStart, duration, traceTime } from '../model/Journal';
import { habitCondition, taskState, wantHabitValue, wantLineage, wantPath, wantPlans, wantState } from '../model/WantDo';
import { WantAllocation, WantDream, WantHabit, WantPlan, WantPlanLine } from '../model/WantDoTypes';
import { LifePanel, LifeLine, LifeHint, LifeAction, CARD, MUTED, INK, OLIVE, LINE } from './Paper';
import { WANT_WORK_TINT, WANT_STUDY_TINT, WANT_CREATIVE_TINT, WANT_DAILY_TINT, WANT_IDEA_TINT, WANT_DRAWER_TINT } from './DesignTokens';
import { DreamCatalogEntry, DreamOutcome, dreamRowMeta } from './DreamAtlas';
import { dreamInspiration } from '../model/DreamCatalog';
import { LifeChoiceBar, LifeFormError, LifeFormField, LifeSectionTitle } from './WorkPages';

const DRAWER_TILE_RADIUS = 22;
const WANT_TABS: string[] = ['全览','梦想','目标','习惯'];
const DRAWER_FILTERS: string[] = ['想做的事','已完成'];
function drawerOf(book: LifeBook, id: string): LifeDrawer | undefined { return book.drawers.find((d: LifeDrawer): boolean => d.id === id); }
function drawerArt(id: string): Resource {
  switch (id) {
    case 'work': return $r('app.media.life_design_want_work');
    case 'study': return $r('app.media.life_design_want_study');
    case 'creative': return $r('app.media.life_design_want_creative');
    case 'daily': return $r('app.media.life_design_want_daily');
    case 'ideas': return $r('app.media.life_design_want_idea');
    default: return $r('app.media.life_design_want_drawer');
  }
}
function tint(id: string): string {
  switch (id) {
    case 'work': return WANT_WORK_TINT;
    case 'study': return WANT_STUDY_TINT;
    case 'creative': return WANT_CREATIVE_TINT;
    case 'daily': return WANT_DAILY_TINT;
    case 'ideas': return WANT_IDEA_TINT;
    default: return WANT_DRAWER_TINT;
  }
}
function traceList(book: LifeBook, id: string, byTask: boolean): LifeTrace[] {
  return book.traces.filter((t: LifeTrace): boolean => !t.futureVoid && (byTask ? t.task === id :
    (t.drawer === id || (t.lineage ?? wantLineage(book, t.drawer)).includes(id))))
    .slice().sort((a: LifeTrace, b: LifeTrace): number => b.at - a.at);
}
function totalTime(traces: LifeTrace[], from: number = 0): number {
  return traces.reduce((sum: number, t: LifeTrace): number => sum + (t.confirmed ? traceTime(t, from) : 0), 0);
}
function workWeek(): string { return dateKey(periodStart('本周', Date.now())); }
function planFor(book: LifeBook, week: string): WantPlan | undefined {
  return wantPlans(book).find((p: WantPlan): boolean => p.week === week);
}
function startWork(book: LifeBook, dispatch: LifeDispatch, open: LifeOpen, drawerId: string, taskId: string = '', habitId: string = ''): LifeReply {
  const clock = book.clock;
  if (clock) {
    const same = taskId ? clock.task === taskId : habitId ? clock.habitId === habitId : !clock.task && !clock.habitId && clock.drawerId === drawerId;
    if (!same) return { code: 'CONFLICT' };
  } else {
    const reply = dispatch({ op: 'start_session', roomId: 'life', drawerId: drawerId, taskId: taskId, habitId: habitId || undefined,
      title: !taskId && !habitId && drawerId !== 'u' ? drawerOf(book, drawerId)?.title : undefined });
    if (reply.code !== 'OK') return reply;
  }
  open('now', 'life');
  return { code: 'OK' };
}

@Component
struct WantHero {
  @Prop kicker: string = ''; @Prop headline: string = ''; @Prop copy: string = ''; @Prop botanical: boolean = false;
  @BuilderParam heroActions: () => void;
  build() {
    Stack({ alignContent: Alignment.End }) {
      if (this.botanical) {
        Image($r('app.media.life_design_want_banner')).width('54%').height(185).objectFit(ImageFit.Contain).accessibilityLevel('no')
      }
      Column({ space: 9 }) {
        Text(this.kicker).fontSize(12).fontColor(MUTED).width('100%')
        Text(this.headline).fontSize(this.botanical ? 27 : 31).fontFamily('serif').fontColor(INK)
          .width(this.botanical ? '82%' : '100%')
        if (this.copy) Text(this.copy).fontSize(14).lineHeight(22).fontColor(INK).width('100%')
        this.heroActions()
      }.padding(22).width('100%').alignItems(HorizontalAlign.Start).justifyContent(FlexAlign.Center)
        .constraintSize({ minHeight: this.botanical ? 194 : 142 })
    }.width('100%').clip(true).borderRadius({ topLeft: 40, topRight: 24, bottomLeft: 24, bottomRight: 44 })
      .linearGradient({ angle: 140, colors: [['#E9F2B9',0], ['#E8F2E8',0.46], ['#B1D4E8',1]] })
  }
}

@Component
struct DrawerTile {
  @Prop drawer: LifeDrawer = { id: '', title: '', art: '' };
  @Prop detail: string = '';
  enter: () => void = () => {}; start: () => void = () => {};
  build() {
    Stack({ alignContent: Alignment.TopEnd }) {
      Button({ type: ButtonType.Normal }) {
        Column({ space: 8 }) {
          Image(drawerArt(this.drawer.id)).width(38).height(38).padding(9).borderRadius(14)
            .backgroundColor(tint(this.drawer.id)).accessibilityLevel('no')
          Text(this.drawer.title).fontSize(15).fontWeight(FontWeight.Bold).fontColor(INK).maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
          if (this.detail) Text(this.detail).fontSize(11).fontColor(MUTED).maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
        }.width('100%').padding(13).alignItems(HorizontalAlign.Start).height(112)
      }.width('100%').padding(0).borderRadius(DRAWER_TILE_RADIUS).backgroundColor(CARD).onClick(this.enter)
      Button({ type: ButtonType.Circle }) {
        Image($r('app.media.life_design_want_play')).width(44).height(44).padding(12).accessibilityLevel('no')
      }.width(44).height(44).padding(0).backgroundColor(CARD).border({ width: 1, color: LINE })
        .margin({ top: 8, right: 8 }).id('drawer-timer-' + this.drawer.id).accessibilityText('开始计时：' + this.drawer.title).onClick(this.start)
    }.width('100%')
  }
}

@Component
export struct DrawerHome {
  @Prop journal: LifeBook = freshBook(); open: LifeOpen = () => {}; dispatch: LifeDispatch = unavailableLife;
  initialTab: string = '全览'; remember: (label: string) => void = () => {};
  @State tabLabel: string = '全览'; @State errorText: string = '';
  aboutToAppear(): void { this.tabLabel = this.initialTab; }
  private drawers(): LifeDrawer[] { return this.journal.drawers.filter((d: LifeDrawer): boolean => d.id !== 'u' && !d.archived && !d.parentId); }
  private detail(d: LifeDrawer): string {
    const n = this.journal.tasks.filter((t: LifeTask): boolean => t.drawer === d.id && !t.done).length;
    const children = this.journal.drawers.filter((child: LifeDrawer): boolean => child.parentId === d.id && !child.archived).length;
    return [n ? n + ' 件' : '', children ? children + ' 个子抽屉' : ''].filter((s: string): boolean => !!s).join(' · ');
  }
  private items(goal: boolean): LifeTask[] {
    return this.journal.tasks.filter((t: LifeTask): boolean => (t.kind === 'goal') === goal && !t.done && !drawerOf(this.journal,t.drawer)?.archived)
      .slice().sort((a: LifeTask, b: LifeTask): number => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0));
  }
  private resumable(): LifeTask | undefined { return this.items(false).concat(this.items(true)).filter((t: LifeTask): boolean => !!t.bookmark).sort((a: LifeTask, b: LifeTask): number => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))[0]; }
  private habitDetail(h: WantHabit): string {
    const now = Date.now(), c = habitCondition(h, now);
    return (h.archived ? '已暂停 · ' : '') + (c.period === 'week' ? '每周' : c.period === 'month' ? '每月' : '每天') + ' · ' +
      wantHabitValue(this.journal, h, now) + ' / ' + c.target + ' ' + c.unit;
  }
  private recordStart(d: LifeDrawer): void {
    const r = startWork(this.journal, this.dispatch, this.open, d.id);
    if (r.code === 'CONFLICT') {
      this.getUIContext().getPromptAction().showToast({ message: '已有一段计时，请先收工。' });
      this.open('now', 'life');
    } else if (r.code !== 'OK') this.errorText = '暂时无法开始计时。';
  }
  @Builder dreams() {
    if (!wantState(this.journal).skipped && !wantState(this.journal).dreams.length && this.tabLabel === '全览') {
      WantHero({ kicker: '此生的梦想', headline: '这辈子，有什么想做的事？', botanical: true }) {
        Row({ space: 8 }) {
          LifeAction({ label: '写下梦想', primary: true, action: () => this.open('newDream','') })
          LifeAction({ label: '以后再说', action: () => { this.dispatch({ op: 'skip_want_intro' }); } })
        }.margin({ top: 7 })
      }
    } else {
      LifeSectionTitle({ label: '此生的梦想', sans: this.tabLabel === '梦想', trailing: '＋ 梦想', action: () => this.open('newDream','') })
      LifePanel() {
        if (!wantState(this.journal).dreams.length) LifeHint({ label: '梦想可以慢慢写。' })
        ForEach(wantState(this.journal).dreams.slice(0, this.tabLabel === '全览' ? 2 : undefined), (d: WantDream) => {
          LifeLine({ label: d.title, detail: this.tabLabel === '梦想' ? dreamRowMeta(d) : d.state, icon: 'star', action: () => this.open('dream',d.id) })
        }, (d: WantDream): string => d.id + d.title + d.state + d.phase)
      }
    }
  }
  build() {
    Column({ space: 13 }) {
      LifeChoiceBar({ labels: WANT_TABS, active: this.tabLabel, selectChoice: (label: string) => { this.tabLabel = label; this.remember(label); } })
      if (this.tabLabel === '梦想') {
        DreamOutcome({ journal: this.journal, open: this.open })
        DreamCatalogEntry({ open: this.open })
        this.dreams()
      }
      if (this.tabLabel === '全览') this.dreams()
      if (this.tabLabel === '全览') {
        if (this.resumable()) {
          LifePanel({ heading: '上次做到这里' }) {
            LifeLine({ label: this.resumable()!.title, detail: this.resumable()!.bookmark, icon: 'clock', action: () => this.open('task', this.resumable()!.id) })
          }
        }
        LifeSectionTitle({ label: '我的抽屉', trailing: '管理', action: () => this.open('drawerManage','') })
        LifePanel(){LifeLine({label:'近期计划',detail:'安排想做的事，接着上次推进',icon:'note',controlId:'near-home',action:()=>this.open('nearPlans','')})}
        GridRow({ columns: { xs: 2, sm: 2, md: 3, lg: 3, xl: 3, xxl: 3 }, gutter: 10 }) {
          ForEach(this.drawers(), (d: LifeDrawer) => {
            GridCol() { DrawerTile({ drawer: d, detail: this.detail(d), enter: () => this.open('drawer',d.id), start: () => this.recordStart(d) }) }
          }, (d: LifeDrawer): string => d.id + d.title + this.detail(d))
          GridCol() {
            Button('＋ 新建抽屉', { type: ButtonType.Normal }).width('100%').height(112).backgroundColor(CARD)
              .fontColor(INK).fontSize(14).border({ radius: DRAWER_TILE_RADIUS, width: 1, color: LINE })
              .id('drawer-add-tile').onClick(() => this.open('newDrawer',''))
          }
        }.width('100%')
      }
      if (this.tabLabel === '全览' || this.tabLabel === '目标') {
        LifeSectionTitle({ label: '正在推进', trailing: '＋ 目标', action: () => this.open('newGoal','u') })
        LifePanel() {
          if (!this.items(true).length) LifeHint({ label: '还没有正在推进的目标。' })
          ForEach(this.items(true).slice(0, this.tabLabel === '全览' ? 3 : undefined), (t: LifeTask) => {
            LifeLine({ label: t.title, detail: taskState(t), icon: 'star', action: () => this.open('task',t.id) })
          }, (t: LifeTask): string => t.id + t.title + taskState(t))
          if (this.tabLabel === '目标') {
            ForEach(this.journal.tasks.filter((t: LifeTask): boolean => t.kind === 'goal' && t.done), (t: LifeTask) => {
              LifeLine({ label: t.title, detail: '已完成', icon: 'star', action: () => this.open('task',t.id) })
            }, (t: LifeTask): string => t.id)
          }
        }
      }
      if (this.tabLabel === '全览' || this.tabLabel === '习惯') {
        LifeSectionTitle({ label: '想坚持的事', trailing: '＋ 习惯', action: () => this.open('newHabit','') })
        LifePanel() {
          if (!wantState(this.journal).habits.length) LifeHint({ label: '还没有习惯。' })
          ForEach(wantState(this.journal).habits.slice(0, this.tabLabel === '全览' ? 3 : undefined), (h: WantHabit) => {
            LifeLine({ label: h.title, detail: this.habitDetail(h), icon: 'clock', action: () => this.open('habit',h.id) })
          }, (h: WantHabit): string => h.id + h.title + this.habitDetail(h))
        }
      }
      if (this.tabLabel === '全览') {
        LifePanel() {
          LifeLine({ label: '时间余额', detail: planFor(this.journal, workWeek()) ? '查看本周分配与已确认投入' : '可选 · 给抽屉分一点时间', icon: 'clock', action: () => this.open('budget','') })
          LifeLine({ label: '暂时放这', detail: '没有归入抽屉的事项和时迹', icon: 'drawers', action: () => this.open('drawer','u') })
        }
      }
      LifeFormError({ message: this.errorText })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct DrawerManager {
  @Prop journal: LifeBook = freshBook(); open: LifeOpen = () => {};
  build() {
    Column({ space: 12 }) {
      LifeSectionTitle({ label: '我的抽屉', trailing: '＋ 新建抽屉', action: () => this.open('newDrawer','') })
      LifePanel() {
        ForEach(this.journal.drawers.filter((d: LifeDrawer): boolean => d.id !== 'u'), (d: LifeDrawer) => {
          LifeLine({ label: wantPath(this.journal,d.id), detail: d.archived ? '已归档' : '', icon: 'drawers', action: () => this.open('drawer',d.id) })
        }, (d: LifeDrawer): string => d.id + wantPath(this.journal,d.id) + String(d.archived))
      }
    }.width('100%')
  }
}

@Component
struct WorkTraceList {
  @Prop records: LifeTrace[] = []; open: LifeOpen = () => {};
  build() {
    LifePanel() {
      if (!this.records.length) LifeHint({ label: '这里还没有时迹。' })
      ForEach(this.records, (t: LifeTrace) => {
        LifeLine({ label: t.title, detail: dateKey(t.at) + ' · ' + (t.confirmed ? duration(traceTime(t)) : '待核对'),
          icon: 'clock', action: () => this.open('trace',t.id) })
      }, (t: LifeTrace): string => t.id + ':' + t.title + ':' + String(t.confirmed) + ':' + traceTime(t))
    }
  }
}

@Component
export struct DrawerContents {
  @Prop journal: LifeBook = freshBook(); drawerId: string = 'u'; open: LifeOpen = () => {}; dispatch: LifeDispatch = unavailableLife;
  closeRemoved:()=>void=()=>{};
  initialFilter: string = '想做的事'; remember: (id: string, label: string) => void = () => {};
  @State filterLabel: string = '想做的事'; @State errorText: string = ''; @State confirmRemove:boolean=false;
  @State confirmArchive: boolean = false;
  aboutToAppear(): void { this.filterLabel = this.initialFilter; }
  private drawer(): LifeDrawer | undefined { return drawerOf(this.journal,this.drawerId); }
  private tasks(): LifeTask[] {
    return this.journal.tasks.filter((t: LifeTask): boolean => t.drawer === this.drawerId && t.done === (this.filterLabel === '已完成'));
  }
  private children(): LifeDrawer[] { return this.journal.drawers.filter((d: LifeDrawer): boolean => d.parentId === this.drawerId); }
  private start(): void {
    const reply = startWork(this.journal, this.dispatch, this.open, this.drawerId);
    if (reply.code === 'CONFLICT') {
      this.getUIContext().getPromptAction().showToast({ message: '已有一段计时，请先收工。' });
      this.open('now','life');
    } else if (reply.code !== 'OK') this.errorText = '无法开始计时，请检查抽屉状态。';
  }
  private removeEmpty():void{
    const r=this.dispatch({op:'remove_empty_want_drawer',targetId:this.drawerId});
    if(r.code==='OK'){this.closeRemoved();return;}
    this.confirmRemove=false;this.errorText='抽屉包含记录、子抽屉或仍被引用，不能移除；可以归档。';
  }
  private archive(done: boolean): void {
    const reply = this.dispatch({ op: 'archive_want_drawer', targetId: this.drawerId, done: done });
    if (reply.code === 'OK') { this.confirmArchive = false; this.errorText = ''; }
    else this.errorText = done ? '还有计时没有收工，暂不能归档。' : '请先恢复上级抽屉。';
  }
  build() {
    Column({ space: 13 }) {
      if (this.drawer()) {
        WantHero({ kicker: (this.drawer()!.archived ? '已归档 · ' : '') + wantPath(this.journal,this.drawerId),
          headline: duration(totalTime(traceList(this.journal,this.drawerId,false))), copy: '已确认投入 · 含子抽屉' }) {
          if (!this.drawer()!.archived) LifeAction({ label: '开始计时', primary: true, action: () => this.start() })
        }
        if (this.drawer()!.checkpoint) {
          LifePanel({ heading: '上次做到这里' }) {
            if (this.drawer()!.archived) LifeHint({ label: this.drawer()!.checkpoint! })
            else LifeLine({ label: this.drawer()!.checkpoint!, detail: '续上', icon: 'clock', action: () => this.start() })
          }
        }
        if (this.drawerId !== 'u') {
          if(!this.drawer()!.archived||this.journal.nearPlans?.plans.some(p=>p.drawerId===this.drawerId))LifePanel(){
            LifeLine({label:'近期计划',detail:'查看此抽屉下的计划',icon:'note',controlId:'near-drawer',action:()=>this.open('nearPlans',this.drawerId)})
          }
          if (!this.drawer()!.archived || this.children().length) {
            LifeSectionTitle({ label: '子抽屉', trailing: this.drawer()!.archived ? '' : '＋ 新建', action: () => this.open('newDrawer',this.drawerId) })
            LifePanel() {
              if (!this.children().length) LifeHint({ label: '没有子抽屉。' })
              ForEach(this.children(), (d: LifeDrawer) => {
                LifeLine({ label: d.title, detail: d.archived ? '已归档' : '', icon: 'drawers', action: () => this.open('drawer',d.id) })
              }, (d: LifeDrawer): string => d.id + d.title + String(d.archived))
            }
          }
        }
        LifeChoiceBar({ labels: DRAWER_FILTERS, active: this.filterLabel, selectChoice: (label: string) => {
          this.filterLabel = label; this.remember(this.drawerId,label);
        } })
        LifePanel() {
          if (!this.tasks().length) LifeHint({ label: this.filterLabel === '已完成' ? '还没有完成的事项。' : '这里还没有正在做的事。' })
          ForEach(this.tasks(), (t: LifeTask) => {
            LifeLine({ label: t.title, detail: t.bookmark || taskState(t), icon: t.kind === 'goal' ? 'star' : 'drawers', action: () => this.open('task',t.id) })
          }, (t: LifeTask): string => t.id + t.title + t.bookmark + taskState(t))
        }
        if (!this.drawer()!.archived) LifeAction({ label: '＋ 新建事项', primary: true, action: () => this.open('newTask',this.drawerId) })
        LifeSectionTitle({ label: '实际时迹', trailing:'在曾经查看', action:()=>this.open('past','drawer:'+this.drawerId) })
        WorkTraceList({ records: traceList(this.journal,this.drawerId,false), open: this.open })
        if (this.drawerId !== 'u') {
          LifePanel({heading:'关联聊天'}) {
            ForEach(linkedRooms(this.journal,this.drawerId),(r:LifeRoom)=>{
              LifeLine({label:r.title,detail:roomDefaultDrawer(this.journal,r.id)===this.drawerId?'默认归入这里':'打开聊天',icon:'chat',action:()=>this.open('room',r.id)})
            },(r:LifeRoom):string=>r.id+'-'+roomDefaultDrawer(this.journal,r.id))
            LifeLine({label:'管理关联聊天',icon:'drawers',controlId:'drawer-rooms',action:()=>this.open('drawerRooms',this.drawerId)})
            if(linkedRooms(this.journal,this.drawerId).length&&!this.drawer()?.archived) LifeLine({label:'从抽屉开始计时并记到聊天',icon:'clock',action:()=>this.open('drawerChatTimer',this.drawerId)})
            LifeLine({label:'聊天记录与成果',icon:'note',controlId:'drawer-chat-records',action:()=>this.open('drawerChatRecords',this.drawerId)})
          }
          LifePanel({ heading: '抽屉管理' }) {
            LifeLine({ label: '编辑 / 移动抽屉', icon: 'drawers', action: () => this.open('editDrawer',this.drawerId) })
            if(!this.confirmRemove)LifeLine({label:'移除空抽屉…',action:()=>{this.confirmRemove=true;}})
            else {
              LifeHint({label:'只允许移除没有记录、子抽屉和关联的抽屉。'})
              Row({space:8}){LifeAction({label:'保留',action:()=>{this.confirmRemove=false;}});LifeAction({label:'确认移除空抽屉',action:()=>this.removeEmpty()})}.padding(12)
            }
            if (this.drawer()!.archived) LifeLine({ label: '恢复抽屉', icon: 'drawers', action: () => this.archive(false) })
            else if (!this.confirmArchive) LifeLine({ label: '归档抽屉', icon: 'files', action: () => { this.confirmArchive = true; } })
            else {
              LifeHint({ label: '此抽屉及其子抽屉将从首页收起，历史时迹会保留。' })
              Row({ space: 8 }) {
                LifeAction({ label: '确认归档', primary: true, action: () => this.archive(true) })
                LifeAction({ label: '取消', action: () => { this.confirmArchive = false; } })
              }.padding({ left: 12, right: 12, bottom: 12 })
            }
          }
        }
      } else LifeHint({ label: '没有找到这个抽屉。' })
      LifeFormError({ message: this.errorText })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct TaskCard {
  @Prop journal: LifeBook = freshBook(); taskId: string = ''; open: LifeOpen = () => {}; dispatch: LifeDispatch = unavailableLife;
  @State errorText: string = '';
  @State private convertAsk:boolean=false;
  private convert():void{
    const r=this.dispatch({op:'convert_want_item',targetId:this.taskId});
    this.convertAsk=false;this.errorText=r.code==='OK'?'':'仍有关联计划、子事项或成果口径，无法转换。';
  }
  private item(): LifeTask | undefined { return this.journal.tasks.find((t: LifeTask): boolean => t.id === this.taskId); }
  private chatSources(): LifeNote[] {
    const cards=this.journal.chat?.facts.filter(f=>f.kind==='intent'&&f.taskId===this.taskId)??[];
    return this.journal.notes.filter(n=>!n.hidden&&canConnectRoom(this.journal,n.room)&&(cards.some(f=>f.sourceId===n.id)||
      (n.kind==='task'||n.kind==='task_completed')&&n.ref===this.taskId));
  }
  private startTask(): void {
    const item = this.item();
    if (!item) return;
    const reply = startWork(this.journal, this.dispatch, this.open, item.drawer, item.id);
    if (reply.code === 'CONFLICT') {
      this.getUIContext().getPromptAction().showToast({ message: '已有一段计时，请先收工。' }); this.open('now','life');
    } else if (reply.code !== 'OK') this.errorText = '无法开始计时，请检查事项状态。';
  }
  private toggle(): void {
    const item = this.item();
    if (!item) return;
    const reply = this.dispatch({ op: 'set_task_done', targetId: this.taskId, done: !item.done });
    this.errorText = reply.code === 'OK' ? '' : '请先结束这项计时，再更新完成状态。';
  }
  build() {
    Column({ space: 13 }) {
      if (this.item()) {
        WantHero({ kicker: (this.item()!.kind === 'goal' ? '阶段目标' : '想做的事') + ' · ' + taskState(this.item()!),
          headline: this.item()!.title, copy: this.item()!.description ?? '' }) {
          Flex({ wrap: FlexWrap.Wrap }) {
            if (!this.item()!.done && !drawerOf(this.journal,this.item()!.drawer)?.archived) {
              LifeAction({ label: this.journal.clock?.task === this.taskId ? '回到此刻' : this.item()!.bookmark ? '续上' : '开始计时',
                controlId: 'task-start', primary: true, action: () => this.startTask() }).margin({ right: 8, bottom: 5 })
            }
            if (this.journal.clock?.task !== this.taskId) {
              LifeAction({ label: this.item()!.done ? '重新打开' : '标为完成', action: () => this.toggle() }).margin({ bottom: 5 })
            }
          }.width('100%')
        }
        LifePanel({ heading: '活动归属' }) {
          LifeLine({ label: wantPath(this.journal,this.item()!.drawer), detail: '打开抽屉', icon: 'drawers', action: () => this.open('drawer',this.item()!.drawer) })
          if(!this.item()!.done&&linkedRooms(this.journal,this.item()!.drawer).length) LifeLine({label:'完成并记到聊天',icon:'chat',action:()=>this.open('taskChatComplete',this.taskId)})
          if(!this.item()!.done) LifeLine({label:'预约一封事项提醒',icon:'mail',action:()=>this.open('letterCompose','task:'+this.taskId)})
          if(!this.item()!.done) LifeLine({label:'行动提醒',icon:'bell',action:()=>this.open('taskChatReminder',this.taskId)})
          LifeLine({ label: '编辑 / 移动事项', icon: 'drawers', action: () => this.open('editTask',this.taskId) })
          if(!this.convertAsk)LifeLine({label:this.item()!.kind==='goal'?'转为普通事项…':'转为阶段目标…',action:()=>{this.convertAsk=true;}})
          else {
            LifeHint({label:this.item()!.kind==='goal'?'保留对象 ID 与历史，解除目标的梦想关联。':'保留对象 ID 与历史，解除原父事项关系。'})
            Row({space:8}){LifeAction({label:'取消',action:()=>{this.convertAsk=false;}});LifeAction({label:'确认转换类型',action:()=>this.convert()})}.padding(12)
          }

        }
        if (this.item()!.bookmark) LifePanel({ heading: '上次做到这里' }) { LifeHint({ label: this.item()!.bookmark }) }
        LifePanel({ heading: '实际投入' }) {
          Text(duration(totalTime(traceList(this.journal,this.taskId,true)))).fontFamily('serif').fontSize(32).fontColor(OLIVE).padding({ left: 16, bottom: 14 })
        }
        if (this.item()!.kind === 'goal') {
          LifePanel(){LifeLine({label:'关联的近期计划',icon:'note',controlId:'near-goal',action:()=>this.open('goalNearPlans',this.taskId)})}
          LifePanel({ heading: '成果进展' }) {
            LifeLine({ label: '目标成果计量', detail: goalOutcomeText(this.journal,this.item()!), icon: 'star', controlId: 'goal-measure', action: () => this.open('goalMeasure',this.taskId) })
          }
          LifePanel({ heading: '关联梦想' }) {
            ForEach(wantState(this.journal).dreams.filter((d: WantDream): boolean => (this.item()!.dreamIds ?? []).includes(d.id)), (d: WantDream) => {
              LifeLine({ label: d.title, icon: 'star', action: () => this.open('dream',d.id) })
            }, (d: WantDream): string => d.id + d.title)
            LifeLine({ label: '管理关联', icon: 'star', controlId: 'goal-links', action: () => this.open('goalLinks',this.taskId) })
          }
        }
        if(this.chatSources().length) LifePanel({heading:'关联对话'}) {
          ForEach(this.chatSources(),(n:LifeNote)=>{
            LifeLine({label:n.text,detail:this.journal.rooms.find(r=>r.id===n.room)?.title??'打开原聊天',icon:'chat',action:()=>this.open('roomNote',n.id)})
          },(n:LifeNote):string=>n.id+'-'+n.text)
        }
        LifeSectionTitle({ label: '时迹' })
        WorkTraceList({ records: traceList(this.journal,this.taskId,true), open: this.open })
      } else LifeHint({ label: '没有找到这个事项。' })
      LifeFormError({ message: this.errorText })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

export interface DreamWritingDraft { title: string; why: string }

@Component
export struct WorkEdit {
  @Prop journal: LifeBook = freshBook(); kind: string = ''; entity: string = ''; dispatch: LifeDispatch = unavailableLife;
  back: () => void = () => {}; saved: (page: string, id: string) => void = () => {};
  writingDraft: DreamWritingDraft = { title: '', why: '' };
  offerInspirations: boolean = false; exploreInspirations: (draft: DreamWritingDraft) => void = () => {};
  @State titleText: string = ''; @State infoText: string = ''; @State selectedId: string = ''; @State errorText: string = '';
  @State chatLink: number = 0;
  private eligibleRooms(): LifeRoom[] {return this.journal.rooms.filter(r=>canConnectRoom(this.journal,r.id));}
  private linkOptions(): SelectOption[] {
    const base:SelectOption[]=[{value:'仅创建抽屉'},{value:'同时创建同名聊天'}];
    return base.concat(this.eligibleRooms().map((r:LifeRoom):SelectOption=>({value:'关联 · '+r.title})));
  }
  private inspirationId(): string { return this.kind === 'deriveDream' ? this.entity : this.dream()?.inspirationId ?? ''; }
  private drawerMode(): boolean { return this.kind === 'newDrawer' || this.kind === 'editDrawer'; }
  private task(): LifeTask | undefined { return this.journal.tasks.find((t: LifeTask): boolean => t.id === this.entity); }
  private editing(): boolean { return this.kind.startsWith('edit'); }
  private dream(): WantDream | undefined { return wantState(this.journal).dreams.find((d: WantDream): boolean => d.id === this.entity); }
  aboutToAppear(): void {
    if (this.drawerMode()) {
      this.titleText = this.editing() ? drawerOf(this.journal,this.entity)?.title ?? '' : '';
      this.selectedId = this.editing() ? drawerOf(this.journal,this.entity)?.parentId ?? '' : this.entity;
    } else if (this.kind === 'editTask') {
      this.titleText = this.task()?.title ?? ''; this.infoText = this.task()?.description ?? ''; this.selectedId = this.task()?.drawer ?? 'u';
    } else if (this.kind === 'editDream') {
      this.titleText = this.dream()?.title ?? ''; this.infoText = this.dream()?.why ?? '';
    } else if (this.kind === 'newDream') {
      this.titleText = this.writingDraft.title; this.infoText = this.writingDraft.why;
    } else this.selectedId = this.kind === 'newDreamGoal' ? 'u' : this.entity || 'u';
  }
  private choices(): string[] {
    if (this.drawerMode()) return [''].concat(this.journal.drawers.filter((d: LifeDrawer): boolean => d.id !== 'u' &&
      (!d.archived || d.id === this.selectedId) && (!this.editing() || !wantLineage(this.journal,d.id).includes(this.entity)))
      .map((d: LifeDrawer): string => d.id));
    return this.journal.drawers.filter((d: LifeDrawer): boolean => !d.archived || d.id === this.selectedId).map((d: LifeDrawer): string => d.id);
  }
  private labelFor(id: string): string { return id ? wantPath(this.journal,id) : '一级抽屉'; }
  private save(): void {
    if (!this.titleText.trim()) { this.errorText = '先起一个名字。'; return; }
    const target = this.editing() ? this.entity : '';
    let reply: LifeReply;
    let next: string;
    if (this.drawerMode()) {
      reply = this.dispatch({ op: 'save_want_drawer', title: this.titleText, targetId: target, parentId: this.selectedId,
        linkMode:!target&&this.chatLink===1?'same_name':!target&&this.chatLink>=2?'existing':undefined,
        linkedId:this.eligibleRooms()[this.chatLink-2]?.id }); next = 'drawer';
    } else if (this.kind.endsWith('Dream')) {
      reply = this.dispatch({ op: 'save_want_dream', title: this.titleText, text: this.infoText, targetId: target,
        inspirationId: this.kind === 'deriveDream' ? this.entity : undefined }); next = 'dream';
    } else {
      reply = this.dispatch({ op: 'save_want_item', title: this.titleText, text: this.infoText, targetId: target, drawerId: this.selectedId,
        parentId: this.task()?.parentId, itemKind: this.kind.endsWith('Goal') ? 'goal' : 'item',
        ids: this.kind === 'newDreamGoal' ? [this.entity] : undefined }); next = 'task';
    }
    if (reply.code === 'OK' && reply.entityId) {
      if (target) this.back(); else this.saved(next,reply.entityId);
    } else this.errorText = reply.code === 'CONFLICT' ? '该层已有同名抽屉，或所选位置不可用。' : '未能保存，请检查名称和归属。';
  }
  build() {
    Column({ space: 12 }) {
      if (dreamInspiration(this.inspirationId())) {
        LifePanel({ heading: '灵感出处 · ' + this.inspirationId().slice(2) }) {
          LifeHint({ label: dreamInspiration(this.inspirationId())?.text ?? '' })
        }
      }
      LifePanel() {
        Column({ space: 12 }) {
          LifeFormField({ caption: this.drawerMode() ? '抽屉名称' : this.kind.endsWith('Dream') ? '这辈子想做什么？' : '想做什么？',
            contentText: this.titleText, fieldId: 'work-title', changeText: (s: string) => { this.titleText = s; } })
          if (!this.drawerMode()) {
            LifeFormField({ caption: this.kind.endsWith('Dream') ? '为什么想做？（选填）' : '备注（选填）', contentText: this.infoText, multiline: true,
              limit: 1600, fieldId: 'work-note', changeText: (s: string) => { this.infoText = s; } })
          }
          if(this.kind==='newDrawer') {
            Text('关联聊天（选填）').fontSize(14).fontColor(MUTED)
            Select(this.linkOptions()).selected(this.chatLink).onSelect((i:number)=>{this.chatLink=i;})
          }
          if (!this.kind.endsWith('Dream')) {
            Text(this.drawerMode() ? '上级抽屉' : '放进抽屉').fontSize(14).fontColor(MUTED)
            Select(this.choices().map((id: string): SelectOption => ({ value: this.labelFor(id) })))
              .value(this.labelFor(this.selectedId)).selected(this.choices().indexOf(this.selectedId))
              .onSelect((i: number) => { this.selectedId = this.choices()[i]; })
          }
        }.alignItems(HorizontalAlign.Start).width('100%').padding(16)
      }
      LifeFormError({ message: this.errorText })
      Row({ space: 8 }) {
        LifeAction({ label: '保存', primary: true, action: () => this.save() })
        LifeAction({ label: '取消', action: this.back })
      }
      if (this.kind === 'newDream' && this.offerInspirations) {
        LifePanel({ heading: '还没想好？' }) {
          LifeLine({ label: '探索灵感', detail: '来梦想图鉴逛逛 300 条灵感', icon: 'star', controlId: 'dream-explore-from-writing',
            action: () => this.exploreInspirations({ title: this.titleText, why: this.infoText }) })
        }
      }
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

interface PlanWindow { from:number;to:number }
function planWindow(week:string):PlanWindow{
  const start=new Date(week+'T00:00:00'),end=new Date(start.getTime());end.setDate(end.getDate()+7);return {from:start.getTime(),to:end.getTime()};
}
function planTraces(book:LifeBook,id:string,week:string):LifeTrace[]{
  const r=planWindow(week);
  return traceList(book,id,false).filter(t=>traceTime(t,r.from,r.to)>0 ||
    (t.revisedTimingAt??t.spans[0]?.from??t.at)>=r.from&&(t.revisedTimingAt??t.spans[0]?.from??t.at)<r.to);
}
@Component
export struct BudgetSummary {
  @Prop journal: LifeBook = freshBook(); versionId: string = ''; open: LifeOpen = () => {};
  private plan(): WantPlan | undefined {
    return this.versionId ? wantPlans(this.journal).find((p: WantPlan): boolean => p.id === this.versionId) : planFor(this.journal,workWeek());
  }
  private assigned(p: WantPlan): number { return p.allocations.reduce((n: number, a: WantPlanLine): number => n + a.hours, 0); }
  private overview(p: WantPlan): string {
    return '已分配 ' + Number(this.assigned(p).toFixed(2)) + ' h · 留白 ' + Number((p.capacity - this.assigned(p)).toFixed(2)) + ' h';
  }
  private actual(id:string):string{
    const week=this.plan()?.week??workWeek(),r=planWindow(week);
    return duration(planTraces(this.journal,id,week).reduce((v:number,t:LifeTrace):number=>v+(t.confirmed?traceTime(t,r.from,r.to):0),0));
  }
  build() {
    Column({ space: 13 }) {
      if (this.plan()) {
        WantHero({ kicker: (this.versionId ? '规划版本 · ' : '本周预计可支配 · ') + this.plan()!.week,
          headline: this.plan()!.capacity + ' h', copy: this.overview(this.plan()!) }) { }
        LifePanel({ heading: this.versionId ? '当时的分配' : '规划与实际' }) {
          if (!this.plan()!.allocations.length) LifeHint({ label: '这个版本全部留白。' })
          ForEach(this.plan()!.allocations, (a: WantPlanLine) => {
            LifeLine({label:a.label,detail:'计划 '+a.hours+' h · 该周已确认实际 '+this.actual(a.drawerId),icon:'clock',
              action:()=>this.open('budgetActual',this.plan()!.week+'|'+a.drawerId)})
          }, (a: WantPlanLine): string => a.drawerId + a.hours)
        }
      } else if (!this.versionId) {
        WantHero({ kicker: '可选规划', headline: '给接下来的一周，留些时间。', copy: '只分配你预计可支配的时间，不是一天 24 小时的账单。' }) { }
      } else LifeHint({ label: '没有找到这个规划版本。' })
      if (!this.versionId) {
        LifeHint({ label: '本周全部已确认投入 ' + duration(totalTime(this.journal.traces.filter((t: LifeTrace): boolean => !t.futureVoid),periodStart('本周',Date.now()))) + '（含未分类）。规划留白不等于真实剩余时间。' })
        LifeAction({ label: this.plan() ? '编辑本周规划' : '开启本周规划', primary: true, action: () => this.open('budgetEdit','') })
        LifePanel({ heading: '历史版本' }) {
          if (!wantPlans(this.journal).length) LifeHint({ label: '还没有规划版本。' })
          ForEach(wantPlans(this.journal), (p: WantPlan) => {
            LifeLine({ label: p.at ? new Date(p.at).toLocaleString('zh-CN') : '旧版周规划', icon: 'clock',
              detail: p.week + ' · ' + this.overview(p), action: () => this.open('budgetVersion',p.id) })
          }, (p: WantPlan): string => p.id)
        }
      }
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct BudgetActual {
  @Prop journal:LifeBook=freshBook(); selection:string='';open:LifeOpen=()=>{};
  private week():string{return this.selection.split('|')[0];}
  private idOfDrawer():string{return this.selection.split('|')[1]??'';}
  private rows():LifeTrace[]{return planTraces(this.journal,this.idOfDrawer(),this.week());}
  private detail(t:LifeTrace):string{
    const r=planWindow(this.week());return dateKey(t.revisedTimingAt??t.spans[0]?.from??t.at)+' · '+
      (t.confirmed?duration(traceTime(t,r.from,r.to)):t.revisedStatus==='excluded'?'排除统计':'待核对 · 不计入');
  }
  build(){Column({space:8}){
    LifeHint({label:this.week()+' 所在周 · 计划版本不随实际记录改写。'})
    LifePanel({heading:'该周实际时迹'}){
      if(!this.rows().length)LifeHint({label:'这周还没有该抽屉的时迹。'})
      ForEach(this.rows(),(t:LifeTrace)=>{LifeLine({label:t.title,detail:this.detail(t),action:()=>this.open('trace',t.id)})},(t:LifeTrace):string=>t.id+this.detail(t))
    }
  }.width('100%')}
}

@Component
export struct BudgetEditor {
  @Prop journal: LifeBook = freshBook(); dispatch: LifeDispatch = unavailableLife; back: () => void = () => {};
  @State capacityText: string = ''; @State amounts: string[] = []; @State errorText: string = '';
  private week: string = '';
  private eligible: LifeDrawer[] = [];
  aboutToAppear(): void {
    this.week = workWeek();
    const prior = planFor(this.journal, this.week);
    this.eligible = this.journal.drawers.filter((d: LifeDrawer): boolean => d.id !== 'u' && (!d.archived ||
      (prior?.allocations.some(a => a.drawerId === d.id) ?? false)));
    this.capacityText = prior === undefined ? '' : String(prior.capacity);
    this.amounts = this.eligible.map((d: LifeDrawer): string => {
      const line = prior?.allocations.find(a => a.drawerId === d.id);
      return line ? String(line.hours) : '';
    });
  }
  private planned(): number { return this.amounts.reduce((n: number, s: string): number => n + (Number(s) || 0), 0); }
  private actual(id: string): string { return duration(totalTime(traceList(this.journal,id,false),periodStart('本周',Date.now()))); }
  private save(): void {
    if (this.week !== workWeek()) { this.errorText = '已经进入新的一周，请退出本页后重新打开。'; return; }
    if (!this.capacityText.trim()) { this.errorText = '先填本周愿意安排的小时数。'; return; }
    const arr: WantAllocation[] = [];
    for (let i = 0; i < this.eligible.length; i++) {
      const n = Number(this.amounts[i]);
      if (n !== 0) arr.push({ drawerId: this.eligible[i].id, hours: n });
    }
    const reply = this.dispatch({ op: 'save_want_plan', planWeek: this.week, capacity: Number(this.capacityText), allocations: arr });
    if (reply.code === 'OK') this.back();
    else this.errorText = reply.code === 'CONFLICT' ? '分配不能超过容量，也不能同时给一个抽屉和它的子抽屉分配。' : '容量为 0–168 小时，分配值不能是负数。';
  }
  build() {
    Column({ space: 12 }) {
      WantHero({ kicker: '本周时间余额 · ' + this.week, headline: this.capacityText ? Number((Number(this.capacityText) - this.planned()).toFixed(2)) + ' h 留白' : '留一点空白',
        copy: '只分配你愿意安排的时间。计划不是任务。' }) { }
      LifePanel({ heading: '本周容量' }) {
        Column() {
          LifeFormField({ caption: '可安排时间（小时）', contentText: this.capacityText, example: '例如：40', numeric: true, fieldId: 'budget-capacity',
            changeText: (s: string) => { this.capacityText = s; this.errorText = ''; } })
        }.width('100%').padding(14)
      }
      LifePanel({ heading: '按抽屉分配' }) {
        ForEach(this.eligible, (d: LifeDrawer, i: number) => {
          Column({ space: 5 }) {
            LifeFormField({ caption: wantPath(this.journal,d.id) + ' · 小时', contentText: this.amounts[i], example: '不分配', numeric: true,
              fieldId: 'budget-' + d.id, changeText: (s: string) => { this.amounts[i] = s; this.errorText = ''; } })
            Text('本周实际 · ' + this.actual(d.id)).fontSize(12).fontColor(MUTED)
          }.alignItems(HorizontalAlign.Start).width('100%').padding(14)
        }, (d: LifeDrawer): string => d.id)
      }
      LifeFormError({ message: this.errorText })
      LifeAction({ label: '保存本周分配', primary: true, action: () => this.save() })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct JournalForm {
  @Prop journal:LifeBook=freshBook(); kind:string='newRoom'; entity:string=''; dispatch:LifeDispatch=unavailableLife; back:()=>void=()=>{};
  @State typed:string=''; @State selected:string='u'; @State warning:string=''; @State drawerLink:number=0;
  private source(): LifeNote | undefined {return this.journal.notes.find(n=>n.id===this.entity);}
  private taskMode(): boolean {return this.kind==='chatTask'||this.kind==='chatConvert';}
  private choices(): LifeDrawer[] {return this.journal.drawers.filter(d=>!d.archived);}
  private linkChoices(): LifeDrawer[] {return this.choices().filter(d=>d.id!=='u');}
  private linkOptions(): SelectOption[] {
    const base:SelectOption[]=[{value:'仅创建聊天'},{value:'同时创建同名抽屉'}];
    return base.concat(this.linkChoices().map((d:LifeDrawer):SelectOption=>({value:'关联 · '+d.title})));
  }
  aboutToAppear():void {
    if(this.kind==='editNote')this.typed=this.source()?.text??'';
    if(this.kind==='newTask')this.selected=this.entity;
    if(this.kind==='chatConvert')this.typed=(this.source()?.text??'').trim().split('\n')[0].slice(0,80);
    if(this.taskMode())this.selected=roomDefaultDrawer(this.journal,this.kind==='chatTask'?this.entity:this.source()?.room??'')||'u';
  }
  private save():void {
    if (!this.typed.trim()) { this.warning = '先写一点内容。'; return; }
    let reply: LifeReply;
    if (this.kind === 'newRoom') reply = this.dispatch({ op: 'create_room', title: this.typed,
      linkMode:this.drawerLink===1?'same_name':this.drawerLink>=2?'existing':undefined, linkedId:this.linkChoices()[this.drawerLink-2]?.id });
    else if(this.kind==='chatConvert') reply=this.dispatch({op:'create_task_from_message',roomId:this.source()?.room,targetId:this.entity,title:this.typed,drawerId:this.selected});
    else if (this.kind === 'newDrawer') reply = this.dispatch({ op: 'create_drawer', title: this.typed });
    else if (this.kind === 'editNote') {
      const note = this.journal.notes.find(n => n.id === this.entity);
      if (!note) return;
      reply = this.dispatch({ op: 'edit_message', roomId: note.room, targetId: note.id, text: this.typed });
    } else reply = this.dispatch({ op: 'create_task', drawerId: this.selected, title: this.typed,
      roomId: this.kind === 'chatTask' ? this.entity : '' });
    if (reply.code === 'OK') this.back();
    else if (reply.code === 'CONFLICT') this.warning = this.kind === 'newRoom' ? '已有同名聊天或同名抽屉。' : this.kind==='chatConvert'?'这条消息已关联事项。':'已有同名抽屉。';
    else if (reply.code !== 'STORAGE_ERROR') this.warning = '没能保存，请核对内容和归属。';
  }
  build(){Column({space:10}){LifePanel({heading:this.kind==='editNote'?'记录原文':'起一个名字'}){Column({space:10}){
    TextArea({text:this.typed,placeholder:this.kind==='newRoom'?'例如：我的读书角':this.kind==='newDrawer'?'例如：想去的地方':this.kind==='editNote'?'写下内容':'想做什么？'}).maxLength(this.kind==='editNote'?4000:80).height(88).onChange((t:string)=>{this.typed=t;})
    if(this.taskMode()){Text('收入抽屉').fontSize(13).fontColor(MUTED);Select(this.choices().map((d:LifeDrawer):SelectOption=>({value:d.title}))).selected(this.choices().findIndex((d:LifeDrawer):boolean=>d.id===this.selected)).value(this.choices().find((d:LifeDrawer):boolean=>d.id===this.selected)?.title??'未分类').onSelect((i:number)=>{this.selected=this.choices()[i].id;})}
    if(this.kind==='newRoom') {
      Text('关联抽屉（选填）').fontSize(13).fontColor(MUTED)
      Select(this.linkOptions()).selected(this.drawerLink).onSelect((i:number)=>{this.drawerLink=i;})
    }
    if(this.warning){Text(this.warning).fontSize(13).fontColor('#8D472B')} LifeAction({label:'保存',primary:true,action:()=>this.save()})
  }.padding(12).alignItems(HorizontalAlign.Start).width('100%')}}.width('100%')}
}
