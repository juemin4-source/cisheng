import { pasteboard } from '@kit.BasicServicesKit';
import { LifeOpen } from '../model/Journal';
import { LifeDesignPreferences, defaultDesignPreferences, copyDesignPreferences, designTone, designSize, designMaterial, selectedMaterial,
  exportDesignPreferences, importDesignPreferences, DESIGN_CONFIG_MAX } from '../model/DesignPreferences';
import { LIFE_TONES, LIFE_TYPE_SIZES, LIFE_MATERIALS, LifeTone, LifeTypeSize, LifeMotionMaterial } from '../model/SettingsDesign';
import { art } from './Paper';
import { LifePhysicalTabs, LifePressTest } from './PhysicalControls';
import { lifeTapEffect } from './LifeMotion';

interface LifeSettingSection { route: string; icon: string; label: string; detail: string }
const LIFE_SETTING_SECTIONS: LifeSettingSection[] = [
  { route: 'settingsAppearance', icon: 'settingsAppearance', label: '外观与排版', detail: '色调、文字大小、界面预览' },
  { route: 'settingsMotion', icon: 'settingsMotion', label: '交互手感', detail: '物理材质与减少动态效果' },
  { route: 'settingsRecord', icon: 'settingsRecord', label: '记录与提醒', detail: '每日信箱、来信及记录偏好' },
  { route: 'settingsPrivacy', icon: 'settingsPrivacy', label: '隐私与权限', detail: '回顾可见性、授权与锁定' },
  { route: 'settingsData', icon: 'settingsData', label: '数据与设备', detail: '本地配置、备份与设备同步' },
  { route: 'settingsAbout', icon: 'settingsAbout', label: '关于此生', detail: '版本、设计原则及未来扩展' }
];
export function settingsTitle(page: string): string {
  switch (page) {
    case 'settings': return '设置';
    case 'settingsExport': return '导出配置';
    case 'settingsImport': return '导入配置';
    case 'settingsReset': return '恢复默认';
    default: return LIFE_SETTING_SECTIONS.find((section: LifeSettingSection): boolean => section.route === page)?.label ?? '设置';
  }
}

@Component
struct LifeSettingsCard {
  @Prop palette: LifeTone = LIFE_TONES[0];
  @Prop inset: number = 16;
  @BuilderParam contents: () => void;
  build() {
    Column({ space: this.inset ? 13 : 0 }) { this.contents() }.alignItems(HorizontalAlign.Start).width('100%')
      .padding(this.inset).backgroundColor(this.palette.surface).borderRadius(24).clip(true)
  }
}

@Component
struct LifeSettingsItem {
  @StorageProp('lifeSystemMotion') systemMotion: number = -1;
  @Prop label: string = '';
  @Prop detail: string = '';
  @Prop picture: string = '';
  @Prop controlId: string = '';
  @Prop planned: boolean = false;
  @Prop divided: boolean = false;
  @Prop prefs: LifeDesignPreferences = defaultDesignPreferences();
  activate: () => void = () => {};
  @Builder itemBody() {
    Row({ space: 11 }) {
      if (this.picture) {
        Image(art(this.picture)).width(40).height(40).padding(10).borderRadius(13)
          .backgroundColor(designTone(this.prefs.tone).soft).accessibilityLevel('no')
      }
      Column({ space: 4 }) {
        Text(this.label).fontSize(designSize(this.prefs.size).body + 1).fontWeight(FontWeight.Medium).fontColor(designTone(this.prefs.tone).ink)
        Text(this.detail).fontSize(designSize(this.prefs.size).caption).fontColor(designTone(this.prefs.tone).muted)
      }.layoutWeight(1).alignItems(HorizontalAlign.Start)
      if (this.planned) {
        Text('待实现').fontSize(designSize(this.prefs.size).caption).fontColor(designTone(this.prefs.tone).muted)
          .padding({ left: 8, right: 8, top: 4, bottom: 4 }).backgroundColor(designTone(this.prefs.tone).canvas).borderRadius(10)
      } else {
        Text('›').fontSize(21).fontColor(designTone(this.prefs.tone).muted).accessibilityLevel('no')
      }
    }.width('100%').constraintSize({ minHeight: 60 }).padding({ left: 14, right: 14, top: 9, bottom: 9 })
      .border({ width: { bottom: this.divided ? 0.5 : 0 }, color: designTone(this.prefs.tone).line })
  }
  build() {
    if (this.planned) {
      Column() { this.itemBody() }.width('100%')
    } else {
      Button({ type: ButtonType.Normal }) { this.itemBody() }.width('100%').padding(0)
        .backgroundColor(Color.Transparent).id(this.controlId).accessibilityText(this.label)
        .clickEffect(lifeTapEffect(this.prefs, this.systemMotion, true)).onClick(this.activate)
    }
  }
}

