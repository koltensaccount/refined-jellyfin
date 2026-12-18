/* ============================================================================
   Refined for Jellyfin — Hide Favorites in Navigation
   Adds a native "Hide Favorites in navigation" checkbox inside
   User Profile > Home (#/mypreferenceshome), persisted per user in
   DisplayPreferences/usersettings with a synchronous localStorage boot mirror.
   ============================================================================ */
(() => {
  if (window.__jfRefinedHideFavoritesLoaded) return;
  window.__jfRefinedHideFavoritesLoaded = true;

  const PREF_KEY = 'jfHideFavorites';
  const BODY_CLASS = 'jf-refined-hide-favs';
  const INPUT_ID = 'jfHideFavorites';
  const STYLE_ID = 'jf-refined-hide-favs-style';

  const state = {
    explicitByUid: {},
    recentSaveByUid: {},
    syncedUid: null,
    loadSeq: 0,
    reapplyTimers: [],
    persistTimer: null,
    syncScheduled: false,
    authPollTimer: null,
    authPollCount: 0
  };

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      html.${BODY_CLASS} body:has(#indexPage.homePage:not(.hide)) .headerTabs.sectionTabs .emby-tab-button[data-index="1"],
      html.${BODY_CLASS} header.MuiAppBar-root a[href="#/home?tab=1"],
      html.${BODY_CLASS} header.MuiAppBar-root a[href*="/favorites"],
      html.${BODY_CLASS} .MuiDrawer-paper a[href="#/home?tab=1"],
      html.${BODY_CLASS} .MuiDrawer-paper a[href*="/favorites"],
      html.${BODY_CLASS} #favoritesTab {
        display: none !important;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function getApiClient() {
    return window.ApiClient || null;
  }

  function getBootUserId() {
    const uid = getApiClient()?.getCurrentUserId?.();
    if (uid) return uid;
    try {
      const creds = JSON.parse(localStorage.getItem('jellyfin_credentials') || '{}');
      const servers = Array.isArray(creds?.Servers) ? creds.Servers : [];
      const active = servers.find((s) => s?.UserId && s?.AccessToken) || servers[0];
      return active?.UserId || null;
    } catch {
      return null;
    }
  }

  function localKey(uid) {
    return 'jf-refined-hide-favs:' + uid;
  }

  function readLocal(uid) {
    if (!uid) return null;
    try {
      const raw = localStorage.getItem(localKey(uid)) ?? localStorage.getItem('jf-discover-hide-favs:' + uid);
      if (raw === 'true') return true;
      if (raw === 'false') return false;
    } catch {}
    return null;
  }

  function writeLocal(uid, hidden) {
    if (!uid || typeof hidden !== 'boolean') return;
    try {
      localStorage.setItem(localKey(uid), hidden ? 'true' : 'false');
    } catch {}
  }

  function applyClass(hidden) {
    document.documentElement.classList.toggle(BODY_CLASS, Boolean(hidden));
  }

  function applyBoot() {
    const uid = getBootUserId();
    if (!uid) {
      applyClass(false);
      return;
    }
    const cached = readLocal(uid);
    if (cached !== null) applyClass(cached);
  }

  function parsePref(customPrefs) {
    if (!customPrefs || typeof customPrefs !== 'object') return null;
    const raw = customPrefs[PREF_KEY];
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return null;
  }

  function isHomePrefsRoute() {
    const h = (window.location.hash || '').toLowerCase();
    return h.startsWith('#/mypreferenceshome');
  }

  function getPrefsTargetUserId() {
    const h = window.location.hash || '';
    const qIdx = h.indexOf('?');
    if (qIdx >= 0) {
      try {
        const params = new URLSearchParams(h.slice(qIdx + 1));
        const u = params.get('userId');
        if (u) return u;
      } catch {}
    }
    return getApiClient()?.getCurrentUserId?.() || getBootUserId();
  }

  function getActiveHomePrefsRoot() {
    const pages = document.querySelectorAll('.page, [data-role="page"]');
    for (const p of pages) {
      if (!p.classList.contains('hide') && p.querySelector('select[id^="selectHomeSection"]')) {
        return p;
      }
    }
    const sel = document.getElementById('selectHomeSection1');
    if (sel && !sel.closest('.page.hide, [data-role="page"].hide')) {
      return sel.closest('.page, [data-role="page"]') || document;
    }
    return null;
  }

  function ensureUpdatePrefsHook() {
    const client = getApiClient();
    if (!client || typeof client.updateDisplayPreferences !== 'function' || client.__jfRefinedHideFavsHooked) {
      return;
    }
    client.__jfRefinedHideFavsHooked = true;
    const origUpdate = client.updateDisplayPreferences;
    client.updateDisplayPreferences = function (displayPreferencesId, obj, userId, clientApp) {
      if (
        displayPreferencesId === 'usersettings' &&
        (!clientApp || clientApp === 'emby') &&
        obj &&
        typeof obj === 'object'
      ) {
        const uid = userId || client.getCurrentUserId?.();
        if (uid) {
          obj.CustomPrefs = obj.CustomPrefs && typeof obj.CustomPrefs === 'object' ? obj.CustomPrefs : {};
          const recent = state.recentSaveByUid[uid];
          if (recent && Date.now() - recent.savedAt < 10000) {
            obj.CustomPrefs[PREF_KEY] = recent.hideFavs ? 'true' : 'false';
            recent.flushedByHook = true;
          } else if (
            typeof state.explicitByUid[uid] === 'boolean' &&
            obj.CustomPrefs[PREF_KEY] !== 'true' &&
            obj.CustomPrefs[PREF_KEY] !== 'false'
          ) {
            obj.CustomPrefs[PREF_KEY] = state.explicitByUid[uid] ? 'true' : 'false';
          }
        }
      }
      return origUpdate.apply(this, arguments);
    };
  }

  async function fetchHideFavs(uid) {
    const client = getApiClient();
    if (!uid || !client || !client.accessToken?.()) return readLocal(uid);
    try {
      const token = client.accessToken();
      const url = client.getUrl('DisplayPreferences/usersettings', { userId: uid, client: 'emby' });
      const resp = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: 'MediaBrowser Token="' + token + '"',
          'X-Emby-Token': token,
          Accept: 'application/json'
        }
      });
      if (!resp.ok) return readLocal(uid);
      const data = await resp.json().catch(() => null);
      const val = parsePref(data?.CustomPrefs);
      if (val !== null) {
        state.explicitByUid[uid] = val;
        writeLocal(uid, val);
      }
      return val;
    } catch {
      return readLocal(uid);
    }
  }

  async function persistHideFavsDirect(uid, hidden) {
    const client = getApiClient();
    if (!uid || !client || !client.accessToken?.() || typeof hidden !== 'boolean') return;
    try {
      const token = client.accessToken();
      const url = client.getUrl('DisplayPreferences/usersettings', { userId: uid, client: 'emby' });
      const getResp = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: 'MediaBrowser Token="' + token + '"',
          'X-Emby-Token': token,
          Accept: 'application/json'
        }
      });
      if (!getResp.ok) return;
      const prefs = await getResp.json().catch(() => null);
      if (!prefs || typeof prefs !== 'object') return;
      prefs.CustomPrefs = prefs.CustomPrefs && typeof prefs.CustomPrefs === 'object' ? prefs.CustomPrefs : {};
      prefs.CustomPrefs[PREF_KEY] = hidden ? 'true' : 'false';
      await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: 'MediaBrowser Token="' + token + '"',
          'X-Emby-Token': token,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(prefs)
      });
    } catch {}
  }

  function injectCheckbox(form) {
    if (!form) return null;
    const existing = form.querySelector('#' + INPUT_ID);
    if (existing) return existing;

    const wrap = document.createElement('div');
    wrap.className = 'checkboxContainer checkboxContainer-withDescription';
    wrap.dataset.jfRefinedHideFavsWrap = '1';
    wrap.innerHTML =
      '<label class="emby-checkbox-label">' +
        '<input id="' + INPUT_ID + '" type="checkbox" is="emby-checkbox" />' +
        '<span>Hide Favorites in navigation</span>' +
      '</label>' +
      '<div class="fieldDescription checkboxFieldDescription">' +
        'Hides the Favorites link from the top bar and sidebar across your devices.' +
      '</div>';

    const latestCheckbox = form.querySelector('.chkHidePlayedFromLatest');
    const latestSection = latestCheckbox?.closest('.verticalSection');
    if (latestSection) {
      latestSection.appendChild(wrap);
    } else {
      const firstSelectWrap = form.querySelector('#selectHomeSection1')?.closest('.selectContainer');
      if (firstSelectWrap?.parentNode) {
        firstSelectWrap.parentNode.insertBefore(wrap, firstSelectWrap);
      } else {
        form.appendChild(wrap);
      }
    }

    const input = wrap.querySelector('#' + INPUT_ID);
    if (input && !input.dataset.jfRefinedBound) {
      input.dataset.jfRefinedBound = '1';
      input.addEventListener('change', () => {
        input.dataset.jfRefinedUserEdited = '1';
      });
    }
    return input;
  }

  function clearReapplyTimers() {
    for (const id of state.reapplyTimers) clearTimeout(id);
    state.reapplyTimers = [];
  }

  function bindForm(form, targetUid) {
    if (!form || form.dataset.jfRefinedHideFavsSubmitBound) return;
    form.dataset.jfRefinedHideFavsSubmitBound = '1';
    form.addEventListener('submit', () => {
      state.loadSeq++;
      clearReapplyTimers();
      ensureUpdatePrefsHook();
      const input = form.querySelector('#' + INPUT_ID);
      if (!input) return;
      const hidden = Boolean(input.checked);
      delete input.dataset.jfRefinedUserEdited;
      const uid = getPrefsTargetUserId() || targetUid;
      if (!uid) return;

      writeLocal(uid, hidden);
      state.explicitByUid[uid] = hidden;
      const activeUid = getApiClient()?.getCurrentUserId?.() || getBootUserId();
      if (activeUid === uid) applyClass(hidden);

      const entry = { savedAt: Date.now(), hideFavs: hidden, flushedByHook: false };
      state.recentSaveByUid[uid] = entry;
      if (state.persistTimer) clearTimeout(state.persistTimer);
      state.persistTimer = setTimeout(() => {
        state.persistTimer = null;
        if (!entry.flushedByHook) persistHideFavsDirect(uid, hidden);
      }, 850);
    });
  }

  async function enhanceHomePrefsPage() {
    if (!isHomePrefsRoute()) return;
    const root = getActiveHomePrefsRoot();
    if (!root) return;
    const sel = root.querySelector('select[id^="selectHomeSection"]');
    const form = sel?.closest('form');
    if (!form) return;

    const mySeq = ++state.loadSeq;
    clearReapplyTimers();
    ensureUpdatePrefsHook();
    const targetUid = getPrefsTargetUserId();
    const signedInUid = getApiClient()?.getCurrentUserId?.() || null;

    const input = injectCheckbox(form);
    bindForm(form, targetUid);
    if (input && input.dataset.jfRefinedUserEdited !== '1' && targetUid) {
      const localVal = readLocal(targetUid);
      if (localVal !== null) input.checked = localVal;
    }

    if (!signedInUid || !targetUid) return;
    const serverVal = await fetchHideFavs(targetUid);
    if (!isHomePrefsRoute() || mySeq !== state.loadSeq) return;
    const effective = serverVal === true;
    writeLocal(targetUid, effective);
    if (targetUid === signedInUid) applyClass(effective);

    const applyChecked = () => {
      if (mySeq !== state.loadSeq || !isHomePrefsRoute()) return;
      const r = getActiveHomePrefsRoot();
      const cb = r?.querySelector('#' + INPUT_ID);
      if (cb && cb.dataset.jfRefinedUserEdited !== '1') cb.checked = effective;
    };
    applyChecked();
    state.reapplyTimers.push(setTimeout(applyChecked, 250));
    state.reapplyTimers.push(setTimeout(applyChecked, 750));
  }

  function schedulePrefsSync() {
    if (state.syncScheduled || !isHomePrefsRoute()) return;
    state.syncScheduled = true;
    requestAnimationFrame(() => {
      state.syncScheduled = false;
      enhanceHomePrefsPage();
    });
  }

  async function syncSignedInUser() {
    const client = getApiClient();
    const uid = client?.getCurrentUserId?.();
    if (!uid) {
      if (!getBootUserId()) {
        state.syncedUid = null;
        applyClass(false);
      }
      if (!state.authPollTimer && state.authPollCount < 20) {
        state.authPollCount++;
        state.authPollTimer = setTimeout(() => {
          state.authPollTimer = null;
          syncSignedInUser();
        }, 500);
      }
      return;
    }
    state.authPollCount = 0;
    if (state.syncedUid === uid) return;
    state.syncedUid = uid;
    ensureUpdatePrefsHook();
    const cached = readLocal(uid);
    if (cached !== null) applyClass(cached);
    const serverVal = await fetchHideFavs(uid);
    if (serverVal !== null) applyClass(serverVal);
  }

  injectStyle();
  applyBoot();
  syncSignedInUser();
  if (isHomePrefsRoute()) schedulePrefsSync();

  const obs = new MutationObserver(() => {
    syncSignedInUser();
    if (isHomePrefsRoute()) schedulePrefsSync();
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('hashchange', () => {
    syncSignedInUser();
    if (isHomePrefsRoute()) schedulePrefsSync();
  });
  document.addEventListener('viewshow', () => {
    syncSignedInUser();
    if (isHomePrefsRoute()) schedulePrefsSync();
  });
})();
