// Remember the visitor's language choice so "/" sends them back to it next time.
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('a[data-lang]');
  if (!a) return;
  try { localStorage.setItem('agiduet-lang', a.getAttribute('data-lang')); } catch (err) {}
});

// Close the three-line menu when the visitor taps outside it or presses Escape.
document.addEventListener('click', function (e) {
  var open = document.querySelector('details.site-menu[open]');
  if (open && !open.contains(e.target)) open.removeAttribute('open');
});
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  var open = document.querySelector('details.site-menu[open]');
  if (open) { open.removeAttribute('open'); open.querySelector('summary').focus(); }
});
