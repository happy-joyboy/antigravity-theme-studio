import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { z } from 'zod';

const execFileAsync = promisify(execFile);

const APP_URI = 'ui://theme-studio/app.html';
const THEMES_ROOT = process.env.THEMES_ROOT || '/home/luffy/themes';
const STUDIO_ROOT = process.env.THEME_STUDIO_ROOT || '/home/luffy/themes/theme-studio';
const COMPILER = path.join(STUDIO_ROOT, 'engine', 'compiler.py');
const UI_HTML_PATH = path.join(__dirname, 'ui.html');

const IMG_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const MASCOT_EXTS = new Set(['.png', '.webp']);
const AUDIO_EXTS = new Set(['.mp3', '.ogg', '.wav', '.m4a', '.flac']);
const MIME_BY_EXT: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
};

const RESERVED_LABELS = new Set([
  'default', 'catppuccin', 'everforest', 'gruvbox material',
  'default light', 'legacy light', 'one light', 'solarized light',
  'default dark', 'legacy dark', 'dracula', 'monokai', 'nord',
  'one dark pro', 'solarized dark', 'tokyo night', 'vesper',
]);

const STARTER_TEMPLATES: Record<string, any> = {
  midnight: {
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

function slugify(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

function safePackDir(slug: string): string | null {
  const clean = path.basename(slug);
  if (clean !== slug || clean.startsWith('.') || clean === 'theme-studio') return null;
  const full = path.join(THEMES_ROOT, clean);
  if (!fs.existsSync(full) || !fs.statSync(full).isDirectory()) return null;
  return full;
}

function safeFilename(name: string): string {
  const base = path.basename(name).replace(/[^a-zA-Z0-9._-]+/g, '-');
  return base.replace(/^-+/, '') || 'asset';
}

function hexToRgb(h: string): [number, number, number] {
  let s = h.replace('#', '');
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

function contrastRatio(c1: string, c2: string): number {
  const l1 = relLum(c1);
  const l2 = relLum(c2);
  return Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
}

function computeContrast(palette: any) {
  const s = palette.seeds || {};
  const syn = palette.syntax || {};
  const bg = s.background || '#000000';
  const card = s.card || bg;
  return {
    bodyBg: contrastRatio(s.foreground || '#ffffff', bg),
    bodyCard: contrastRatio(s.foreground || '#ffffff', card),
    primaryBtn: contrastRatio(s.primaryForeground || '#000000', s.primary || '#ffffff'),
    codeBg: contrastRatio(s.codeForeground || '#ffffff', bg),
    linkBg: contrastRatio(s.link || '#ffffff', bg),
    commentBg: contrastRatio(syn.comment || s.foreground || '#ffffff', bg),
  };
}

function listPacks() {
  if (!fs.existsSync(THEMES_ROOT)) return [];
  return fs
    .readdirSync(THEMES_ROOT)
    .filter((name) => {
      if (name.startsWith('.') || name === 'theme-studio') return false;
      const full = path.join(THEMES_ROOT, name);
      if (!fs.statSync(full).isDirectory()) return false;
      return fs.existsSync(path.join(full, 'themes'));
    })
    .sort()
    .map((slug) => {
      const metaPath = path.join(THEMES_ROOT, slug, 'pack.json');
      let displayName = slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      if (fs.existsSync(metaPath)) {
        try {
          displayName = JSON.parse(fs.readFileSync(metaPath, 'utf-8')).displayName || displayName;
        } catch {}
      }
      return {
        slug,
        displayName,
        hasCustomGenerator: fs.existsSync(path.join(THEMES_ROOT, slug, 'generator', 'build.py')),
      };
    });
}

function listFiles(dir: string, exts: Set<string>) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((n) => exts.has(path.extname(n).toLowerCase())).sort();
}

const HISTORY_LIMIT = 10;

type HistoryEntry = {
  ts: string;
  note: string;
  toggles: any;
  palettes: Record<string, any>;
};

function historyPath(packDir: string): string {
  return path.join(packDir, '.history.json');
}

function readHistory(packDir: string): HistoryEntry[] {
  const hp = historyPath(packDir);
  if (!fs.existsSync(hp)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(hp, 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeHistory(packDir: string, entries: HistoryEntry[]) {
  const hp = historyPath(packDir);
  const tmp = path.join(packDir, '.history.json.tmp');
  fs.writeFileSync(tmp, JSON.stringify(entries.slice(-HISTORY_LIMIT), null, 2) + '\n', 'utf-8');
  fs.renameSync(tmp, hp);
}

function captureSnapshot(packDir: string, note: string): HistoryEntry {
  const tp = path.join(packDir, 'toggles.json');
  const toggles = fs.existsSync(tp) ? JSON.parse(fs.readFileSync(tp, 'utf-8')) : {};
  const palettes: Record<string, any> = {};
  const themesDir = path.join(packDir, 'themes');
  if (fs.existsSync(themesDir)) {
    for (const v of fs.readdirSync(themesDir).sort()) {
      const pp = path.join(themesDir, v, 'palette.json');
      if (fs.existsSync(pp)) {
        palettes[v] = JSON.parse(fs.readFileSync(pp, 'utf-8'));
      }
    }
  }
  return { ts: new Date().toISOString(), note, toggles, palettes };
}

function pushSnapshot(packDir: string, note: string) {
  const history = readHistory(packDir);
  const snap = captureSnapshot(packDir, note);
  const prev = history[history.length - 1];
  if (prev && JSON.stringify(prev.toggles) === JSON.stringify(snap.toggles) && JSON.stringify(prev.palettes) === JSON.stringify(snap.palettes)) {
    return;
  }
  history.push(snap);
  writeHistory(packDir, history);
}

function readPackState(slug: string) {
  const packDir = safePackDir(slug);
  if (!packDir) return null;
  const metaPath = path.join(packDir, 'pack.json');
  const meta = fs.existsSync(metaPath)
    ? JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
    : { name: slug, displayName: slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()), version: '0.1.0' };
  const togglesPath = path.join(packDir, 'toggles.json');
  const toggles = fs.existsSync(togglesPath)
    ? JSON.parse(fs.readFileSync(togglesPath, 'utf-8'))
    : { activeVariant: 'default', effectOverlay: 'rain45', rainSpeed: 'medium', rainDensity: 'medium', rainOpacity: 0.45, crtScanlines: true, mascotEnabled: false, mascotPosition: 'right', mascotOffsetX: 24, mascotOffsetY: 160, mascotScale: 1.0, chatBackdrop: 'apartment', homeWallpaper: 'official', backgroundMode: 'variant', galleryIndex: 0, roundRobin: false, homeBannerText: '' };

  const themesDir = path.join(packDir, 'themes');
  const variants = fs.existsSync(themesDir)
    ? fs.readdirSync(themesDir).filter((v) => fs.existsSync(path.join(themesDir, v, 'palette.json'))).sort().map((v) => {
        const pal = JSON.parse(fs.readFileSync(path.join(themesDir, v, 'palette.json'), 'utf-8'));
        return { slug: v, palette: pal, contrast: computeContrast(pal) };
      })
    : [];

  const audioDir = path.join(packDir, 'audio');
  const audioTracks = listFiles(audioDir, AUDIO_EXTS).map((name) => ({
    name,
    sizeBytes: fs.statSync(path.join(audioDir, name)).size,
    mimeType: MIME_BY_EXT[path.extname(name).toLowerCase()] || 'audio/mpeg',
  }));

  const mascotsDir = path.join(packDir, 'mascots');
  const mascotFiles = listFiles(mascotsDir, MASCOT_EXTS);
  const legacyMascot = path.join(packDir, 'themes', 'midnight-shibuya', 'reina-mascot.png');
  const mascots = mascotFiles.length > 0 ? mascotFiles : (fs.existsSync(legacyMascot) ? ['reina-mascot.png'] : []);

  return {
    slug,
    meta,
    toggles,
    variants,
    backgrounds: listFiles(path.join(packDir, 'backgrounds'), IMG_EXTS),
    mascots,
    audioTracks,
    historyCount: readHistory(packDir).length,
    hasCustomGenerator: fs.existsSync(path.join(packDir, 'generator', 'build.py')),
  };
}

async function runCompiler(args: string[]) {
  try {
    const { stdout } = await execFileAsync('python3', [COMPILER, ...args], { timeout: 20000 });
    return { ok: true, output: stdout.trim() };
  } catch (err: any) {
    return { ok: false, output: err?.stderr || err?.message || String(err) };
  }
}

const server = new McpServer({ name: 'theme-studio', version: '0.1.0' });

server.registerResource(
  'theme-studio-ui',
  APP_URI,
  {
    title: 'Theme Studio',
    description: 'Antigravity Theme Studio — build palettes, upload backgrounds/mascots/audio, and export plugins.',
    mimeType: 'text/html;profile=mcp-app',
    _meta: { ui: { prefersBorder: false } },
  },
  async () => ({
    contents: [{ uri: APP_URI, mimeType: 'text/html;profile=mcp-app', text: fs.readFileSync(UI_HTML_PATH, 'utf-8') }],
  }),
);

server.registerTool(
  'open_theme_studio',
  {
    title: 'Theme Studio',
    description: 'Open Antigravity Theme Studio to create, customize, mix audio, and export theme plugins.',
    inputSchema: {},
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'Theme Studio', hideFloatingComposer: true },
          { type: 'global', title: 'Theme Studio' },
        ],
      },
    },
  },
  async () => {
    const packs = listPacks();
    const active = packs[0] ? readPackState(packs[0].slug) : null;
    return {
      content: [{ type: 'text', text: `Theme Studio ready. Discovered ${packs.length} pack(s): ${packs.map((p) => p.slug).join(', ') || 'none'}.` }],
      structuredContent: { packs, pack: active },
    };
  },
);

server.registerTool(
  'ts_list_packs',
  { title: 'List theme packs', inputSchema: {}, _meta: { ui: { visibility: ['app'] } } },
  async () => {
    const packs = listPacks();
    return { content: [{ type: 'text', text: JSON.stringify(packs) }], structuredContent: { packs } };
  },
);

server.registerTool(
  'ts_get_pack',
  { title: 'Get theme pack state', inputSchema: { pack: z.string() }, _meta: { ui: { visibility: ['app'] } } },
  async ({ pack }) => {
    const state = readPackState(pack);
    if (!state) return { isError: true, content: [{ type: 'text', text: `Pack not found: ${pack}` }] };
    return { content: [{ type: 'text', text: `Loaded ${pack}` }], structuredContent: { packs: listPacks(), pack: state } };
  },
);

server.registerTool(
  'ts_create_pack',
  {
    title: 'Create theme pack',
    inputSchema: {
      name: z.string().min(2).max(48),
      template: z.enum(['midnight', 'ember', 'paper', 'noir']).default('midnight'),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ name, template }) => {
    const slug = slugify(name);
    if (!slug || slug === 'theme-studio') {
      return { isError: true, content: [{ type: 'text', text: 'Invalid theme name.' }] };
    }
    if (RESERVED_LABELS.has(name.trim().toLowerCase())) {
      return { isError: true, content: [{ type: 'text', text: 'That name conflicts with a built-in Antigravity theme label.' }] };
    }
    const packDir = path.join(THEMES_ROOT, slug);
    if (fs.existsSync(packDir)) {
      return { isError: true, content: [{ type: 'text', text: `Pack already exists: ${slug}` }] };
    }
    fs.mkdirSync(path.join(packDir, 'themes', 'default'), { recursive: true });
    fs.mkdirSync(path.join(packDir, 'backgrounds'), { recursive: true });
    fs.mkdirSync(path.join(packDir, 'mascots'), { recursive: true });
    fs.mkdirSync(path.join(packDir, 'audio'), { recursive: true });

    const tpl = STARTER_TEMPLATES[template] || STARTER_TEMPLATES.midnight;
    fs.writeFileSync(path.join(packDir, 'pack.json'), JSON.stringify({
      name: slug,
      displayName: name.trim(),
      description: `Custom Antigravity theme created with Theme Studio (${template} starter).`,
      version: '0.1.0',
    }, null, 2) + '\n');
    fs.writeFileSync(path.join(packDir, 'toggles.json'), JSON.stringify({
      activeVariant: 'default',
      effectOverlay: 'rain45',
      rainSpeed: 'medium',
      rainDensity: 'light',
      rainOpacity: 0.45,
      crtScanlines: tpl.mode === 'dark',
      mascotEnabled: false,
      mascotFile: '',
      mascotPosition: 'right',
      mascotOffsetX: 24,
      mascotOffsetY: 160,
      mascotScale: 1.0,
      chatBackdrop: 'apartment',
      homeWallpaper: 'official',
      homeOpacity: 0.88,
      backgroundMode: 'variant',
      galleryIndex: 0,
      roundRobin: false,
      homeBannerText: '',
    }, null, 2) + '\n');
    fs.writeFileSync(path.join(packDir, 'themes', 'default', 'palette.json'), JSON.stringify({
      id: `${slug}-default`,
      label: name.trim(),
      mode: tpl.mode,
      seeds: tpl.seeds,
      syntax: tpl.syntax,
    }, null, 2) + '\n');

    const comp = await runCompiler([slug]);
    return {
      content: [{ type: 'text', text: comp.ok ? `Created theme pack ${slug}.` : `Created ${slug} (compile error: ${comp.output})` }],
      structuredContent: { packs: listPacks(), pack: readPackState(slug), buildOk: comp.ok, buildOutput: comp.output },
    };
  },
);

server.registerTool(
  'ts_save_palette',
  {
    title: 'Save variant palette',
    inputSchema: {
      pack: z.string(),
      variant: z.string(),
      label: z.string().min(1).max(64).optional(),
      mode: z.enum(['dark', 'light']).optional(),
      seeds: z.record(z.string()).optional(),
      syntax: z.record(z.string()).optional(),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ pack, variant, label, mode, seeds, syntax }) => {
    const packDir = safePackDir(pack);
    if (!packDir) return { isError: true, content: [{ type: 'text', text: `Pack not found: ${pack}` }] };
    const palPath = path.join(packDir, 'themes', path.basename(variant), 'palette.json');
    if (!fs.existsSync(palPath)) return { isError: true, content: [{ type: 'text', text: `Variant not found: ${variant}` }] };
    const pal = JSON.parse(fs.readFileSync(palPath, 'utf-8'));
    if (label !== undefined) {
      const trimmed = label.trim();
      if (!trimmed) {
        return { isError: true, content: [{ type: 'text', text: 'Display label cannot be empty.' }] };
      }
      if (RESERVED_LABELS.has(trimmed.toLowerCase())) {
        return { isError: true, content: [{ type: 'text', text: `"${trimmed}" conflicts with a built-in Antigravity theme label.` }] };
      }
      pal.label = trimmed;
    }
    if (mode) pal.mode = mode;
    if (seeds) pal.seeds = { ...pal.seeds, ...seeds };
    if (syntax) pal.syntax = { ...pal.syntax, ...syntax };
    pushSnapshot(packDir, `Before saving ${variant}`);
    fs.writeFileSync(palPath, JSON.stringify(pal, null, 2) + '\n');
    const comp = await runCompiler([pack, '--theme-only']);
    return {
      content: [{ type: 'text', text: comp.ok ? 'Palette saved & synced.' : `Saved, compile error: ${comp.output}` }],
      structuredContent: { packs: listPacks(), pack: readPackState(pack), buildOk: comp.ok, buildOutput: comp.output },
    };
  },
);

server.registerTool(
  'ts_save_as_variant',
  {
    title: 'Save as new theme variant',
    inputSchema: {
      pack: z.string(),
      newName: z.string().min(1).max(64),
      sourceVariant: z.string().optional(),
      mode: z.enum(['dark', 'light']).optional(),
      seeds: z.record(z.string()).optional(),
      syntax: z.record(z.string()).optional(),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ pack, newName, sourceVariant, mode, seeds, syntax }) => {
    const packDir = safePackDir(pack);
    if (!packDir) return { isError: true, content: [{ type: 'text', text: `Pack not found: ${pack}` }] };
    const trimmed = newName.trim();
    if (RESERVED_LABELS.has(trimmed.toLowerCase())) {
      return { isError: true, content: [{ type: 'text', text: `"${trimmed}" conflicts with a built-in Antigravity theme label.` }] };
    }
    const vSlug = slugify(trimmed);
    if (!vSlug) return { isError: true, content: [{ type: 'text', text: 'Invalid theme name.' }] };
    const vDir = path.join(packDir, 'themes', vSlug);
    if (fs.existsSync(vDir)) {
      return { isError: true, content: [{ type: 'text', text: `Variant "${vSlug}" already exists.` }] };
    }

    pushSnapshot(packDir, `Before creating ${vSlug}`);
    fs.mkdirSync(vDir, { recursive: true });

    let basePalette: any = { mode: 'dark', seeds: {}, syntax: {} };
    if (sourceVariant) {
      const srcDir = path.join(packDir, 'themes', path.basename(sourceVariant));
      const srcPal = path.join(srcDir, 'palette.json');
      if (fs.existsSync(srcPal)) {
        basePalette = JSON.parse(fs.readFileSync(srcPal, 'utf-8'));
      }
      for (const fname of ['official-home.png', 'official-home.jpg', 'official-home.jpeg', 'official-home.webp', 'official-chat-bg.jpg']) {
        const cand = path.join(srcDir, fname);
        if (fs.existsSync(cand)) fs.copyFileSync(cand, path.join(vDir, fname));
      }
    }

    const nextPal = {
      ...basePalette,
      id: `${pack}-${vSlug}`,
      label: trimmed,
      mode: mode || basePalette.mode || 'dark',
      seeds: seeds ? { ...(basePalette.seeds || {}), ...seeds } : (basePalette.seeds || {}),
      syntax: syntax ? { ...(basePalette.syntax || {}), ...syntax } : (basePalette.syntax || {}),
    };
    fs.writeFileSync(path.join(vDir, 'palette.json'), JSON.stringify(nextPal, null, 2) + '\n');
    const comp = await runCompiler([pack, '--theme-only']);
    return {
      content: [{ type: 'text', text: comp.ok ? `Created new variant "${trimmed}".` : `Created, compile error: ${comp.output}` }],
      structuredContent: {
        packs: listPacks(),
        pack: readPackState(pack),
        createdVariant: vSlug,
        buildOk: comp.ok,
        buildOutput: comp.output,
      },
    };
  },
);

server.registerTool(
  'ts_rollback',
  {
    title: 'Rollback pack to previous JSON snapshot',
    inputSchema: { pack: z.string() },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ pack }) => {
    const packDir = safePackDir(pack);
    if (!packDir) return { isError: true, content: [{ type: 'text', text: `Pack not found: ${pack}` }] };
    const history = readHistory(packDir);
    if (!history.length) {
      return { isError: true, content: [{ type: 'text', text: 'No previous snapshot available to roll back to.' }] };
    }
    const prev = history.pop()!;
    const tp = path.join(packDir, 'toggles.json');
    fs.writeFileSync(tp, JSON.stringify(prev.toggles, null, 2) + '\n');
    const themesDir = path.join(packDir, 'themes');
    for (const [vSlug, pal] of Object.entries(prev.palettes || {})) {
      const vDir = path.join(themesDir, path.basename(vSlug));
      fs.mkdirSync(vDir, { recursive: true });
      fs.writeFileSync(path.join(vDir, 'palette.json'), JSON.stringify(pal, null, 2) + '\n');
    }
    writeHistory(packDir, history);
    const comp = await runCompiler([pack, '--theme-only']);
    return {
      content: [{ type: 'text', text: comp.ok ? `Rolled back (${prev.note}).` : `Rolled back, compile error: ${comp.output}` }],
      structuredContent: { packs: listPacks(), pack: readPackState(pack), buildOk: comp.ok, buildOutput: comp.output },
    };
  },
);

