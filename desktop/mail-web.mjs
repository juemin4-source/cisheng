import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { mailImagePattern } from '../entry/src/main/ets/model/Mail.ts';

export const maxMailImage = 6 * 1024 * 1024;
const mime = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
function imageType(bytes) {
  if (bytes.length < 24) return '';
  if (bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')) && bytes.toString('ascii',12,16)==='IHDR') return 'png';
  if (bytes[0]===255 && bytes[1]===216 && bytes[2]===255 && bytes.at(-2)===255 && bytes.at(-1)===217) return 'jpg';
  if (bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP' && /^VP8[ LX]?$/.test(bytes.toString('ascii',12,16))) return 'webp';
  return '';
}
export function privateMailImages(directory) {
  const folder=join(directory,'mail-images');
  const matches=id=>typeof id==='string' && mailImagePattern.test(id);
  return {
    exists: id => matches(id) && existsSync(join(folder,id)),
    save(bytes, contentType) {
      const type=imageType(bytes);
      if (!type || contentType!==mime[type]) return '';
      const id=createHash('sha256').update(bytes).digest('hex')+'.'+type;
      mkdirSync(folder,{ recursive:true });
      try { writeFileSync(join(folder,id),bytes,{ flag:'wx',mode:0o600 }); }
      catch(error) { if (error.code!=='EEXIST') throw error; }
      return id;
    },
    read(id) {
      if (!matches(id)) return;
      try { return { bytes:readFileSync(join(folder,id)), type:mime[id.split('.')[1]] }; }
      catch(error) { if (error.code!=='ENOENT') throw error; }
    },
  };
}
const fields = {
  open_diary: ['diaryDay'], create_special_diary: ['diaryDay','templateId'],
  update_diary_draft: ['targetId','expectedDiaryRevision','diaryContent'], save_diary_page: ['targetId','expectedDiaryRevision','diaryContent'],
  discard_diary_draft: ['targetId','expectedDiaryRevision'], select_diary_template: ['expectedMailRevision','templateId','customTemplate','done','expectedDiaryRevision'],
  save_mail_preferences: ['expectedMailRevision','mailPreferences','customTemplate','done','expectedDiaryRevision'], mark_diary_source: ['targetId','done'],
  exclude_recall_source: ['targetId','done'], remove_mail_source: ['targetId'], purge_mail_source: ['targetId','done'],
  read_letter: ['targetId'], move_letter: ['targetId','letterFolder'], star_letter: ['targetId','done'],
  update_future_draft: ['expectedMailRevision','futureContent'], schedule_letter: ['expectedMailRevision','futureContent'],
  reschedule_letter: ['targetId','diaryDay'], cancel_letter: ['targetId'],
};
export function mailCommand(body) {
  if (!body || Array.isArray(body) || typeof body!=='object' || !Object.hasOwn(fields,body.op)) return;
  const allowed=fields[body.op];
  if (Object.keys(body).some(name=>name!=='op'&&!allowed.includes(name))) return;
  for (const name of ['targetId','diaryDay','templateId','letterFolder']) {
    if (Object.hasOwn(body,name) && (typeof body[name]!=='string'||body[name].length>100)) return;
  }
  for (const name of ['expectedDiaryRevision','expectedMailRevision']) {
    if (Object.hasOwn(body,name) && (!Number.isSafeInteger(body[name])||body[name]<0)) return;
  }
  for (const name of ['customTemplate','diaryContent','futureContent','mailPreferences']) {
    if (Object.hasOwn(body,name) && (!body[name]||typeof body[name]!=='object'||Array.isArray(body[name]))) return;
  }
  if (Object.hasOwn(body,'done')&&typeof body.done!=='boolean') return;
  return body;
}
