import { CARD, INK, LEAF, LINE, MUTED, WARNING } from './DesignTokens';

@Component
export struct LifeSectionTitle {
  @Prop label: string = '';
  @Prop trailing: string = '';
  @Prop sans: boolean = false;
  action: () => void = () => {};
  build() {
    Row({ space: 6 }) {
      Text(this.label).fontSize(22).fontFamily(this.sans ? 'sans-serif' : 'serif').fontColor(INK).layoutWeight(1)
      if (this.trailing) {
        Button(this.trailing, { type: ButtonType.Capsule }).fontSize(13).fontColor(INK).backgroundColor(CARD)
          .border({ width: 1, color: LINE }).constraintSize({ minHeight: 44 }).onClick(this.action)
      }
    }.width('100%').constraintSize({ minHeight: 38 })
  }
}

@Component
export struct LifeChoiceBar {
  @Prop labels: string[] = [];
  @Prop active: string = '';
  selectChoice: (label: string) => void = () => {};
  build() {
    Row({ space: 2 }) {
      ForEach(this.labels, (label: string) => {
        Button(label, { type: ButtonType.Capsule }).fontSize(13).padding(0).height(44).layoutWeight(1)
          .fontWeight(this.active === label ? FontWeight.Bold : FontWeight.Normal)
          .backgroundColor(this.active === label ? CARD : LEAF).fontColor(this.active === label ? INK : MUTED)
          .accessibilityText(label).onClick(() => this.selectChoice(label))
      }, (label: string): string => label)
    }.width('100%').padding(4).borderRadius(28).backgroundColor(LEAF)
  }
}

@Component
export struct LifeFormField {
  @Prop caption: string = '';
  @Prop contentText: string = '';
  @Prop example: string = '';
  @Prop numeric: boolean = false;
  @Prop multiline: boolean = false;
  @Prop limit: number = 80;
  @Prop fieldId: string = '';
  changeText: (value: string) => void = () => {};
  build() {
    Column({ space: 6 }) {
      Text(this.caption).fontSize(13).fontWeight(FontWeight.Medium).fontColor(INK)
      if (this.multiline) {
        TextArea({ text: this.contentText, placeholder: this.example }).width('100%').height(90)
          .fontSize(15).fontColor(INK).backgroundColor(CARD).border({ radius: 14, width: 1, color: LINE })
          .maxLength(this.limit).id(this.fieldId).accessibilityText(this.caption).onChange(this.changeText)
      } else {
        TextInput({ text: this.contentText, placeholder: this.example }).width('100%').height(46)
          .type(this.numeric ? InputType.NUMBER_DECIMAL : InputType.Normal)
          .fontSize(15).fontColor(INK).backgroundColor(CARD).border({ radius: 14, width: 1, color: LINE })
          .maxLength(this.limit).id(this.fieldId).accessibilityText(this.caption).onChange(this.changeText)
      }
    }.alignItems(HorizontalAlign.Start).width('100%')
  }
}

@Component
export struct LifeFormError {
  @Prop message: string = '';
  build() {
    Column() {
      if (this.message) Text(this.message).fontSize(14).lineHeight(21).fontColor(WARNING).width('100%')
    }.width('100%')
  }
}
