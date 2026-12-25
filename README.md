# Antigravity Theme Studio

A lightweight, cross-platform (**Windows / macOS / Linux**) MCP App plugin for browsing, live-previewing, editing, creating, rolling back, and exporting **any** Antigravity theme installed on your machine. Pure Node.js—zero Python, `ffmpeg`, or platform-specific dependencies.

> **For AI Agents:** Read [`AGENT_GUIDE.md`](./AGENT_GUIDE.md) before modifying themes or extending Theme Studio. When installed, the bundled `theme-studio` skill (`skills/theme-studio/SKILL.md`) automatically gives agents the schema, paths, and limits so they never rebuild from scratch.

---

## Example Output

Themes created and exported with Theme Studio (full collection of packs & standalone themes: **[happy-joyboy/antigravity-themes](https://github.com/happy-joyboy/antigravity-themes)**):

### Rain98 · Midnight Shibuya
![Rain98 · Midnight Shibuya](./docs/previews/rain98-midnight-shibuya.jpg)

### Mob ???% · Psychic Violet
![Mob ???% · Psychic Violet](./docs/previews/mob-psychic-violet.jpg)

---

## What It Can & Cannot Do

| Capability | Status | Notes |
| --- | --- | --- |
| Browse & edit **any** installed theme | Yes | Discovers every theme plugin in `~/.gemini/config/plugins/` (or `ANTIGRAVITY_PLUGINS_DIR`). |
| Live-preview Chat & Home views | Yes | Updates colors, WCAG AA contrast badges, overlays, backdrop, and mascot in real time. |
| Create standalone themes or pack variants | Yes | Start from **Midnight**, **Ember**, **Paper**, **Noir**, or copy the active theme. |
| Upload backgrounds, mascots & audio | Yes | Stored inside the target theme plugin under `assets/`. |
| Roll back edits (`Reset` / `Rollback`) | Yes | Keeps the last **10** JSON snapshots in `.history.json` (plus in-session `Reset`). |
| Export a clean shareable plugin folder | Yes | Copies to `~/themes/exports/<plugin>/` without internal studio/history files. |
| Switch the active Antigravity preset | No | Platform limit: select the theme in **Settings → Appearance → Preset** (or plugin **Apply**). |
| Force instant wallpaper cache reload | Partial | Antigravity may cache SVG wallpapers; switch to **Default** and back (or restart) if unchanged. |
| Inject CSS/JS into Antigravity chrome | No | Cannot replace the Home `"Hello, <user>"` pill, add custom sidebar widgets, or bind global keys. |
| Reuse built-in preset names | No | Reserved names (`Default`, `Tokyo Night`, `Dracula`, `Nord`, etc.) are rejected to prevent collisions. |

---

## How It Works

```mermaid
flowchart LR
  U["User or AI Agent"] --> S["Theme Studio (UI / MCP)"]
  S -->|"Reads & compiles"| P["~/.gemini/config/plugins/<theme>/"]
  P -->|"Generates hashed SVGs"| A["assets/ts-*.svg"]
  P -->|"Antigravity Appearance"| AG["Chat & Home Theme"]
```

On save, Theme Studio writes lightweight hashed SVGs atomically before updating `themes/<id>.json`, keeping live edits clean and avoiding `plugin.json` churn.

---

## Quick Install

Requires **Node.js 18+**.

```bash
cd studio
npm install
npm run build
node scripts/install.mjs
```

- **Override plugins directory (optional):** set `ANTIGRAVITY_PLUGINS_DIR` before running `install.mjs` or starting Antigravity.
- **Open it:** invoke `Theme Studio` from the sidebar/global menu or ask an agent to run `open_theme_studio`.

---

## Where Everything Lives

| Purpose | Path |
| --- | --- |
| Installed plugins root (Linux / macOS) | `~/.gemini/config/plugins/` |
| Installed plugins root (Windows) | `%USERPROFILE%\.gemini\config\plugins\` |
| Theme variant JSON(s) | `<plugin>/themes/<id>.json` |
| Theme Studio settings | `<plugin>/.studio.json` |
| Rollback snapshots (max 10, JSON-only) | `<plugin>/.history.json` |
| Uploaded backgrounds | `<plugin>/assets/gallery/` |
| Auto-generated chat thumbnails | `<plugin>/assets/gallery/.thumbs/` |
| Uploaded mascots | `<plugin>/assets/mascots/` |
| Uploaded audio tracks | `<plugin>/assets/audio/` |
| Compiled wallpaper/overlay SVGs | `<plugin>/assets/ts-<slug>-{chat,home,mascot}-<hash8>.svg` |
| Default clean export folder | `~/themes/exports/<plugin>/` |

---

## Supported Formats & Limits

| Asset Type | Folder | Extensions | Max Size | Behavior |
| --- | --- | --- | --- | --- |
| Background | `assets/gallery/` | `.png`, `.jpg`, `.jpeg`, `.webp` | `4 MiB` | Client creates a 960px JPEG thumbnail in `.thumbs/`; chat backdrops `< 340 KB` embed directly into the chat SVG. |
| Mascot | `assets/mascots/` | `.png`, `.webp` | `4 MiB` | Rendered crisp & plain (`image-rendering: pixelated`) with no glow or text labels. |
| Audio | `assets/audio/` | `.mp3`, `.ogg`, `.wav`, `.m4a`, `.flac` | `12 MiB` | Listed & playable in Theme Studio's **Audio** tab alongside the built-in rain synth. |
| Compiled SVG | `assets/ts-*.svg` | `.svg` | `512 KiB` | Valid UTF-8 XML, no `<!DOCTYPE>`, honors `prefers-reduced-motion`. |

---

## UI Controls at a Glance

- **Top bar:** `Themes ▾` (narrow screens), `+ New Theme` (drawer with **Standalone** / **Add to Current Pack** and starter templates `Midnight`, `Ember`, `Paper`, `Noir`), `Export`, and live status pill.
- **Colors tab:** Dark/Light toggle, palette color pickers, and live **WCAG AA contrast badges** (Body, Card, Button, Code, Link).
- **Backdrop tab:** Animated overlay (`None`, `Rain`, `Snow`, `Dust`), speed, density, opacity, CRT scanlines, Chat backdrop (`Image` / `Solid`), Home screen (`Image` / `ASCII` / `None`), **Home Banner (Experimental)** — optional wallpaper label (leave empty to hide; Antigravity does not allow replacing its built-in `"Hello"` pill), gallery uploader, source toggle (`Default` / `Gallery`), and `Round-Robin New Chat`.
- **Mascot tab:** PNG/WebP uploader, enable toggle, edge (`Left` / `Right`), horizontal (`X`), height (`Y`), and `Scale` sliders.
- **Audio tab:** Built-in Rain Synth volume/play toggle plus uploaded audio tracks.
- **Two entrypoints:**
  - **Theme Quick Panel (Side Panel):** compact customizer for the currently running theme (auto-matched from Antigravity's `hostContext` background color + mode, `AUTO ON` by default with `450ms` debounce).
  - **Theme Studio (Full Window):** full 3-column studio with library, live stage, `+ New`, packs, and `Export`.
- **Action bar:**
  - `AUTO ON / OFF` — optional `450ms` debounced auto-save/compile so you don't have to keep clicking `Save`.
  - `Reset` — discards unsaved UI edits and reloads the last saved state.
  - `Rollback (N)` — restores the previous JSON snapshot from `.history.json` (including removing newly created `.studio.<slug>.json` files and preserving external theme SVGs). *Note: Rollback is JSON-only—it does not undo binary asset uploads/deletes.*
  - `Save As New` — clones current edits (colors, syntax, studio settings, wallpapers, gallery, mascots, audio) into a new standalone theme or pack variant.
  - `Save` — snapshots current state, writes JSON + `.studio.<slug>.json`, and compiles fresh SVGs.

---

## Customization & Documentation

Want to add a new animated overlay effect, add a starter template, or let an AI agent edit themes accurately? See **[`AGENT_GUIDE.md`](./AGENT_GUIDE.md)** for file contracts, schemas, MCP tool inventory, extension snippets, and known limitations.
