import { common } from '@kit.AbilityKit';
import { pasteboard } from '@kit.BasicServicesKit';
import { util } from '@kit.ArkTS';
import { LengthMetrics } from '@kit.ArkUI';
import { scanBarcode, scanCore } from '@kit.ScanKit';
import { LifeAction, LifeHint, LifeIconButton, LifeLine, LifePanel, LifePortrait } from './Paper';
import { CHAT_IN, CHAT_OUT } from './DesignTokens';
import { LIFE_SCROLL_EDGE_OPTIONS, lifeScrollEdge } from './LifeMotion';
import { LifeDesignPreferences, defaultDesignPreferences, designSize, designTone } from '../model/DesignPreferences';
import { HarmonyBinding, HarmonyChatView, HarmonyDraftWrite, HarmonyLineView, HarmonyPairLink, HarmonyRoomView, harmonySendBody, parseHarmonyPair } from '../model/HarmonyConnection';
import { HarmonyBindingStore, HarmonyNotebookClient, loadHarmonyToken, pairHarmony, readPairReply, removeHarmonyToken, storeHarmonyToken } from '../model/HarmonyNotebookClient';

interface SharedCommitReply { code: string; entityId?: string }

@Component
export struct SharedNotebookPanel {
  @StorageProp('lifeDesignPrefs') prefs: LifeDesignPreferences = defaultDesignPreferences();
  @StorageProp('lifeSystemMotion') systemMotion: number = -1;
  @StorageProp('lifeAppForeground') @Watch('foregroundChanged') foreground: boolean = false;
  @Prop initial: HarmonyBinding | undefined = undefined;
  activated: (binding: HarmonyBinding) => void = () => {};
  closeBeforePair: () => void = () => {};
  registerBack: (action: () => boolean) => void = () => {};
  @State private binding: HarmonyBinding | undefined = undefined;
  @State private offer: HarmonyPairLink | undefined = undefined;
  @State private rooms: HarmonyRoomView[] = [];
  @State private lines: HarmonyLineView[] = [];
  @State private roomId: string = '';
  @State private roomTitle: string = '';
  @State private older: boolean = false;
  @State private draft: string = '';
  @State private replyId: string = '';
  @State private replyText: string = '';
  @State private pending: HarmonyDraftWrite | undefined = undefined;
  @State private missingReceipt: boolean = false;
  @State private busy: boolean = false;
  @State private online: boolean = false;
  @State private needsPair: boolean = false;
  @State private controlsShown: boolean = false;
  @State private info: string = '';
  @State private localIssue: string = '';
  private client: HarmonyNotebookClient | undefined = undefined;
  private store: HarmonyBindingStore | undefined = undefined;
  private alive: boolean = false;
  private reading: boolean = false;
  private viewId: number = 0;
  private revision: string = '';
  private timer: number = -1;
  private scroll: Scroller = new Scroller();
  private jump: boolean = false;
  private drafts: Map<string, string> = new Map<string, string>();