server.registerTool(
  'ts_update_toggles',
  {
    title: 'Update pack toggles',
    inputSchema: { pack: z.string(), patch: z.record(z.any()) },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ pack, patch }) => {
    const packDir = safePackDir(pack);
    if (!packDir) return { isError: true, content: [{ type: 'text', text: `Pack not found: ${pack}` }] };
    pushSnapshot(packDir, 'Before toggle update');
    const tp = path.join(packDir, 'toggles.json');
    const cur = fs.existsSync(tp) ? JSON.parse(fs.readFileSync(tp, 'utf-8')) : {};
    fs.writeFileSync(tp, JSON.stringify({ ...cur, ...patch }, null, 2) + '\n');
    const comp = await runCompiler([pack, '--theme-only']);
    return {
      content: [{ type: 'text', text: comp.ok ? 'Updated toggles & synced.' : `Updated toggles, error: ${comp.output}` }],
      structuredContent: { packs: listPacks(), pack: readPackState(pack), buildOk: comp.ok, buildOutput: comp.output },
    };
  },
);

server.registerTool(
  'ts_upload_asset',
  {
    title: 'Upload background, mascot, or audio asset',
    inputSchema: {
      pack: z.string(),
      kind: z.enum(['background', 'mascot', 'audio']),
      filename: z.string().min(1),
      base64: z.string().min(1),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ pack, kind, filename, base64 }) => {
    const packDir = safePackDir(pack);
    if (!packDir) return { isError: true, content: [{ type: 'text', text: `Pack not found: ${pack}` }] };
    const safe = safeFilename(filename);
    const ext = path.extname(safe).toLowerCase();
    const allowed = kind === 'audio' ? AUDIO_EXTS : kind === 'mascot' ? MASCOT_EXTS : IMG_EXTS;
    if (!allowed.has(ext)) {
      return { isError: true, content: [{ type: 'text', text: `Unsupported ${kind} file type: ${ext}` }] };
    }
    const maxBytes = kind === 'audio' ? 12 * 1024 * 1024 : 4 * 1024 * 1024;
    const raw = Buffer.from(base64.replace(/^data:[^;]+;base64,/, ''), 'base64');
    if (raw.length > maxBytes) {
      return { isError: true, content: [{ type: 'text', text: `File too large (${(raw.length / 1024 / 1024).toFixed(1)} MB > ${maxBytes / 1024 / 1024} MB limit).` }] };
    }
    const folder = kind === 'audio' ? 'audio' : kind === 'mascot' ? 'mascots' : 'backgrounds';
    const targetDir = path.join(packDir, folder);
    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(path.join(targetDir, safe), raw);

    // Auto-activate uploaded background or mascot in toggles.json
    const tp = path.join(packDir, 'toggles.json');
    if (kind === 'background') {
      const cur = fs.existsSync(tp) ? JSON.parse(fs.readFileSync(tp, 'utf-8')) : {};
      const imgs = listFiles(targetDir, IMG_EXTS);
      const idx = Math.max(0, imgs.indexOf(safe));
      const next: any = {
        ...cur,
        backgroundMode: 'gallery',
        galleryIndex: idx,
        chatBackdrop: 'apartment',
      };
      if (next.homeWallpaper === 'none') next.homeWallpaper = 'official';
      fs.writeFileSync(tp, JSON.stringify(next, null, 2) + '\n');
    } else if (kind === 'mascot') {
      const cur = fs.existsSync(tp) ? JSON.parse(fs.readFileSync(tp, 'utf-8')) : {};
      const next = { ...cur, mascotEnabled: true, mascotFile: safe };
      fs.writeFileSync(tp, JSON.stringify(next, null, 2) + '\n');
    }

    let comp = { ok: true, output: '' };
    if (kind !== 'audio') {
      comp = await runCompiler([pack, '--theme-only']);
    }
    return {
      content: [{ type: 'text', text: `Uploaded ${safe} to ${folder}/.` }],
      structuredContent: { packs: listPacks(), pack: readPackState(pack), buildOk: comp.ok, buildOutput: comp.output },
    };
  },
);

