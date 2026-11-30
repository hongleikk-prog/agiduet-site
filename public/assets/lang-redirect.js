// Language negotiation for "/": saved choice, else English browsers → /en/, everyone else → /zh/.
(function () {
  var lang = 'zh';
  try {
    var saved = localStorage.getItem('agiduet-lang');
    if (saved === 'zh' || saved === 'en') { lang = saved; }
    else {
      var list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
      for (var i = 0; i < list.length; i++) {
        var l = String(list[i]).toLowerCase();
        if (l.indexOf('zh') === 0) { lang = 'zh'; break; }
        if (l.indexOf('en') === 0) { lang = 'en'; break; }
      }
    }
  } catch (e) {}
  location.replace('/' + lang + '/' + location.hash);
})();
