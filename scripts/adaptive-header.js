(() => {
  if (window.__jfAdaptiveHeader) return;
  window.__jfAdaptiveHeader = true;

  const ROOT = document.documentElement;
  const CACHE = new Map();
  const MAX_CACHE = 64;
  const CANVAS = document.createElement('canvas');
  CANVAS.width = 64;
  CANVAS.height = 36;
  const CTX = CANVAS.getContext('2d', { willReadFrequently: true });

  function setProtect(val, meta) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(val) ? val : 0));
    const rounded = Math.round(clamped * 100) / 100;
    ROOT.style.setProperty('--jf-hdr-protect', String(rounded));
    ROOT.dataset.jfHdrProtect = String(rounded);
    if (meta) ROOT.dataset.jfHdrContrast = meta;
  }

  function extractUrl(bg) {
    if (!bg || !bg.includes('url(')) return null;
    const m = bg.match(/url\(["']?([^"')]+)["']?\)/);
    return m ? m[1] : null;
  }

  function findActiveHero() {
    if (document.querySelector('#videoOsdPage:not(.hide)')) return null;

    const detail = document.querySelector('#itemDetailPage:not(.hide)');
    if (detail) {
      const epEl = detail.querySelector('.detailImageContainer.hide-mobile .card.backdropCard .cardImageContainer');
      const epUrl = epEl ? extractUrl(epEl.style.backgroundImage || getComputedStyle(epEl).backgroundImage) : null;
      if (epUrl) {
        const cont = detail.querySelector('.detailImageContainer.hide-mobile');
        const r = cont ? cont.getBoundingClientRect() : { width: window.innerWidth, height: Math.max(410, window.innerHeight * 0.58) };
        return { url: epUrl, objPosY: 0.22, w: r.width || window.innerWidth, h: r.height || 500 };
      }
      const bgs = [...document.querySelectorAll('.backdropContainer .backdropImage')];
      const activeBg = bgs.find(b => b.classList.contains('displayingBackdropImage') && extractUrl(b.style.backgroundImage))
        || bgs.reverse().find(b => extractUrl(b.style.backgroundImage));
      if (activeBg) {
        const url = extractUrl(activeBg.style.backgroundImage);
        const bc = document.querySelector('.backdropContainer');
        const r = bc ? bc.getBoundingClientRect() : { width: window.innerWidth, height: Math.max(410, window.innerHeight * 0.58) };
        return { url, objPosY: 0.22, w: r.width || window.innerWidth, h: r.height || 500 };
      }
      return null;
    }

    const sp = document.querySelector('#abyss-spotlight:not(.is-empty)');
    if (sp && !document.querySelector('#indexPage.hide')) {
      const spr = sp.getBoundingClientRect();
      if (spr.height > 80 && spr.bottom > 40) {
        const imgs = [...sp.querySelectorAll('.abyss-sp-frame img')];
        let activeImg = null;
        for (let i = imgs.length - 1; i >= 0; i--) {
          const op = parseFloat(getComputedStyle(imgs[i].closest('.abyss-sp-scene') || imgs[i]).opacity || '1');
          if (op > 0.15 && (imgs[i].currentSrc || imgs[i].src)) {
            activeImg = imgs[i];
            break;
          }
        }
        if (activeImg) {
          const fr = (activeImg.closest('.abyss-sp-frame') || activeImg).getBoundingClientRect();
          return {
            img: activeImg,
            url: activeImg.currentSrc || activeImg.src,
            objPosY: window.innerWidth <= 768 ? 0.25 : 0.20,
            w: fr.width || window.innerWidth,
            h: fr.height || 540,
          };
        }
      }
    }

    return null;
  }

  function srgbToLin(c) {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function measureImage(img, heroW, heroH, objPosY) {
    if (!CTX || !img.naturalWidth || !img.naturalHeight) return { protect: 0.6, contrast: 'fallback' };
    const cw = CANVAS.width;
    const ch = CANVAS.height;

    // Replicate object-fit: cover + object-position: 50% objPosY
    const srcRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = (heroW || 1440) / (heroH || 540);
    let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
    if (srcRatio > boxRatio) {
      sw = img.naturalHeight * boxRatio;
      sx = (img.naturalWidth - sw) * 0.5;
    } else {
      sh = img.naturalWidth / boxRatio;
      sy = (img.naturalHeight - sh) * objPosY;
    }

    // Header bar occupies roughly top 66px of heroH
    const headerFrac = Math.min(0.32, Math.max(0.11, 66 / Math.max(240, heroH)));
    const topSh = Math.max(1, sh * headerFrac);

    CTX.clearRect(0, 0, cw, ch);
    CTX.drawImage(img, sx, sy, sw, topSh, 0, 0, cw, ch);
    const data = CTX.getImageData(0, 0, cw, ch).data;

    // Sample nav regions (left brand/tabs 0..50% + right icons 72..100%; full width on phones)
    const isPhone = window.innerWidth <= 768;
    const lums = [];
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const xf = x / cw;
        if (!isPhone && xf > 0.52 && xf < 0.72) continue;
        const idx = (y * cw + x) * 4;
        const L = 0.2126 * srgbToLin(data[idx]) + 0.7152 * srgbToLin(data[idx + 1]) + 0.0722 * srgbToLin(data[idx + 2]);
        lums.push(L);
      }
    }
    if (!lums.length) return { protect: 0, contrast: '21.0' };

    lums.sort((a, b) => a - b);
    let sum = 0;
    for (let i = 0; i < lums.length; i++) sum += lums[i];
    const meanL = sum / lums.length;
    const p85L = lums[Math.min(lums.length - 1, Math.floor(lums.length * 0.85))];
    const effectiveL = meanL * 0.6 + p85L * 0.4;
    const contrast = 1.05 / (effectiveL + 0.05);

    // WCAG AA threshold: >= 4.5:1 needs zero shadow (0.0); <= 1.6:1 gets full protection (1.0)
    let protect = 0;
    if (contrast < 4.5) {
      protect = Math.min(1, Math.max(0, (4.5 - contrast) / (4.5 - 1.6)));
    }
    return { protect, contrast: contrast.toFixed(2) };
  }

  let seq = 0;
  function evaluate() {
    const hero = findActiveHero();
    if (!hero || !hero.url) {
      setProtect(0, '21.0');
      return;
    }

    const aspectKey = Math.round((hero.w / Math.max(1, hero.h)) * 10);
    const cacheKey = `${hero.url}|${aspectKey}|${window.innerWidth <= 768 ? 'm' : 'd'}`;
    if (CACHE.has(cacheKey)) {
      const hit = CACHE.get(cacheKey);
      setProtect(hit.protect, hit.contrast);
      return;
    }

    const mySeq = ++seq;
    const storeAndApply = (imgEl) => {
      if (mySeq !== seq) return;
      try {
        const res = measureImage(imgEl, hero.w, hero.h, hero.objPosY);
        if (CACHE.size >= MAX_CACHE) CACHE.delete(CACHE.keys().next().value);
        CACHE.set(cacheKey, res);
        setProtect(res.protect, res.contrast);
      } catch {
        // Cross-origin or tainted canvas fallback: protect moderately
        setProtect(0.7, 'cors');
      }
    };

    if (hero.img && hero.img.complete && hero.img.naturalWidth > 0) {
      storeAndApply(hero.img);
      return;
    }

    const probe = new Image();
    probe.crossOrigin = 'anonymous';
    probe.onload = () => storeAndApply(probe);
    probe.onerror = () => { if (mySeq === seq) setProtect(0.6, 'err'); };
    probe.src = hero.url;
  }

  let timer = null;
  const schedule = (delay = 90) => {
    clearTimeout(timer);
    timer = setTimeout(evaluate, delay);
  };

  for (const fnName of ['pushState', 'replaceState']) {
    const orig = window.history[fnName];
    if (typeof orig === 'function') {
      window.history[fnName] = function (...args) {
        const ret = orig.apply(this, args);
        schedule(120);
        return ret;
      };
    }
  }
  window.addEventListener('hashchange', () => schedule(120));
  window.addEventListener('popstate', () => schedule(120));
  window.addEventListener('resize', () => schedule(200), { passive: true });

  new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.target === ROOT && m.type === 'attributes') continue;
      schedule(140);
      return;
    }
  }).observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'src'],
  });

  schedule(150);
})();
