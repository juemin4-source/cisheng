import { scanBarcode, scanCore } from '@kit.ScanKit';
import { LifeAction, LifeIconButton, LifePanel, LifePortrait } from './Paper';
import { LifeDesignPreferences, defaultDesignPreferences, designSize, designTone } from '../model/DesignPreferences';
import { PhoneLanOffer, parsePhoneLanOffer } from '../model/PhoneLan';
import { LIFE_SCROLL_EDGE_OPTIONS, lifeScrollEdge } from './LifeMotion';

@Component
export struct PhoneWorkbenchPanel {
  @StorageProp('lifeDesignPrefs') prefs: LifeDesignPreferences=defaultDesignPreferences();
  @StorageProp('lifeSystemMotion') systemMotion: number = -1;
  @Prop state: string='idle';
  @Prop statusText: string='';
  connect: (offer: PhoneLanOffer) => void=(_offer:PhoneLanOffer)=>{};
  disconnect: () => void=()=>{};
  closePage: () => void=()=>{};
  @State private offer: PhoneLanOffer | undefined=undefined;
  @State private busy: boolean=false;
  @State private notice: string='';
  private alive: boolean=false;
  aboutToAppear():void { this.alive=true; }
  aboutToDisappear():void { this.alive=false; }
  private async scan(): Promise<void> {
    if(this.busy)return;
    if(!canIUse('SystemCapability.Multimedia.Scan.ScanBarcode')){this.notice='这台设备不支持扫码。';return;}
    const context=this.getUIContext().getHostContext();if(!context)return;
    this.notice='';this.busy=true;
    try {
      const result=await scanBarcode.startScanForResult(context,{scanTypes:[scanCore.ScanType.QR_CODE],enableMultiMode:false,enableAlbum:false});
      if(!this.alive)return;
      this.offer=parsePhoneLanOffer(result.originalValue);
      if(!this.offer)this.notice='请扫新版《此生》电脑网页生成的二维码。';
    } catch {if(this.alive)this.notice='未完成扫码，可以重新扫描。';}
    finally {if(this.alive)this.busy=false;}
  }
  private confirm():void {
    const offer=this.offer;
    if(!offer||this.busy||this.state!=='idle')return;
    this.offer=undefined;this.notice='';this.connect(offer);
  }
  build() {
    Column() {
      Row({space:8}) {
        LifeIconButton({picture:'back',label:'返回',action:this.closePage})
        Text('连接电脑手帐').fontFamily('serif').fontSize(23).fontColor(designTone(this.prefs.tone).ink).layoutWeight(1)
      }.width('100%').constraintSize({minHeight:62}).padding({left:16,right:16}).border({width:{bottom:0.5},color:designTone(this.prefs.tone).line})
      Scroll() {
        Column({space:12}) {
          LifePanel() {
            Column({space:12}) {
              LifePortrait({kind:'settingsData',edgeSize:44})
              Text(this.state==='connected'?'电脑已连接':this.state==='offline'?'电脑已配对':this.offer?'核对电脑连接':'手帐留在手机').id(this.state==='connected'?'phone-lan-connected':'phone-lan-status').fontFamily('serif')
                .fontSize(designSize(this.prefs.size).body+7).fontColor(designTone(this.prefs.tone).ink)
              if(this.offer&&this.state==='idle') {
                Text(this.offer.address+'\n核对码  '+this.offer.code.slice(0,6)).width('100%').fontSize(designSize(this.prefs.size).body)
                  .fontColor(designTone(this.prefs.tone).ink).padding(12).backgroundColor(designTone(this.prefs.tone).canvas).borderRadius(12)
                Text('请核对电脑上的连接码。确认后，已授权的内容会同步到这台电脑本地。').fontSize(designSize(this.prefs.size).label).fontColor(designTone(this.prefs.tone).muted)
              } else if (this.state==='idle') {
                Text('在电脑打开《此生》工作台生成二维码。确认两台设备在同一个可互访的网络，然后用这里扫码。')
                  .fontSize(designSize(this.prefs.size).body).lineHeight(designSize(this.prefs.size).body+8).fontColor(designTone(this.prefs.tone).muted)
              }
              Text('可见聊天、「想做」、「未来」及历史回顾会保留电脑本地副本，不上传云端。日记、信箱和隐藏聊天不同步，配对前的附件不会自动同步。')
                .fontSize(designSize(this.prefs.size).label).lineHeight(designSize(this.prefs.size).label+8).fontColor(designTone(this.prefs.tone).muted)
              if(this.state==='connected'||this.state==='offline') {
                Text(this.state==='offline'?'电脑暂时离线。两边重新打开《此生》后会自动连接，不用再扫码。':'手机锁屏后，电脑仍可查看已同步内容和写聊天。手机回来后自动补同步。')
                  .fontSize(designSize(this.prefs.size).label).fontColor(designTone(this.prefs.tone).muted)
                LifeAction({label:'断开配对',primary:true,controlId:'phone-lan-end',action:this.disconnect})
              } else if(this.state==='joining') {
                Text('正在打开电脑网页…').fontSize(designSize(this.prefs.size).body).fontColor(designTone(this.prefs.tone).muted)
                LifeAction({label:'取消连接',controlId:'phone-lan-cancel',action:this.disconnect})
              } else if(this.state==='unavailable') {
                Text('配对暂不可用。').fontColor(designTone(this.prefs.tone).muted)
              } else if(this.offer) {
                LifeAction({label:'确认连接',primary:true,inactive:this.busy,controlId:'phone-lan-confirm',action:()=>this.confirm()})
              } else {
                LifeAction({label:this.busy?'正在扫码…':'扫电脑二维码',primary:true,inactive:this.busy,controlId:'phone-lan-scan',action:()=>{void this.scan();}})
              }
            }.width('100%').alignItems(HorizontalAlign.Start).padding(20)
          }
          if(this.notice||this.statusText) LifePanel({heading:'连接提示'}) {
            Text(this.notice||this.statusText).fontSize(designSize(this.prefs.size).label).fontColor(designTone(this.prefs.tone).muted)
              .width('100%').padding({left:16,right:16,bottom:16})
          }
        }.width('100%').padding(16)
      }.id('phone-workbench-scroll').layoutWeight(1).width('100%').align(Alignment.Top).scrollBar(BarState.Off)
        .edgeEffect(lifeScrollEdge(this.prefs, this.systemMotion), LIFE_SCROLL_EDGE_OPTIONS)
    }.width('100%').height('100%').constraintSize({maxWidth:720})
  }
}
