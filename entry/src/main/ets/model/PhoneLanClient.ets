import { fileIo as fs } from '@kit.CoreFileKit';
import { util } from '@kit.ArkTS';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { rcp } from '@kit.RemoteCommunicationKit';
import { PhoneLanBinding, PhoneLanJob, PhoneLanSnapshot, PhoneLanOffer, PhoneLanResult, phoneLanIntent } from './PhoneLan';

interface PhoneLanReply { status: number; text: string }
interface PollBody { resume?:boolean; snapshot?: PhoneLanSnapshot; result?: PhoneLanResult }
interface PollReply { job: PhoneLanJob | null; attachment?:PhoneLanJob }
interface EpochReply { epoch: string }
interface ClaimReply { token: string; epoch: string }
export class PhoneLanClient {
  private readonly origin: string;
  private readonly session: rcp.Session;
  private readonly transfers: rcp.Session;
  private token: string='';
  private epoch: string='';
  constructor(address:string, certificate:string, token:string='') {
    this.origin='https://'+address+'/phone/v2/';this.token=token;
    const base64=certificate.replace(/-/g,'+').replace(/_/g,'/');
    const padded=base64+'='.repeat((4-base64.length%4)%4);
    const lines=padded.match(/.{1,64}/g)??[];
    const pem='-----BEGIN CERTIFICATE-----\n'+lines.join('\n')+'\n-----END CERTIFICATE-----\n';
    // Verify against the in-person QR identity, not a system-wide CA install or an insecure bypass.
    this.session=rcp.createSession({requestConfiguration:{proxy:'no-proxy',security:{remoteValidation:{content:pem}},
      transfer:{autoRedirect:false,timeout:{connectMs:2700,transferMs:3900}}}});
    this.transfers=rcp.createSession({requestConfiguration:{proxy:'no-proxy',security:{remoteValidation:{content:pem}},
      transfer:{autoRedirect:false,timeout:{connectMs:2700,transferMs:60000}}}});
  }
  private async post(path: string, json: string): Promise<PhoneLanReply> {
    const headers: rcp.RequestHeaders={'content-type':'application/json','accept':'application/json'};
    if (this.token) headers['authorization']='Life '+this.token;
    if (this.epoch) headers['x-life-phone-epoch']=this.epoch;
    const response=await this.session.fetch(new rcp.Request(this.origin+path,'POST',headers,json));
    const text=response.toString()??'';
    if (text.length>40000) throw new Error('LARGE_RESPONSE');
    return {status:response.statusCode,text:text};
  }
  async claim(offer: PhoneLanOffer): Promise<string> {
    const res=await this.post('claim',JSON.stringify({code:offer.code,peer:util.generateRandomUUID()}));
    if (res.status!==200) throw new Error('PAIR_EXPIRED');
    const reply=JSON.parse(res.text) as ClaimReply;
    if (!/^[A-Za-z0-9_-]{43}$/.test(reply.token)) throw new Error('INVALID_TOKEN');
    this.token=reply.token;this.acceptEpoch(reply.epoch);return reply.token;
  }
  private acceptEpoch(epoch:string):void {
    if(!/^[a-f0-9-]{36}$/.test(epoch))throw new Error('INVALID_SESSION');
    this.epoch=epoch;
  }
  async resume():Promise<void> {
    const res=await this.post('resume','{}');
    if(res.status===401)throw new Error('PAIR_REVOKED');
    if(res.status!==200)throw new Error('PHONE_OFFLINE');
    this.acceptEpoch((JSON.parse(res.text) as EpochReply).epoch);
  }
  async revoke():Promise<void> {
    const res=await this.post('end','{}');
    if(res.status!==200&&res.status!==401)throw new Error('PHONE_OFFLINE');
  }
  async poll(snapshot: PhoneLanSnapshot | undefined, result: PhoneLanResult | undefined,resume:boolean=false): Promise<PollReply> {
    const body: PollBody={snapshot:snapshot,result:result};
    if(resume)body.resume=true;
    const res=await this.post('poll',JSON.stringify(body));
    if(res.status===401)throw new Error('PAIR_REVOKED');
    if (res.status!==200) throw new Error('PHONE_OFFLINE');
    const reply=JSON.parse(res.text) as PollReply;
    const job=reply.job;
    if (job&&(!/^[A-Za-z0-9_:-]{1,100}$/.test(job.id) || (!job.ticket||!/^[a-f0-9-]{36}$/.test(job.ticket)) || (job.kind!=='receipt'&&job.kind!=='command') ||
      (job.kind==='command' && (!job.command || typeof job.command.op!=='string' || !Number.isSafeInteger(job.revision))))) throw new Error('INVALID_JOB');
    return reply;
  }
  async pausePicker():Promise<boolean> {
    this.transfers.cancel();this.session.cancel();
    const res=await this.post('pause','{}');
    return res.status===200;
  }
  async upload(job:PhoneLanJob,resolve: (id:string)=>string):Promise<void>{
    if(!job.ticket||!/^[a-f0-9-]{36}$/.test(job.ticket)||!/^[A-Za-z0-9_:-]{1,100}$/.test(job.id))return;
    const pathname='attachment/'+job.ticket;
    try {
      const path=resolve(job.id);
      if(path){
        const stats=fs.statSync(path);
        if(stats.isFile()&&stats.size>=0&&stats.size<=64*1024*1024){
          const headers:rcp.RequestHeaders={'content-type':'application/octet-stream','authorization':'Life '+this.token,'x-life-phone-epoch':this.epoch,'x-life-length':String(stats.size)};
          await this.transfers.fetch(new rcp.Request(this.origin+pathname,'POST',headers,new rcp.UploadFromFile(path)));
          return;
        }
      }
    }catch { /* Report unreadable or failed transfer. */ }
    await this.post(pathname+'/missing','{}');
  }
  close(notify:string=''): void {
    try { this.transfers.close(); } catch { /* Already closed. */ }
    try {
      if(!this.token||!notify){this.session.close();return;}
      this.session.cancel();
      void this.post(notify,'{}').catch(()=>{}).finally(()=>{this.session.close();});
    } catch { try { this.session.close(); } catch { /* Already closed. */ } }
  }

}
export async function phoneLanDigest(job: PhoneLanJob): Promise<string> {
  const md=cryptoFramework.createMd('SHA256');
  await md.update({data:new util.TextEncoder().encodeInto(phoneLanIntent(job))});
  const digest=await md.digest();let hex='';
  for(let i=0;i<digest.data.length;i++)hex+=digest.data[i].toString(16).padStart(2,'0');
  return hex;
}


