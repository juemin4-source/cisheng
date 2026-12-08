import { readFileSync, writeFileSync } from 'node:fs';

const input = new URL('../docs/design/this-life.tokens.json', import.meta.url);
const output = new URL('../docs/design/this-life.tokens.css', import.meta.url);
const source = JSON.parse(readFileSync(input, 'utf8'));
const types = new Set(['color', 'dimension', 'shadow', 'duration', 'number', 'fontFamily', 'fontWeight']);
const tokens = new Map();
const names = new Set();
const refPattern = /^\{([\w.-]+)\}$/;
const cssName = path => `--tl-${path.replaceAll('.', '-')}`;

function visit(node, path = [], inheritedType) {
  const type = node.$type ?? inheritedType;
  const key = path.join('.');
  if ('$value' in node) {
    const value = node.$value;
    if (!types.has(type) || (typeof value !== 'string' && typeof value !== 'number') ||
        String(value).trim() === '' || /[;\r\n]/.test(value) ||
        (/[{}]/.test(value) && !refPattern.test(value))) {
      throw new Error(`Invalid token: ${key}`);
    }
    if (names.has(cssName(key))) throw new Error(`Colliding CSS variable: ${key}`);
    names.add(cssName(key));
    tokens.set(key, { value, type });
    return;
  }
  for (const [name, child] of Object.entries(node)) {
    if (name.startsWith('$')) continue;
    if (!/^[a-z\d]+(?:-[a-z\d]+)*$/.test(name) || !child || typeof child !== 'object' || Array.isArray(child)) {
      throw new Error(`Invalid token path: ${[...path, name].join('.')}`);
    }
    visit(child, [...path, name], type);
  }
}

function resolve(key, visited = new Set()) {
  const token = tokens.get(key);
  if (!token) throw new Error(`Missing token: ${key}`);
  if (visited.has(key)) throw new Error(`Circular reference: ${key}`);
  const match = String(token.value).match(refPattern);
  if (!match) return token;
  visited.add(key);
  const target = resolve(match[1], visited);
  if (token.type !== target.type) throw new Error(`Mismatched token types: ${key} -> ${match[1]}`);
  return target;
}

function luminance(hex) {
  if (!/^#[\da-f]{6}$/i.test(hex)) throw new Error(`Contrast check requires opaque hex: ${hex}`);
  const rgb = hex.slice(1).match(/../g).map(part => parseInt(part, 16) / 255)
    .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

visit(source);
const declarations = Array.from(tokens, ([key, { value }]) => {
  resolve(key);
  const match = String(value).match(refPattern);
  return `  ${cssName(key)}: ${match ? `var(${cssName(match[1])})` : value};`;
});
const checks = source.$extensions['this-life'].contrastChecks;
for (const [fg, bg, threshold] of checks) {
  const [a, b] = [fg, bg].map(key => {
    const token = resolve(key);
    if (token.type !== 'color') throw new Error(`Contrast check requires a color token: ${key}`);
    return luminance(token.value);
  });
  const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  if (contrast < threshold) throw new Error(`${fg} on ${bg}: ${contrast.toFixed(2)} < ${threshold}`);
  console.log(`${contrast.toFixed(2)}:1  ${fg} / ${bg}`);
}
const css = `/* Generated from this-life.tokens.json by scripts/build-visual-tokens.mjs. */\n.tl-spec {\n${declarations.join('\n')}\n}\n`;
if (process.argv.includes('--check')) {
  if (readFileSync(output, 'utf8') !== css) throw new Error('Generated CSS differs; run node scripts/build-visual-tokens.mjs');
} else {
  writeFileSync(output, css);
}
console.log(`${tokens.size} tokens · ${checks.length} contrast pairs passed${process.argv.includes('--check') ? ' · CSS in sync' : ''}`);