  aboutToAppear(): void {
    this.alive=true;
    this.binding=this.initial;
    this.registerBack((): boolean => this.handleBack());
    const ctx=this.getUIContext().getHostContext();
    if (!ctx) { this.localIssue='无法打开设备存储。'; return; }
    this.store=new HarmonyBindingStore(ctx.filesDir);
    try { this.pending=this.store.pending(); }
    catch { this.localIssue='上次待确认消息无法读取。为避免重复写入，已暂停发送。'; }
    void this.resume();
    this.foregroundChanged();
  }
  aboutToDisappear(): void {
    this.alive=false; this.viewId++;
    this.stopTimer();
    this.registerBack((): boolean => false);
  }
  private handleBack(): boolean {
    if (this.busy) return true;
    if (this.offer) { this.offer=undefined; return true; }
    if (this.controlsShown) { this.controlsShown=false; return true; }
    if (this.roomId) { this.enter('',''); return true; }
    if (!this.binding) { this.closeBeforePair(); return true; }
    return false;
  }
  private async resume(): Promise<void> {
    const binding=this.binding;
    if (!binding) return;
    this.busy=true;
    try {
      const token=await loadHarmonyToken(binding.deviceId);
      if (!this.alive) return;
      if (token) this.client=new HarmonyNotebookClient(binding,token);
      else this.requirePair('设备凭据已失效，请在电脑上重新扫码。');
    } catch { this.info='暂时无法读取设备凭据，请重试。'; }
    finally { this.busy=false; }
    await this.refresh(true);
    await this.reconcile();
  }
  private stopTimer(): void { if (this.timer!==-1) clearInterval(this.timer); this.timer=-1; }
  private foregroundChanged(): void {
    this.stopTimer();
    if (!this.alive || !this.foreground) return;
    this.timer=setInterval((): void => { void this.tick(); },3500);
    void this.tick();
  }
  private async tick(): Promise<void> {
    await this.refresh(false);
    if (this.online && this.pending && !this.missingReceipt && this.pending.deviceId===this.binding?.deviceId) await this.reconcile();
  }
  private requirePair(message: string): void {
    this.online=false; this.needsPair=true; this.missingReceipt=false; this.revision=''; this.lines=[]; this.rooms=[];
    this.client=undefined; this.info=message;
  }
  private async scanLink(): Promise<void> {
    if (this.busy) return;
    if (!canIUse('SystemCapability.Multimedia.Scan.ScanBarcode')) { this.info='这台设备不支持系统扫码。'; return; }
    const ctx=this.getUIContext().getHostContext();
    if (!ctx) return;
    this.busy=true; this.info='';
    try {
      const scan=await scanBarcode.startScanForResult(ctx,{scanTypes:[scanCore.ScanType.QR_CODE],enableMultiMode:false,enableAlbum:false});
      if (!this.alive) return;
      const link=parseHarmonyPair(scan.originalValue);
      if (!link) { this.info='请扫电脑「连接手机 → 鸿蒙应用」生成的二维码。'; return; }
      if (this.binding && this.binding.notebook.id!==link.notebookId) {
        this.info='这个码属于另一本手帐。请在原电脑手帐重新生成二维码。'; return;
      }
      this.offer=link;
    } catch { if (this.alive) this.info='未完成扫码，可以重新扫描。'; }
    finally { this.busy=false; }
  }
  private async connect(): Promise<void> {
    const link=this.offer, store=this.store;
    if (!link || !store || this.busy) return;
    this.busy=true; this.info=''; this.viewId++;
    try {
      const result=await pairHarmony(link);
      if (result.status!==200) {
        this.offer=undefined;
        this.info=result.status===429?'扫码尝试过多，请稍后换码。':'二维码无法使用，请在电脑换一个再扫。'; return;
      }
      const reply=readPairReply(result,link);
      const binding: HarmonyBinding={origin:link.origin, notebook:reply.notebook, deviceId:reply.deviceId};
      await storeHarmonyToken(binding.deviceId,reply.token);
      const old=this.binding;
      try { store.save(binding); }
      catch {
        await removeHarmonyToken(binding.deviceId);
        this.offer=undefined; this.info='无法保存绑定。请在电脑撤销刚添加的设备后重试。'; return;
      }
      this.activated(binding);
      if (!this.alive) return;
      this.binding=binding;
      this.client=new HarmonyNotebookClient(binding,reply.token);
      this.needsPair=false; this.offer=undefined; this.controlsShown=false; this.online=false;
      this.revision=''; this.lines=[]; this.rooms=[]; this.older=false;
      if (old) void removeHarmonyToken(old.deviceId);
    } catch { if (this.alive) { this.offer=undefined; this.info='连接未完成。请确认电脑服务在运行、地址可达且 HTTPS 证书受手机信任；若电脑已显示连接，请先撤销。'; } }
    finally { this.busy=false; }
    await this.refresh(true);
  }
  private enter(id: string, title: string): void {
    if (this.roomId) this.drafts.set(this.roomId,this.draft);
    this.roomId=id; this.roomTitle=title;
    this.lines=[]; this.older=false; this.revision=''; this.replyId=''; this.replyText='';
    this.draft=this.drafts.get(id)??'';
    this.viewId++; this.jump=!!id;
    void this.refresh(true);
  }
  private async refresh(force: boolean, before: string=''): Promise<void> {
    const api=this.client;
    if (!this.alive || !api || this.reading || this.busy || this.offer) return;
    const id=this.roomId, view=this.viewId;
    this.reading=true;
    try {
      const cursor=before?'&before='+encodeURIComponent(before):!force&&this.revision?'&after='+encodeURIComponent(this.revision):'';
      const res=await api.request('chat?room='+encodeURIComponent(id)+cursor);
      if (!this.alive || api!==this.client) return;
      if (res.status===401 || res.status===409 && !before) { this.requirePair('设备访问已失效。请在电脑重新生成二维码。'); return; }
      if (view!==this.viewId) return;
      if ((res.status===409 && before) || (res.status===404 && id)) { this.enter('',''); this.info='聊天列表有更新，请重新打开。'; return; }
      if (res.status===204) { this.online=true; return; }
      if (res.status!==200) throw new Error('read failed');
      const page=JSON.parse(res.body) as HarmonyChatView;
      if (!Array.isArray(page.rooms) || !Array.isArray(page.lines)) throw new Error('bad chat page');
      const recovered=!this.online;
      this.online=true;
      if (recovered && !this.pending) this.info='';
      this.rooms=page.rooms;
      this.roomTitle=page.rooms.find((r: HarmonyRoomView): boolean => r.id===id)?.title??this.roomTitle;
      if (before) {
        this.lines=page.lines.concat(this.lines);
      } else {
        if (this.revision===page.revision && this.lines.length>=page.lines.length) { this.jumpIfNeeded(); return; }
        if (this.lines.length>page.lines.length) this.info='聊天有更新，已回到最新消息。';
        this.lines=page.lines;
        this.revision=page.revision;
      }
      this.older=page.older;
    } catch { if (this.alive && api===this.client) { this.online=false; this.info='电脑手帐暂时连不上。不会写入本机旧手帐。'; } }
    finally {
      this.reading=false;
      if (this.alive && view!==this.viewId) void this.refresh(true);
    }
  }
  private accepted(draft: HarmonyDraftWrite): void {
    try { this.store?.clearPending(); }
    catch { this.info='消息已送达，未能清理本机发送收据。'; return; }
    this.pending=undefined; this.missingReceipt=false;
    this.drafts.delete(draft.roomId);
    if (this.roomId===draft.roomId) { this.draft=''; this.replyId=''; this.replyText=''; this.jump=true; }
    this.info='已写入共享手帐';
  }
  private async reconcile(): Promise<void> {
    const draft=this.pending, api=this.client;
    if (!draft || !api || this.busy || draft.deviceId!==this.binding?.deviceId) return;
    this.busy=true;
    try {
      const result=await api.request('receipt?id='+encodeURIComponent(draft.requestId));
      if (!this.alive || api!==this.client) return;
      if (result.status===200 && (JSON.parse(result.body) as SharedCommitReply).entityId) this.accepted(draft);
      if (result.status===404) { this.missingReceipt=true; this.info='电脑未找到收据，可以用原请求重试。'; }
      if (result.status===401 || result.status===409) this.requirePair('设备访问已失效，尚未确认的内容没有自动重发。');
    } catch { /* Uncertain delivery: never auto-replay. */ }
    finally { this.busy=false; }
  }
  private async sendMessage(retry: boolean): Promise<void> {
    const binding=this.binding, api=this.client, store=this.store;
    if (!this.online || !binding || !api || !store || this.busy || this.localIssue) return;
    let draft=this.pending;
    if (!retry) {
      if (draft || !this.draft.trim() || !this.roomId) return;
      draft={ requestId:util.generateRandomUUID(), deviceId:binding.deviceId, roomId:this.roomId, text:this.draft.trim(), targetId:this.replyId };
      try { store.stage(draft); this.pending=draft; }
      catch { this.info='无法保存待发送消息，未向电脑提交。'; return; }
    }
    if (!draft || draft.deviceId!==binding.deviceId || retry && !this.missingReceipt) return;
    this.missingReceipt=false; this.busy=true;
    try {
      const result=await api.request('command',JSON.stringify(harmonySendBody(draft)),draft.requestId);
      if (!this.alive || api!==this.client) return;
      if (result.status===200 && (JSON.parse(result.body) as SharedCommitReply).entityId) this.accepted(draft);
      else if (result.status===401 || result.status===409 && (JSON.parse(result.body) as SharedCommitReply).code==='NOTEBOOK_MISMATCH') {
        this.requirePair('设备访问已失效，尚未确认的内容没有自动重发。');
      } else if (result.status===400 || result.status===403 || result.status===404) {
        store.clearPending(); this.pending=undefined;
        if (this.roomId===draft.roomId) this.draft=draft.text;
        else this.drafts.set(draft.roomId,draft.text);
        this.info='未写入。聊天或引用可能已变化，请确认后再发。';
      } else this.info='未确认是否送达。可以查询或用同一请求重试。';
    } catch { this.online=false; this.info='未确认是否送达。重新连接后将核对收据，不会自动重发。'; }
    finally { this.busy=false; }
    await this.refresh(true);
  }
  private keepAsDraft(): void {
    const pending=this.pending;
    if (!pending || this.busy || pending.deviceId===this.binding?.deviceId) return;
    try {
      this.store?.clearPending(); this.pending=undefined;
      this.drafts.set(pending.roomId,pending.text);
      if (pending.roomId===this.roomId) this.draft=pending.text;
      this.info='已放回原聊天输入框，未发送。请先核对对话里的记录。';
    } catch { this.info='无法移动待确认的内容，原内容保留。'; }
  }

