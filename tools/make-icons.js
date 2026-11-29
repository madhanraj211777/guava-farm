#!/usr/bin/env node
/* Generates the PNG app icons (no dependencies).  Usage: node tools/make-icons.js */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function crc32(buf) {
  if (zlib.crc32) return zlib.crc32(buf);
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      // 3x3 supersampling for smooth edges
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < 3; sy++) for (let sx = 0; sx < 3; sx++) {
        const c = pixel((x + (sx + .5) / 3) / size, (y + (sy + .5) / 3) / size);
        r += c[0]; g += c[1]; b += c[2]; a += c[3];
      }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r / 9; raw[o + 1] = g / 9; raw[o + 2] = b / 9; raw[o + 3] = a / 9;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// Icon design: green rounded square, one guava split into white (left) and red (right) halves, with a leaf.
function design(scale, rounded) {
  const GREEN = [27, 127, 59, 255], DARK = [20, 96, 44, 255];
  return (u, v) => {
    // rounded-square mask (non-maskable icons)
    if (rounded) {
      const rr = 0.18, cx = Math.min(Math.max(u, rr), 1 - rr), cy = Math.min(Math.max(v, rr), 1 - rr);
      if ((u - cx) ** 2 + (v - cy) ** 2 > rr * rr) return [0, 0, 0, 0];
    }
    // content is scaled around the centre (maskable icons need a bigger safe margin)
    const x = (u - 0.5) / scale, y = (v - 0.5) / scale;
    const gy = y + 0.04;                      // guava centre slightly below middle
    const d = Math.sqrt(x * x + gy * gy);
    const R = 0.30;
    if (d < R) {
      if (d > R - 0.018) return DARK;         // outline
      return x < 0 ? [236, 247, 214, 255] : [211, 47, 47, 255];
    }
    // leaf
    const lx = x - 0.07, ly = y + 0.34;
    if ((lx * Math.cos(-0.6) - ly * Math.sin(-0.6)) ** 2 / 0.012 + (lx * Math.sin(-0.6) + ly * Math.cos(-0.6)) ** 2 / 0.0025 < 1) return [129, 199, 132, 255];
    // stem
    if (Math.abs(x) < 0.012 && y > -0.33 && y < -0.22) return [93, 64, 55, 255];
    return GREEN;
  };
}

const dir = path.resolve(__dirname, '..', 'assets', 'icons');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'icon-192.png'), png(192, design(1.0, true)));
fs.writeFileSync(path.join(dir, 'icon-512.png'), png(512, design(1.0, true)));
fs.writeFileSync(path.join(dir, 'icon-maskable-512.png'), png(512, design(0.8, false)));
fs.writeFileSync(path.join(dir, 'icon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="92" fill="#1b7f3b"/>
  <defs><clipPath id="l"><rect x="0" y="0" width="256" height="512"/></clipPath><clipPath id="r"><rect x="256" y="0" width="256" height="512"/></clipPath></defs>
  <g transform="translate(0,20)">
    <circle cx="256" cy="276" r="154" fill="#ecf7d6" clip-path="url(#l)"/>
    <circle cx="256" cy="276" r="154" fill="#d32f2f" clip-path="url(#r)"/>
    <circle cx="256" cy="276" r="145" fill="none" stroke="#14602c" stroke-width="9"/>
    <rect x="250" y="92" width="12" height="52" fill="#5d4037"/>
    <ellipse cx="300" cy="100" rx="60" ry="24" transform="rotate(-30 300 100)" fill="#81c784"/>
  </g>
</svg>
`);
console.log('icons written to', dir);
