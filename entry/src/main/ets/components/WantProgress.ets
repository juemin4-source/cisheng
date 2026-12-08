import { LifeMotionTrack } from './LifeMotion';
import { LifeDesignPreferences, defaultDesignPreferences } from '../model/DesignPreferences';
import { linkedRooms } from '../model/ChatDrawers';
import { LifeBook, LifeOpen, LifeRoom, LifeTask, dateKey, freshBook } from '../model/Journal';
import { LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { WantDream, WantFact, WantHabit } from '../model/WantDoTypes';
import { habitCondition, wantOutcomeFacts, wantPath, wantState } from '../model/WantDo';
import { LifeAction, LifeHint, LifeLine, LifePanel, INK, OLIVE } from './Paper';
import { LifeFormError, LifeFormField, LifeSectionTitle } from './WorkPages';

function outcomeAmount(book: LifeBook, goal: LifeTask): number {
  return wantOutcomeFacts(book,goal).reduce((sum: number, fact: WantFact): number => sum + (fact.voided ? 0 : Math.round(fact.amount * 1000)),0)/1000;
}
export function goalOutcomeText(book: LifeBook, goal: LifeTask): string {
  const measure = goal.measure;
  return measure ? `${outcomeAmount(book,goal)} / ${measure.target} ${measure.unit}` : '未设置成果计量';
}

@Component
struct GoalOutcomeMeter {
  @Prop @Watch('onResultChanged') resultAmount:number=0;
  @Prop resultTarget:number=0;
  @Prop resultText:string='';
  @StorageProp('lifeDesignPrefs') meterPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @StorageProp('lifeSystemMotion') meterSystemMotion:number=-1;
  @State private lift:number=0;
  private meterTrack:LifeMotionTrack=new LifeMotionTrack(0);
  private previous:number=0;
  private meterCells:number[]=[0,1,2,3,4,5,6,7,8,9,10,11];
  aboutToAppear():void { this.previous=this.resultAmount; }
  aboutToDisappear():void { this.meterTrack.cancel(); }
  private onResultChanged():void {
    if(this.previous===this.resultAmount)return;
    const direction=this.resultAmount>this.previous?1:-1; this.previous=this.resultAmount;
    this.meterTrack.pulse(this.getUIContext(),145*direction,()=>this.meterPrefs,
      ()=>this.meterPrefs.reduce||this.meterSystemMotion===1,(x:number)=>{this.lift=x;});
  }
  build(){
    Column({space:6}) {
      Text(this.resultText).fontFamily('serif').fontSize(32).fontColor(OLIVE).id('goal-outcome-value')
      Row({space:4}) {
        ForEach(this.meterCells,(i:number)=>{
          Blank().layoutWeight(1).height(9).borderRadius(3)
            .backgroundColor((i+1)/12<=this.resultAmount/Math.max(0.001,this.resultTarget)?OLIVE:'#E0E9EC')
            .translate({y:-this.lift*(0.45+0.55*Math.cos((i/12-Math.min(1,this.resultAmount/Math.max(.001,this.resultTarget)))*2.4))})
        },(i:number):string=>String(i))
      }.width('100%').height(19).accessibilityLevel('no-hide-descendants')
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

interface GoalRelationRow { id: string; label: string; detail: string; kind: string; linked: boolean }
@Component
export struct WantRelationsPage {
  @Prop journal: LifeBook = freshBook();
  entityId: string = ''; fromGoal: boolean = false; dispatch: LifeDispatch = unavailableLife; open: LifeOpen = () => {};
  @State errorText: string = ''; @State queryText: string = '';
  private dream(): WantDream | undefined { return wantState(this.journal).dreams.find((d: WantDream): boolean => d.id === this.entityId); }
  private goal(): LifeTask | undefined { return this.journal.tasks.find((t: LifeTask): boolean => t.id === this.entityId && t.kind === 'goal'); }
  private rows(linked: boolean): GoalRelationRow[] {
    const rows: GoalRelationRow[] = [];
    if (this.fromGoal) {
      const relations = this.goal()?.dreamIds ?? [];
      for (const d of wantState(this.journal).dreams) rows.push({ id: d.id, label: d.title, detail: d.state, kind: 'dream', linked: relations.includes(d.id) });
    } else {
      for (const t of this.journal.tasks) if (t.kind === 'goal') rows.push({ id: t.id, label: t.title, detail: wantPath(this.journal,t.drawer), kind: 'task', linked: (t.dreamIds ?? []).includes(this.entityId) });
      const relations = this.dream()?.drawerIds ?? [];
      for (const d of this.journal.drawers) if (d.id !== 'u' && (!d.archived || relations.includes(d.id))) {
        rows.push({ id: d.id, label: d.title, detail: '抽屉 · ' + wantPath(this.journal,d.id) + (d.archived ? ' · 已归档' : ''), kind: 'drawer', linked: relations.includes(d.id) });
      }
    }
    const query = this.queryText.trim().toLowerCase();
    return rows.filter((r: GoalRelationRow): boolean => r.linked === linked && (!query || (r.label + ' ' + r.detail).toLowerCase().includes(query)));
  }
  private change(row: GoalRelationRow): void {
    const reply = this.dispatch({ op: 'link_want_dream', targetId: this.fromGoal ? row.id : this.entityId,
      destinationId: this.fromGoal ? this.entityId : row.id, itemKind: row.kind === 'drawer' ? 'drawer' : 'goal', done: !row.linked });
    this.errorText = reply.code === 'OK' ? '' : '关联没有更新，请检查对象是否仍可用。';
  }
  @Builder relationList(linked: boolean) {
    LifePanel({ heading: linked ? '已关联' : '可关联' }) {
      if (!this.rows(linked).length) LifeHint({ label: this.queryText.trim() ? '没有匹配的对象。' : linked ? '还没有关联。' : '没有可关联的对象。' })
      ForEach(this.rows(linked), (r: GoalRelationRow) => {
        Column({ space: 4 }) {
          LifeLine({ label: r.label, detail: r.detail, icon: r.kind === 'drawer' ? 'drawers' : 'star', action: () => this.open(r.kind,r.id) })
          LifeAction({ label: linked ? '解除关联' : '关联', controlId: (linked ? 'unlink-' : 'link-') + r.id, action: () => this.change(r) })
            .margin({ left: 14, bottom: 10 })
        }.width('100%').alignItems(HorizontalAlign.Start)
      }, (r: GoalRelationRow): string => r.kind + ':' + r.id + ':' + r.label + ':' + r.detail)
    }
  }
  build() {
    Column({ space: 12 }) {
      if (this.fromGoal ? !!this.goal() : !!this.dream()) {
        LifeSectionTitle({ label: (this.fromGoal ? this.goal()?.title : this.dream()?.title) ?? '' })
        LifeHint({ label: '只改变关联，不移动目标、抽屉或过去的时迹。' })
        LifeFormField({ caption: '查找可关联对象', contentText: this.queryText, fieldId: 'want-link-search', changeText: (v: string) => { this.queryText = v; } })
        LifeFormError({ message: this.errorText })
        this.relationList(true)
        this.relationList(false)
      } else LifeHint({ label: '没有找到要管理的梦想或目标。' })
    }.width('100%')
  }
}

@Component
export struct GoalMeasurePage {
  @Prop journal: LifeBook = freshBook();
  goalId: string = ''; dispatch: LifeDispatch = unavailableLife;
  @State targetText: string = ''; @State unitText: string = ''; @State originDay: string = ''; @State counterId: string = '';
  @State outputRoom: string = '';
  @State amountText: string = '1'; @State feedback: string = ''; @State errorText: string = ''; @State undoId: string = '';
  private goal(): LifeTask | undefined { return this.journal.tasks.find((t: LifeTask): boolean => t.id === this.goalId && t.kind === 'goal'); }
  private facts(): WantFact[] { const goal = this.goal(); return goal ? wantOutcomeFacts(this.journal,goal).sort((a: WantFact,b: WantFact): number => b.at-a.at) : []; }
  private counters(): WantHabit[] {
    return wantState(this.journal).habits.filter((h: WantHabit): boolean => habitCondition(h,Date.now()).mode === 'count' && (!h.archived || h.id === this.counterId));
  }
  private counterOptions(): SelectOption[] {
    const choices: SelectOption[] = [{ value: '仅手动记录成果' }];
    for (const h of this.counters()) choices.push({ value: h.title + ' · ' + habitCondition(h,Date.now()).unit + (h.archived ? ' · 已归档' : '') });
    return choices;
  }
  private counterIndex(): number { return this.counters().findIndex((h: WantHabit): boolean => h.id === this.counterId) + 1; }
  private selectCounter(index: number): void {
    const h = this.counters()[index-1];
    this.counterId = h?.id ?? '';
    if (h && !this.facts().length) this.unitText = habitCondition(h,Date.now()).unit;
  }
  aboutToAppear(): void {
    const measure = this.goal()?.measure;
    this.targetText = measure ? String(measure.target) : '';
    this.unitText = measure?.unit ?? ''; this.counterId = measure?.habitId ?? '';
    this.originDay = dateKey(measure?.from ?? Date.now());
  }
  private result(ok: boolean, message: string): void { this.errorText = ok ? '' : message; this.feedback = ok ? message : ''; }
  private saveMeasure(): void {
    const reply = this.dispatch({ op: 'save_want_goal_measure', targetId: this.goalId, target: Number(this.targetText),
      text: this.facts().length ? this.goal()?.measure?.unit : this.unitText.trim(), habitId: this.counterId, measureFrom: this.originDay.trim() });
    this.result(reply.code === 'OK', reply.code === 'OK' ? '成果口径已保存。' : reply.code === 'CONFLICT' ? '已有成果记录，不能更换单位。' : '检查目标量、单位、起算日期，以及所选计数习惯的单位。');
  }
  private outputOptions(): SelectOption[] {
    const base:SelectOption[]=[{value:'默认聊天'}];
    return base.concat(linkedRooms(this.journal,this.goal()?.drawer??'').map((r:LifeRoom):SelectOption=>({value:r.title})));
  }
  private outputIndex(): number {return linkedRooms(this.journal,this.goal()?.drawer??'').findIndex(r=>r.id===this.outputRoom)+1;}
  private chooseOutput(i: number): void {this.outputRoom=linkedRooms(this.journal,this.goal()?.drawer??'')[i-1]?.id??'';}
  private addOutcome(): void {
    const reply = this.dispatch({ op: 'record_want_outcome', targetId: this.goalId, roomId:this.outputRoom||undefined, amount: Number(this.amountText) });
    this.result(reply.code === 'OK', reply.code === 'OK' ? '已记下这次成果。' : '请填大于 0、最多三位小数的成果量。');
    if (reply.code === 'OK') this.amountText = '1';
  }
  private undo(fact: WantFact): void {
    const reply = this.dispatch({ op: 'undo_want_fact', targetId: fact.id });
    this.undoId = '';
    this.result(reply.code === 'OK', reply.code === 'OK' ? '已撤销，保留历史。' : '未能撤销成果。');
  }
  build() {
    Column({ space: 12 }) {
      if (this.goal()) {
        LifeSectionTitle({ label: this.goal()!.title })
        LifeHint({ label: '成果是完成了多少，不等于花了多少时间。' })
        LifePanel({ heading: '成果口径' }) {
          Column({ space: 10 }) {
            LifeFormField({ caption: '目标量', contentText: this.targetText, numeric: true, fieldId: 'goal-measure-target', changeText: (v: string) => { this.targetText = v; } })
            if (this.facts().length) {
              Text('成果单位 · ' + (this.goal()?.measure?.unit ?? this.unitText) + '（已有记录）').fontSize(14).fontColor(INK)
            } else LifeFormField({ caption: '成果单位', contentText: this.unitText, example: '例如：章', limit: 20, fieldId: 'goal-measure-unit', changeText: (v: string) => { this.unitText = v; } })
            Text('成果来源（选填）').fontSize(13).fontColor(INK)
            Select(this.counterOptions()).selected(this.counterIndex()).value(this.counterOptions()[this.counterIndex()].value)
              .id('goal-measure-source').onSelect((i: number) => this.selectCounter(i))
            if (this.counterId) LifeFormField({ caption: '关联来源起算日（YYYY-MM-DD）', contentText: this.originDay, limit: 10, changeText: (v: string) => { this.originDay = v; } })
            LifeAction({ label: '保存成果口径', primary: true, controlId: 'goal-measure-save', action: () => this.saveMeasure() })
          }.width('100%').alignItems(HorizontalAlign.Start).padding(14)
        }
        LifeFormError({ message: this.errorText })
        if (this.feedback) LifeHint({ label: this.feedback })
        if (this.goal()!.measure) {
          LifePanel({ heading: '记录成果' }) {
            Column({ space: 10 }) {
              GoalOutcomeMeter({resultAmount:outcomeAmount(this.journal,this.goal()!),resultTarget:this.goal()!.measure?.target??0,resultText:goalOutcomeText(this.journal,this.goal()!)})
              LifeFormField({ caption: '这次增加多少？', contentText: this.amountText, numeric: true, fieldId: 'goal-measure-amount', changeText: (v: string) => { this.amountText = v; } })
              if(this.outputOptions().length>1) {
                Text('成果记到').fontSize(13).fontColor(INK)
                Select(this.outputOptions()).selected(this.outputIndex()).value(this.outputOptions()[this.outputIndex()].value).onSelect((i:number)=>this.chooseOutput(i))
              }
              LifeAction({ label: '记录成果', primary: true, controlId: 'goal-outcome-add', action: () => this.addOutcome() })
            }.width('100%').alignItems(HorizontalAlign.Start).padding(14)
          }
          LifePanel({ heading: '成果事件' }) {
            if (!this.facts().length) LifeHint({ label: '还没有成果记录。' })
            ForEach(this.facts(), (f: WantFact) => {
              Column({ space: 6 }) {
                LifeHint({ label: `${f.voided ? '已撤销 · ' : ''}+${f.amount} ${f.unit} · ${dateKey(f.at)} · ${f.objectId === this.goalId ? '目标记录' : '关联来源'}` })
                if (!f.voided) {
                  if (this.undoId === f.id) {
                    LifeHint({ label: '撤销的是同一条成果记录，也会影响引用它的统计。' })
                    Row({ space: 8 }) {
                      LifeAction({ label: '确认撤销', controlId: 'goal-outcome-confirm', action: () => this.undo(f) })
                      LifeAction({ label: '取消', action: () => { this.undoId = ''; } })
                    }.padding({ left: 14, bottom: 10 })
                  } else LifeAction({ label: '撤销这次', action: () => { this.undoId = f.id; } }).margin({ left: 14, bottom: 10 })
                }
              }.width('100%').alignItems(HorizontalAlign.Start)
            }, (f: WantFact): string => f.id + ':' + String(f.voided))
          }
        }
      } else LifeHint({ label: '没有找到这个目标。' })
    }.width('100%')
  }
}