  @Builder support(text: string) {
    Text(text).width('100%').fontSize(designSize(this.prefs.size).label).lineHeight(designSize(this.prefs.size).label + 8)
      .fontColor(designTone(this.prefs.tone).muted).wordBreak(WordBreak.BREAK_WORD)
  }

  @Builder pendingCard() {
    LifePanel({ heading: '发送待确认' }) {
      Column({ space: 10 }) {
        this.support(this.pending?.deviceId===this.binding?.deviceId ? '电脑还没有确认是否收到，不会自动重发。' :
          '这是上次连接留下的内容。请先核对原聊天，再决定是否发送。')
        Text(this.pending?.text??'').width('100%').fontSize(designSize(this.prefs.size).body).fontColor(designTone(this.prefs.tone).ink)
          .maxLines(2).textOverflow({overflow:TextOverflow.Ellipsis}).copyOption(CopyOptions.LocalDevice)
          .padding(10).backgroundColor(designTone(this.prefs.tone).canvas).borderRadius(12)
        if (this.pending?.deviceId===this.binding?.deviceId) {
          Flex({ wrap: FlexWrap.Wrap, space: { main: LengthMetrics.vp(8), cross: LengthMetrics.vp(8) } }) {
            LifeAction({label:'查收据',inactive:!this.online||this.busy,action:()=>{void this.reconcile();}})
            LifeAction({label:'用同一请求重试',inactive:!this.online||this.busy||!this.missingReceipt||!!this.localIssue,action:()=>{void this.sendMessage(true);}})
          }.width('100%')
        } else {
          LifeAction({label:'放回原聊天输入框',inactive:this.busy,action:()=>{this.keepAsDraft();}})
        }
      }.width('100%').padding({left:16,right:16,bottom:16}).alignItems(HorizontalAlign.Start)
    }
  }

