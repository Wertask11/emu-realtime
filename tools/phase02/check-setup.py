"""Exercise local Firebase and WebAuthn through the normal browser entry."""
import secrets
import time
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page()
    page.set_default_timeout(12000)
    cdp=page.context.new_cdp_session(page)
    cdp.send('WebAuthn.enable')
    first=cdp.send('WebAuthn.addVirtualAuthenticator',{'options':{'protocol':'ctap2','transport':'internal',
        'hasResidentKey':True,'hasUserVerification':True,'isUserVerified':True,'automaticPresenceSimulation':True}})
    page.goto('http://localhost:3036/')
    page.get_by_text('SchoolParkをはじめる',exact=True).click()
    email=secrets.token_hex(12)+'@example.invalid'
    password=secrets.token_urlsafe(24)
    page.locator('#email').fill(email)
    page.locator('#password').fill(password)
    page.get_by_text('新しく登録する',exact=True).click()
    page.locator('#owner').wait_for()
    initial=page.locator('#summary').inner_text().split('　公式パス')[0]
    page.get_by_text('Wallet',exact=True).click()
    assert '資産残高は未取得' in page.locator('#details').inner_text()
    page.get_by_text('購入希望を保存',exact=True).click()
    page.locator('#requests').get_by_text('購入希望を保存しました',exact=True).wait_for()
    page.get_by_text('購入希望を取り消す',exact=True).click()
    page.get_by_text('購入希望を取り消しました',exact=True).wait_for()
    page.get_by_text('購入希望を保存',exact=True).click()
    page.locator('#requests').get_by_text('購入希望を保存しました',exact=True).wait_for()
    page.get_by_text('本人確認の準備を保存',exact=True).click()
    page.locator("#requests").filter(has_text="本人確認の準備を保存しました").wait_for()
    page.locator('#register').click()
    page.get_by_text('パスキーを登録しました。',exact=True).wait_for()
    page.locator('#reauthenticate').click()
    page.wait_for_timeout(800)
    cdp.send('WebAuthn.removeVirtualAuthenticator',{'authenticatorId':first['authenticatorId']})
    cdp.send('WebAuthn.addVirtualAuthenticator',{'options':{'protocol':'ctap2','transport':'internal',
        'hasResidentKey':True,'hasUserVerification':True,'isUserVerified':True,'automaticPresenceSimulation':True}})
    page.locator('#register').click()
    page.locator('#keys button').nth(1).wait_for()
    page.reload()
    page.locator('#owner').wait_for()
    page.locator('#logout').click()
    page.locator('#passkey').wait_for()
    start=time.monotonic()
    with page.expect_response(lambda r:r.url.endswith('/login-finish')) as finish:
        page.locator('#passkey').click()
    page.locator('#owner').wait_for()
    elapsed=time.monotonic()-start
    assert page.locator('#summary').inner_text().split('　公式パス')[0]==initial
    proof=finish.value.request.post_data_json
    def replay():
        return page.evaluate("""async body=>(await fetch('/api/setup/login-finish',{method:'POST',
            headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).status""",proof)
    assert replay()==400
    page.once('dialog',lambda d:d.accept())
    page.locator('#keys button').filter(has_text='登録のパスキーを削除').last.click()
    page.locator('#login').wait_for()
    assert page.request.get('http://localhost:3036/api/setup/me').status==401
    page.locator('#email').fill(email);page.locator('#password').fill(password)
    page.get_by_text('ログインする',exact=True).click();page.locator('#owner').wait_for()
    assert initial==page.locator('#summary').inner_text().split('　公式パス')[0] and page.locator('#keys button').count()==1
    page.locator('#register').click()
    page.locator('#notice').filter(has_text='登録済みのパスキーで再認証').wait_for()
    print(f'PASS: normal entry, Firebase signup, owner profile/wallet, WebAuthn enrollment, reload/resume, discoverable sign-in ({elapsed:.2f}s synthetic local), replay rejected, key removal invalidates session; City not entered.')
