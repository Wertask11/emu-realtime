'use strict';
// 販売用コントラクトを組み立てて artifacts.json に書く（隔離環境の起動を速くするため。中身は sale.test.cjs と同じ組み立て）
// 使い方: NODE_PATH=/home/aa/emu-check/node_modules:<repo>/backend/node_modules node tools/phase02/sale/build.cjs
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { compile } = require('./compile.cjs');
const C = compile(), src = ['PassSale.sol', 'TestTokens.sol'].map(f => fs.readFileSync(path.join(__dirname, f))).reduce((h, b) => h.update(b), crypto.createHash('sha256')).digest('hex');
fs.writeFileSync(path.join(__dirname, 'artifacts.json'), JSON.stringify({ source: src, ...C }));
console.log('SALE_ARTIFACTS', src.slice(0, 12));
