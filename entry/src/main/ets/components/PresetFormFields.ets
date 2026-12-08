import { LifeDesignPreferences, defaultDesignPreferences, designSize, designTone } from '../model/DesignPreferences';

// A form choice, not a primary action. Its tap target stays 44vp even in dense layouts.
@Component
export struct PresetChoiceControl {
  @StorageProp('lifeDesignPrefs') private prefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop label: string = ''; @Prop chosen: boolean = false;
  @Prop multiple: boolean = false; @Prop controlId: string = '';
  choose: () => void = () => {};
  build() {
    Button({ type: ButtonType.Normal }) {
      Row({ space: 8 }) {
        if (this.multiple) {
          Text(this.chosen ? '✓' : '').width(19).height(19).fontSize(13).fontWeight(FontWeight.Medium)
            .textAlign(TextAlign.Center)
            .fontColor(designTone(this.prefs.tone).surface)
            .backgroundColor(this.chosen ? designTone(this.prefs.tone).action : Color.Transparent)
            .border({ radius: 5, width: 1, color: this.chosen ? designTone(this.prefs.tone).action : designTone(this.prefs.tone).muted })
        }
        Text(this.label).fontSize(designSize(this.prefs.size).body).fontColor(designTone(this.prefs.tone).ink)
          .fontWeight(this.chosen && !this.multiple ? FontWeight.Medium : FontWeight.Normal)
          .layoutWeight(1).textAlign(this.multiple ? TextAlign.Start : TextAlign.Center)
      }.width('100%').padding({ left: 11, right: 11, top: 6, bottom: 6 })
    }.width('100%').constraintSize({ minHeight: 44 }).padding(0)
      .backgroundColor(this.chosen ? designTone(this.prefs.tone).soft : designTone(this.prefs.tone).surface)
      .border({ radius: 12, width: 1, color: this.chosen ? designTone(this.prefs.tone).action : designTone(this.prefs.tone).line })
      .id(this.controlId).accessibilityGroup(true).accessibilityText(this.label)
      .accessibilityDescription(this.chosen ? '已选中' : '未选中').onClick(this.choose)
  }
}

@Component
export struct PresetValueRow {
  @StorageProp('lifeDesignPrefs') private prefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop label: string = ''; @Prop value: string = ''; @Prop expanded: boolean = false; @Prop controlId: string = '';
  change: () => void = () => {};
  build() {
    Button({ type: ButtonType.Normal }) {
      Row({ space: 9 }) {
        Text(this.label).fontSize(designSize(this.prefs.size).body).fontColor(designTone(this.prefs.tone).ink)
        Text(this.value).layoutWeight(1).fontSize(designSize(this.prefs.size).label).textAlign(TextAlign.End)
          .fontColor(designTone(this.prefs.tone).muted)
        Text(this.expanded ? '⌃' : '›').fontSize(20).fontColor(designTone(this.prefs.tone).muted)
      }.width('100%').padding({left: 10, right: 10, top: 5, bottom: 5})
    }.width('100%').constraintSize({ minHeight: 44 }).padding(0).borderRadius(10)
      .backgroundColor(designTone(this.prefs.tone).surface).id(this.controlId).accessibilityGroup(true)
      .accessibilityText(this.label + '，' + this.value).accessibilityDescription(this.expanded ? '已展开' : '可展开')
      .onClick(this.change)
  }
}
