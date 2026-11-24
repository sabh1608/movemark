import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareGray } from '../src/compare.js';

const W = 320;
const H = 240;

// Deterministic "room" texture: gradients, a door frame, a window, plus mild noise.
function scene(seed = 1) {
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const g = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let v = 150 + 40 * Math.sin(x / 23) + 25 * Math.cos(y / 17);
      if (x > 40 && x < 90 && y > 30) v = 90; // door
      if (x > 200 && x < 280 && y > 40 && y < 120) v = 220; // window
      if (y > 200) v = 110 + ((x >> 3) % 2) * 20; // floor boards
      g[y * W + x] = v + (rnd() - 0.5) * 8;
    }
  }
  return g;
}

function transform(src, { dx = 0, dy = 0, gain = 1, bias = 0, seed = 7 } = {}) {
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const sx = Math.min(W - 1, Math.max(0, x - dx));
      const sy = Math.min(H - 1, Math.max(0, y - dy));
      out[y * W + x] = src[sy * W + sx] * gain + bias + (rnd() - 0.5) * 8;
    }
  }
  return out;
}

function addStain(img, cx, cy, r) {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) img[y * W + x] = 30 + ((x + y) % 5) * 10;
    }
  }
}

test('same view, new lighting and slight hand shift -> no changes flagged', () => {
  const a = scene();
  const b = transform(a, { dx: 3, dy: -2, gain: 0.85, bias: 12 });
  const r = compareGray(a, b, W, H);
  assert.equal(r.misaligned, false);
  assert.equal(r.regions.length, 0, JSON.stringify(r.regions));
  assert.ok(r.similarity > 0.6, `similarity ${r.similarity}`);
});

test('a new stain is detected at the right place', () => {
  const a = scene();
  const b = transform(a, { dx: 3, dy: -2, gain: 0.9, bias: 8 });
  addStain(b, 150, 150, 12);
  const r = compareGray(a, b, W, H);
  assert.ok(r.regions.length >= 1, 'expected at least one region');
  const top = r.regions[0];
  const cx = (top.x + top.w / 2) * W;
  const cy = (top.y + top.h / 2) * H;
  assert.ok(Math.abs(cx - 150) < 25 && Math.abs(cy - 150) < 25, `region centre ${cx},${cy}`);
});

test('the shift estimate recovers the hand movement', () => {
  const a = scene();
  const b = transform(a, { dx: 5, dy: 4 });
  const r = compareGray(a, b, W, H);
  // b(x) = a(x - 5) so sampling b at x + 5 realigns it
  assert.deepEqual(r.shift, { dx: 5, dy: 4 });
});

test('a completely different photo is reported as misaligned', () => {
  const a = scene(1);
  const b = new Float32Array(W * H);
  for (let i = 0; i < b.length; i++) b[i] = ((i * 7919) % 255);
  const r = compareGray(a, b, W, H);
  assert.equal(r.misaligned, true);
  assert.equal(r.regions.length, 0);
});

test('a blank (lens covered) photo is not reported as unchanged', () => {
  const a = scene(1);
  const b = new Float32Array(W * H).fill(40);
  const r = compareGray(a, b, W, H);
  assert.equal(r.misaligned, true);
  assert.equal(r.reason, 'blank');
});

test('a mostly different scene is reported as a different view', () => {
  const a = scene(1);
  const b = transform(a);
  for (let y = 0; y < H; y++) for (let x = 0; x < W * 0.7; x++) b[y * W + x] = 128 + 60 * Math.sin(x / 4 + y / 5);
  const r = compareGray(a, b, W, H);
  assert.equal(r.misaligned, true);
});
