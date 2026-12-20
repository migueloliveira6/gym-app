// Draws the app icon and splash (a barbell in the accent green on the app's dark background) and
// writes the PNGs to assets/images. No dependencies: shapes are rasterized here and saved with zlib.
// Run with: node scripts/make-icons.js

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ACCENT = [0x4a, 0xde, 0x80]; // colors.accent in src/ui/theme.ts
const BACKGROUND = [0x0b, 0x0b, 0x0e]; // colors.background
const WHITE = [0xff, 0xff, 0xff];

// The barbell in a 1 x 1 box: [x0, y0, x1, y1, corner radius].
const BARBELL = [
  [0.04, 0.47, 0.96, 0.53, 0.03], // bar
  [0.2, 0.24, 0.29, 0.76, 0.035], // big plates
  [0.71, 0.24, 0.8, 0.76, 0.035],
  [0.11, 0.33, 0.18, 0.67, 0.03], // small plates
  [0.82, 0.33, 0.89, 0.67, 0.03],
];

function insideRoundedRect(x, y, [x0, y0, x1, y1, r]) {
  const dx = Math.max(x0 + r - x, 0, x - (x1 - r));
  const dy = Math.max(y0 + r - y, 0, y - (y1 - r));
  return x >= x0 && x <= x1 && y >= y0 && y <= y1 && dx * dx + dy * dy <= r * r;
}

/** RGBA pixels: the barbell (scaled to `scale` of the width, centred) over `background` or transparent. */
function draw(size, { scale, color, background }) {
  const pixels = Buffer.alloc(size * size * 4);
  const SAMPLES = 4; // 4 x 4 supersampling for smooth edges
  const offset = (1 - scale) / 2;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let hits = 0;
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const x = ((px + (sx + 0.5) / SAMPLES) / size - offset) / scale;
          const y = ((py + (sy + 0.5) / SAMPLES) / size - offset) / scale;
          if (BARBELL.some((shape) => insideRoundedRect(x, y, shape))) hits++;
        }
      }
      const coverage = hits / (SAMPLES * SAMPLES);
      const i = (py * size + px) * 4;
      if (background) {
        for (let c = 0; c < 3; c++) pixels[i + c] = Math.round(background[c] + (color[c] - background[c]) * coverage);
        pixels[i + 3] = 255;
      } else {
        for (let c = 0; c < 3; c++) pixels[i + c] = color[c];
        pixels[i + 3] = Math.round(255 * coverage);
      }
    }
  }
  return pixels;
}

function solid(size, color) {
  const pixels = Buffer.alloc(size * size * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([...color, 255], i);
  return pixels;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits per channel, RGBA
  const rows = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) pixels.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = path.join(__dirname, '..', 'assets', 'images');
const write = (name, size, pixels) => {
  fs.writeFileSync(path.join(out, name), png(size, pixels));
  console.log(`${name} ${size}x${size}`);
};

// Adaptive icon: Android masks the 108dp layer to its centre, so the drawing stays inside the 66dp safe zone.
write('icon.png', 1024, draw(1024, { scale: 0.78, color: ACCENT, background: BACKGROUND }));
write('android-icon-foreground.png', 1024, draw(1024, { scale: 0.55, color: ACCENT }));
write('android-icon-background.png', 512, solid(512, BACKGROUND));
write('android-icon-monochrome.png', 1024, draw(1024, { scale: 0.55, color: WHITE }));
write('splash-icon.png', 512, draw(512, { scale: 0.9, color: ACCENT }));
write('favicon.png', 48, draw(48, { scale: 0.86, color: ACCENT, background: BACKGROUND }));

// Web app (PWA) icons, in public/. The maskable one keeps the drawing inside the 80% safe circle.
const pub = path.join(__dirname, '..', 'public');
const writePublic = (name, size, pixels) => {
  fs.writeFileSync(path.join(pub, name), png(size, pixels));
  console.log(`public/${name} ${size}x${size}`);
};
writePublic('icon-192.png', 192, draw(192, { scale: 0.78, color: ACCENT, background: BACKGROUND }));
writePublic('icon-512.png', 512, draw(512, { scale: 0.78, color: ACCENT, background: BACKGROUND }));
writePublic('icon-maskable-512.png', 512, draw(512, { scale: 0.62, color: ACCENT, background: BACKGROUND }));
