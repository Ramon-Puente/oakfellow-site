#!/usr/bin/env node
/**
 * Generates every derived brand asset from the single source mark at
 * brand/source/oakfellow-logo.svg. Re-run with `npm run brand` after changing
 * the source logo, colors or wordmark settings. Outputs are committed so the
 * site build never depends on this script.
 *
 * Outputs:
 *   src/components/brand/logo-svgs.ts   inline SVG bodies for <Logo />
 *   public/brand/*                      downloadable logo files (SVG + PNG)
 *   public/favicon.svg, favicon.ico, apple-touch-icon.png, icon-*.png
 *   public/site.webmanifest
 *   public/og/default.png               default social sharing image
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';
import opentype from 'opentype.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const r = (...p) => path.join(root, ...p);

const COLORS = {
  forest: '#263E33',
  sage: '#83917D',
  ivory: '#F7F5EE',
  charcoal: '#252925',
  brass: '#B49A65',
  stone: '#E4E2DA',
  white: '#FFFFFF',
};

const WORDMARK = { text: 'OAKFELLOW', letterSpacing: 0.14 };
const DESCRIPTOR = { text: 'FINANCE · DATA · OPERATIONS', letterSpacing: 0.24 };

// ---------------------------------------------------------------------------
// Source mark
// ---------------------------------------------------------------------------

const sourceSvg = await readFile(r('brand/source/oakfellow-logo.svg'), 'utf8');
const iconD = sourceSvg.match(/\sd="([^"]+)"/)?.[1];
if (!iconD) throw new Error('Could not find path data in brand/source/oakfellow-logo.svg');

// Tight bounding box of the mark, measured by rasterising at 1 unit = 1 px.
const trimmed = await sharp(Buffer.from(sourceSvg), { density: 72 })
  .trim()
  .toBuffer({ resolveWithObject: true });
const ICON = {
  x: -trimmed.info.trimOffsetLeft,
  y: -trimmed.info.trimOffsetTop,
  w: trimmed.info.width,
  h: trimmed.info.height,
};

// ---------------------------------------------------------------------------
// Text → outlined paths
// ---------------------------------------------------------------------------

async function loadFont(relPath) {
  const buf = await readFile(r('node_modules', relPath));
  return opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

const serifSemibold = await loadFont('@fontsource/source-serif-4/files/source-serif-4-latin-600-normal.woff');
const serifRegular = await loadFont('@fontsource/source-serif-4/files/source-serif-4-latin-400-normal.woff');
const sansMedium = await loadFont('@fontsource/inter/files/inter-latin-500-normal.woff');

/**
 * Outlines `text` so its cap height equals `capHeight` units with the
 * baseline at y = 0. Returns path data plus the visible extents.
 */
function outlineText(font, text, { capHeight, letterSpacing = 0 }) {
  const fontCap = font.tables.os2?.sCapHeight || font.unitsPerEm * 0.7;
  const fontSize = (capHeight / fontCap) * font.unitsPerEm;
  const p = font.getPath(text, 0, 0, fontSize, { kerning: true, letterSpacing });
  const bb = p.getBoundingBox();
  return { d: p.toPathData(2), x1: bb.x1, x2: bb.x2, width: bb.x2 - bb.x1, capHeight, fontSize };
}

const fmt = (n) => Number(n.toFixed(2));
const iconPath = (x, y, height, cls = 'logo-mark', fill = '') => {
  const s = height / ICON.h;
  const fillAttr = fill ? ` fill="${fill}"` : '';
  return `<path class="${cls}"${fillAttr} transform="translate(${fmt(x - ICON.x * s)} ${fmt(y - ICON.y * s)}) scale(${fmt(s * 1e4) / 1e4})" d="${iconD}"/>`;
};
const textPath = (t, x, baseline, cls = 'logo-type', fill = '') => {
  const fillAttr = fill ? ` fill="${fill}"` : '';
  return `<path class="${cls}"${fillAttr} transform="translate(${fmt(x - t.x1)} ${fmt(baseline)})" d="${t.d}"/>`;
};

// ---------------------------------------------------------------------------
// Lockups (units: wordmark cap height = 100)
// ---------------------------------------------------------------------------

const CAP = 100;
const word = outlineText(serifSemibold, WORDMARK.text, {
  capHeight: CAP,
  letterSpacing: WORDMARK.letterSpacing,
});
const desc = outlineText(sansMedium, DESCRIPTOR.text, {
  capHeight: 25,
  letterSpacing: DESCRIPTOR.letterSpacing,
});

