(() => {
  if (window.__jfDetailHeroHd) return;
  window.__jfDetailHeroHd = true;

  const SEL = '#itemDetailPage .detailImageContainer.hide-mobile .card.backdropCard .cardImageContainer';

  function upgradeUrl(raw) {
    if (!raw || !raw.includes('/Images/Primary')) return null;
    try {
      const u = new URL(raw, location.origin);
      if (u.searchParams.get('maxWidth') === '1920' && !u.searchParams.has('fillWidth') && !u.searchParams.has('fillHeight')) {
        return null;
      }
      u.searchParams.delete('fillWidth');
      u.searchParams.delete('fillHeight');
      u.searchParams.delete('maxHeight');
      u.searchParams.set('maxWidth', '1920');
      u.searchParams.set('quality', '96');
      return u.href;
    } catch {
      return null;
    }
  }

  function scan() {
    const els = document.querySelectorAll(SEL);
    for (const el of els) {
      if (el.dataset && el.dataset.src) {
        const up = upgradeUrl(el.dataset.src);
        if (up) el.dataset.src = up;
      }
      const bg = el.style.backgroundImage;
      if (bg && bg.includes('url(')) {
        const m = bg.match(/url\(["']?([^"')]+)["']?\)/);
        if (m) {
          const up = upgradeUrl(m[1]);
          if (up) el.style.backgroundImage = `url("${up}")`;
        }
      }
    }
  }

  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      scan();
    });
  };

  new MutationObserver(schedule).observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['style', 'data-src', 'class'],
  });
  window.addEventListener('hashchange', schedule);
  scan();
})();