@Component
struct LifeMotionSlider {
  @Prop label: string = '';
  @Prop sliderId: string = '';
  @Prop @Watch('refreshValue') savedValue: number = 0;
  @Prop low: number = 0;
  @Prop high: number = 1;
  @Prop increment: number = 0.1;
  @Prop decimals: number = 1;
  @Prop suffix: string = '';
  @Prop prefs: LifeDesignPreferences = defaultDesignPreferences();
  @State private movingValue: number = 0;
  commit: (n: number) => boolean = () => false;
  aboutToAppear(): void { this.refreshValue(); }
  private refreshValue(): void { this.movingValue = this.savedValue; }
  build() {
    Column() {
      Row() {
        Text(this.label).fontSize(designSize(this.prefs.size).label).fontColor(designTone(this.prefs.tone).ink).layoutWeight(1)
        Text(this.movingValue.toFixed(this.decimals) + this.suffix).fontSize(designSize(this.prefs.size).caption)
          .fontColor(designTone(this.prefs.tone).muted)
      }.width('100%')
      Slider({ value: this.movingValue, min: this.low, max: this.high, step: this.increment, style: SliderStyle.OutSet })
        .width('100%').trackColor(designTone(this.prefs.tone).soft).selectedColor(designTone(this.prefs.tone).focus)
        .blockColor(designTone(this.prefs.tone).action).id(this.sliderId).accessibilityText(this.label)
        .onChange((n: number, mode: SliderChangeMode) => {
          this.movingValue = n;
          if (mode !== SliderChangeMode.Begin && mode !== SliderChangeMode.Moving && n !== this.savedValue && !this.commit(n)) this.refreshValue();
        })
    }.width('100%')
  }
}

@Component
export struct LifeNativeSettings {
  @Prop section: string = 'settings';
  @Prop prefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop systemMotion: number = 0; // 1: reduced; 0: off; -1: unsupported/unavailable
  @Prop storageIssue: string = '';
  @Prop buildVersion: string = '';
  open: LifeOpen = () => {};
  back: () => void = () => {};
  save: (next: LifeDesignPreferences) => boolean = () => false;
  @State private tabDemo: string = 'chat';
  @State private inputConfig: string = '';
  @State private feedback: string = '';
  @State private appearanceDemo: boolean = false;

  private modify(key: string, choice: string): void {
    const next: LifeDesignPreferences = copyDesignPreferences(this.prefs);
    if (key === 'tone') next.tone = choice;
    if (key === 'size') next.size = choice;
    if (key === 'material') {
      const m = designMaterial(choice); next.frequency = m.frequency; next.damping = m.damping; next.compression = m.compression;
    }
    this.save(next);
  }
  private adjust(key: string, n: number): boolean {
    const next: LifeDesignPreferences = copyDesignPreferences(this.prefs);
    if (key === 'frequency') next.frequency = n;
    else if (key === 'damping') next.damping = n;
    else next.compression = n;
    return this.save(next);
  }
  private toggleReduced(status: boolean): void { const next = copyDesignPreferences(this.prefs); next.reduce = status; this.save(next); }
  private importConfig(): void {
    try {
      const imported = importDesignPreferences(this.inputConfig);
      if (this.save(imported)) this.back();
      else this.feedback = '未应用配置：本机写入失败。';
    } catch (error) { this.feedback = '配置无效：' + (error as Error).message; }
  }
  private async copyConfig(): Promise<void> {
    try {
      const data = pasteboard.createData(pasteboard.MIMETYPE_TEXT_PLAIN, exportDesignPreferences(this.prefs));
      const property = data.getProperty(); property.shareOption = pasteboard.ShareOption.LOCALDEVICE; data.setProperty(property);
      await pasteboard.getSystemPasteboard().setData(data);
      this.feedback = '已复制配置 JSON';
    } catch { this.feedback = '复制失败，可长按选中配置文本后手动复制。'; }
  }

