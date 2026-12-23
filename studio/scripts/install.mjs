import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoDir = path.resolve(__dirname, '..', '..');
const distDir = path.resolve(__dirname, '..', 'dist');
const skillSrc = path.resolve(__dirname, '..', 'skill', 'SKILL.md');
const pluginDir = process.env.ANTIGRAVITY_PLUGINS_DIR
  ? path.join(process.env.ANTIGRAVITY_PLUGINS_DIR, 'theme-studio')
  : path.join(os.homedir(), '.gemini', 'config', 'plugins', 'theme-studio');

fs.mkdirSync(path.join(pluginDir, 'assets'), { recursive: true });
fs.mkdirSync(path.join(pluginDir, 'studio'), { recursive: true });
fs.mkdirSync(path.join(pluginDir, 'skills', 'theme-studio'), { recursive: true });

const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect x="12" y="12" width="104" height="104" rx="24" fill="#0d1117" stroke="#60a5fa" stroke-width="4"/><circle cx="48" cy="48" r="14" fill="#4fc3f7"/><circle cx="80" cy="48" r="14" fill="#f25c54"/><circle cx="48" cy="80" r="14" fill="#0f766e"/><circle cx="80" cy="80" r="14" fill="#fbbf24"/></svg>\n`;
fs.writeFileSync(path.join(pluginDir, 'assets', 'logo.svg'), logo, 'utf-8');

fs.writeFileSync(path.join(pluginDir, 'plugin.json'), JSON.stringify({
  name: 'theme-studio',
  displayName: 'Theme Studio',
  description: 'Universal cross-platform Antigravity Theme Studio (Windows/macOS/Linux): browse all installed themes, live-preview Chat & Home, edit colors with live WCAG AA checks, upload backgrounds/mascots/audio, and export plugins.',
  logo: 'assets/logo.svg',
  version: '1.0.0',
  suggestedPrompts: [
    'Open Theme Studio to browse and live-edit all my installed themes',
    'Create a new standalone theme in Theme Studio',
    'Export a theme plugin folder from Theme Studio',
  ],
}, null, 2) + '\n', 'utf-8');

fs.writeFileSync(path.join(pluginDir, 'mcp_config.json'), JSON.stringify({
  mcpServers: {
    studio: {
      command: 'node',
      args: ['${PLUGIN_ROOT}/studio/server.cjs'],
    },
  },
}, null, 2) + '\n', 'utf-8');

fs.writeFileSync(path.join(pluginDir, 'hooks.json'), JSON.stringify({
  'theme-studio-round-robin': {
    SessionStart: [
      {
        type: 'command',
        command: 'node ./studio/rotate.cjs',
        timeout: 10,
      },
    ],
  },
}, null, 2) + '\n', 'utf-8');

for (const file of ['server.cjs', 'rotate.cjs', 'ui.html']) {
  const src = path.join(distDir, file);
  const dst = path.join(pluginDir, 'studio', file);
  const tmp = `${dst}.tmp`;
  fs.copyFileSync(src, tmp);
  fs.renameSync(tmp, dst);
}

for (const [src, dst] of [
  [skillSrc, path.join(pluginDir, 'skills', 'theme-studio', 'SKILL.md')],
  [path.join(repoDir, 'README.md'), path.join(pluginDir, 'README.md')],
  [path.join(repoDir, 'AGENT_GUIDE.md'), path.join(pluginDir, 'AGENT_GUIDE.md')],
]) {
  if (fs.existsSync(src)) {
    const tmp = `${dst}.tmp`;
    fs.copyFileSync(src, tmp);
    fs.renameSync(tmp, dst);
  }
}

console.log(JSON.stringify({ ok: true, pluginDir }, null, 2));
