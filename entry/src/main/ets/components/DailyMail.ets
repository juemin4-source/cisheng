import { LifeBook, LifeOpen, dateKey, freshBook } from '../model/Journal';
import { hasDiaryContent, mailView } from '../model/Mail';
import { DiaryBlock, DiaryContent, DiaryPage, DiarySection } from '../model/MailTypes';
import { LifeAction, LifeHint, LifeLine, LifePanel } from './Paper';
import { LifeEnvelopeBanner } from './NativeMail';
import { LifeDesignPreferences, defaultDesignPreferences, designSize, designTone } from '../model/DesignPreferences';
import { DiaryPaper, DiaryPaperPrompt } from './DiaryPaper';
import { DiaryReadBlock, diaryMood } from './DiaryBlocks';

export function diarySummary(content: DiaryContent): string {
  for (const section of content.sections) {
    for (const block of section.blocks) {
      if (block.kind === 'text' && block.text?.trim()) return block.text.trim();
      if (block.kind === 'image') return block.caption?.trim() || '一张照片';
      if (block.kind === 'ref') return block.caption?.trim() || block.sources?.[0]?.title || '一段生活素材';
    }
  }
  return content.extraAnswer.trim() || content.recipient.trim() || diaryMood(content.mood);
}

@Component
export struct LifeDailyDoor {
  @Prop journal: LifeBook = freshBook();
  open: LifeOpen = () => {};
  @State pickedDay: Date = new Date();
  @State dateFeedback: string = '';
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  private today(): DiaryPage | undefined {
    const v = mailView(this.journal, Date.now(), '');
    return v.pages.find((p: DiaryPage): boolean => p.day === v.today && !p.specialty);
  }
  private openDay(day: Date): void {
    const key = dateKey(day.getTime());
    if (key > dateKey(Date.now())) { this.dateFeedback = '还没到这一天，不能提前补记。'; return; }
    this.dateFeedback = '';
    this.open('diaryDay', key);
  }
  private todayAction(): string {
    const p = this.today();
    return p?.saved ? '查看今天的日记' : p && hasDiaryContent(p.draft) ? '继续写今天的信' : p?.invited ? '拆开今天的信' : '写今天的日记';
  }
  private formatName(): string {
    const v = mailView(this.journal, Date.now(), '');
    const today = this.today();
    if (today && (today.saved || today.keepTemplate || hasDiaryContent(today.draft))) return today.template.name;
    return v.templates.find(t => t.id === v.prefs.template)?.name ?? '';
  }
  private caption(): string {
    const v = mailView(this.journal, Date.now(), '');
    const saved = this.today()?.saved;
    return v.today + ' · ' + (saved ? '已保存' : v.sources.length ? v.sources.length + ' 条生活素材' : '一天只留一张主信纸');
  }
  build() {
    Column({ space: 14 }) {
      LifeEnvelopeBanner({ heading: '今天的信纸', caption: this.caption(), primaryLabel: this.todayAction(), sealed:this.todayAction()==='拆开今天的信', action: () => this.openDay(new Date()) })
      if (this.today()?.pending) {
        LifeLine({ icon: 'note', label: '继续未保存的修改', detail: '已保存的版本不会被草稿覆盖', action: () => this.open('diaryEdit', this.today()?.id ?? '') })
      }
      LifePanel({ heading: '往日信纸' }) {
        DiaryHistory({ journal: this.journal, open: this.open, recent: true })
        LifeLine({ icon: 'calendar', label: '查看全部日记', action: () => this.open('diaryHistory','') })
        Column({ space: 6 }) {
          Text('按日期查找 / 补记').fontSize(13).fontColor(designTone(this.designPrefs.tone).muted).width('100%')
          Row({ space: 8 }) {
            CalendarPicker({ selected: this.pickedDay }).onChange((day: Date) => { this.pickedDay = day; this.dateFeedback = ''; })
              .layoutWeight(1).accessibilityText('按日期查找或补记')
            LifeAction({ label: '打开信纸', action: () => this.openDay(this.pickedDay) })
          }.width('100%')
          if (this.dateFeedback) LifeHint({ label: this.dateFeedback })
        }.width('100%').padding(16)
      }
      LifePanel({ heading: '专项日记' }) {
        LifeLine({ icon: 'plus', label: '写一篇专项日记', detail: '梦境、旅行、创作、学习、育儿', action: () => this.open('diarySpecial', dateKey(this.pickedDay.getTime())) })
        DiaryHistory({ journal: this.journal, open: this.open, specialty: true, recent: true })
        LifeLine({ icon: 'mail', label: '全部专项日记', action: () => this.open('diaryHistory','special') })
      }
      LifePanel({ heading: '信箱工具' }) {
        LifeLine({ icon: 'note', label: '生活底稿', detail: '回看当天能写进信纸的素材', action: () => this.open('diaryMaterial', dateKey(this.pickedDay.getTime())) })
        LifeLine({ icon: 'mail', label: '更换格式', detail: this.formatName(), action: () => this.open('diaryFormats','') })
        LifeLine({ icon: 'settings', label: '信箱设置', action: () => this.open('diarySettings','') })
      }
    }.width('100%')
  }
}

