# Antigravity Theme Studio (`v1.0.0`)

A fast, **cross-platform (Windows / macOS / Linux)** theme studio plugin for Antigravity.

- **Zero external dependencies:** Pure Node.js (`server.cjs` + `rotate.cjs` + single-file `ui.html`). No Python, no `ffmpeg`, no hardcoded user paths.
- **Universal discovery:** Scans `~/.gemini/config/plugins/` directly so **all** installed themes appear in one library.
- **In-process compilation (< 5 ms):** Atomic hashed SVG generation (`none` | `45° Rain` | `Snow` | `Dust`) and JSON-only `.history.json` rollback (max 10 snapshots).
- **Responsive 3-column studio UI:** Left theme library rail, center real-time Chat/Home Live Stage, right inspector with clear cues, visual thumbnail grids, client-side `<canvas>` resizing, multi-track audio mixer, and **`Reset` · `Rollback` · `Save As New` · `Save`**.

## Build & Install

```bash
cd studio
npm install
npm run build
node scripts/install.mjs
```
