# Refined for Jellyfin

A dark theme and six companion scripts for Jellyfin 12.4 and newer.

Refined starts from [Abyss for Jellyfin](https://github.com/AumGupta/abyss-jellyfin) by Om Gupta and standardizes corner radii, item detail pages, header contrast, and playback controls across Jellyfin's React/MUI and legacy web views.

## Screenshots

### Home and spotlight

![Home page with spotlight banner and Continue Watching](./docs/screenshots/home.png)

### Series detail page

![Series detail hero with clearlogo, metadata, and two-column specs](./docs/screenshots/detail-series.png)

### Season page navigation

![Season page with underlined season tabs and episode list](./docs/screenshots/detail-season.png)

## What is included

- `refined.css`: Dark theme stylesheet with consistent corner radii (6px artwork, 8px fields, 10px icon highlights, 12px buttons, 20px floating menus), full-bleed detail heroes, and transparent playback headers.
- `scripts/spotlight.js`: Renders a featured home spotlight banner directly in the DOM.
- `scripts/remove-from-continue-watching.js`: Adds a "Remove from Continue Watching" option to card menus that clears playback position without changing watched status.
- `scripts/detail-hero-hd.js`: Replaces low-resolution episode stills in the detail hero with HD images.
- `scripts/adaptive-header.js`: Adjusts top bar contrast based on the brightness of the artwork behind it.
- `scripts/detail-season-nav.js`: Adds underlined season tabs on season pages, links the show clearlogo back to the parent series page, and falls back to the parent backdrop when a season has none.
- `scripts/hide-favorites.js`: Adds a per-user "Hide Favorites in navigation" checkbox to User Profile Home settings (`#/mypreferenceshome`), synced across devices via Jellyfin DisplayPreferences.

See [docs/theme-decisions.md](./docs/theme-decisions.md) for the full list of visual rules.

## Requirements

- Jellyfin 12.4 or newer
- For the six companion scripts: the File Transformation plugin and the JavaScript Injector plugin (4.2+)

## Install

### Full install (CSS and scripts)

Run `install.sh` against your Jellyfin config directory. It writes a fresh `branding.xml` that imports `refined.css` from jsDelivr, downloads the six scripts from this repository, and writes `Jellyfin.Plugin.JavaScriptInjector.xml`.

```sh
curl -fsSL https://raw.githubusercontent.com/koltensaccount/refined-jellyfin/main/install.sh | bash -s -- /path/to/jellyfin/config
```

Optional flags:

- `--override-css /path/to/custom.css` appends your own CSS (such as a custom server logo) below the `@import` line.
- `--login-disclaimer "Your message"` sets the login screen disclaimer text.
- `--ref <branch-or-tag>` pins the install to a specific Git ref instead of `main`.

Restart Jellyfin and reload the browser after installing.

### CSS only

Open Dashboard, then General, then Custom CSS, and paste:

```css
@import url('https://cdn.jsdelivr.net/gh/koltensaccount/refined-jellyfin@main/refined.css');
```

## Related

- [koltensaccount/jellyfin-discover](https://github.com/koltensaccount/jellyfin-discover): Native Jellyfin plugin for a Seerr-backed Discover page, home screen Discover shelves, and Library Order positioning.

## Credits and license

`refined.css` is derived from [AumGupta/abyss-jellyfin](https://github.com/AumGupta/abyss-jellyfin) under the MIT License. See [LICENSE](./LICENSE).
