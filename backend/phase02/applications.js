'use strict';
const {randomUUID}=require('node:crypto');
const {passCatalog}=require('./pass-catalog');
const pendingKyc=new Set(['started','pending']);
const outcomes={started:['pending','failed','verified'],pending:['failed','verified'],
  verified:['revoked'],failed:[],revoked:[]};
function applications(db,{now=Date.now,migrationStart=null}={}) {
  const owner=spid=>db.collection('phase02_requests').doc(spid);
  function item(spid,name){return owner(spid).collection('items').doc(name);}
  async function startKyc(spid) {
    const ref=item(spid,'kyc');
    return db.runTransaction(async tx=>{
      const row=(await tx.get(ref)).data();
      if(row && (pendingKyc.has(row.status)||(row.status==='verified'&&row.expiresAt>now()))) return {status:row.status};
      // A local reference is not evidence of an external review or approval.
      tx.set(ref,{ref:randomUUID(),status:'started',updatedAt:now(),revision:0});
      return {status:'started'};
    });
  }
  // provider.verify must verify issuer, signature and provider account server-side.
  // No HTTP callback is exposed until the provider and its verifier are approved.
  async function receive(provider,raw) {
    const v=await provider.verify(raw);
    if(!v || typeof v.spid!=='string'||!/^SP-[A-Z0-9-]+$/.test(v.spid)||!Number.isSafeInteger(v.revision)||
       v.revision<1 || !Object.hasOwn(outcomes,v.status))return false;
    if(v.status==='verified' && (!Number.isSafeInteger(v.expiresAt)||v.expiresAt<=now()))return false;
    const ref=item(v.spid,'kyc');
    return db.runTransaction(async tx=>{
      const row=(await tx.get(ref)).data();
      if(!row || row.ref!==v.ref || v.revision<=row.revision || !outcomes[row.status]?.includes(v.status))return false;
      tx.update(ref,{status:v.status,revision:v.revision,updatedAt:now(),expiresAt:v.status==='verified'?v.expiresAt:0});
      return true;
    });
  }
  async function currentKyc(spid) {
    const row=(await item(spid,'kyc').get()).data();
    if(!row)return null;
    const status=row.status==='verified' && row.expiresAt<=now()?'revoked':
      pendingKyc.has(row.status)?'pending':row.status;
    return {passportId:spid,status,checkedAt:row.updatedAt,expiresAt:status==='verified'?row.expiresAt:now()+30000};
  }
  async function intent(spid,kind,series) {
    const seriesRow=passCatalog().find(row=>row.id===series);
    if(kind==='purchase'&&!seriesRow)throw Error('unknown_pass');
    if(!['purchase','migration','return'].includes(kind))throw Error('unknown_kind');
    const ref=item(spid,kind==='purchase'?kind+'-'+series:kind);
    return db.runTransaction(async tx=>{
      const row=(await tx.get(ref)).data();
      if(row && row.status!=='cancelled')return row;
      const time=now();
      const status=kind==='purchase'?'sale_pending':kind==='return'?'terms_pending':
        !Number.isSafeInteger(migrationStart)||time<migrationStart?'announcement_pending':
        time>=migrationStart+30*86400000?'individual_review':'awaiting_reconciliation';
      const result={id:randomUUID(),kind,status,createdAt:time,...(kind==='purchase'?{series,priceJPY:seriesRow.priceJPY}:{})};
      // Pre-opening queries must not consume a subsequent migration application.
      if(status!=='announcement_pending') {
        if (row) tx.set(ref,result);
        else tx.create(ref,result);
        tx.create(owner(spid).collection('events').doc(result.id), {
          ...result, action:'requested', previousId:row?.id||null,
        });
      }
      return result;
    });
  }
  async function cancelPurchase(spid, series, id) {
    if (!passCatalog().some(row=>row.id===series) || typeof id!=='string')
      throw Error('invalid_request');
    const ref=item(spid,'purchase-'+series);
    return db.runTransaction(async tx=>{
      const row=(await tx.get(ref)).data();
      if(!row || row.id!==id) throw Error('request_changed');
      if(row.status==='cancelled') return {status:'cancelled'};
      if(row.status!=='sale_pending') throw Error('cancellation_unavailable');
      const updatedAt=now();
      tx.update(ref,{status:'cancelled',updatedAt});
      tx.create(owner(spid).collection('events').doc(id+'-cancel'), {
        id,kind:'purchase',series,action:'cancelled',updatedAt,
      });
      return {status:'cancelled'};
    });
  }
  async function read(spid){
    const docs=await owner(spid).collection('items').get();
    return docs.docs.map(d=>{const r=d.data();return {id:r.id||null,kind:r.kind||'kyc',status:r.status,series:r.series||null};});
  }
  return {startKyc,receive,currentKyc,intent,cancelPurchase,read};
}
module.exports={applications};
