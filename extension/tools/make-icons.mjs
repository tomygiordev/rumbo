import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const BG_COLOR = [29, 78, 216]; // #1d4ed8
const FG_COLOR = [255, 255, 255]; // #ffffff

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const lengthBytes = Buffer.alloc(4);
  lengthBytes.writeUInt32BE(data.length, 0);

  const crcInput = Buffer.concat([typeBytes, data]);
  const crcBytes = Buffer.alloc(4);
  crcBytes.writeUInt32BE(crc32(crcInput), 0);

  return Buffer.concat([lengthBytes, typeBytes, data, crcBytes]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // deflate
  ihdr[11] = 0; // adaptive filter
  ihdr[12] = 0; // non-interlaced

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type: None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function insideRoundedBox(x, y, cx, cy, halfW, halfH, radius) {
  const dx = Math.max(Math.abs(x - cx) - (halfW - radius), 0);
  const dy = Math.max(Math.abs(y - cy) - (halfH - radius), 0);
  return dx * dx + dy * dy <= radius * radius;
}

function distToArc(dx, dy, radius, halfAngle) {
  const angle = Math.atan2(dy, dx);
  const clamped = Math.max(-halfAngle, Math.min(halfAngle, angle));
  const cx = Math.cos(clamped) * radius;
  const cy = Math.sin(clamped) * radius;
  return Math.hypot(dx - cx, dy - cy);
}

// Geometry defined on a 16x16 coordinate grid so proportions stay legible at 16px.
function sampleGlyph(u, v) {
  // Speaker body (left rectangle)
  if (u >= 2.6 && u <= 5.4 && v >= 6.0 && v <= 10.0) {
    return true;
  }

  // Speaker cone (flared trapezoid)
  if (u >= 5.0 && u <= 8.6) {
    const t = (u - 5.0) / 3.6;
    const halfH = 2.0 + t * 2.8;
    if (Math.abs(v - 8.0) <= halfH) {
      return true;
    }
  }

  // Two concentric sound waves with rounded caps
  const wx = u - 8.7;
  const wy = v - 8.0;
  if (distToArc(wx, wy, 2.15, 0.72) <= 0.52) {
    return true;
  }
  if (distToArc(wx, wy, 4.25, 0.8) <= 0.52) {
    return true;
  }

  return false;
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = 4;
  const totalSamples = samples * samples;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;

      for (let sy = 0; sy < samples; sy += 1) {
        const v = ((y + (sy + 0.5) / samples) / size) * 16;
        for (let sx = 0; sx < samples; sx += 1) {
          const u = ((x + (sx + 0.5) / samples) / size) * 16;
          if (!insideRoundedBox(u, v, 8, 8, 7.75, 7.75, 3.0)) {
            continue;
          }
          const color = sampleGlyph(u, v) ? FG_COLOR : BG_COLOR;
          rSum += color[0];
          gSum += color[1];
          bSum += color[2];
          aSum += 255;
        }
      }

      const idx = (y * size + x) * 4;
      if (aSum > 0) {
        const alpha = aSum / totalSamples;
        const hits = aSum / 255;
        rgba[idx] = Math.round(rSum / hits);
        rgba[idx + 1] = Math.round(gSum / hits);
        rgba[idx + 2] = Math.round(bSum / hits);
        rgba[idx + 3] = Math.round(alpha);
      }
    }
  }

  return encodePng(size, size, rgba);
}

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const iconsDir = path.resolve(currentDir, '..', 'icons');
fs.mkdirSync(iconsDir, { recursive: true });

for (const size of SIZES) {
  const outPath = path.join(iconsDir, `icon${size}.png`);
  fs.writeFileSync(outPath, renderIcon(size));
  console.log(`Generado: ${path.relative(path.resolve(currentDir, '..'), outPath)}`);
}
