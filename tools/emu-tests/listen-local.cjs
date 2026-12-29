'use strict';
const { once } = require('node:events');

async function listenLocal(server) {
  const ready = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await ready;
}

module.exports = { listenLocal };
