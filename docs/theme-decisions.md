# Jellyfin theme decisions

These 20 choices supersede the proposals in the [original audit](theme-audit.md). They are implemented in [assets/theme-standard.css](../assets/theme-standard.css) and applied to the live Jellyfin server.

## Shape reference

| Element | Corner radius |
|---|---:|
| Posters, wide artwork and seek previews | 6px |
| Fields, dropdowns and interior menu highlights | 8px |
| Standalone icon highlights | 10px |
| Text buttons, including Play and Resume | 12px |
| Floating menus | 20px |

The first and last menu rows follow the enclosing curve. A 20px menu with a 1px border and 4px padding leaves 15px for those outer corners.

## Preview choices

1. **Poster hover, A.** Keep a continuous 2px rounded outline around the artwork while the pointer moves across the card and its controls. Grow the artwork by 10% on hover. Keep the title and year in place.
2. **Standalone icons, B.** Use a rounded-square highlight with 10px corners and no border on hover. Keep the icon clear at rest.
3. **Poster Play button, B.** Enlarge Play by 10% on hover. Skip both hover animations when reduced motion is on.
4. **Watch progress, A.** Keep the progress bar visible on hover. Place the controls above it.
5. **Poster captions, A.** Align the title and year with the left edge of the artwork at rest. Keep both lines in place on hover.
6. **Poster corners, B.** Use 6px corners for the artwork, placeholder, hover outline and exposed bottom corners of the progress overlay.
7. **Poster spacing, B.** Leave 24px between posters at rest.
8. **Wide cards, A.** Grow Continue Watching artwork by the same 10% as portrait posters.
9. **Progress bar, A.** Keep the rounded bar inset 10px from the sides and 8px above the bottom edge.
10. **Standard text buttons, A.** Use 12px corners for actions such as Sign In, Save and Cancel.
11. **Play and Resume, A.** Use the same 12px corners as other text buttons on the home banner and detail pages.
12. **Text fields and dropdowns, B.** Use 8px corners for both, with matching height and text alignment.
13. **Menu highlights, A.** Keep a 4px gap inside the menu border. Subtract the border and gap from the outer radius for the exposed corners of the first and last rows. Use 8px for the other corners.
14. **Selected menu rows, B.** Use a subtle tint and checkmark. Leave 4px between adjacent highlights to match the outer gap.
15. **Library tabs, B.** Underline the active tab to match the main navigation. Remove the pill around the tab group.
16. **Keyboard and TV focus, A.** Use one 3px ring flush against the artwork. Follow its 6px corners.
17. **Seek previews, B.** Match poster artwork with 6px corners on the preview frame and thumbnail.
18. **Floating menus, A.** Keep 20px outer corners. With a 1px border and 4px padding, use 15px on the exposed corners of the first and last highlights.
19. **Floating menus and dialogs, B.** Use the opaque theme tint without backdrop blur. Keep this choice scoped to menus and dialogs.
20. **Floating menu shadow, B.** Use one light shadow, `0 4px 14px rgba(0, 0, 0, 0.28)`. Keep the thin border and remove the inset highlight.

## Item Detail Page choices

21. **Detail hero layout, A / A3 (Deep Showcase Hero).** Full-bleed crisp hero artwork fading seamlessly into the `#101014` page canvas, with no floating side poster/thumbnail box. Logo, title, and metadata anchor bottom-left; Play/Resume and action icons anchor bottom-right. Hide duplicate plain-text show titles under clearlogos.
22. **Episode hero artwork, A.** Use each episode's own 16:9 still as the full-bleed hero; movies and shows use their widescreen fanart backdrop.
23. **Below-hero layout & tracks, 4B → 4A (2-Column Balanced + Borderless Specs).** Synopsis and inline credits sit in the left column; Video, Audio, and Subtitles sit in the right column as borderless key-value rows that highlight (`8px`) only on hover/focus. On Series pages without track selectors, credits occupy the right rail.
24. **Hero action icons, A.** Keep secondary action icons clear at rest with a subtle drop shadow over the hero, highlighting with the `10px` rounded-square background on hover.
25. **Hero height, A (Tall Showcase).** Size the hero window to ~55% viewport height (`clamp(410px, 58vh, 580px)`), leaving room for the scene above while `More from Season` / `Next Up` peeks at the bottom edge.
