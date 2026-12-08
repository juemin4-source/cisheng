export function setupPrivateTools({request,post}) {
  const $=id=>document.getElementById(id);
  const dialog=$('private-tools'), root=$('private-content'), status=$('private-status');
  let generation=0, opener, previousPage, kind;
  const node=(tag,value)=>{const el=document.createElement(tag); if(value!==undefined)el.textContent=value;return el;};
  const btn=(title,action)=>{const el=node('button',title);el.className='text-button';el.type='button';el.onclick=action;return el;};
  const time=at=>new Date(at).toLocaleString('zh-CN',{hour12:false});
  const describe=error=>({INVALID_ARGUMENT:'请检查范围、动作和有效期。',NOT_FOUND:'此授权或设备已失效，请刷新列表。',STORAGE_ERROR:'未能保存；现有授权或设备不变。'})[error.message]??'暂时无法连接电脑上的私有手帐。';
  function choices(title, items) {
    const group=node('fieldset');group.append(node('legend',title));
    for (const [id,label] of items) {
      const row=node('label'), check=node('input');check.type='checkbox';check.value=id;row.append(check,node('span',label));group.append(row);
    }
    if(!items.length)group.append(node('small','没有可选项目。'));
    return {group,values:()=>[...group.querySelectorAll('input:checked')].map(el=>el.value)};
  }
  function list(items, render, empty) {
    const ul=node('ul');
    if(!items.length)ul.append(node('li',empty));
    for(const item of items){const li=node('li'); render(li,item);ul.append(li);}
    return ul;
  }
  async function load() {
    const current=++generation, page=kind;
    root.replaceChildren();status.textContent='正在加载…';
    try {
      const {payload}=await request(`/ui/${page}`);
      if(!dialog.open||current!==generation)return;
      status.textContent='';
      if(page==='devices')drawDevices(payload);else drawAgents(payload);
    } catch(error) {if(dialog.open&&current===generation)status.textContent=describe(error);}
  }
  function revoke(id,description) {
    const trigger=document.activeElement;
    const pane=node('div'); pane.className='private-confirm';
    pane.append(node('p',description));
    const confirm=btn('确认撤销',async()=>{
      const current=generation;confirm.disabled=true;
      try{
        await request(`/ui/${kind}`,post(kind==='devices'?{id}:{revoke:id}));
        if(dialog.open&&current===generation){await load();status.textContent='已撤销。手帐记录未删除。';}
      }catch(error){if(dialog.open&&current===generation){status.textContent=describe(error);confirm.disabled=false;}}
    });
    const actions=node('div');actions.className='device-actions';
    actions.append(confirm,btn('取消',()=>{pane.remove();trigger?.focus();}));pane.append(actions);
    root.querySelector('.private-confirm')?.remove(); root.prepend(pane);confirm.focus();
  }
  function drawDevices({notebook,devices}) {
    const book=node('div');book.className='device-card';
    book.append(node('strong',`${notebook.label} · 手帐编号 ${notebook.id.slice(0,8)}`),
      node('p','管理扫码连接的浏览器和鸿蒙应用。撤销后，该设备不能继续访问；已写入的记录会保留。'));
    const rows=list(devices,(li,d)=>{
      li.className='device-card';
      li.append(node('strong',`${d.label} · ${d.id.slice(0,8)}`),node('p',`${d.pairedAt?`连接 ${time(d.pairedAt)} · `:''}到期 ${time(d.expiresAt)}`),
        btn('撤销此设备',()=>revoke(d.id,`撤销「${d.label}」对这本手帐的访问？`)));
    },'没有已连接的设备。');
    rows.className='device-rows';
    root.append(book,rows);
  }
  function drawAgents(data) {
    root.append(node('p','仅授权这本私有网页手帐。日记、文件助手、隐藏的聊天及排除项不开放。扫码不会自动授予 Agent 权限。'));
    const form=node('form'); form.className='private-agent-form';
    const identity=node('label','Agent 名称 '), name=node('input');name.required=true;name.maxLength=60;identity.append(name);
    const duration=node('label','有效天数 '), days=node('input');days.type='number';days.required=true;days.min='1';days.max='30';days.value='7';duration.append(days);
    const reads=choices('允许读取',data.operations.filter(o=>!o.write).map(o=>[o.name,o.description]));
    const writes=choices('允许写入',data.operations.filter(o=>o.write).map(o=>[o.name,o.description]));
    const rooms=choices('允许访问的聊天',data.rooms.map(r=>[r.id,r.title]));
    const drawers=choices('允许访问的抽屉',data.drawers.map(d=>[d.id,d.title]));
    const events=choices('允许拉取的事件（还须勾选「用游标拉取获授权事件」）',data.events.map(e=>[e,e]));
    const submit=node('button','确认创建授权');submit.type='submit';submit.className='primary';
    form.append(identity,duration,...[reads,writes,rooms,drawers,events].map(x=>x.group),submit);
    const section=node('details'), summary=node('summary','新建 Agent 授权');section.append(summary,form);root.append(section);
    form.onsubmit=async e=>{
      e.preventDefault(); const current=generation;submit.disabled=true;
      try{
        const {payload}=await request('/ui/agents',post({label:name.value,days:Number(days.value),operations:[...reads.values(),...writes.values()],
          roomIds:rooms.values(),drawerIds:drawers.values(),eventTypes:events.values()}));
        if(!dialog.open||current!==generation)return;
        await load();if(!dialog.open||generation!==current+1)return;
        const box=node('div');box.className='private-secret';
        const token=node('input');token.type='text';token.readOnly=true;token.setAttribute('aria-label','一次性显示的 Agent 凭据');token.spellcheck=false;token.value=payload.secret;
        box.append(node('strong','凭据只显示这一次'),node('p','把它写入 MCP 客户端的 LIFE_AGENT_TOKEN 环境变量。不要贴进聊天或共享文档。'),token,btn('隐藏凭据',()=>box.remove()));
        root.prepend(box);token.focus();token.select();
      }catch(error){if(dialog.open&&current===generation){status.textContent=describe(error);submit.disabled=false;}}
    };
    const opNames=new Map(data.operations.map(x=>[x.name,x.description]));
    const roomNames=new Map(data.rooms.map(x=>[x.id,x.title]));
    const drawerNames=new Map(data.drawers.map(x=>[x.id,x.title]));
    root.append(node('h3','已创建的授权'),list(data.grants,(li,g)=>{
      const details=node('details');details.append(node('summary',`${g.label??'旧版进程授权'} · ${g.id.slice(0,8)}${g.expiresAt&&g.expiresAt<=Date.now()?' · 已过期':''}`),
        node('p',g.expiresAt?`到期 ${time(g.expiresAt)}`:'没有外部凭据'),node('p',`动作：${g.operations.map(x=>opNames.get(x)??x).join('；')}`),
        node('p',`聊天：${g.roomIds.map(x=>roomNames.get(x)??x).join('、')||'未授权'}`),node('p',`抽屉：${g.drawerIds.map(x=>drawerNames.get(x)??x).join('、')||'未授权'}`),
        node('p',`事件：${g.eventTypes.join('、')||'未授权'}`),btn('撤销此授权',()=>revoke(g.id,`撤销「${g.label??g.id}」？之后的读写与事件拉取将被拒绝。`)));
      li.append(details);
    },'尚未创建 Agent 授权。'));
    const audit=node('details');audit.append(node('summary','最近 40 条授权 / 操作审计'),list(data.audit,(li,item)=>{
      const who=item.operation==='grant_agent'||item.operation==='revoke_agent'?'主人':(item.actorLabel??data.grants.find(g=>g.id===item.actorId)?.label??'已撤销或旧版 Agent');
      li.append(node('strong',`${who} · ${item.operation} · ${item.outcome}`),
        node('p',`${time(item.at)} · ${item.actorId}${item.entityId?` · 记录 ${item.entityId}`:''}`));
    },'暂无审计。'));root.append(audit);
  }
  for(const [id,page] of [['private-agents-open','agents'],['private-devices-open','devices'],['devices-shortcut','devices']]) {
    $(id).onclick=e=>{
      opener=e.currentTarget; previousPage=$('life-settings-dialog').open;
      if(previousPage)$('life-settings-dialog').close();
      kind=page;dialog.dataset.page=page;
      $('private-kicker').textContent=page==='devices'?'设备连接':'数据与权限';
      $('private-title').textContent=page==='devices'?'管理设备':'Agent 授权与审计';dialog.showModal();void load();
    };
  }
  $('private-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    ++generation;root.replaceChildren();status.textContent='';
    if(previousPage&&!opener.hidden&&!$('shell').hidden)$('life-settings-dialog').showModal();
    if(!$('shell').hidden)opener?.focus({preventScroll:true});previousPage=false;
  });
}
