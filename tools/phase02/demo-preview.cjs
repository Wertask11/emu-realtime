'use strict';
/* 確認専用の公開入口（2026-12-24 創業者承認「いいよ　ただしほとんど通して確認させたい」: Muse・ChatGPT で通して確認する）。
   3443 とは別のプロセス・別の合言葉・別の待ち受け。Cloudflare の一時アドレス（trycloudflare.com）からだけ使う。
   - 使うのは隔離環境だけ: 試験用のデータベース（エミュレータ）、テスト用の網（第二弾の購入）、Unity の City。
   - 本番の今の Emu は読まない: 既存会員のログイン・LINE・Google・冷蔵庫くんの AI は止める（readExisting は常に拒否）。
   - パスキーは、パスキーを使えないブラウザでも通せるように、この入口だけテスト用の本人確認（web/demo-authn.js）に置き換える。
   使い方: tools/phase02/demo-tunnel.sh start（一時アドレスを取ってから、このファイルを起動する） */
const fs = require('node:fs');
const path = require('node:path');
process.env.PHASE02_DEMO_AUTHN = '1';
const publicOrigin = String(process.env.DEMO_PUBLIC_ORIGIN || '');
if (!/^https:\/\/[a-z0-9-]+\.(?:trycloudflare\.com|(?:app\.)?lhr\.life)$/.test(publicOrigin)) throw Error('DEMO_PUBLIC_ORIGIN must be the trycloudflare address');
const password = fs.readFileSync(process.env.DEMO_PASSWORD_FILE, 'utf8').trim();
if (password.length < 16) throw Error('demo password too short');
const port = Number(process.env.DEMO_PORT || 3450);
const dir = '/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215';
const { createProtectedHandler } = require('./protected-preview.cjs');
const { loadPreviewEmbed } = require('./official-embed.cjs');
// 今の Emu の画面（試験用の写し）も、もう 1 本の一時アドレスから開く。2026-12-28 創業者のスマホ「Emu が開けない」（ここにつないでいなかった）
const emuOrigin = String(process.env.DEMO_EMU_ORIGIN || '');
const inner = createProtectedHandler({
  emuTest: emuOrigin ? require('./emu-test/gateway.cjs').emuTest({ certFile: path.join(dir, 'preview-cert.pem'), keyFile: path.join(dir, 'preview-key.pem'), port: Number(process.env.DEMO_EMU_PORT || 3460), publicOrigin: emuOrigin, cityOrigin: publicOrigin, reizo: false }) : undefined,
  password, entry: true, publicOrigin, formGate: true, port, host: '127.0.0.1',
  googleLink: false, lineReady: false,
  readExisting: async () => { throw Error('EXISTING_PASSPORT_REQUIRED'); },   // 本番の既存会員は読まない
  verifyWallet: require('../../backend/wallet-signature').createWalletSignatureVerifier({ ethers: require('./deps.cjs').dep('ethers') }),   // 署名だけ確かめる。「はじめから」でつないだウォレットで入れるように
  verifyToken: async () => { throw Error('LOGIN_FAILED'); },
  staging: require('./staging-preview.cjs').stagingPreview(port, publicOrigin),
  passkeys: require('./preview-passkeys.cjs').previewPasskeys(':memory:'),
  integrationBuild: loadPreviewEmbed(),
});
// うまくいかなかった要求だけを記録する（場所・時刻・結果の番号・理由の短い名前。本文・合言葉・ID は残さない）
const handler = (req, res) => {
  const end = res.end.bind(res), t = Date.now(); let note = '';
  res.end = (body, ...rest) => { if (res.statusCode >= 400) { try { const v = JSON.parse(String(body || '')); note = String(v.error || '').slice(0, 40); } catch { } console.log(new Date().toISOString(), req.method, String(req.url).split('?')[0].slice(0, 80), res.statusCode, note, (Date.now() - t) + 'ms', String(req.headers['user-agent'] || '').slice(0, 60)); } return end(body, ...rest); };
  if (req.method === 'POST' && req.url === '/__clientlog') { let b = ''; req.on('data', c => { if (b.length < 600) b += c; }); req.on('end', () => { let v = {}; try { v = JSON.parse(b); } catch { } console.log(new Date().toISOString(), 'CLIENT', String(v.screen || '').slice(0, 30), String(v.code || '').replace(/[\r\n]/g, ' ').slice(0, 120), String(req.headers['user-agent'] || '').slice(0, 60)); res.writeHead(204); res.end(); }); return; }
  return inner(req, res);
};
require('node:https').createServer({ key: fs.readFileSync(path.join(dir, 'preview-key.pem')), cert: fs.readFileSync(path.join(dir, 'preview-cert.pem')) }, handler).listen(port, '127.0.0.1');
// localhost.run は手元へ平文の HTTP で渡すので、このPCの中だけで聞く口も開ける（外への暗号化は localhost.run 側の https）
if (process.env.DEMO_HTTP_PORT) require('node:http').createServer(handler).listen(Number(process.env.DEMO_HTTP_PORT), '127.0.0.1');
console.log('DEMO_READY ' + publicOrigin + ' -> 127.0.0.1:' + port);
