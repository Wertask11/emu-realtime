'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {chainReader}=require('./chain-reader');
const address='0x'+'12'.repeat(20);
function setup(values,complete=true){
  const provider={getNetwork:async()=>({chainId:137}),getBlock:async()=>({number:20,hash:'block-a'})};
  const ethers={utils:{isAddress:a=>/^0x[0-9a-f]{40}$/.test(a)},Contract:class{
    async balanceOf(...args){assert.deepEqual(args.at(-1),{blockTag:20});if(values[0]===null)throw Error();return values[0];}
  }};
  return {provider,reader:chainReader(ethers,provider,{chainId:137,coversAllCustody:complete,assets:[
    {id:'test-pass',contract:address,kind:'erc1155',tokenId:1,officialPass:true}]})};
}
test('same block holdings distinct from unsupported custody and RPC errors',async()=>{
  for(const [value,complete,status] of [[1n,true,'verified'],[0n,true,'absent'],[0n,false,'unknown'],[null,true,'unknown']])
    assert.equal((await setup([value],complete).reader.ownership('spid',[address])).status,status);
});
test('unexpected chain and reorganized snapshot are rejected',async()=>{
  const {provider,reader}=setup([1n]);
  provider.getBlock=async tag=>({number:20,hash:tag==='latest'?'a':'b'});
  await assert.rejects(reader.snapshot([address]),/reorganized/);
  provider.getNetwork=async()=>({chainId:1});
  await assert.rejects(reader.snapshot([address]),/unexpected_chain/);
});
