---
name: theme-studio
description: Use when browsing, creating, customizing, exporting, or extending Antigravity themes with the installed Theme Studio plugin.
---

# Theme Studio Skill

**Antigravity Theme Studio (`v1.0.0`)** is already installed at `~/.gemini/config/plugins/theme-studio/` (override root with `ANTIGRAVITY_PLUGINS_DIR`). Do **not** rebuild it or scaffold theme plugins from scratch when it is available.

## Quick Rules

- **Open UI for user edits/uploads:** call `open_theme_studio`.
- **Direct agent backend:** all 11 `ts_*` MCP tools (`ts_get_theme`, `ts_create_theme`, `ts_save_theme`, `ts_save_as_new`, `ts_rollback`, `ts_upload_asset`, `ts_delete_asset`, `ts_get_asset`, `ts_export_theme`, `ts_validate_contrast`, `ts_delete_theme`) have `visibility: ["model", "app"]`. `ts_upload_asset` accepts local `filePath` or `base64`.
- **Headless thumbnail caveat:** without `thumbBase64`, images `>= 340 KB` trigger a warning and skip embedding in Chat SVGs.
- **Per-variant settings:** stored in `.studio.<slug>.json` (falling back to `.studio.json`).
- **Home Banner (Experimental):** leave `homeBannerText: ""` unless requested. Antigravity does not allow replacing or hiding its built-in `"Hello, <name>"` Home pill.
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