@Component
export struct DiaryHistory {
  @Prop journal: LifeBook = freshBook();
  @Prop specialty: boolean = false;
  @Prop recent: boolean = false;
  open: LifeOpen = () => {};
  @State limit: number = 30;
  private entries(): DiaryPage[] {
    const v = mailView(this.journal, Date.now(), '');
    return v.pages.filter((p: DiaryPage): boolean => !!p.specialty === this.specialty && (this.specialty || !this.recent || p.day !== v.today) &&
      (!!p.saved || hasDiaryContent(p.draft))).sort((a: DiaryPage, b: DiaryPage): number => b.day.localeCompare(a.day) || b.id.localeCompare(a.id));
  }
  private label(p: DiaryPage): string {
    return (p.specialty ? p.template.name + ' · ' : '') + p.day + (p.pending ? ' · 有新草稿' : p.saved ? '' : ' · 草稿');
  }
  build() {
    Column() {
      if (!this.entries().length) LifeHint({ label: this.specialty ? '还没有写过专项日记。' : '还没有往日信纸。' })
      ForEach(this.entries().slice(0, this.recent ? 3 : this.limit), (p: DiaryPage) => {
        LifeLine({ icon: 'mail', label: this.label(p), detail: diarySummary(p.saved ?? p.draft),
          action: () => this.open(p.saved ? 'diaryRead' : 'diaryEdit', p.id) })
      }, (p: DiaryPage): string => p.id)
      if (!this.recent && this.entries().length > this.limit) LifeAction({ label: '再看一些', action: () => { this.limit += 30; } })
    }.width('100%')
  }
}

@Component
export struct LifeDiaryLetter {
  @Prop journal: LifeBook = freshBook();
  pageId: string = '';
  open: LifeOpen = () => {};
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  private page(): DiaryPage | undefined { return mailView(this.journal, Date.now(), '').pages.find(p => p.id === this.pageId); }
  private sections(): DiarySection[] {
    return (this.page()?.saved?.sections ?? []).filter(s => s.blocks.some(b => b.kind !== 'text' || !!b.text?.trim()));
  }
  build() {
    Column({ space: 14 }) {
      if (this.page()?.saved) {
        Text((this.page()?.day ?? '') + ' · ' + (this.page()?.template.name ?? '')).fontSize(designSize(this.designPrefs.size).caption)
          .fontColor(designTone(this.designPrefs.tone).muted).width('100%').padding({left:4,right:4,top:8})
        DiaryPaper({controlId:'diary-read-paper'}) {
          if (this.page()?.saved?.recipient) DiaryPaperPrompt({label:'写给：' + this.page()?.saved?.recipient})
          if (this.page()?.saved?.mood) DiaryPaperPrompt({label:'心情 · ' + diaryMood(this.page()?.saved?.mood ?? 0)})
          ForEach(this.sections(), (s: DiarySection) => {
            Column({space:8}) {
              if (s.title) DiaryPaperPrompt({label:s.title})
              ForEach(s.blocks, (b: DiaryBlock) => {
                DiaryReadBlock({ block: b, journal: this.journal, open: this.open })
              }, (b: DiaryBlock): string => b.id)
            }.width('100%').alignItems(HorizontalAlign.Start).padding({top:6,bottom:6})
          }, (s: DiarySection): string => s.id)
          if (this.page()?.saved?.extraAnswer.trim()) {
            Column({space:8}) {
              DiaryPaperPrompt({label:this.page()?.saved?.extra?.question ?? '额外话题'})
              DiaryReadBlock({ block: { id: 'extra', kind: 'text', text: this.page()?.saved?.extraAnswer ?? '' } })
            }.width('100%').alignItems(HorizontalAlign.Start).padding({top:14})
              .border({width:{top:0.5},color:designTone(this.designPrefs.tone).line})
          }
        }
        if (this.page()?.pending) LifeHint({ label: '这是已保存的版本。上次暂存的修改仍留在草稿中。' })
        LifeAction({ label: this.page()?.pending ? '继续未保存的修改' : '继续编辑', action: () => this.open('diaryEdit', this.pageId) })
        LifeAction({label:'查看当天底稿',controlId:'diary-read-draft-material',action:() => this.open('diaryReviewMaterial',this.page()?.day ?? '')})
      } else LifeHint({ label: '这张信纸还没有已保存的版本。' })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}
