import { MyLifeGuideState, emptyMyLife } from './MyLifeGuide';
import { util } from '@kit.ArkTS';
import { fileIo as fs } from '@kit.CoreFileKit';
import { freshBook } from './Journal';
import { decodeLifeState } from './LifeSnapshot';
import { LifeRepository, LifeStoredState, storedLife } from './LifeContracts';
import { LifeDesignPreferences, defaultDesignPreferences, exportDesignPreferences, importDesignPreferences } from './DesignPreferences';

// Load old snapshots without rewriting them. Business data, permissions, audit and
// events are written together via the same temp-file flush and atomic replacement.
export class LifeStore implements LifeRepository {
  private directory: string;
  constructor(directory: string) { this.directory = directory; }
  private path(): string { return this.directory + '/this-life-v1.json'; }
  load(): LifeStoredState {
    if (!fs.accessSync(this.path())) return storedLife(freshBook());
    return decodeLifeState(fs.readTextSync(this.path()));
  }
  save(state: LifeStoredState): void {
    saveTextAtomically(this.path(), JSON.stringify(state));
  }
}

// Device-only preferences intentionally do not participate in journal snapshots/sync.
export class LifeDesignStore {
  private configPath: string;
  constructor(directory: string) { this.configPath = directory + '/this-life-design-v1.json'; }
  load(): LifeDesignPreferences {
    if (!fs.accessSync(this.configPath)) return defaultDesignPreferences();
    return importDesignPreferences(fs.readTextSync(this.configPath));
  }
  save(prefs: LifeDesignPreferences): void { saveTextAtomically(this.configPath, exportDesignPreferences(prefs)); }
}

// User-controlled onboarding answers and draft selections stay on this device.
export class MyLifeGuideStore {
  private path:string;
  constructor(directory:string){this.path=directory+'/this-life-my-life-v1.json';}
  load():MyLifeGuideState {
    if(!fs.accessSync(this.path))return emptyMyLife();
    const state=JSON.parse(fs.readTextSync(this.path)) as MyLifeGuideState;
    if(state.version!==1||!state.profile||!Number.isInteger(state.step)||!Array.isArray(state.draft)||!Array.isArray(state.pending)||!Array.isArray(state.ignored)||!state.excluded)throw new Error('无法读取生活情况');
    return state;
  }
  save(state:MyLifeGuideState):void {saveTextAtomically(this.path,JSON.stringify(state));}
}

export function saveTextAtomically(path: string, text: string): void {
  const tmp = path + '.tmp';
  const f = fs.openSync(tmp, fs.OpenMode.CREATE | fs.OpenMode.TRUNC | fs.OpenMode.WRITE_ONLY);
  try {
    const bytes = new util.TextEncoder().encodeInto(text);
    const written = fs.writeSync(f.fd, bytes.buffer);
    if (written !== bytes.byteLength) throw new Error('写入失败');
    fs.fsyncSync(f.fd);
  } finally { fs.closeSync(f.fd); }
  fs.renameSync(tmp, path);
}
