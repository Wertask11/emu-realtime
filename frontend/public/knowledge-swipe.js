/* Swipe uses the existing filter buttons so selection/rendering stay identical. */
(function () {
  'use strict';
  var order = ['recommended', 'new', 'monthly', 'good', 'change'];
  var gesture = null, pointers = new Set(), suppressClickUntil = 0;
  function available() {
    if (!matchMedia('(max-width:760px)').matches) return false;
    if (document.querySelector('.overlay.open,dialog[open]')) return false;
    try { if (parent !== window && parent.EmuOnboarding && parent.EmuOnboarding.isRunning()) return false; } catch (_) {}
    return true;
  }
  document.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'touch') return;
    if (!pointers.size) suppressClickUntil = 0;
    pointers.add(e.pointerId);
    if (pointers.size !== 1 || !available()) { gesture = null; return; }
    if (!e.target.closest('#posts,#topFilters')) return;
    if (e.target.closest('a,input,textarea,select,[contenteditable],button:not([data-filter])')) return;
    gesture = { id:e.pointerId,x:e.clientX,y:e.clientY,at:Date.now() };
  }, { passive:true });
  document.addEventListener('pointermove', function (e) {
    if (!gesture || e.pointerId !== gesture.id) return;
    var dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
    if (Math.abs(dy) > 24 && Math.abs(dy) >= Math.abs(dx)) gesture = null;
  }, { passive:true });
  document.addEventListener('pointerup', function (e) {
    pointers.delete(e.pointerId);
    var start = gesture;
    if (!start || e.pointerId !== start.id) return;
    gesture = null;
    var dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!available() || Date.now() - start.at > 900 || Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    var selection = window.getSelection();
    if (selection && !selection.isCollapsed) return;
    var active = document.querySelector('#topFilters [data-filter][aria-pressed="true"]');
    var current = active ? order.indexOf(active.dataset.filter) : -1;
    var next = current + (dx < 0 ? 1 : -1);
    if (current < 0 || next < 0 || next >= order.length) return;
    var button = document.querySelector('#topFilters [data-filter="' + order[next] + '"]');
    if (!button) return;
    button.click();
    suppressClickUntil = Date.now() + 400;
    document.documentElement.classList.remove('filters-away');
    var selected = document.querySelector('#topFilters [data-filter][aria-pressed="true"]');
    if (selected) selected.scrollIntoView({block:'nearest',inline:'nearest'});
  }, { passive:true });
  document.addEventListener('pointercancel', function (e) { pointers.delete(e.pointerId);gesture = null; }, { passive:true });
  window.addEventListener('blur', function () { pointers.clear();gesture = null; });
  document.addEventListener('click', function (e) {
    if (e.isTrusted && Date.now() < suppressClickUntil) { e.preventDefault();e.stopImmediatePropagation(); }
  }, true);
})();