export class PhoneWorkbenchSession {
  private sequence:number=0;
  private stale:boolean=false;
  private delay:number=-1;
  private client?:PhoneLanClient;
  private binding?:PhoneLanBinding;
  private pickerPaused:boolean=false;
  private readonly revision:()=>number;
  private readonly snapshot:()=>PhoneLanSnapshot|undefined;
  private readonly execute:(desktopId:string,job:PhoneLanJob,digest:string)=>PhoneLanResult;
  private readonly attachment:(id:string)=>string;
  private readonly publish:(state:string,message:string)=>void;
  private readonly save:(binding:PhoneLanBinding|undefined)=>void;
  constructor(revision:()=>number,snapshot:()=>PhoneLanSnapshot|undefined,execute:(desktopId:string,job:PhoneLanJob,digest:string)=>PhoneLanResult,
    attachment:(id:string)=>string,publish:(state:string,message:string)=>void,save:(binding:PhoneLanBinding|undefined)=>void,binding?:PhoneLanBinding) {
    this.revision=revision;this.snapshot=snapshot;this.execute=execute;this.attachment=attachment;
    this.publish=publish;this.save=save;this.binding=binding;
  }
  saveAttachmentIds(ids:string[]):boolean {
    const binding=this.binding;if(!binding||binding.revoked)return false;
    const next:PhoneLanBinding={address:binding.address,desktopId:binding.desktopId,certificate:binding.certificate,token:binding.token,revoked:false,attachmentIds:ids};
    try{this.save(next);this.binding=next;this.stale=true;return true;}catch{return false;}
  }
  isPickerPaused():boolean { return this.pickerPaused; }
  private cancel(notify:string=''):void {
    this.sequence++;this.pickerPaused=false;
    if(this.delay!==-1){clearTimeout(this.delay);this.delay=-1;}
    this.client?.close(notify);this.client=undefined;
  }
  suspend():void {
    this.cancel('park');
    if(this.binding&&!this.binding.revoked)this.publish('offline','');
    else this.publish('idle','');
  }
  disconnect():void {
    const binding=this.binding;
    if(binding&&!binding.revoked){
      const revoked:PhoneLanBinding={address:binding.address,desktopId:binding.desktopId,certificate:binding.certificate,token:binding.token,revoked:true};
      try{this.save(revoked);}catch{this.publish('offline','无法保存解除配对，请重试。');return;}
      this.binding=revoked;
    }
    this.cancel();this.publish('idle','已在手机断开，记录仍保存在手机。');this.wake();
  }
  wake():void {
    if(this.client||this.delay!==-1||!this.binding||this.revision()<0)return;
    const binding=this.binding;
    if(!binding.revoked)this.publish('offline','');
    const seq=++this.sequence;
    void this.reconnect(seq,binding);
  }
  private retry():void {
    if(!this.binding||this.revision()<0)return;
    this.delay=setTimeout(()=>{this.delay=-1;this.wake();},2200);
  }
  private lost(error:Error):void {
    this.cancel();
    if(error.message==='PAIR_REVOKED'){
      try{this.save(undefined);this.binding=undefined;}
      catch {this.publish('offline','无法更新配对状态，请重试断开。');return;}
      this.publish('idle','电脑已解除配对。');return;
    }
    if(this.binding&&!this.binding.revoked)this.publish('offline','');
    this.retry();
  }
  private async reconnect(seq:number,binding:PhoneLanBinding):Promise<void> {
    try {
      const client=new PhoneLanClient(binding.address,binding.certificate,binding.token);this.client=client;
      if(binding.revoked){
        await client.revoke();
        if(seq!==this.sequence)return;
        this.save(undefined);this.binding=undefined;this.cancel();this.publish('idle','已解除配对。');return;
      }
      await client.resume();
      await this.loop(seq,client,binding.desktopId,-1,undefined);
    } catch(error) { if(seq===this.sequence)this.lost(error as Error); }
  }
  async connect(offer:PhoneLanOffer):Promise<void> {
    if(this.binding){
      if(this.binding.revoked){this.publish('idle','正在向原电脑确认断开。请保持电脑工作台运行。');this.wake();}
      return;
    }
    this.cancel();const seq=++this.sequence;this.publish('joining','');
    try {
      const client=new PhoneLanClient(offer.address,offer.certificate);this.client=client;
      const token=await client.claim(offer);
      if(seq!==this.sequence){client.close('end');return;}
      const next:PhoneLanBinding={address:offer.address,desktopId:offer.desktopId,certificate:offer.certificate,token:token,revoked:false};
      this.save(next);this.binding=next;
      await this.loop(seq,client,offer.desktopId,-1,undefined);
    } catch {
      if(seq===this.sequence){this.cancel('end');this.publish('idle','未能建立配对。请检查局域网和电脑工作台，再生成新码。');}
    }
  }
  async beginPicker():Promise<boolean> {
    const client=this.client;
    if(!client||!this.binding||this.binding.revoked||this.pickerPaused||this.revision()<0)return false;
    const seq=++this.sequence;
    if(this.delay!==-1){clearTimeout(this.delay);this.delay=-1;}
    try {
      if(!await client.pausePicker())throw new Error('PAUSE_FAILED');
      if(seq!==this.sequence)return false;
      this.pickerPaused=true;return true;
    }catch(error) {
      if(seq===this.sequence)this.lost(error as Error);
      return false;
    }
  }
  finishPicker():void {
    if(!this.pickerPaused||this.revision()<0||!this.client||!this.binding)return;
    this.pickerPaused=false;
    void this.loop(this.sequence,this.client,this.binding.desktopId,-1,undefined,true);
  }
  private async loop(seq:number,client:PhoneLanClient,desktopId:string,last:number,result?:PhoneLanResult,resume:boolean=false):Promise<void> {
    if(seq!==this.sequence)return;
    try {
      const revision=this.revision();if(revision<0)throw new Error('LOCAL_NOT_AVAILABLE');
      const snapshot=revision===last&&!this.stale?undefined:this.snapshot();
      this.stale=false;
      if(revision!==last&&!snapshot)throw new Error('LOCAL_NOT_AVAILABLE');
      const received=await client.poll(snapshot,result,resume);
      const job=received.job;
      if(seq!==this.sequence)return;
      if(last<0)this.publish('connected','');
      const attachment=received.attachment;
      if(attachment&&this.revision()>=0)void client.upload(attachment,this.attachment).catch(()=>{});
      let reply:PhoneLanResult|undefined=undefined;
      if(job){
        const digest=job.kind==='command'?await phoneLanDigest(job):'';
        if(seq!==this.sequence||this.revision()<0)return;
        try {reply=this.execute(desktopId,job,digest);} catch {reply={id:job.id,code:'INVALID_ARGUMENT',entityId:''};}
        if(reply)reply.ticket=job.ticket;
      }
      this.delay=setTimeout(()=>{this.delay=-1;void this.loop(seq,client,desktopId,revision,reply);},job?0:400);
    } catch(error) {if(seq===this.sequence)this.lost(error as Error);}
  }
}
