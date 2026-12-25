import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const RESERVED_LABELS = new Set([
  'default', 'catppuccin', 'everforest', 'gruvbox material',
  'default light', 'legacy light', 'one light', 'solarized light',
  'default dark', 'legacy dark', 'dracula', 'monokai', 'nord',
  'one dark pro', 'solarized dark', 'tokyo night', 'vesper',
]);

export const IMG_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
export const MASCOT_EXTS = new Set(['.png', '.webp']);
export const AUDIO_EXTS = new Set(['.mp3', '.ogg', '.wav', '.m4a', '.flac']);
export const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
};

export type StudioSettings = {
  effectOverlay: 'none' | 'rain45' | 'snow' | 'dust';
  rainSpeed: 'slow' | 'medium' | 'fast';
  rainDensity: 'light' | 'medium' | 'heavy';
  rainOpacity: number;
  crtScanlines: boolean;
  chatBackdrop: 'image' | 'none';
  homeWallpaper: 'image' | 'ascii' | 'none';
  homeOpacity: number;
  homeBannerText: string;
  backgroundMode: 'default' | 'gallery';
  galleryIndex: number;
  roundRobin: boolean;
  mascotEnabled: boolean;
  mascotFile: string;
  mascotPosition: 'left' | 'right';
  mascotOffsetX: number;
  mascotOffsetY: number;
  mascotScale: number;
};

export const DEFAULT_STUDIO: StudioSettings = {
  effectOverlay: 'none',
  rainSpeed: 'medium',
  rainDensity: 'medium',
  rainOpacity: 0.45,
  crtScanlines: false,
  chatBackdrop: 'image',
  homeWallpaper: 'image',
  homeOpacity: 0.88,
  homeBannerText: '',
  backgroundMode: 'default',
  galleryIndex: 0,
  roundRobin: false,
  mascotEnabled: false,
  mascotFile: '',
  mascotPosition: 'right',
  mascotOffsetX: 24,
  mascotOffsetY: 160,
  mascotScale: 1.0,
};

export const STARTER_TEMPLATES: Record<string, { label: string; desc: string; mode: 'dark' | 'light'; seeds: Record<string, string>; syntax: Record<string, string> }> = {
  midnight: {
    label: 'Midnight',
    desc: 'Cool deep navy & cyan',
    mode: 'dark',
    seeds: {
      background: '#0b1020', foreground: '#e2e8f0', primary: '#60a5fa',
      primaryForeground: '#07101e', codeForeground: '#93c5fd', sidebar: '#070b17',
      card: '#111933', homeGlow: '#60a5fa33', border: '#60a5fa24', cardBorder: '#60a5fa30',
      link: '#7dd3fc', success: '#4ade80', warning: '#fbbf24', error: '#fb7185',
    },
    syntax: {
      comment: '#7c93b8', punctuation: '#94a3b8', property: '#93c5fd', deleted: '#fb7185',
      inserted: '#4ade80', tag: '#60a5fa', constant: '#c084fc', number: '#fbbf24',
      string: '#6ee7b7', attrName: '#93c5fd', builtin: '#38bdf8', operator: '#94a3b8',
      variable: '#e2e8f0', attrValue: '#6ee7b7', keyword: '#a78bfa', function: '#7dd3fc',
      className: '#fde68a', regex: '#f472b6',
    },
  },
  ember: {
    label: 'Ember',
    desc: 'Warm charcoal & crimson',
    mode: 'dark',
    seeds: {
      background: '#140c0d', foreground: '#f5ebe0', primary: '#ef5b5b',
      primaryForeground: '#1a0909', codeForeground: '#fbbf24', sidebar: '#0e0809',
      card: '#1f1214', homeGlow: '#ef5b5b33', border: '#ef5b5b26', cardBorder: '#fbbf2430',
      link: '#fca5a5', success: '#86efac', warning: '#fbbf24', error: '#fb7185',
    },
    syntax: {
      comment: '#a88488', punctuation: '#c9adb1', property: '#fca5a5', deleted: '#fb7185',
      inserted: '#86efac', tag: '#ef5b5b', constant: '#e879f9', number: '#fbbf24',
      string: '#a7f3d0', attrName: '#fdba74', builtin: '#f97316', operator: '#d6b4bc',
      variable: '#f5ebe0', attrValue: '#a7f3d0', keyword: '#f472b6', function: '#fbbf24',
      className: '#fde68a', regex: '#fb7185',
    },
  },
  paper: {
    label: 'Paper',
    desc: 'Soft daylight & jade',
    mode: 'light',
    seeds: {
      background: '#f2f0ea', foreground: '#1f2421', primary: '#0f766e',
      primaryForeground: '#f5faf9', codeForeground: '#0d635c', sidebar: '#e7e4dc',
      card: '#faf9f5', homeGlow: '#0f766e22', border: '#1f24211f', cardBorder: '#0f766e2b',
      link: '#0f766e', success: '#15803d', warning: '#b45309', error: '#be123c',
    },
    syntax: {
      comment: '#5b655f', punctuation: '#475569', property: '#0f766e', deleted: '#be123c',
      inserted: '#15803d', tag: '#0369a1', constant: '#7c3aed', number: '#b45309',
      string: '#047857', attrName: '#0e7490', builtin: '#0d9488', operator: '#334155',
      variable: '#1f2421', attrValue: '#047857', keyword: '#9f1239', function: '#0369a1',
      className: '#92400e', regex: '#a21caf',
    },
  },
  noir: {
    label: 'Noir',
    desc: 'Minimal monochrome dark',
    mode: 'dark',
    seeds: {
      background: '#0d0d0f', foreground: '#ececef', primary: '#a1a1aa',
      primaryForeground: '#09090b', codeForeground: '#e4e4e7', sidebar: '#09090b',
      card: '#16161a', homeGlow: '#ffffff14', border: '#ffffff18', cardBorder: '#ffffff24',
      link: '#d4d4d8', success: '#4ade80', warning: '#fbbf24', error: '#f87171',
    },
    syntax: {
      comment: '#7e7e8a', punctuation: '#a1a1aa', property: '#e4e4e7', deleted: '#f87171',
      inserted: '#4ade80', tag: '#d4d4d8', constant: '#c084fc', number: '#fbbf24',
      string: '#86efac', attrName: '#cbd5e1', builtin: '#a1a1aa', operator: '#94a3b8',
      variable: '#f4f4f5', attrValue: '#86efac', keyword: '#c4b5fd', function: '#f4f4f5',
      className: '#fde68a', regex: '#f472b6',
    },
  },
};

