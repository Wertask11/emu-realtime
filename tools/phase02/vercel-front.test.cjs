'use strict';
// 転送の設定に抜けが無いか。最後が「/」の住所は「:path*」では届かない（2026-12-29。1/1 に入口が 404 になるところだった）
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { rx } = require('./vercel-front.cjs');
const root = path.resolve(__dirname, '../..'), read = f => fs.readFileSync(path.join(root, 'frontend', f), 'utf8'), conf = JSON.parse(read('vercel.json'));
const first = (list, p) => list.find(r => rx(r.source).test(p));
test('「:path*」は最後が「/」の住所に合わない（本物と同じ）', () => { for (const [p, ok] of [['/entry', true], ['/entry/a', true], ['/entry/a/b', true], ['/entry/', false], ['/entry/a/', false]]) assert.equal(rx('/entry/:path*').test(p), ok, p); });
test('公開用と確認用の設定は同じ', () => assert.equal(read('vercel.json'), read('vercel.phase02.json')));
test('最後が「/」の入口は、同じ住所の Render へ届く', () => { for (const p of ['/entry/', '/login/', '/city-app/', '/city-emu/', '/staging/']) assert.equal(first(conf.rewrites, p)?.destination, 'https://emu-realtime.onrender.com' + p); });
test('旧住所の入口は、新しい住所へ移る', () => { for (const p of ['/entry', '/entry/', '/login/']) assert.ok(first(conf.redirects, p)?.destination.startsWith('https://emu-for-schoolpark.vercel.app' + p), p); });
