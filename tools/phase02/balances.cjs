'use strict';
// Read-only Polygon balances (EMUER, JPYC, confirmed official passes). Unknown stays null, never 0.
function balanceReader(ethers, provider) {
  const { chainReader } = require('../../backend/phase02/chain-reader');
  const registry = require('../../backend/phase02/confirmed-pass-registry.json');
  const { EMUER_V2, JPYC } = require('../../backend/mitemiru');
  const currencies = [{ id: 'EMUER', contract: EMUER_V2 }, { id: 'JPYC', contract: JPYC }];
  const assets = [...registry.assets, ...currencies.map(c => ({ ...c, kind: 'erc20' }))];
  const balances = chainReader(ethers, provider, { ...registry, assets });
  return async addresses => {
    const snapshot = await balances.snapshot(addresses);
    const units = new Map();
    for (const currency of currencies) {
      const token = new ethers.Contract(currency.contract, ['function decimals() view returns (uint8)'], provider);
      try { units.set(currency.id, await token.decimals({ blockTag: snapshot.block })); }
      catch { units.set(currency.id, null); }
    }
    return { block: snapshot.block, balances: snapshot.balances.map(row => {
      const decimals = units.has(row.asset) ? units.get(row.asset) : 0;
      const name = assets.find(asset => asset.id === row.asset).name || row.asset;
      return { address: row.address, name, amount: row.amount === null || decimals === null ? null :
        ethers.utils.formatUnits(row.amount, decimals) };
    }) };
  };
}
module.exports = { balanceReader };
