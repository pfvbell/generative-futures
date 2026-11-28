/**
 * Generate every brand image the site needs from the mark's geometry
 * ("Forking Paths": one line forking into three, the upper branch in green).
 *
 * Runs automatically before each build via the `prebuild` npm script, and can
 * be run manually:  npm run assets
 *
 * Outputs (into /public):
 *   favicon.svg         scalable favicon
 *   favicon-32 / -16    PNG favicons (thicker strokes so they read when tiny)
 *   apple-touch-icon    180×180
 *   logo.png            512×512, Organization schema logo
 *   og-default.png      1200×630 social share card
 *
 * Text in the share card is converted to outlines with opentype.js from the
 * self-hosted @fontsource files, so it renders identically on any build
 * machine (no system fonts needed). Uses `sharp`, a dependency of Astro.
 */
import sharp from 'sharp';
import opentype from 'opentype.js';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const r = (p) => resolve(root, p);

const C = {
  ink: '#101418',
  paper: '#FAFAF7',
  grid: '#ECEDE8',
  signal: '#1E9E5A',
  signalDeep: '#13703F',
  muted: '#5B6168',
  trap: '#9AA0A6',
};

/** The mark, in its own 420×260 coordinate box (origin 50,120). */
function markPaths(stem, branch, sw = 24, dot = Math.max(sw * 1.3, 32)) {
  return `
    <path d="M64 262 H250 M250 262 L445 268 M250 262 C305 262 340 340 435 365" fill="none" stroke="${stem}" stroke-width="${sw}" stroke-linecap="round"/>
    <path d="M250 262 C310 262 340 175 445 148" fill="none" stroke="${branch}" stroke-width="${sw}" stroke-linecap="round"/>
    ${dot > 0 ? `<circle cx="445" cy="148" r="${dot}" fill="${branch}"/>` : ''}`;
}

/** Place the mark at (x, y) at a given width. */
function placeMark(x, y, width, stem, branch, sw, dot) {
  const s = width / 420;
  return `<g transform="translate(${x - 50 * s} ${y - 120 * s}) scale(${s})">${markPaths(stem, branch, sw, dot)}</g>`;
}

/**
 * An ink tile with the mark centred: favicons, app icons, logo. Small sizes
 * need thicker strokes and a smaller (or no) end dot to stay legible.
 */
function tileSvg(size, { radius = 0, pad = 0.17, sw = 26, dot } = {}) {
  const w = size * (1 - 2 * pad);
  const h = (w * 260) / 420;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <rect width="${size}" height="${size}" rx="${size * radius}" fill="${C.ink}"/>
    ${placeMark((size - w) / 2, (size - h) / 2, w, C.paper, C.signal, sw, dot)}
  </svg>`;
}

async function png(svg, out) {
  await sharp(Buffer.from(svg)).png().toFile(r(out));
  console.log(`✓ ${out}`);
}

async function loadFont(pkg, file) {
  const buf = await readFile(r(`node_modules/@fontsource/${pkg}/files/${file}`));
  return opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

function text(font, str, x, y, size, fill) {
  return `<path d="${font.getPath(str, x, y, size).toPathData(2)}" fill="${fill}"/>`;
}

async function shareCard() {
  const display = await loadFont('stardos-stencil', 'stardos-stencil-latin-400-normal.woff');
  const mono = await loadFont('atkinson-hyperlegible-mono', 'atkinson-hyperlegible-mono-latin-400-normal.woff');

  const W = 1200;
  const H = 630;
  // The homepage diagram, without its labels, scaled into a framed figure.
  const fig = { x: 740, y: 150, w: 400, h: 262 };
  const s = fig.w / 580;
  const diagram = `
    <rect x="${fig.x}" y="${fig.y}" width="${fig.w}" height="${fig.h}" fill="#FFFFFF" stroke="${C.ink}" stroke-width="2"/>
    <g transform="translate(${fig.x} ${fig.y}) scale(${s})">
      <path d="M20 190 H200" fill="none" stroke="${C.ink}" stroke-width="4"/>
      <circle cx="20" cy="190" r="7" fill="${C.ink}"/>
      <path d="M200 190 C240 190 250 44 290 40 M200 190 C240 190 250 324 290 328" fill="none" stroke="${C.trap}" stroke-width="3.5" stroke-dasharray="9 9"/>
      <circle cx="290" cy="40" r="6" fill="${C.trap}"/>
      <circle cx="290" cy="328" r="6" fill="${C.trap}"/>
      <path d="M200 190 H330 M330 190 C410 190 440 120 550 112 M330 190 C410 190 450 165 550 162 M330 190 C410 190 450 215 550 218 M330 190 C410 190 440 262 550 268" fill="none" stroke="${C.signal}" stroke-width="5" stroke-linecap="round"/>
      ${[112, 162, 218, 268].map((cy) => `<circle cx="550" cy="${cy}" r="8" fill="${C.signal}"/>`).join('')}
      <circle cx="200" cy="190" r="10" fill="#FFFFFF" stroke="${C.ink}" stroke-width="4"/>
    </g>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
        <path d="M24 0H0V24" fill="none" stroke="${C.grid}" stroke-width="1"/>
      </pattern>
    </defs>
    <rect width="${W}" height="${H}" fill="${C.paper}"/>
    <rect width="${W}" height="${H}" fill="url(#grid)"/>
    ${placeMark(72, 74, 84, C.ink, C.signal, 24)}
    ${text(display, 'Generative Futures', 178, 120, 46, C.ink)}
    ${text(mono, 'Escaping techno-determinism', 72, 286, 26, C.signalDeep)}
    ${text(display, 'Technologies are', 72, 388, 84, C.ink)}
    ${text(display, 'malleable.', 72, 478, 84, C.ink)}
    ${text(mono, 'Essays and podcasts by Phil Bell', 72, 566, 24, C.muted)}
    ${diagram}
  </svg>`;
  await png(svg, 'public/og-default.png');
}

async function run() {
  const favicon = tileSvg(64, { radius: 0.22, pad: 0.12, sw: 40, dot: 38 });
  await writeFile(r('public/favicon.svg'), favicon.replace(/\n\s*/g, ''));
  console.log('✓ public/favicon.svg');
  await png(tileSvg(32, { radius: 0.22, pad: 0.1, sw: 46, dot: 34 }), 'public/favicon-32.png');
  await png(tileSvg(16, { radius: 0.2, pad: 0.07, sw: 58, dot: 0 }), 'public/favicon-16.png');
  await png(tileSvg(180, { pad: 0.18, sw: 30 }), 'public/apple-touch-icon.png');
  await png(tileSvg(512, { pad: 0.17, sw: 26 }), 'public/logo.png');
  await shareCard();
  console.log('All brand assets generated.');
}

run().catch((err) => {
  // Don't hard-fail the build if generation hiccups; existing files remain.
  console.warn('⚠ Could not generate brand assets:', err.message);
});
