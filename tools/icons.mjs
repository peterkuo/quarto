// Custom Quarto 2x2 four-attribute icon generator (180, 192, 512 PNG)
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const bg = 0x38574a;
  const light = 0xf4ebd6;
  const dark = 0x261a13;
  const border = 0xd6cab3;

  const q1x = n * 0.30, q2x = n * 0.70;
  const q1y = n * 0.30, q2y = n * 0.70;
  const r = n * 0.145;
  const rHole = n * 0.065;

  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let col = bg;
      const cx = x + 0.5, cy = y + 0.5;

      // Top-left: Light Solid Circle
      const d1 = Math.hypot(cx - q1x, cy - q1y);
      if (d1 <= r) col = light;

      // Top-right: Dark Hollow Square
      const dx2 = Math.abs(cx - q2x), dy2 = Math.abs(cy - q1y);
      if (Math.max(dx2, dy2) <= r) {
        col = Math.hypot(cx - q2x, cy - q1y) <= rHole ? bg : dark;
        if (Math.max(dx2, dy2) > r - n * 0.015) col = border;
      }

      // Bottom-left: Dark Solid Square
      const dx3 = Math.abs(cx - q1x), dy3 = Math.abs(cy - q2y);
      if (Math.max(dx3, dy3) <= r) {
        col = dark;
        if (Math.max(dx3, dy3) > r - n * 0.015) col = border;
      }

      // Bottom-right: Light Hollow Circle
      const d4 = Math.hypot(cx - q2x, cy - q2y);
      if (d4 <= r) {
        col = d4 <= rHole ? bg : light;
      }

      data.writeUIntBE(col, y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
