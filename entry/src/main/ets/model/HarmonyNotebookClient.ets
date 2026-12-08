import { util } from '@kit.ArkTS';
import { BusinessError } from '@kit.BasicServicesKit';
import { asset } from '@kit.AssetStoreKit';
import { rcp } from '@kit.RemoteCommunicationKit';
import { fileIo as fs } from '@kit.CoreFileKit';
import { saveTextAtomically } from './LifeStore';
import { HarmonyBinding, HarmonyPairLink, HarmonyPairBody, HarmonyPairReply, HarmonyDraftWrite, readHarmonyBinding, readHarmonyDraft, harmonySecret } from './HarmonyConnection';

export interface HarmonyNetworkReply { status: number; body: string }

export class HarmonyBindingStore {
  private path: string;
  private pendingPath: string;
  constructor(directory: string) { this.path=directory+'/shared-notebook-v1.json'; this.pendingPath=directory+'/shared-notebook-pending-v1.json'; }
  load(): HarmonyBinding | undefined {
    if (!fs.accessSync(this.path)) return undefined;
    return readHarmonyBinding(JSON.parse(fs.readTextSync(this.path)) as HarmonyBinding);
  }
  save(binding: HarmonyBinding): void { saveTextAtomically(this.path,JSON.stringify(binding)); }
  pending(): HarmonyDraftWrite | undefined {
    if (!fs.accessSync(this.pendingPath)) return undefined;
    return readHarmonyDraft(JSON.parse(fs.readTextSync(this.pendingPath)) as HarmonyDraftWrite);
  }
  stage(draft: HarmonyDraftWrite): void { saveTextAtomically(this.pendingPath,JSON.stringify(draft)); }
  clearPending(): void { if (fs.accessSync(this.pendingPath)) fs.unlinkSync(this.pendingPath); }
}

function alias(deviceId: string): asset.AssetMap {
  const query: asset.AssetMap=new Map<asset.Tag, asset.Value>();
  query.set(asset.Tag.ALIAS, new util.TextEncoder().encodeInto('life-harmony:' + deviceId));
  return query;
}
export async function storeHarmonyToken(deviceId: string, token: string): Promise<void> {
  const attributes=alias(deviceId);
  attributes.set(asset.Tag.SECRET,new util.TextEncoder().encodeInto(token));
  attributes.set(asset.Tag.SYNC_TYPE,asset.SyncType.NEVER);
  await asset.add(attributes);
}
export async function loadHarmonyToken(deviceId: string): Promise<string> {
  const query=alias(deviceId);
  query.set(asset.Tag.RETURN_TYPE,asset.ReturnType.ALL);
  try {
    const results=await asset.query(query);
    const bytes=results[0]?.get(asset.Tag.SECRET);
    if (bytes instanceof Uint8Array) {
      const token=util.TextDecoder.create('utf-8').decodeToString(bytes);
      if (harmonySecret(token)) return token;
    }
    return '';
  } catch (err) {
    if ((err as BusinessError).code === asset.ErrorCode.NOT_FOUND) return '';
    throw new Error('shared notebook credential unreadable');
  }
}
export async function removeHarmonyToken(deviceId: string): Promise<void> {
  try { await asset.remove(alias(deviceId)); } catch { /* An obsolete credential cannot become the current binding. */ }
}

async function httpsRequest(origin: string, path: string, body: string, notebookId: string, token: string, requestId: string): Promise<HarmonyNetworkReply> {
  // Keep OS certificate/hostname verification; never follow redirects with a code or credential.
  const session=rcp.createSession({requestConfiguration:{transfer:{autoRedirect:false,timeout:{connectMs:4500,transferMs:8500}}}});
  try {
    const headers: rcp.RequestHeaders = { 'accept':'application/json' };
    if (body) headers['content-type']='application/json';
    if (token) { headers['authorization']='LifeHarmony '+token; headers['x-life-notebook']=notebookId; }
    if (requestId) headers['x-life-request-id']=requestId;
    const req=new rcp.Request(origin+'/native/v1/'+path,body?'POST':'GET',headers,body||undefined);
    const response=await session.fetch(req);
    const raw=response.toString()??'';
    if (raw.length > 4*1024*1024) throw new Error('shared response too large');
    return {status:response.statusCode,body:raw};
  } finally { session.close(); }
}

export async function pairHarmony(link: HarmonyPairLink): Promise<HarmonyNetworkReply> {
  const body: HarmonyPairBody={ notebookId:link.notebookId, code:link.code };
  return httpsRequest(link.origin,'pair',JSON.stringify(body),'','','');
}
export function readPairReply(result: HarmonyNetworkReply, link: HarmonyPairLink): HarmonyPairReply {
  const reply=JSON.parse(result.body) as HarmonyPairReply;
  const binding: HarmonyBinding={ origin:link.origin, notebook:reply.notebook, deviceId:reply.deviceId };
  if (reply.code !== 'OK' || readHarmonyBinding(binding).notebook.id !== link.notebookId || !harmonySecret(reply.token)) throw new Error('bad pairing reply');
  return reply;
}

export class HarmonyNotebookClient {
  private binding: HarmonyBinding;
  private token: string;
  constructor(binding: HarmonyBinding, token: string) { this.binding=binding; this.token=token; }
  request(path: string, body: string='', requestId: string=''): Promise<HarmonyNetworkReply> {
    return httpsRequest(this.binding.origin,path,body,this.binding.notebook.id,this.token,requestId);
  }
}
