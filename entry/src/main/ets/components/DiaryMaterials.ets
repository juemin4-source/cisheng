import { LengthMetrics } from '@kit.ArkUI';
import { LifeBook, LifeOpen, duration, freshBook, stamp } from '../model/Journal';
import { mailView } from '../model/Mail';
import { LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { DiarySection, MailSource } from '../model/MailTypes';
import { LifeAction, LifeHint, LifeLine, LifePanel } from './Paper';
import { sourceLabel, DiarySourceDetail } from './DiaryBlocks';

export interface MaterialGroup { id: string; items: MailSource[]; marked: boolean }
export function groupDiarySources(items: MailSource[], marked: string[]): MaterialGroup[] {
  const grouped: MaterialGroup[] = [];
  for (const item of items) {
    const id = item.group ? item.kind + ':' + item.group : item.id;
    let row = grouped.find(g => g.id === id);
    if (!row) { row = { id: id, marked: false, items: [] }; grouped.push(row); }
    row.items.push(item); row.marked = row.marked || marked.includes(item.id);
  }
  return grouped.sort((a: MaterialGroup,b: MaterialGroup): number => Number(b.marked) - Number(a.marked));
}

export interface DiaryPickerMemory { selected: string[]; expanded: string[]; filter: string; limit: number; detail: string; listOffset: number }

@Component
export struct DiaryMaterialPicker {
  @Prop journal: LifeBook = freshBook();
  day: string = '';
  @Prop picking: boolean = false;
  @Prop target: string = '';
  @Prop insertionLabel: string = '';
  @Prop readOnly: boolean = false;
  @Prop showSummary: boolean = false;
  @Prop sections: DiarySection[] = [];
  @Prop sectionId: string = '';
  setSection: (id: string) => void = () => {};
  preset: MailSource[] = [];
  open: LifeOpen = () => {};
  dispatch: LifeDispatch = unavailableLife;
  openOriginal: (page: string, id: string, memory: DiaryPickerMemory) => void = () => {};
  saveBack: (back: () => boolean) => void = () => {};
  readOffset: () => number = () => 0;
  scrollTo: (offset: number) => void = () => {};
  resume: DiaryPickerMemory | undefined = undefined;
  close: () => void = () => {};
  insert: (sources: MailSource[]) => void = () => {};
  @State private selected: string[] = [];
  @State private expanded: string[] = [];
  @State private filter: string = 'all';
  @State private limit: number = 24;
  @State private detail: string = '';
  @State private warning: string = '';
  private listOffset: number = 0;
  aboutToAppear(): void {
    this.selected = this.resume?.selected ?? this.preset.map(s => s.id);
    this.expanded = this.resume?.expanded ?? [];
    this.filter = this.resume?.filter ?? 'all';
    this.limit = this.resume?.limit ?? 24;
    this.detail = this.resume?.detail ?? '';
    this.listOffset = this.resume?.listOffset ?? 0;
    this.saveBack(() => this.closeDetail());
    if(!this.picking && this.resume) this.scrollTo(this.detail?0:this.listOffset);
  }
  aboutToDisappear(): void { this.saveBack(() => false); }
  private show(id: string): void {
    this.listOffset = this.readOffset(); this.detail = id; this.scrollTo(0);
  }
  private closeDetail(): boolean {
    if (!this.detail) return false;
    this.detail = ''; this.scrollTo(this.listOffset); return true;
  }
  private original = (page: string, id: string): void => {
    this.openOriginal(page,id,{ selected: this.selected.slice(), expanded: this.expanded.slice(), filter: this.filter,
      limit: this.limit, detail: this.detail, listOffset: this.detail ? this.listOffset : this.readOffset() });
  };
  private confirm(): void {
    const current = this.picked();
    if (current.length !== this.selected.length) {
      this.warning = '部分已选素材不再可用，已撤掉这些勾选。请核对剩余项后再插入。';
      this.selected = current.map(s => s.id); return;
    }
    if (current.length) this.insert(current);
  }
  private summary(): string {
    const items=this.candidates(), v=mailView(this.journal,Date.now(),this.day);
    return items.length + ' 条 · ' + items.filter(s=>v.marked.includes(s.id)).length + ' 条已标记 · 时迹 ' +
      duration(items.filter(s=>s.kind==='trace').reduce((n:number,s:MailSource):number=>n+s.value,0));
  }
  private candidates(): MailSource[] {
    const v = mailView(this.journal,Date.now(),this.day);
    return v.sources.filter(s => s.day === this.day);
  }
  private rows(): MaterialGroup[] {
    const v = mailView(this.journal,Date.now(),this.day);
    const items = this.candidates().filter(s => this.filter === 'all' || (this.filter === 'marked' ? v.marked.includes(s.id) : s.kind === this.filter));
    if (this.filter === 'timeline') return this.candidates().map((s: MailSource): MaterialGroup => ({id:s.id,items:[s],marked:v.marked.includes(s.id)}));
    return groupDiarySources(items,v.marked);
  }
  private picked(): MailSource[] { return groupDiarySources(this.candidates().filter(s => this.selected.includes(s.id)), mailView(this.journal, Date.now(), this.day).marked).flatMap(g => g.items); }
  private toggle(items: MailSource[]): void {
    const ids = items.map(s => s.id);
    this.selected = items.every(s => this.selected.includes(s.id)) ? this.selected.filter(s => !ids.includes(s)) : Array.from(new Set(this.selected.concat(ids)));
  }
  private caption(row: MaterialGroup): string {
    const s = row.items[0];
    if (s.kind === 'trace') return '已确认时迹 · ' + duration(row.items.reduce((n: number,x: MailSource): number => n+x.value,0)) + ' · ' + row.items.length + ' 次';
    if (s.kind === 'count') return '合计 ' + row.items.reduce((n: number,x: MailSource): number => n+x.value,0) + ' ' + s.unit + ' · ' + row.items.length + ' 条';
    return sourceLabel(s.kind) + ' · ' + s.room + ' · ' + stamp(s.at);
  }
  @Builder tab(id: string, name: string) {
    LifeAction({ label: name, primary: this.filter === id, action: () => { this.filter = id; this.limit = 24; } })
  }
  @Builder list() {
    Column({ space: 10 }) {
      LifePanel({ heading: this.picking ? '选择素材' : '生活底稿 · ' + this.day }) {
        LifeHint({ label: this.picking ? this.day + ' · 写入「' + this.target + '」 · ' + this.insertionLabel : '只显示已授权的当天聊天素材；不会自动写入日记。' })
        if (this.showSummary || !this.picking) LifeHint({ label: this.summary() })
        if (!this.picking && !this.readOnly) LifeLine({ label: '来源授权', action: () => this.original('diarySources','') })
      }
      if (this.picking) {
        if (this.sections.length > 1) {
          Select(this.sections.map((s: DiarySection): SelectOption => ({value:s.title || '自由书写'})))
            .value(this.target).selected(this.sections.findIndex(s=>s.id===this.sectionId)).accessibilityText('选择写入栏目')
            .onSelect((i: number) => { if (this.sections[i]) this.setSection(this.sections[i].id); })
        }
        Row({ space: 6 }) {
          LifeAction({ label: '取消选择', action: this.close })
          LifeAction({ label: '插入素材（' + this.picked().length + '）', controlId: 'diary-confirm-material', primary: true,
            inactive: !this.selected.length, action: () => this.confirm() })
        }.width('100%')
      }
      if (this.warning) LifeHint({ label: this.warning })
      Flex({ wrap: FlexWrap.Wrap, space: { main: LengthMetrics.vp(4), cross: LengthMetrics.vp(4) } }) {
        this.tab('all','全部')
        this.tab('marked','已标记')
        this.tab('text','文字')
        this.tab('trace','时迹')
        this.tab('count','计数')
        if (this.candidates().some(s=>s.kind==='photo')) this.tab('photo','照片')
        if (!this.picking || this.showSummary) this.tab('timeline','原始时间线')
      }.width('100%')
      if (!this.rows().length) LifeHint({ label: mailView(this.journal,Date.now(),this.day).prefs.material ? '这一天没有符合条件的素材。' : '日记素材已关闭，可在「来源授权」中设置。' })
      ForEach(this.rows().slice(0,this.limit), (row: MaterialGroup) => {
        LifePanel({ heading: (row.marked ? '已标记 · ' : '') + (row.items[0].title || sourceLabel(row.items[0].kind)) }) {
          LifeHint({ label: this.caption(row) })
          if (row.items[0].kind === 'text') LifeHint({ label: row.items[0].text })
          Row({ space: 5 }) {
            if (this.picking) LifeAction({ label: row.items.every(s => this.selected.includes(s.id)) ? '取消勾选' : row.items.length > 1 ? '选择整组' : '选择此条',
              controlId: 'diary-material-' + row.items[0].id, primary: row.items.every(s => this.selected.includes(s.id)), action: () => this.toggle(row.items) })
            else if (!this.readOnly) LifeAction({ label: '写入日记', primary: true, action: () => this.insert(row.items) })
            if (row.items.length > 1) LifeAction({ label: this.expanded.includes(row.id) ? '收起明细' : '展开明细', action: () => {
              this.expanded = this.expanded.includes(row.id) ? this.expanded.filter(i => i !== row.id) : this.expanded.concat([row.id]);
            } })
            else LifeAction({ label: '查看来源', controlId:'diary-peek-' + row.items[0].id, action: () => this.show(row.items[0].id) })
          }.padding(10)
          if (this.expanded.includes(row.id)) {
            ForEach(row.items, (s: MailSource) => {
              LifeLine({ label: s.text, detail: stamp(s.at) + ' · ' + s.room, action: () => this.show(s.id) })
              if (this.picking) LifeAction({ label: this.selected.includes(s.id)?'取消此条':'选此条', action: () => this.toggle([s]) })
            }, (s: MailSource): string => s.id)
          }
        }
      }, (row: MaterialGroup): string => this.filter + ':' + row.id)
      if (this.rows().length > this.limit) LifeAction({ label: '显示更多素材', action: () => { this.limit += 24; } })
    }.width('100%')
  }
  build() {
    if (this.detail) {
      Column({space:10}) {
        LifeAction({label:'返回素材选择',controlId:'diary-peek-back',action:() => { this.closeDetail(); }})
        DiarySourceDetail({journal:this.journal,sourceId:this.detail,dispatch:this.dispatch,open:this.original})
      }.width('100%').alignItems(HorizontalAlign.Start)
    } else this.list()
  }
}
