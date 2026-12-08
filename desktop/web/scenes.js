import { el,button,formFields } from './scene-fields.js';
const messages={INVALID_ARGUMENT:'请检查字段值、时间和必填项。',NOT_FOUND:'该场景或记录已不可用。',CONFLICT:'记录已变化。请重新打开详情，核对后再操作。',FORBIDDEN:'尚未批准，或授权已失效。',TRY_LATER:'申请暂满，请稍后再试。',SEPARATE_BROWSER_REQUIRED:'当前浏览器带有配对身份。请在本机另开无痕窗口或独立浏览器配置，打开同一控制页再申请；无需解除配对。',CONSOLE_REQUIRED:'请在本机交互终端启动私有手帐；重定向或后台服务不能批准申请。',STORAGE_ERROR:'未能读取或保存，请检查本机服务。'};
export function setupScenes({request,post,refresh}){
  const $=id=>document.getElementById(id),dialog=$('scene-dialog'),body=$('scene-body'),status=$('scene-status');
  let generation=0,maintenance=false,tab='',reference='',search='',allowed=false,opener,epoch;
  const api=()=>'/ui/v2/owner/'+(maintenance?'maintenance':'scenes')+'/';
  function clear(){
    generation++;
    if(tab){
      const opts=post({});
      void request(api()+'lock',{...opts,keepalive:true,headers:{...opts.headers,'X-Life-Scene-Tab':tab}}).catch(()=>{});
      tab='';
    }
    reference='';search='';body.replaceChildren();status.textContent='';
  }
  function mode(host,nextEpoch){
    if(!host||epoch!==nextEpoch){if(dialog.open)dialog.close();clear();}
    allowed=host;epoch=nextEpoch;for(const id of ['scene-open','scene-maintain'])$(id).hidden=!host;
  }
  async function load(route,render,options){
    const stamp=++generation;status.textContent=route==='access'?'正在申请…':options?'正在保存…':'正在读取…';body.inert=true;
    try{const {payload}=await request(api()+route,{...options,headers:{...options?.headers,'X-Life-Scene-Tab':tab}});
      if(stamp!==generation||!dialog.open||!allowed)return;
      body.inert=false;status.textContent='';render(payload);
    }catch(error){if(stamp!==generation||!dialog.open)return;body.inert=false;status.textContent=messages[error.message]??'请求结果未知，请重开核对，不要重复提交。';
      if(route==='access'||['FORBIDDEN','CONSOLE_REQUIRED','SEPARATE_BROWSER_REQUIRED'].includes(error.message)){unlock();}else if(error.message==='NOT_FOUND'||error.message==='CONFLICT'||options&&!messages[error.message])body.replaceChildren(button('返回目录，重新核对',catalog));}
  }
  function unlock(){
    const renew=button('申请本机控制台批准',begin);
    body.replaceChildren(el('p','必须由启动这本手帐的主人在本机控制台批准。网页不会索取主人凭据。'));
    if(reference){
      body.append(el('p','请只在自己的启动控制台输入以下命令（申请两分钟内有效）：'),el('code','approve '+reference),button('已在控制台批准，进入',catalog));
      renew.textContent='重新申请';
    }
    body.append(renew);
  }
  function begin(){
    clear();tab=crypto.randomUUID();
    load('access',r=>{reference=r.reference;unlock();},post({}));
  }
  function submit(text){const b=el('button',text);b.type='submit';b.className='primary';return b;}
  function catalog(){return load('catalog?q='+encodeURIComponent(search),data=>{
    body.replaceChildren();const form=el('form'),q=el('input');q.type='search';q.maxLength=200;q.placeholder='场景名、类别或编号';q.setAttribute('aria-label','搜索场景');q.value=search;form.className='scene-search';form.append(q,submit('搜索'));form.onsubmit=e=>{e.preventDefault();search=q.value;catalog();};body.append(form);
    const live=el('details');live.open=!search;live.append(el('summary',`已保存 · ${data.instances.length}，处理与历史`));
    if(!data.instances.length)live.append(el('p','还没有记录，先从下面选择场景。'));
    for(const i of data.instances)live.append(button(i.title,()=>show(i.id)));body.append(live);
    function results(title,rows){body.append(el('h3',`${title} · ${rows.length}`));if(!rows.length){body.append(el('p','没有匹配项。'));return;}
      const grid=el('div');grid.className='scene-grid';body.append(grid);let end=0;const more=button('显示更多',next);
      function next(){const start=end;end=Math.min(rows.length,start+36);for(const r of rows.slice(start,end)){const b=button(r.name,()=>setup(r.id));b.append(el('small',`${r.category} · ${r.id.replace('existing:','')}`));grid.append(b);}more.hidden=end>=rows.length;}
      body.append(more);next();}
    results(maintenance?'本人维护项目':'生活场景',data.scenes);if(data.existing.length)results('原版预设',data.existing);
  });}
  const scoped=(route,via)=>{const q=new URLSearchParams();for(const id of via)q.append('via',id);return route+(via.length?(route.includes('?')?'&':'?')+q:'');};
  const back=via=>via.length?button('‹ 返回来源场景',()=>show(via.at(-1),'',via.slice(0,-1))):button('‹ 返回目录',catalog);
  function setup(id,room='',carryTitle,via=[]){load(scoped('setup?entry='+encodeURIComponent(id)+(room?'&room='+encodeURIComponent(room):''),via),d=>{
    body.replaceChildren(back(via),el('h3',d.name),el('p',d.summary));if(d.instances.length){const history=el('details');history.append(el('summary','此聊天的已有记录 · '+d.instances.length));for(const i of d.instances)history.append(button(i.title,()=>show(i.id)));body.append(history);}
    const form=el('form'),name=el('input'),dest=el('select');
    const title=el('label','本次名称'),roomLabel=el('label','所属聊天');name.required=true;name.maxLength=110;name.value=carryTitle??d.name;title.append(name);roomLabel.append(dest);
    for(const r of d.rooms)dest.append(new Option(r.label,r.id));dest.value=d.roomId;dest.disabled=!!via.length;dest.onchange=()=>setup(id,dest.value,name.value);form.append(roomLabel,title);
    const fields=formFields(form,d.fields,d.presetId),installId=crypto.randomUUID();form.append(submit(maintenance?'保存维护安排':'保存场景'));body.append(form);
    form.onsubmit=e=>{e.preventDefault();try{const values=fields();save('install',{entryId:id,roomId:d.roomId,title:name.value,fields:values,installId,utcOffsetMinutes:-new Date(d.presetId==='MY-gameevent'&&values.end?+values.end:Date.now()).getTimezoneOffset()},via);}catch(error){status.textContent=error.message;}};
  });}
  function save(route,payload,via=[]){load(scoped(route,via),r=>{void refresh(true);show(r.id,'已保存。',route==='act'?via:[]);},post(payload));}
  function show(id,message='',via=[]){load(scoped('detail?id='+encodeURIComponent(id),via),({view:v})=>{
    body.replaceChildren(back(via),el('h3',v.title),el('p',v.status));if(v.headline)body.append(el('strong',v.headline));
    for(const l of v.lines)body.append(el('p',l));for(const t of v.tiles??[])body.append(el('p',t.label+'：'+t.detail));
    function actions(parent,list){for(const a of list)parent.append(button(a.label,()=>{
      body.replaceChildren(button('‹ 返回详情',()=>show(id,'',via)),el('h3',v.title+' · '+a.label));const form=el('form'),fields=formFields(form,a.fields,v.presetId);form.append(submit('确认'+a.label));body.append(form);
      form.onsubmit=e=>{e.preventDefault();try{const values=fields();save('act',{id,action:a.id,targetId:a.targetId,revision:a.revision,fields:values,...(a.id==='gameDue'&&values.end?{utcOffsetMinutes:-new Date(+values.end).getTimezoneOffset()}:{})},via);}catch(error){status.textContent=error.message;}};
    }));}
    actions(body,v.actions);body.append(el('h4','明细与历史'));
    if(!v.rows.length)body.append(el('p','暂无明细。'));
    for(const row of v.rows){const item=el('article');item.append(el('strong',row.label),el('p',row.detail));const nav=row.navigation,chain=[...via,id];
      if(chain.length<=8&&!via.includes(nav?.id)){
        if(nav?.kind==='setup')item.append(button('配置推荐场景',()=>setup(nav.id,nav.room,undefined,chain)));
        if(nav?.kind==='instance')item.append(button('打开已有实例',()=>show(nav.id,'',chain)));
        if(nav?.kind==='original')item.append(button('查看本地原件',()=>load(scoped('original?id='+encodeURIComponent(nav.id),chain),({original:n})=>{
          body.replaceChildren(back(chain),el('h3','本地原件'),el('p',new Date(n.at).toLocaleString()),el('p',n.text));
        })));
      }
      actions(item,row.actions);body.append(item);}status.textContent=message;
  });}
  for(const [id,maint] of [['scene-open',false],['scene-maintain',true]])$(id).onclick=()=>{
    if(!allowed)return;opener=$(id);clear();maintenance=maint;body.inert=false;$('scene-title').textContent=maint?'本人维护':'生活场景';dialog.showModal();unlock();};
  $('scene-close').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{clear();if(allowed)opener?.focus();});
  window.addEventListener('pagehide',()=>{if(dialog.open)dialog.close();clear();});return {mode};
}
