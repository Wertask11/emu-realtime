/* キーボードのショートカット（11/30 オーナー：「旧SchoolParkで設定から番号をうったらその画面になるやつを、
   今の Emu for SchoolPark の仕様に合わせて復活して」「パソコン版だけの機能でいい。スマホはいらない」）。

   旧SchoolPark（8月まで）は「設定 → カスタムキー 1〜4」で、数字キーに画面を割り当てていた。
   今の画面に合わせて 1〜9 にした。最初の 1〜5 は左のメニューの番号（01 知識を読む … 05 City）と同じ。
   「?」で一覧を出す。割り当ては設定（⚙️）でいつでも変えられ、この端末にだけ残す。

   押しても動かないとき：文字を入力しているとき・Ctrl/Alt/⌘ と一緒のとき・ゲームや小部屋を開いているとき。
   スマホ・タブレット（指で触る画面）では、設定の欄も出さず、キーも見ない。 */
(function () {
  'use strict';
  var STORE = 'emuShortcutKeys.v1';
  var KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  var call = function (name) { var a = [].slice.call(arguments, 1); return function () { var f = window[name]; if (typeof f === 'function') return f.apply(window, a); }; };
  var ACTIONS = [
    { id: 'none', label: '（なし）' },
    { id: 'read', label: '📙 知識を読む', run: call('showEmuFeed') },
    { id: 'search', label: '🔎 知識を探す', run: call('showEmuRequests') },
    { id: 'practice', label: '🧭 知識を試す', run: call('showEmuPractice') },
    { id: 'wisdom', label: '📚 知恵ライブラリ', run: call('showEmuWisdom') },
    { id: 'city', label: '🏙️ City', run: call('showEmuCity') },
    { id: 'post', label: '✏️ 投稿する', run: function () { var b = document.getElementById('openPostFormButton'); if (b) b.click(); } },
    { id: 'passport', label: '🎫 パスポート', run: call('openSpPassport') },
    { id: 'reizo', label: '🧊 冷蔵庫くんに聞く', run: call('spReizoOpen') },
    { id: 'lab', label: '🧪 Knowledge Lab', run: call('openEmuKnowledgeLab') },
    { id: 'text', label: '📖 Knowledge Text', run: call('openSpRoom', '/admin/room1/index.html', 'Knowledge Text') },
    { id: 'calendar', label: '📅 カレンダー', run: call('spCalendarOpen') },
    { id: 'rewards', label: '🎁 報酬・ログインボーナス', run: call('wsOpenRewards') },
    { id: 'me', label: '🙂 名前と写真', run: call('openMeSheet') },
    { id: 'settings', label: '⚙️ 設定', run: call('openSettingsSheet') }
  ];
  var DEFAULTS = { '1': 'read', '2': 'search', '3': 'practice', '4': 'wisdom', '5': 'city', '6': 'post', '7': 'passport', '8': 'reizo', '9': 'calendar' };
  var byId = {}; ACTIONS.forEach(function (a) { byId[a.id] = a; });

  function isPc() {
    try {
      if (/Android|iPhone|iPad|iPod|Mobile|Silk|Kindle|BlackBerry|Opera Mini/i.test(navigator.userAgent || '')) return false;
      return window.matchMedia('(pointer: fine)').matches && window.innerWidth >= 900;
    } catch (e) { return false; }
  }
  function load() {
    var map = Object.assign({}, DEFAULTS);
    try {
      var saved = JSON.parse(localStorage.getItem(STORE) || '{}');
      KEYS.forEach(function (k) { if (saved && byId[saved[k]]) map[k] = saved[k]; });
    } catch (e) {}
    return map;
  }
  function save(map) { try { localStorage.setItem(STORE, JSON.stringify(map)); } catch (e) {} }

  /* 押してよい場面か */
  function typing(el) {
    if (!el) return false;
    var tag = String(el.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || !!el.isContentEditable;
  }
  function blocked() {
    var b = document.body;
    if (!b) return true;
    /* ゲーム（ECHO FIELD・林檎）・小部屋（日常の神々など）・メンテナンスの幕を開いているとき */
    if (b.classList.contains('room2-open') || b.classList.contains('room3-open') || b.classList.contains('sp-room-open')) return true;
    var mt = document.getElementById('emuMaintenance');
    if (mt && mt.offsetParent !== null) return true;
    /* ログインする前（メインの画面がまだ出ていない） */
    var main = document.getElementById('mainApp');
    if (main && main.offsetParent === null && getComputedStyle(main).position !== 'fixed') return true;
    return false;
  }

  function run(key) {
    var a = byId[load()[key]];
    if (!a || !a.run) return false;
    try { a.run(); } catch (e) { return false; }
    toast(key + '：' + a.label.replace(/^\S+\s/, ''));
    return true;
  }

  var toastTimer = null;
  function toast(text) {
    var el = document.getElementById('emuKeyToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'emuKeyToast';
      el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:100000;background:rgba(20,19,16,.88);color:#F4F1EA;padding:8px 16px;border-radius:999px;font-size:13px;pointer-events:none;transition:opacity .25s;opacity:0';
      document.body.appendChild(el);
    }
    el.textContent = '⌨ ' + text;
    el.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.style.opacity = '0'; }, 1400);
  }

  /* 「?」で出す一覧 */
  function help(show) {
    var el = document.getElementById('emuKeyHelp');
    if (show === false) { if (el) { el.hidden = true; el.style.display = 'none'; } return; }
    if (!el) {
      el = document.createElement('div');
      el.id = 'emuKeyHelp';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', 'キーボードのショートカット');
      el.style.cssText = 'position:fixed;inset:0;z-index:100001;background:rgba(20,19,16,.45);display:flex;align-items:center;justify-content:center';
      el.addEventListener('click', function (e) { if (e.target === el || e.target.closest('[data-key-close]')) help(false); });
      document.body.appendChild(el);
    }
    var map = load();
    el.innerHTML = '<div style="background:#FBF9F3;color:#141310;border-radius:14px;padding:20px 22px;min-width:300px;max-width:92vw;box-shadow:0 12px 40px rgba(0,0,0,.25);font-size:14px;line-height:1.9">'
      + '<div style="font-weight:700;font-size:16px;margin-bottom:6px">⌨ キーボードのショートカット</div>'
      + KEYS.map(function (k) { var a = byId[map[k]]; return '<div><kbd style="' + KBD + '">' + k + '</kbd> ' + esc(a ? a.label : '（なし）') + '</div>'; }).join('')
      + '<div style="margin-top:6px"><kbd style="' + KBD + '">?</kbd> この一覧</div>'
      + '<div style="color:#6E695C;font-size:12px;margin-top:8px">割り当ては ⚙️ 設定 の「キーボードのショートカット」で変えられます。</div>'
      + '<button type="button" data-key-close style="margin-top:10px;padding:6px 14px;border-radius:8px;border:1px solid rgba(20,19,16,.2);background:#fff;font:inherit;cursor:pointer">閉じる</button></div>';
    el.hidden = false;
    el.style.display = 'flex';
  }
  var KBD = 'display:inline-block;min-width:1.6em;text-align:center;padding:0 6px;border:1px solid rgba(20,19,16,.25);border-bottom-width:2px;border-radius:6px;background:#fff;font-family:Inter,ui-monospace,monospace;font-size:12px';
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function onKey(e) {
    if (!isPc() || e.defaultPrevented || e.repeat) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (typing(e.target) || typing(document.activeElement)) return;
    var help0 = document.getElementById('emuKeyHelp');
    if (e.key === 'Escape' && help0 && !help0.hidden) { help(false); return; }
    if (blocked()) return;
    if (e.key === '?') { e.preventDefault(); help(true); return; }
    if (KEYS.indexOf(e.key) < 0) return;
    if (help0 && !help0.hidden) help(false);
    if (run(e.key)) e.preventDefault();
  }

  /* 設定（⚙️）の欄。パソコンのときだけ出す */
  function mountSettings() {
    var body = document.querySelector('#spSettingsPanel .sp-panel-body');
    if (!body) return;
    var box = document.getElementById('emuKeySettings');
    if (!box) {
      box = document.createElement('div');
      box.className = 'sp-panel-section';
      box.id = 'emuKeySettings';
      var after = document.getElementById('emuIdentitySettings');
      if (after && after.parentNode === body) body.insertBefore(box, after.nextSibling); else body.appendChild(box);
      box.addEventListener('change', function (e) {
        var sel = e.target.closest('select[data-key]');
        if (!sel) return;
        var map = load(); map[sel.dataset.key] = byId[sel.value] ? sel.value : 'none'; save(map);
        toast(sel.dataset.key + ' に「' + (byId[map[sel.dataset.key]].label) + '」');
      });
      box.addEventListener('click', function (e) {
        if (e.target.closest('[data-key-reset]')) { save(Object.assign({}, DEFAULTS)); render(); toast('はじめの割り当てに戻しました'); }
      });
    }
    function render() {
      var map = load();
      box.innerHTML = '<div class="sp-panel-section-title">⌨ キーボードのショートカット（パソコン）</div>'
        + '<p class="emu-me-note" style="margin:4px 0 10px">数字キーを押すと、その画面が開きます。文字を入力しているときは動きません。「?」で一覧。</p>'
        + KEYS.map(function (k) {
          return '<label style="display:flex;align-items:center;gap:10px;margin:6px 0"><kbd style="' + KBD + '">' + k + '</kbd>'
            + '<select data-key="' + k + '" aria-label="' + k + ' キーで開く画面" style="flex:1;padding:6px 8px;border-radius:8px;font:inherit">'
            + ACTIONS.map(function (a) { return '<option value="' + a.id + '"' + (map[k] === a.id ? ' selected' : '') + '>' + esc(a.label) + '</option>'; }).join('')
            + '</select></label>';
        }).join('')
        + '<button type="button" class="sp-panel-btn secondary" data-key-reset>はじめの割り当てに戻す</button>';
    }
    render();
    box.hidden = !isPc();
  }

  document.addEventListener('keydown', onKey);
  function boot() { mountSettings(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.addEventListener('resize', function () { var b = document.getElementById('emuKeySettings'); if (b) b.hidden = !isPc(); });

  window.EmuShortcutKeys = { load: load, defaults: DEFAULTS, actions: ACTIONS.map(function (a) { return a.id; }), run: run, isPc: isPc, help: help };
})();