export function getPluginsDir(): string {
  return process.env.ANTIGRAVITY_PLUGINS_DIR || path.join(os.homedir(), '.gemini', 'config', 'plugins');
}

export function slugify(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

export function safeSegment(name: string): string {
  const base = path.basename(name);
  return base.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+/, '') || 'file';
}

export function parseJsonc(raw: string): any {
  // Strip block comments, line comments (outside strings), and trailing commas
  let out = '';
  let inStr = false;
  let esc = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const next = raw[i + 1];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; out += ch; continue; }
    if (ch === '/' && next === '/') {
      while (i < raw.length && raw[i] !== '\n') i++;
      out += '\n';
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) i++;
      i++;
      continue;
    }
    out += ch;
  }
  out = out.replace(/,\s*([}\]])/g, '$1');
  return JSON.parse(out);
}

export function atomicWrite(filePath: string, content: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, content, 'utf-8');
  fs.renameSync(tmp, filePath);
}

function hexToRgb(h: string): [number, number, number] {
  let s = (h || '#000000').replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  s = s.slice(0, 6);
  return [parseInt(s.slice(0, 2), 16) || 0, parseInt(s.slice(2, 4), 16) || 0, parseInt(s.slice(4, 6), 16) || 0];
}

function relLum(h: string): number {
  const [r, g, b] = hexToRgb(h).map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(c1: string, c2: string): number {
  const l1 = relLum(c1);
  const l2 = relLum(c2);
  return Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
}

export function computeContrast(theme: any) {
  const s = theme.seeds || {};
  const syn = theme.syntax || {};
  const bg = s.background || '#000000';
  const card = s.card || bg;
  return {
    bodyBg: contrastRatio(s.foreground || '#fff', bg),
    bodyCard: contrastRatio(s.foreground || '#fff', card),
    primaryBtn: contrastRatio(s.primaryForeground || '#000', s.primary || '#fff'),
    codeBg: contrastRatio(s.codeForeground || '#fff', bg),
    linkBg: contrastRatio(s.link || '#fff', bg),
    commentBg: contrastRatio(syn.comment || s.foreground || '#fff', bg),
  };
}

export function safePluginPath(pluginDir: string): string | null {
  const clean = path.basename(pluginDir);
  if (clean !== pluginDir || clean.startsWith('.') || clean === 'theme-studio') return null;
  const full = path.join(getPluginsDir(), clean);
  if (!fs.existsSync(full) || !fs.statSync(full).isDirectory()) return null;
  return full;
}

function listDirFiles(dir: string, exts: Set<string>): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => exts.has(path.extname(f).toLowerCase())).sort();
}

export type ThemeSummary = {
  pluginDir: string;
  pluginName: string;
  themeId: string;
  themeFile: string;
  label: string;
  mode: 'dark' | 'light';
  swatch: [string, string, string, string];
  isPack: boolean;
};

export function listAllThemes(): ThemeSummary[] {
  const root = getPluginsDir();
  if (!fs.existsSync(root)) return [];
  const results: ThemeSummary[] = [];

  for (const dirName of fs.readdirSync(root).sort()) {
    if (dirName.startsWith('.') || dirName === 'theme-studio') continue;
    const pDir = path.join(root, dirName);
    const themesDir = path.join(pDir, 'themes');
    if (!fs.existsSync(themesDir) || !fs.statSync(themesDir).isDirectory()) continue;

    let pluginName = dirName;
    const manifestPath = path.join(pDir, 'plugin.json');
    if (fs.existsSync(manifestPath)) {
      try {
        const m = parseJsonc(fs.readFileSync(manifestPath, 'utf-8'));
        pluginName = m.displayName || m.name || dirName;
      } catch {}
    }

    const files = fs.readdirSync(themesDir).filter((f) => f.endsWith('.json')).sort();
    const isPack = files.length > 1;
    for (const file of files) {
      try {
        const data = parseJsonc(fs.readFileSync(path.join(themesDir, file), 'utf-8'));
        const id = String(data.id || path.basename(file, '.json'));
        const s = data.seeds || {};
        results.push({
          pluginDir: dirName,
          pluginName,
          themeId: id,
          themeFile: file,
          label: String(data.label || id),
          mode: String(data.mode || 'dark').toLowerCase() === 'light' ? 'light' : 'dark',
          swatch: [
            s.background || '#0b1020',
            s.primary || '#60a5fa',
            s.foreground || '#e2e8f0',
            s.card || '#111933',
          ],
          isPack,
        });
      } catch {}
    }
  }
  return results;
}