function buildLockups(fills = {}) {
  const mark = fills.mark ?? '';
  const type = fills.type ?? '';
  const out = {};

  // Icon only
  {
    const h = ICON.h;
    const w = ICON.w;
    out.icon = { width: w, height: h, body: iconPath(0, 0, h, 'logo-mark', mark) };
  }

  // Horizontal: icon + wordmark, wordmark optically centred on the icon.
  {
    const iconH = CAP * 2.1;
    const iconW = iconH * (ICON.w / ICON.h);
    const gap = CAP * 0.75;
    const textX = iconW + gap;
    const baseline = iconH / 2 + CAP / 2;
    const width = textX + word.width;
    out.horizontal = {
      width: fmt(width),
      height: fmt(iconH),
      body: iconPath(0, 0, iconH, 'logo-mark', mark) + textPath(word, textX, baseline, 'logo-type', type),
    };
  }

  // Horizontal with descriptor line beneath the wordmark.
  {
    const iconH = CAP * 2.4;
    const iconW = iconH * (ICON.w / ICON.h);
    const gap = CAP * 0.8;
    const textX = iconW + gap;
    const lineGap = CAP * 0.62;
    const blockH = CAP + lineGap + desc.capHeight;
    const top = (iconH - blockH) / 2;
    const wordBaseline = top + CAP;
    const descBaseline = wordBaseline + lineGap + desc.capHeight;
    const descScale = word.width / desc.width;
    const descFitted =
      descScale < 1
        ? outlineText(sansMedium, DESCRIPTOR.text, {
            capHeight: desc.capHeight * descScale,
            letterSpacing: DESCRIPTOR.letterSpacing,
          })
        : desc;
    const width = textX + Math.max(word.width, descFitted.width);
    out.horizontalDescriptor = {
      width: fmt(width),
      height: fmt(iconH),
      body:
        iconPath(0, 0, iconH, 'logo-mark', mark) +
        textPath(word, textX, wordBaseline, 'logo-type', type) +
        textPath(descFitted, textX, descBaseline, 'logo-descriptor', fills.descriptor ?? type),
    };
  }

  // Stacked: icon centred above wordmark.
  {
    const iconH = CAP * 3.2;
    const iconW = iconH * (ICON.w / ICON.h);
    const width = Math.max(iconW, word.width);
    const gap = CAP * 0.7;
    const baseline = iconH + gap + CAP;
    out.stacked = {
      width: fmt(width),
      height: fmt(baseline),
      body:
        iconPath((width - iconW) / 2, 0, iconH, 'logo-mark', mark) +
        textPath(word, (width - word.width) / 2, baseline, 'logo-type', type),
    };
  }

  return out;
}

const svgDoc = (l, title, pad = 0) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${fmt(l.width + pad * 2)} ${fmt(l.height + pad * 2)}" role="img" aria-label="${title}"><title>${title}</title>${l.body}</svg>\n`;

// ---------------------------------------------------------------------------
// Write outputs
// ---------------------------------------------------------------------------

await mkdir(r('src/components/brand'), { recursive: true });
await mkdir(r('public/brand'), { recursive: true });
await mkdir(r('public/og'), { recursive: true });

// 1. Inline SVG bodies for the <Logo /> component (colour via CSS classes).
const inline = buildLockups();
const ts = `// Generated by scripts/generate-brand-assets.mjs — do not edit by hand.
export interface LogoSvg {
  width: number;
  height: number;
  body: string;
}

export const logoSvgs = ${JSON.stringify(inline, null, 2)} as const satisfies Record<string, LogoSvg>;

export type LogoVariant = keyof typeof logoSvgs;
`;
await writeFile(r('src/components/brand/logo-svgs.ts'), ts);

// 2. Downloadable colour variants.
const variants = {
  'on-light': { mark: COLORS.forest, type: COLORS.charcoal, descriptor: COLORS.forest },
  'on-dark': { mark: COLORS.ivory, type: COLORS.ivory, descriptor: COLORS.stone },
  'mono-charcoal': { mark: COLORS.charcoal, type: COLORS.charcoal },
  'mono-white': { mark: COLORS.white, type: COLORS.white },
};
for (const [name, fills] of Object.entries(variants)) {
  const l = buildLockups(fills);
  for (const [kind, lockup] of Object.entries(l)) {
    const file = `oakfellow-${kind.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}-${name}.svg`;
    await writeFile(r('public/brand', file), svgDoc(lockup, 'Oakfellow', 0));
  }
}

