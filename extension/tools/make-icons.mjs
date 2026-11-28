// Genera los íconos PNG de Rumbo (16, 32, 48, 128) sin dependencias.
// La geometría es la misma que brand/rumbo-marca.svg (grilla 32) y
// brand/rumbo-marca-16.svg (grilla 16, usada solo para 16 px).
// Uso: node extension/tools/make-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const SIZES = [16, 32, 48, 128];

// Paleta "Estudio cobalto" (brand/README.md)
const C = {
  cobalto: [36, 66, 224],
  celeste: [143, 166, 255],
  porcelana: [244, 241, 232],
  mandarina: [255, 122, 61],
  menta: [95, 242, 196],
  noche: [15, 28, 107],
};

/* ---------- PNG ---------- */
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function encodePng(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y += 1) rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------- Geometría ---------- */
function cubic(p0, p1, p2, p3, steps = 48) {
  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    pts.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return pts;
}
function quad(p0, p1, p2, steps = 16) {
  const pts = [];
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    pts.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]);
  }
  return pts;
}
function distSeg(px, py, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
}
const stroke = (pts, width) => (x, y) => {
  for (let i = 1; i < pts.length; i += 1) if (distSeg(x, y, pts[i - 1], pts[i]) <= width / 2) return true;
  return false;
};
const circle = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
const ring = (cx, cy, r, w) => (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) <= w / 2;
const polygon = (pts) => (x, y) => {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const roundRect = (x0, y0, w, h, r) => (x, y) => {
  const dx = Math.max(Math.abs(x - (x0 + w / 2)) - (w / 2 - r), 0);
  const dy = Math.max(Math.abs(y - (y0 + h / 2)) - (h / 2 - r), 0);
  return dx * dx + dy * dy <= r * r;
};
// Pestaña: rectángulo de puntas redondeadas con alas en la base (curvas Q del SVG).
function tabShape(x0, x1, top, base, wing, inner, rTop) {
  const pts = [[x0 - wing, base]];
  pts.push(...quad([x0 - wing, base], [x0, base], [x0, base - inner]));
  pts.push([x0, top + rTop]);
  pts.push(...quad([x0, top + rTop], [x0, top], [x0 + rTop, top]));
  pts.push([x1 - rTop, top]);
  pts.push(...quad([x1 - rTop, top], [x1, top], [x1, top + rTop]));
  pts.push([x1, base - inner]);
  pts.push(...quad([x1, base - inner], [x1, base], [x1 + wing, base]));
  return polygon(pts);
}

// Capas en orden de pintado: [prueba(x, y) en unidades de la grilla, color, alfa]
const MARCA_32 = {
  grid: 32,
  layers: [
    [roundRect(0, 0, 32, 32, 8), C.cobalto, 1],
    [(x, y) => roundRect(0, 0, 32, 32, 8)(x, y) && !roundRect(1, 1, 30, 30, 7)(x, y), C.celeste, 0.35],
    [stroke(cubic([13, 13], [13, 19], [8, 18.5], [8, 23]), 3), C.mandarina, 1],
    [stroke(cubic([19, 13], [19, 19], [24, 18.5], [24, 23]), 3), C.menta, 1],
    [circle(8, 24.5, 3.6), C.mandarina, 1],
    [circle(8, 24.5, 1.4), C.noche, 1],
    [circle(24, 24.5, 3.6), C.menta, 1],
    [circle(24, 24.5, 1.4), C.noche, 1],
    [tabShape(6.5, 25.5, 6, 13.5, 2.5, 2.5, 3), C.porcelana, 1],
  ],
};
const MARCA_16 = {
  grid: 16,
  layers: [
    [roundRect(0, 0, 16, 16, 3.5), C.cobalto, 1],
    [stroke(cubic([6.5, 7], [6.5, 10], [4, 9.5], [4, 12]), 2), C.mandarina, 1],
    [stroke(cubic([9.5, 7], [9.5, 10], [12, 9.5], [12, 12]), 2), C.menta, 1],
    [circle(4, 12.5, 2), C.mandarina, 1],
    [circle(12, 12.5, 2), C.menta, 1],
    [tabShape(3, 13, 3, 7.5, 1.5, 1.5, 1.5), C.porcelana, 1],
  ],
};

function render(size) {
  const mark = size <= 16 ? MARCA_16 : MARCA_32;
  const rgba = Buffer.alloc(size * size * 4);
  const S = 8; // supermuestreo SxS por píxel
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < S; sy += 1) {
        for (let sx = 0; sx < S; sx += 1) {
          const x = ((px + (sx + 0.5) / S) / size) * mark.grid;
          const y = ((py + (sy + 0.5) / S) / size) * mark.grid;
          let col = null;
          let alpha = 0;
          for (const [test, color, op] of mark.layers) {
            if (!test(x, y)) continue;
            if (!col) {
              col = color.slice();
              alpha = op;
            } else {
              col = col.map((v, i) => v * (1 - op) + color[i] * op);
              alpha = alpha + op * (1 - alpha);
            }
          }
          if (col) {
            r += col[0] * alpha;
            g += col[1] * alpha;
            b += col[2] * alpha;
            a += alpha;
          }
        }
      }
      const i = (py * size + px) * 4;
      if (a > 0) {
        rgba[i] = Math.round(r / a);
        rgba[i + 1] = Math.round(g / a);
        rgba[i + 2] = Math.round(b / a);
        rgba[i + 3] = Math.round((a / (S * S)) * 255);
      }
    }
  }
  return encodePng(size, size, rgba);
}

const dir = path.dirname(fileURLToPath(import.meta.url));
const iconsDir = path.resolve(dir, '..', 'icons');
fs.mkdirSync(iconsDir, { recursive: true });
for (const size of SIZES) {
  const out = path.join(iconsDir, `icon${size}.png`);
  fs.writeFileSync(out, render(size));
  console.log(`Generado: ${path.relative(path.resolve(dir, '..'), out)}`);
}
