# Theme Studio — Agent & Extension Guide

Practical contract for AI agents and power users working with **Antigravity Theme Studio (`v1.0.0`)**. Keep changes minimal, cross-platform (`~/.gemini/config/plugins/` or `ANTIGRAVITY_PLUGINS_DIR`), and compatible with the installed plugin layout.

---

## 1. Agent Operating Rules

- **Do not rebuild Theme Studio or hand-roll boilerplate** when this plugin is already installed.
- **UI & Headless Backend:** All `ts_*` MCP tools use `visibility: ["model", "app"]`, so AI agents can call them directly as a backend (no GUI required) *or* call `open_theme_studio` for interactive editing. You can also edit `<plugin>/themes/<id>.json` and `<plugin>/.studio.<slug>.json` on disk (never hardcode user home paths like `/home/<user>`).
- **Respect Antigravity platform boundaries:**
  - Never promise to switch the active Appearance preset programmatically (the user must click **Apply** or choose it in **Settings → Appearance → Preset**).
  - Never attempt host DOM/CSS/JS injection, global keybinding hooks, or replacing the Home `"Hello, <user>"` pill.
  - Avoid reserved built-in labels (`Default`, `Catppuccin`, `Everforest`, `Gruvbox Material`, `Default Light`, `Legacy Light`, `One Light`, `Solarized Light`, `Default Dark`, `Legacy Dark`, `Dracula`, `Monokai`, `Nord`, `One Dark Pro`, `Solarized Dark`, `Tokyo Night`, `Vesper`).

---

## 2. Theme Plugin Layout & File Contract

```text
~/.gemini/config/plugins/<plugin>/
├── plugin.json                    # Plugin manifest (edit carefully; do not churn on live edits)
├── themes/
│   └── <id>.json                  # Theme colors, mode, syntax & wallpaper paths [editable]
├── .studio.<slug>.json            # Per-variant Theme Studio settings (falls back to .studio.json) [editable]
├── .history.json                  # Ring buffer of last 10 JSON snapshots      [studio-managed]
└── assets/
    ├── gallery/                   # Uploaded background images (.png/.jpg/.jpeg/.webp, <= 4 MiB)
    │   └── .thumbs/               # Auto-generated 960px JPEG chat thumbnails  [studio-managed]
    ├── mascots/                   # Uploaded mascot sprites (.png/.webp, <= 4 MiB)
    ├── audio/                     # Uploaded audio tracks (<= 12 MiB)
    └── ts-<slug>-{chat,home,mascot}-<hash8>.svg   # Compiled SVGs (<= 512 KiB) [generated]
```

**Default export path:** `~/themes/exports/<plugin>/` (strips `.history.json`, `.studio.json`, `.thumbs/`, and `*.tmp`; skips symlinks).

---

## 3. Schemas

### `.studio.json` (`StudioSettings` in `studio/src/compiler.ts`)

| Key | Type | Default | What it controls |
| --- | --- | --- | --- |
| `effectOverlay` | `'none' \| 'rain45' \| 'snow' \| 'dust'` | `'none'` | Animated SVG overlay behind chat/home text. |
| `rainSpeed` | `'slow' \| 'medium' \| 'fast'` | `'medium'` | Animation duration tier for all active overlays. |
| `rainDensity` | `'light' \| 'medium' \| 'heavy'` | `'medium'` | Glyph count per `800×800` SVG tile layer. |
| `rainOpacity` | `number` (`0.15`–`0.85`) | `0.45` | Overlay layer opacity (`+0.15` capped at `0.9` on Home). |
| `crtScanlines` | `boolean` | `false` | Adds subtle 4px horizontal scanline pattern. |
| `chatBackdrop` | `'image' \| 'none'` | `'image'` | Embeds backdrop thumbnail into chat SVG when `< 340 KB`. |
| `homeWallpaper` | `'image' \| 'ascii' \| 'none'` | `'image'` | Home screen wallpaper style. |
| `homeOpacity` | `number` | `0.88` | Saved home opacity setting. |
| `homeBannerText` | `string` | `''` | **Experimental** optional label centered at top of Home SVG wallpaper (leave `''` to disable; Antigravity does not allow replacing its built-in `"Hello"` pill). |
| `backgroundMode` | `'default' \| 'gallery'` | `'default'` | Use theme's default wallpaper or cycle `assets/gallery/`. |
| `galleryIndex` | `number` | `0` | Active index in sorted `assets/gallery/` list. |
| `roundRobin` | `boolean` | `false` | Advances `galleryIndex` on `SessionStart` via `rotate.cjs`. |
| `mascotEnabled` | `boolean` | `false` | Generates & attaches corner mascot SVG overlay. |
| `mascotFile` | `string` | `''` | Filename inside `assets/mascots/`. |
| `mascotPosition` | `'left' \| 'right'` | `'right'` | Anchor edge for the mascot sprite. |
| `mascotOffsetX` | `number` | `24` | Horizontal offset in px from the chosen edge. |
| `mascotOffsetY` | `number` | `160` | Vertical offset in px from the bottom edge. |
| `mascotScale` | `number` | `1.0` | Sprite scale factor (`0.5`–`1.5`). |

### `themes/<id>.json` (minimal shape)

