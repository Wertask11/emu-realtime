'use strict';

const { DatabaseSync } = require('node:sqlite');

// Local Staging metadata only. The unique addresses belong to one Passport.
function embeddedLinks(file) {
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS embedded_links (
    passport TEXT PRIMARY KEY, uid TEXT NOT NULL UNIQUE, address TEXT UNIQUE
  )`);
  const read = db.prepare('SELECT uid, address FROM embedded_links WHERE passport = ?');
  const insert = db.prepare('INSERT OR IGNORE INTO embedded_links(passport, uid) VALUES (?, ?)');
  const complete = db.prepare('UPDATE embedded_links SET address = ? WHERE passport = ? AND uid = ? AND (address IS NULL OR address = ?)');
  return {
    get(passport) { return read.get(passport); },
    reserve(passport, uid) {
      insert.run(passport, uid);
      return read.get(passport)?.uid === uid;
    },
    attach(passport, uid, address) { return complete.run(address, passport, uid, address).changes === 1; },
    close() { db.close(); }
  };
}

module.exports = { embeddedLinks };