  @Builder pairPanel() {
    LifePanel() {
      Column({ space: 12 }) {
        LifePortrait({ kind: 'settingsData', edgeSize: 44 })
        Text(this.offer ? '核对电脑手帐' : this.needsPair ? '重新扫码连接' : this.binding ? '这台设备的连接' : '两台设备，同一本手帐')
          .fontSize(designSize(this.prefs.size).body + 7).fontFamily('serif').fontColor(designTone(this.prefs.tone).ink)
        if (this.offer) {
          this.support('请核对电脑页面上的手帐编号，再确认连接。')
          Column({ space: 5 }) {
            this.support('手帐编号')
            Text(this.offer.notebookId.slice(0,8)).fontSize(designSize(this.prefs.size).body + 6).fontFamily('monospace')
              .fontWeight(FontWeight.Medium).fontColor(designTone(this.prefs.tone).ink)
            this.support(this.offer.origin)
          }.width('100%').alignItems(HorizontalAlign.Start).padding(12).backgroundColor(designTone(this.prefs.tone).canvas).borderRadius(12)
        } else {
          if (this.binding) this.support(this.binding.notebook.label+' · 手帐编号 '+this.binding.notebook.id.slice(0,8))
          this.support('让手机和电脑连在同一个网络。')
          Column({ space: 8 }) {
            this.pairStep('1', '在电脑《此生》打开「连接手机」，选「鸿蒙应用」。')
            this.pairStep('2', '用下方入口扫码，然后核对屏幕上的手帐编号。')
          }.width('100%').padding(12).backgroundColor(designTone(this.prefs.tone).canvas).borderRadius(12)
        }
        if (this.offer) {
          Flex({ wrap: FlexWrap.Wrap, space: { main: LengthMetrics.vp(8), cross: LengthMetrics.vp(8) } }) {
            LifeAction({label:this.busy?'连接中…':'确认连接',primary:true,inactive:this.busy,controlId:'harmony-pair-confirm',action:()=>{void this.connect();}})
            LifeAction({label:'取消',inactive:this.busy,action:()=>{this.offer=undefined;}})
          }.width('100%')
        } else {
          Flex({ wrap: FlexWrap.Wrap, space: { main: LengthMetrics.vp(8), cross: LengthMetrics.vp(8) } }) {
            LifeAction({label:this.busy?'请稍候…':'扫电脑二维码',primary:true,inactive:this.busy,controlId:'harmony-pair-scan',action:()=>{void this.scanLink();}})
            if (!this.binding) LifeAction({label:'暂不连接',inactive:this.busy,action:this.closeBeforePair})
          }.width('100%')
        }
      }.width('100%').alignItems(HorizontalAlign.Start).padding(20)
    }
    LifePanel({ heading: this.binding ? '连接范围' : '本机旧记录' }) {
      Column() {
        this.support(this.binding ? '只重新连接同一本手帐。离线时不会写入本机旧本。' :
          '连接后，聊天读写使用电脑手帐。本机旧记录原样保留，不会导入、覆盖或合并。共享模式不打开旧本。')
      }.width('100%').padding({left:16,right:16,bottom:16})
    }
  }

