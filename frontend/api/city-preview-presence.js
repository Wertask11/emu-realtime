// Preview-only ephemeral relay. Each instance is an independent room. A peer
// token is a random capability in memory, never a passport, address or cookie.
const {randomUUID}=require('node:crypto');
const guests=new Map();
const ttl=12000;
function remove(key){
  const guest=guests.get(key);if(!guest)return;
  guests.delete(key);for(const other of guests.values())other.blocked.delete(guest.id);
}
function sweep(now){for(const [key,g] of guests)if(now-g.time>ttl)remove(key);}
const cleanup=setInterval(()=>sweep(Date.now()),ttl);cleanup.unref();
function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  const local=process.env.CITY_LOCAL_PREVIEW==='1'&&!process.env.VERCEL;
  if(process.env.VERCEL_ENV!=='preview'&&!local)return res.status(404).end();
  if(req.method==='GET')return res.json({enabled:true,ttl});
  if(req.method!=='POST')return res.status(405).end();
  let origin;
  try{origin=new URL(req.headers.origin);}catch{return res.status(403).end();}
  if(origin.host!==req.headers.host||(!local&&origin.protocol!=='https:'))return res.status(403).end();
  if(!/^application\/json\b/.test(req.headers['content-type']||''))return res.status(415).end();
  const b=req.body||{},now=Date.now();sweep(now);
  if(b.action==='leave'){remove(b.token);return res.status(204).end();}
  if(b.action==='block'){
    const actor=guests.get(b.token),other=[...guests.values()].find(g=>g.id===b.peer);
    if(!actor)return res.status(410).end();
    if(other&&actor!==other){actor.blocked.add(other.id);other.blocked.add(actor.id);}
    return res.status(204).end();
  }
  if(b.action!=='join'&&b.action!=='move')return res.status(400).end();
  const pose={};
  for(const [key,min,max] of [['x',-107,98],['z',-8,194],['height',0,32],['yaw',-Math.PI,Math.PI]]){
    const n=b.pose?.[key];if(!Number.isFinite(n)||n<min||n>max)return res.status(400).end();
    pose[key]=Math.round(n*10)/10;
  }
  let token=b.token,guest=guests.get(token);
  if(b.action==='join'){
    if(guests.size>=50)return res.status(429).end();
    token=randomUUID();guest={id:randomUUID(),blocked:new Set()};guests.set(token,guest);
  }else if(!guest)return res.status(410).end();
  else if(now-guest.time<300)return res.status(429).end();
  Object.assign(guest,{time:now,pose});
  const peers=[];
  for(const other of guests.values()){
    if(other!==guest&&!guest.blocked.has(other.id)&&Math.hypot(pose.x-other.pose.x,pose.z-other.pose.z)<=28&&Math.abs(pose.height-other.pose.height)<3.5)
      peers.push({id:other.id,...other.pose});
  }
  return res.json({token,id:guest.id,peers});
}
module.exports=handler;