// High-resolution PNGs of the primary lockups.
const pngJobs = [
  ['oakfellow-horizontal-on-light.svg', 'oakfellow-horizontal-on-light.png', 2400],
  ['oakfellow-horizontal-on-dark.svg', 'oakfellow-horizontal-on-dark.png', 2400],
  ['oakfellow-icon-on-light.svg', 'oakfellow-icon-on-light.png', 1024],
  ['oakfellow-icon-on-dark.svg', 'oakfellow-icon-on-dark.png', 1024],
];
for (const [src, dest, width] of pngJobs) {
  const svg = await readFile(r('public/brand', src), 'utf8');
  const viewBoxWidth = Number(svg.match(/viewBox="[^ ]+ [^ ]+ ([^ ]+) /)?.[1]);
  const density = Math.ceil((72 * width * 1.5) / viewBoxWidth);
  await sharp(Buffer.from(svg), { density }).resize({ width }).png().toFile(r('public/brand', dest));
}

// 3. App icons: ivory mark on a forest tile, legible in light and dark browser UI.
function tileSvg(size, { radius = 0.18, padding = 0.2 } = {}) {
  const inner = size * (1 - padding * 2);
  const iconW = inner;
  const iconH = inner * (ICON.h / ICON.w);
  const x = (size - iconW) / 2;
  const y = (size - iconH) / 2;
  const rx = radius ? ` rx="${fmt(size * radius)}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}"${rx} fill="${COLORS.forest}"/>${iconPath(x, y, iconH, 'm', COLORS.ivory)}</svg>`;
}

await writeFile(r('public/favicon.svg'), tileSvg(64, { radius: 0.2, padding: 0.17 }) + '\n');
const png = (svg, size) => sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toBuffer();
await writeFile(r('public/apple-touch-icon.png'), await png(tileSvg(180, { radius: 0, padding: 0.2 }), 180));
await writeFile(r('public/icon-192.png'), await png(tileSvg(192, { radius: 0, padding: 0.22 }), 192));
await writeFile(r('public/icon-512.png'), await png(tileSvg(512, { radius: 0, padding: 0.22 }), 512));

// favicon.ico containing 16, 32 and 48 px PNG images.
{
  const sizes = [16, 32, 48];
  const images = await Promise.all(sizes.map((s) => png(tileSvg(64, { radius: 0.2, padding: 0.15 }), s)));
  const header = Buffer.alloc(6 + sizes.length * 16);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((s, i) => {
    const e = 6 + i * 16;
    header.writeUInt8(s, e);
    header.writeUInt8(s, e + 1);
    header.writeUInt8(0, e + 2);
    header.writeUInt8(0, e + 3);
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(images[i].length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += images[i].length;
  });
  await writeFile(r('public/favicon.ico'), Buffer.concat([header, ...images]));
}

await writeFile(
  r('public/site.webmanifest'),
  JSON.stringify(
    {
      name: 'Oakfellow',
      short_name: 'Oakfellow',
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
      theme_color: COLORS.forest,
      background_color: COLORS.ivory,
      display: 'browser',
    },
    null,
    2,
  ) + '\n',
);

// 4. Default social sharing image (1200 × 630).
{
  const W = 1200;
  const H = 630;
  const M = 88;
  const ogWord = outlineText(serifSemibold, WORDMARK.text, {
    capHeight: 30,
    letterSpacing: WORDMARK.letterSpacing,
  });
  const line1 = outlineText(serifRegular, 'Better systems.', { capHeight: 58 });
  const line2 = outlineText(serifRegular, 'Stronger businesses.', { capHeight: 58 });
  const ogDesc = outlineText(sansMedium, DESCRIPTOR.text, {
    capHeight: 15,
    letterSpacing: DESCRIPTOR.letterSpacing,
  });
  const iconH = 64;
  const iconW = iconH * (ICON.w / ICON.h);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${COLORS.forest}"/>
  ${iconPath(M, M, iconH, 'm', COLORS.ivory)}
  ${textPath(ogWord, M + iconW + 24, M + iconH / 2 + 15, 't', COLORS.ivory)}
  ${textPath(line1, M, 330, 't', COLORS.ivory)}
  ${textPath(line2, M, 418, 't', COLORS.ivory)}
  <rect x="${M}" y="${H - M - 44}" width="56" height="2" fill="${COLORS.brass}"/>
  ${textPath(ogDesc, M, H - M, 't', COLORS.stone)}
</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(r('public/og/default.png'));
  await writeFile(r('brand/og-default.svg'), svg + '\n');
}

console.log('Brand assets generated:', {
  iconBox: ICON,
  wordmarkWidth: fmt(word.width),
});
