import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeDarkTextOnLight, scaleFor } from '../js/image-cleanup.js';

test('doubles screenshots, keeps photos, shrinks what iOS Safari cannot draw', () => {
  assert.equal(scaleFor(1280, 720), 2);
  assert.equal(scaleFor(4000, 3000), 1);
  const scale = scaleFor(8000, 6000);
  assert.ok(8000 * scale * 6000 * scale <= 16_000_001);
});

test('flips a dark image and leaves a light one', () => {
  const black = [0, 0, 0, 255];
  const white = [255, 255, 255, 255];
  const dark = new Uint8ClampedArray([...black, ...black, ...white]);
  makeDarkTextOnLight(dark);
  assert.deepEqual([...dark], [...white, ...white, ...black]);

  const light = new Uint8ClampedArray([...white, ...white, ...black]);
  makeDarkTextOnLight(light);
  assert.deepEqual([...light], [...white, ...white, ...black]);
});
