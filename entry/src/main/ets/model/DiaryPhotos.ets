import { camera, cameraPicker } from '@kit.CameraKit';
import { common } from '@kit.AbilityKit';
import { fileIo as fs, fileUri, picker } from '@kit.CoreFileKit';
import { photoAccessHelper } from '@kit.MediaLibraryKit';
import { cryptoFramework } from '@kit.CryptoArchitectureKit';
import { image } from '@kit.ImageKit';
import { mailImagePattern } from './Mail';
import { key } from './Journal';

function picturePath(dir: string, id: string): string { return dir + '/diary-image-' + id; }
export function diaryPhotoExists(dir: string, id: string): boolean {
  if (!mailImagePattern.test(id)) return false;
  try { return fs.accessSync(picturePath(dir, id)); } catch { return false; }
}
export function diaryPhotoUri(dir: string, id: string): string {
  return diaryPhotoExists(dir,id) ? fileUri.getUriFromPath(picturePath(dir,id)) : '';
}
export async function exportPhoto(ctx:common.UIAbilityContext,id:string):Promise<boolean>{
  if(!diaryPhotoExists(ctx.filesDir,id))throw new Error('照片不在本机');
  const extension=id.slice(id.lastIndexOf('.')+1);
  const uris=await new picker.DocumentViewPicker(ctx).save({newFileNames:['照片-'+id.slice(0,8)+'.'+extension]});
  if(!uris.length)return false;
  const f=await fs.open(uris[0],fs.OpenMode.READ_WRITE|fs.OpenMode.TRUNC);
  try{await fs.copyFile(picturePath(ctx.filesDir,id),f.fd);return true;}finally{await fs.close(f.fd);}
}
function extension(b: Uint8Array): string {
  if (b.length < 16) return '';
  if (b[0]===137 && b[1]===80 && b[2]===78 && b[3]===71 && b[4]===13 && b[5]===10 && b[6]===26 && b[7]===10) return 'png';
  if (b[0]===255 && b[1]===216 && b[2]===255) return 'jpg';
  if (b[0]===82 && b[1]===73 && b[2]===70 && b[3]===70 && b[8]===87 && b[9]===69 && b[10]===66 && b[11]===80) return 'webp';
  return '';
}
export async function pickDiaryPhoto(ctx: common.UIAbilityContext): Promise<string> {
  const chosen = await new photoAccessHelper.PhotoViewPicker().select({
    MIMEType: photoAccessHelper.PhotoViewMIMETypes.IMAGE_TYPE, maxSelectNumber: 1
  });
  if (!chosen.photoUris.length) return '';
  return importPhoto(ctx,chosen.photoUris[0]);
}
const CHAT_PHOTO_LIMIT_MB=24;
export async function pickChatPhotos(): Promise<string[]> {
  const selected=await new photoAccessHelper.PhotoViewPicker().select({
    MIMEType:photoAccessHelper.PhotoViewMIMETypes.IMAGE_TYPE,maxSelectNumber:100,isSearchSupported:true
  });
  return selected.photoUris.slice(0,100);
}
export async function importChatPhoto(ctx:common.UIAbilityContext,uri:string):Promise<string>{
  return importPhoto(ctx,uri,CHAT_PHOTO_LIMIT_MB);
}
export async function takeChatPhoto(ctx:common.UIAbilityContext):Promise<string>{
  const r=await cameraPicker.pick(ctx,[cameraPicker.PickerMediaType.PHOTO],{cameraPosition:camera.CameraPosition.CAMERA_POSITION_BACK});
  if(r.resultCode!==0||!r.resultUri)return '';
  if(r.mediaType!==cameraPicker.PickerMediaType.PHOTO)throw new Error('没有返回照片。');
  return importChatPhoto(ctx,r.resultUri);
}
async function importPhoto(ctx:common.UIAbilityContext,uri:string,limitMB:number=6):Promise<string>{
  const f = await fs.open(uri,fs.OpenMode.READ_ONLY);
  let bytes: ArrayBuffer = new ArrayBuffer(0);
  try {
    const size = (await fs.stat(f.fd)).size;
    if (size < 16) throw new Error('没有读到有效照片。');
    if (size > limitMB * 1024 * 1024) throw new Error('请选择不超过 '+limitMB+' MB 的照片。');
    bytes = new ArrayBuffer(size);
    if (await fs.read(f.fd, bytes) !== size) throw new Error('照片读取不完整，请重试。');
  } finally { await fs.close(f); }
  const ext = extension(new Uint8Array(bytes));
  if (!ext) throw new Error('目前支持 JPEG、PNG 和 WebP 照片。');
  const src = image.createImageSource(bytes);
  try {
    const info = await src.getImageInfo();
    if (!info.size.width || !info.size.height || info.size.width * info.size.height > 40000000) {
      throw new Error('照片分辨率过大，请缩小后再试。');
    }
  } finally { await src.release(); }
  const md = cryptoFramework.createMd('SHA256');
  await md.update({ data: new Uint8Array(bytes) });
  let hash = '';
  for (const b of (await md.digest()).data) hash += b.toString(16).padStart(2,'0');
  const id = hash + '.' + ext;
  if (!diaryPhotoExists(ctx.filesDir,id)) {
    const path = picturePath(ctx.filesDir,id), temp = path + '.' + key() + '.tmp';
    try {
      const dest = await fs.open(temp, fs.OpenMode.WRITE_ONLY | fs.OpenMode.CREATE | fs.OpenMode.TRUNC);
      try {
        if (await fs.write(dest.fd,bytes) !== bytes.byteLength) throw new Error('照片写入不完整，请重试。');
        await fs.fsync(dest.fd);
      } finally { await fs.close(dest); }
      await fs.rename(temp,path);
    } finally { try { if (fs.accessSync(temp)) fs.unlinkSync(temp); } catch { /* no journal references the temporary file */ } }
  }
  return id;
}
