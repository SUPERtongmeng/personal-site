(function () {
  var shelf = document.getElementById('bookShelf');
  var items = [];
  var selected = -1;
  var transition = null;
  var esc = window.CurioVault.esc;
  var escAttr = window.CurioVault.escAttr;

  window.CollectionBooks = {
    render: render,
    showLoading: showLoading
  };

  function render(data) {
    if (!shelf) return;
    if (transition) transition.kill();
    if (window.gsap) window.gsap.killTweensOf(shelf.querySelectorAll('.book-feature *'));
    items = data || [];
    selected = -1;
    shelf.setAttribute('aria-busy', 'false');
    if (!items.length) {
      shelf.innerHTML = '<p class="collection-empty">还没有书籍收藏</p>';
      return;
    }

    shelf.innerHTML = '<div class="book-feature" id="bookFeature" aria-live="polite"></div>'
      + '<div class="book-library">'
      + '<div class="book-library-head"><div><span>COLLECTION</span><h2>我的书架</h2></div><strong>' + items.length + '<small> 本</small></strong></div>'
      + '<div class="book-grid" role="group" aria-label="选择书籍">' + items.map(bookButton).join('') + '</div>'
      + '</div>';

    shelf.querySelectorAll('.book-card').forEach(function (card) {
      var index = Number(card.dataset.bookIndex);
      card.addEventListener('focus', function () { select(index); });
      card.addEventListener('click', function () { select(index); });
      card.addEventListener('keydown', function (event) {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        var step = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
        var next = (index + step + items.length) % items.length;
        shelf.querySelector('[data-book-index="' + next + '"]').focus();
      });
    });
    var pager = document.createElement('div');
    pager.className = 'book-pagination';
    pager.innerHTML = '<span><strong>01</strong> / ' + pad(items.length) + '</span><button type="button" aria-label="上一本">←</button><button type="button" aria-label="下一本">→</button>';
    shelf.appendChild(pager);
    pager.querySelectorAll('button').forEach(function (button, index) {
      button.addEventListener('click', function () { select((selected + (index ? 1 : -1) + items.length) % items.length); });
    });
    select(0);
  }

  function bookButton(item, index) {
    var cover = window.CurioVault.getCoverSrc(item);
    return '<button class="book-card" type="button" data-book-index="' + index + '" aria-pressed="false">'
      + '<span class="book-card-number" aria-hidden="true">' + pad(index + 1) + '</span>'
      + '<span class="book-card-cover">' + coverMarkup(cover, item.title) + '</span>'
      + '<span class="book-card-copy"><strong>' + esc(item.title || '未命名书籍') + '</strong><small>' + esc(item.artist || '未填写作者') + '</small><span class="book-card-rating">' + ratingMarkup(item) + '</span></span>'
      + '</button>';
  }

  function select(index) {
    if (index < 0 || index >= items.length || selected === index) return;
    selected = index;
    var item = items[index];
    var cover = window.CurioVault.getCoverSrc(item);
    var tags = window.CurioVault.normalizeTags(item.tags, 5);
    var feature = document.getElementById('bookFeature');
    shelf.querySelectorAll('.book-card').forEach(function (card, cardIndex) {
      card.classList.toggle('is-selected', cardIndex === index);
      card.setAttribute('aria-pressed', String(cardIndex === index));
    });
    var markup = '<div class="book-feature-cover">'
      + '<svg class="book-backlight-filter" width="0" height="0" aria-hidden="true" focusable="false"><defs>'
      + '<filter id="book-cover-backlight" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB">'
      + '<feGaussianBlur in="SourceGraphic" stdDeviation="20" result="blurred" />'
      + '<feColorMatrix type="saturate" in="blurred" values="4" result="glow" />'
      + '<feComposite in="SourceGraphic" in2="glow" operator="over" />'
      + '</filter></defs></svg>'
      + '<div class="book-flat-cover">' + coverMarkup(cover, item.title) + '</div></div>'
      + '<div class="book-feature-copy">'
      + '<span class="book-eyebrow">' + (tags.length ? tags.slice(0, 3).map(esc).join(' · ') : 'THE READING ROOM') + '</span>'
      + '<h2 tabindex="0">' + esc(item.title || '未命名书籍') + '</h2>'
      + '<p class="book-byline">' + esc(item.artist || '未填写作者') + (item.year ? '<span>' + esc(item.year) + '</span>' : '') + '</p>'
      + '<div class="book-rating" aria-label="收藏评分">' + (item.rating != null && item.rating !== '' && Number.isFinite(Number(item.rating)) ? window.CurioVault.stars(item.rating) : '暂未评分') + '</div>'
      + '<p class="book-description" tabindex="0">' + esc(item.description || '暂时没有这本书的简介。') + '</p>'
      + '<div class="book-tags">' + tags.map(function (tag) { return '<span>' + esc(tag) + '</span>'; }).join('') + '</div>'
      + '<div class="book-actions">' + downloadMarkup(item) + '</div>'
      + '</div>';
    var pager = shelf.querySelector('.book-pagination');
    if (pager) pager.querySelector('strong').textContent = pad(index + 1);
    if (transition) transition.kill();
    if (window.gsap) window.gsap.killTweensOf(feature.querySelectorAll('*'));
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!window.gsap || reduced) {
      feature.innerHTML = markup;
      feature.style.opacity = '';
      return;
    }
    transition = window.gsap.timeline();
    if (feature.children.length) transition.to(feature.children, { opacity: 0, y: -8, duration: 0.16, ease: 'power2.in' });
    transition.add(function () {
      feature.innerHTML = markup;
      window.gsap.fromTo(feature.querySelector('.book-feature-cover'), { opacity: 0, y: 22, rotation: -2 }, { opacity: 1, y: 0, rotation: 0, duration: 0.65, ease: 'power3.out', clearProps: 'all' });
      window.gsap.fromTo(feature.querySelectorAll('.book-feature-copy > *'), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.45, stagger: 0.045, ease: 'power2.out', clearProps: 'all' });
    });
  }

  function ratingMarkup(item) {
    if (item.rating == null || item.rating === '' || !Number.isFinite(Number(item.rating))) return '<span class="book-unrated">暂未评分</span>';
    return '<span class="book-stars">' + window.CurioVault.stars(item.rating) + '</span>';
  }

  function downloadMarkup(item) {
    var url = item && typeof item.link === 'string' ? item.link.trim() : '';
    if (!url || !/^https?:\/\//i.test(url)) return '';
    return '<a class="book-download" href="' + escAttr(url) + '" target="_blank" rel="noopener" download>'
      + '<i class="fa-solid fa-download" aria-hidden="true"></i><span>下载 EPUB</span></a>';
  }

  function coverMarkup(url, title) {
    if (url) return '<img src="' + escAttr(url) + '" alt="" loading="lazy" decoding="async" />';
    return '<span class="book-cover-letter">' + esc(String(title || '?').charAt(0)) + '</span>';
  }

  function showLoading() {
    if (!shelf) return;
    if (transition) transition.kill();
    if (window.gsap) window.gsap.killTweensOf(shelf.querySelectorAll('.book-feature *'));
    shelf.setAttribute('aria-busy', 'true');
    shelf.innerHTML = '<div class="book-feature book-loading-feature" aria-hidden="true"><span class="book-loading-block book-loading-volume"></span><div class="book-loading-lines"><span class="book-loading-block"></span><span class="book-loading-block"></span><span class="book-loading-block"></span><span class="book-loading-block"></span></div></div>'
      + '<div class="book-library book-loading-library" aria-hidden="true"><div class="book-loading-heading"><span class="book-loading-block"></span><span class="book-loading-block"></span></div><div class="book-grid">'
      + Array(4).fill('<span class="book-loading-card"><i class="book-loading-block"></i><b class="book-loading-block"></b><b class="book-loading-block"></b></span>').join('')
      + '</div></div>';
  }

  function pad(value) {
    return value < 10 ? '0' + value : String(value);
  }
})();
