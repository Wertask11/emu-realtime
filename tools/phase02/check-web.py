"""Exercise the isolated UI with Chromium. Start preview.cjs before running."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

base = 'http://127.0.0.1:3035'
states = json.loads((Path(__file__).parent / 'web/states.json').read_text())
sizes = [(1280,720),(1366,768),(1920,1080),(360,800),(390,844),(412,860),(844,390)]
evidence = Path(os.environ.get('EVIDENCE_DIR', '/tmp/phase02-web-evidence'))
evidence.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page(reduced_motion='reduce')
    page.route('https://**/*', lambda route: route.abort())
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.goto(base)
    page.get_by_text('TAP TO START', exact=True).click()
    page.wait_for_selector('#app[data-id="02"]', state="attached")
    page.get_by_text('公式パスを見る', exact=True).first.click()
    page.wait_for_selector('#app[data-id="03"]', state="attached")
    page.goto(base + '/#/24/success')
    page.wait_for_selector('#app[data-id="08"]', state="attached")
    assert page.request.get(base + '/pay').status == 403
    page.goto(base + '/review.html?bare=1')
    results = []
    for width, height in sizes:
        page.set_viewport_size({'width': width, 'height': height})
        rows = page.evaluate("""async states => {
          const rows = [];
          for (const [id,title,list] of states) for (const [state,label] of list) {
            history.replaceState(null,'','#/'+id+'/'+state);
            dispatchEvent(new HashChangeEvent('hashchange'));
            const root = document.querySelector('#app');
            const ok = root.dataset.id === id && document.querySelector('#live').textContent.includes(label)
              && !!root.querySelector('[data-screen-root]') && root.querySelector('[data-screen-root]').getBoundingClientRect().height > 0;
            rows.push({id,state,ok,overflow:document.documentElement.scrollWidth > innerWidth+1});
          }
          return rows;
        }""", states)
        results.append({'size': [width,height], 'cases': rows})
    for name, target, width in [('start','01/day',390),('passport','15/default',1280),('wallet','19/outside',390)]:
        page.set_viewport_size({'width':width,'height':844})
        page.goto(base+'/review.html?bare=1#/'+target)
        page.screenshot(path=str(evidence/(name+'.png')))
    (evidence/'render-results.json').write_text(json.dumps({'tests':results,'errors':errors},ensure_ascii=False))
    cases=[c for group in results for c in group['cases']]
    print(len(cases),'cases;',sum(c['ok'] for c in cases),'rendered;',sum(c['overflow'] for c in cases),'overflows;',errors)
    assert len(cases)==1169 and all(c['ok'] and not c['overflow'] for c in cases) and not errors
