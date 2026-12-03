/**
 * Shared card-art framing: a screenshot rising from the bottom edge of a
 * two-stop gradient with film grain. Used by generate/project-shots (through
 * the browser) and generate/publication-shots (through sharp).
 */
import sharp from 'sharp';

// [light, deep] gradient stops. Accent first so it lands on the most slugs.
export const PALETTE = [
  ['#8f9be0', '#4151b5'],
  ['#9fe3b0', '#2f8f5b'],
  ['#f2a65a', '#c2492f'],
  ['#c7b3f0', '#6a4bc4'],
  ['#8fd6dc', '#1f7a86'],
  ['#f4c76b', '#b5701f'],
];

/** Picked by slug so an entry keeps its colour run to run. */
export function paletteFor(slug) {
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** Deterministic grain tile so reruns don't churn the file. */
function grain(w, h, seed) {
  const buf = Buffer.alloc(w * h * 4);
  let s = seed || 1;
  for (let i = 0; i < buf.length; i += 4) {
    s = (s * 1103515245 + 12345) >>> 0;
    const v = 128 + (((s >>> 16) & 0xff) - 128) * 0.35;
    buf[i] = buf[i + 1] = buf[i + 2] = v;
    buf[i + 3] = 255;
  }
  return buf;
}

/** Frames any image buffer into a W×H webp with sharp. */
export async function frameWithSharp(slug, input, { width: W, height: H, quality }) {
  const [light, deep] = paletteFor(slug);
  const winW = Math.round(W * 0.84);
  const maxH = Math.round(H * 0.8);
  const r = Math.round(W / 80);

  const shot = sharp(input).resize({ width: winW });
  const { info } = await shot.clone().toBuffer({ resolveWithObject: true });
  const winH = Math.min(info.height, maxH);
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${winW}" height="${winH}"><rect width="${winW}" height="${winH + r}" rx="${r}" fill="#fff"/></svg>`,
  );
  const win = await shot
    .extract({ left: 0, top: 0, width: winW, height: winH })
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();

  const left = Math.round((W - winW) / 2);
  const top = H - winH;
  const shadow = await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect x="${left}" y="${top - 20}" width="${winW}" height="${winH + 40}" rx="${r}" fill="#000" fill-opacity=".4"/></svg>`,
    ),
  )
    .blur(45)
    .png()
    .toBuffer();

  const bg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${deep}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`,
  );
  const noise = await sharp(grain(W, H, slug.length * 7919), { raw: { width: W, height: H, channels: 4 } })
    .png()
    .toBuffer();

  return sharp(bg)
    .composite([
      { input: noise, blend: 'overlay' },
      { input: shadow },
      { input: win, left, top },
    ])
    .webp({ quality })
    .toBuffer();
}
