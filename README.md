# Antigravity Theme Studio

A general-purpose **Theme Studio** plugin for Antigravity — build, customize, preview, and export theme packs from the sidebar or side pane using MCP Apps, lifecycle hooks, and live atomic SVG/JSON compilation.

## Features
- **Pack Discovery & New Theme Wizard:** Automatically discovers packs under `~/themes/<slug>/` (including `rain98`) and creates new packs from 4 starter templates (`midnight`, `ember`, `paper`, `noir`).
- **Live Palette & Syntax Editor:** Color pickers for Antigravity `seeds` with live **WCAG AA contrast badges** and mini chat preview.
- **Backgrounds & Effects:** Lightweight `800×800` `<defs>`/`<use>` animated SVG overlays (`45° Rain`, `Snow`, `Dust`, or `None`), CRT scanlines, **Upload Background** file picker, gallery management, and per-pack **Round-Robin on New Chat** via `SessionStart` hook.
- **Mascot Uploader & Direct Placement:** Upload transparent `.png`/`.webp` sprites and place them precisely with `Left`/`Right`, `X`, `Y`, and `Scale` sliders.
- **Multi-Track Ambient Audio Mixer:** Upload `.mp3`/`.ogg`/`.wav` tracks straight from the UI and mix multiple tracks simultaneously alongside built-in adaptive rain + optional CRT hum.
- **1-Click Export:** Compiles any pack into a clean, self-contained Antigravity theme plugin folder with validated SVGs, `plugin.json`, and regular files only.
