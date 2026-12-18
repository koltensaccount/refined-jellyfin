/* ============================================================================
   Abyss Continue Watching — "Remove from Continue Watching" Action Sheet Item
   Injects a native-styled option into Jellyfin's 3-dot menu for resumable cards
   to clear PlaybackPositionTicks (0) without altering watched state or history.
   ============================================================================ */
(function () {
    'use strict';

    if (window.__abyssResumeClearInstalled) return;
    window.__abyssResumeClearInstalled = true;

    const MENU_ITEM_ATTR = 'data-abyss-remove-resume';
    const SVG_REMOVE = '<svg viewBox="0 -960 960 960" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="m256-200-56-56 224-224-224-224 56-56 224 224 224-224 56 56-224 224 224 224-56 56-224-224-224 224Z"/></svg>';

    let lastResumableCard = null;
    let lastItemId = null;
    let lastTriggerTs = 0;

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
            if (base && token && userId) return { base, token, userId };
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
                    userId: matched.UserId
                };
            }
        } catch { /* ignore storage errors */ }
        return null;
    }

    function isResumableCard(card) {
        if (!card) return false;
        return Boolean(card.querySelector('.itemProgressBar, .itemProgressBarForeground'));
    }

    function recordTrigger(event) {
        const target = event.target;
        if (!target || typeof target.closest !== 'function') return;
        const card = target.closest('.card[data-id], [data-id].card');
        if (!card) return;
        if (isResumableCard(card)) {
            lastResumableCard = card;
            lastItemId = card.getAttribute('data-id');
            lastTriggerTs = Date.now();
        } else {
            lastResumableCard = null;
            lastItemId = null;
            lastTriggerTs = 0;
        }
    }

    document.addEventListener('pointerdown', recordTrigger, true);
    document.addEventListener('contextmenu', recordTrigger, true);
    document.addEventListener('click', recordTrigger, true);

    async function clearResumePosition(itemId) {
        const session = getSession();
        if (!session || !itemId) return false;
        const headers = {
            'Authorization': `MediaBrowser Client="Jellyfin Web", Device="Abyss Resume Clear", DeviceId="abyss-resume-clear", Version="1.0", Token="${session.token}"`,
            'Content-Type': 'application/json'
        };
        const body = JSON.stringify({ PlaybackPositionTicks: 0 });
        const urls = [
            `${session.base}/UserItems/${encodeURIComponent(itemId)}/UserData?userId=${encodeURIComponent(session.userId)}`,
            `${session.base}/Users/${encodeURIComponent(session.userId)}/Items/${encodeURIComponent(itemId)}/UserData`
        ];
        for (const url of urls) {
            try {
                const res = await fetch(url, { method: 'POST', headers, body });
                if (res.ok) return true;
            } catch { /* try next endpoint */ }
        }
        return false;
    }

    function closeActionSheet(sheet) {
        const dialog = sheet && sheet.closest('.dialogContainer');
        // 1. Trigger Jellyfin dialogHelper's native outside-click handler on .dialogContainer
        if (dialog) {
            dialog.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        }
        // 2. Also fire Escape on window & document for keyboard-close listeners
        const escOpts = { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true };
        window.dispatchEvent(new KeyboardEvent('keydown', escOpts));
        document.dispatchEvent(new KeyboardEvent('keydown', escOpts));

        // 3. Fallback: if dialogHelper kept the sheet open, close it cleanly
        setTimeout(() => {
            if (dialog && dialog.isConnected) {
                const closeBtn = dialog.querySelector('.btnActionSheetClose, [data-action="cancel"]');
                if (closeBtn && typeof closeBtn.click === 'function') {
                    closeBtn.click();
                } else {
                    dialog.remove();
                    document.querySelectorAll('.dialogBackdropOpened').forEach(b => b.remove());
                    document.body.classList.remove('noScroll');
                }
            }
        }, 60);
    }

    function removeCardFromRow(card) {
        if (!card || !card.isConnected) return;
        const section = card.closest('.verticalSection, .homeSection');
        card.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
        card.style.opacity = '0';
        card.style.transform = 'scale(0.95)';
        setTimeout(() => {
            if (card.isConnected) card.remove();
            // Hide the Continue Watching section cleanly if its last card was removed
            if (section && !section.querySelector('.card')) {
                section.style.display = 'none';
            }
        }, 210);
    }

    function buildMenuItem(templateBtn, itemId, card, scroller) {
        const btn = templateBtn.cloneNode(true);
        btn.setAttribute(MENU_ITEM_ATTR, 'true');
        btn.removeAttribute('data-id');
        btn.setAttribute('aria-label', 'Remove from Continue Watching');

        // Replace icon while keeping Jellyfin's native icon container styling
        const iconEl = btn.querySelector('.actionsheetMenuItemIcon, .listItemIcon, .material-icons, svg');
        if (iconEl) {
            if (iconEl.tagName && iconEl.tagName.toLowerCase() === 'svg') {
                iconEl.outerHTML = SVG_REMOVE;
            } else {
                iconEl.textContent = '';
                iconEl.className = iconEl.className
                    .replace(/\bmaterial-icons\b/g, '')
                    .replace(/\b[a-z0-9_]+_icon\b/gi, '')
                    .trim();
                iconEl.style.display = 'inline-flex';
                iconEl.style.alignItems = 'center';
                iconEl.style.justifyContent = 'center';
                iconEl.innerHTML = SVG_REMOVE;
            }
        }

        // Replace label text cleanly
        const textEl = btn.querySelector('.actionSheetItemText, .listItemBodyText');
        if (textEl) {
            textEl.textContent = 'Remove from Continue Watching';
        } else {
            btn.textContent = 'Remove from Continue Watching';
        }

        btn.addEventListener('click', async e => {
            e.preventDefault();
            e.stopPropagation();
            btn.disabled = true;
            closeActionSheet(scroller);
            const ok = await clearResumePosition(itemId);
            if (ok) {
                removeCardFromRow(card);
                window.dispatchEvent(new CustomEvent('abyss-resume-cleared', { detail: { itemId } }));
            }
        });

        return btn;
    }

    function injectIntoSheet(scroller) {
        if (!scroller || scroller.querySelector(`[${MENU_ITEM_ATTR}]`)) return;
        if (!lastItemId || Date.now() - lastTriggerTs > 3500) return;

        const items = scroller.querySelectorAll('.actionSheetMenuItem');
        if (!items.length) return;

        const template = items[items.length - 1];
        const menuItem = buildMenuItem(template, lastItemId, lastResumableCard, scroller);

        // Insert right before "Media Info" when present, otherwise at the end
        const mediaInfo = [...items].find(el => /media info/i.test(el.textContent || ''));
        if (mediaInfo && mediaInfo.parentElement) {
            mediaInfo.parentElement.insertBefore(menuItem, mediaInfo);
        } else {
            template.parentElement.appendChild(menuItem);
        }
    }

    if (typeof MutationObserver !== 'undefined') {
        const observer = new MutationObserver(mutations => {
            if (!lastItemId || Date.now() - lastTriggerTs > 3500) return;
            for (const m of mutations) {
                for (const node of m.addedNodes) {
                    if (!(node instanceof Element)) continue;
                    const scroller = node.matches('.actionSheetScroller')
                        ? node
                        : node.querySelector('.actionSheetScroller');
                    if (scroller) {
                        requestAnimationFrame(() => injectIntoSheet(scroller));
                    }
                }
            }
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }
})();