```json
{
  "id": "kyoto-dusk",
  "label": "Kyoto Dusk",
  "mode": "dark",
  "seeds": {
    "background": "#0b1020",
    "foreground": "#e2e8f0",
    "primary": "#60a5fa",
    "primaryForeground": "#07101e",
    "codeForeground": "#93c5fd",
    "sidebar": "#070b17",
    "card": "#111933",
    "link": "#7dd3fc"
  },
  "syntax": { "comment": "#7c93b8", "keyword": "#a78bfa", "string": "#6ee7b7" }
}
```

Compiled wallpaper references are written under `wallpapers.chat.src`, `wallpapers.home.src`, and (when enabled) `wallpapers.mascot.src`.

---

## 4. MCP Tools & Hook Inventory (`studio/src/server.ts`)

| Tool / Hook | Visibility | Purpose |
| --- | --- | --- |
| `open_theme_studio` | Public (`global`) | Opens the full 3-column Theme Studio window (`viewMode: "studio"`). |
| `open_theme_quick_panel` | Public (`aux_pane`) | Opens the compact Side Panel Quick Customizer (`viewMode: "quick"`, auto-matches running theme via `hostContext`, `AUTO ON` default). |
| `ts_get_theme` | `model`, `app` | Reads full state, contrast ratios, assets, and history count. |
| `ts_create_theme` | `model`, `app` | Creates a standalone theme plugin or adds a variant to an existing pack. |
| `ts_save_theme` | `model`, `app` | Snapshots `.history.json`, saves JSON + `.studio.<slug>.json`, compiles SVGs, returns `warnings`. |
| `ts_save_as_new` | `model`, `app` | Clones current edits into a new theme (rejects reserved labels). |
| `ts_rollback` | `model`, `app` | Restores the latest snapshot from `.history.json` and recompiles. |
| `ts_upload_asset` | `model`, `app` | Validates & saves background/mascot/audio from `base64` **or** local `filePath` (+ optional `thumbBase64`), returns `warnings`. |
| `ts_delete_asset` | `model`, `app` | Deletes asset (+ thumbnail), updates `.studio.<slug>.json`, recompiles. |
| `ts_get_asset` | `model`, `app` | Returns base64 `data:` URI for live preview and audio playback. |
| `ts_export_theme` | `model`, `app` | Exports a clean plugin copy (blocks exporting inside source plugin dir). |
| `ts_validate_contrast` | `model`, `app` | Checks WCAG AA contrast ratios *before* saving (`pass: boolean`). |
| `ts_delete_theme` | `model`, `app` | Deletes a theme variant (and removes the plugin directory if empty). |
| `hooks.json` → `node ./studio/rotate.cjs` | `SessionStart` | Advances `galleryIndex` when `roundRobin: true`. |

---

## 5. Malleability & Extending Theme Studio

**Is it easy to customize?** Yes. The codebase is intentionally small and decoupled (`studio/src/compiler.ts` ~700 lines, `studio/src/server.ts` ~430 lines, `studio/src/ui.ts` ~530 lines, zero runtime frameworks).

### Add a New Animated Overlay Effect (3 touchpoints)

1. **`studio/src/compiler.ts`** — extend `StudioSettings['effectOverlay']` and add a branch in `buildEffectSvg()`:

```ts
// In StudioSettings:
effectOverlay: 'none' | 'rain45' | 'snow' | 'dust' | 'petals';

// In buildEffectSvg():
} else if (studio.effectOverlay === 'petals') {
  const fg = buildTile('tFg', 2301, cFg, ['✿', '·'], link, 14, 0.35, 0.75);
  defsExtra = fg.def;
  keyframes = '@keyframes drift{from{transform:translate(0,0)}to{transform:translate(-260px,800px)}}';
  layers = `<g opacity="${op.toFixed(2)}"><g class="fx fx-fg">${fg.uses}</g></g>`;
}
```

2. **`studio/src/ui.html`** — add one segmented button inside `#effectSeg`:

```html
<button data-val="petals">Petals</button>
```

3. **`studio/src/ui.ts`** — handle the preview keyframes in `renderFx()`.

### Add a New Starter Template (1 touchpoint)

Add an entry to `STARTER_TEMPLATES` in `studio/src/compiler.ts` with `label`, `desc`, `mode` (`'dark' | 'light'`), `seeds`, and `syntax`. The **New Theme** drawer renders cards dynamically from `STARTER_TEMPLATES`.

### Rebuild & Reinstall

```bash
cd studio
npm run build
node scripts/install.mjs
```

---

## 6. Known Limitations & Areas for Improvement

### Platform Limits (Antigravity Host)
- Cannot switch the active Appearance preset programmatically.
- Cached SVG wallpapers may require toggling preset (`Default` → theme) or restarting Antigravity.
- No DOM/CSS/JS injection into host chrome (no custom keybindings, no greeting pill override).
- Hard `512 KiB` SVG ceiling per generated wallpaper.

### Future Improvement Areas
- **Rollback cleanup:** `rollbackSnapshot()` restores all JSON files in the snapshot, but does not delete brand-new variant `.json` files created after that snapshot.
- **Syntax token UI:** `syntax` colors are preserved and copied from starters, but not yet exposed as individual color pickers in the **Colors** tab.
- **Persistent audio:** Uploaded audio plays inside the Theme Studio pane, not as a host-wide background service across closed panes.
- **Auto-compression:** Chat backdrops are thumbnailed client-side (`960px` JPEG), while raw oversized gallery images (`> 4 MiB`) are rejected rather than auto-resized before upload.
