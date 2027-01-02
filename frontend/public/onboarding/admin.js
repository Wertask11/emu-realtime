/* Existing owner authentication/API is supplied by membership-admin.html. */
(function () {
  'use strict';
  var api = function (path, options) { return window.emuAdminApi(path, options); };
  function mount() {
    var tab = document.getElementById('tab-emu');
    if (!tab || document.getElementById('obAdmin')) return;
    var box = document.createElement('section'); box.id = 'obAdmin'; box.className = 'card';
    box.innerHTML = '<h3>ミッション帳</h3><p>「はじめての冒険」は、2027年1月2日に終わりました。ここで決めるのは、ミッションごとに渡す EMUER です。合計の上限1,000 EMUERは固定です。変更は次の受け取りから適用されます。</p><button type="button" data-ob-load>設定を読む</button><form hidden data-ob-settings><label hidden>公開範囲 <select name="rollout"><option value="all">全員</option><option value="owner">運営・確認用だけ</option></select></label><div data-ob-amounts></div><button type="submit">設定を保存</button></form><p role="status" data-ob-status></p>';
    tab.appendChild(box);
    var form = box.querySelector('form'), status = box.querySelector('[role=status]');
    box.querySelector('[data-ob-load]').onclick = async function () {
      try {
        var cfg = await api('/api/emu/onboarding/config');
        form.elements.rollout.value = cfg.rollout;
        var amounts = box.querySelector('[data-ob-amounts]'); amounts.replaceChildren();
        cfg.missions.forEach(function (m) {
          if (m.id === 'tutorial') return;
          var label = document.createElement('label'); label.style.cssText = 'display:flex;gap:12px;align-items:center;margin:8px 0'; label.append(document.createTextNode(m.title));
          var input = document.createElement('input'); input.type = 'number'; input.min = '0'; input.max = '1000'; input.step = '1'; input.required = true; input.name = m.id; input.value = m.reward; input.style.width = '6em'; label.append(input, document.createTextNode('EMUER')); amounts.append(label);
        });
        form.hidden = false; status.textContent = '設定を読みました。';
      } catch (_) { status.textContent = '設定を読めませんでした。運営のログインと通信を確認してください。'; }
    };
    form.onsubmit = async function (event) {
      event.preventDefault(); var button = form.querySelector('button'), amounts = {};
      if (!form.reportValidity()) return;
      box.querySelectorAll('input').forEach(function (input) { amounts[input.name] = Number(input.value); });
      if (!confirm('今後受け取るミッション報酬を変更しますか？')) return;
      button.disabled = true;
      try { await api('/api/emu/onboarding/config', { method: 'PUT', body: { rollout: form.elements.rollout.value, amounts: amounts } }); status.textContent = '保存しました。既存の報酬は変更していません。'; }
      catch (_) { status.textContent = '保存できませんでした。変更内容は画面に残っています。'; }
      finally { button.disabled = false; }
    };
  }
  window.addEventListener('load', function () {
    var tab = document.getElementById('tab-emu'); if (!tab) return;
    mount(); new MutationObserver(mount).observe(tab, { childList: true });
  });
})();