  @Builder pairStep(number: string, text: string) {
    Row({ space: 10 }) {
      Text(number).width(24).height(24).borderRadius(12).textAlign(TextAlign.Center).backgroundColor(designTone(this.prefs.tone).soft)
        .fontColor(designTone(this.prefs.tone).action).fontSize(designSize(this.prefs.size).caption).accessibilityLevel('no')
      Text(text).layoutWeight(1).fontSize(designSize(this.prefs.size).label).lineHeight(designSize(this.prefs.size).label + 8)
        .fontColor(designTone(this.prefs.tone).ink)
    }.width('100%').alignItems(VerticalAlign.Top)
  }

  private async openBrowser(): Promise<void> {
    if (!this.binding) return;
    const context=this.getUIContext().getHostContext() as common.UIAbilityContext;
    try {
      await context.startAbility({action:'ohos.want.action.viewData', entities:['entity.system.browsable'], uri:this.binding.origin+'/'});
    } catch { this.info='请在浏览器打开 '+this.binding.origin+'，按网页提示连接。'; }
  }

  @Builder roomList() {
    LifePanel({ heading: '聊天' }) {
      if (this.rooms.length===0) LifeHint({label:this.online?'还没有可显示的聊天。':'连接电脑后可查看聊天。'})
      ForEach(this.rooms,(r: HarmonyRoomView)=>{
        LifeLine({icon:'chat',label:r.title,controlId:'shared-room-'+r.id,action:()=>this.enter(r.id,r.title)})
      },(r: HarmonyRoomView): string=>r.id+'|'+r.title)
    }
    LifePanel({ heading: '在网页继续' }) {
      Column({ space: 12 }) {
        this.support('计时、抽屉、每日信箱、未来和附件暂用网页。首次在手机浏览器打开，请另扫电脑上的「手机浏览器」码。')
        LifeAction({label:'在浏览器打开这本手帐',action:()=>{void this.openBrowser();}})
      }.width('100%').alignItems(HorizontalAlign.Start).padding({left:16,right:16,bottom:16})
    }
  }

  private incoming(kind: string): boolean { return ['proactive','future_invite','diary_invite','want_reminder'].includes(kind); }

  private async copyMessage(text: string): Promise<void> {
    try {
      const data = pasteboard.createData(pasteboard.MIMETYPE_TEXT_PLAIN, text);
      const property = data.getProperty();
      property.shareOption = pasteboard.ShareOption.LOCALDEVICE;
      data.setProperty(property);
      await pasteboard.getSystemPasteboard().setData(data);
      this.getUIContext().getPromptAction().showToast({message:'已复制'});
    } catch { this.getUIContext().getPromptAction().showToast({message:'暂时无法复制'}); }
  }

