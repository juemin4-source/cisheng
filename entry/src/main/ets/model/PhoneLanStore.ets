import { fileIo as fs } from '@kit.CoreFileKit';
import { saveTextAtomically } from './LifeStore';
import { PhoneLanBinding, parsePhoneLanOffer } from './PhoneLan';

// App-private connection preferences; never part of a journal snapshot or export.
export class PhoneLanStore {
  private readonly path:string;
  constructor(directory:string) { this.path=directory+'/this-life-computer-link-v1.json'; }
  load():PhoneLanBinding|undefined {
    if(!fs.accessSync(this.path))return undefined;
    const binding=JSON.parse(fs.readTextSync(this.path)) as PhoneLanBinding|null;
    if(!binding)return undefined;
    if(typeof binding.token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(binding.token)||typeof binding.revoked!=='boolean'||
      !parsePhoneLanOffer('thislife-lan:2:'+binding.address+':'+binding.desktopId+':'+binding.token+':'+binding.certificate)){
      throw new Error('INVALID_BINDING');
    }
    if(binding.attachmentIds&&(!Array.isArray(binding.attachmentIds)||binding.attachmentIds.length>500||binding.attachmentIds.some(id=>typeof id!=='string'||!/^[A-Za-z0-9_:-]{1,100}$/.test(id))))throw new Error('INVALID_BINDING');
    return binding;
  }
  save(binding:PhoneLanBinding|undefined):void { saveTextAtomically(this.path,JSON.stringify(binding??null)); }
}
