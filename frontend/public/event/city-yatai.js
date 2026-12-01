/* City の夜祭りの屋台（city-yatai.css と組）。旧SchoolPark の屋台の中身はそのまま、City の窓で遊びやすくする。
   - 札の「開園祭」→「夜祭り」
   - 屋台の絵は窓いっぱいに（はみ出たぶんは切る）
   - 遊ぶ・作るあいだは body に yatai-playing（メニューをしまう）
   - Esc で閉じる（窓の中にいると、City の Esc が届かない）。閉じる知らせは今までと同じ（× を押したのと同じ） */
(function () {
  var d = document;
  d.documentElement.classList.add('city-yatai');
  function setup() {
    d.title = d.title.replace('SchoolPark 開園祭', 'SchoolPark City 夜祭り');
    Array.prototype.forEach.call(d.querySelectorAll('.badge'), function (b) { if (/開園祭/.test(b.textContent)) b.textContent = '夜祭り'; });
    var svg = d.querySelector('.stage > svg');
    if (svg) svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    var overlay = d.querySelector('.game-overlay, .cook-overlay');
    function sync() { d.body.classList.toggle('yatai-playing', !!overlay && overlay.classList.contains('show')); }
    if (overlay && typeof MutationObserver === 'function') new MutationObserver(sync).observe(overlay, { attributes: true, attributeFilter: ['class'] });
    sync();
    d.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var close = d.getElementById('closeBtn');
      if (close) { e.preventDefault(); close.click(); }
    });
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', setup); else setup();
})();
