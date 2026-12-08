import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'docs', 'design', 'living-config-lab');
const outPath = path.join(root, 'docs', 'design', 'THIS_LIFE_living_config_lab_v02.html');

const shell = fs.readFileSync(path.join(srcDir, 'shell.html'), 'utf8');
const css = fs.readFileSync(path.join(srcDir, 'styles.css'), 'utf8');
const jsFiles = [
  'data-research.js',
  'instruments-a.js',
  'instruments-b.js',
  'simulator.js',
  'app.js'
];
const js = jsFiles.map((f) => `// === ${f} ===\n` + fs.readFileSync(path.join(srcDir, f), 'utf8')).join('\n\n');

const html = shell
  .replace('/*__INLINE_CSS__*/', () => css)
  .replace('/*__INLINE_JS__*/', () => js);

fs.writeFileSync(outPath, html, 'utf8');
console.log(`Built ${outPath} (${Buffer.byteLength(html, 'utf8')} bytes)`);
