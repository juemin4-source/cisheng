import { LifeAnswer, LifeBook, LifeOpen, dateKey, freshBook } from '../model/Journal';
import { LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { futureCalendarEstimates, futureState, futureTopics } from '../model/Future';
import { FutureCalendarEstimate, FutureObservation, FutureTopic } from '../model/FutureTypes';
import { LifeAction, LifeHint, LifeLine, LifePanel, INK, MUTED } from './Paper';
import { LifeFormError, LifeFormField, LifeSectionTitle } from './WorkPages';

@Component
export struct FutureManagePage {
  @Prop journal: LifeBook = freshBook(); open: LifeOpen = () => {};
  private items(archived: boolean): FutureTopic[] {
    const state = futureState(this.journal);
    return futureTopics(this.journal).filter((t: FutureTopic): boolean => {
      const o = state.observations.find((v: FutureObservation): boolean => v.topicId === t.id);
      return archived ? o?.archived === true : (t.id === 'life' || !!o) && !o?.archived;
    });
  }
  private status(id: string): string {
    const state = futureState(this.journal);
    if (state.mainId === id) return '当前主图景';
    const o = state.observations.find((v: FutureObservation): boolean => v.topicId === id);
    return o?.archived ? '已从首页收起' : o?.pinned ? '已置顶' : '';
  }
  @Builder private group(label: string, archived: boolean) {
    LifePanel({ heading: label }) {
      if (!this.items(archived).length) LifeHint({ label: '这里暂时没有观察。' })
      ForEach(this.items(archived), (t: FutureTopic) => {
        LifeLine({ label: t.title, detail: this.status(t.id), icon: 'star', controlId: 'future-manage-' + t.id,
          action: () => this.open('futureManageOne', t.id) })
      }, (t: FutureTopic): string => t.id)
    }
  }
  build() {
    Column({ space: 14 }) {
      LifeHint({ label: '置顶只改变首页顺序。收起后，回答和真实记录都保留。' })
      this.group('我的观察', false)
      this.group('已收起', true)
      Flex({ wrap: FlexWrap.Wrap }) {
        LifeAction({ label: '浏览全部主题', action: () => this.open('futureCatalog', '') }).margin({ right: 8, bottom: 8 })
        LifeAction({ label: '添加自己的观察', action: () => this.open('futureCustom', '') }).margin({ right: 8, bottom: 8 })
        LifeAction({ label: '生活观察邀请', action: () => this.open('futureInviteBudget', '') })
      }.width('100%')
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

const CUSTOM_MODE_LABELS: string[] = ['累计数量', '有名称的经历', '按名称去重', '相聚 / 次数与天数', '时长 / 小时', '文字想法'];
const CUSTOM_MODES: string[] = ['count', 'named', 'unique', 'meeting', 'time', 'open'];

@Component
export struct FutureCustomPage {
  dispatch: LifeDispatch = unavailableLife; created: (id: string) => void = () => {};
  @State nameText: string = ''; @State unitText: string = ''; @State questionText: string = '';
  @State modeIndex: number = 0; @State errorText: string = '';
  private needsUnit(): boolean { return this.modeIndex < 4; }
  private save(): void {
    if (!this.nameText.trim() || (this.needsUnit() && !this.unitText.trim())) {
      this.errorText = !this.nameText.trim() ? '请填写观察名称。' : '请填写计量单位。'; return;
    }
    const reply = this.dispatch({ op: 'create_observation', title: this.nameText, mode: CUSTOM_MODES[this.modeIndex],
      itemKind: this.needsUnit() ? this.unitText : '', text: this.questionText });
    if (reply.code === 'OK' && reply.entityId) this.created(reply.entityId);
    else this.errorText = '没有添加成功，请检查表单或稍后再试。';
  }
  build() {
    Column({ space: 14 }) {
      LifeHint({ label: '给在意的小事留个入口。可以数次数、记时长，也可以只写文字。' })
      LifePanel() {
        Column({ space: 14 }) {
          LifeFormField({ caption: '观察名称', contentText: this.nameText, example: '例如：去看海', fieldId: 'future-custom-title',
            changeText: (value: string) => { this.nameText = value; } })
          Text('如何记录').fontSize(13).fontColor(INK)
          Select(CUSTOM_MODE_LABELS.map((label: string): SelectOption => ({ value: label })))
            .selected(this.modeIndex).value(CUSTOM_MODE_LABELS[this.modeIndex]).id('future-custom-mode')
            .onSelect((index: number) => { this.modeIndex = index; })
          if (this.needsUnit()) {
            LifeFormField({ caption: '计量单位', contentText: this.unitText, example: '例如：次、本、公里', limit: 12, fieldId: 'future-custom-unit',
              changeText: (value: string) => { this.unitText = value; } })
          }
          LifeFormField({ caption: '想问自己的问题（选填）', contentText: this.questionText, limit: 160,
            changeText: (value: string) => { this.questionText = value; } })
        }.padding(16).width('100%').alignItems(HorizontalAlign.Start)
      }
      LifeFormError({ message: this.errorText })
      LifeAction({ label: '添加观察', controlId: 'future-custom-save', primary: true, action: () => this.save() })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct FutureCalendarPage {
  @Prop journal: LifeBook = freshBook(); open: LifeOpen = () => {}; begin: (id: string) => void = () => {};
  private days(): FutureCalendarEstimate[] { return futureCalendarEstimates(futureState(this.journal), Date.now()); }
  private method(day: string): string {
    if (day === '夏天') return '每年以 6 月 1 日计';
    if (day === '元旦') return '每年以 1 月 1 日计';
    if (day === '生日') return '按出生日期的月、日计算';
    return '每周按当天计一次';
  }
  build() {
    Column({ space: 14 }) {
      LifeHint({ label: '以今天为起点，数到你在「我的人生」设想的终点（不含终点当天）。' })
      if (!this.days().length) {
        LifeHint({ label: '先写下人生设想，不会根据旧问卷年龄推断出生日期。' })
        LifeAction({ label: '去回答「我的人生」', primary: true, action: () => this.open('futureTopic', 'life') })
      } else {
        LifePanel({ heading: '设想的终点 · ' + (this.days()[0]?.endDay ?? '') }) {
          ForEach(this.days(), (item: FutureCalendarEstimate) => {
            Row({ space: 12 }) {
              Column({ space: 4 }) {
                Text(item.calendar).fontSize(16).fontColor(INK)
                Text(this.method(item.calendar)).fontSize(12).fontColor(MUTED)
              }.layoutWeight(1).alignItems(HorizontalAlign.Start)
              Text(String(item.value ?? 0).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' 次').fontFamily('serif').fontSize(24).fontColor(INK)
            }.width('100%').padding({ left: 16, right: 16, top: 10, bottom: 10 })
          }, (item: FutureCalendarEstimate): string => item.calendar + ':' + String(item.value))
        }
        LifeAction({ label: '记下我期待的日子', primary: true, action: () => this.begin('seasons') })
      }
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct FutureSurveyIntro {
  begin: () => void = () => {};
  build() {
    Column({ space: 14 }) {
      LifeSectionTitle({ label: '偶尔问问自己' })
      LifeHint({ label: '六个可选问题。可以跳过，也可以随时退出；已确认保存的回答会留在各个观察里。' })
      LifePanel() {
        LifeHint({ label: '人生、相遇、阅读、创作、现在的阶段、对未来的想法。' })
      }
      LifeAction({ label: '开始可选问卷', controlId: 'future-survey-start', primary: true, action: this.begin })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct FutureLegacyHistoryPage {
  @Prop journal: LifeBook = freshBook(); open: LifeOpen = () => {};
  build() {
    Column({ space: 14 }) {
      LifeHint({ label: '这些是旧版留下的设想，不用于推算出生日期，也不覆盖当前回答。' })
      LifePanel({ heading: '旧版设想 · 只读存档' }) {
        if (!this.journal.answers.length) LifeHint({ label: '没有旧版记录。' })
        ForEach(this.journal.answers.slice().reverse(), (a: LifeAnswer) => {
          LifeLine({ label: dateKey(a.at), detail: '人生 · 相聚 · 阅读', icon: 'calendar', action: () => this.open('legacyAnswer', a.id) })
        }, (a: LifeAnswer): string => a.id)
      }
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}
