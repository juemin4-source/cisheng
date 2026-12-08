import { common } from '@kit.AbilityKit';
import { fileIo as fs, picker, fileUri } from '@kit.CoreFileKit';
import { key } from './Journal';
export function nativeAttachmentExists(dir:string,id:string):boolean {
  if (!/^[a-z0-9]+-[a-z0-9]+$/.test(id)) return false;
  try {return fs.accessSync(dir+'/att-'+id);} catch {return false;}
}
export interface StoredAttachment { name: string; id: string }
export async function pickChatDocuments(context: common.UIAbilityContext): Promise<string[]> {
  return (await new picker.DocumentViewPicker(context).select({maxSelectNumber:100})).slice(0,100);
}
export async function importChatDocument(context: common.UIAbilityContext,uri:string): Promise<StoredAttachment> {
  const name=new fileUri.FileUri(uri).name.slice(0,255)||'文件';
  const id=key(), dest=context.filesDir+'/att-'+id;
  const src=await fs.open(uri,fs.OpenMode.READ_ONLY);
  try {
    if ((await fs.stat(src.fd)).size>64*1024*1024) throw new Error('文件超过 64 MB');
    await fs.copyFile(src.fd,dest);
  } catch(err) {
    await discardChatDocument(context,id);
    throw err as Error;
  } finally { await fs.close(src); }
  return {name:name,id:id};
}
export async function discardChatDocument(context: common.UIAbilityContext,id:string): Promise<void> {
  try { await fs.unlink(context.filesDir+'/att-'+id); } catch { /* No usable copy to discard. */ }
}
export async function exportDocument(context: common.UIAbilityContext, id: string, name: string): Promise<boolean> {
  if(!/^[a-z0-9]+-[a-z0-9]+$/.test(id))throw new Error('无效附件');
  if(!nativeAttachmentExists(context.filesDir,id))throw new Error('附件不在本机');
  const uris=await new picker.DocumentViewPicker(context).save({newFileNames:[name]}); if(!uris.length)return false;
  const f=fs.openSync(uris[0],fs.OpenMode.READ_WRITE|fs.OpenMode.TRUNC);
  try { await fs.copyFile(context.filesDir+'/att-'+id,f.fd); } finally { fs.closeSync(f.fd); } return true;
}
