import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const distDir = path.join(root, 'dist');
fs.mkdirSync(distDir, { recursive: true });

await build({
  entryPoints: [path.join(root, 'src', 'server.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outfile: path.join(distDir, 'server.cjs'),
  logLevel: 'info',
});

await build({
  entryPoints: [path.join(root, 'src', 'rotate.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outfile: path.join(distDir, 'rotate.cjs'),
  logLevel: 'info',
});

const uiBuild = await build({
  entryPoints: [path.join(root, 'src', 'ui.ts')],
  bundle: true,
  platform: 'browser',
  target: 'es2022',
  format: 'iife',
  write: false,
  minify: true,
  logLevel: 'info',
});

const bundledJs = uiBuild.outputFiles[0].text;
const template = fs.readFileSync(path.join(root, 'src', 'ui.html'), 'utf-8');
const finalHtml = template.replace('/*__INLINE_APP_SCRIPT__*/', () => bundledJs);
fs.writeFileSync(path.join(distDir, 'ui.html'), finalHtml, 'utf-8');
console.log(`Built server.cjs, rotate.cjs, ui.html (${Buffer.byteLength(finalHtml, 'utf-8')} bytes)`);
