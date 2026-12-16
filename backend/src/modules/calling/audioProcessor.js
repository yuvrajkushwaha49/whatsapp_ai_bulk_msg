/**
 * Linear PCM Audio Processing & Voice Activity Detection (VAD)
 * Exotel AgentStream uses 16-bit signed PCM, 8kHz, Mono, Little-Endian.
 * ElevenLabs Realtime STT & Streaming TTS operate cleanly at 16kHz PCM.
 */

/**
 * Upsample 16-bit LE mono PCM from 8kHz to 16kHz via linear interpolation
 */
export function upsample8kTo16k(pcm8kBuf) {
  if (!pcm8kBuf || pcm8kBuf.length < 2) return Buffer.alloc(0);
  const sampleCount = Math.floor(pcm8kBuf.length / 2);
  const out = Buffer.allocUnsafe(sampleCount * 4);

  for (let i = 0; i < sampleCount; i++) {
    const s1 = pcm8kBuf.readInt16LE(i * 2);
    const s2 = i + 1 < sampleCount ? pcm8kBuf.readInt16LE((i + 1) * 2) : s1;
    const mid = Math.round((s1 + s2) / 2);
    out.writeInt16LE(s1, i * 4);
    out.writeInt16LE(mid, i * 4 + 2);
  }
  return out;
}

/**
 * Downsample 16-bit LE mono PCM from 16kHz to 8kHz (averaging adjacent pairs to avoid aliasing)
 */
export function downsample16kTo8k(pcm16kBuf) {
  if (!pcm16kBuf || pcm16kBuf.length < 4) return Buffer.alloc(0);
  const outSamples = Math.floor(pcm16kBuf.length / 4);
  const out = Buffer.allocUnsafe(outSamples * 2);

  for (let i = 0; i < outSamples; i++) {
    const s1 = pcm16kBuf.readInt16LE(i * 4);
    const s2 = pcm16kBuf.readInt16LE(i * 4 + 2);
    out.writeInt16LE(Math.round((s1 + s2) / 2), i * 2);
  }
  return out;
}

/**
 * Compute normalized RMS energy (0..1) for fast Voice Activity Detection & barge-in
 */
export function computeRmsEnergy(pcmBuf) {
  if (!pcmBuf || pcmBuf.length < 2) return 0;
  const sampleCount = Math.floor(pcmBuf.length / 2);
  let sumSq = 0;
  for (let i = 0; i < sampleCount; i++) {
    const s = pcmBuf.readInt16LE(i * 2) / 32768;
    sumSq += s * s;
  }
  return Math.sqrt(sumSq / sampleCount);
}

/**
 * Chunk a PCM buffer into fixed byte-size frames (e.g. 3200 bytes = 200ms at 8kHz 16-bit mono)
 */
export function chunkPcmBuffer(buf, chunkBytes = 3200) {
  const chunks = [];
  for (let offset = 0; offset < buf.length; offset += chunkBytes) {
    chunks.push(buf.subarray(offset, Math.min(buf.length, offset + chunkBytes)));
  }
  return chunks;
}
