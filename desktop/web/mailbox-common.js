import { isLifeV02, lifeAmbient, lifeAvatar } from './workspace.js';

export const clone = value => structuredClone(value);
export function h(tag, cls, ...parts) {
  const el=document.createElement(tag);
  if (cls) el.className=cls;
  for (const part of parts.flat(Infinity)) if (part!==null && part!==undefined && part!==false) el.append(part);
  return el;
}
export const small=(...p)=>h('small','mail-muted',...p);
export const row=(...p)=>h('div','mail-row',...p);
export const stack=(...p)=>h('div','mail-stack',...p);
export const card=(...p)=>h('div','mail-card',...p);
export const para=(...p)=>h('p','mail-prose',...p);
export function button(label, action, cls='mail-button') {
  const b=h('button',cls,label); b.type='button'; b.addEventListener('click',action); return b;
}
export function active(label, yes, action) { const b=button(label,action); b.setAttribute('aria-pressed',String(yes)); return b; }
export function link(title, detail, action, glyph='') {
  return button([glyph?h('span','mail-glyph',glyph):null,h('span','mail-link-copy',h('strong','',title),detail?small(detail):null),h('span','mail-chevron','›')],action,'mail-link');
}
export const picture=(name, cls='mail-art')=>{ const i=h('img',cls); i.src=`/mail/${name}.png`; i.alt=''; return i; };
export function mailHero(legacy, content, ambient = 'dusk', symbol) {
  const art = !isLifeV02() ? picture(legacy) : symbol ? lifeAvatar(symbol, 'mail-source-art') :
    document.getElementById('life-envelope-template').content.cloneNode(true);
  return lifeAmbient(h('div', 'mail-hero', art, content), ambient);
}
export function photo(id,name='') { const img=h('img','mail-photo'); img.loading='lazy'; img.src=`/ui/v2/mail/image?id=${encodeURIComponent(id)}`; img.alt=name; return img; }
const dateFmt=new Intl.DateTimeFormat('zh-CN',{dateStyle:'full',timeZone:'UTC'});
export const printed=day=>day?dateFmt.format(new Date(day+'T12:00:00Z')):'';
export const minText=(ms)=>{const n=Math.floor(ms/60000);return ms>0&&!n?'不足 1 分钟':`${Math.floor(n/60)} 小时 ${n%60} 分钟`;};
export function control(label,value,type,update,options={}) {
  const input=h(type==='multiline'?'textarea':'input','mail-field');
  if (type==='multiline') input.rows=options.rows??3; else input.type=type;
  input.value=value??'';
  for (const [k,v] of Object.entries(options)) if (k!=='rows') input[k]=v;
  input.addEventListener('input',()=>update(input.value));
  return h('label','mail-label',label,input);
}
export function check(label,value,update,detail='') {
  const input=h('input',''); input.type='checkbox'; input.checked=value;
  input.addEventListener('change',()=>update(input.checked));
  return h('label','mail-check',h('span','mail-grow',label,detail?small(detail):null),input);
}
export function select(label, value, choices, update) {
  const el=h('select','mail-field');
  for (const [k,v] of choices) { const o=h('option','',v); o.value=k; el.append(o); }
  el.value=value; el.addEventListener('change',()=>update(el.value));
  return h('label','mail-label',label,el);
}
export function details(label,...content) { return h('details','mail-details',h('summary','',label),content); }
export function mark(label) { return h('span','mail-tag',label); }
export function empty(label) { return h('div','mail-empty',label); }
export function summary(content) {
  return content?.sections.flatMap(s=>s.blocks.map(b=>b.text||b.caption||b.sources?.[0]?.title||b.name||'')).filter(Boolean).join(' · ').slice(0,110)||
    content?.extraAnswer||content?.recipient||'';
}
export function hasContent(content) {
  return !!(content?.mood||content?.recipient?.trim()||content?.extraAnswer?.trim()||content?.sections.some(s=>s.blocks.some(b=>b.kind!=='text'||b.text?.trim())));
}
export const errText = code => ({CONFLICT:'另一端有新修改，当前草稿未被覆盖。', INVALID_ARGUMENT:'没有保存。请检查日期、必填项、大小或素材授权。',
  BUSY:'另一项保存尚未完成，请稍后重试。', FORBIDDEN:'这条记录不在获准的素材范围内。', NOT_FOUND:'原记录已经不存在。', STORAGE_ERROR:'手帐暂时无法保存。', LOGIN_REQUIRED:'连接已失效，请重新扫码。'})[code] || '暂时连不上手帐，未确认保存。';
