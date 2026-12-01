'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../../frontend/public');
test('Adventure admin card uses the existing exported owner API; loading is manual, amounts validated, no duplicate panel', async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.setContent('<!doctype html><section id="tab-emu"></section>');
    await page.evaluate(() => {
      window.__calls = [];
      // Intentionally no global api(): membership-admin.html's api is module-scoped.
      window.emuAdminApi = async (path, options) => {
        window.__calls.push({ path, options });
        return { rollout: 'all', missions: [{ id: 'post1', title: 'はじめての知識', reward: 30 }, { id: 'tutorial', title: 'はじめの一歩', reward: 0 }] };
      };
    });
    await page.addScriptTag({ content: fs.readFileSync(path.join(ROOT, 'onboarding/admin.js'), 'utf8') });
    await page.evaluate(() => window.dispatchEvent(new Event('load')));
    assert.equal(await page.locator('#obAdmin').count(), 1);
    assert.equal(await page.evaluate(() => window.__calls.length), 0, 'no automatic configuration reads');
    await page.locator('[data-ob-load]').click();
    await page.locator('[data-ob-settings]:not([hidden])').waitFor();
    assert.equal(await page.locator('[data-ob-amounts] input').count(), 1, 'title reward remains fixed');
    await page.locator('[name=post1]').fill('1001');
    await page.locator('button[type=submit]').click();
    assert.equal(await page.evaluate(() => window.__calls.length), 1);
    await page.locator('[name=post1]').fill('50');
    page.on('dialog', dialog => dialog.accept());
    await page.locator('button[type=submit]').click();
    await page.locator('[data-ob-status]', { hasText: '保存しました' }).waitFor();
    const calls = await page.evaluate(() => window.__calls);
    assert.equal(calls.length, 2); assert.equal(calls[1].path, '/api/emu/onboarding/config');
    assert.deepEqual(calls[1].options, { method: 'PUT', body: { rollout: 'all', amounts: { post1: 50 } } });
    assert.match(fs.readFileSync(path.join(ROOT, 'membership-admin.html'), 'utf8'), /src="\/onboarding\/admin.js"/);
  } finally { await browser.close(); }
});