  @Builder messageMenu(line: HarmonyLineView) {
    Menu() {
      if (line.kind==='text' && !this.pending) {
        MenuItem({content:'引用回复'}).onClick(()=>{this.replyId=line.id;this.replyText=line.text;})
      }
      if (line.text) MenuItem({content:'复制'}).onClick(()=>{void this.copyMessage(line.text);})
    }
  }

  @Builder messageBubble(line: HarmonyLineView) {
    Row({ space: 8 }) {
      if (this.incoming(line.kind)) LifePortrait({ kind: 'life', edgeSize: 30 })
      Column({ space: 6 }) {
        if (line.replyText) Text('引用 · '+line.replyText).maxLines(2).textOverflow({overflow:TextOverflow.Ellipsis})
          .fontSize(designSize(this.prefs.size).caption).fontColor(designTone(this.prefs.tone).muted)
        Text(line.text || '请在网页查看此记录').fontSize(designSize(this.prefs.size).body + 1).fontColor(designTone(this.prefs.tone).ink)
          .lineHeight(designSize(this.prefs.size).body + 9).wordBreak(WordBreak.BREAK_WORD)
      }.alignItems(HorizontalAlign.Start).padding({left:12,right:12,top:10,bottom:10}).constraintSize({maxWidth:'76%',minHeight:44})
        .backgroundColor(this.incoming(line.kind) ? CHAT_IN : CHAT_OUT)
        .borderRadius(this.incoming(line.kind) ? {topLeft:5,topRight:18,bottomLeft:18,bottomRight:18} : {topLeft:18,topRight:5,bottomLeft:18,bottomRight:18})
        .bindContextMenu(this.messageMenu(line), ResponseType.LongPress)
      if (!this.incoming(line.kind)) Text('我').fontSize(designSize(this.prefs.size).caption).fontColor(designTone(this.prefs.tone).action)
        .textAlign(TextAlign.Center).width(29).height(29).backgroundColor(CHAT_OUT).borderRadius(11).accessibilityLevel('no')
    }.width('100%').alignItems(VerticalAlign.Top).justifyContent(this.incoming(line.kind) ? FlexAlign.Start : FlexAlign.End)
  }

  @Builder chatTimeline() {
    List({scroller:this.scroll,space:10}) {
      if (this.older && this.lines.length) {
        ListItem() { LifeAction({label:'查看更早消息',inactive:!this.online,action:()=>{void this.refresh(true,this.lines[0].id);}}) }
      }
      if (!this.lines.length) ListItem() { LifeHint({label:this.online?'暂无消息。':'正在等电脑手帐。'}) }
      ForEach(this.lines,(line: HarmonyLineView)=>{
        ListItem() {
          Column({space:8}) {
            if (line.timeLabel) Text(line.timeLabel).fontSize(designSize(this.prefs.size).caption).fontColor(designTone(this.prefs.tone).muted)
            this.messageBubble(line)
          }.width('100%').alignItems(HorizontalAlign.Center)
        }
      },(line: HarmonyLineView): string=>line.id+'|'+line.timeLabel+'|'+line.text+'|'+line.replyText)
    }.layoutWeight(1).width('100%').padding({top:12,bottom:12}).scrollBar(BarState.Off)
      .edgeEffect(lifeScrollEdge(this.prefs, this.systemMotion), LIFE_SCROLL_EDGE_OPTIONS)
      .onAreaChange(()=>{this.jumpIfNeeded();}).onScrollVisibleContentChange(()=>{ this.jumpIfNeeded(); })
    if (this.pending) {
      this.pendingCard()
    } else {
      Column({space:8}) {
        if (this.replyId) Row({space:8}) {
          Text('引用 · '+this.replyText).maxLines(2).textOverflow({overflow:TextOverflow.Ellipsis}).layoutWeight(1)
            .fontSize(designSize(this.prefs.size).label).fontColor(designTone(this.prefs.tone).muted)
          LifeAction({label:'取消引用',action:()=>{this.replyId='';this.replyText='';}})
        }.width('100%')
        Row({space:8}) {
          TextArea({text:this.draft,placeholder:'写给'+this.roomTitle+'…'}).layoutWeight(1).constraintSize({minHeight:48,maxHeight:112}).maxLength(4000)
            .fontSize(designSize(this.prefs.size).body + 1).fontColor(designTone(this.prefs.tone).ink).placeholderColor(designTone(this.prefs.tone).muted)
            .padding({left:14,right:14,top:12,bottom:12}).borderRadius(16).backgroundColor(designTone(this.prefs.tone).canvas)
            .onChange((text: string)=>{this.draft=text;})
          LifeAction({label:'发送',primary:true,inactive:!this.online||this.busy||!this.draft.trim()||!!this.localIssue,
            controlId:'shared-send',action:()=>{void this.sendMessage(false);}})
        }.width('100%')
      }.width('100%').padding(10).backgroundColor(designTone(this.prefs.tone).surface).borderRadius(24)
    }
  }
  private jumpIfNeeded(): void {
    if (!this.jump || !this.lines.length) return;
    this.jump=false;
    this.scroll.scrollEdge(Edge.Bottom);
  }

