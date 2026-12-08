self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const {room,id}=event.notification.data??{};
  if(typeof room!=='string'||typeof id!=='string')return;
  const hash=new URLSearchParams({'chat-room':room,'chat-message':id});
  event.waitUntil((async()=>{
    const open=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const match=open.find(c=>new URL(c.url).origin===self.location.origin);
    const url='/#'+hash;
    if(match){await match.focus();await match.navigate(url);}
    else await self.clients.openWindow(url);
  })());
});