export function findThemeFile(pluginPath: string, themeId: string): { file: string; fullPath: string; data: any } | null {
  const themesDir = path.join(pluginPath, 'themes');
  if (!fs.existsSync(themesDir)) return null;
  for (const file of fs.readdirSync(themesDir).filter((f) => f.endsWith('.json')).sort()) {
    const fullPath = path.join(themesDir, file);
    try {
      const data = parseJsonc(fs.readFileSync(fullPath, 'utf-8'));
      const id = String(data.id || path.basename(file, '.json'));
      if (id === themeId || path.basename(file, '.json') === themeId) {
        return { file, fullPath, data };
      }
    } catch {}
  }
  return null;
}

function studioFilePath(pluginPath: string, themeId?: string): string {
  if (themeId) {
    const slug = safeSegment(themeId);
    if (slug) return path.join(pluginPath, `.studio.${slug}.json`);
  }
  return path.join(pluginPath, '.studio.json');
}

export function inferStudioFromTheme(pluginPath: string, theme: any): StudioSettings {
  const out: StudioSettings = { ...DEFAULT_STUDIO };
  if (!theme || typeof theme !== 'object') return out;
  const wp = theme.wallpapers || {};

  // Home wallpaper
  if (!wp.home?.src) {
    out.homeWallpaper = 'none';
  } else {
    const homeRel = String(wp.home.src);
    if (typeof wp.home.opacity === 'number' && wp.home.opacity > 0 && wp.home.opacity <= 1) {
      out.homeOpacity = wp.home.opacity;
    }
    if (homeRel.startsWith('assets/gallery/')) {
      const files = listDirFiles(path.join(pluginPath, 'assets', 'gallery'), IMG_EXTS);
      const idx = files.indexOf(path.basename(homeRel));
      if (idx >= 0) {
        out.backgroundMode = 'gallery';
        out.galleryIndex = idx;
      }
    }
    if (homeRel.toLowerCase().endsWith('.svg')) {
      const cand = path.resolve(pluginPath, homeRel);
      if (cand.startsWith(pluginPath + path.sep) && fs.existsSync(cand)) {
        try {
          const svg = fs.readFileSync(cand, 'utf-8');
          out.homeWallpaper = (svg.includes('<text') || svg.includes('@keyframes')) ? 'ascii' : 'image';
        } catch {
          out.homeWallpaper = 'image';
        }
      }
    } else {
      out.homeWallpaper = 'image';
    }
  }

  // Chat backdrop + overlay inference from existing SVG
  if (!wp.chat?.src) {
    out.chatBackdrop = 'none';
  } else {
    out.chatBackdrop = 'image';
    const chatRel = String(wp.chat.src);
    if (chatRel.toLowerCase().endsWith('.svg')) {
      const cand = path.resolve(pluginPath, chatRel);
      if (cand.startsWith(pluginPath + path.sep) && fs.existsSync(cand)) {
        try {
          const svg = fs.readFileSync(cand, 'utf-8');
          out.crtScanlines = svg.includes('id="scan"') || svg.includes('id="crtScan"');
          if (svg.includes('-800px,800px') || svg.includes('-800px, 800px') || svg.includes('rain45') || svg.includes('rainTile')) {
            out.effectOverlay = 'rain45';
          } else if (svg.includes('-200px,800px') || svg.includes('-200px, 800px')) {
            out.effectOverlay = 'snow';
          } else if (svg.includes('200px,-800px') || svg.includes('200px, -800px')) {
            out.effectOverlay = 'dust';
          }
          if (svg.includes('10.50s') || svg.includes('10.5s')) out.rainSpeed = 'slow';
          else if (svg.includes('3.60s') || svg.includes('3.6s')) out.rainSpeed = 'fast';
        } catch {}
      }
    }
  }

  if (wp.chatColumn?.src) {
    out.mascotEnabled = true;
  }
  return out;
}

export function loadStudioSettings(pluginPath: string, themeId?: string, themeData?: any): StudioSettings {
  if (themeId) {
    const perVariant = studioFilePath(pluginPath, themeId);
    if (fs.existsSync(perVariant)) {
      try {
        return { ...DEFAULT_STUDIO, ...JSON.parse(fs.readFileSync(perVariant, 'utf-8')) };
      } catch {
        return { ...DEFAULT_STUDIO };
      }
    }
  }
  const td = themeData || (themeId ? findThemeFile(pluginPath, themeId)?.data : null);
  if (td?.wallpapers && Object.keys(td.wallpapers).length > 0) {
    return inferStudioFromTheme(pluginPath, td);
  }
  const sp = path.join(pluginPath, '.studio.json');
  if (fs.existsSync(sp)) {
    try {
      return { ...DEFAULT_STUDIO, ...JSON.parse(fs.readFileSync(sp, 'utf-8')) };
    } catch {
      return { ...DEFAULT_STUDIO };
    }
  }
  if (td) return inferStudioFromTheme(pluginPath, td);
  return { ...DEFAULT_STUDIO };
}

export function saveStudioSettings(pluginPath: string, settings: StudioSettings, themeId?: string): void {
  atomicWrite(studioFilePath(pluginPath, themeId), JSON.stringify(settings, null, 2) + '\n');
}

function lastActiveStatePath(): string {
  return path.join(getPluginsDir(), 'theme-studio', '.state.json');
}

export function loadLastActive(): { pluginDir: string; themeId: string } | null {
  try {
    const sp = lastActiveStatePath();
    if (!fs.existsSync(sp)) return null;
    const parsed = JSON.parse(fs.readFileSync(sp, 'utf-8'));
    if (parsed && typeof parsed.pluginDir === 'string' && typeof parsed.themeId === 'string') {
      return { pluginDir: parsed.pluginDir, themeId: parsed.themeId };
    }
  } catch {}
  return null;
}

export function saveLastActive(pluginDir: string, themeId: string): void {
  try {
    const sp = lastActiveStatePath();
    if (!fs.existsSync(path.dirname(sp))) return;
    atomicWrite(sp, JSON.stringify({ pluginDir, themeId }, null, 2) + '\n');
  } catch {}
}

