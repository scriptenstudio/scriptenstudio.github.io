(function () {
  var rootEl = document.documentElement;
  rootEl.classList.add('js-booting');
  window.setTimeout(function () {
    if (!document.getElementById('cinema-stage-world')) {
      rootEl.classList.remove('js-booting');
    }
  }, 4500);
})();
