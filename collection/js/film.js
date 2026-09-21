(function () {
  var allItems = [];
  var items = [];
  var category = 'movie';
  var selected = -1;
  var remembered = { movie: 0, tv: 0 };
  var stack = document.getElementById('cinemaStack');
  var info = document.getElementById('cinemaInfo');
  var background = document.getElementById('cinemaBackground');
  var switcher = document.querySelector('.cinema-switch');
  var esc = window.CurioVault.esc;
  var scene = null;
  var sceneCategory = '';
  var sceneCopies = 0;
  var coverRatios = Object.create(null);
  var layoutFrame = 0;
  var dialPosition = 0;
  var dialTarget = 0;
  var dialVelocity = 0;
  var dialStep = Math.PI / 10;
  var dialFrame = 0;
  var dialFrameTime = 0;
  var wheelDelta = 0;
  var lastWheelStep = 0;
  var lastWheelTime = 0;
  var mobileMedia = window.matchMedia('(max-width: 760px)');
  var mobileScrollFrame = 0;

  new ResizeObserver(scheduleBackgroundLayout).observe(background);
  new ResizeObserver(layoutDial).observe(stack);
  mobileMedia.addEventListener('change', function () {
    layoutDial();
    if (mobileMedia.matches && selected >= 0) centerMobileCard(selected, false);
  });
  bindDial();

  window.CollectionFilm = { render: render, showLoading: showLoading, showError: showError };

  switcher.querySelectorAll('button').forEach(function (button) {
    button.addEventListener('click', function () {
      if (category === button.dataset.filmType) return;
      category = button.dataset.filmType;
      renderCategory();
    });
  });

  function render(data) {
    allItems = data;
    renderCategory();
  }

  function renderCategory() {
    cancelAnimationFrame(dialFrame);
    dialFrame = 0;
    dialVelocity = 0;
    wheelDelta = 0;
    items = allItems.filter(function (item) { return item.category === category; });
    dialStep = Math.PI * .4 / Math.max(1, Math.floor(Math.min(items.length, 9) / 2));
    selected = -1;
    switcher.classList.toggle('is-tv', category === 'tv');
    switcher.querySelectorAll('button').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.dataset.filmType === category));
    });
    stack.replaceChildren();
    stack.setAttribute('aria-busy', 'false');
    stack.classList.remove('is-changing');
    void stack.offsetWidth;
    stack.classList.add('is-changing');
    items.forEach(function (item, index) {
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'cinema-card';
      card.dataset.filmIndex = index;
      card.tabIndex = -1;
      card.setAttribute('aria-label', item.title || '未命名影视');
      card.setAttribute('aria-pressed', 'false');
      appendCover(card, item, true);
      card.addEventListener('click', function () {
        select(index);
        stack.focus({ preventScroll: true });
      });
      stack.appendChild(card);
    });
    if (items.length) {
      select(Math.min(remembered[category], items.length - 1));
    } else {
      changeBackground(null);
      info.innerHTML = '<div class="cinema-info-content"><h1>还没有' + (category === 'movie' ? '电影' : '电视剧') + '收藏</h1><p class="cinema-description">在后台添加作品后，封面与简介将在这里呈现。</p></div>';
    }
  }

  function select(index, fromMobileScroll) {
    if (selected === index) return;
    var initial = selected < 0;
    if (mobileMedia.matches) {
      cancelAnimationFrame(dialFrame);
      dialFrame = 0;
      dialPosition = index;
      dialTarget = index;
      layoutDial();
    } else {
      animateDial(index, initial);
    }
    selected = index;
    remembered[category] = index;
    var item = items[index];
    Array.from(stack.children).forEach(function (card, i) { card.setAttribute('aria-pressed', String(i === index)); });
    var tags = window.CurioVault.normalizeTags(item.tags, 4);
    var rating = item.rating != null && item.rating !== '' && Number.isFinite(Number(item.rating))
      ? '<span class="cinema-rating" aria-label="收藏评分 ' + esc(item.rating) + '，满分5分">' + window.CurioVault.stars(item.rating) + '</span>' : '';
    info.innerHTML = '<div class="cinema-info-content"><h1>' + esc(item.title || '未命名影视') + '</h1>'
      + '<div class="cinema-meta"><span>' + (category === 'movie' ? '电影' : '电视剧') + '</span>'
      + (item.year ? '<span>' + esc(item.year) + '</span>' : '') + rating + '</div>'
      + '<p class="cinema-creator"><span>' + (category === 'movie' ? '导演' : '主创') + '</span>' + esc(item.artist || '暂未填写') + '</p>'
      + '<p class="cinema-description">' + esc(item.description || '暂无简介') + '</p>'
      + '<div class="cinema-tags">' + tags.map(function (tag) { return '<span>' + esc(tag) + '</span>'; }).join('') + '</div></div>';
    changeBackground(index);
    if (mobileMedia.matches && !fromMobileScroll) centerMobileCard(index, !initial);
  }

  function dialGeometry() {
    var rect = stack.getBoundingClientRect();
    var card = stack.querySelector('.cinema-card');
    var cardHeight = card ? card.offsetHeight : 0;
    var cardWidth = card ? card.offsetWidth : 0;
    var leftCenter = cardWidth / 2 + 20;
    var radius = Math.max(0, rect.width - cardWidth - 40) / (1 - Math.cos(Math.PI * .4));
    return { x: leftCenter + radius, y: rect.height / 2,
      rx: radius, ry: Math.max(1, (rect.height - cardHeight - 40) / 2) };
  }

  function dialOffset(index) {
    var offset = (index - dialPosition) % items.length;
    if (offset > items.length / 2) offset -= items.length;
    if (offset < -items.length / 2) offset += items.length;
    return offset;
  }

  function layoutDial() {
    if (!items.length || !stack.firstElementChild) return;
    if (mobileMedia.matches) {
      Array.from(stack.children).forEach(function (card) {
        card.style.visibility = 'visible';
        card.style.pointerEvents = 'auto';
        card.style.opacity = '1';
        card.style.zIndex = '1';
        card.style.removeProperty('--dial-blur');
        card.setAttribute('aria-hidden', 'false');
      });
      return;
    }
    var geometry = dialGeometry();
    var phase = Math.abs(dialPosition - Math.round(dialPosition));
    var layerSoftness = Math.min(1, Math.abs(phase - .5) / .24);
    layerSoftness = layerSoftness * layerSoftness * (3 - 2 * layerSoftness);
    Array.from(stack.children).forEach(function (card, index) {
      var offset = dialOffset(index);
      var angle = offset * dialStep;
      var distance = Math.abs(offset);
      var fadeEnd = Math.min(4.5, items.length / 2);
      var opacity = items.length === 1 ? 1 : Math.min(1, Math.max(0, (fadeEnd - distance) / .8));
      // Keep off-arc cards mounted: they enter through the same continuous rotation.
      card.style.visibility = opacity > 0 ? 'visible' : 'hidden';
      card.style.pointerEvents = opacity > .15 ? 'auto' : 'none';
      card.setAttribute('aria-hidden', String(opacity <= .15));
      card.style.setProperty('--dial-x', (geometry.x - geometry.rx * Math.cos(angle)) + 'px');
      card.style.setProperty('--dial-y', (geometry.y + geometry.ry * Math.sin(angle)) + 'px');
      card.style.setProperty('--dial-scale', String(1 - Math.min(distance, 4.5) * .018));
      card.style.setProperty('--dial-brightness', String(1 - Math.min(distance, 3) * .1));
      card.style.setProperty('--dial-blur', ((1 - layerSoftness) * Math.min(1, distance) * .75) + 'px');
      card.style.zIndex = String(1000 - Math.round(distance * 100));
      card.style.opacity = String(opacity * opacity * (3 - 2 * opacity) * (.78 + .22 * layerSoftness));
    });
  }

  function wrapDial(index) {
    return (index % items.length + items.length) % items.length;
  }

  function animateDial(index, immediate) {
    if (immediate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      dialPosition = index;
      dialTarget = index;
      dialVelocity = 0;
      layoutDial();
      return;
    }
    var currentIndex = wrapDial(Math.round(dialTarget));
    var shift = index - currentIndex;
    if (shift > items.length / 2) shift -= items.length;
    if (shift < -items.length / 2) shift += items.length;
    dialTarget += shift;
    if (dialFrame) return;
    dialFrameTime = performance.now();
    function tick(now) {
      var frames = Math.min(2, Math.max(.25, (now - dialFrameTime) / 16.667));
      dialFrameTime = now;
      // Exponential settling keeps rapid wheel input fluid without spring overshoot.
      dialPosition += (dialTarget - dialPosition) * (1 - Math.pow(.76, frames));
      dialVelocity = 0;
      layoutDial();
      if (Math.abs(dialTarget - dialPosition) > .001 || Math.abs(dialVelocity) > .001) {
        dialFrame = requestAnimationFrame(tick);
      } else {
        dialPosition = dialTarget;
        dialVelocity = 0;
        dialFrame = 0;
        layoutDial();
      }
    }
    dialFrame = requestAnimationFrame(tick);
  }

  function bindDial() {
    stack.addEventListener('dragstart', function (event) { event.preventDefault(); });
    stack.addEventListener('wheel', function (event) {
      if (event.ctrlKey || items.length < 2) return;
      if (mobileMedia.matches) {
        event.preventDefault();
        stack.scrollLeft += event.deltaX || event.deltaY;
        return;
      }
      event.preventDefault();
      var now = performance.now();
      var delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stack.clientHeight : 1);
      if (now - lastWheelTime > 180 || Math.sign(delta) !== Math.sign(wheelDelta)) wheelDelta = 0;
      lastWheelTime = now;
      wheelDelta += delta;
      if (Math.abs(wheelDelta) < 20 || now - lastWheelStep < 90) return;
      select(wrapDial(selected + Math.sign(wheelDelta) * 2));
      wheelDelta = 0;
      lastWheelStep = now;
    }, { passive: false });
    stack.addEventListener('scroll', function () {
      if (!mobileMedia.matches || !items.length) return;
      cancelAnimationFrame(mobileScrollFrame);
      mobileScrollFrame = requestAnimationFrame(selectCenteredMobileCard);
    }, { passive: true });
    stack.addEventListener('keydown', function (event) {
      if (!items.length) return;
      var next = selected;
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = wrapDial(selected + 1);
      else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = wrapDial(selected - 1);
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = items.length - 1;
      else return;
      event.preventDefault();
      select(next);
    });
  }

  function centerMobileCard(index, smooth) {
    var card = stack.children[index];
    if (!card) return;
    var left = card.offsetLeft - (stack.clientWidth - card.offsetWidth) / 2;
    stack.scrollTo({ left: left, behavior: smooth ? 'smooth' : 'auto' });
  }

  function selectCenteredMobileCard() {
    var center = stack.getBoundingClientRect().left + stack.clientWidth / 2;
    var closest = selected;
    var distance = Infinity;
    Array.from(stack.children).forEach(function (card, index) {
      var rect = card.getBoundingClientRect();
      var nextDistance = Math.abs(rect.left + rect.width / 2 - center);
      if (nextDistance < distance) {
        distance = nextDistance;
        closest = index;
      }
    });
    if (closest !== selected) select(closest, true);
  }

  function changeBackground(index) {
    if (index === null) {
      background.replaceChildren();
      scene = null;
      return;
    }
    layoutBackground(true);
  }

  function scheduleBackgroundLayout() {
    cancelAnimationFrame(layoutFrame);
    layoutFrame = requestAnimationFrame(function () { layoutBackground(false); });
  }

  function layoutBackground(animate) {
    if (!items.length || selected < 0) return;
    var cycleWidth = items.reduce(function (width, item) {
      return width + background.clientHeight * (coverRatios[window.CurioVault.getCoverSrc(item)] || 2 / 3);
    }, 0);
    // Repeat the sequence only as far as needed to cover both viewport edges.
    var copies = Math.ceil(background.clientWidth / Math.max(cycleWidth, 1)) + 1;
    var rebuild = !scene || sceneCategory !== category || sceneCopies !== copies;
    var outgoing = animate && scene && sceneCategory !== category ? scene : null;
    if (rebuild) {
      scene = document.createElement('div');
      scene.className = 'cinema-scene is-positioning';
      sceneCategory = category;
      sceneCopies = copies;
      for (var copy = 0; copy < copies * 2 + 1; copy += 1) {
        items.forEach(function (item, index) {
          var panel = document.createElement('div');
          panel.className = 'cinema-panel';
          panel.dataset.filmIndex = index;
          appendCover(panel, item, false);
          scene.appendChild(panel);
        });
      }
      if (outgoing) background.replaceChildren(outgoing, scene);
      else background.replaceChildren(scene);
    }
    Array.from(scene.children).forEach(function (panel, position) {
      var index = Number(panel.dataset.filmIndex);
      panel.style.setProperty('--cover-ratio', coverRatios[window.CurioVault.getCoverSrc(items[index])] || 2 / 3);
      panel.classList.toggle('is-selected', position === copies * items.length + selected);
    });
    var active = scene.children[copies * items.length + selected];
    var target = background.clientWidth / 3 - active.offsetLeft - active.offsetWidth / 2;
    scene.classList.toggle('is-positioning', rebuild || !animate);
    var entryOffset = outgoing ? background.clientWidth * (category === 'tv' ? 1 : -1) : 0;
    scene.style.transform = 'translate3d(' + (target + entryOffset) + 'px, 0, 0)';
    if (rebuild || !animate) {
      void scene.offsetWidth;
      scene.classList.remove('is-positioning');
    }
    if (outgoing) {
      scene.style.transform = 'translate3d(' + target + 'px, 0, 0)';
      outgoing.style.translate = -entryOffset + 'px 0';
      setTimeout(function () { outgoing.remove(); }, 850);
    }
  }

  function appendCover(parent, item, lazy) {
    var url = window.CurioVault.getCoverSrc(item);
    if (!url) return;
    var img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    if (!lazy) img.addEventListener('load', function () {
      var ratio = img.naturalWidth / img.naturalHeight;
      if (ratio > 0 && coverRatios[url] !== ratio) {
        coverRatios[url] = ratio;
        scheduleBackgroundLayout();
      }
    });
    if (lazy) img.loading = 'lazy';
    img.addEventListener('error', function () { img.remove(); });
    img.src = url;
    parent.appendChild(img);
  }

  function showLoading() {
    stack.setAttribute('aria-busy', 'true');
    info.innerHTML = '<div class="cinema-skeleton-info" aria-hidden="true">'
      + '<span class="cinema-skeleton-block cinema-skeleton-title"></span>'
      + '<div class="cinema-skeleton-meta"><span class="cinema-skeleton-block"></span><span class="cinema-skeleton-block"></span><span class="cinema-skeleton-block"></span></div>'
      + '<span class="cinema-skeleton-block cinema-skeleton-creator"></span>'
      + '<div class="cinema-skeleton-copy"><span class="cinema-skeleton-block"></span><span class="cinema-skeleton-block"></span></div>'
      + '<div class="cinema-skeleton-tags"><span class="cinema-skeleton-block"></span><span class="cinema-skeleton-block"></span><span class="cinema-skeleton-block"></span></div>'
      + '</div>';
    stack.innerHTML = '<div class="cinema-skeleton-stack" aria-hidden="true">'
      + '<span class="cinema-skeleton-card"></span><span class="cinema-skeleton-card"></span><span class="cinema-skeleton-card"></span><span class="cinema-skeleton-card"></span><span class="cinema-skeleton-card"></span><span class="cinema-skeleton-card"></span><span class="cinema-skeleton-card"></span>'
      + '</div>';
  }

  function showError() {
    stack.setAttribute('aria-busy', 'false');
    info.innerHTML = '<h1>暂时无法读取片单</h1><p class="cinema-description">请检查网络后刷新页面重试。</p>';
  }
})();
