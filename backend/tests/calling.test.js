import test from 'node:test';
import assert from 'node:assert/strict';
import {
  upsample8kTo16k,
  downsample16kTo8k,
  computeRmsEnergy,
  chunkPcmBuffer
} from '../src/modules/calling/audioProcessor.js';
import { normalizeCallPhone } from '../src/modules/calling/exotel.service.js';

test('audioProcessor: upsample 8kHz PCM to 16kHz doubles byte length', () => {
  const pcm8k = Buffer.alloc(320); // 160 samples
  for (let i = 0; i < 160; i++) pcm8k.writeInt16LE(i * 100, i * 2);
  const pcm16k = upsample8kTo16k(pcm8k);
  assert.equal(pcm16k.length, 640);
});

test('audioProcessor: downsample 16kHz PCM to 8kHz halves byte length', () => {
  const pcm16k = Buffer.alloc(640);
  for (let i = 0; i < 320; i++) pcm16k.writeInt16LE(1000, i * 2);
  const pcm8k = downsample16kTo8k(pcm16k);
  assert.equal(pcm8k.length, 320);
  assert.equal(pcm8k.readInt16LE(0), 1000);
});

test('audioProcessor: computeRmsEnergy detects silence vs speech', () => {
  const silent = Buffer.alloc(320);
  assert.equal(computeRmsEnergy(silent), 0);

  const loud = Buffer.alloc(320);
  for (let i = 0; i < 160; i++) loud.writeInt16LE(i % 2 === 0 ? 12000 : -12000, i * 2);
  assert.ok(computeRmsEnergy(loud) > 0.2);
});

test('audioProcessor: chunkPcmBuffer splits buffer into fixed frames', () => {
  const buf = Buffer.alloc(7000);
  const chunks = chunkPcmBuffer(buf, 3200);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].length, 3200);
  assert.equal(chunks[1].length, 3200);
  assert.equal(chunks[2].length, 600);
});

test('exotel: normalizeCallPhone normalizes 10-digit Indian and E.164 numbers', () => {
  assert.equal(normalizeCallPhone('9876543210'), '+919876543210');
  assert.equal(normalizeCallPhone('+91 98765-43210'), '+919876543210');
  assert.equal(normalizeCallPhone(''), '');
});
