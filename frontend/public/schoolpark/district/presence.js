// Explicit opt-in only. No authentication headers, tracking identifiers or chat.
export function presenceSession({pose,display,status}){
  const url='/api/city-preview-presence',blocked=new Set();
  let token='',generation=0,timer,active=false,peers=[];
  const render=()=>display(peers.filter(p=>!blocked.has(p.id)));
  function leave(){
    ++generation;blocked.clear();clearTimeout(timer);active=false;peers=[];render();
    if(token)sendLeave(token);
    token='';
  }
  function sendLeave(key){
    fetch(url,{method:'POST',credentials:'omit',keepalive:true,headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'leave',token:key})}).catch(()=>{});
  }
  async function join(){
    if(active)return;
    const current=++generation;active=true;
    async function sync(){
      try{
        const p=pose();if(!p)throw Error();
        const response=await fetch(url,{method:'POST',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(6000),
          headers:{'Content-Type':'application/json'},body:JSON.stringify({action:token?'move':'join',token,
            pose:{x:p.x,z:p.z,height:p.height,yaw:Math.atan2(Math.sin(p.yaw),Math.cos(p.yaw))}})});
        if(!response.ok)throw Error();
        const data=await response.json();
        if(current!==generation){sendLeave(data.token);return;}
        token=data.token;peers=data.peers;render();status('active',peers.filter(p=>!blocked.has(p.id)).length);
        timer=setTimeout(sync,1100);
      }catch{if(current===generation){leave();status('offline',0);}}
    }
    await sync();
  }
  return {join,leave,get active(){return active;},get peers(){return peers.filter(p=>!blocked.has(p.id));},async block(id){
    if(!token)return;
    const res=await fetch(url,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'block',token,peer:id}),signal:AbortSignal.timeout(6000)});
    if(!res.ok)throw Error('BLOCK_FAILED');
    blocked.add(id);render();
  }};
}