server.registerTool(
  'ts_delete_asset',
  {
    title: 'Delete pack asset',
    inputSchema: {
      pack: z.string(),
      kind: z.enum(['background', 'mascot', 'audio']),
      filename: z.string().min(1),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ pack, kind, filename }) => {
    const packDir = safePackDir(pack);
    if (!packDir) return { isError: true, content: [{ type: 'text', text: `Pack not found: ${pack}` }] };
    const safe = path.basename(filename);
    const folder = kind === 'audio' ? 'audio' : kind === 'mascot' ? 'mascots' : 'backgrounds';
    const full = path.join(packDir, folder, safe);
    if (fs.existsSync(full)) fs.unlinkSync(full);

    // Keep toggles.json consistent when deleting the active background or mascot
    const tp = path.join(packDir, 'toggles.json');
    if (fs.existsSync(tp) && kind !== 'audio') {
      const cur = JSON.parse(fs.readFileSync(tp, 'utf-8'));
      let changed = false;
      if (kind === 'background') {
        const remaining = listFiles(path.join(packDir, 'backgrounds'), IMG_EXTS);
        if (remaining.length === 0) {
          cur.backgroundMode = 'variant';
          cur.galleryIndex = 0;
          changed = true;
        } else if ((cur.galleryIndex || 0) >= remaining.length) {
          cur.galleryIndex = 0;
          changed = true;
        }
      } else if (kind === 'mascot') {
        const remaining = listFiles(path.join(packDir, 'mascots'), MASCOT_EXTS);
        if (cur.mascotFile === safe || remaining.length === 0) {
          cur.mascotFile = remaining[0] || '';
          if (remaining.length === 0) cur.mascotEnabled = false;
          changed = true;
        }
      }
      if (changed) fs.writeFileSync(tp, JSON.stringify(cur, null, 2) + '\n');
    }

    let comp = { ok: true, output: '' };
    if (kind !== 'audio') comp = await runCompiler([pack, '--theme-only']);
    return {
      content: [{ type: 'text', text: `Deleted ${safe}.` }],
      structuredContent: { packs: listPacks(), pack: readPackState(pack), buildOk: comp.ok, buildOutput: comp.output },
    };
  },
);

