'use strict';
// 販売用コントラクトの組み立て（solc）。テストと build.cjs が使う
const fs = require('fs'), path = require('path'), solc = require('solc');
const DIR = __dirname, NM = path.dirname(require.resolve('@openzeppelin/contracts/package.json')).replace(/@openzeppelin\/contracts$/, '');
function compile() {
  const input = { language: 'Solidity', sources: { 'PassSale.sol': { content: fs.readFileSync(path.join(DIR, 'PassSale.sol'), 'utf8') }, 'TestTokens.sol': { content: fs.readFileSync(path.join(DIR, 'TestTokens.sol'), 'utf8') } },
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: 'paris', outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } };
  const out = JSON.parse(solc.compile(JSON.stringify(input), { import: p => { try { return { contents: fs.readFileSync(path.join(NM, p), 'utf8') }; } catch { return { error: 'not found ' + p }; } } }));
  const errs = (out.errors || []).filter(e => e.severity === 'error'); if (errs.length) throw Error(errs.map(e => e.formattedMessage).join('\n'));
  const get = (f, n) => ({ abi: out.contracts[f][n].abi, bytecode: '0x' + out.contracts[f][n].evm.bytecode.object });
  return { sale: get('PassSale.sol', 'PassSale'), jpyc: get('TestTokens.sol', 'TestJPYC'), pass: get('TestTokens.sol', 'TestPass') };
}
module.exports = { compile };
