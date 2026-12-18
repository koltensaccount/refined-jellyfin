# Refined for Jellyfin

An optical dark-glass theme and companion UI script suite for **Jellyfin 12.4+** (React/MUI + Legacy web views), built on top of Abyss with unified corner radii, deep showcase detail heroes, adaptive header contrast, season navigation tabs, and a direct-DOM home spotlight.

## What's Included

- **`refined.css`** — Complete dark-glass theme stylesheet (6px artwork, 8px fields, 10px icon highlights, 12px buttons, 20px floating menus, deep showcase detail hero, clean playback header/controls).
- **`scripts/spotlight.js`** — Direct-DOM featured home spotlight banner.
- **`scripts/remove-from-continue-watching.js`** — Adds a "Remove from Continue Watching" action to card 3-dot menus.
- **`scripts/detail-hero-hd.js`** — Upgrades episode detail hero stills to crisp HD.
- **`scripts/adaptive-header.js`** — Dynamically adapts top-bar contrast over bright or dark hero artwork.
- **`scripts/detail-season-nav.js`** — Adds underlined season tabs on Season pages, clickable clearlogo navigation back to the show page on Season & Episode pages, and missing-backdrop fallbacks.

## Prerequisites

- Jellyfin **12.4+**
- **File Transformation** plugin + **JavaScript Injector** plugin (for the 5 companion scripts)

## Quick Install

### Option 1: One-command fresh install (recommended)

Writes a clean `branding.xml` (importing `refined.css` from jsDelivr) and a fresh `Jellyfin.Plugin.JavaScriptInjector.xml` with all 5 companion scripts pulled directly from GitHub:

```bash
curl -fsSL https://raw.githubusercontent.com/koltensaccount/refined-jellyfin/main/install.sh | bash -s -- /path/to/jellyfin/config
```

Optional flags:
- `--override-css /path/to/logo-override.css` — appends your personal branding overrides (e.g. custom server logo) below the `@import`.
- `--login-disclaimer "Your message"` — sets the login screen disclaimer.
- `--ref <branch-or-tag>` — pin to a specific git ref instead of `main`.

### Option 2: CSS only

Paste into **Dashboard → General → Custom CSS**:

```css
@import url('https://cdn.jsdelivr.net/gh/koltensaccount/refined-jellyfin@main/refined.css');
```

## Works Great With

- [koltensaccount/jellyfin-discover](https://github.com/koltensaccount/jellyfin-discover) — Native Seerr-backed Discover tab, Home Screen Discover shelves, and per-user Hide Favorites toggle.
