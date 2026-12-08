import { LifeDesignPreferences, defaultDesignPreferences, designSize, designTone } from '../model/DesignPreferences';
import { LifeMotionTrack } from './LifeMotion';
import { art } from './Paper';

export interface LifePhysicalTab { id: string; label: string; picture: string }
export const LIFE_PHYSICAL_TABS: LifePhysicalTab[] = [
  { id: 'chat', label: '聊天', picture: 'chat' },
  { id: 'drawers', label: '想做', picture: 'drawers' },
  { id: 'future', label: '未来', picture: 'future' }
];

@Component
export struct LifePhysicalTabs {
  @Prop @Watch('moveToSelection') activeTab: string = 'chat';
  @Prop motionPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop @Watch('syncReduced') motionReduced: boolean = false;
  @Prop preview: boolean = false;
  choose: (tabId: string) => void = () => {};
  @State private pill: number = 0;
  @State private railWidth: number = 0;
  private track: LifeMotionTrack = new LifeMotionTrack(0);
  private tabPosition(): number { return Math.max(0, LIFE_PHYSICAL_TABS.findIndex((x: LifePhysicalTab): boolean => x.id === this.activeTab)); }
  aboutToAppear(): void { this.pill = this.tabPosition(); this.track = new LifeMotionTrack(this.pill); }
  aboutToDisappear(): void { this.track.cancel(); }
  private moveToSelection(): void {
    this.track.aim(this.getUIContext(), this.tabPosition(), () => this.motionPrefs, () => this.motionReduced,
      (position: number) => { this.pill = position; });
  }
  private syncReduced(): void { if (this.motionReduced) this.moveToSelection(); }
  build() {
    Stack({ alignContent: Alignment.Start }) {
      if (this.railWidth > 8) {
        Row().width((this.railWidth - 8) / 3).height(this.preview ? 42 : 58).borderRadius(17)
          .backgroundColor(designTone(this.motionPrefs.tone).soft)
          .translate({ x: 4 + (this.railWidth - 8) / 3 * this.pill }).hitTestBehavior(HitTestMode.None)
      }
      Row() {
        ForEach(LIFE_PHYSICAL_TABS, (tab: LifePhysicalTab) => {
          Button({ type: ButtonType.Normal }) {
            Column({ space: 4 }) {
              if (!this.preview) Image(art(tab.picture)).width(24).height(24).accessibilityLevel('no')
              Text(tab.label).fontSize(designSize(this.motionPrefs.size).caption)
                .fontWeight(this.activeTab === tab.id ? FontWeight.Bold : FontWeight.Normal)
                .fontColor(this.activeTab === tab.id ? designTone(this.motionPrefs.tone).ink : designTone(this.motionPrefs.tone).muted)
            }.width('100%')
          }.height(this.preview ? 42 : 58).layoutWeight(1).padding(0).borderRadius(17).backgroundColor(Color.Transparent)
            .accessibilityText(tab.label + (this.activeTab === tab.id ? '，已选中' : ''))
            .id((this.preview ? 'settings-motion-tab-' : 'main-tab-') + tab.id).onClick(() => this.choose(tab.id))
        }, (tab: LifePhysicalTab): string => tab.id)
      }.width('100%').padding(4)
    }.width('100%').backgroundColor(designTone(this.motionPrefs.tone).surface).borderRadius(24).clip(true)
      .onAreaChange((_previous: Area, next: Area) => { this.railWidth = Number(next.width); })
  }
}

@Component
export struct LifePressTest {
  @Prop motionPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop @Watch('syncReduced') motionReduced: boolean = false;
  @State private shape: number = 1;
  private track: LifeMotionTrack = new LifeMotionTrack(1);
  private held: boolean = false;
  aboutToDisappear(): void { this.track.cancel(); }
  private shapeTo(next: number): void {
    this.track.aim(this.getUIContext(), next, () => this.motionPrefs, () => this.motionReduced,
      (position: number) => { this.shape = position; });
  }
  private syncReduced(): void { if (this.motionReduced) this.shapeTo(1); }
  private hold(down: boolean): void {
    if (this.held === down) return;
    this.held = down;
    this.shapeTo(down && !this.motionReduced ? 1 - this.motionPrefs.compression / 100 : 1);
  }
  build() {
    Button('按住再松开', { type: ButtonType.Capsule }).fontSize(designSize(this.motionPrefs.size).body)
      .constraintSize({ minHeight: 44 }).stateEffect(false).backgroundColor(designTone(this.motionPrefs.tone).action)
      .fontColor(Color.White).scale({ x: Math.pow(this.shape, -0.5), y: this.shape }).id('settings-pressure-test')
      .onTouch((event: TouchEvent) => {
        if (event.type === TouchType.Down) this.hold(true);
        else if (event.type === TouchType.Up || event.type === TouchType.Cancel) this.hold(false);
      }).onKeyEvent((event: KeyEvent) => {
        if (event.keyText === 'KEYCODE_ENTER' || event.keyText === 'KEYCODE_SPACE') this.hold(event.type === KeyType.Down);
      }).onBlur(() => this.hold(false))
  }
}
