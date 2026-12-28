'use strict';
// City overlay: the picture and name are read from the existing Emu record, never written.
const test = require('node:test'), assert = require('node:assert');
const { profileReader } = require('./existing-auth.cjs');
const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40), PNG = 'data:image/png;base64,AAAA';
const db = rows => ({ collection: name => { assert.equal(name, 'user_profiles'); return { doc: id => ({ get: async () => ({ data: () => rows[id] }) }) }; } });   // no write methods
const owner = async () => ({ passportId: 'P', walletAddress: A.toUpperCase().replace('0X', '0x'), chesAddress: B, addresses: [A, B] });
test('wallet record comes first, then the custody address', async () => {
  assert.deepEqual(await profileReader(db({ [A]: { displayName: ' n ', avatar: PNG, headerIdentityMode: 'avatar' }, [B]: { displayName: 'other' } }), owner)('u', 'P'), { name: 'n', avatar: PNG, mode: 'avatar' });
  assert.deepEqual(await profileReader(db({ [B]: { displayName: 'b' } }), owner)('u', 'P'), { name: 'b', avatar: '', mode: '' });
});
test('unsafe picture is dropped and a changed passport is refused', async () => {
  for (const avatar of ['data:image/svg+xml;base64,AAAA', 'https://example.com/a.png', 'data:image/png;base64,' + 'A'.repeat(300001)])
    assert.equal((await profileReader(db({ [A]: { displayName: 'n', avatar } }), owner)('u', 'P')).avatar, '');
  await assert.rejects(profileReader(db({}), owner)('u', 'Q'), /IDENTITY_REVIEW_REQUIRED/);
});
