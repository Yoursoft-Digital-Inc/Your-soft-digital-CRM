// Read-only palette checks. Run: node scripts/brand-contrast-check.mjs
import { readFile } from 'node:fs/promises';
import process from 'node:process';

const minimumContrast = 4.5;
const brandColors = {
  '--brand-blue': '#01ace2',
  '--brand-green': '#67b52f',
  '--brand-orange': '#f87b01',
  '--brand-yellow': '#fdbf02',
};

function parseRootProperties(css) {
  const properties = new Map();
  const uncommented = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, block] of uncommented.matchAll(/:root\s*\{([^{}]*)\}/g)) {
    for (const [, name, value] of block.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)(?:;|$)/g)) {
      properties.set(name, value.trim());
    }
  }
  if (!properties.size) throw new Error('No simple :root custom properties found.');
  return properties;
}

function resolveHex(properties, value, trail = []) {
  if (value.startsWith('--')) {
    if (trail.includes(value)) throw new Error(`Circular alias: ${[...trail, value].join(' → ')}`);
    if (!properties.has(value)) throw new Error(`Missing property: ${value}`);
    return resolveHex(properties, properties.get(value), [...trail, value]);
  }
  const alias = value.match(/^var\(\s*(--[\w-]+)\s*\)$/);
  if (alias) return resolveHex(properties, alias[1], trail);
  const hex = value.toLowerCase();
  if (/^#[\da-f]{6}$/.test(hex)) return hex;
  if (/^#[\da-f]{3}$/.test(hex)) return `#${[...hex.slice(1)].map((digit) => digit.repeat(2)).join('')}`;
  throw new Error(`Expected an opaque hex color or simple var alias, received: ${value}`);
}

function luminance(hex) {
  const channels = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrastRatio(foreground, background) {
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

try {
  const css = await readFile(new URL('../src/index.css', import.meta.url), 'utf8');
  const properties = parseRootProperties(css);
  let checks = 0;
  let failures = 0;
  const check = (label, run) => {
    checks += 1;
    try {
      const { passed, detail } = run();
      if (!passed) failures += 1;
      console.log(`${passed ? 'PASS' : 'FAIL'} ${label}: ${detail}`);
    } catch (error) {
      failures += 1;
      console.error(`FAIL ${label}: ${error.message}`);
    }
  };

  for (const [name, expected] of Object.entries(brandColors)) {
    check(name, () => {
      const actual = resolveHex(properties, name);
      return { passed: actual === expected, detail: `${actual} (expected ${expected})` };
    });
  }

  const pairs = [
    ['Body on white', '--text-primary', '#fff'],
    ['Body on page', '--text-primary', '--bg-primary'],
    ['Secondary on white', '--text-secondary', '#fff'],
    ['Secondary on page', '--text-secondary', '--bg-primary'],
    ...['blue', 'green', 'orange', 'yellow'].map((color) => [
      `${color} ink on soft`, `--${color}-ink`, `--${color}-soft`,
    ]),
    ['White on accent', '#fff', '--accent'],
    ['White on accent hover', '#fff', '--accent-hover'],
  ];
  for (const [label, foreground, background] of pairs) {
    check(label, () => {
      const foregroundHex = resolveHex(properties, foreground);
      const backgroundHex = resolveHex(properties, background);
      const ratio = contrastRatio(foregroundHex, backgroundHex);
      return {
        passed: ratio >= minimumContrast,
        detail: `${ratio.toFixed(2)}:1 (${foregroundHex} / ${backgroundHex}; minimum ${minimumContrast}:1)`,
      };
    });
  }

  console.log(`\n${checks - failures}/${checks} palette checks passed.`);
  if (failures) process.exitCode = 1;
} catch (error) {
  console.error(`Unable to check brand contrast: ${error.message}`);
  process.exitCode = 1;
}