const HISTORY_LIMIT = 10;
type HistoryEntry = {
  ts: string;
  note: string;
  studio: StudioSettings;
  studioFiles?: Record<string, StudioSettings>;
  themes: Record<string, any>;
};

function readHistory(pluginPath: string): HistoryEntry[] {
  const hp = path.join(pluginPath, '.history.json');
  if (!fs.existsSync(hp)) return [];
  try {
    const arr = JSON.parse(fs.readFileSync(hp, 'utf-8'));
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function pushSnapshot(pluginPath: string, note: string): void {
  const studio = loadStudioSettings(pluginPath);
  const studioFiles: Record<string, StudioSettings> = {};
  if (fs.existsSync(pluginPath)) {
    for (const f of fs.readdirSync(pluginPath).filter((n) => n.startsWith('.studio') && n.endsWith('.json')).sort()) {
      try {
        studioFiles[f] = { ...DEFAULT_STUDIO, ...JSON.parse(fs.readFileSync(path.join(pluginPath, f), 'utf-8')) };
      } catch {}
    }
  }
  const themes: Record<string, any> = {};
  const themesDir = path.join(pluginPath, 'themes');
  if (fs.existsSync(themesDir)) {
    for (const file of fs.readdirSync(themesDir).filter((f) => f.endsWith('.json')).sort()) {
      try {
        themes[file] = parseJsonc(fs.readFileSync(path.join(themesDir, file), 'utf-8'));
      } catch {}
    }
  }
  const history = readHistory(pluginPath);
  const prev = history[history.length - 1];
  const next: HistoryEntry = { ts: new Date().toISOString(), note, studio, studioFiles, themes };
  if (
    prev &&
    JSON.stringify(prev.studio) === JSON.stringify(studio) &&
    JSON.stringify(prev.studioFiles || {}) === JSON.stringify(studioFiles) &&
    JSON.stringify(prev.themes) === JSON.stringify(themes)
  ) {
    return;
  }
  // Coalesce rapid auto-apply saves within 3s for the same target so sliders don't flood rollback history
  if (prev && prev.note === note && Number.isFinite(Date.parse(prev.ts)) && Date.now() - Date.parse(prev.ts) < 3000) {
    return;
  }
  history.push(next);
  atomicWrite(path.join(pluginPath, '.history.json'), JSON.stringify(history.slice(-HISTORY_LIMIT), null, 2) + '\n');
}

export function rollbackSnapshot(pluginPath: string): { ok: boolean; note?: string; error?: string } {
  const history = readHistory(pluginPath);
  if (!history.length) return { ok: false, error: 'No previous snapshot to roll back to.' };
  const prev = history.pop()!;
  const keepStudioFiles = new Set<string>(Object.keys(prev.studioFiles || {}));
  // Delete any .studio*.json files that did NOT exist when the snapshot was captured
  if (fs.existsSync(pluginPath)) {
    for (const f of fs.readdirSync(pluginPath)) {
      if (f.startsWith('.studio') && f.endsWith('.json') && !keepStudioFiles.has(f)) {
        try { fs.unlinkSync(path.join(pluginPath, f)); } catch {}
      }
    }
  }
  if (prev.studioFiles && Object.keys(prev.studioFiles).length) {
    for (const [f, data] of Object.entries(prev.studioFiles)) {
      atomicWrite(path.join(pluginPath, path.basename(f)), JSON.stringify(data, null, 2) + '\n');
    }
  } else if (keepStudioFiles.size === 0 && fs.existsSync(path.join(pluginPath, '.studio.json'))) {
    try { fs.unlinkSync(path.join(pluginPath, '.studio.json')); } catch {}
  }
  const themesDir = path.join(pluginPath, 'themes');
  fs.mkdirSync(themesDir, { recursive: true });
  for (const [file, data] of Object.entries(prev.themes || {})) {
    atomicWrite(path.join(themesDir, path.basename(file)), JSON.stringify(data, null, 2) + '\n');
  }
  atomicWrite(path.join(pluginPath, '.history.json'), JSON.stringify(history, null, 2) + '\n');
  return { ok: true, note: prev.note };
}

export function readThemeState(pluginDir: string, themeId: string) {
  const pPath = safePluginPath(pluginDir);
  if (!pPath) return null;
  const found = findThemeFile(pPath, themeId);
  if (!found) return null;
  const resolvedId = String(found.data.id || path.basename(found.file, '.json'));
  const studio = loadStudioSettings(pPath, resolvedId, found.data);
  const gallery = listDirFiles(path.join(pPath, 'assets', 'gallery'), IMG_EXTS);
  const mascots = listDirFiles(path.join(pPath, 'assets', 'mascots'), MASCOT_EXTS);
  const audioDir = path.join(pPath, 'assets', 'audio');
  const audioTracks = listDirFiles(audioDir, AUDIO_EXTS).map((name) => ({
    name,
    sizeBytes: fs.statSync(path.join(audioDir, name)).size,
    mimeType: MIME_BY_EXT[path.extname(name).toLowerCase()] || 'audio/mpeg',
  }));
  return {
    pluginDir,
    pluginPath: pPath,
    themeId: String(found.data.id || path.basename(found.file, '.json')),
    themeFile: found.file,
    theme: found.data,
    contrast: computeContrast(found.data),
    studio,
    gallery,
    mascots,
    audioTracks,
    historyCount: readHistory(pPath).length,
  };
}

// Seeded PRNG for deterministic lightweight SVG tiles
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildTile(id: string, seed: number, count: number, glyphs: string[], fill: string, fontSize: number, opMin: number, opMax: number) {
  const rand = mulberry32(seed);
  const tile = 800;
  let texts = '';
  for (let i = 0; i < count; i++) {
    const x = Math.round(rand() * tile);
    const y = Math.round(rand() * tile);
    const g = glyphs[Math.floor(rand() * glyphs.length)]
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const op = (opMin + rand() * (opMax - opMin)).toFixed(2);
    texts += `<text x="${x}" y="${y}" fill-opacity="${op}">${g}</text>`;
  }
  const def = `<g id="${id}" fill="${fill}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="${fontSize}">${texts}</g>`;
  let uses = '';
  for (const gx of [0, 1, 2]) {
    for (const gy of [-1, 0, 1]) {
      uses += `<use href="#${id}" x="${gx * tile}" y="${gy * tile}"/>`;
    }
  }
  return { def, uses };
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function buildEffectSvg(studio: StudioSettings, theme: any, backdropDataUri: string | null, isHome: boolean): string {
  const s = theme.seeds || {};
  const bg = s.background || '#0b1020';
  const primary = s.primary || '#60a5fa';
  const link = s.link || primary;
  const isLight = String(theme.mode || 'dark').toLowerCase() === 'light';
  const speedMap = { slow: [10.5, 16, 23], medium: [6.2, 9.8, 14.2], fast: [3.6, 5.7, 8.5] };
  const densityMap = { light: [8, 12, 14], medium: [18, 26, 32], heavy: [32, 46, 58] };
  const [dFg, dMid, dBg] = speedMap[studio.rainSpeed] || speedMap.medium;
  const [cFg, cMid, cBg] = densityMap[studio.rainDensity] || densityMap.medium;
  const op = Math.min(0.9, studio.rainOpacity + (isHome ? 0.15 : 0));

  let defsExtra = '';
  let layers = '';
  let keyframes = '';
  if (studio.effectOverlay === 'rain45') {
    const fg = buildTile('tFg', 1998, cFg, ['/', '/', '//', "/'", '╱'], link, 18, 0.5, 0.9);
    const md = buildTile('tMid', 1999, cMid, ['/', "'", '.', ':'], primary, 14, 0.28, 0.62);
    const bgT = buildTile('tBg', 2000, cBg, ['.', "'", '/', '`'], isLight ? '#64748b' : '#93c5fd', 11, 0.14, 0.36);
    defsExtra = `${bgT.def}${md.def}${fg.def}`;
    keyframes = '@keyframes drift{from{transform:translate(0,0)}to{transform:translate(-800px,800px)}}';
    layers = `<g opacity="${op.toFixed(2)}"><g class="fx fx-bg">${bgT.uses}</g><g class="fx fx-mid">${md.uses}</g><g class="fx fx-fg">${fg.uses}</g></g>`;
  } else if (studio.effectOverlay === 'snow') {
    const fg = buildTile('tFg', 2101, cFg, ['*', '·', '•'], link, 14, 0.45, 0.85);
    const md = buildTile('tMid', 2102, cMid, ['·', '*', '.'], primary, 11, 0.25, 0.55);
    defsExtra = `${md.def}${fg.def}`;
    keyframes = '@keyframes drift{from{transform:translate(0,0)}to{transform:translate(-200px,800px)}}';
    layers = `<g opacity="${op.toFixed(2)}"><g class="fx fx-mid">${md.uses}</g><g class="fx fx-fg">${fg.uses}</g></g>`;
  } else if (studio.effectOverlay === 'dust') {
    const fg = buildTile('tFg', 2201, Math.max(6, Math.floor(cFg / 2)), ['·', '•', '+'], primary, 12, 0.25, 0.55);
    const md = buildTile('tMid', 2202, Math.max(8, Math.floor(cMid / 2)), ['.', '·'], s.warning || link, 10, 0.18, 0.42);
    defsExtra = `${md.def}${fg.def}`;
    keyframes = '@keyframes drift{from{transform:translate(0,0)}to{transform:translate(200px,-800px)}}';
    layers = `<g opacity="${op.toFixed(2)}"><g class="fx fx-mid">${md.uses}</g><g class="fx fx-fg">${fg.uses}</g></g>`;
  }

  const scanDef = studio.crtScanlines
    ? `<pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="${isLight ? '#1c2422' : '#000'}" fill-opacity="0.22"/></pattern>`
    : '';
  const scanRect = studio.crtScanlines ? `<rect width="1600" height="900" fill="url(#scan)" opacity="${isLight ? '0.18' : '0.45'}"/>` : '';
  const backdrop = backdropDataUri
    ? `<image href="${backdropDataUri}" width="1600" height="900" preserveAspectRatio="xMidYMid slice" opacity="${isHome ? '1' : isLight ? '0.18' : '0.26'}"/>`
    : '';
  const trimmedBanner = (studio.homeBannerText || '').trim();
  const banner = isHome && trimmedBanner
    ? (() => {
        const w = Math.min(1360, Math.max(240, trimmedBanner.length * 19 + 72));
        const rx = Math.round(800 - w / 2);
        return `<rect x="${rx}" y="58" width="${w}" height="52" rx="26" fill="${bg}" fill-opacity="0.62" stroke="${link}" stroke-opacity="0.38" stroke-width="1.5"/><text x="800" y="92" text-anchor="middle" fill="${link}" fill-opacity="0.96" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="24" font-weight="600" letter-spacing="3">${escapeXml(trimmedBanner)}</text>`;
      })()
    : '';
  const style = keyframes
    ? `<style>${keyframes}.fx{animation-name:drift;animation-timing-function:linear;animation-iteration-count:infinite;will-change:transform}.fx-fg{animation-duration:${dFg}s}.fx-mid{animation-duration:${dMid}s}.fx-bg{animation-duration:${dBg}s}@media(prefers-reduced-motion:reduce){.fx{animation:none!important}}</style>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">${style}<defs><radialGradient id="g1" cx="22%" cy="14%" r="60%"><stop offset="0%" stop-color="${primary}" stop-opacity="0.20"/><stop offset="100%" stop-color="${bg}" stop-opacity="0"/></radialGradient>${scanDef}${defsExtra}</defs><rect width="1600" height="900" fill="${bg}"/>${backdrop}<rect width="1600" height="900" fill="url(#g1)"/>${banner}${layers}${scanRect}</svg>\n`;
}

export function buildMascotSvg(studio: StudioSettings, mascotPath: string): string {
  const mime = MIME_BY_EXT[path.extname(mascotPath).toLowerCase()] || 'image/png';
  const b64 = fs.readFileSync(mascotPath).toString('base64');
  const xPct = studio.mascotPosition === 'left' ? '0%' : '100%';
  const tx = studio.mascotPosition === 'left' ? studio.mascotOffsetX : -studio.mascotOffsetX;
  const imgX = studio.mascotPosition === 'left' ? 0 : -66;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><svg x="${xPct}" y="100%" width="1" height="1" overflow="visible"><g transform="translate(${tx}, ${-studio.mascotOffsetY}) scale(${studio.mascotScale.toFixed(2)})"><image href="data:${mime};base64,${b64}" x="${imgX}" y="-140" width="66" height="140" preserveAspectRatio="xMidYMax meet" style="image-rendering: pixelated;"/></g></svg></svg>\n`;
}

function writeHashedSvg(assetsDir: string, prefix: string, content: string): string {
  const bytes = Buffer.byteLength(content, 'utf-8');
  if (bytes > 512 * 1024) throw new Error(`SVG exceeds 512 KiB limit (${bytes} bytes)`);
  const hash = crypto.createHash('sha256').update(content).digest('hex').slice(0, 8);
  const name = `${prefix}-${hash}.svg`;
  atomicWrite(path.join(assetsDir, name), content);
  return name;
}

function cleanStale(assetsDir: string, prefix: string, keep: string | null): void {
  if (!fs.existsSync(assetsDir)) return;
  for (const f of fs.readdirSync(assetsDir)) {
    if (f.startsWith(`${prefix}-`) && f.endsWith('.svg') && f !== keep) {
      try { fs.unlinkSync(path.join(assetsDir, f)); } catch {}
    }
  }
}

export function compileTheme(pluginPath: string, themeId: string): { ok: boolean; error?: string; warnings?: string[] } {
  try {
    const warnings: string[] = [];
    const found = findThemeFile(pluginPath, themeId);
    if (!found) return { ok: false, error: `Theme not found: ${themeId}` };
    const studio = loadStudioSettings(pluginPath, themeId, found.data);
    const assetsDir = path.join(pluginPath, 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    const slug = safeSegment(themeId);
    const theme = { ...found.data };
    const wallpapers: Record<string, any> = { ...(theme.wallpapers || {}) };

    // Resolve backdrop data URI if enabled
    let backdropUri: string | null = null;
    let galleryRelPath: string | null = null;
    const galleryDir = path.join(assetsDir, 'gallery');
    const galleryFiles = listDirFiles(galleryDir, IMG_EXTS);
    if (studio.backgroundMode === 'gallery' && galleryFiles.length > 0) {
      const pick = galleryFiles[((studio.galleryIndex % galleryFiles.length) + galleryFiles.length) % galleryFiles.length];
      galleryRelPath = `assets/gallery/${pick}`;
      if (studio.chatBackdrop === 'image') {
        const thumbPath = path.join(galleryDir, '.thumbs', `${pick}.jpg`);
        const src = fs.existsSync(thumbPath) ? thumbPath : path.join(galleryDir, pick);
        const mime = MIME_BY_EXT[path.extname(src).toLowerCase()] || 'image/jpeg';
        const buf = fs.readFileSync(src);
        if (buf.length < 340 * 1024) {
          backdropUri = `data:${mime};base64,${buf.toString('base64')}`;
        } else {
          warnings.push(`"${pick}" is ${Math.round(buf.length / 1024)} KB (>= 340 KB) with no thumbnail; skipped embedding into Chat SVG. Provide thumbBase64 when uploading headless.`);
        }
      }
    } else if (studio.backgroundMode === 'default' && studio.chatBackdrop === 'image') {
      // Preserve an existing external theme's raster backdrop when layering FX on top
      const candidates = [wallpapers.chat?.src, wallpapers.home?.src].filter(
        (rel): rel is string => typeof rel === 'string' && rel.length > 0 && !rel.includes(`ts-${slug}-`),
      );
      for (const rel of candidates) {
        const resolved = path.resolve(pluginPath, rel);
        if (!resolved.startsWith(pluginPath + path.sep) || !fs.existsSync(resolved)) continue;
        const ext = path.extname(resolved).toLowerCase();
        if (!IMG_EXTS.has(ext)) continue;
        const buf = fs.readFileSync(resolved);
        if (buf.length < 340 * 1024) {
          const mime = MIME_BY_EXT[ext] || 'image/jpeg';
          backdropUri = `data:${mime};base64,${buf.toString('base64')}`;
          break;
        }
      }
    }

    // Chat wallpaper (if overlay or backdrop image is requested)
    let chatSvgName: string | null = null;
    if (studio.effectOverlay !== 'none' || studio.crtScanlines || backdropUri) {
      const svg = buildEffectSvg(studio, theme, backdropUri, false);
      chatSvgName = writeHashedSvg(assetsDir, `ts-${slug}-chat`, svg);
      wallpapers.chat = { src: `assets/${chatSvgName}`, rendering: 'auto', opacity: 1 };
    } else if (String(wallpapers.chat?.src || '').includes(`ts-${slug}-chat-`)) {
      delete wallpapers.chat;
    }

    // Home wallpaper
    let homeSvgName: string | null = null;
    const bannerText = (studio.homeBannerText || '').trim();
    if (studio.homeWallpaper === 'ascii') {
      const svg = buildEffectSvg(studio, theme, null, true);
      homeSvgName = writeHashedSvg(assetsDir, `ts-${slug}-home`, svg);
      wallpapers.home = { src: `assets/${homeSvgName}`, rendering: 'auto', opacity: studio.homeOpacity };
    } else if (studio.homeWallpaper === 'image') {
      if (bannerText) {
        let homeImgUri: string | null = null;
        let candSrc: string | null = null;
        if (galleryRelPath) {
          const pick = path.basename(galleryRelPath);
          const thumbPath = path.join(galleryDir, '.thumbs', `${pick}.jpg`);
          candSrc = fs.existsSync(thumbPath) ? thumbPath : path.join(galleryDir, pick);
        } else {
          const curRel = String(wallpapers.home?.src || '');
          if (curRel && !curRel.includes(`ts-${slug}-home-`)) {
            const resolved = path.resolve(pluginPath, curRel);
            if (resolved.startsWith(pluginPath + path.sep) && fs.existsSync(resolved)) {
              candSrc = resolved;
            }
          }
        }
        if (candSrc) {
          const buf = fs.readFileSync(candSrc);
          if (buf.length < 340 * 1024) {
            const mime = MIME_BY_EXT[path.extname(candSrc).toLowerCase()] || 'image/jpeg';
            homeImgUri = `data:${mime};base64,${buf.toString('base64')}`;
          }
        }
        const svg = buildEffectSvg(studio, theme, homeImgUri, true);
        homeSvgName = writeHashedSvg(assetsDir, `ts-${slug}-home`, svg);
        wallpapers.home = { src: `assets/${homeSvgName}`, rendering: 'auto', opacity: studio.homeOpacity };
      } else if (galleryRelPath) {
        wallpapers.home = { src: galleryRelPath, rendering: 'auto', opacity: studio.homeOpacity };
      } else if (String(wallpapers.home?.src || '').includes(`ts-${slug}-home-`)) {
        delete wallpapers.home;
      }
    } else if (studio.homeWallpaper === 'none') {
      delete wallpapers.home;
    }

    // Mascot overlay
    let mascotSvgName: string | null = null;
    const mascotsDir = path.join(assetsDir, 'mascots');
    const mascotFiles = listDirFiles(mascotsDir, MASCOT_EXTS);
    if (studio.mascotEnabled && mascotFiles.length > 0) {
      const pick = mascotFiles.includes(studio.mascotFile) ? studio.mascotFile : mascotFiles[0];
      const svg = buildMascotSvg(studio, path.join(mascotsDir, pick));
      mascotSvgName = writeHashedSvg(assetsDir, `ts-${slug}-mascot`, svg);
      wallpapers.chatColumn = { src: `assets/${mascotSvgName}`, rendering: 'pixelated', opacity: 1 };
    } else if (String(wallpapers.chatColumn?.src || '').includes(`ts-${slug}-mascot-`)) {
      delete wallpapers.chatColumn;
    }

    theme.wallpapers = wallpapers;
    atomicWrite(found.fullPath, JSON.stringify(theme, null, 2) + '\n');
    cleanStale(assetsDir, `ts-${slug}-chat`, chatSvgName);
    cleanStale(assetsDir, `ts-${slug}-home`, homeSvgName);
    cleanStale(assetsDir, `ts-${slug}-mascot`, mascotSvgName);
    return warnings.length ? { ok: true, warnings } : { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) };
  }
}

export function buildLogoSvg(label: string, bg: string, primary: string): string {
  const initials = label.split(/\s+/).map((w) => w[0] || '').join('').toUpperCase().slice(0, 2) || 'TH';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect x="12" y="12" width="104" height="104" rx="22" fill="${bg}" stroke="${primary}" stroke-width="5"/><text x="64" y="79" text-anchor="middle" fill="${primary}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="42" font-weight="700">${escapeXml(initials)}</text></svg>\n`;
}

export function createTheme(opts: {
  name: string;
  modeType: 'standalone' | 'pack';
  targetPack?: string;
  starter: string;
  sourcePlugin?: string;
  sourceThemeId?: string;
  mode?: 'dark' | 'light';
  seeds?: Record<string, string>;
  syntax?: Record<string, string>;
}): { ok: boolean; pluginDir?: string; themeId?: string; savedPath?: string; error?: string } {
  const trimmed = opts.name.trim();
  if (!trimmed) return { ok: false, error: 'Theme name cannot be empty.' };
  if (RESERVED_LABELS.has(trimmed.toLowerCase())) {
    return { ok: false, error: `"${trimmed}" conflicts with a built-in Antigravity theme label.` };
  }
  const slug = slugify(trimmed);
  if (!slug || slug === 'theme-studio') return { ok: false, error: 'Invalid theme name.' };

  let base = STARTER_TEMPLATES[opts.starter] || STARTER_TEMPLATES.midnight;
  let sourcePluginPath: string | null = null;
  let clonedWallpapers: Record<string, any> | null = null;
  let clonedStudio: StudioSettings | null = null;
  if (opts.starter === 'current' && opts.sourcePlugin && opts.sourceThemeId) {
    const sp = safePluginPath(opts.sourcePlugin);
    const found = sp ? findThemeFile(sp, opts.sourceThemeId) : null;
    if (sp && found) {
      sourcePluginPath = sp;
      base = {
        label: 'Copy',
        desc: 'Copied theme',
        mode: String(found.data.mode || 'dark').toLowerCase() === 'light' ? 'light' : 'dark',
        seeds: { ...(found.data.seeds || {}) },
        syntax: { ...(found.data.syntax || {}) },
      };
      if (found.data.wallpapers && typeof found.data.wallpapers === 'object') {
        clonedWallpapers = JSON.parse(JSON.stringify(found.data.wallpapers));
      }
      clonedStudio = loadStudioSettings(sp, opts.sourceThemeId, found.data);
    }
  }

  const finalMode = opts.mode || base.mode;
  const finalSeeds = { ...base.seeds, ...(opts.seeds || {}) };
  const finalSyntax = { ...base.syntax, ...(opts.syntax || {}) };

  let pluginDir: string;
  let pluginPath: string;
  if (opts.modeType === 'pack' && opts.targetPack) {
    const tp = safePluginPath(opts.targetPack);
    if (!tp) return { ok: false, error: `Target pack not found: ${opts.targetPack}` };
    pluginDir = opts.targetPack;
    pluginPath = tp;
  } else {
    pluginDir = slug;
    pluginPath = path.join(getPluginsDir(), pluginDir);
    if (fs.existsSync(pluginPath)) return { ok: false, error: `Theme plugin "${pluginDir}" already exists.` };
    fs.mkdirSync(path.join(pluginPath, 'assets'), { recursive: true });
    fs.mkdirSync(path.join(pluginPath, 'themes'), { recursive: true });
    if (sourcePluginPath) {
      // Copy gallery, mascots, audio, and any referenced wallpaper files so the clone is self-contained
      for (const sub of ['gallery', 'mascots', 'audio']) {
        const srcSub = path.join(sourcePluginPath, 'assets', sub);
        if (fs.existsSync(srcSub) && fs.statSync(srcSub).isDirectory()) {
          fs.cpSync(srcSub, path.join(pluginPath, 'assets', sub), { recursive: true });
        }
      }
      if (clonedWallpapers) {
        for (const entry of Object.values(clonedWallpapers)) {
          const rel = typeof entry?.src === 'string' ? entry.src : '';
          if (!rel) continue;
          const srcFile = path.resolve(sourcePluginPath, rel);
          if (!srcFile.startsWith(sourcePluginPath + path.sep) || !fs.existsSync(srcFile)) continue;
          if (path.basename(srcFile) === 'logo.svg') continue;
          const dstFile = path.resolve(pluginPath, rel);
          if (!dstFile.startsWith(pluginPath + path.sep)) continue;
          fs.mkdirSync(path.dirname(dstFile), { recursive: true });
          if (!fs.existsSync(dstFile)) fs.copyFileSync(srcFile, dstFile);
        }
      }
    }
    atomicWrite(path.join(pluginPath, 'assets', 'logo.svg'), buildLogoSvg(trimmed, finalSeeds.background || '#0b1020', finalSeeds.primary || '#60a5fa'));
    atomicWrite(path.join(pluginPath, 'plugin.json'), JSON.stringify({
      name: pluginDir,
      displayName: trimmed,
      description: `Custom Antigravity theme created with Theme Studio.`,
      logo: 'assets/logo.svg',
      version: '0.1.0',
    }, null, 2) + '\n');
  }

  const themeFile = `${slug}.json`;
  const savedPath = path.join(pluginPath, 'themes', themeFile);
  if (fs.existsSync(savedPath)) return { ok: false, error: `Theme "${slug}" already exists in ${pluginDir}.` };

  const themeId = opts.modeType === 'pack' ? `${pluginDir}-${slug}` : slug;
  const themePayload: Record<string, any> = {
    id: themeId,
    label: trimmed,
    mode: finalMode,
    seeds: finalSeeds,
    syntax: finalSyntax,
  };
  if (clonedWallpapers) themePayload.wallpapers = clonedWallpapers;
  atomicWrite(savedPath, JSON.stringify(themePayload, null, 2) + '\n');
  if (clonedStudio) {
    saveStudioSettings(pluginPath, clonedStudio, themeId);
  }

  return { ok: true, pluginDir, themeId, savedPath };
}

export function deleteTheme(pluginDir: string, themeId: string): { ok: boolean; deletedPlugin?: boolean; error?: string } {
  const pPath = safePluginPath(pluginDir);
  if (!pPath) return { ok: false, error: `Plugin not found: ${pluginDir}` };
  const found = findThemeFile(pPath, themeId);
  if (!found) return { ok: false, error: `Theme not found: ${themeId}` };
  const slug = safeSegment(themeId);
  try {
    fs.unlinkSync(found.fullPath);
    const assetsDir = path.join(pPath, 'assets');
    cleanStale(assetsDir, `ts-${slug}-chat`, null);
    cleanStale(assetsDir, `ts-${slug}-home`, null);
    cleanStale(assetsDir, `ts-${slug}-mascot`, null);
    const perStudio = studioFilePath(pPath, themeId);
    if (fs.existsSync(perStudio)) fs.unlinkSync(perStudio);

    const themesDir = path.join(pPath, 'themes');
    const remaining = fs.existsSync(themesDir) ? fs.readdirSync(themesDir).filter((f) => f.endsWith('.json')) : [];
    if (remaining.length === 0) {
      fs.rmSync(pPath, { recursive: true, force: true });
      return { ok: true, deletedPlugin: true };
    }
    return { ok: true, deletedPlugin: false };
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) };
  }
}

export function copyDirClean(src: string, dst: string): void {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === '.history.json' || entry.name.startsWith('.studio') || entry.name.endsWith('.tmp') || entry.name === '.thumbs') continue;
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDirClean(s, d);
    else if (entry.isFile()) fs.copyFileSync(s, d);
  }
}
