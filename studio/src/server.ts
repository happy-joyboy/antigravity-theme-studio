import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import {
  AUDIO_EXTS,
  IMG_EXTS,
  MASCOT_EXTS,
  MIME_BY_EXT,
  RESERVED_LABELS,
  STARTER_TEMPLATES,
  atomicWrite,
  compileTheme,
  computeContrast,
  copyDirClean,
  createTheme,
  deleteTheme,
  findThemeFile,
  getPluginsDir,
  listAllThemes,
  loadLastActive,
  loadStudioSettings,
  pushSnapshot,
  readThemeState,
  rollbackSnapshot,
  safePluginPath,
  safeSegment,
  saveLastActive,
  saveStudioSettings,
} from './compiler';

const APP_URI = 'ui://theme-studio/app.html';
const UI_HTML_PATH = path.join(__dirname, 'ui.html');

function listDir(dir: string, exts: Set<string>): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => exts.has(path.extname(f).toLowerCase())).sort();
}

const server = new McpServer({ name: 'theme-studio', version: '1.0.0' });

server.registerResource(
  'theme-studio-ui',
  APP_URI,
  {
    title: 'Theme Studio',
    description: 'Universal cross-platform Antigravity Theme Studio',
    mimeType: 'text/html;profile=mcp-app',
    _meta: { ui: { prefersBorder: false } },
  },
  async () => ({
    contents: [{ uri: APP_URI, mimeType: 'text/html;profile=mcp-app', text: fs.readFileSync(UI_HTML_PATH, 'utf-8') }],
  }),
);

function buildOpenResult(viewMode: 'studio' | 'quick') {
  const themes = listAllThemes();
  const last = loadLastActive();
  const remembered = last ? readThemeState(last.pluginDir, last.themeId) : null;
  const active = remembered || (themes[0] ? readThemeState(themes[0].pluginDir, themes[0].themeId) : null);
  const starters = Object.entries(STARTER_TEMPLATES).map(([id, t]) => ({
    id, label: t.label, desc: t.desc, mode: t.mode,
    swatch: [t.seeds.background, t.seeds.primary, t.seeds.foreground],
  }));
  return {
    content: [{ type: 'text', text: `Theme ${viewMode === 'quick' ? 'Quick Panel' : 'Studio'} ready. Found ${themes.length} installed theme(s).` }],
    structuredContent: { pluginsDir: getPluginsDir(), themes, active, starters, viewMode },
  };
}

server.registerTool(
  'open_theme_studio',
  {
    title: 'Theme Studio',
    description: 'Open the full Theme Studio window to browse, live-preview, edit, create, and export Antigravity themes.',
    inputSchema: {},
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'global', title: 'Theme Studio' },
        ],
      },
    },
  },
  async () => buildOpenResult('studio'),
);

server.registerTool(
  'open_theme_quick_panel',
  {
    title: 'Theme Quick Panel',
    description: 'Open the compact Side Panel quick customizer for the currently running Antigravity theme.',
    inputSchema: {},
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'Theme Quick Panel', hideFloatingComposer: true },
        ],
      },
    },
  },
  async () => buildOpenResult('quick'),
);

