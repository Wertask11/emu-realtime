'use strict';
async function showWalletBalances(container) {
  container.textContent = 'Polygonの保有資産を照会中です。';
  try {
    const response = await fetch('/api/phase02/wallet/balances', { cache: 'no-store' });
    if (!response.ok) throw Error('balances_unavailable');
    const { block, balances } = await response.json();
    const heading = document.createElement('p');
    heading.textContent = 'Polygon ブロック ' + block;
    const list = document.createElement('ul');
    for (const row of balances) {
      const item = document.createElement('li');
      item.textContent = row.name + '　' + (row.amount ?? '照会不能') + '　' + row.address;
      list.append(item);
    }
    container.replaceChildren(heading, list);
    if (!balances.length) container.append('資産照会用の連携Walletはありません。');
  } catch { container.textContent = 'Polygonの保有資産を照会できませんでした。'; }
}
