'use strict';
// 部品の読み込み。本番（Render）には tools/phase02/node_modules がなく、部品は backend/node_modules だけにある
const path = require('node:path');
const paths = [__dirname, path.resolve(__dirname, '../../backend')];
const file = name => require.resolve(name, { paths });
module.exports = { dep: name => require(file(name)), file };
