(() => {
  if (window.__jfDetailSeasonNav) return;
  window.__jfDetailSeasonNav = true;

  const MAX_CACHE = 40;
  const itemCache = new Map();
  const seasonsCache = new Map();
  let runSeq = 0;

  function cacheSet(map, key, val) {
    if (map.size >= MAX_CACHE) map.delete(map.keys().next().value);
    map.set(key, val);
  }

  function getSession() {
    const api = window.ApiClient;
    if (!api || typeof api.accessToken !== 'function' || typeof api.getCurrentUserId !== 'function') {
      return null;
    }
    const token = api.accessToken();
    const userId = api.getCurrentUserId();
    const base = typeof api.serverAddress === 'function' ? String(api.serverAddress() || '').replace(/\/+$/, '') : '';
    const serverId = typeof api.serverId === 'function' ? String(api.serverId() || '') : '';
    if (!token || !userId || !base) return null;
    return { base, token, userId, serverId };
  }

  function parseDetailRoute() {
    const raw = (window.location.hash || '').replace(/^#!?/, '');
    const qIdx = raw.indexOf('?');
    if (qIdx === -1) return null;
    const path = raw.slice(0, qIdx).toLowerCase();
    if (!path.includes('details')) return null;
    const params = new URLSearchParams(raw.slice(qIdx + 1));
    const id = params.get('id');
    if (!id) return null;
    return { id, serverId: params.get('serverId') || '' };
  }

  function detailHash(itemId, serverId) {
    const sid = serverId ? `&serverId=${encodeURIComponent(serverId)}` : '';
    return `#/details?id=${encodeURIComponent(itemId)}${sid}`;
  }

  function navigateToItem(itemId, serverId) {
    if (!itemId) return;
    window.location.hash = detailHash(itemId, serverId);
  }

  async function apiGet(session, path) {
    const res = await fetch(`${session.base}${path}`, {
      headers: {
        'X-Emby-Token': session.token,
        Authorization: `MediaBrowser Token="${session.token}"`,
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function fetchItem(session, itemId) {
    const key = `${session.userId}:${itemId}`;
    if (itemCache.has(key)) return itemCache.get(key);
    const data = await apiGet(session, `/Users/${encodeURIComponent(session.userId)}/Items/${encodeURIComponent(itemId)}`);
    cacheSet(itemCache, key, data);
    return data;
  }

  async function fetchSeasons(session, seriesId) {
    const key = `${session.userId}:${seriesId}`;
    if (seasonsCache.has(key)) return seasonsCache.get(key);
    const data = await apiGet(
      session,
      `/Shows/${encodeURIComponent(seriesId)}/Seasons?userId=${encodeURIComponent(session.userId)}&Fields=ChildCount,ItemCounts`
    );
    const list = Array.isArray(data && data.Items) ? data.Items : [];
    cacheSet(seasonsCache, key, list);
    return list;
  }

  function bindLogoHandler(logo) {
    if (!logo || logo.dataset.jfLogoBound === '1') return;
    logo.dataset.jfLogoBound = '1';
    const activate = (e) => {
      const sid = logo.dataset.jfSeriesId;
      if (!sid) return;
      e.preventDefault();
      e.stopPropagation();
      navigateToItem(sid, logo.dataset.jfServerId || '');
    };
    logo.addEventListener('click', activate);
    logo.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') activate(e);
    });
  }

  function syncLogoLink(page, item, serverId) {
    const logo = page.querySelector('.detailLogo');
    if (!logo) return;
    bindLogoHandler(logo);

    const seriesId = item && item.SeriesId && (item.Type === 'Season' || item.Type === 'Episode') ? item.SeriesId : '';
    if (seriesId) {
      const label = item.SeriesName ? `Go to ${item.SeriesName}` : 'Go to series page';
      logo.classList.add('jf-logo-link');
      logo.dataset.jfSeriesId = seriesId;
      logo.dataset.jfServerId = serverId || '';
      logo.setAttribute('role', 'link');
      logo.setAttribute('tabindex', '0');
      logo.setAttribute('title', label);
      logo.setAttribute('aria-label', label);
    } else {
      logo.classList.remove('jf-logo-link');
      delete logo.dataset.jfSeriesId;
      delete logo.dataset.jfServerId;
      logo.removeAttribute('role');
      logo.removeAttribute('tabindex');
      logo.removeAttribute('title');
      logo.removeAttribute('aria-label');
    }
  }

  function removeSeasonTabs(page) {
    const existing = page && page.querySelector('.jf-season-tabs');
    if (existing) existing.remove();
  }

  function renderSeasonTabs(page, seasons, currentId, serverId) {
    const primary = page.querySelector('.detailPagePrimaryContent');
    const detailSection = primary && primary.querySelector('.detailSection');
    if (!primary || !detailSection) return;

    if (!seasons || seasons.length < 2) {
      removeSeasonTabs(page);
      return;
    }

    let bar = primary.querySelector('.jf-season-tabs');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'jf-season-tabs';
      bar.setAttribute('role', 'tablist');
      bar.setAttribute('aria-label', 'Seasons');
      primary.insertBefore(bar, detailSection);
    }

    const sig = `${currentId}|${seasons.map((s) => s.Id).join(',')}`;
    if (bar.dataset.jfSig === sig) return;
    bar.dataset.jfSig = sig;
    bar.textContent = '';

    let activeBtn = null;
    for (const se of seasons) {
      const isActive = se.Id === currentId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'jf-season-tab' + (isActive ? ' is-active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');

      const nameSpan = document.createElement('span');
      nameSpan.textContent = se.Name || (se.IndexNumber != null ? `Season ${se.IndexNumber}` : 'Season');
      btn.appendChild(nameSpan);

      const count = typeof se.ChildCount === 'number' && se.ChildCount > 0 ? se.ChildCount : null;
      if (count !== null) {
        const cntSpan = document.createElement('span');
        cntSpan.className = 'jf-season-tab-count';
        cntSpan.textContent = String(count);
        btn.appendChild(cntSpan);
      }

      if (!isActive) {
        btn.addEventListener('click', () => navigateToItem(se.Id, serverId));
      } else {
        activeBtn = btn;
      }
      bar.appendChild(btn);
    }

    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      requestAnimationFrame(() => {
        activeBtn.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      });
    }
  }

  function removeFallbackBackdrop(page) {
    const existing = page && page.querySelector('.jf-hero-fallback-bg');
    if (existing) existing.remove();
  }

  function hasNativeBackdrop() {
    const bgs = document.querySelectorAll('.backdropContainer .backdropImage');
    for (const b of bgs) {
      const bg = b.style.backgroundImage || '';
      if (bg.includes('url(') && !bg.includes('none')) return true;
    }
    return false;
  }

  function buildFallbackHero(session, item) {
    if (!item || !session) return null;
    if (item.BackdropImageTags && item.BackdropImageTags.length > 0) {
      const tag = encodeURIComponent(item.BackdropImageTags[0]);
      return {
        url: `${session.base}/Items/${encodeURIComponent(item.Id)}/Images/Backdrop/0?tag=${tag}&maxWidth=1920&quality=90`,
        blurred: false,
      };
    }
    if (item.ParentBackdropItemId && item.ParentBackdropImageTags && item.ParentBackdropImageTags.length > 0) {
      const tag = encodeURIComponent(item.ParentBackdropImageTags[0]);
      return {
        url: `${session.base}/Items/${encodeURIComponent(item.ParentBackdropItemId)}/Images/Backdrop/0?tag=${tag}&maxWidth=1920&quality=90`,
        blurred: false,
      };
    }
    if (item.ParentThumbItemId && item.ParentThumbImageTag) {
      const tag = encodeURIComponent(item.ParentThumbImageTag);
      return {
        url: `${session.base}/Items/${encodeURIComponent(item.ParentThumbItemId)}/Images/Thumb?tag=${tag}&maxWidth=1920&quality=90`,
        blurred: false,
      };
    }
    if (item.ImageTags && item.ImageTags.Primary) {
      const tag = encodeURIComponent(item.ImageTags.Primary);
      return {
        url: `${session.base}/Items/${encodeURIComponent(item.Id)}/Images/Primary?tag=${tag}&maxWidth=900&quality=86`,
        blurred: true,
      };
    }
    if (item.SeriesId && item.SeriesPrimaryImageTag) {
      const tag = encodeURIComponent(item.SeriesPrimaryImageTag);
      return {
        url: `${session.base}/Items/${encodeURIComponent(item.SeriesId)}/Images/Primary?tag=${tag}&maxWidth=900&quality=86`,
        blurred: true,
      };
    }
    return null;
  }

  function syncFallbackBackdrop(page, session, item) {
    if (page.querySelector('.detailImageContainer.hide-mobile .card.backdropCard')) {
      removeFallbackBackdrop(page);
      return;
    }
    if (document.documentElement.classList.contains('layout-mobile')) {
      removeFallbackBackdrop(page);
      return;
    }
    if (hasNativeBackdrop()) {
      removeFallbackBackdrop(page);
      return;
    }
    const fb = buildFallbackHero(session, item);
    if (!fb) {
      removeFallbackBackdrop(page);
      return;
    }
    let wrap = page.querySelector('.jf-hero-fallback-bg');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'jf-hero-fallback-bg';
      wrap.setAttribute('aria-hidden', 'true');
      const img = document.createElement('img');
      img.alt = '';
      wrap.appendChild(img);
      page.insertBefore(wrap, page.firstChild);
    }
    wrap.classList.toggle('is-poster-blur', fb.blurred);
    const img = wrap.querySelector('img');
    if (img && img.src !== fb.url) img.src = fb.url;
  }

  async function sync() {
    const page = document.querySelector('#itemDetailPage:not(.hide)');
    const route = parseDetailRoute();
    if (!page || !route) {
      const hiddenPage = document.getElementById('itemDetailPage');
      if (hiddenPage) {
        removeSeasonTabs(hiddenPage);
        removeFallbackBackdrop(hiddenPage);
      }
      return;
    }

    const session = getSession();
    if (!session) return;

    const serverId = route.serverId || session.serverId;
    const mySeq = ++runSeq;

    try {
      const item = await fetchItem(session, route.id);
      if (mySeq !== runSeq) return;
      const activePage = document.querySelector('#itemDetailPage:not(.hide)');
      if (!activePage) return;

      syncLogoLink(activePage, item, serverId);

      if (item && item.Type === 'Season' && item.SeriesId) {
        const seasons = await fetchSeasons(session, item.SeriesId);
        if (mySeq !== runSeq) return;
        const stillActive = document.querySelector('#itemDetailPage:not(.hide)');
        if (!stillActive) return;
        renderSeasonTabs(stillActive, seasons, item.Id, serverId);
        syncFallbackBackdrop(stillActive, session, item);
      } else {
        removeSeasonTabs(activePage);
        if (item && (item.Type === 'Series' || item.Type === 'Movie' || item.Type === 'BoxSet')) {
          syncFallbackBackdrop(activePage, session, item);
        } else {
          removeFallbackBackdrop(activePage);
        }
      }
    } catch {
      // Ignore transient network/auth errors during route transitions
    }
  }

  let timer = null;
  const schedule = (delay = 80) => {
    clearTimeout(timer);
    timer = setTimeout(sync, delay);
  };

  window.addEventListener('hashchange', () => schedule(60));
  window.addEventListener('popstate', () => schedule(60));
  window.addEventListener('resize', () => schedule(180), { passive: true });

  new MutationObserver((mutations) => {
    for (const m of mutations) {
      const t = m.target;
      if (!t || !(t instanceof Element)) continue;
      if (t.closest && (t.closest('.jf-season-tabs') || t.closest('.jf-hero-fallback-bg'))) continue;
      if (
        t.id === 'itemDetailPage' ||
        (t.classList && (t.classList.contains('backdropImage') || t.classList.contains('detailLogo') || t.classList.contains('nameContainer')))
      ) {
        schedule(100);
        return;
      }
    }
  }).observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style'],
  });

  schedule(120);
})();
