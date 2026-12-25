import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve('client/public/icons');
fs.mkdirSync(outDir, { recursive: true });

// Minimal SVG icon: calm sky circle + crisp mountain + marigold flag.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0F1B3D"/>
      <stop offset="100%" stop-color="#2A3A6B"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="108" fill="url(#sky)"/>
  <circle cx="384" cy="134" r="28" fill="#F2A61D"/>
  <path d="M56 410 L218 176 L310 302 L352 248 L456 410 Z" fill="#E8EDF7"/>
  <path d="M218 176 L264 240 L218 228 L184 248 Z" fill="#F7F9FC"/>
  <line x1="218" y1="176" x2="218" y2="112" stroke="#F7F9FC" stroke-width="10" stroke-linecap="round"/>
  <path d="M218 112 L286 134 L218 158 Z" fill="#F2A61D"/>
</svg>`;
fs.writeFileSync(path.join(outDir, 'icon.svg'), svg, 'utf8');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createIconPng(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const lerp = (a, b, t) => Math.round(a + (b - a) * t);

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;
    const t = y / (size - 1);
    const bgR = lerp(0x0f, 0x2a, t);
    const bgG = lerp(0x1b, 0x3a, t);
    const bgB = lerp(0x3d, 0x6b, t);

    for (let x = 0; x < size; x += 1) {
      const px = rowStart + 1 + x * 4;
      const nx = x / size;
      const ny = y / size;

      let r = bgR;
      let g = bgG;
      let b = bgB;

      // Mountain silhouette
      const m1 = Math.abs(nx - 0.43) * 1.48 + 0.34;
      const m2 = Math.abs(nx - 0.69) * 1.65 + 0.48;
      if (ny <= 0.8 && (ny >= m1 || ny >= m2) && nx >= 0.1 && nx <= 0.9) {
        r = 0xe8;
        g = 0xed;
        b = 0xf7;
      }

      // Flagpole
      if (Math.abs(nx - 0.43) < 0.012 && ny >= 0.22 && ny <= 0.35) {
        r = 0xf7;
        g = 0xf9;
        b = 0xfc;
      }

      // Marigold flag
      if (nx >= 0.43 && nx <= 0.56) {
        const rel = (nx - 0.43) / 0.13;
        const top = 0.22 + rel * 0.04;
        const bot = 0.31 - rel * 0.05;
        if (ny >= top && ny <= bot) {
          r = 0xf2;
          g = 0xa6;
          b = 0x1d;
        }
      }

      // Sun/moon dot
      const dx = nx - 0.75;
      const dy = ny - 0.26;
      if (dx * dx + dy * dy <= 0.055 * 0.055) {
        r = 0xf2;
        g = 0xa6;
        b = 0x1d;
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.writeFileSync(path.join(outDir, 'icon-192.png'), createIconPng(192));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), createIconPng(512));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), createIconPng(180));
console.log('Generated PWA icons in', outDir);
