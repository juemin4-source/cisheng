import { LifeBook, LifeDrawer, LifeNote, LifeOpen, LifeRoom, dateKey, diaryDayAt, freshBook, two } from '../model/Journal';
import { LifeCommand, LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { ChatCounter } from '../model/ChatTypes';
import { chatState } from '../model/Chat';
import { FutureBinding, FutureBindingHistory, FutureFactTotals, FutureFactView, FutureInviteRule, FutureObservation, FutureSource, FutureTopic } from '../model/FutureTypes';
import { canRecordFuture, compatibleFutureCounter, distinctFutureFacts, futureBinding, futureFacts, futureFactTotals,
  futureScope, futureScopedFacts, futureSourceRecordable, futureState, futureTopics, usableFutureRoom } from '../model/Future';
import { LifeAction, LifeHint, LifeLine, LifePanel, INK, OLIVE } from './Paper';
import { LifeChoiceBar, LifeFormError, LifeFormField, LifeSectionTitle } from './WorkPages';

const NEW_ROOM = '|new';
interface ObservationChoice { id: string; label: string }
function roomTitle(book: LifeBook, id: string): string { return book.rooms.find((r: LifeRoom): boolean => r.id === id)?.title ?? '原聊天'; }
function topicById(book: LifeBook, id: string): FutureTopic | undefined { return futureTopics(book).find((t: FutureTopic): boolean => t.id === id); }
function roomChoices(book: LifeBook): ObservationChoice[] {
  return book.rooms.filter((r: LifeRoom): boolean => usableFutureRoom(book,r.id)).map((r: LifeRoom): ObservationChoice => ({ id: r.id, label: r.title }));
}
function timeAt(at: number): string { const d = new Date(at); return two(d.getHours()) + ':' + two(d.getMinutes()); }
export function futureToolsForRoom(book: LifeBook, room: string): FutureTopic[] {
  return futureTopics(book).filter((topic: FutureTopic): boolean => {
    const state = futureState(book), source = futureBinding(state,topic.id);
    return !!source && source.roomId === room && futureSourceRecordable(book,source) &&
      !state.observations.some((o: FutureObservation): boolean => o.topicId === topic.id && o.archived);
  });
}

export function futureFactKeyForNote(book: LifeBook, note: LifeNote): string {
  if (note.kind !== 'count' || !note.factId) return '';
  const fact = book.chat?.facts.find(f => f.id === note.factId);
  if (!fact) return '';
  const sources = futureState(book).sources.filter((s: FutureSource): boolean => s.counterId === fact.counterId);
  const source = sources.find((s: FutureSource): boolean => s.roomId === note.room) ?? sources[0];
  return source ? source.id + '|' + fact.id : '';
}

@Component
struct ObservationSelect {
  @Prop caption: string = ''; @Prop choices: ObservationChoice[] = []; @Prop selectedId: string = ''; @Prop controlId: string = '';
  pick: (id: string) => void = () => {};
  private selectedIndex(): number { return this.choices.findIndex((c: ObservationChoice): boolean => c.id === this.selectedId); }
  private options(): SelectOption[] { return this.choices.map((c: ObservationChoice): SelectOption => ({ value: c.label })); }
  build() {
    Column({ space: 6 }) {
      Text(this.caption).fontSize(13).fontColor(INK)
      if (this.choices.length) {
        Select(this.options()).selected(this.selectedIndex()).value(this.choices[this.selectedIndex()]?.label ?? '请选择')
          .id(this.controlId).onSelect((i: number) => { if (this.choices[i]) this.pick(this.choices[i].id); })
      } else LifeHint({ label: '当前没有可选项。' })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct FutureSourcesPage {
  @Prop journal: LifeBook = freshBook(); topicId: string = ''; open: LifeOpen = () => {}; dispatch: LifeDispatch = unavailableLife;
  @State confirmUnbind: boolean = false; @State errorText: string = '';
  private topic(): FutureTopic | undefined { return topicById(this.journal,this.topicId); }
  private source(): FutureSource | undefined { return futureBinding(futureState(this.journal),this.topicId); }
  private scope(): string[] { return futureScope(futureState(this.journal),this.topicId); }
  private versions(): FutureBinding[] { return (futureState(this.journal).bindings.find(b => b.topicId === this.topicId)?.versions ?? []).slice().reverse(); }
  private historyFacts(): FutureFactView[] {
    const ids = this.scope(), versions = this.versions();
    const sources = futureState(this.journal).sources.filter((s: FutureSource): boolean => versions.some((v: FutureBinding): boolean => v.sourceId === s.id));
    const all = futureFacts(this.journal,sources);
    // A tool can be used through two chats. Prefer its in-scope projection for the same fact.
    const older = all.filter((f: FutureFactView): boolean => !ids.includes(f.sourceId));
    const current = all.filter((f: FutureFactView): boolean => ids.includes(f.sourceId));
    return distinctFutureFacts(older.concat(current)).sort((a: FutureFactView,b: FutureFactView): number => b.at-a.at);
  }
  private total(): string {
    const sum = futureFactTotals(this.topic()?.mode ?? '',futureScopedFacts(this.journal,this.topicId));
    return `${Number(sum.value.toFixed(2))} ${this.topic()?.unit ?? ''} · ${sum.count} 条真实记录` + (sum.days === undefined ? '' : ` · 相处 ${sum.days} 天`);
  }
  private sourceLabel(id: string): string {
    const source = futureState(this.journal).sources.find((s: FutureSource): boolean => s.id === id);
    return source ? source.title + ' · ' + roomTitle(this.journal,source.roomId) : '解除关联';
  }
  private unbind(): void {
    const reply = this.dispatch({ op: 'unbind_observation_source', targetId: this.topicId });
    this.errorText = reply.code === 'OK' ? '' : '未能解除关联。'; this.confirmUnbind = false;
  }
  build() {
    Column({ space: 12 }) {
      if (this.topic() && canRecordFuture(this.topic()!)) {
        LifeSectionTitle({ label: this.topic()!.title })
        LifePanel({ heading: '聊天记录工具' }) {
          if (this.source()) {
            LifeHint({ label: this.sourceLabel(this.source()!.id) })
            if (usableFutureRoom(this.journal,this.source()!.roomId)) LifeLine({ label: '打开来源聊天', icon: 'chat', action: () => this.open('room',this.source()!.roomId) })
            if (futureSourceRecordable(this.journal,this.source()!)) LifeLine({ label: '记一笔', detail: '通过同一个工具记录', icon: 'note', controlId: 'future-source-record', action: () => this.open('futureRecord',this.topicId) })
            else LifeHint({ label: '来源已不可用。可以更换关联，历史仍保留。' })
            LifeLine({ label: '更换记录工具', icon: 'drawers', controlId: 'future-source-bind', action: () => this.open('futureBind',this.topicId) })
            if (this.confirmUnbind) {
              LifeHint({ label: '解除后暂停从该来源统计，不删除聊天、记录工具或历史。' })
              Row({ space: 8 }) {
                LifeAction({ label: '确认解除', controlId: 'future-unbind-confirm', action: () => this.unbind() })
                LifeAction({ label: '取消', action: () => { this.confirmUnbind = false; } })
              }.padding(14)
            } else LifeLine({ label: '解除关联', icon: 'link', action: () => { this.confirmUnbind = true; } })
          } else {
            LifeHint({ label: '关联以后，只统计选中的计数器或抽屉时迹，不把普通聊天文字当成记录。' })
            LifeLine({ label: '关联记录工具', icon: 'drawers', controlId: 'future-source-bind', action: () => this.open('futureBind',this.topicId) })
          }
        }
        LifeFormError({ message: this.errorText })
        if (this.scope().length) LifePanel({ heading: '当前口径 · 实际记录' }) { LifeHint({ label: this.total() }) }
        LifePanel({ heading: '真实记录' }) {
          if (!this.historyFacts().length) LifeHint({ label: '还没有记录。' })
          ForEach(this.historyFacts(), (f: FutureFactView) => {
            LifeLine({ label: f.name, detail: dateKey(f.at) + ' · ' + (f.voided ? '已撤销' : f.pending ? '待核对' : Number(f.amount.toFixed(2)) + ' ' + this.topic()!.unit) +
              (this.scope().includes(f.sourceId) ? '' : ' · 不计入当前口径'), icon: 'note', action: () => this.open('futureFact',f.sourceId + '|' + f.id) })
          }, (f: FutureFactView): string => f.id + f.sourceId + f.name + f.amount + f.at + String(f.voided) + String(f.pending) + String(this.scope().includes(f.sourceId)))
        }
        if (this.versions().length) LifePanel({ heading: '关联历史' }) {
          ForEach(this.versions(), (v: FutureBinding) => {
            LifeHint({ label: `${dateKey(v.at)} · ${this.sourceLabel(v.sourceId)}${v.sourceId ? v.merge ? ' · 合并来源' : ' · 仅用该来源' : ''}` })
          }, (v: FutureBinding,i: number): string => v.at + ':' + v.sourceId + ':' + i)
        }
      } else LifeHint({ label: '这项观察不支持关联记录工具。' })
    }.width('100%')
  }
}

@Component
export struct FutureBindPage {
  @Prop journal: LifeBook = freshBook(); topicId: string = ''; dispatch: LifeDispatch = unavailableLife; back: () => void = () => {};
  @State roomId: string = 'life'; @State roomName: string = ''; @State toolId: string = ''; @State toolName: string = '';
  @State existingMode: boolean = false; @State mergeMode: boolean = false; @State errorText: string = '';
  private topic(): FutureTopic | undefined { return topicById(this.journal,this.topicId); }
  private source(): FutureSource | undefined { return futureBinding(futureState(this.journal),this.topicId); }
  private rooms(): ObservationChoice[] { const rows = roomChoices(this.journal); rows.push({ id: NEW_ROOM, label: '新建聊天…' }); return rows; }
  private tools(): ObservationChoice[] {
    const t = this.topic(); if (!t) return [];
    if (t.mode === 'time') return this.journal.drawers.filter((d: LifeDrawer): boolean => d.id !== 'u' && !d.archived)
      .map((d: LifeDrawer): ObservationChoice => ({ id: d.id, label: d.title }));
    return chatState(this.journal).counters.filter((c: ChatCounter): boolean => compatibleFutureCounter(t,c.mode,c.unit,c.disabled,c.futureMode))
      .map((c: ChatCounter): ObservationChoice => ({ id: c.id, label: c.title + ' · ' + c.unit }));
  }
  aboutToAppear(): void {
    const source = this.source();
    this.roomId = source && usableFutureRoom(this.journal,source.roomId) ? source.roomId : this.rooms()[0]?.id ?? NEW_ROOM;
    this.toolId = source?.counterId ?? source?.drawerId ?? '';
    this.existingMode = this.tools().some((t: ObservationChoice): boolean => t.id === this.toolId);
    this.toolName = this.topic()?.title ?? '';
  }
  private save(): void {
    if (this.roomId === NEW_ROOM && !this.roomName.trim()) { this.errorText = '请填写新聊天的名称。'; return; }
    const reply = this.dispatch({ op: 'bind_observation_source', targetId: this.topicId, roomId: this.roomId === NEW_ROOM ? '' : this.roomId,
      text: this.roomId === NEW_ROOM ? this.roomName : '', title: this.existingMode ? '' : this.toolName,
      mode: this.existingMode ? 'existing' : 'new', destinationId: this.existingMode ? this.toolId : '', mergeSources: this.mergeMode });
    if (reply.code === 'OK') this.back();
    else this.errorText = reply.code === 'CONFLICT' ? '已经有同名聊天，请直接选它或换个名称。' : '检查聊天名称、记录工具和单位。';
  }
  build() {
    Column({ space: 12 }) {
      if (this.topic() && canRecordFuture(this.topic()!)) {
        LifeSectionTitle({ label: this.topic()!.title })
        ObservationSelect({ caption: '记录发到哪个聊天？', choices: this.rooms(), selectedId: this.roomId, controlId: 'future-bind-room', pick: (id: string) => { this.roomId = id; } })
        if (this.roomId === NEW_ROOM) LifeFormField({ caption: '新聊天名称', contentText: this.roomName, changeText: (v: string) => { this.roomName = v; } })
        LifeHint({ label: this.topic()!.mode === 'time' ? '记录来自所选抽屉的时迹。' : `记录来自单位为「${this.topic()!.unit}」的兼容事件计数器。` })
        LifeChoiceBar({ labels: ['新建工具','使用已有工具'], active: this.existingMode ? '使用已有工具' : '新建工具', selectChoice: (v: string) => { this.existingMode = v === '使用已有工具'; } })
        if (this.existingMode) ObservationSelect({ caption: this.topic()!.mode === 'time' ? '选择抽屉' : '选择计数器', choices: this.tools(), selectedId: this.toolId, pick: (id: string) => { this.toolId = id; } })
        else LifeFormField({ caption: this.topic()!.mode === 'time' ? '新抽屉名称' : '新计数器名称', contentText: this.toolName, limit: 60, changeText: (v: string) => { this.toolName = v; } })
        if (this.source()) {
          LifeChoiceBar({ labels: ['仅用新来源','合并原来源'], active: this.mergeMode ? '合并原来源' : '仅用新来源', selectChoice: (v: string) => { this.mergeMode = v === '合并原来源'; } })
          LifeHint({ label: '这只改变当前统计口径，不会移动、复制或删除原来的记录。' })
        }
        LifeFormError({ message: this.errorText })
        LifeAction({ label: '保存关联', primary: true, controlId: 'future-bind-save', action: () => this.save() })
      } else LifeHint({ label: '没有可绑定的观察。' })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct FutureInvitesPage {
  @Prop journal: LifeBook = freshBook(); topicId: string = ''; dispatch: LifeDispatch = unavailableLife; back: () => void = () => {}; open: LifeOpen = () => {};
  @State roomId: string = 'life'; @State allowRecord: boolean = false; @State allowRepeat: boolean = false;
  @State allowAll: boolean = false; @State daysText: string = '180'; @State errorText: string = '';
  private topic(): FutureTopic | undefined { return topicById(this.journal,this.topicId); }
  private rule(): FutureInviteRule | undefined { return futureState(this.journal).rules.find((r: FutureInviteRule): boolean => r.topicId === this.topicId); }
  private canInviteRecord(): boolean { return !!futureBinding(futureState(this.journal),this.topicId); }
  aboutToAppear(): void {
    const state = futureState(this.journal), rule = this.rule(), source = futureBinding(state,this.topicId);
    const room = rule?.roomId ?? source?.roomId ?? 'life';
    this.roomId = usableFutureRoom(this.journal,room) ? room : roomChoices(this.journal)[0]?.id ?? '';
    this.allowRecord = (rule?.record ?? false) && this.canInviteRecord(); this.allowRepeat = rule?.repeat ?? false;
    this.allowAll = state.invitations; this.daysText = String(rule?.days ?? state.defaultRepeatDays ?? 180);
  }
  private save(): void {
    const cmd: LifeCommand = this.topicId ? { op: 'set_observation_invites', targetId: this.topicId, roomId: this.roomId,
      recordInvite: this.allowRecord && this.canInviteRecord(), repeatInvite: this.allowRepeat, days: Number(this.daysText) } :
      { op: 'set_observation_invite_budget', done: this.allowAll, days: Number(this.daysText) };
    const reply = this.dispatch(cmd);
    if (reply.code === 'OK') this.back();
    else this.errorText = '请检查接收聊天和重答间隔（180–3650 天的整数）。';
  }
  build() {
    Column({ space: 12 }) {
      if (!this.topicId || this.topic()) {
        LifeSectionTitle({ label: this.topic()?.title ?? '观察邀请总开关' })
        if (this.topicId) {
          ObservationSelect({ caption: '把邀请发到', choices: roomChoices(this.journal), selectedId: this.roomId, controlId: 'future-invite-room', pick: (id: string) => { this.roomId = id; } })
          if (this.canInviteRecord()) {
            LifeHint({ label: '补记邀请 · 邀请你写下真实发生的经历' })
            LifeChoiceBar({ labels: ['关闭补记','允许补记'], active: this.allowRecord ? '允许补记' : '关闭补记', selectChoice: (v: string) => { this.allowRecord = v === '允许补记'; } })
          } else LifeHint({ label: '关联记录工具后，才可以开启补记邀请。' })
          LifeHint({ label: '重答邀请 · 邀请你回看上次的设想' })
          LifeChoiceBar({ labels: ['关闭重答','允许重答'], active: this.allowRepeat ? '允许重答' : '关闭重答', selectChoice: (v: string) => { this.allowRepeat = v === '允许重答'; } })
          if (!futureState(this.journal).invitations) LifeLine({ label: '总开关已关闭', detail: '保存这里不会自动打开总开关', icon: 'bell', standalone: true, action: () => this.open('futureInviteBudget','') })
        } else {
          LifeHint({ label: futureState(this.journal).invitations ? '总开关已开启' : '总开关已关闭' })
          LifeChoiceBar({ labels: ['关闭邀请','允许邀请'], active: this.allowAll ? '允许邀请' : '关闭邀请', selectChoice: (v: string) => { this.allowAll = v === '允许邀请'; } })
          LifeHint({ label: '总开关只允许检查，不替任何观察授权。调整默认间隔不改动已有的单项规则。' })
        }
        LifeFormField({ caption: this.topicId ? '重答间隔（天）' : '新规则默认重答间隔（天）', contentText: this.daysText, numeric: true, limit: 4, changeText: (v: string) => { this.daysText = v; } })
        LifeHint({ label: '应用在前台时检查。邀请只发到聊天，最快 7 天一条，任意 30 天最多两条；不发系统通知。' })
        LifeFormError({ message: this.errorText })
        LifeAction({ label: '保存邀请设置', primary: true, controlId: 'future-invites-save', action: () => this.save() })
      } else LifeHint({ label: '没有找到这项观察。' })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct FutureChatToolsPage {
  @Prop journal: LifeBook = freshBook(); roomId: string = ''; open: LifeOpen = () => {};
  build() {
    LifePanel({ heading: roomTitle(this.journal,this.roomId) }) {
      if (!futureToolsForRoom(this.journal,this.roomId).length) LifeHint({ label: '这段聊天还没有可用的观察记录工具。可以在未来的观察里关联。' })
      ForEach(futureToolsForRoom(this.journal,this.roomId), (t: FutureTopic) => {
        LifeLine({ label: t.title, detail: '用关联工具记一笔', icon: 'note', controlId: 'future-tool-' + t.id, action: () => this.open('futureRecord',t.id) })
      }, (t: FutureTopic): string => t.id + t.title)
    }
  }
}

@Component
export struct FutureToolsIndex {
  @Prop journal: LifeBook = freshBook(); open: LifeOpen = () => {};
  private groups(): string[] {
    const ids: string[] = [];
    for (const source of futureState(this.journal).sources) if (!ids.includes(source.roomId)) ids.push(source.roomId);
    return ids;
  }
  private sources(roomId: string): FutureSource[] {
    return futureState(this.journal).sources.filter((s: FutureSource): boolean => s.roomId === roomId);
  }
  private detail(source: FutureSource): string {
    const state = futureState(this.journal);
    const count = state.bindings.filter(b => futureBinding(state, b.topicId)?.id === source.id).length;
    return (count ? `${count} 个当前关联` : '无当前关联') + (futureSourceRecordable(this.journal, source) ? '' : ' · 原位置已不可用');
  }
  build() {
    Column({ space: 14 }) {
      LifeHint({ label: '跨聊天查看生活观察的计数与时迹工具。解绑或停用不会删除真实记录。' })
      if (!this.groups().length) LifeHint({ label: '还没有关联过记录工具。先打开一项观察，选择已有工具或新建工具。' })
      ForEach(this.groups(), (id: string) => {
        LifePanel({ heading: roomTitle(this.journal, id) }) {
          ForEach(this.sources(id), (s: FutureSource) => {
            LifeLine({ label: s.title, detail: this.detail(s), icon: s.drawerId ? 'clock' : 'count', controlId: 'future-global-source-' + s.id,
              action: () => this.open('futureToolDetail', s.id) })
          }, (s: FutureSource): string => s.id)
        }
      }, (id: string): string => id)
      LifeAction({ label: '去未来选择观察', action: () => this.open('futureCatalog', '') })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct FutureToolDetail {
  @Prop journal: LifeBook = freshBook(); sourceId: string = ''; open: LifeOpen = () => {};
  @State visibleCount: number = 30;
  private source(): FutureSource | undefined {
    return futureState(this.journal).sources.find((s: FutureSource): boolean => s.id === this.sourceId);
  }
  private facts(): FutureFactView[] {
    const source = this.source();
    return source ? futureFacts(this.journal, [source]).sort((a: FutureFactView, b: FutureFactView): number => b.at - a.at) : [];
  }
  private totals(): FutureFactTotals { return futureFactTotals(this.source()?.mode ?? '', this.facts()); }
  private topics(current: boolean): FutureTopic[] {
    const state = futureState(this.journal);
    return futureTopics(this.journal).filter((t: FutureTopic): boolean => {
      if (futureBinding(state, t.id)?.id === this.sourceId) return current;
      return !current && state.bindings.some((b: FutureBindingHistory): boolean => b.topicId === t.id &&
        b.versions.some((v: FutureBinding): boolean => v.sourceId === this.sourceId));
    });
  }
  private recorder(): string {
    if (!this.source() || !futureSourceRecordable(this.journal, this.source()!)) return '';
    const state = futureState(this.journal);
    return this.topics(true).find((t: FutureTopic): boolean => !state.observations.some((o: FutureObservation): boolean => o.topicId === t.id && o.archived))?.id ?? '';
  }
  @Builder private related(label: string, current: boolean) {
    if (this.topics(current).length) {
      LifePanel({ heading: label }) {
        ForEach(this.topics(current), (t: FutureTopic) => {
          LifeLine({ label: t.title, icon: 'star', action: () => this.open('futureTopic', t.id) })
        }, (t: FutureTopic): string => t.id)
      }
    }
  }
  build() {
    Column({ space: 14 }) {
      if (this.source()) {
        LifeSectionTitle({ label: this.source()!.title })
        LifeHint({ label: `累计 ${Number(this.totals().value.toFixed(2))} ${this.source()!.unit} · ${this.totals().count} 条真实记录` })
        if (usableFutureRoom(this.journal, this.source()!.roomId)) {
          LifeLine({ label: '打开「' + roomTitle(this.journal, this.source()!.roomId) + '」', icon: 'chat', standalone: true,
            action: () => this.open('room', this.source()!.roomId) })
        }
        if (this.recorder()) LifeAction({ label: '记一笔', primary: true, action: () => this.open('futureRecord', this.recorder()) })
        this.related('当前关联的观察', true)
        this.related('曾关联的观察', false)
        LifePanel({ heading: '真实记录' }) {
          if (!this.facts().length) LifeHint({ label: '这个工具还没有真实记录。' })
          ForEach(this.facts().slice(0, this.visibleCount), (f: FutureFactView) => {
            LifeLine({ label: f.name, detail: dateKey(f.at) + ' · ' + (f.voided ? '已撤销' : f.pending ? '待核对' : `${Number(f.amount.toFixed(2))} ${this.source()?.unit ?? ''}`),
              icon: 'note', action: () => this.open('futureFact', f.sourceId + '|' + f.id) })
          }, (f: FutureFactView): string => f.id)
        }
        if (this.facts().length > this.visibleCount) LifeAction({ label: '显示更多记录', action: () => { this.visibleCount += 30; } })
      } else LifeHint({ label: '没有找到这个记录工具。' })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct FutureRecordEditor {
  @Prop journal: LifeBook = freshBook(); routeId: string = ''; routeKind: string = '';
  dispatch: LifeDispatch = unavailableLife; back: () => void = () => {}; open: LifeOpen = () => {};
  @State dayText: string = ''; @State clockText: string = ''; @State nameText: string = ''; @State memoText: string = '';
  @State amountText: string = '1'; @State daysText: string = ''; @State errorText: string = '';
  private editing(): boolean { return this.routeKind === 'futureFactEdit'; }
  private card(): LifeNote | undefined {
    if (this.routeKind !== 'futureInviteCard') return undefined;
    return this.journal.notes.find((n: LifeNote): boolean => n.id === this.routeId && n.kind === 'future_invite' && !n.hidden);
  }
  private topic(): FutureTopic | undefined { return topicById(this.journal,this.card()?.future?.topicId ?? (this.routeKind === 'futureRecord' ? this.routeId : '')); }
  private source(): FutureSource | undefined {
    return this.editing() ? futureState(this.journal).sources.find((s: FutureSource): boolean => s.id === this.routeId.split('|')[0]) :
      futureBinding(futureState(this.journal),this.topic()?.id ?? '');
  }
  private fact(): FutureFactView | undefined {
    const source = this.source();
    return this.editing() && source ? futureFacts(this.journal,[source]).find((f: FutureFactView): boolean => f.id === this.routeId.split('|')[1]) : undefined;
  }
  private recordable(): boolean {
    const source = this.source(), card = this.card();
    if (this.editing()) return !!this.fact()?.canEdit;
    return !!source && futureSourceRecordable(this.journal,source) && (this.routeKind !== 'futureInviteCard' ||
      !!card && card.future?.sourceId === source.id && usableFutureRoom(this.journal,card.room));
  }
  private targetRoom(): string { return this.card()?.room ?? this.source()?.roomId ?? ''; }
  private mode(): string { return this.source()?.mode ?? ''; }
  aboutToAppear(): void {
    const f = this.fact(), at = f?.startAt ?? f?.at ?? (this.mode() === 'time' ? Date.now() - 3600000 : Date.now());
    this.dayText = dateKey(at); this.clockText = timeAt(at); this.nameText = f?.name ?? ''; this.memoText = f?.memo ?? '';
    this.amountText = f ? String(this.mode() === 'time' ? Number((f.amount * 60).toFixed(5)) : f.amount) : this.mode() === 'time' ? '60' : '1';
    this.daysText = f?.days === undefined ? '' : String(f.days);
  }
  private start(): void {
    const source = this.source(); if (!source?.drawerId || !this.recordable()) return;
    if (this.journal.clock) { this.errorText = '已有一段计时，先收工再开始。'; return; }
    const cmd: LifeCommand = { op: 'start_session', roomId: this.targetRoom(), drawerId: source.drawerId, title: this.nameText.trim() || source.title };
    if (this.card()) cmd.sourceId = this.card()!.id;
    const reply = this.dispatch(cmd);
    if (reply.code === 'OK') this.open('now',this.targetRoom()); else this.errorText = '计时未启动，请检查来源是否仍可用。';
  }
  private save(): void {
    const source = this.source(); if (!source || !this.recordable()) return;
    const day = this.dayText.trim();
    if (this.mode() === 'time' && (!/^([01]\d|2[0-3]):[0-5]\d$/.test(this.clockText.trim()) || !Number.isFinite(diaryDayAt(day)))) {
      this.errorText = '请检查日期和开始时间（24 小时制）。'; return;
    }
    const parts = this.clockText.trim().split(':'), start = new Date(diaryDayAt(day)); start.setHours(Number(parts[0]),Number(parts[1]),0,0);
    const fact = this.fact(), minutesMs = Math.round(Number(this.amountText) * 60000);
    // A title/memo edit must not round a real backfill down to the minute.
    const sameStart = fact?.startAt !== undefined && day === dateKey(fact.startAt) && this.clockText.trim() === timeAt(fact.startAt);
    const sameDuration = !!fact && this.amountText.trim() === String(Number((fact.amount * 60).toFixed(5)));
    const cmd: LifeCommand = { op: this.editing() ? 'edit_observation_record' : 'record_observation',
      targetId: this.editing() ? fact?.id : this.topic()?.id, sourceId: source.id,
      diaryDay: day, title: this.nameText, text: this.memoText };
    if (!this.editing()) { cmd.roomId = this.targetRoom(); if (this.card()) cmd.destinationId = this.card()!.id; }
    if (this.mode() === 'time') { cmd.openedAt = sameStart ? fact?.startAt : start.getTime(); cmd.capacity = sameDuration && fact ? Math.round(fact.amount * 3600000) : minutesMs; }
    if (this.mode() === 'count') cmd.capacity = Number(this.amountText);
    if (this.mode() === 'meeting' && this.daysText.trim()) cmd.amount = Number(this.daysText);
    const reply = this.dispatch(cmd);
    if (reply.code === 'OK') this.back();
    else this.errorText = reply.code === 'CONFLICT' ? '这条邀请已不适用，请从观察页面重新记录。' : '未保存，请检查必填项、日期和数量。补记的时段必须已经发生。';
  }
  build() {
    Column({ space: 12 }) {
      if (this.card()) LifePanel({ heading: '观察邀请' }) { LifeHint({ label: this.card()!.text }) }
      if (this.card()?.future?.kind === 'repeat' && this.topic()) {
        LifeAction({ label: '重新回答', primary: true, controlId: 'future-invite-answer', action: () => this.open('question',this.topic()!.id) })
      } else if (this.recordable()) {
        LifeSectionTitle({ label: this.topic()?.title ?? this.source()?.title ?? '' })
        if (!this.editing()) LifeHint({ label: '记录发到：' + roomTitle(this.journal,this.targetRoom()) })
        if (!this.editing() && this.mode() === 'time') LifeAction({ label: '现在开始计时', primary: true, controlId: 'future-record-start', action: () => this.start() })
        LifeFormField({ caption: this.mode() === 'named' || this.mode() === 'unique' ? '名称（必填）' : '名称（选填）', contentText: this.nameText, limit: this.mode() === 'time' && !this.editing() ? 80 : 100, fieldId: 'future-record-name', changeText: (v: string) => { this.nameText = v; } })
        LifeFormField({ caption: '发生日期（YYYY-MM-DD）', contentText: this.dayText, limit: 10, fieldId: 'future-record-day', changeText: (v: string) => { this.dayText = v; } })
        if (this.mode() === 'time') LifeFormField({ caption: '开始时间（HH:MM）', contentText: this.clockText, limit: 5, fieldId: 'future-record-clock', changeText: (v: string) => { this.clockText = v; } })
        if (this.mode() === 'count' || this.mode() === 'time') LifeFormField({ caption: this.mode() === 'time' ? '持续分钟数' : '这次的数量', contentText: this.amountText, numeric: true, fieldId: 'future-record-amount', changeText: (v: string) => { this.amountText = v; } })
        if (this.mode() === 'meeting') LifeFormField({ caption: '相处天数（选填）', contentText: this.daysText, numeric: true, changeText: (v: string) => { this.daysText = v; } })
        LifeFormField({ caption: '备注（选填）', contentText: this.memoText, multiline: true, limit: 600, changeText: (v: string) => { this.memoText = v; } })
        LifeFormError({ message: this.errorText })
        LifeAction({ label: this.editing() ? '保存修改' : '保存记录', primary: true, controlId: 'future-record-save', action: () => this.save() })
      } else LifeHint({ label: '这条记录或它的来源已不可用。' })
      if (this.card() && this.topic()) LifeLine({ label: '查看这项观察', icon: 'star', standalone: true, action: () => this.open('futureTopic',this.topic()!.id) })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct FutureFactPage {
  @Prop journal: LifeBook = freshBook(); factKey: string = ''; open: LifeOpen = () => {}; dispatch: LifeDispatch = unavailableLife;
  @State confirmUndo: boolean = false; @State errorText: string = '';
  private source(): FutureSource | undefined { return futureState(this.journal).sources.find((s: FutureSource): boolean => s.id === this.factKey.split('|')[0]); }
  private fact(): FutureFactView | undefined {
    const source = this.source(); return source ? futureFacts(this.journal,[source]).find((f: FutureFactView): boolean => f.id === this.factKey.split('|')[1]) : undefined;
  }
  private note(): LifeNote | undefined { return this.journal.notes.find((n: LifeNote): boolean => n.id === this.fact()?.noteId && !n.hidden); }
  private undo(): void {
    const reply = this.dispatch({ op: 'undo_observation_record', targetId: this.fact()?.id, sourceId: this.source()?.id });
    this.confirmUndo = false;
    this.errorText = reply.code === 'OK' ? '' : '这条记录未能撤销。';
  }
  build() {
    Column({ space: 12 }) {
      if (this.fact()) {
        LifeSectionTitle({ label: this.fact()!.name })
        LifePanel({ heading: '真实记录' }) {
          LifeHint({ label: dateKey(this.fact()!.at) + ' · ' + this.source()!.title })
          LifeHint({ label: this.fact()!.voided ? '已撤销' : this.fact()!.pending ? '待核对 · 尚未计入统计' : `${Number(this.fact()!.amount.toFixed(2))} ${this.source()!.unit}` })
          if (this.fact()!.days !== undefined) LifeHint({ label: '相处 ' + this.fact()!.days + ' 天' })
          if (this.fact()!.memo) LifeHint({ label: this.fact()!.memo })
        }
        if (this.note() && usableFutureRoom(this.journal,this.note()!.room)) LifePanel({ heading: '原聊天记录' }) {
          LifeHint({ label: this.note()!.text })
          if (this.note()!.replyText) LifeHint({ label: '回应 · ' + this.note()!.replyText })
          LifeLine({ label: '打开「' + roomTitle(this.journal,this.note()!.room) + '」', icon: 'chat', action: () => this.open('roomNote',this.note()!.id) })
        }
        if (this.source()?.drawerId && !this.fact()!.voided) LifeLine({ label: '打开原始时迹', icon: 'clock', standalone: true, action: () => this.open('trace',this.fact()!.id) })
        if (this.fact()!.canEdit && !this.fact()!.voided) LifeAction({ label: '编辑记录', action: () => this.open('futureFactEdit',this.factKey) })
        if (this.fact()!.canUndo && !this.fact()!.voided) {
          if (this.confirmUndo) {
            LifeHint({ label: '撤销会影响同一条记录的所有引用，但不会擦掉记录历史。' })
            Row({ space: 8 }) {
              LifeAction({ label: '确认撤销', controlId: 'future-fact-confirm', action: () => this.undo() })
              LifeAction({ label: '取消', action: () => { this.confirmUndo = false; } })
            }
          } else LifeAction({ label: '撤销记录', action: () => { this.confirmUndo = true; } })
        }
        LifeFormError({ message: this.errorText })
      } else LifeHint({ label: '没有找到这条记录。' })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}
