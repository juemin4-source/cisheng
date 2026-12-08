import { notificationManager } from '@kit.NotificationKit';
import { LifeAction, LifeHint, LifePanel } from './Paper';

// One reader per mounted card. Never publish a result from a previous visit or background check.
export class SceneNativePermissionRead {
  private revision:number=0;
  invalidate():void {this.revision++;}
  async refresh(read:()=>Promise<boolean>,display:(label:string)=>void):Promise<void> {
    const revision=++this.revision;
    display('正在查询此设备的通知权限…');
    let label:string;
    try {label=await read()?'此设备已允许《此生》发送通知':'此设备未允许《此生》发送通知';}
    catch {label='无法查询此设备的通知权限';}
    if(revision===this.revision)display(label);
  }
}

@Component
export struct SceneNativeNotificationPermission {
  @Prop @Watch('refreshPermission') instanceId:string='';
  @StorageProp('lifeAppForeground') @Watch('refreshPermission') foreground:boolean=true;
  @State private label:string='正在查询此设备的通知权限…';
  private reader:SceneNativePermissionRead=new SceneNativePermissionRead();
  private mounted:boolean=false;
  aboutToAppear():void {this.mounted=true;this.refreshPermission();}
  aboutToDisappear():void {this.mounted=false;this.reader.invalidate();}
  private refreshPermission():void {
    if(!this.mounted||!this.foreground){this.reader.invalidate();return;}
    this.reader.refresh(()=>notificationManager.isNotificationEnabled(),(label:string)=>{this.label=label;});
  }
  build(){
    LifePanel({heading:'此设备的系统通知权限'}){
      Column({space:6}){
        LifeHint({label:this.label})
        LifeHint({label:'仅查询本机的系统开关，不发送通知，也不验证送达。'})
        LifeAction({label:'重新查询',controlId:'scene-429-permission-refresh',action:()=>this.refreshPermission()})
      }.width('100%')
    }
  }
}