server.registerTool(
  'ts_get_theme',
  {
    title: 'Get theme state',
    inputSchema: { pluginDir: z.string(), themeId: z.string() },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  async ({ pluginDir, themeId }) => {
    const active = readThemeState(pluginDir, themeId);
    if (!active) return { isError: true, content: [{ type: 'text', text: 'Theme not found.' }] };
    saveLastActive(pluginDir, themeId);
    return {
      content: [{ type: 'text', text: `Loaded ${active.theme.label || themeId}` }],
      structuredContent: { pluginsDir: getPluginsDir(), themes: listAllThemes(), active },
    };
  },
);

server.registerTool(
  'ts_create_theme',
  {
    title: 'Create standalone or pack theme',
    inputSchema: {
      name: z.string().min(1).max(64),
      modeType: z.enum(['standalone', 'pack']),
      targetPack: z.string().optional(),
      starter: z.string().default('midnight'),
      sourcePlugin: z.string().optional(),
      sourceThemeId: z.string().optional(),
      mode: z.enum(['dark', 'light']).optional(),
      seeds: z.record(z.string()).optional(),
      syntax: z.record(z.string()).optional(),
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  async (args) => {
    const created = createTheme(args);
    if (!created.ok || !created.pluginDir || !created.themeId) {
      return { isError: true, content: [{ type: 'text', text: created.error || 'Create failed.' }] };
    }
    saveLastActive(created.pluginDir, created.themeId);
    return {
      content: [{ type: 'text', text: `Created "${args.name}" at ${created.savedPath}` }],
      structuredContent: {
        pluginsDir: getPluginsDir(),
        themes: listAllThemes(),
        active: readThemeState(created.pluginDir, created.themeId),
        savedPath: created.savedPath,
      },
    };
  },
);

server.registerTool(
  'ts_save_theme',
  {
    title: 'Save theme changes',
    inputSchema: {
      pluginDir: z.string(),
      themeId: z.string(),
      mode: z.enum(['dark', 'light']).optional(),
      seeds: z.record(z.string()).optional(),
      syntax: z.record(z.string()).optional(),
      studio: z.record(z.any()).optional(),
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  async ({ pluginDir, themeId, mode, seeds, syntax, studio }) => {
    const pPath = safePluginPath(pluginDir);
    if (!pPath) return { isError: true, content: [{ type: 'text', text: 'Plugin not found.' }] };
    const found = findThemeFile(pPath, themeId);
    if (!found) return { isError: true, content: [{ type: 'text', text: 'Theme not found.' }] };

    pushSnapshot(pPath, `Before saving ${themeId}`);
    if (mode || seeds || syntax) {
      const nextTheme = { ...found.data };
      if (mode) nextTheme.mode = mode;
      if (seeds) nextTheme.seeds = { ...(nextTheme.seeds || {}), ...seeds };
      if (syntax) nextTheme.syntax = { ...(nextTheme.syntax || {}), ...syntax };
      atomicWrite(found.fullPath, JSON.stringify(nextTheme, null, 2) + '\n');
    }
    if (studio) {
      saveStudioSettings(pPath, { ...loadStudioSettings(pPath, themeId), ...studio }, themeId);
    }
    const comp = compileTheme(pPath, themeId);
    if (!comp.ok) return { isError: true, content: [{ type: 'text', text: comp.error || 'Compile failed.' }] };
    saveLastActive(pluginDir, themeId);
    const note = comp.warnings?.length ? `Saved & compiled with warning: ${comp.warnings.join(' ')}` : 'Saved & compiled.';
    return {
      content: [{ type: 'text', text: note }],
      structuredContent: {
        pluginsDir: getPluginsDir(),
        themes: listAllThemes(),
        active: readThemeState(pluginDir, themeId),
        warnings: comp.warnings || [],
      },
    };
  },
);

server.registerTool(
  'ts_save_as_new',
  {
    title: 'Save current edits as a new theme',
    inputSchema: {
      pluginDir: z.string(),
      sourceThemeId: z.string(),
      newName: z.string().min(1).max(64),
      modeType: z.enum(['standalone', 'pack']).default('standalone'),
      mode: z.enum(['dark', 'light']).optional(),
      seeds: z.record(z.string()).optional(),
      syntax: z.record(z.string()).optional(),
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  async ({ pluginDir, sourceThemeId, newName, modeType, mode, seeds, syntax }) => {
    const trimmed = newName.trim();
    if (RESERVED_LABELS.has(trimmed.toLowerCase())) {
      return { isError: true, content: [{ type: 'text', text: `"${trimmed}" conflicts with a built-in theme label.` }] };
    }
    const created = createTheme({
      name: trimmed,
      modeType,
      targetPack: modeType === 'pack' ? pluginDir : undefined,
      starter: 'current',
      sourcePlugin: pluginDir,
      sourceThemeId,
      mode,
      seeds,
      syntax,
    });
    if (!created.ok || !created.pluginDir || !created.themeId) {
      return { isError: true, content: [{ type: 'text', text: created.error || 'Save As New failed.' }] };
    }
    saveLastActive(created.pluginDir, created.themeId);
    return {
      content: [{ type: 'text', text: `Saved new theme at ${created.savedPath}` }],
      structuredContent: {
        pluginsDir: getPluginsDir(),
        themes: listAllThemes(),
        active: readThemeState(created.pluginDir, created.themeId),
        savedPath: created.savedPath,
      },
    };
  },
);

server.registerTool(
  'ts_rollback',
  {
    title: 'Rollback to previous JSON snapshot',
    inputSchema: { pluginDir: z.string(), themeId: z.string() },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  async ({ pluginDir, themeId }) => {
    const pPath = safePluginPath(pluginDir);
    if (!pPath) return { isError: true, content: [{ type: 'text', text: 'Plugin not found.' }] };
    const rb = rollbackSnapshot(pPath);
    if (!rb.ok) return { isError: true, content: [{ type: 'text', text: rb.error || 'Rollback failed.' }] };
    // Only recompile if a wallpaper referenced by the restored JSON is missing on disk;
    // otherwise preserve the exact restored theme JSON (e.g. external Rain98 SVGs).
    const restored = findThemeFile(pPath, themeId);
    const wpEntries = Object.values((restored?.data?.wallpapers || {}) as Record<string, any>);
    const needsCompile = !restored || wpEntries.some((w) => {
      if (!w || typeof w.src !== 'string') return false;
      const abs = path.resolve(pPath, w.src);
      return !abs.startsWith(pPath + path.sep) || !fs.existsSync(abs);
    });
    if (needsCompile) {
      const comp = compileTheme(pPath, themeId);
      if (!comp.ok) return { isError: true, content: [{ type: 'text', text: comp.error || 'Compile failed.' }] };
    }
    saveLastActive(pluginDir, themeId);
    return {
      content: [{ type: 'text', text: `Rolled back (${rb.note}).` }],
      structuredContent: {
        pluginsDir: getPluginsDir(),
        themes: listAllThemes(),
        active: readThemeState(pluginDir, themeId),
      },
    };
  },
);

server.registerTool(
  'ts_upload_asset',
  {
    title: 'Upload background, mascot, or audio asset',
    inputSchema: {
      pluginDir: z.string(),
      themeId: z.string(),
      kind: z.enum(['background', 'mascot', 'audio']),
      filename: z.string().optional(),
      base64: z.string().optional(),
      filePath: z.string().optional(),
      thumbBase64: z.string().optional(),
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  async ({ pluginDir, themeId, kind, filename, base64, filePath, thumbBase64 }) => {
    const pPath = safePluginPath(pluginDir);
    if (!pPath) return { isError: true, content: [{ type: 'text', text: 'Plugin not found.' }] };
    let raw: Buffer;
    let resolvedName = filename;
    if (filePath) {
      const abs = path.resolve(filePath);
      if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
        return { isError: true, content: [{ type: 'text', text: `Source file not found: ${abs}` }] };
      }
      raw = fs.readFileSync(abs);
      if (!resolvedName) resolvedName = path.basename(abs);
    } else if (base64) {
      raw = Buffer.from(base64.replace(/^data:[^;]+;base64,/, ''), 'base64');
    } else {
      return { isError: true, content: [{ type: 'text', text: 'Provide either base64 or filePath.' }] };
    }
    if (!resolvedName) return { isError: true, content: [{ type: 'text', text: 'Filename is required.' }] };

    const safe = safeSegment(resolvedName);
    const ext = path.extname(safe).toLowerCase();
    const allowed = kind === 'audio' ? AUDIO_EXTS : kind === 'mascot' ? MASCOT_EXTS : IMG_EXTS;
    if (!allowed.has(ext)) return { isError: true, content: [{ type: 'text', text: `Unsupported ${kind} type: ${ext}` }] };

    const maxBytes = kind === 'audio' ? 12 * 1024 * 1024 : 4 * 1024 * 1024;
    if (raw.length > maxBytes) return { isError: true, content: [{ type: 'text', text: `File exceeds size limit (${Math.round(raw.length / 1024)} KB > ${Math.round(maxBytes / 1024)} KB).` }] };

    const folder = kind === 'audio' ? 'audio' : kind === 'mascot' ? 'mascots' : 'gallery';
    const targetDir = path.join(pPath, 'assets', folder);
    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(path.join(targetDir, safe), raw);

    if (kind === 'background' && thumbBase64) {
      const thumbDir = path.join(targetDir, '.thumbs');
      fs.mkdirSync(thumbDir, { recursive: true });
      const tRaw = Buffer.from(thumbBase64.replace(/^data:[^;]+;base64,/, ''), 'base64');
      fs.writeFileSync(path.join(thumbDir, `${safe}.jpg`), tRaw);
    }

    let warnings: string[] = [];
    if (kind !== 'audio') {
      pushSnapshot(pPath, `Before uploading ${safe}`);
      const studio = loadStudioSettings(pPath, themeId);
      if (kind === 'background') {
        const files = listDir(targetDir, IMG_EXTS);
        studio.backgroundMode = 'gallery';
        studio.galleryIndex = Math.max(0, files.indexOf(safe));
        studio.chatBackdrop = 'image';
        if (studio.homeWallpaper === 'none') studio.homeWallpaper = 'image';
      } else {
        studio.mascotEnabled = true;
        studio.mascotFile = safe;
      }
      saveStudioSettings(pPath, studio, themeId);
      const comp = compileTheme(pPath, themeId);
      if (!comp.ok) return { isError: true, content: [{ type: 'text', text: comp.error || 'Compile failed.' }] };
      warnings = comp.warnings || [];
    }

    saveLastActive(pluginDir, themeId);
    return {
      content: [{ type: 'text', text: warnings.length ? `Uploaded ${safe} with warning: ${warnings.join(' ')}` : `Uploaded ${safe}.` }],
      structuredContent: {
        pluginsDir: getPluginsDir(),
        themes: listAllThemes(),
        active: readThemeState(pluginDir, themeId),
        warnings,
      },
    };
  },
);

server.registerTool(
  'ts_delete_asset',
  {
    title: 'Delete uploaded asset',
    inputSchema: { pluginDir: z.string(), themeId: z.string(), kind: z.enum(['background', 'mascot', 'audio']), filename: z.string() },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  async ({ pluginDir, themeId, kind, filename }) => {
    const pPath = safePluginPath(pluginDir);
    if (!pPath) return { isError: true, content: [{ type: 'text', text: 'Plugin not found.' }] };
    const safe = path.basename(filename);
    const folder = kind === 'audio' ? 'audio' : kind === 'mascot' ? 'mascots' : 'gallery';
    const targetDir = path.join(pPath, 'assets', folder);
    const full = path.join(targetDir, safe);
    if (fs.existsSync(full)) fs.unlinkSync(full);
    const thumb = path.join(targetDir, '.thumbs', `${safe}.jpg`);
    if (fs.existsSync(thumb)) fs.unlinkSync(thumb);

    if (kind !== 'audio') {
      const studio = loadStudioSettings(pPath, themeId);
      if (kind === 'background') {
        const rem = listDir(targetDir, IMG_EXTS);
        if (!rem.length) { studio.backgroundMode = 'default'; studio.galleryIndex = 0; }
        else if (studio.galleryIndex >= rem.length) studio.galleryIndex = 0;
      } else {
        const rem = listDir(targetDir, MASCOT_EXTS);
        if (studio.mascotFile === safe || !rem.length) {
          studio.mascotFile = rem[0] || '';
          if (!rem.length) studio.mascotEnabled = false;
        }
      }
      saveStudioSettings(pPath, studio, themeId);
      const comp = compileTheme(pPath, themeId);
      if (!comp.ok) return { isError: true, content: [{ type: 'text', text: comp.error || 'Compile failed.' }] };
    }

    return {
      content: [{ type: 'text', text: `Deleted ${safe}.` }],
      structuredContent: {
        pluginsDir: getPluginsDir(),
        themes: listAllThemes(),
        active: readThemeState(pluginDir, themeId),
      },
    };
  },
);

server.registerTool(
  'ts_get_asset',
  {
    title: 'Read asset as data URI',
    inputSchema: {
      pluginDir: z.string(),
      kind: z.enum(['background', 'mascot', 'audio', 'theme-home', 'theme-chat']),
      name: z.string().optional(),
      themeId: z.string().optional(),
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  async ({ pluginDir, kind, name, themeId }) => {
    const pPath = safePluginPath(pluginDir);
    if (!pPath) return { isError: true, content: [{ type: 'text', text: 'Plugin not found.' }] };
    let target: string | null = null;
    if ((kind === 'theme-home' || kind === 'theme-chat') && themeId) {
      const found = findThemeFile(pPath, themeId);
      const rel = kind === 'theme-chat' ? found?.data?.wallpapers?.chat?.src : found?.data?.wallpapers?.home?.src;
      if (rel) {
        const cand = path.resolve(pPath, rel);
        if (cand.startsWith(pPath + path.sep) && fs.existsSync(cand)) target = cand;
      }
    } else if (name) {
      const safe = path.basename(name);
      const folder = kind === 'audio' ? 'audio' : kind === 'mascot' ? 'mascots' : 'gallery';
      const thumb = kind === 'background' ? path.join(pPath, 'assets', folder, '.thumbs', `${safe}.jpg`) : '';
      const cand = path.join(pPath, 'assets', folder, safe);
      if (thumb && fs.existsSync(thumb)) target = thumb;
      else if (fs.existsSync(cand)) target = cand;
    }
    if (!target) return { isError: true, content: [{ type: 'text', text: 'Asset not found.' }] };
    const ext = path.extname(target).toLowerCase();
    const mime = ext === '.svg' ? 'image/svg+xml' : (MIME_BY_EXT[ext] || 'application/octet-stream');
    const dataUrl = `data:${mime};base64,${fs.readFileSync(target).toString('base64')}`;
    return { content: [{ type: 'text', text: 'Loaded asset' }], structuredContent: { dataUrl } };
  },
);

server.registerTool(
  'ts_export_theme',
  {
    title: 'Export standalone plugin folder',
    inputSchema: { pluginDir: z.string(), destDir: z.string().optional() },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  async ({ pluginDir, destDir }) => {
    const pPath = safePluginPath(pluginDir);
    if (!pPath) return { isError: true, content: [{ type: 'text', text: 'Plugin not found.' }] };
    const out = destDir ? path.resolve(destDir) : path.join(os.homedir(), 'themes', 'exports', pluginDir);
    if (out === pPath || out.startsWith(pPath + path.sep)) {
      return { isError: true, content: [{ type: 'text', text: 'Export destination cannot be inside the source plugin folder.' }] };
    }
    copyDirClean(pPath, out);
    return {
      content: [{ type: 'text', text: `Exported to ${out}` }],
      structuredContent: { ok: true, exportDir: out },
    };
  },
);

server.registerTool(
  'ts_validate_contrast',
  {
    title: 'Validate palette WCAG AA contrast before saving',
    inputSchema: {
      seeds: z.record(z.string()),
      syntax: z.record(z.string()).optional(),
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  async ({ seeds, syntax }) => {
    const contrast = computeContrast({ seeds, syntax: syntax || {} });
    const pass =
      contrast.bodyBg >= 4.5 &&
      contrast.bodyCard >= 4.5 &&
      contrast.primaryBtn >= 4.5 &&
      contrast.codeBg >= 3.0 &&
      contrast.linkBg >= 3.0;
    return {
      content: [{ type: 'text', text: pass ? 'Contrast passes WCAG AA.' : 'Contrast below WCAG AA threshold.' }],
      structuredContent: { pass, contrast },
    };
  },
);

server.registerTool(
  'ts_delete_theme',
  {
    title: 'Delete a theme variant (and plugin dir if empty)',
    inputSchema: { pluginDir: z.string(), themeId: z.string() },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  async ({ pluginDir, themeId }) => {
    const del = deleteTheme(pluginDir, themeId);
    if (!del.ok) return { isError: true, content: [{ type: 'text', text: del.error || 'Delete failed.' }] };
    return {
      content: [{ type: 'text', text: del.deletedPlugin ? `Deleted theme ${themeId} and empty plugin ${pluginDir}.` : `Deleted theme ${themeId} from ${pluginDir}.` }],
      structuredContent: { ...del, themes: listAllThemes() },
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
