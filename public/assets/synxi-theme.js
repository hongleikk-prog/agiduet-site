/* Synxi homepage day/night colors.
 * Day colors 06:00–18:00 in the visitor's local time, night colors otherwise.
 * A choice made in the menu (自动/白天/黑夜) is kept in localStorage 'synxi-theme'.
 * Loaded synchronously in <head> so the first paint already has the right colors. */
(function () {
  var root = document.documentElement;
  var KEY = 'synxi-theme';
  function saved() {
    try { var v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'auto'; } catch (e) { return 'auto'; }
  }
  function pick() {
    var p = saved();
    if (p !== 'auto') return p;
    var h = new Date().getHours();
    return h >= 6 && h < 18 ? 'light' : 'dark';
  }
  function apply() {
    var t = pick();
    if (root.getAttribute('data-theme') !== t) root.setAttribute('data-theme', t);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#0A0B0D' : '#FFFFFF');
  }
  function mark() {
    var cur = saved();
    var btns = document.querySelectorAll('[data-theme-choice]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-pressed', btns[i].getAttribute('data-theme-choice') === cur ? 'true' : 'false');
    }
  }
  apply();
  document.addEventListener('DOMContentLoaded', function () {
    apply();
    var groups = document.querySelectorAll('.sx-appearance');
    for (var g = 0; g < groups.length; g++) groups[g].hidden = false;
    var btns = document.querySelectorAll('[data-theme-choice]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function (ev) {
        ev.stopPropagation();
        var c = this.getAttribute('data-theme-choice');
        try { if (c === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, c); } catch (e) {}
        apply();
        mark();
      });
    }
    mark();
    setTimeout(function () { root.classList.add('sx-ready'); }, 50);
    setInterval(apply, 60000);
  });
})();
