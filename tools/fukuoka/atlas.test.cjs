const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const zlib=require('node:zlib')
const dir=path.join(__dirname,'../../frontend/public/atlas')
const index=JSON.parse(fs.readFileSync(path.join(dir,'index.json')))
test('Fukuoka tiles decode without bad indices or truncated roads',()=>{
 let buildings=0,roads=0
 const keys=new Set(index.tiles)
 assert.equal(keys.size,630)
 for(const key of keys){
  assert.match(key,/^-?\d+_-?\d+$/)
  const data=zlib.gunzipSync(fs.readFileSync(path.join(dir,key+'.bin')))
  const end=data.readUInt32LE(0)+4
  let k=4
  while(k<end){
   const n=data.readUInt16LE(k),triangles=data.readUInt16LE(k+2)
   k+=4+n*6
   for(let i=0;i<triangles*3;i++){
    const j=n<=256?data[k++]:data.readUInt16LE((k+=2)-2)
    if(!(j<n))throw Error('invalid vertex in '+key)
   }
   buildings++
  }
  assert.equal(k,end)
  while(k<data.length){k+=2+4*data.readUInt16LE(k);roads++}
  assert.equal(k,data.length)
 }
 assert.equal(buildings,355491)
 assert.ok(roads>0)
 console.log({buildings,roads})
})
test('district polygons and travel destinations',()=>{
 assert.equal(index.wards.length,7)
 assert.equal(index.places.length,19)
 assert.equal(new Set(index.places.map(p=>p[1])).size,7)
 for(const [name,,x,z] of index.places)assert.ok(index.tiles.includes(Math.round(x/800)+'_'+Math.round(z/800)),name)
})
