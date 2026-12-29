'use strict';
// Emulator only: lets a newly issued Passport try Pay with the existing みてみる ledger. Not real EMUER.
const { createHash } = require('node:crypto');
const path = require('node:path');
const { cleanProduct, loadOfficialCatalog, loadDigitalAssets, emuerOf } = require('../../backend/mitemiru');
const UNIT = 10n ** 18n, AMOUNT = 30n;
function trialPay(db) {
  if (db.projectId !== 'demo-schoolpark-phase02' || process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8171')
    throw Error('loopback_emulators_required');
  const id = spid => '0x' + createHash('sha256').update('preview-trial-emuer:' + spid).digest('hex');
  const absent = error => { if (error.code !== 6) throw error; };   // ALREADY_EXISTS
  async function products() {
    const assets = loadDigitalAssets(path.resolve(__dirname, '../../backend/private-assets'));
    const items = loadOfficialCatalog(path.resolve(__dirname, '../../backend/official-shop-products.json'), 'https://localhost')
      .filter(p => p.body.fulfillmentMode === 'digital' && !p.body.choices.length);
    for (const p of items) {
      const ref = db.collection('mitemiru_products').doc(p.id);
      if ((await ref.get()).exists) continue;
      await ref.create({ ...cleanProduct({ ...p.body, status: 'live' }, null, assets), sold: 0, reserved: 0, createdAtMs: Date.now() }).catch(absent);
    }
  }
  async function grant(uid, spid, address) {
    await products();
    await db.collection('entitlements').doc(uid).set({ plan: 'pro', source: 'preview-trial' });
    // One grant per Passport: the document ID is fixed and create() refuses a second one.
    await db.collection('emuer_v2_rewards').doc(id(spid)).create({ uid, recipient: address, claimId: id(spid), kind: 'preview-trial',
      amountWei: (AMOUNT * UNIT).toString(), status: 'pending', createdAt: new Date() }).catch(absent);
  }
  async function state(uid, spid, address) {
    const given = (await db.collection('emuer_v2_rewards').doc(id(spid)).get()).exists;
    if (!address) return { given, amount: null };
    const rows = await db.collection('emuer_v2_rewards').where('recipient', '==', address).where('status', '==', 'pending').get();
    return { given, amount: emuerOf(rows.docs.map(d => d.data()).filter(r => r.uid === uid).reduce((s, r) => s + BigInt(r.amountWei), 0n)) };
  }
  return { grant, state };
}
module.exports = { trialPay };