  private connectionLabel(): string {
    if (this.needsPair) return '需要重新连接';
    if (this.online) return '已连接';
    return this.busy ? '正在连接…' : '暂未连接';
  }

  @Builder sharedHeader() {
    Row({space:8}) {
      if (this.roomId || this.offer || !this.binding || this.controlsShown) {
        LifeIconButton({ picture:'back',label:'返回',inactive:this.busy,action:()=>{this.handleBack();} })
      }
      if (this.roomId && !this.controlsShown && !this.needsPair) LifePortrait({kind:'chat',edgeSize:36})
      Column({space:3}) {
        Text(this.roomId && !this.controlsShown && !this.needsPair ? this.roomTitle : '电脑共享手帐')
          .fontSize(designSize(this.prefs.size).body + 8).fontFamily('serif').fontColor(designTone(this.prefs.tone).ink).maxLines(1)
          .textOverflow({overflow:TextOverflow.Ellipsis})
        if (this.binding) Text(this.connectionLabel()+' · '+this.binding.notebook.label).maxLines(1).textOverflow({overflow:TextOverflow.Ellipsis})
          .fontSize(designSize(this.prefs.size).caption).fontColor(this.online ? designTone(this.prefs.tone).action : designTone(this.prefs.tone).muted)
      }.alignItems(HorizontalAlign.Start).layoutWeight(1)
      if (this.binding && !this.controlsShown && !this.needsPair) {
        LifeIconButton({picture:'settingsData',label:'连接管理',controlId:'shared-connection-settings',inactive:this.busy,
          action:()=>{this.controlsShown=true;}})
      }
    }.width('100%').constraintSize({ minHeight:62 }).padding({left:16,right:16,top:6,bottom:6})
      .border({width:{bottom:0.5},color:designTone(this.prefs.tone).line})
  }

  @Builder connectionNotice() {
    if (this.info || this.localIssue || (this.binding && !this.online && !this.needsPair)) {
      LifePanel() {
        Column({space:8}) {
          this.support(this.localIssue || this.info || '正在尝试连接电脑。')
          if (this.binding && !this.online && !this.needsPair) {
            LifeAction({label:'重试连接',inactive:this.busy,action:()=>{if (this.client) void this.tick(); else void this.resume();}})
          }
        }.width('100%').alignItems(HorizontalAlign.Start).padding(12)
      }
    }
  }

  build() {
    Column() {
      this.sharedHeader()
      if (this.binding && !this.needsPair && !this.controlsShown && this.roomId) {
        Column({space:8}) {
          this.connectionNotice()
          this.chatTimeline()
        }.layoutWeight(1).width('100%').padding({left:16,right:16,top:8,bottom:10})
      } else {
        Scroll() {
          Column({space:12}) {
            this.connectionNotice()
            if (!this.binding || this.needsPair || this.controlsShown) this.pairPanel()
            else this.roomList()
            if (this.pending) this.pendingCard()
          }.width('100%').padding({left:16,right:16,top:16,bottom:24})
        }.layoutWeight(1).width('100%').align(Alignment.Top).scrollBar(BarState.Off)
          .edgeEffect(lifeScrollEdge(this.prefs, this.systemMotion), LIFE_SCROLL_EDGE_OPTIONS)
      }
    }.width('100%').height('100%').constraintSize({maxWidth:720}).alignItems(HorizontalAlign.Start)
  }
}
