'use strict';
const uuid=/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
function tutorialStore(db) {
  const state=id=>db.collection('phase02_tutorial').doc(id);
  return {
    async read(id) {
      const data=(await state(id).get()).data();
      return !data ? {firstVisit:true,step:1} : data.closed ? {firstVisit:false} : {firstVisit:false,step:data.step};
    },
    async save(id,m) {
      if(!m||Object.keys(m).length!==3||!uuid.test(m.requestId)||!['progress','skip','finish'].includes(m.action)||
          !Number.isInteger(m.step)||m.step<1||m.step>14)return false;
      const ref=state(id),receipt=ref.collection('events').doc(m.requestId);
      return db.runTransaction(async tx=>{
        const [seen,doc]=await tx.getAll(receipt,ref);
        if(seen.exists)return seen.get('action')===m.action&&seen.get('step')===m.step;
        const current=doc.data()||{step:1,closed:false};
        if(current.closed||m.step<current.step||m.step>current.step+1||
           (m.action==='finish' && m.step!==14))return false;
        tx.set(ref,{step:m.step,closed:m.action!=='progress'});
        tx.create(receipt,{action:m.action,step:m.step});
        return true;
      });
    }
  };
}
module.exports={tutorialStore};
