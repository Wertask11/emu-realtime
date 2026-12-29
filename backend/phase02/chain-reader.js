'use strict';

// Only verified addresses from ownerWallets may be passed by the caller. A
// server-owned registry of confirmed contracts is required. No signer is used.
function chainReader(ethers,provider,registry) {
  const tokenABI=['function balanceOf(address) view returns(uint256)'];
  const multiABI=['function balanceOf(address,uint256) view returns(uint256)','function balanceOfBatch(address[],uint256[]) view returns(uint256[])'];
  async function snapshot(addresses) {
    if(!Array.isArray(addresses)||addresses.some(a=>!ethers.utils.isAddress(a)))throw Error('invalid_links');
    const net=await provider.getNetwork();
    if(net.chainId!==registry.chainId)throw Error('unexpected_chain');
    const block=await provider.getBlock('latest');
    if(!block?.hash)throw Error('unknown_block');
    const balances=[], people=[...new Set(addresses)];
    // Several ERC1155 tokens of one contract: one call instead of one per token. Any failure falls back to the single reads below.
    const batch=new Map(), groups=new Map();
    for(const a of registry.assets)if(a.kind==='erc1155'&&ethers.utils.isAddress(a.contract))groups.set(a.contract,[...(groups.get(a.contract)||[]),a]);
    await Promise.all([...groups].filter(([,list])=>list.length>1&&people.length).map(async([contract,list])=>{
      try{
        const pairs=people.flatMap(address=>list.map(a=>[address,a]));
        const got=await new ethers.Contract(contract,multiABI,provider).balanceOfBatch(pairs.map(x=>x[0]),pairs.map(x=>x[1].tokenId),{blockTag:block.number});
        if(got.length===pairs.length)pairs.forEach(([address,a],i)=>batch.set(a.id+'/'+address,got[i].toString()));
      }catch{/* read one by one */}
    }));
    for(const asset of registry.assets) {
      if(!ethers.utils.isAddress(asset.contract)||!['erc20','erc1155','erc721-collection'].includes(asset.kind))throw Error('invalid_registry');
      // ERC721 collection-wide reads only apply when every token in that
      // collection qualifies. Partial collections need an explicit ID adapter.
      const contract=new ethers.Contract(asset.contract,asset.kind==='erc1155'?multiABI:tokenABI,provider);
      for(const address of people){
        let amount=batch.get(asset.id+'/'+address)??null;
        if(amount===null)try{
          const args=asset.kind==='erc1155'?[address,asset.tokenId]:[address];
          amount=(await contract.balanceOf(...args,{blockTag:block.number})).toString();
        }catch{/* Individual RPC failures remain unknown. */}
        balances.push({asset:asset.id,address,amount});
      }
    }
    if((await provider.getBlock(block.number))?.hash!==block.hash)throw Error('chain_reorganized');
    return {block:block.number,balances};
  }
  async function ownership(passportId,addresses) {
    const checkedAt=Date.now();
    const evidence=await snapshot(addresses);
    const passes=new Set(registry.assets.filter(a=>a.officialPass===true).map(a=>a.id));
    const entries=evidence.balances.filter(b=>passes.has(b.asset));
    const held=entries.some(b=>b.amount!==null && BigInt(b.amount)>0n);
    const absent=passes.size>0 && registry.coversAllCustody===true && entries.every(b=>b.amount!==null);
    return {passportId,status:held?'verified':absent?'absent':'unknown',checkedAt,expiresAt:checkedAt+30000};
  }
  return {snapshot,ownership};
}
module.exports={chainReader};
