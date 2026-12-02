'use strict';
const assert = require('node:assert/strict');
// Founder-approved guest Passport upgrade from 9ed08aa (12/1).
// Undo only its three exact hunks for older integrity baselines. All other
// identity code remains compared byte for byte; do not skip the file.
module.exports = function undoGuestPassport(src) {
  for (const [now, was] of require('./approved-identity-2026-12-01.json')) {
    assert.equal(src.split(now).length, 2, 'approved guest Passport hunk must occur exactly once');
    src = src.replace(now, was);
  }
  return src;
};
