import { LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { common } from '@kit.AbilityKit';
import { LifeBook, LifeProactiveSettings, freshBook } from '../model/Journal';
import { defaultProactive, greetingTime, parseGreetingTime, proactiveSettingsError } from '../model/Proactive';
import { allowLifeNotifications, openLifeNotificationSettings, publishLifeBanner, LIFE_TEST_BANNER_ID, LIFE_TEST_BANNER_TEXT } from '../model/GreetingNotification';
import { LifePanel, LifeHint, LifeAction, INK, OLIVE } from './Paper';

@Component
export struct ProactiveEditor {
  @Prop journal:LifeBook=freshBook(); dispatch: LifeDispatch = unavailableLife; back:()=>void=()=>{};
  @State morningOn:boolean=false; @State eveningOn:boolean=false;
  @State morningFrom:string=''; @State morningTo:string='';
  @State eveningFrom:string=''; @State eveningTo:string='';
  @State warning:string='';
  @State diaryOn:boolean=true;
  @State notificationsOn:boolean=false; @State bannerBusy:boolean=false; @State bannerStatus:string='';
  private editorActive:boolean=false;
  aboutToAppear():void {
    this.editorActive=true;
    const p=this.journal.proactive??defaultProactive();
    this.notificationsOn=p.notifications===true;this.diaryOn=p.diaryInvitation!==false;
    this.morningOn=p.morning.enabled; this.eveningOn=p.evening.enabled;
    this.morningFrom=greetingTime(p.morning.start); this.morningTo=greetingTime(p.morning.end);
    this.eveningFrom=greetingTime(p.evening.start); this.eveningTo=greetingTime(p.evening.end);
  }
  aboutToDisappear():void {this.editorActive=false;}
  private abilityContext():common.UIAbilityContext {return this.getUIContext().getHostContext() as common.UIAbilityContext;}
  private async testBanner():Promise<void>{
    if(this.bannerBusy)return;
    this.bannerBusy=true; this.bannerStatus='正在发送测试通知…';
    try{
      const ctx=this.abilityContext();
      const allowed=await allowLifeNotifications(ctx);
      if(!this.editorActive)return;
      const result=allowed?await publishLifeBanner(ctx,LIFE_TEST_BANNER_ID,LIFE_TEST_BANNER_TEXT):'blocked';
      this.bannerStatus=result==='submitted'?'测试通知已提交。没看到顶部横幅，可以下拉通知中心查看。':
        result==='blocked'?'系统还没允许《此生》发通知。请在系统通知设置里开启。':
        '测试通知没发出。请检查《此生》的通知和横幅设置，再试一次。';
    }catch{this.bannerStatus='没能发送测试通知，请在系统设置里确认通知已开启。';}
    finally{this.bannerBusy=false;}
  }
  private async showSystemSettings():Promise<void>{
    if(this.bannerBusy)return;
    try{await openLifeNotificationSettings(this.abilityContext());}
    catch{this.bannerStatus='请打开手机的「设置」，搜索《此生》，检查通知和横幅是否允许。';}
  }
  private async save():Promise<void> {
    if(this.bannerBusy)return;
    const saved=this.journal.proactive??defaultProactive();
    const p:LifeProactiveSettings={
      morning:{enabled:this.morningOn,start:this.morningOn?parseGreetingTime(this.morningFrom):saved.morning.start,end:this.morningOn?parseGreetingTime(this.morningTo):saved.morning.end},
      evening:{enabled:this.eveningOn,start:this.eveningOn||this.diaryOn?parseGreetingTime(this.eveningFrom):saved.evening.start,end:this.eveningOn||this.diaryOn?parseGreetingTime(this.eveningTo):saved.evening.end},
      notifications:this.notificationsOn,diaryInvitation:this.diaryOn
    };
    this.warning=proactiveSettingsError(p);
    if(this.warning)return;
    let permissionAllowed=true;
    if(p.notifications && saved.notifications!==true){
      this.bannerBusy=true;
      try{permissionAllowed=await allowLifeNotifications(this.abilityContext());}
      catch{permissionAllowed=false;}
      finally{this.bannerBusy=false;}
    }
    if(!this.editorActive)return;
    if (this.dispatch({ op: 'set_greetings', greetings: p }).code !== 'OK') return;
    if(permissionAllowed)this.back();
    else this.bannerStatus='设置已保存。系统暂未允许顶部通知，早晚安仍会发到「生活」。';
  }
  build(){Column({space:10}){
    LifePanel({heading:'让此生先打声招呼'}){
      LifeHint({label:'打开后，在所选时段使用《此生》时，问候会发到「生活」。每种问候一天最多一条，错过不补发。顶部通知可单独开启。'})
    }
    LifePanel({heading:'早安'}){
      Row(){Text('在早安时段打招呼').fontSize(14).fontColor(INK).layoutWeight(1);
        Toggle({type:ToggleType.Switch,isOn:this.morningOn}).selectedColor(OLIVE).accessibilityText('开启早安').onChange((on:boolean)=>{this.warning='';this.morningOn=on;})
      }.width('100%').padding(12)
      if(this.morningOn){
        Row({space:8}){
          TextInput({text:this.morningFrom,placeholder:'07:00'}).fontSize(15).layoutWeight(1).maxLength(5)
            .accessibilityText('早安开始时间').onChange((s:string)=>{this.warning='';this.morningFrom=s;})
          Text('至').fontColor(INK).fontSize(13)
          TextInput({text:this.morningTo,placeholder:'10:00'}).fontSize(15).layoutWeight(1).maxLength(5)
            .accessibilityText('早安结束时间').onChange((s:string)=>{this.warning='';this.morningTo=s;})
        }.width('100%').padding({left:12,right:12,bottom:10})
      }
    }
    LifePanel({heading:'晚安'}){
      Row(){Text('在晚安时段打招呼').fontSize(14).fontColor(INK).layoutWeight(1);
        Toggle({type:ToggleType.Switch,isOn:this.eveningOn}).selectedColor(OLIVE).accessibilityText('开启晚安').onChange((on:boolean)=>{this.warning='';this.eveningOn=on;})
      }.width('100%').padding(12)
      if(this.eveningOn||this.diaryOn){
        Row({space:8}){
          TextInput({text:this.eveningFrom,placeholder:'21:00'}).fontSize(15).layoutWeight(1).maxLength(5)
            .accessibilityText('晚安开始时间').onChange((s:string)=>{this.warning='';this.eveningFrom=s;})
          Text('至').fontColor(INK).fontSize(13)
          TextInput({text:this.eveningTo,placeholder:'23:30'}).fontSize(15).layoutWeight(1).maxLength(5)
            .accessibilityText('晚安结束时间').onChange((s:string)=>{this.warning='';this.eveningTo=s;})
        }.width('100%').padding({left:12,right:12,bottom:10})
      }
    }
    LifePanel({heading:'每日信箱邀请'}){
      Row(){Text('在晚安时段单独递一张信纸').fontSize(14).fontColor(INK).layoutWeight(1)
        Toggle({type:ToggleType.Switch,isOn:this.diaryOn}).selectedColor(OLIVE).accessibilityText('开启日记邀请').onChange((on:boolean)=>{this.warning='';this.diaryOn=on;})
      }.width('100%').padding(12)
      LifeHint({label:'发到「生活」。当天已写就不发，错过不补，邀请不会再发一条顶部通知。'})
    }
    if(this.morningOn || this.eveningOn || this.diaryOn){LifeHint({label:'时间按手机本地时间填写，例如 07:00。设定时段不跨午夜。'})}
    LifePanel({heading:'顶部通知'}){
      Row(){Text('问候时也发系统通知').fontSize(14).fontColor(INK).layoutWeight(1);
        Toggle({type:ToggleType.Switch,isOn:this.notificationsOn}).selectedColor(OLIVE).accessibilityText('开启顶部通知')
          .onChange((on:boolean)=>{this.bannerStatus='';this.notificationsOn=on;})
      }.width('100%').padding(12)
      LifeHint({label:'这里只给早安、晚安发通知，不会显示手帐内容。横幅是否出现由手机的通知设置决定。'})
      Row({space:8}){
        LifeAction({label:'发送测试通知',action:()=>{void this.testBanner();}})
        LifeAction({label:'系统通知设置',action:()=>{void this.showSystemSettings();}})
      }.width('100%').padding({left:10,right:10,bottom:10})
      if(this.bannerStatus){LifeHint({label:this.bannerStatus})}
    }
    if(this.warning){Text(this.warning).fontColor('#8D472B').fontSize(13).width('100%').padding({left:10,right:10})}
    LifeAction({label:'保存设置',primary:true,action:()=>{void this.save();}})
  }.width('100%')}
}
