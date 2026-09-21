// Chinese characters and radicals for the decorative matrix.
(function () {
  var matrix = document.getElementById('glyphBackground');
  if (!matrix) return;
  var glyphs = Array.from('亻氵忄扌艹辶宀讠钅纟犭礻衤阝彳灬冫刂匚凵勹卩丷巛爫疒罒竹木水火土日月山川云雨风林光影星河书音乐梦心文知秋海花石禾言');
  var frame = 0;
  var lastColumns = 0;
  var pulseTimer = 0;
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function pulse() {
    if (document.hidden || reducedMotion.matches) return;
    var available = Array.from(matrix.children).filter(function (span) {
      return !span.classList.contains('is-pulsing');
    });
    var count = Math.min(available.length, Math.max(1, Math.round(matrix.children.length * .032)));
    for (var i = 0; i < count; i++) {
      var index = Math.floor(Math.random() * available.length);
      var span = available.splice(index, 1)[0];
      span.style.setProperty('--pulse-duration', (2.4 + Math.random() * 3).toFixed(2) + 's');
      span.classList.add('is-pulsing');
    }
    pulseTimer = window.setTimeout(pulse, 350 + Math.random() * 550);
  }

  function restartPulse() {
    window.clearTimeout(pulseTimer);
    matrix.querySelectorAll('.is-pulsing').forEach(function (span) {
      span.classList.remove('is-pulsing');
    });
    pulse();
  }

  matrix.addEventListener('animationend', function (event) {
    if (event.animationName === 'smooth-pulse') event.target.classList.remove('is-pulsing');
  });
  document.addEventListener('visibilitychange', restartPulse);
  reducedMotion.addEventListener('change', restartPulse);
  function draw() {
    frame = 0;
    var columns = Math.max(1, Math.floor(window.innerWidth / 40));
    var count = columns * Math.ceil(window.innerHeight / 40);
    if (matrix.children.length === count && lastColumns === columns) return;
    lastColumns = columns;
    var fragment = document.createDocumentFragment();
    var placed = [];
    for (var i = 0; i < count; i++) {
      var span = document.createElement('span');
      var nearby = new Set(placed.slice(Math.max(0, i - 10), i));
      var column = i % columns;
      if (i >= columns) {
        for (var offset = -2; offset <= 2; offset++) {
          if (column + offset >= 0 && column + offset < columns) {
            nearby.add(placed[i - columns + offset]);
          }
        }
      }
      var available = glyphs.filter(function (glyph) { return !nearby.has(glyph); });
      var glyph = available[Math.floor(Math.random() * available.length)];
      placed.push(glyph);
      span.textContent = glyph;
      fragment.appendChild(span);
    }
    matrix.replaceChildren(fragment);
    restartPulse();
  }
  window.addEventListener('resize', function () {
    if (!frame) frame = window.requestAnimationFrame(draw);
  });
  draw();
})();
