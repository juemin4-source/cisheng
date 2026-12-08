import { common } from '@kit.AbilityKit';
import { fileIo as fs } from '@kit.CoreFileKit';
import { media } from '@kit.MediaKit';
import { LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { LocalVoice, mediaPath, voiceDraftPath } from '../model/ChatMedia';
import { LifeAction, LifeHint, LifePanel } from './Paper';

@Component
export struct ChatPhotoThumbnail {
  @Prop uri: string = '';
  resized: () => void = () => {};
  @State private photoWidth: number = 156;
  @State private photoHeight: number = 118;
  @State private unavailable: boolean = false;

  private setRatio(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    const scale = Math.min(188 / width, 220 / height);
    const nextWidth = Math.max(1, Math.round(width * scale));
    const nextHeight = Math.max(1, Math.round(height * scale));
    if (this.photoWidth === nextWidth && this.photoHeight === nextHeight) return;
    this.photoWidth = nextWidth;
    this.photoHeight = nextHeight;
    this.resized();
  }

  build() {
    Column() {
      if (this.unavailable) {
        Text('照片无法显示').fontSize(13).fontColor('#556358').padding(12)
      } else {
        Image(this.uri).id('chat-photo-thumbnail').width(this.photoWidth).height(this.photoHeight)
          // Native image drag otherwise takes the same long press as the message menu.
          .draggable(false).objectFit(ImageFit.Contain).borderRadius(10).accessibilityText('查看照片')
          .onComplete((event) => { if (event) this.setRatio(event.width, event.height); })
          .onError(() => { this.unavailable = true; this.resized(); })
      }
    }
  }
}

@Component
export struct ChatPhotoPreview {
  @Prop uri: string = '';
  dismiss: () => void = () => {};
  @State private failed: boolean = false;

  build() {
    Stack({ alignContent: Alignment.TopStart }) {
      if (!this.uri || this.failed) {
        Column() {
          Text('本机无法显示这张照片').fontSize(15).fontColor('#FFFFFF')
        }.width('100%').height('100%').justifyContent(FlexAlign.Center)
      } else {
        Image(this.uri).id('chat-photo-full-image').width('100%').height('100%').draggable(false).objectFit(ImageFit.Contain)
          .accessibilityText('照片大图').onClick(this.dismiss).onError(() => { this.failed = true; })
      }
      Button('×', { type: ButtonType.Circle }).id('chat-photo-close').width(44).height(44).padding(0)
        .fontSize(26).fontColor(Color.White).margin({left: 12, top: 10})
        .backgroundColor('#AA181E1A').accessibilityText('关闭照片').onClick(this.dismiss)
    }.id('chat-photo-preview').width('100%').height('100%').backgroundColor('#171C18')
  }
}

@Component
export struct ChatVoicePage {
  @StorageProp('lifeAppForeground') @Watch('foregroundChanged') foreground:boolean=true;
  roomId:string=''; dispatch:LifeDispatch=unavailableLife; back:()=>void=()=>{};
  @State private state:string='idle'; @State private feedback:string=''; @State private seconds:number=0;
  private mounted:boolean=false; private timer:number=-1; private began:number=0;private voice:LocalVoice=new LocalVoice();
  aboutToAppear():void{this.mounted=true;}
  aboutToDisappear():void{this.mounted=false;clearInterval(this.timer);if(this.state==='recording'||this.state==='ready')void this.discard();}
  private foregroundChanged():void{if(!this.foreground&&(this.state==='recording'||this.state==='ready'))void this.discard();}
  private context():common.UIAbilityContext{return this.getUIContext().getHostContext() as common.UIAbilityContext;}
  private async start():Promise<void>{
    if(this.state!=='idle')return;this.state='starting';this.feedback='';
    try{
      const ok=await this.voice.start(this.context(),()=>this.mounted&&this.foreground);
      if(!ok||!this.mounted||!this.foreground){await this.voice.cancel();this.feedback='没有麦克风权限，或已离开当前页面。';this.state='idle';return;}
      this.began=Date.now();this.seconds=0;this.state='recording';
      this.timer=setInterval(()=>{this.seconds=Math.floor((Date.now()-this.began)/1000);if(this.seconds>=90)void this.finish();},200);
    }catch{this.feedback='未能开始录音，请检查正在使用麦克风的应用。';this.state='idle';}
  }
  @State private asset:string='';
  private async discard():Promise<void>{clearInterval(this.timer);this.state='working';
    try{await this.voice.cancel();}finally{this.feedback='已取消，未发送语音。';this.state='idle';}
  }
  private async finish():Promise<void>{
    if(this.state!=='recording'||this.seconds<1)return;
    this.state='working';clearInterval(this.timer);
    try{
      const id=await this.voice.preview();
      if(!this.mounted||!this.foreground||!id){await this.voice.cancel();this.state='idle';return;}
      this.asset=id;this.state='ready';
    }catch{await this.voice.cancel();this.feedback='录音未保存，请重试。';this.state='idle';}
  }
  private async commit():Promise<void>{
    if(!this.asset||this.state!=='ready')return;this.state='working';
    try{
      const id=await this.voice.store(this.context());
      if(!this.mounted||!this.foreground||!id){await this.voice.cancel();this.state='idle';return;}
      const r=this.dispatch({op:'capture_chat_record',roomId:this.roomId,targetId:id,title:'语音 · '+this.seconds+' 秒',
        captureRecord:{kind:'voice',detail:'',comment:'',dueAt:0,objectId:''}});
      if(r.code==='OK'){await this.voice.cancel();this.asset='';if(this.mounted)this.back();}
      else {this.state='ready';this.feedback='语音尚未发送，可以重试。';}
    }catch{if(!this.mounted)await this.voice.cancel();this.state='ready';this.feedback='复制录音失败，可以重试。';}
  }
  build(){Column({space:8}){
    LifePanel({heading:'语音'}){
      LifeHint({label:'你确认发送后才会出现消息。录音只用于这个聊天，最多 90 秒。'})
      if(this.state==='idle')LifeAction({label:'开始录音',primary:true,action:()=>{void this.start();}}).margin(10)
      if(this.state==='starting'||this.state==='working')LifeHint({label:'正在处理…'})
      if(this.state==='recording'){
        LifeHint({label:'正在录音 · '+this.seconds+' 秒'})
        Row({space:8}){LifeAction({label:'取消录音',action:()=>{void this.discard();}});LifeAction({label:'停止并预听',primary:true,inactive:this.seconds<1,action:()=>{void this.finish();}})}.padding(10)
      }
      if(this.state==='ready'){
        ChatSound({asset:this.asset,draft:true})
        Row({space:8}){LifeAction({label:'重录',action:()=>{void this.discard();}});LifeAction({label:'发送语音',primary:true,action:()=>{void this.commit();}})}.padding(10)
      }
      if(this.feedback)LifeHint({label:this.feedback})
    }
  }.width('100%')}
}

@Component
export struct ChatSound {
  @Prop asset:string=''; draft:boolean=false;
  @StorageProp('lifeAppForeground') @Watch('foregroundChanged') foreground:boolean=true;
  @State private status:string='';
  private player:media.AVPlayer|undefined;private file:fs.File|undefined;private alive:boolean=false;private loading:boolean=false;
  aboutToAppear():void{this.alive=true;}
  aboutToDisappear():void{this.alive=false;void this.closePlayer();}
  private foregroundChanged():void{if(!this.foreground){this.status='';void this.closePlayer();}}
  private async closePlayer():Promise<void>{
    const p=this.player,f=this.file;this.player=undefined;this.file=undefined;
    try{if(p)await p.release();}catch{/* Already released. */}
    try{if(f)await fs.close(f.fd);}catch{/* Already closed. */}
  }
  private async toggle():Promise<void>{
    if(this.loading||!this.foreground)return;
    if(this.player){this.status='';await this.closePlayer();return;}
    this.loading=true;this.status='加载中';
    try{
      const ctx=this.getUIContext().getHostContext(),path=ctx?(this.draft?voiceDraftPath(ctx.filesDir,this.asset):mediaPath(ctx.filesDir,this.asset)):'';
      if(!path)throw new Error('没有音频');
      this.file=await fs.open(path,fs.OpenMode.READ_ONLY);const p=await media.createAVPlayer();
      this.player=p;if(!this.alive||!this.foreground||!this.file){await this.closePlayer();return;}
      const fd=this.file.fd,length=(await fs.stat(fd)).size;if(this.player!==p)return;
      p.on('stateChange',(state:media.AVPlayerState)=>{
        if(this.player!==p)return;
        if(state==='initialized')p.prepare().catch(()=>this.fail(p));
        if(state==='prepared')p.play().catch(()=>this.fail(p));
        if(state==='playing')this.status='播放中';
        if(state==='completed'){this.status='';void this.closePlayer();}
      });
      p.on('error',()=>this.fail(p));p.fdSrc={fd:fd,offset:0,length:length};
    }catch{this.status='无法播放，本机可能未保存原文件。';await this.closePlayer();}
    finally{this.loading=false;}
  }
  private fail(p:media.AVPlayer):void{if(this.player!==p)return;this.status='无法播放此语音。';void this.closePlayer();}
  build(){Column({space:4}){
    LifeAction({label:this.status==='播放中'||this.status==='加载中'?'停止播放':'播放语音',action:()=>{void this.toggle();}}).margin(8)
    if(this.status)LifeHint({label:this.status})
  }.width('100%')}
}