server.registerTool(
  'ts_get_image',
  {
    title: 'Get preview thumbnail or mascot image',
    inputSchema: {
      pack: z.string(),
      kind: z.enum(['background', 'mascot', 'variant-home']),
      name: z.string().optional(),
      variant: z.string().optional(),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ pack, kind, name, variant }) => {
    const packDir = safePackDir(pack);
    if (!packDir) return { isError: true, content: [{ type: 'text', text: `Pack not found: ${pack}` }] };

    let srcPath: string | null = null;
    if (kind === 'mascot') {
      const safe = name ? path.basename(name) : '';
      const cand = safe ? path.join(packDir, 'mascots', safe) : '';
      if (cand && fs.existsSync(cand)) srcPath = cand;
      else {
        const legacy = path.join(packDir, 'themes', 'midnight-shibuya', 'reina-mascot.png');
        if (fs.existsSync(legacy)) srcPath = legacy;
      }
      if (!srcPath) return { isError: true, content: [{ type: 'text', text: 'Mascot not found' }] };
      const ext = path.extname(srcPath).toLowerCase();
      const mime = ext === '.webp' ? 'image/webp' : 'image/png';
      const dataUrl = `data:${mime};base64,${fs.readFileSync(srcPath).toString('base64')}`;
      return { content: [{ type: 'text', text: 'Loaded mascot' }], structuredContent: { dataUrl } };
    }

    if (kind === 'background' && name) {
      const safe = path.basename(name);
      const cand = path.join(packDir, 'backgrounds', safe);
      if (fs.existsSync(cand)) srcPath = cand;
    } else if (kind === 'variant-home' && variant) {
      const vdir = path.join(packDir, 'themes', path.basename(variant));
      for (const ext of ['.png', '.jpg', '.jpeg', '.webp']) {
        const cand = path.join(vdir, `official-home${ext}`);
        if (fs.existsSync(cand)) { srcPath = cand; break; }
      }
    }
    if (!srcPath) return { isError: true, content: [{ type: 'text', text: 'Image not found' }] };

    const cacheDir = path.join(packDir, 'backgrounds', '.cache');
    fs.mkdirSync(cacheDir, { recursive: true });
    const stat = fs.statSync(srcPath);
    const key = Buffer.from(`${srcPath}:${stat.size}:${stat.mtimeMs}`).toString('base64url').slice(0, 20);
    const thumbPath = path.join(cacheDir, `thumb-${key}.jpg`);
    if (!fs.existsSync(thumbPath)) {
      try {
        await execFileAsync('ffmpeg', [
          '-y', '-v', 'error', '-i', srcPath,
          '-vf', 'scale=640:-1', '-q:v', '8', '-frames:v', '1', thumbPath,
        ], { timeout: 10000 });
      } catch (err: any) {
        return { isError: true, content: [{ type: 'text', text: `Thumbnail failed: ${err?.message || err}` }] };
      }
    }
    const dataUrl = `data:image/jpeg;base64,${fs.readFileSync(thumbPath).toString('base64')}`;
    return { content: [{ type: 'text', text: 'Loaded image' }], structuredContent: { dataUrl } };
  },
);

