import { LifeDesignPreferences, defaultDesignPreferences, designTone, designSize } from '../model/DesignPreferences';
import { LifeMotionTrack, lifeMotionReduced, lifeTapEffect } from './LifeMotion';
import {
  CARD, LEAF,
  ROOM_LIFE_TOP, ROOM_LIFE_BOTTOM, ROOM_BOOKS_TOP, ROOM_BOOKS_BOTTOM, ROOM_DAILY_TOP, ROOM_DAILY_BOTTOM,
  ROOM_WORK_TOP, ROOM_WORK_BOTTOM, ROOM_THINGS_TOP, ROOM_THINGS_BOTTOM, ROOM_SPORT_TOP, ROOM_SPORT_BOTTOM,
  ROOM_FILES_TOP, ROOM_FILES_BOTTOM
} from './DesignTokens';
export { INK, MUTED, OLIVE, PAPER, CARD, LINE, EDGE, LEAF } from './DesignTokens';

export function art(k: string): Resource {
  switch (k) {
    case 'life': return $r('app.media.life_design_life');
    case 'daily': case 'mail': return $r('app.media.life_design_daily');
    case 'books': case 'openbook': return $r('app.media.life_design_books');
    case 'work': return $r('app.media.life_design_work');
    case 'files': return $r('app.media.life_design_files');
    case 'things': case 'family': return $r('app.media.life_design_things');
    case 'sport': return $r('app.media.life_design_sport');
    case 'star': case 'creative': return $r('app.media.life_design_star');
    case 'chat': return $r('app.media.life_design_chat');
    case 'drawers': return $r('app.media.life_design_drawers');
    case 'future': return $r('app.media.life_design_remaining');
    case 'calendar': return $r('app.media.life_design_calendar');
    case 'settingsAppearance': return $r('app.media.life_design_settings_appearance');
    case 'settingsMotion': return $r('app.media.life_design_settings_motion');
    case 'settingsRecord': return $r('app.media.life_design_settings_record');
    case 'settingsPrivacy': return $r('app.media.life_design_settings_privacy');
    case 'settingsData': return $r('app.media.life_design_settings_data');
    case 'settingsAbout': return $r('app.media.life_design_settings_about');
    case 'settingsSymbol': return $r('app.media.life_design_settings_symbol');
    case 'settingsClose': return $r('app.media.life_design_settings_close');
    case 'settings': return $r('app.media.life_design_settings');
    case 'clock': return $r('app.media.life_design_clock');
    case 'hourglass': return $r('app.media.life_design_hourglass');
    case 'bell': return $r('app.media.life_design_bell');
    case 'count': return $r('app.media.life_design_count');
    case 'search': return $r('app.media.life_design_search');
    case 'plus': return $r('app.media.life_design_plus');
    case 'back': return $r('app.media.life_design_back');
    case 'more': return $r('app.media.life_design_more');
    default: return $r('app.media.life_design_files');
  }
}
function portraitColors(id: string): [ResourceColor, number][] {
  switch (id) {
    case 'life': return [[ROOM_LIFE_TOP,0],[ROOM_LIFE_BOTTOM,1]];
    case 'books': return [[ROOM_BOOKS_TOP,0],[ROOM_BOOKS_BOTTOM,1]];
    case 'daily': return [[ROOM_DAILY_TOP,0],[ROOM_DAILY_BOTTOM,1]];
    case 'work': return [[ROOM_WORK_TOP,0],[ROOM_WORK_BOTTOM,1]];
    case 'things': return [[ROOM_THINGS_TOP,0],[ROOM_THINGS_BOTTOM,1]];
    case 'sport': return [[ROOM_SPORT_TOP,0],[ROOM_SPORT_BOTTOM,1]];
    case 'files': return [[ROOM_FILES_TOP,0],[ROOM_FILES_BOTTOM,1]];
    default: return [[CARD,0],[LEAF,1]];
  }
}
@Component
export struct LifePortrait {
  @Prop kind: string = 'life'; @Prop edgeSize: number = 44;
  build() {
    Image(art(this.kind)).width(this.edgeSize).height(this.edgeSize).padding(this.edgeSize <= 30 ? 6 : 10)
      .objectFit(ImageFit.Contain).borderRadius(this.edgeSize >= 40 ? 15 : 11)
      .linearGradient({ angle: 140, colors: portraitColors(this.kind) }).accessibilityLevel('no')
  }
}
@Component
export struct LifeIconButton {
  @StorageProp('lifeSystemMotion') systemMotion: number = -1;
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop picture: string = 'more'; @Prop label: string = ''; @Prop amount: number = 0;
  @Prop soft: boolean = false; @Prop inactive: boolean = false; @Prop controlId: string = ''; action: () => void = () => {};
  build() {
    Button({ type: ButtonType.Circle }) {
      Stack({ alignContent: Alignment.TopEnd }) {
        Image(art(this.picture)).width(44).height(44).padding(12).accessibilityLevel('no')
        if (this.amount > 0) {
          Text(String(this.amount)).fontSize(10).fontColor(Color.White).backgroundColor(designTone(this.designPrefs.tone).action)
            .borderRadius(7).constraintSize({ minWidth: 14 }).textAlign(TextAlign.Center).margin({ right: 2, top: 1 })
        }
      }
    }.width(44).height(44).padding(0).backgroundColor(this.soft ? designTone(this.designPrefs.tone).soft : designTone(this.designPrefs.tone).surface)
      .opacity(this.inactive ? 0.45 : 1).enabled(!this.inactive).id(this.controlId).accessibilityGroup(true).accessibilityText(this.label)
      .clickEffect(lifeTapEffect(this.designPrefs, this.systemMotion)).onClick(this.action)
  }
}
@Component
export struct LifePanel {
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop heading: string = '';
  @BuilderParam contents: () => void;
  build() {
    Column() {
      if (this.heading) {
        Text(this.heading).width('100%').fontSize(designSize(this.designPrefs.size).label).fontColor(designTone(this.designPrefs.tone).action).fontWeight(FontWeight.Medium)
          .padding({ left: 16, top: 15, right: 16, bottom: 7 })
      }
      this.contents()
    }.width('100%').alignItems(HorizontalAlign.Start).backgroundColor(designTone(this.designPrefs.tone).surface).borderRadius(24).clip(true)
  }
}
@Component
export struct LifeAction {
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @StorageProp('lifeSystemMotion') @Watch('syncMotion') systemMotion: number = -1;
  @State private pressScale: number = 1;
  private pressTrack: LifeMotionTrack = new LifeMotionTrack(1);
  private syncMotion(): void { if (this.systemMotion === 1) this.press(false); }
  private press(down: boolean): void {
    this.pressTrack.aim(this.getUIContext(), down && !this.designPrefs.reduce && this.systemMotion !== 1 ? 1 - Math.min(0.055, this.designPrefs.compression / 100) : 1,
      () => this.designPrefs, () => this.designPrefs.reduce || this.systemMotion === 1,
      (scale: number) => { this.pressScale = scale; });
  }
  aboutToDisappear(): void { this.pressTrack.cancel(); }
  @Prop label: string = ''; @Prop primary: boolean = false; @Prop inactive: boolean = false; @Prop controlId: string = ''; action: () => void = () => {};
  build() {
    Button(this.label, { type: ButtonType.Capsule }).fontSize(designSize(this.designPrefs.size).body).fontWeight(FontWeight.Medium)
      .fontColor(this.primary ? Color.White : designTone(this.designPrefs.tone).ink).backgroundColor(this.primary ? designTone(this.designPrefs.tone).action : designTone(this.designPrefs.tone).soft)
      .opacity(this.inactive ? 0.45 : 1).enabled(!this.inactive).constraintSize({ minHeight: 44 })
      .padding({ left: 16, right: 16 }).id(this.controlId).onClick(this.action).stateEffect(lifeMotionReduced(this.designPrefs,this.systemMotion) || this.designPrefs.compression === 0)
      .scale({ x: Math.pow(this.pressScale, -0.5), y: this.pressScale })
      .onTouch((event: TouchEvent) => {
        if (event.type === TouchType.Down) this.press(true);
        else if (event.type === TouchType.Up || event.type === TouchType.Cancel) this.press(false);
      })
  }
}
@Component
export struct LifeLine {
  @StorageProp('lifeSystemMotion') systemMotion: number = -1;
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop label: string = ''; @Prop detail: string = ''; @Prop icon: string = 'note'; @Prop controlId: string = ''; @Prop standalone: boolean = false; action: () => void = () => {};
  build() {
    Button({ type: ButtonType.Normal }) {
      Row({ space: 10 }) {
        LifePortrait({ kind: this.icon, edgeSize: 36 })
        Column({ space: 4 }) {
          Text(this.label).fontColor(designTone(this.designPrefs.tone).ink).fontSize(designSize(this.designPrefs.size).body + 1).fontWeight(FontWeight.Medium).maxLines(2)
            .textOverflow({ overflow: TextOverflow.Ellipsis })
          if (this.detail) {
            Text(this.detail).fontSize(designSize(this.designPrefs.size).caption).fontColor(designTone(this.designPrefs.tone).muted).maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis })
          }
        }.alignItems(HorizontalAlign.Start).layoutWeight(1)
        Text('›').fontSize(20).fontColor(designTone(this.designPrefs.tone).muted).accessibilityLevel('no')
      }.width('100%').constraintSize({ minHeight: 60 }).padding({ left: 14, right: 14, top: 9, bottom: 9 })
    }.width('100%').padding(0).backgroundColor(designTone(this.designPrefs.tone).surface)
      // Grouped rows share the panel outline; an independent row has its own silhouette and no divider.
      .border({ radius: this.standalone ? 18 : 0, width: { bottom: this.standalone ? 0 : 0.5 },
        color: designTone(this.designPrefs.tone).line })
      .id(this.controlId).accessibilityText(this.label).clickEffect(lifeTapEffect(this.designPrefs,this.systemMotion,true)).onClick(this.action)
  }
}
@Component
export struct LifeHint {
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop label: string = '';
  build() {
    Text(this.label).width('100%').fontSize(designSize(this.designPrefs.size).label).lineHeight(21).fontColor(designTone(this.designPrefs.tone).muted).padding(14)
  }
}
