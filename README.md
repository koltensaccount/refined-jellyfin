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

Refined has two parts:

1. **Theme CSS (`refined.css`)**: Changes colors, corner radii (6px artwork, 8px fields, 10px icon highlights, 12px buttons, 20px floating menus), full-bleed detail heroes, and transparent playback headers. Works on stock Jellyfin with no plugins.
2. **Six companion scripts (`scripts/`)**: Required for the Home Spotlight banner and interactive features shown in the screenshots.
   - `scripts/spotlight.js`: Renders the featured home spotlight banner directly in the DOM.
   - `scripts/remove-from-continue-watching.js`: Adds a "Remove from Continue Watching" option to card menus that clears playback position without changing watched status.
   - `scripts/detail-hero-hd.js`: Replaces low-resolution episode stills in the detail hero with HD images.
   - `scripts/adaptive-header.js`: Adjusts top bar contrast based on the brightness of the artwork behind it.
   - `scripts/detail-season-nav.js`: Adds underlined season tabs on season pages, links the show clearlogo back to the parent series page, and falls back to the parent backdrop when a season has none.
   - `scripts/hide-favorites.js`: Adds a per-user "Hide Favorites in navigation" checkbox to User Profile Home settings (`#/mypreferenceshome`), synced across devices via Jellyfin DisplayPreferences.

See [docs/theme-decisions.md](./docs/theme-decisions.md) for the full list of visual rules.

## Requirements

- Jellyfin 12.4 or newer
- For the six companion scripts only: the community File Transformation plugin and JavaScript Injector plugin (4.2+)

## Install

CSS alone changes the look of Jellyfin, but it does not add the Home Spotlight banner, season tabs, or other interactive features. Follow Part 1 for CSS only, or complete both parts for the full setup shown in the screenshots.

### Part 1: Theme CSS (no plugins required)

1. In Jellyfin, open Dashboard, then General, then Custom CSS.
2. Paste this line:

```css
@import url('https://cdn.jsdelivr.net/gh/koltensaccount/refined-jellyfin@main/refined.css');
```

3. Click Save and reload your browser.

### Part 2: Add the six companion scripts (Spotlight banner and interactive features)

First, install two community plugins in Jellyfin so Jellyfin can load custom scripts:

1. Open Dashboard, then Plugins, then Catalog.
2. Install **File Transformation** and **JavaScript Injector**, then restart Jellyfin.

Next, load the six scripts using either method below:

#### Option A: One-line command on your server

SSH into the machine running Jellyfin (you can run this from any folder, not inside Docker). Replace `/path/to/jellyfin/config` with the folder on your server that contains Jellyfin's `config/` and `plugins/` directories (for example `~/jellyfin/config` for a Docker bind mount, or `/var/lib/jellyfin` on a native Linux install):

```sh
curl -fsSL https://raw.githubusercontent.com/koltensaccount/refined-jellyfin/main/install.sh | bash -s -- /path/to/jellyfin/config
```

This script writes `branding.xml` (with the `@import` line from Part 1), downloads all six files from `scripts/`, and writes `Jellyfin.Plugin.JavaScriptInjector.xml`.

Optional flags:

- `--override-css /path/to/custom.css` appends your own CSS (such as a custom server logo) below the `@import` line.
- `--login-disclaimer "Your message"` sets the login screen disclaimer text.
- `--ref <branch-or-tag>` pins the install to a specific Git ref instead of `main`.

Restart Jellyfin and reload your browser when it finishes.

#### Option B: Browser only (no SSH or terminal)

If you do not want to run a shell script, open Dashboard, then JS Injector in your browser. Create a new script entry for each `.js` file you want from the [`scripts/`](./scripts/) folder, paste its contents, enable it, click Save, and reload your browser.

## Related

- [koltensaccount/jellyfin-discover](https://github.com/koltensaccount/jellyfin-discover): Native Jellyfin plugin for a Seerr-backed Discover page, home screen Discover shelves, and Library Order positioning. Works independently of Refined.

## Credits and license

`refined.css` is derived from [AumGupta/abyss-jellyfin](https://github.com/AumGupta/abyss-jellyfin) under the MIT License. See [LICENSE](./LICENSE).
