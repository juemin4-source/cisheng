// Native HTML controls for the shared PresetField descriptions. Each reader
// produces the same string representation as the ArkUI form, not a second fact.
export function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
export function button(text,click){const b=el('button',text);b.type='button';b.onclick=click;return b;}
function input(type,initial=''){const n=el('input');n.type=type;n.value=initial;return n;}
function labelled(parent,text,control){const l=el('label');l.append(el('span',text),control);parent.append(l);return control;}
const lists=new Set(['travelItems','planList','areaList','timeSlots','shares']);
const multi=new Set(['multiChoice','objects','dreams','policies','presetLinks']);
function listField(parent,f,presetId){
  const outer=el('fieldset'), body=el('div'), rows=[];
  outer.append(el('legend',f.label),body);parent.append(outer);
  const travel=f.kind==='travelItems',slot=f.kind==='timeSlots',share=f.kind==='shares',area=f.kind==='areaList';
  const named=!slot||presetId==='LS-239';
  function add(row={}){
    const line=el('div');line.className='scene-list-row';const name=named?labelled(line,share?'参与人':slot?'餐次':'名称',input('text',row.label??row.name??'')):null;
    const value=f.kind==='planList'?null:labelled(line,travel?'提前小时':area?'间隔天数':share?'比例 %':'时点',input(slot?'time':'number',row.hours??row.days??(area?'7':'')));
    if(name){name.required=true;name.maxLength=80;}if(value){value.required=true;if(!slot){value.min=area?'1':'0';if(share)value.step='any';}}
    const item={line,name,value};rows.push(item);line.append(button('移除',()=>{rows.splice(rows.indexOf(item),1);line.remove();}));body.append(line);
  }
  let seed=[];try{seed=JSON.parse(f.initial??'[]');}catch{/* Optional series can also start blank. */}
  if(Array.isArray(seed)&&seed.length)seed.forEach(add);else if(!f.optional)add();outer.append(button('＋ 添加一项',()=>add()));
  return ()=>rows.length?JSON.stringify(rows.map(({name,value},i)=>travel?{label:name.value,hours:value.value}:{id:String(i+1),name:name?.value??'',days:value?.value??''})):'';
}
function field(parent,f,presetId){
  if(lists.has(f.kind))return listField(parent,f,presetId);
  const label=f.label+(f.optional?'（选填）':'');
  if(f.options){
    if(multi.has(f.kind)){
      const group=el('fieldset'), chosen=(f.initial??'').split(','), entries=[];group.append(el('legend',label));
      for(const o of f.options){const box=input('checkbox');box.checked=chosen.includes(o.id);labelled(group,o.label,box);entries.push([box,o.id]);}
      if(!entries.length)group.append(el('p','当前没有可选项。'));parent.append(group);return ()=>entries.filter(([box])=>box.checked).map(([,id])=>id).join(',');
    }
    const select=el('select');select.append(new Option(f.optional?'不选择':'请选择',''));for(const o of f.options)select.append(new Option(o.label,o.id));
    select.value=f.initial??'';select.required=!f.optional;labelled(parent,label,select);return ()=>select.value;
  }
  if(f.kind==='date'){
    const date=input('datetime-local');date.step='1';const fallback=['now','keep'].includes(f.initial)?f.initial:'';
    if(Number(f.initial)>0){const d=new Date(Number(f.initial));date.value=new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,19);}
    date.required=!f.optional&&!fallback;labelled(parent,label,date);
    if(fallback)parent.append(el('small',fallback==='keep'?'不填保留原时间。':'不填使用确认时的时间。'));
    return ()=>date.value?String(new Date(date.value).getTime()):fallback;
  }
  const n=f.kind==='longtext'?el('textarea'):input(f.kind==='number'?'number':'text');n.value=f.initial??'';n.required=!f.optional;
  if(f.kind==='number'){n.step=f.dayRange?'1':'any';if(f.dayRange){n.min=f.dayRange.min;n.max=f.dayRange.max;}}
  else n.maxLength=f.kind==='longtext'?2000:4000;
  labelled(parent,label,n);return ()=>n.value;
}
export function formFields(parent,fields,presetId){const readers=fields.map(f=>[f,field(parent,f,presetId)]);return ()=>Object.fromEntries(readers.map(([f,read])=>{
  const v=read();if(!v&&!f.optional)throw Error('请填写「'+f.label+'」。');return [f.key,v];}));}
