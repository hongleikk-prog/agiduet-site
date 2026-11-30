// Remember the visitor's language choice so "/" sends them back to it next time.
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('a[data-lang]');
  if (!a) return;
  try { localStorage.setItem('agiduet-lang', a.getAttribute('data-lang')); } catch (err) {}
});
