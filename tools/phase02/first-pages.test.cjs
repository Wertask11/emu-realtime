'use strict';
// 最初のページ（入口・街）は、サーバーが眠っていても出るように Vercel から出す（2026-12-31）。写しが古くなっていないか
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { PAGES, page, staticFiles } = require('./static-files.cjs');
const root = path.resolve(__dirname, '../..'), pub = path.join(root, 'frontend/public');
test('Vercel に置いた最初のページは、元のページと同じ', () => { for (const url of Object.keys(PAGES)) assert.equal(fs.readFileSync(path.join(pub, url), 'utf8'), page(root, url), url); });
test('入口と街のページには、本番の印が付いている', () => { for (const url of ['/entry/index.html', '/city/index.html']) assert.match(page(root, url), /<html data-live="1"/); });
test('入口と街の部品は、元のファイルと同じ', () => { for (const [url, from] of staticFiles(root)) if (/\.(?:js|css)$/.test(url) && fs.existsSync(path.join(pub, url))) assert.ok(fs.readFileSync(path.join(pub, url)).equals(fs.readFileSync(from)), url); });
test('Render では、置いた写しではなく、サーバーが確かめて返すページを使う', () => { const s = fs.readFileSync(path.join(root, 'backend/server.js'), 'utf8'), m = /app\.use\(\(req, res, next\) => (\/.+?\/)\.test\(req\.path\) \? next\(\) : publicFiles/.exec(s); assert.ok(m); const r = new RegExp(m[1].slice(1, -1)); for (const [p, ok] of [['/entry/', true], ['/entry', true], ['/city', true], ['/city/', true], ['/entry/app.css', false], ['/city-app/index.html', false], ['/', false]]) assert.equal(r.test(p), ok, p); });
