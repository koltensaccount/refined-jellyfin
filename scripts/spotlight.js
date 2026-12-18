/* ============================================================================
   Abyss Spotlight — Direct-DOM Featured Carousel for Jellyfin 12+
   Designed for JavaScript Injector 4.2+ (zero iframe, zero container patching).
   Inherits all Abyss CSS tokens, fonts, and reduced-motion rules natively.
   ============================================================================ */
(function () {
    'use strict';

    if (window.__abyssSpotlightInstalled) return;
    window.__abyssSpotlightInstalled = true;

    const AUTO_INTERVAL = 8000;
    const REFRESH_INTERVAL = 60000;
    const MAX_CACHE_ENTRIES = 16;
    const FIELDS = 'Overview,RunTimeTicks,UserData,OfficialRating,CommunityRating,SeriesName,SeriesId,ParentIndexNumber,IndexNumber,PlaybackPositionTicks';

    const SVG_PLAY = '<svg viewBox="0 -960 960 960" aria-hidden="true"><path d="M320-273v-414q0-17 12-28.5t28-11.5q5 0 10.5 1.5T381-721l326 207q9 6 13.5 15t4.5 19q0 10-4.5 19T707-446L381-239q-5 3-10.5 4.5T360-233q-16 0-28-11.5T320-273Z"/></svg>';
    const SVG_INFO = '<svg viewBox="0 -960 960 960" aria-hidden="true"><path d="M440-280h80v-240h-80v240Zm40-320q17 0 28.5-11.5T520-640q0-17-11.5-28.5T480-680q-17 0-28.5 11.5T440-640q0 17 11.5 28.5T480-600Zm0 520q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Z"/></svg>';
    const SVG_HEART = '<svg viewBox="0 -960 960 960" aria-hidden="true"><path d="m480-120-58-52q-101-91-167-157T150-447.5Q111-500 95.5-544T80-634q0-94 63-157t157-63q52 0 99 22t81 62q34-40 81-62t99-22q94 0 157 63t63 157q0 46-15.5 90T810-447.5Q771-395 705-329T538-172l-58 52Z"/></svg>';
    const SVG_STAR = '<svg viewBox="0 -960 960 960" aria-hidden="true"><path d="m480-285-164 98q-11 6-21.5 5t-18.5-7q-8-6-12-16.5t-1-21.5l43-183-145-123q-9-8-11-18.5t1-20.5q3-10 11-16.5t20-7.5l190-17 75-174q5-11 14-16.5t19-5.5q10 0 19 5.5t14 16.5l75 175 190 16q12 1 20 8t11 17q3 10 .5 20T798-533L654-410l43 183q3 11-1 21.5T684-189q-8 6-18.5 7t-21.5-5l-164-98Z"/></svg>';
    const SVG_PREV = '<svg viewBox="0 -960 960 960" aria-hidden="true"><path d="M560-240 320-480l240-240 56 56-184 184 184 184-56 56Z"/></svg>';
    const SVG_NEXT = '<svg viewBox="0 -960 960 960" aria-hidden="true"><path d="M504-480 320-664l56-56 240 240-240 240-56-56 184-184Z"/></svg>';

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const imageCache = new Map();

    let rootEl = null;
    let items = [];
    let currentIndex = 0;
    let autoTimer = null;
    let preloadTimer = null;
    let renderController = null;
    let preloadController = null;
    let refreshController = null;
    let refreshPromise = null;
    let transition = Promise.resolve();
    let renderSequence = 0;
    let lastRefresh = 0;
    let hasPaintedOnce = false;
    let renderedItemId = null;
    let renderedArtwork = null;
    let paused = true;
    let hoverPaused = false;
    let focusPaused = false;
    let syncScheduled = false;
    const activeAnimations = new Set();

    function normalizeAddress(value) {
        if (!value) return '';
        try {
            const url = new URL(value, window.location.origin);
            return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
        } catch {
            return '';
        }
    }

    function getSession() {
        const api = window.ApiClient;
        if (api && typeof api.accessToken === 'function' && typeof api.getCurrentUserId === 'function') {
            const token = api.accessToken();
            const userId = api.getCurrentUserId();
            const base = normalizeAddress(typeof api.serverAddress === 'function' ? api.serverAddress() : window.location.origin);
            const serverId = typeof api.serverId === 'function' ? api.serverId() : '';
            if (base && token && userId) return { base, token, userId, serverId };
        }

        const match = window.location.pathname.match(/^(.*?)\/web\b/);
        const base = normalizeAddress(`${window.location.protocol}//${window.location.host}${match ? match[1] : ''}`);
        try {
            const creds = JSON.parse(localStorage.getItem('jellyfin_credentials') || '{}');
            const servers = creds.Servers || [];
            const matched = servers.find(s => s.AccessToken && s.UserId && [s.ManualAddress, s.LocalAddress, s.RemoteAddress].some(a => normalizeAddress(a) === base))
                || servers.find(s => s.AccessToken && s.UserId);
            if (matched) {
                return {
                    base: base || normalizeAddress(matched.ManualAddress || matched.LocalAddress || matched.RemoteAddress),
                    token: matched.AccessToken,
                    userId: matched.UserId,
                    serverId: matched.Id || ''
                };
            }
        } catch { /* ignore storage errors */ }
        return null;
    }

    function authHeaders(token) {
        return {
            'Authorization': `MediaBrowser Client="Jellyfin Web", Device="Abyss Spotlight", DeviceId="abyss-spotlight-dom", Version="2.0", Token="${token}"`
        };
    }

    function isHomeRoute() {
        const hash = (window.location.hash || '').replace(/^#!?/, '');
        const path = hash.split('?')[0] || window.location.pathname;
        return path === '' || path === '/' || /\/home\/?$/i.test(path);
    }

    function findHomeMountPoint() {
        if (!isHomeRoute()) return null;
        const page = document.querySelector('#indexPage:not(.hide), .homePage:not(.hide)');
        if (!page) return null;

        const favTab = page.querySelector('#favoritesTab.is-active, .pageTabContent[data-index="1"].is-active');
        if (favTab) return null;

        const homeTab = page.querySelector('#homeTab.is-active')
            || page.querySelector('#homeTab:not(.hide)')
            || page;
        const sections = homeTab.querySelector('.sections, .homeSectionsContainer');
        if (!sections || !sections.parentElement) return null;
        return { parent: sections.parentElement, before: sections };
    }

    function formatRuntime(ticks) {
        if (!ticks) return null;
        const mins = Math.floor(ticks / 600000000);
        if (mins <= 0) return null;
        if (mins < 60) return `${mins}m`;
        const hours = Math.floor(mins / 60);
        const rem = mins % 60;
        return rem > 0 ? `${hours}h ${rem}m` : `${hours}h`;
    }

    function formatRemaining(item) {
        const total = Number(item.RunTimeTicks || 0);
        const pos = Number(item.UserData?.PlaybackPositionTicks || 0);
        if (!total || !pos || pos >= total) return null;
        const rem = formatRuntime(total - pos);
        return rem ? `${rem} left` : null;
    }

    function sourceLabel(source) {
        if (source === 'resume') return 'Continue Watching';
        if (source === 'nextup') return 'Next Up';
        return 'Recently Added';
    }

    function imageDimensions(type) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (type === 'Logo') {
            return {
                width: Math.min(920, Math.ceil(window.innerWidth * 0.52 * dpr)),
                height: Math.min(360, Math.ceil(140 * dpr))
            };
        }
        return {
            width: Math.min(2560, Math.ceil(window.innerWidth * dpr)),
            height: Math.min(1440, Math.ceil(Math.min(window.innerHeight, 760) * dpr))
        };
    }

    function imageUrl(session, itemId, type, index) {
        const { width, height } = imageDimensions(type);
        const suffix = index == null ? '' : `/${index}`;
        return `${session.base}/Items/${itemId}/Images/${type}${suffix}?quality=88&maxWidth=${width}&maxHeight=${height}`;
    }

    function setCachedImage(url, objectUrl) {
        if (imageCache.has(url)) {
            imageCache.delete(url);
        } else if (imageCache.size >= MAX_CACHE_ENTRIES) {
            const oldestKey = imageCache.keys().next().value;
            const oldestVal = imageCache.get(oldestKey);
            imageCache.delete(oldestKey);
            if (oldestVal) URL.revokeObjectURL(oldestVal);
        }
        imageCache.set(url, objectUrl);
    }

    async function fetchImage(session, url, signal) {
        if (!url) return null;
        if (imageCache.has(url)) {
            const hit = imageCache.get(url);
            imageCache.delete(url);
            imageCache.set(url, hit);
            return hit;
        }
        try {
            const res = await fetch(url, { headers: authHeaders(session.token), signal });
            if (!res.ok) return null;
            const objectUrl = URL.createObjectURL(await res.blob());
            setCachedImage(url, objectUrl);
            return objectUrl;
        } catch (err) {
            if (err && err.name === 'AbortError') throw err;
            return null;
        }
    }

    function clearImageCache() {
        for (const val of imageCache.values()) URL.revokeObjectURL(val);
        imageCache.clear();
    }

    function itemImageUrls(session, item) {
        const isEpisode = item.Type === 'Episode';
        const artworkId = isEpisode ? (item.SeriesId || item.Id) : item.Id;
        return {
            primary: isEpisode ? imageUrl(session, item.Id, 'Primary', null) : null,
            backdrop: imageUrl(session, artworkId, 'Backdrop', 0),
            logo: imageUrl(session, artworkId, 'Logo', null)
        };
    }

    async function fetchArtwork(session, item, signal) {
        const urls = itemImageUrls(session, item);
        const logoPromise = fetchImage(session, urls.logo, signal);
        const preferEpisodeThumb = localStorage.getItem('abyss-prefer-backdrop') === 'false';
        let backdrop = null;
        let usedThumb = false;

        if (preferEpisodeThumb && urls.primary) {
            backdrop = await fetchImage(session, urls.primary, signal);
            usedThumb = Boolean(backdrop);
        }
        if (!backdrop) {
            backdrop = await fetchImage(session, urls.backdrop, signal);
            usedThumb = false;
        }
        if (!backdrop && urls.primary) {
            backdrop = await fetchImage(session, urls.primary, signal);
            usedThumb = Boolean(backdrop);
        }
        return { backdrop, logo: await logoPromise, usedThumb };
    }

    async function fetchJson(session, url, signal) {
        const res = await fetch(url, { headers: authHeaders(session.token), signal });
        return res.ok ? res.json() : {};
    }

    async function fetchItems(session, signal) {
        const MIN_ITEMS = 5;
        const MAX_ITEMS = 7;

        const [resumeRes, nextUpRes] = await Promise.allSettled([
            fetchJson(session, `${session.base}/Users/${session.userId}/Items/Resume?Limit=3&Recursive=true&IncludeItemTypes=Movie,Episode&Fields=${FIELDS}`, signal),
            fetchJson(session, `${session.base}/Shows/NextUp?Limit=5&UserId=${session.userId}&Fields=${FIELDS}`, signal)
        ]);
        if (signal.aborted) throw new DOMException('Aborted', 'AbortError');

        const resumeItems = resumeRes.status === 'fulfilled' ? (resumeRes.value.Items || []) : [];
        const nextUpItems = nextUpRes.status === 'fulfilled' ? (nextUpRes.value.Items || []) : [];
        const picked = new Map();

        for (const item of resumeItems) picked.set(item.Id, { ...item, _source: 'resume' });
        for (const item of nextUpItems) {
            if (!picked.has(item.Id)) picked.set(item.Id, { ...item, _source: 'nextup' });
        }

        if (picked.size < MIN_ITEMS) {
            try {
                const recentMovies = await fetchJson(session, `${session.base}/Users/${session.userId}/Items?Limit=${MAX_ITEMS}&Recursive=true&SortBy=DateCreated&SortOrder=Descending&IncludeItemTypes=Movie&Fields=${FIELDS}`, signal);
                for (const item of recentMovies.Items || []) {
                    if (picked.size >= MAX_ITEMS) break;
                    if (!picked.has(item.Id)) picked.set(item.Id, { ...item, _source: 'recent-movie' });
                }
            } catch (err) {
                if (err && err.name === 'AbortError') throw err;
            }
        }

        if (picked.size < MIN_ITEMS) {
            try {
                const recentShows = await fetchJson(session, `${session.base}/Users/${session.userId}/Items?Limit=${MAX_ITEMS}&Recursive=true&SortBy=DateCreated&SortOrder=Descending&IncludeItemTypes=Series&Fields=${FIELDS}`, signal);
                for (const item of recentShows.Items || []) {
                    if (picked.size >= MAX_ITEMS) break;
                    if (!picked.has(item.Id)) picked.set(item.Id, { ...item, _source: 'recent-show' });
                }
            } catch (err) {
                if (err && err.name === 'AbortError') throw err;
            }
        }

        return [...picked.values()].slice(0, MAX_ITEMS);
    }

    function detailRouteFor(session, item) {
        const targetId = item.Type === 'Episode' ? (item.SeriesId || item.Id) : item.Id;
        const sid = session?.serverId ? `&serverId=${encodeURIComponent(session.serverId)}` : '';
        return `#/details?id=${encodeURIComponent(targetId)}${sid}`;
    }

    function navigateTo(hashRoute) {
        window.location.hash = hashRoute;
    }

    async function triggerPlayback(session, item) {
        const isResume = item._source === 'resume';
        const startPositionTicks = isResume ? Number(item.UserData?.PlaybackPositionTicks || 0) : 0;

        // 1. Native Jellyfin playbackManager (works for ALL items, even off-DOM Tier 2/3)
        if (window.playbackManager && typeof window.playbackManager.play === 'function') {
            try {
                window.playbackManager.play({
                    ids: [item.Id],
                    serverId: session?.serverId || undefined,
                    startPositionTicks
                });
                return;
            } catch { /* fall through */ }
        }

        // 2. Fallback: existing home card resume/play action button (never blind card click on Series)
        const actionBtn = document.querySelector(
            `[data-id="${item.Id}"][data-action="resume"],` +
            `[data-id="${item.Id}"] [data-action="resume"],` +
            `[data-id="${item.Id}"][data-action="play"],` +
            `[data-id="${item.Id}"] [data-action="play"]`
        );
        if (actionBtn) {
            actionBtn.click();
            return;
        }

        // 3. Clean fallback: open details page (never broken /video?id= hash)
        navigateTo(detailRouteFor(session, item));
    }

    async function toggleFavorite(session, item, button) {
        const targetId = item.Type === 'Episode' ? (item.SeriesId || item.Id) : item.Id;
        const nextFav = !Boolean(item.UserData?.IsFavorite);
        if (!item.UserData) item.UserData = {};
        item.UserData.IsFavorite = nextFav;
        button.classList.toggle('is-favorite', nextFav);
        button.setAttribute('aria-pressed', nextFav ? 'true' : 'false');
        button.setAttribute('aria-label', nextFav ? 'Remove from favorites' : 'Add to favorites');

        try {
            const res = await fetch(`${session.base}/Users/${session.userId}/FavoriteItems/${targetId}`, {
                method: nextFav ? 'POST' : 'DELETE',
                headers: authHeaders(session.token)
            });
            if (!res.ok) throw new Error(String(res.status));
        } catch {
            item.UserData.IsFavorite = !nextFav;
            button.classList.toggle('is-favorite', !nextFav);
            button.setAttribute('aria-pressed', !nextFav ? 'true' : 'false');
        }
    }

    function computeTextScrim(pixels) {
        let lumSum = 0, lumMax = 0, count = 0;
        for (let y = 7; y < 17; y++) {
            for (let x = 0; x < 15; x++) {
                const i = (y * 32 + x) * 4;
                const lum = (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) / 255;
                lumSum += lum;
                if (lum > lumMax) lumMax = lum;
                count++;
            }
        }
        const avg = count ? lumSum / count : 0.3;
        const effective = 0.65 * avg + 0.35 * lumMax;
        // Dark scenes (~0.15) -> subtle 0.22 scrim; bright sky/florals (~0.75+) -> protective 0.74 scrim
        return Math.min(0.76, Math.max(0.20, 0.14 + effective * 0.82)).toFixed(2);
    }


    // Keep the feather stationary. Composite the edge colors, shading and shelf
    // falloff in one pass, rounding only at the final canvas pixel.
    function smooth(t) {
        t = Math.min(1,Math.max(0,t));
        return t*t*(3-2*t);
    }
    function paintWash(img) {
        const frame = img.parentElement;
        const layer = frame.parentElement;
        const canvas = layer.querySelector('canvas');
        const sample = document.createElement('canvas');
        sample.width=32; sample.height=18;
        const ctx=sample.getContext('2d');
        ctx.drawImage(img,0,0,32,18);
        const pixels=ctx.getImageData(0,0,32,18).data;
        const contrast=Number(computeTextScrim(pixels));
        if (!layer.clientWidth || !layer.clientHeight) return;
        const scale=Math.min(window.devicePixelRatio || 1, 1920/layer.clientWidth);
        const w=canvas.width=Math.round(layer.clientWidth*scale);
        const h=canvas.height=Math.round(layer.clientHeight*scale);
        const artH=frame.getBoundingClientRect().height*scale;
        const output=canvas.getContext('2d');
        const buffer=output.createImageData(w,h);
        const data=buffer.data;
        function edge(right,y){
            let r=0,g=0,b=0,total=0;
            for(let j=0;j<18;j++)for(let i=0;i<10;i++){
                const p=(j*32+(right?31-i:i))*4;
                const weight=(10-i)*Math.exp(-((j-y)**2)/28);
                r+=pixels[p]*weight; g+=pixels[p+1]*weight; b+=pixels[p+2]*weight;
                total+=weight;
            }
            const gain=0.39/Math.max(total,(r+g+b)/465);
            return [r,g,b].map(v=>9+v*gain);
        }
        const edgeToEdge = frame.clientWidth >= layer.clientWidth - 2;
        const xs=Array.from({length:w},(_,i)=>{
            const x=(i+.5)/w, side=Math.min(x,1-x);
            return edgeToEdge
                ? {mix:smooth((x-.23)/.54), art:1, strength:1, shade:1}
                : {mix:smooth((x-.23)/.54), art:smooth((side-.091)/.155),
                    strength:.46+.54*smooth(side/.19), shade:1-smooth((x-.09)/.43)};
        });
        let seed=1783;
        for(let j=0;j<h;j++){
            const y=(j+.5)/artH;
            const l=edge(false,y*17),r=edge(true,y*17);
            const bottom=1-smooth((y-.47)/.525);
            const bleed=1-smooth((y-.49)/.83);
            const top=edgeToEdge?0:.35*(1-smooth(y/.23));
            const text=contrast*(edgeToEdge ? smooth((y-.45)/.45) : smooth((y-.08)/.44));
            for(let i=0;i<w;i++){
                const {mix,art,strength,shade}=xs[i];
                const light=(1-top)*(1-shade*text);
                const photo=art*bottom;
                const alpha=1-photo*light;
                const k=(j*w+i)*4;
                if(alpha<.002) continue;
                const color=(1-photo)*strength*bleed*light/alpha;
                const base=16*(1-strength*bleed)*(1-photo)/alpha;
                seed=(Math.imul(seed,1664525)+1013904223)>>>0;
                const noise=(seed/4294967296-.5)*1.8;
                for(let c=0;c<3;c++)
                    data[k+c]=base+color*(l[c]+mix*(r[c]-l[c]))+noise*bleed;
                data[k+3]=alpha*255;
            }
        }
        output.putImageData(buffer,0,0);
    }

    function repaint(img) {
        try {
            paintWash(img);
        } catch {
            img.closest('.abyss-sp-scene').classList.add('is-fallback');
        }
    }

    async function decode(url) {
        if (!url) return null;
        const img = new Image();
        img.alt = '';
        img.src = url;
        try {
            await img.decode();
            return img;
        } catch { return null; }
    }

    function finishActiveAnimations() {
        for (const anim of activeAnimations) {
            try { anim.finish(); } catch { try { anim.cancel(); } catch { /* ignore */ } }
        }
        activeAnimations.clear();
    }

    async function dissolve(session, item, artwork, img, shouldAnimate = true) {
        const stage = rootEl.querySelector('.abyss-sp-backdrop');
        const copy = rootEl.querySelector('.abyss-sp-content');
        const old = stage.firstElementChild;
        const scene = document.createElement('div');
        scene.className = 'abyss-sp-scene';
        if (img) {
            const frame = document.createElement('div');
            frame.className = 'abyss-sp-frame';
            if (artwork.usedThumb) img.style.objectPosition = 'center center';
            frame.append(img);
            scene.append(frame, document.createElement('canvas'));
        }
        stage.append(scene);
        if (img) repaint(img);
        const animate = shouldAnimate && old && hasPaintedOnce && !reducedMotion.matches && !paused && !document.hidden && copy.animate;
        const options = { duration: 620, easing: 'ease-in-out', fill: 'both' };
        const fade = animate && scene.animate({ opacity: [0, 1] }, options);
        const out = animate && copy.animate({ opacity: [1, 0] }, { ...options, duration: 236 });
        if (fade) activeAnimations.add(fade);
        if (out) {
            activeAnimations.add(out);
            await out.finished.catch(() => {});
            activeAnimations.delete(out);
        }
        updateDom(session, item, artwork);
        copy.classList.add('is-visible');
        if (fade) {
            if (!paused && !document.hidden) {
                const enter = copy.animate({ opacity: [0, 1] }, { ...options, delay: 87, duration: 297 });
                activeAnimations.add(enter);
                out.cancel();
                await Promise.allSettled([fade.finished, enter.finished]);
                activeAnimations.delete(enter);
                enter.cancel();
            } else {
                out.cancel();
            }
            activeAnimations.delete(fade);
            fade.cancel();
        }
        if (old) old.remove();
        hasPaintedOnce = true;
        renderedItemId = item.Id;
        renderedArtwork = artwork;
    }

    function stopAuto() {
        if (autoTimer) {
            clearTimeout(autoTimer);
            autoTimer = null;
        }
    }

    function startAuto() {
        stopAuto();
        if (paused || hoverPaused || focusPaused || items.length <= 1 || reducedMotion.matches) return;
        autoTimer = setTimeout(async () => {
            currentIndex = (currentIndex + 1) % items.length;
            await renderItem(currentIndex);
            startAuto();
        }, AUTO_INTERVAL);
    }

    function createPill(svg, text, extraClass) {
        const pill = document.createElement('span');
        pill.className = extraClass ? `abyss-sp-pill ${extraClass}` : 'abyss-sp-pill';
        if (svg) pill.innerHTML = svg;
        const span = document.createElement('span');
        span.textContent = String(text);
        pill.appendChild(span);
        return pill;
    }

    function buildRoot() {
        const el = document.createElement('section');
        el.id = 'abyss-spotlight';
        el.setAttribute('role', 'region');
        el.setAttribute('aria-roledescription', 'carousel');
        el.setAttribute('aria-label', 'Featured Spotlight');
        el.innerHTML =
            '<div class="abyss-sp-backdrop" aria-hidden="true"></div>' +
            '<button class="abyss-sp-clickzone" type="button" aria-label="View item details"></button>' +
            '<div class="abyss-sp-content">' +
                '<span class="abyss-sp-eyebrow"></span>' +
                '<img class="abyss-sp-logo" alt="" style="display:none" />' +
                '<h2 class="abyss-sp-title" style="display:none"></h2>' +
                '<div class="abyss-sp-episode" style="display:none"></div>' +
                '<div class="abyss-sp-meta"></div>' +
                '<div class="abyss-sp-progress" style="display:none"><div class="abyss-sp-progress-bar"></div></div>' +
                '<p class="abyss-sp-plot"></p>' +
                '<div class="abyss-sp-actions"></div>' +
            '</div>' +
            '<div class="abyss-sp-controls">' +
                `<button class="abyss-sp-arrow abyss-sp-arrow--prev" type="button" aria-label="Previous slide">${SVG_PREV}</button>` +
                '<div class="abyss-sp-dots" role="tablist" aria-label="Spotlight slides"></div>' +
                `<button class="abyss-sp-arrow abyss-sp-arrow--next" type="button" aria-label="Next slide">${SVG_NEXT}</button>` +
            '</div>';

        const prevBtn = el.querySelector('.abyss-sp-arrow--prev');
        const nextBtn = el.querySelector('.abyss-sp-arrow--next');
        prevBtn.addEventListener('click', e => { e.stopPropagation(); selectItem(currentIndex - 1); });
        nextBtn.addEventListener('click', e => { e.stopPropagation(); selectItem(currentIndex + 1); });

        el.addEventListener('mouseenter', () => { hoverPaused = true; stopAuto(); });
        el.addEventListener('mouseleave', () => { hoverPaused = false; startAuto(); });
        el.addEventListener('focusin', () => { focusPaused = true; stopAuto(); });
        el.addEventListener('focusout', e => {
            if (!el.contains(e.relatedTarget)) {
                focusPaused = false;
                startAuto();
            }
        });

        el.addEventListener('keydown', e => {
            if (items.length < 2) return;
            if (e.key === 'ArrowRight') { e.preventDefault(); selectItem(currentIndex + 1); }
            else if (e.key === 'ArrowLeft') { e.preventDefault(); selectItem(currentIndex - 1); }
        });

        // Touch swipe works across the entire banner (including #clickzone!)
        let touchStartX = 0;
        let touchStartY = 0;
        let ignoreSwipe = false;
        let didSwipe = false;

        el.addEventListener('touchstart', e => {
            const touch = e.changedTouches[0];
            touchStartX = touch.screenX;
            touchStartY = touch.screenY;
            didSwipe = false;
            ignoreSwipe = Boolean(e.target.closest('.abyss-sp-actions button, .abyss-sp-actions a, .abyss-sp-controls button'));
        }, { passive: true });

        el.addEventListener('touchend', e => {
            if (ignoreSwipe || paused || items.length < 2) return;
            const touch = e.changedTouches[0];
            const dx = touch.screenX - touchStartX;
            const dy = touch.screenY - touchStartY;
            if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) didSwipe = true;
            if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy)) {
                selectItem(currentIndex + (dx < 0 ? 1 : -1));
            }
        }, { passive: true });

        const clickzone = el.querySelector('.abyss-sp-clickzone');
        clickzone.addEventListener('click', () => {
            if (didSwipe) { didSwipe = false; return; }
            const item = items[currentIndex];
            const session = getSession();
            if (item && session) navigateTo(detailRouteFor(session, item));
        });

        return el;
    }

    function updateDots() {
        if (!rootEl) return;
        const dots = rootEl.querySelectorAll('.abyss-sp-dot');
        dots.forEach((dot, i) => {
            const active = i === currentIndex;
            dot.classList.toggle('is-active', active);
            dot.setAttribute('aria-selected', active ? 'true' : 'false');
        });
    }

    function buildDots() {
        if (!rootEl) return;
        const controls = rootEl.querySelector('.abyss-sp-controls');
        const container = rootEl.querySelector('.abyss-sp-dots');
        container.textContent = '';

        const multi = items.length > 1;
        controls.style.display = multi ? 'flex' : 'none';

        items.forEach((_, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'abyss-sp-dot';
            btn.setAttribute('role', 'tab');
            btn.setAttribute('aria-label', `Show slide ${idx + 1} of ${items.length}`);
            btn.addEventListener('click', e => { e.stopPropagation(); selectItem(idx); });
            container.appendChild(btn);
        });
        updateDots();
    }

    function queuePreload(session) {
        if (preloadTimer) clearTimeout(preloadTimer);
        if (preloadController) preloadController.abort();
        if (!session || paused || items.length <= 1) return;
        preloadController = new AbortController();
        const next = items[(currentIndex + 1) % items.length];
        preloadTimer = setTimeout(() => {
            fetchArtwork(session, next, preloadController.signal).catch(() => { });
        }, 300);
    }

    function updateDom(session, item, artwork) {
        if (!rootEl) return;
        const isEpisode = item.Type === 'Episode';
        const isResume = item._source === 'resume';
        const displayTitle = isEpisode ? (item.SeriesName || item.Name) : item.Name;
        const detailHash = detailRouteFor(session, item);

        const eyebrow = rootEl.querySelector('.abyss-sp-eyebrow');
        eyebrow.textContent = sourceLabel(item._source);

        const logo = rootEl.querySelector('.abyss-sp-logo');
        const titleEl = rootEl.querySelector('.abyss-sp-title');
        if (artwork.logo) {
            if (logo.getAttribute('src') !== artwork.logo) logo.src = artwork.logo;
            logo.alt = displayTitle;
            logo.style.display = 'block';
            titleEl.style.display = 'none';
        } else {
            logo.removeAttribute('src');
            logo.style.display = 'none';
            titleEl.textContent = displayTitle;
            titleEl.style.display = 'block';
        }

        const epEl = rootEl.querySelector('.abyss-sp-episode');
        let epPrefix = '';
        if (isEpisode) {
            const parts = [];
            if (item.ParentIndexNumber != null && item.IndexNumber != null) {
                epPrefix = `S${item.ParentIndexNumber} E${item.IndexNumber}`;
                parts.push(epPrefix);
            }
            if (item.Name) parts.push(item.Name);
            epEl.textContent = parts.join(' \u2014 ');
            epEl.style.display = parts.length ? 'block' : 'none';
        } else {
            epEl.textContent = '';
            epEl.style.display = 'none';
        }

        const metaEl = rootEl.querySelector('.abyss-sp-meta');
        metaEl.textContent = '';
        if (item.OfficialRating) metaEl.appendChild(createPill('', item.OfficialRating));
        const rem = isResume ? formatRemaining(item) : null;
        const dur = rem || formatRuntime(item.RunTimeTicks);
        if (dur) metaEl.appendChild(createPill('', dur));
        const rating = Number(item.CommunityRating);
        if (Number.isFinite(rating) && rating > 0) metaEl.appendChild(createPill(SVG_STAR, rating.toFixed(1), 'abyss-sp-pill--rating'));

        const progWrap = rootEl.querySelector('.abyss-sp-progress');
        const progBar = rootEl.querySelector('.abyss-sp-progress-bar');
        const pct = Number(item.UserData?.PlayedPercentage || 0);
        if (isResume && pct > 0) {
            progWrap.style.display = 'block';
            progBar.style.width = `${Math.min(Math.max(pct, 0), 100)}%`;
        } else {
            progWrap.style.display = 'none';
        }

        const plotEl = rootEl.querySelector('.abyss-sp-plot');
        plotEl.textContent = item.Overview || '';
        plotEl.style.display = item.Overview ? '' : 'none';

        const actions = rootEl.querySelector('.abyss-sp-actions');
        actions.textContent = '';

        const playLabel = isResume
            ? (isEpisode && epPrefix ? `Continue ${epPrefix}` : 'Resume')
            : (isEpisode && epPrefix ? `Play ${epPrefix}` : 'Play');
        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'abyss-sp-btn abyss-sp-btn--play';
        playBtn.innerHTML = SVG_PLAY;
        const playText = document.createElement('span');
        playText.textContent = playLabel;
        playBtn.appendChild(playText);
        playBtn.addEventListener('click', e => { e.stopPropagation(); triggerPlayback(session, item); });

        const infoBtn = document.createElement('a');
        infoBtn.className = 'abyss-sp-btn abyss-sp-btn--glass';
        infoBtn.href = detailHash;
        infoBtn.setAttribute('aria-label', `More info for ${displayTitle}`);
        infoBtn.title = 'More info';
        infoBtn.innerHTML = SVG_INFO;
        infoBtn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); navigateTo(detailHash); });

        const favBtn = document.createElement('button');
        const isFav = Boolean(item.UserData?.IsFavorite);
        favBtn.type = 'button';
        favBtn.className = `abyss-sp-btn abyss-sp-btn--glass abyss-sp-btn--fav${isFav ? ' is-favorite' : ''}`;
        favBtn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
        favBtn.setAttribute('aria-label', isFav ? 'Remove from favorites' : 'Add to favorites');
        favBtn.title = isFav ? 'Remove from favorites' : 'Add to favorites';
        favBtn.innerHTML = SVG_HEART;
        favBtn.addEventListener('click', e => { e.stopPropagation(); toggleFavorite(session, item, favBtn); });

        actions.appendChild(playBtn);
        actions.appendChild(infoBtn);
        actions.appendChild(favBtn);

        rootEl.querySelector('.abyss-sp-clickzone').setAttribute('aria-label', `View details for ${displayTitle}`);
    }

    async function renderItem(index, { animate = true } = {}) {
        const item = items[index];
        const session = getSession();
        if (!item || !session || paused || !rootEl || !rootEl.isConnected) return false;

        if (renderController) renderController.abort();
        renderController = new AbortController();
        const { signal } = renderController;
        const seq = ++renderSequence;
        updateDots();

        try {
            const artwork = await fetchArtwork(session, item, signal);
            if (signal.aborted || seq !== renderSequence) return false;

            const [img, logo] = await Promise.all([decode(artwork.backdrop), decode(artwork.logo)]);
            if (!logo) artwork.logo = null;
            // Finish the current blend and coalesce rapid navigation to the latest request.
            await transition;
            if (signal.aborted || seq !== renderSequence) return false;
            const blend = dissolve(session, item, artwork, img, animate);
            transition = blend.catch(() => {});
            await blend;
            if (signal.aborted || seq !== renderSequence) return false;
            queuePreload(session);
            return true;
        } catch (err) {
            if (err && err.name !== 'AbortError') console.warn('[Abyss Spotlight] Render error:', err);
            return false;
        }
    }

    async function selectItem(index) {
        if (paused || items.length < 2) return;
        stopAuto();
        currentIndex = (index + items.length) % items.length;
        await renderItem(currentIndex);
        startAuto();
    }

    async function refreshItems({ animate = true } = {}) {
        if (refreshPromise) return refreshPromise;
        const session = getSession();
        if (!session) return;

        if (refreshController) refreshController.abort();
        refreshController = new AbortController();

        refreshPromise = (async () => {
            const prevId = items[currentIndex]?.Id;
            const nextItems = await fetchItems(session, refreshController.signal);
            if (paused) return;
            items = nextItems;
            lastRefresh = Date.now();
            currentIndex = Math.max(0, items.findIndex(i => i.Id === prevId));

            if (!items.length) {
                hasPaintedOnce = false;
                renderedItemId = null;
                renderedArtwork = null;
                if (rootEl) rootEl.classList.add('is-empty');
                document.documentElement.classList.remove('abyss-spotlight-visible');
                return;
            }

            if (rootEl) rootEl.classList.remove('is-empty');
            document.documentElement.classList.add('abyss-spotlight-visible');
            buildDots();

            const currentItem = items[currentIndex];
            if (hasPaintedOnce && renderedItemId === currentItem.Id && renderedArtwork) {
                updateDom(session, currentItem, renderedArtwork);
                queuePreload(session);
            } else {
                await renderItem(currentIndex, { animate });
            }
        })();

        try {
            await refreshPromise;
        } catch (err) {
            if (err && err.name !== 'AbortError') console.warn('[Abyss Spotlight] Refresh error:', err);
        } finally {
            refreshPromise = null;
        }
    }

    function pause() {
        if (paused) return;
        paused = true;
        stopAuto();
        finishActiveAnimations();
        if (preloadTimer) { clearTimeout(preloadTimer); preloadTimer = null; }
        if (renderController) renderController.abort();
        if (preloadController) preloadController.abort();
        if (refreshController) refreshController.abort();
    }

    async function resume() {
        if (document.hidden || !rootEl || !rootEl.isConnected) return;
        const wasPaused = paused;
        paused = false;
        if (!items.length || Date.now() - lastRefresh > REFRESH_INTERVAL) {
            await refreshItems({ animate: false });
        } else if (wasPaused) {
            document.documentElement.classList.add('abyss-spotlight-visible');
            const renderedIdx = renderedItemId ? items.findIndex(i => i.Id === renderedItemId) : -1;
            if (hasPaintedOnce && renderedIdx !== -1) {
                currentIndex = renderedIdx;
                updateDots();
                queuePreload(getSession());
            } else {
                await renderItem(currentIndex, { animate: false });
            }
        }
        startAuto();
    }

    function syncMount() {
        const mount = findHomeMountPoint();
        const session = getSession();

        if (!mount || !session) {
            pause();
            document.documentElement.classList.remove('abyss-spotlight-visible');
            return;
        }

        if (!rootEl) {
            rootEl = buildRoot();
            if (window.ResizeObserver) {
                new ResizeObserver(() => {
                    rootEl.querySelectorAll('.abyss-sp-scene img').forEach(repaint);
                }).observe(rootEl.querySelector('.abyss-sp-backdrop'));
            }
        }
        if (rootEl.parentElement !== mount.parent || rootEl.nextSibling !== mount.before) {
            hasPaintedOnce = false;
            renderedItemId = null;
            renderedArtwork = null;
            mount.parent.insertBefore(rootEl, mount.before);
        }

        if (items.length) {
            rootEl.classList.remove('is-empty');
            document.documentElement.classList.add('abyss-spotlight-visible');
        }

        if (!document.hidden && paused) resume();
    }

    function scheduleSync() {
        if (syncScheduled) return;
        syncScheduled = true;
        const run = () => {
            syncScheduled = false;
            syncMount();
        };
        if (document.hidden) setTimeout(run, 60);
        else requestAnimationFrame(run);
    }

    window.addEventListener('hashchange', scheduleSync);
    window.addEventListener('popstate', scheduleSync);
    document.addEventListener('viewshow', scheduleSync);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) pause();
        else scheduleSync();
    });
    window.addEventListener('pagehide', () => {
        pause();
        hasPaintedOnce = false;
        renderedItemId = null;
        renderedArtwork = null;
        clearImageCache();
    });

    if (reducedMotion.addEventListener) {
        reducedMotion.addEventListener('change', () => {
            if (reducedMotion.matches) {
                stopAuto();
            } else if (!paused) {
                startAuto();
            }
        });
    }

    // Narrow event-driven observer on #reactRoot (no permanent 2s setInterval polling!)
    const observeTarget = document.getElementById('reactRoot') || document.body;
    if (observeTarget && typeof MutationObserver !== 'undefined') {
        new MutationObserver(scheduleSync).observe(observeTarget, { childList: true, subtree: true });
    }

    scheduleSync();
})();
