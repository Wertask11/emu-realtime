// Local Preview for the checked-in static frontend and the ephemeral Vercel handler.
// Only read-only public Knowledge Lab requests are forwarded.
const express=require('../../backend/node_modules/express');
const path=require('node:path');
const presence=require('../../frontend/api/city-preview-presence');
process.env.CITY_LOCAL_PREVIEW='1';
const app=express();
app.use('/api/city-preview-presence',express.json({limit:'1kb'}),presence);
app.get('/api/knowledge-lab/search',async (req,res)=>{
  try{
    const r=await fetch('https://emu-realtime.onrender.com/api/knowledge-lab/search?mode=lexical&sort=new&limit=12',{signal:AbortSignal.timeout(14000)});
    res.status(r.status).type('json').send(await r.text());
  }catch{res.status(503).json({error:'LAB_UNAVAILABLE'});}
});
app.use(express.static(path.join(__dirname,'../../frontend/public')));
app.listen(Number(process.env.PORT||8618),'127.0.0.1');
