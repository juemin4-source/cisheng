import { abilityAccessCtrl, common } from '@kit.AbilityKit';
import { camera, cameraPicker } from '@kit.CameraKit';
import { fileIo as fs, fileUri, picker } from '@kit.CoreFileKit';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { media } from '@kit.MediaKit';
import { chatAssetPattern } from './Chat';
import { key } from './Journal';

export function mediaPath(dir:string,id:string):string{return chatAssetPattern.test(id)?dir+'/chat-media-'+id:'';}
export function nativeMediaExists(dir:string,id:string):boolean{
  const path=mediaPath(dir,id);if(!path)return false;
  try{return fs.accessSync(path);}catch{return false;}
}
export function mediaUri(dir:string,id:string):string{return nativeMediaExists(dir,id)?fileUri.getUriFromPath(mediaPath(dir,id)):'';}
function removeTemporary(path:string):void{if(path)try{fs.unlinkSync(path);}catch{/* No published reference. */}}

async function importMp4(ctx:common.UIAbilityContext,uri:string,extension:string):Promise<string>{
  const src=await fs.open(uri,fs.OpenMode.READ_ONLY);let temp='';
  try{
    const size=(await fs.stat(src.fd)).size;
    if(size<12||size>64*1024*1024)throw new Error('媒体超出大小范围');
    const bytes=new ArrayBuffer(size);
    if(await fs.read(src.fd,bytes)!==size)throw new Error('媒体内容不完整');
    const b=new Uint8Array(bytes);
    if(b[4]!==102||b[5]!==116||b[6]!==121||b[7]!==112)throw new Error('仅支持 MP4 媒体');
    const digest=cryptoFramework.createMd('SHA256');await digest.update({data:b});
    let hash='';for(const value of (await digest.digest()).data)hash+=value.toString(16).padStart(2,'0');
    const id=hash+'.'+extension;if(nativeMediaExists(ctx.filesDir,id))return id;
    const destination=mediaPath(ctx.filesDir,id);temp=destination+'.'+key()+'.tmp';
    const out=await fs.open(temp,fs.OpenMode.WRITE_ONLY|fs.OpenMode.CREATE|fs.OpenMode.TRUNC);
    try{if(await fs.write(out.fd,bytes)!==size)throw new Error('媒体写入不完整');await fs.fsync(out.fd);}finally{await fs.close(out.fd);}
    await fs.rename(temp,destination);temp='';return id;
  }finally{await fs.close(src.fd);removeTemporary(temp);}
}
export async function takeChatVideo(ctx:common.UIAbilityContext):Promise<string>{
  const r=await cameraPicker.pick(ctx,[cameraPicker.PickerMediaType.VIDEO],{cameraPosition:camera.CameraPosition.CAMERA_POSITION_BACK,videoDuration:30});
  if(r.resultCode!==0||!r.resultUri)return '';
  if(r.mediaType!==cameraPicker.PickerMediaType.VIDEO)throw new Error('没有返回视频');
  return importMp4(ctx,r.resultUri,'vmp4');
}

export async function exportChatMedia(ctx:common.UIAbilityContext,id:string,kind:string):Promise<boolean>{
  if(!nativeMediaExists(ctx.filesDir,id))throw new Error('媒体不在本机');
  const uris=await new picker.DocumentViewPicker(ctx).save({newFileNames:[(kind==='voice'?'语音':'视频')+'-'+id.slice(0,8)+'.'+
    (id.endsWith('webm')?'webm':id.endsWith('.ogg')?'ogg':kind==='voice'?'m4a':'mp4')]});
  if(!uris.length)return false;
  const f=await fs.open(uris[0],fs.OpenMode.READ_WRITE|fs.OpenMode.TRUNC);
  try{await fs.copyFile(mediaPath(ctx.filesDir,id),f.fd);return true;}finally{await fs.close(f.fd);}
}

export function voiceDraftPath(dir:string,id:string):string{
  return /^[a-z0-9]+-[a-z0-9]+$/.test(id)?dir+'/voice-draft-'+id+'.mp4':'';
}
export class LocalVoice {
  private recorder:media.AVRecorder|undefined;
  private handle:fs.File|undefined;
  private temp:string='';private id:string='';
  async start(ctx:common.UIAbilityContext,allowed:()=>boolean):Promise<boolean>{
    const result=await abilityAccessCtrl.createAtManager().requestPermissionsFromUser(ctx,['ohos.permission.MICROPHONE']);
    if(result.authResults[0]!==0||!allowed())return false;
    this.id=key();this.temp=voiceDraftPath(ctx.filesDir,this.id);
    try{
      this.handle=await fs.open(this.temp,fs.OpenMode.READ_WRITE|fs.OpenMode.CREATE|fs.OpenMode.TRUNC);
      const recorder=await media.createAVRecorder();this.recorder=recorder;
      await recorder.prepare({audioSourceType:media.AudioSourceType.AUDIO_SOURCE_TYPE_MIC,
        profile:{audioBitrate:64000,audioChannels:1,audioCodec:media.CodecMimeType.AUDIO_AAC,audioSampleRate:48000,fileFormat:media.ContainerFormatType.CFT_MPEG_4A},url:'fd://'+this.handle.fd});
      if(!allowed()){await this.cancel();return false;}
      await recorder.start();return true;
    }catch{await this.cancel();throw new Error('未能开始录音');}
  }
  async preview():Promise<string>{
    if(!this.recorder)return '';
    await this.recorder.stop();await this.closeHandles();return this.id;
  }
  async store(ctx:common.UIAbilityContext):Promise<string>{return this.temp&&!this.recorder?await importMp4(ctx,this.temp,'mp4'):'';}
  private async closeHandles():Promise<void>{
    const r=this.recorder,h=this.handle;this.recorder=undefined;this.handle=undefined;
    try{if(r)await r.release();}catch{/* Already stopped. */}
    try{if(h)await fs.close(h.fd);}catch{/* Already closed. */}
  }
  async cancel():Promise<void>{
    const p=this.temp;this.temp='';this.id='';await this.closeHandles();removeTemporary(p);
  }
}
