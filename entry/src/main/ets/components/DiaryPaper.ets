import { LifeDesignPreferences, defaultDesignPreferences, designSize, designTone } from '../model/DesignPreferences';

export function diaryWritingHeight(sectionCount: number): number { return sectionCount === 1 ? 128 : 58; }
export function diaryWritingPlaceholder(sectionCount: number): string { return sectionCount === 1 ? '从这里开始写…' : '写一点…'; }
export function diaryBodySize(size: string): number { return designSize(size).body + 2; }
export function diaryBodyLine(size: string): number { return designSize(size).body + 11; }

@Component
export struct DiaryPaper {
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  controlId: string = '';
  @BuilderParam contents: () => void;
  build() {
    Column({space:10}) {
      this.contents()
    }.width('100%').alignItems(HorizontalAlign.Start).padding({left:17,right:17,top:12,bottom:20})
      .backgroundColor(designTone(this.designPrefs.tone).surface).borderRadius(18).id(this.controlId)
  }
}

@Component
export struct DiaryPaperPrompt {
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop label: string = '';
  build() {
    Text(this.label).width('100%').fontSize(designSize(this.designPrefs.size).label)
      .lineHeight(designSize(this.designPrefs.size).label + 6).fontColor(designTone(this.designPrefs.tone).muted)
  }
}
