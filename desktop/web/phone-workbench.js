const $=id=>document.getElementById(id);
let offered=false, paired=false, posting=false, lastOk=0, generation=0;
const ended=new URLSearchParams(location.search).has('ended');
if(ended){$('pair-notice').textContent='配对已解除，记录仍保存在手机。需要时可重新扫码。';history.replaceState(null,'','/');}
async function post(path){
  const response=await fetch('/ui/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',cache:'no-store',signal:AbortSignal.timeout(3000)});
  return {ok:response.ok,...await response.json()};
}
function reset(text){generation++;offered=false;paired=false;posting=false;lastOk=0;$('pair-forget').hidden=true;$('pair-start').hidden=false;$('qr-wrap').hidden=$('pair-info').hidden=true;$('qr').width=0;
  $('check').textContent='';$('address').textContent='';$('pair-start').disabled=false;$('pair-start').textContent='生成二维码';$('pair-notice').textContent=text;}
function draw(matrix){
  const canvas=$('qr'),k=6,q=4,size=(matrix.length+q*2)*k;
  canvas.width=canvas.height=size;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);ctx.fillStyle='#000';
  matrix.forEach((row,y)=>Array.from(row).forEach((bit,x)=>{if(bit==='1')ctx.fillRect((x+q)*k,(y+q)*k,k,k);}));
}
$('pair-start').onclick=async()=>{
  if(posting)return;posting=true;const stamp=++generation;$('pair-start').disabled=true;
  try{
    const response=await post('pair');if(stamp!==generation)return;
    if(!response.ok){
      if(response.code==='WORKBENCH_IN_USE'){
        const status=await post('status');if(stamp!==generation)return;
        if(status.state==='connected'){location.replace('/app');return;}
        if(status.state==='joining'){offered=true;lastOk=performance.now();$('pair-notice').textContent='正在打开手机手帐…';return;}
      }
      reset('已有电脑页面在连接，请返回那个页面，或在手机断开后重扫。');return;
    }
    offered=true;lastOk=performance.now();draw(response.matrix);$('qr-wrap').hidden=$('pair-info').hidden=false;
    $('check').textContent=response.check;$('address').textContent=response.address;
    $('pair-notice').textContent='请用手机扫码并确认。';$('pair-start').textContent='换一个二维码';
  }catch{if(stamp===generation)reset('本机服务未响应，请重试。');}
  finally{if(stamp===generation){posting=false;$('pair-start').disabled=false;}}
};
async function poll(){
  const stamp=generation;
  try{
    if(posting||document.hidden)return;
    const status=await post('status');if(stamp!==generation)return;
    lastOk=performance.now();
    if(status.ready||status.state==='connected'||status.state==='paused'){location.replace('/app');return;}
    if(status.paired){
      paired=true;offered=false;$('qr-wrap').hidden=$('pair-info').hidden=$('pair-start').hidden=true;
      $('pair-forget').hidden=false;
      $('pair-notice').textContent=status.state==='joining'?'正在连接手机…':'已配对 · 等待手机上线。解锁并打开手机《此生》后会自动连接。';
      return;
    }
    if(!offered&&!paired)return;
    if(status.state==='waiting')$('pair-notice').textContent=`等待手机确认 · ${Math.ceil(status.remaining/1000)} 秒后过期。`;
    else if(status.state==='joining')$('pair-notice').textContent='已扫码，正在打开手机手帐…';
    else reset(status.state==='expired'?'二维码已过期，请重新生成。':'连接已结束，请重新扫码。');
  }catch{if(stamp===generation&&performance.now()-lastOk>4200)$('pair-notice').textContent='等待电脑工作台恢复…';}
  finally{setTimeout(poll,650);}
}
$('pair-forget').onclick=async()=>{
  if(posting)return;posting=true;++generation;
  try{const res=await post('end');if(!res.ok)throw Error();reset('已解除配对。需要时可重新扫码。');}
  catch{$('pair-notice').textContent='还没有解除配对，请等电脑工作台恢复后重试。';}
  finally{posting=false;}
};
const button=$('pair-start');
button.addEventListener('pointerdown',()=>window.LifeMotion?.press(button,.985));
for(const event of ['pointerup','pointercancel','pointerleave'])button.addEventListener(event,()=>window.LifeMotion?.press(button,1));
void poll();
