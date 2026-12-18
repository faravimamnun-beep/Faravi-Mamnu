import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

function createPNG(width, height, r, g, b) {
  // PNG signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR chunk
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type 6: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const ihdrChunk = makeChunk('IHDR', ihdr);

  // Raw image data with filter byte 0 per scanline
  const rowSize = 1 + width * 4;
  const rawData = Buffer.alloc(height * rowSize);

  const cx = width / 2;
  const cy = height / 2;
  const radius = width * 0.46;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * rowSize;
    rawData[rowOffset] = 0; // filter type: None

    for (let x = 0; x < width; x++) {
      const pxOffset = rowOffset + 1 + x * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Deep Navy / Cyan gradient
      const grad = y / height;
      const red = Math.round(r * (1 - grad * 0.3));
      const green = Math.round(g * (1 - grad * 0.1) + 40 * grad);
      const blue = Math.round(b + 30 * grad);

      if (dist < radius) {
        // Inner signal wave circles
        const wave1 = Math.abs(dist - width * 0.32);
        const wave2 = Math.abs(dist - width * 0.22);
        const wave3 = Math.abs(dist - width * 0.12);

        if (wave1 < width * 0.02 || wave2 < width * 0.025 || wave3 < width * 0.03) {
          // Cyan signal glow
          rawData[pxOffset] = 0;
          rawData[pxOffset + 1] = 242;
          rawData[pxOffset + 2] = 254;
          rawData[pxOffset + 3] = 255;
        } else if (dist < width * 0.06) {
          // Orange center core
          rawData[pxOffset] = 249;
          rawData[pxOffset + 1] = 125;
          rawData[pxOffset + 2] = 28;
          rawData[pxOffset + 3] = 255;
        } else {
          rawData[pxOffset] = Math.min(255, red);
          rawData[pxOffset + 1] = Math.min(255, green);
          rawData[pxOffset + 2] = Math.min(255, blue);
          rawData[pxOffset + 3] = 255;
        }
      } else {
        // Transparent outside rounded icon
        rawData[pxOffset] = 0;
        rawData[pxOffset + 1] = 0;
        rawData[pxOffset + 2] = 0;
        rawData[pxOffset + 3] = 0;
      }
    }
  }

  const compressed = zlib.deflateSync(rawData);
  const idatChunk = makeChunk('IDAT', compressed);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let j = 0; j < 8; j++) {
      c = (c >>> 1) ^ (-(c & 1) & 0xedb88320);
    }
  }
  return ~c;
}

function makeChunk(type, data) {
  const len = data.length;
  const chunk = Buffer.alloc(4 + 4 + len + 4);
  chunk.writeUInt32BE(len, 0);
  chunk.write(type, 4, 4, 'ascii');
  data.copy(chunk, 8);
  const typeAndData = chunk.subarray(4, 8 + len);
  const crc = crc32(typeAndData);
  chunk.writeInt32BE(crc, 8 + len);
  return chunk;
}

const publicDir = path.resolve('public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

// Generate PWA icons
fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), createPNG(192, 192, 29, 111, 165));
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), createPNG(512, 512, 29, 111, 165));
fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), createPNG(512, 512, 12, 21, 40));
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), createPNG(180, 180, 29, 111, 165));

console.log('PWA PNG icons generated successfully in public/');
