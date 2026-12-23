---
name: theme-studio
description: Use when browsing, creating, customizing, exporting, or extending Antigravity themes with the installed Theme Studio plugin.
---

# Theme Studio Skill

**Antigravity Theme Studio (`v1.0.0`)** is already installed at `~/.gemini/config/plugins/theme-studio/` (override root with `ANTIGRAVITY_PLUGINS_DIR`). Do **not** rebuild it or scaffold theme plugins from scratch when it is available.

## Quick Rules

- **Open UI for user edits/uploads:** call `open_theme_studio`.
- **App-only tools:** the 9 `ts_*` MCP tools (`ts_get_theme`, `ts_create_theme`, `ts_save_theme`, `ts_save_as_new`, `ts_rollback`, `ts_upload_asset`, `ts_delete_asset`, `ts_get_asset`, `ts_export_theme`) have `visibility: ["app"]` and are invoked by the Theme Studio iframe.
- **Direct edits:** when editing a theme on disk, update `<plugin>/themes/<id>.json` and `<plugin>/.studio.json` using cross-platform paths—never hardcode a user home directory.
- **Respect platform limits:** users must select the theme in **Settings → Appearance → Preset** (or **Apply**). Never promise programmatic preset switching, host keybindings, or overriding the Home `"Hello, <user>"` pill. Never use reserved built-in preset labels (`Default`, `Tokyo Night`, `Dracula`, `Nord`, etc.).

## Paths & Limits

- Plugins root: `~/.gemini/config/plugins/` (`%USERPROFILE%\.gemini\config\plugins\` on Windows)
- Backgrounds (`assets/gallery/`): `.png`, `.jpg`, `.jpeg`, `.webp` (`<= 4 MiB`; 960px JPEG thumb in `.thumbs/`)
- Mascots (`assets/mascots/`): `.png`, `.webp` (`<= 4 MiB`)
- Audio (`assets/audio/`): `.mp3`, `.ogg`, `.wav`, `.m4a`, `.flac` (`<= 12 MiB`)
- Compiled SVGs (`assets/ts-*.svg`): `<= 512 KiB`, valid UTF-8 XML
- Default export dir: `~/themes/exports/<plugin>/`

## Full Reference

Read `AGENT_GUIDE.md` in the plugin root (or source repo) for exact `.studio.json` and `themes/<id>.json` schemas, MCP tool inventory, extension snippets (adding new SVG overlay effects or starter templates), and known limitations.