  @Builder caption(label: string) {
    Text(label).width('100%').fontSize(designSize(this.prefs.size).caption).fontColor(designTone(this.prefs.tone).muted)
      .fontWeight(FontWeight.Medium).padding({ left: 4 })
  }
  @Builder bodyText(label: string) {
    Text(label).width('100%').fontSize(designSize(this.prefs.size).label).fontColor(designTone(this.prefs.tone).muted)
      .lineHeight(designSize(this.prefs.size).label + 8)
  }
  @Builder heading(label: string) {
    Text(label).fontSize(designSize(this.prefs.size).body + 2).fontWeight(FontWeight.Medium).fontColor(designTone(this.prefs.tone).ink)
  }
  @Builder homeContents() {
    Row({ space: 14 }) {
      Image(art('settingsSymbol')).width(54).height(54).padding(8).borderRadius(18)
        .linearGradient({ angle: 145, colors: [['#F1EDC6', 0], ['#AED4B9', 1]] }).accessibilityLevel('no')
      Column({ space: 4 }) {
        Text('自己的此生').fontSize(24).fontFamily('serif').fontColor(designTone(this.prefs.tone).ink)
        this.bodyText('在这里决定它的样子与边界。')
      }.alignItems(HorizontalAlign.Start).layoutWeight(1)
    }.width('100%').padding({ left: 2, top: 4, bottom: 4 })
    Column({ space: 7 }) {
      this.caption('偏好与管理')
      LifeSettingsCard({ palette: designTone(this.prefs.tone), inset: 0 }) {
        ForEach(LIFE_SETTING_SECTIONS, (item: LifeSettingSection, i: number) => {
          LifeSettingsItem({ label: item.label, detail: item.detail, picture: item.icon,
            controlId: item.route, divided: i < LIFE_SETTING_SECTIONS.length - 1, prefs: this.prefs,
            activate: () => this.open(item.route, '') })
        }, (item: LifeSettingSection): string => item.route)
      }
    }.width('100%')
    this.caption('本地优先 · 美术配置与业务数据分离')
  }
  @Builder appearanceContents() {
    this.bodyText('外层系统可以换色调，信纸和功能物件仍保留自己的设计。调整不会修改任何记录。')
    LifeSettingsCard({ palette: designTone(this.prefs.tone) }) {
      this.heading('系统色调')
      Row({ space: 7 }) {
        ForEach(LIFE_TONES, (sample: LifeTone) => {
          Button({ type: ButtonType.Normal }) {
            Column({ space: 7 }) {
              Column({ space: 5 }) {
                Row().width('45%').height(10).backgroundColor(sample.action).borderRadius(8)
                Row().width('100%').height(20).backgroundColor(sample.soft).borderRadius(8)
              }.alignItems(HorizontalAlign.Start).width('100%').height(58).justifyContent(FlexAlign.Center)
                .padding(8).borderRadius(8).backgroundColor(sample.canvas)
              Text(sample.name).fontSize(designSize(this.prefs.size).caption).fontColor(designTone(this.prefs.tone).ink)
            }.width('100%')
          }.layoutWeight(1).padding(5).backgroundColor(Color.Transparent)
            .border({ radius: 12, width: this.prefs.tone === sample.id ? 2 : 1, color: this.prefs.tone === sample.id ? sample.focus : designTone(this.prefs.tone).line })
            .id('settings-tone-' + sample.id).accessibilityText(sample.name + (this.prefs.tone === sample.id ? '，已选中' : ''))
            .onClick(() => this.modify('tone', sample.id))
        }, (sample: LifeTone): string => sample.id)
      }.width('100%')
      this.bodyText('保留各模块专属光场；不把每个页面强行染成同一种颜色。')
    }
    LifeSettingsCard({ palette: designTone(this.prefs.tone) }) {
      this.heading('文字大小')
      Row({ space: 6 }) {
        ForEach(LIFE_TYPE_SIZES, (option: LifeTypeSize) => {
          Button(option.name).fontSize(designSize(this.prefs.size).label).layoutWeight(1).height(44)
            .backgroundColor(this.prefs.size === option.id ? designTone(this.prefs.tone).action : designTone(this.prefs.tone).soft)
            .fontColor(this.prefs.size === option.id ? Color.White : designTone(this.prefs.tone).ink)
            .id('settings-size-' + option.id).accessibilityText(option.name + (this.prefs.size === option.id ? '，已选中' : ''))
            .onClick(() => this.modify('size', option.id))
        }, (option: LifeTypeSize): string => option.id)
      }.width('100%')
      Column({ space: 9 }) {
        this.caption('生活碎片')
        this.heading('今天读了一会儿书')
        this.bodyText('此刻 · 随手记')
        this.settingsAction('留下记录　↗', 'settings-appearance-preview', true, () => { this.appearanceDemo = true; })
        if (this.appearanceDemo) this.bodyText('预览反馈 · 未写入生活记录')
      }.alignItems(HorizontalAlign.Start).width('100%').padding(16).backgroundColor(designTone(this.prefs.tone).canvas)
        .border({ radius: 20, width: 1, color: designTone(this.prefs.tone).line })
      this.bodyText('字号应用到已接入共享排版的界面；信纸和固定版式保持原设计。')
    }
  }
  @Builder motionContents() {
    this.bodyText('运动由响应频率、阻尼与按压形变决定，而不是一段固定时长的动画。')
    LifeSettingsCard({ palette: designTone(this.prefs.tone) }) {
      this.heading('运动材质')
      Row({ space: 6 }) {
        ForEach(LIFE_MATERIALS, (material: LifeMotionMaterial) => {
          Button(material.name).fontSize(designSize(this.prefs.size).label).layoutWeight(1).height(44)
            .backgroundColor(selectedMaterial(this.prefs) === material.id ? designTone(this.prefs.tone).action : designTone(this.prefs.tone).soft)
            .fontColor(selectedMaterial(this.prefs) === material.id ? Color.White : designTone(this.prefs.tone).ink)
            .id('settings-material-' + material.id)
            .accessibilityText(material.name + (selectedMaterial(this.prefs) === material.id ? '，已选中' : ''))
            .onClick(() => this.modify('material', material.id))
        }, (material: LifeMotionMaterial): string => material.id)
      }.width('100%')
      Column({ space: 10 }) {
        LifePhysicalTabs({ activeTab: this.tabDemo, motionPrefs: this.prefs, motionReduced: this.prefs.reduce || this.systemMotion === 1,
          preview: true, choose: (tabId: string): void => { this.tabDemo = tabId; } })
        LifePressTest({ motionPrefs: this.prefs, motionReduced: this.prefs.reduce || this.systemMotion === 1 })
        this.bodyText('快速切换标签，体会保留速度的连续运动。')
      }.width('100%').alignItems(HorizontalAlign.Start).backgroundColor(designTone(this.prefs.tone).canvas).padding(9).borderRadius(17)
    }
    LifeSettingsCard({ palette: designTone(this.prefs.tone) }) {
      this.heading('高级参数')
      LifeMotionSlider({ label: '响应频率', sliderId: 'settings-frequency', savedValue: this.prefs.frequency, low: 3, high: 8,
        increment: 0.1, suffix: ' Hz', prefs: this.prefs, commit: (n: number): boolean => this.adjust('frequency', n) })
      LifeMotionSlider({ label: '阻尼比', sliderId: 'settings-damping', savedValue: this.prefs.damping, low: 0.65, high: 1.25,
        increment: 0.05, decimals: 2, prefs: this.prefs, commit: (n: number): boolean => this.adjust('damping', n) })
      LifeMotionSlider({ label: '按压形变', sliderId: 'settings-compression', savedValue: this.prefs.compression, low: 0, high: 4,
        increment: 0.5, suffix: '%', prefs: this.prefs, commit: (n: number): boolean => this.adjust('compression', n) })
      this.bodyText('限制在适合日常界面的区间。')
    }
    LifeSettingsCard({ palette: designTone(this.prefs.tone) }) {
      this.heading('无障碍')
      Row({ space: 8 }) {
        Column({ space: 4 }) {
          this.heading('减少动态效果')
          this.bodyText('取消装饰动效，状态即时更新')
        }.layoutWeight(1).alignItems(HorizontalAlign.Start)
        Toggle({ type: ToggleType.Switch, isOn: this.prefs.reduce || this.systemMotion === 1 }).selectedColor(designTone(this.prefs.tone).focus)
          .enabled(this.systemMotion !== 1).id('settings-reduce')
          .accessibilityText('减少动态效果').onChange((status: boolean) => this.toggleReduced(status))
      }.width('100%')
      this.bodyText(this.systemMotion === 1 ? '系统已要求减少动态效果，优先于本页配置。' : this.systemMotion === 0 ?
        '跟随系统减少动态效果设置。' : '当前系统未提供减少动态效果状态；仍可使用本应用的开关。')
    }
  }
  @Builder recordContents() {
    this.bodyText('日记、空间快捷行为与目标提醒的专属规则仍在对应功能中，不重复设置。')
    this.caption('已有功能入口')
    LifeSettingsCard({ palette: designTone(this.prefs.tone), inset: 0 }) {
      LifeSettingsItem({ label: '每日信箱', detail: '打开今天的信纸，或查看已保存的日记', picture: 'daily', divided: true,
        prefs: this.prefs, activate: () => this.open('daily', '') })
      LifeSettingsItem({ label: '历史回顾', detail: '筛选本机时迹与回顾', picture: 'calendar', divided: true,
        prefs: this.prefs, activate: () => this.open('past', '') })
      LifeSettingsItem({ label: '主动消息', detail: '生活的早安、晚安、日记邀请与顶部通知', picture: 'bell', prefs: this.prefs,
        activate: () => this.open('proactive', '') })
    }
    this.caption('全局规则 · 规划')
    LifeSettingsCard({ palette: designTone(this.prefs.tone), inset: 0 }) {
      LifeSettingsItem({ label: '通知与免打扰', detail: '来信、习惯和目标提醒的统一通知规则', planned: true, divided: true, prefs: this.prefs })
      LifeSettingsItem({ label: '时间与日期', detail: '时区、一天的边界、每周起始日与统计口径', planned: true, divided: true, prefs: this.prefs })
      LifeSettingsItem({ label: '默认记录习惯', detail: '全局快捷记录偏好；不覆盖单个空间配置', planned: true, prefs: this.prefs })
    }
  }
  @Builder privacyContents() {
    this.bodyText('记录属于用户本人。能否在回顾中展示、能否被外部读取、能否修改原始记录，是三类不同权限。')
    this.caption('权限边界 · 规划')
    LifeSettingsCard({ palette: designTone(this.prefs.tone), inset: 0 }) {
      LifeSettingsItem({ label: '应用锁与敏感内容', detail: '原生生物识别或密码保护；锁定不是删除', planned: true, divided: true, prefs: this.prefs })
      LifeSettingsItem({ label: '回顾可见性', detail: '统一日记、聊天、素材的可见范围与统计规则', planned: true, divided: true, prefs: this.prefs })
      LifeSettingsItem({ label: '设备与外部授权', detail: '授权范围、有效期、撤销与操作审计', planned: true, divided: true, prefs: this.prefs })
      LifeSettingsItem({ label: 'AI 与个人 Agent', detail: '此鸿蒙手帐不对外开放；电脑私有网页另行授权，默认不读日记', planned: true, prefs: this.prefs })
    }
    this.bodyText('本版未提供应用锁或对外授权；此页面不改变任何业务权限。')
  }
  @Builder settingsAction(label: string, controlId: string, primary: boolean, action: () => void) {
    Button(label).fontSize(designSize(this.prefs.size).body).constraintSize({ minHeight: 44 }).id(controlId)
      .backgroundColor(primary ? designTone(this.prefs.tone).action : designTone(this.prefs.tone).soft)
      .fontColor(primary ? Color.White : designTone(this.prefs.tone).ink)
      .clickEffect(lifeTapEffect(this.prefs, this.systemMotion)).onClick(action)
  }
  @Builder dataContents() {
    this.bodyText('外观、手感和手帐保存在这台设备。扫码后可以在电脑使用本机手帐允许的功能。')
    this.caption('外观配置')
    LifeSettingsCard({ palette: designTone(this.prefs.tone) }) {
      this.heading('本地设计偏好')
      this.bodyText(this.storageIssue || '配置保存在此设备')
      Row({ space: 7 }) {
        this.settingsAction('导出配置', 'settings-export', false, () => this.open('settingsExport', ''))
        this.settingsAction('导入配置', 'settings-import', false, () => this.open('settingsImport', ''))
      }.width('100%')
      this.settingsAction('恢复默认外观与手感', 'settings-reset', false, () => this.open('settingsReset', ''))
    }
    this.caption('设备连接')
    LifeSettingsCard({ palette: designTone(this.prefs.tone), inset: 0 }) {
      LifeSettingsItem({ label: '连接电脑手帐', detail: '扫码连接 · 记录仍保存在手机', controlId: 'settings-shared-notebook', prefs: this.prefs, activate: () => this.open('sharedNotebook', '') })
    }
    this.caption('本机维护')
    LifeSettingsCard({ palette: designTone(this.prefs.tone), inset: 0 }) {
      LifeSettingsItem({ label: '内部维护场景', detail: '仅供本机主人使用，不列入生活委托', controlId: 'settings-scene-maintenance', prefs: this.prefs,
        activate: () => this.open('sceneMaintenance', '') })
    }
    this.caption('生活数据 · 规划')
    LifeSettingsCard({ palette: designTone(this.prefs.tone), inset: 0 }) {
      LifeSettingsItem({ label: '备份与恢复', detail: '本地完整备份、版本校验、恢复前预览', planned: true, divided: true, prefs: this.prefs })
      LifeSettingsItem({ label: '导出与迁移', detail: '可读记录与附件格式，不绑定单一设备', planned: true, prefs: this.prefs })
    }
  }
  @Builder configContents() {
    LifeSettingsCard({ palette: designTone(this.prefs.tone) }) {
      if (this.section === 'settingsExport') {
        this.bodyText('只包含色调、字号和手感，可在网页版设置中导入。不包含聊天、日记或其他生活记录。')
        Text(exportDesignPreferences(this.prefs)).width('100%').fontFamily('monospace').fontSize(13).copyOption(CopyOptions.LocalDevice)
          .fontColor(designTone(this.prefs.tone).ink).backgroundColor(designTone(this.prefs.tone).canvas).padding(14).borderRadius(14)
        this.settingsAction('复制配置', 'settings-copy', true, () => { void this.copyConfig(); })
      } else if (this.section === 'settingsImport') {
        this.bodyText('粘贴 Settings 01 的配置 JSON。验证通过后立即应用，仅替换这台设备上的美术配置。')
        TextArea({ text: this.inputConfig, placeholder: '粘贴设计配置 JSON' }).width('100%').height(156).id('settings-json')
          .maxLength(DESIGN_CONFIG_MAX + 1).fontFamily('monospace').fontSize(13).fontColor(designTone(this.prefs.tone).ink)
          .placeholderColor(designTone(this.prefs.tone).muted).backgroundColor(designTone(this.prefs.tone).canvas).borderRadius(14)
          .onChange((text: string) => { this.inputConfig = text; this.feedback = ''; })
        this.settingsAction('应用配置', 'settings-apply', true, () => this.importConfig())
      } else {
        this.bodyText('恢复原版春日、标准字号与默认手感。聊天、日记和其他业务数据不受影响。')
        Row({ space: 7 }) {
          this.settingsAction('取消', 'settings-reset-cancel', false, this.back)
          this.settingsAction('确认恢复', 'settings-reset-confirm', true, () => { if (this.save(defaultDesignPreferences())) this.back(); })
        }.width('100%')
      }
      if (this.feedback) this.bodyText(this.feedback)
    }
  }
  @Builder aboutContents() {
    LifeSettingsCard({ palette: designTone(this.prefs.tone) }) {
      Image(art('life')).width(42).height(42).padding(8).backgroundColor(designTone(this.prefs.tone).soft).borderRadius(14).accessibilityLevel('no')
      Text('此生 · THIS LIFE').fontSize(24).fontFamily('serif').fontColor(designTone(this.prefs.tone).ink)
      this.bodyText('HarmonyOS' + (this.buildVersion ? ' · ' + this.buildVersion : ''))
    }
    LifeSettingsCard({ palette: designTone(this.prefs.tone) }) {
      this.heading('设计原则')
      this.bodyText('外部是现代的，内部是私人的。记录、回顾与未来的设想，都是生活的不同切面。')
    }
    this.bodyText('本地优先 · Design System Refactor 02 + Settings 01')
  }
  build() {
    Column({ space: 14 }) {
      if (this.section === 'settings') this.homeContents()
      else if (this.section === 'settingsAppearance') this.appearanceContents()
      else if (this.section === 'settingsMotion') this.motionContents()
      else if (this.section === 'settingsRecord') this.recordContents()
      else if (this.section === 'settingsPrivacy') this.privacyContents()
      else if (this.section === 'settingsData') this.dataContents()
      else if (this.section === 'settingsAbout') this.aboutContents()
      else this.configContents()
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}
