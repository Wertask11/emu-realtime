import time
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p=b.new_page()
    p.goto('http://127.0.0.1:3037/city')
    child=p.frame_locator('iframe')
    child.locator('body').wait_for()
    frame=p.frames[1]
    def until(expression):
        for _ in range(100):
            if frame.evaluate(expression): return
            time.sleep(.05)
        raise AssertionError(expression)
    frame.evaluate("""() => {window.inbox=[];onmessage=e=>inbox.push(e.data);
      let seq=0;window.send=(op,fields={})=>{
        const requestId=crypto.randomUUID();parent.postMessage({v:1,seq:++seq,requestId,op,...fields},location.origin);return requestId;
      };send('ready',{build:'fixture-only'});}""")
    until("inbox.some(m=>m.state==='entered'&&m.firstVisit&&m.tutorialStep===1)")
    frame.evaluate("send('open',{target:'wallet',from:{}})")
    until("inbox.some(m=>m.op==='opened')")
    p.locator('#close-panel').click()
    until("inbox.some(m=>m.op==='closed'&&m.refresh.includes('session'))")
    frame.evaluate("send('status',{reason:'visible'})")
    until("inbox.filter(m=>m.state==='entered').length===2")
    frame.evaluate("send('tutorial',{step:2,action:'progress'})")
    until("inbox.some(m=>m.op==='tutorialAck'&&m.saved)")
    assert p.request.get('http://127.0.0.1:3037/city-app/index.html').status==403
    print('PASS: same-origin test iframe ready / entered / open / opened / closed / status / tutorial / tutorialAck, direct child denied. Synthetic qualification and synthetic child only.')
