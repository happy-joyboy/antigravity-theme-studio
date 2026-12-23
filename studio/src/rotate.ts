import fs from 'node:fs';
import path from 'node:path';
import {
  IMG_EXTS,
  compileTheme,
  getPluginsDir,
  listAllThemes,
  loadStudioSettings,
  saveStudioSettings,
} from './compiler';

function main() {
  // Consume stdin cleanly for Antigravity SessionStart hook contract
  try { fs.readFileSync(0, 'utf-8'); } catch {}

  try {
    const pluginsDir = getPluginsDir();
    const all = listAllThemes();
    const byPlugin = new Map<string, string[]>();
    for (const t of all) {
      if (!byPlugin.has(t.pluginDir)) byPlugin.set(t.pluginDir, []);
      byPlugin.get(t.pluginDir)!.push(t.themeId);
    }

    for (const [pluginDir, themeIds] of byPlugin.entries()) {
      const pPath = path.join(pluginsDir, pluginDir);
      const studio = loadStudioSettings(pPath);
      if (!studio.roundRobin) continue;
      const galleryDir = path.join(pPath, 'assets', 'gallery');
      if (!fs.existsSync(galleryDir)) continue;
      const imgs = fs.readdirSync(galleryDir).filter((f) => IMG_EXTS.has(path.extname(f).toLowerCase())).sort();
      if (!imgs.length) continue;

      studio.galleryIndex = (studio.galleryIndex + 1) % imgs.length;
      studio.backgroundMode = 'gallery';
      saveStudioSettings(pPath, studio);
      for (const id of themeIds) {
        compileTheme(pPath, id);
      }
    }
  } catch {
    // Always fail open with valid empty protojson
  }

  process.stdout.write('{}\n');
}

main();