server.registerTool(
  'ts_get_audio',
  {
    title: 'Load audio track',
    inputSchema: { pack: z.string(), name: z.string().min(1) },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ pack, name }) => {
    const packDir = safePackDir(pack);
    if (!packDir) return { isError: true, content: [{ type: 'text', text: `Pack not found: ${pack}` }] };
    const safe = path.basename(name);
    const ext = path.extname(safe).toLowerCase();
    if (!AUDIO_EXTS.has(ext)) return { isError: true, content: [{ type: 'text', text: 'Invalid audio file.' }] };
    const full = path.join(packDir, 'audio', safe);
    if (!fs.existsSync(full)) return { isError: true, content: [{ type: 'text', text: `Track not found: ${safe}` }] };
    const mimeType = MIME_BY_EXT[ext] || 'audio/mpeg';
    const dataUrl = `data:${mimeType};base64,${fs.readFileSync(full).toString('base64')}`;
    return { content: [{ type: 'text', text: `Loaded ${safe}` }], structuredContent: { name: safe, mimeType, dataUrl } };
  },
);

server.registerTool(
  'ts_export_pack',
  {
    title: 'Export standalone plugin folder',
    inputSchema: { pack: z.string() },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ pack }) => {
    const packDir = safePackDir(pack);
    if (!packDir) return { isError: true, content: [{ type: 'text', text: `Pack not found: ${pack}` }] };
    const exportDir = path.join(packDir, 'export');
    const comp = await runCompiler([pack, '--export', exportDir]);
    return {
      content: [{ type: 'text', text: comp.ok ? `Exported plugin to ${exportDir}` : `Export failed: ${comp.output}` }],
      structuredContent: { ok: comp.ok, exportDir, output: comp.output },
    };
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('theme-studio failed:', err);
  process.exit(1);
});
