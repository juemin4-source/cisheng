import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const empty=()=>({snapshot:null,outbox:[]});
const missing=error=>error.code==='ENOENT';
const remove=path=>{try{unlinkSync(path);}catch(error){if(!missing(error))throw error;}};
const mediaKey=id=>createHash('sha256').update(id).digest('hex')+'.asset';
const mediaLimit=512*1024*1024;

// One scoped materialized view and an outbox, not a second writable journal.
export function phoneReplica(directory,address,owner,validSnapshot){
  const file=directory&&join(directory,`replica-${address}.json`);
  const mediaDir=directory&&join(directory,`replica-${address}-media`);
  let key=owner,data=empty(),revision=0;
  if(file){
    mkdirSync(mediaDir,{recursive:true,mode:0o700});
    try{
      const saved=JSON.parse(readFileSync(file,'utf8'));
      if(key&&saved?.owner===key&&saved.version===1&&(!saved.snapshot||validSnapshot(saved.snapshot))&&Array.isArray(saved.outbox)){
        data={snapshot:saved.snapshot,outbox:saved.outbox};
      }else remove(file);
    }catch(error){if(!missing(error))throw error;}
  }
  function write(next){
    if(file){
      const temp=`${file}.${randomUUID()}.tmp`;
      try{writeFileSync(temp,JSON.stringify({version:1,owner:key,...next}),{mode:0o600,flag:'wx',flush:true});renameSync(temp,file);}
      finally{remove(temp);}
    }
    data=next;revision++;
  }
  function prune(items,temps=false){
    if(!mediaDir)return;
    const allowed=new Set(items.map(item=>mediaKey(item.id)));
    for(const name of readdirSync(mediaDir)){
      if((/^[a-f0-9]{64}\.asset$/.test(name)&&!allowed.has(name))||(temps&&/^[a-f0-9-]{36}\.part$/.test(name)))remove(join(mediaDir,name));
    }
  }
  prune(data.snapshot?.attachments??[],true);
  return {
    get snapshot(){return data.snapshot;}, get outbox(){return data.outbox;}, get revision(){return revision;},
    pair(owner){key=owner;},
    clear(){key=null;data=empty();revision++;if(file)remove(file);prune([],true);},
    checkpoint(snapshot,outbox=data.outbox){
      if(!key||snapshot===data.snapshot&&outbox===data.outbox)return;
      const before=data.snapshot?.attachments??[], after=snapshot?.attachments??[];
      write({snapshot,outbox});
      if(before!==after&&JSON.stringify(before)!==JSON.stringify(after))prune(after);
    },
    asset(id){
      if(!mediaDir)return;
      const file=join(mediaDir,mediaKey(id));
      try{const st=statSync(file);if(st.isFile())return {file,length:st.size};}
      catch(error){if(!missing(error))throw error;}
    },
    reserve(length){
      if(!mediaDir)return;
      let used=0;
      for(const name of readdirSync(mediaDir))if(/^[a-f0-9]{64}\.asset$/.test(name))used+=statSync(join(mediaDir,name)).size;
      if(used+length>mediaLimit)return;
      return join(mediaDir,`${randomUUID()}.part`);
    },
    commit(id,temp){renameSync(temp,join(mediaDir,mediaKey(id)));revision++;},
    dropTemp:remove,
  };
}
