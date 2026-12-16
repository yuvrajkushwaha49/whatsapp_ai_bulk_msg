import WebSocket from 'ws';
import { downsample16kTo8k } from './audioProcessor.js';
import logger from '../../utils/logger.js';

const ELEVENLABS_API_BASE = 'https://api.elevenlabs.io/v1';

/**
 * Fetch available voices from ElevenLabs
 */
export async function listElevenLabsVoices(apiKey) {
  if (!apiKey) {
    return {
      configured: false,
      voices: [
        { voice_id: '21m00Tcm4TlvDq8ikWAM', name: 'Rachel (Default)', category: 'premade', labels: { accent: 'american', gender: 'female' } },
        { voice_id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam (Default)', category: 'premade', labels: { accent: 'american', gender: 'male' } },
        { voice_id: 'EXAVITQu4vr4xnSDxMaL', name: 'Bella (Default)', category: 'premade', labels: { accent: 'american', gender: 'female' } }
      ]
    };
  }

  const resp = await fetch(`${ELEVENLABS_API_BASE}/voices`, {
    headers: { 'xi-api-key': apiKey },
    signal: AbortSignal.timeout(12000)
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`ElevenLabs voices error (${resp.status}): ${errText.slice(0, 200)}`);
  }

  const data = await resp.json();
  return {
    configured: true,
    voices: (data.voices || []).map((v) => ({
      voice_id: v.voice_id,
      name: v.name,
      category: v.category || 'custom',
      preview_url: v.preview_url || null,
      labels: v.labels || {}
    }))
  };
}

/**
 * Generate short MP3 audio preview for Voice Library
 */
export async function synthesizeVoicePreview({ apiKey, voiceId, text, voiceSettings = {} }) {
  if (!apiKey) {
    const err = new Error('ElevenLabs API key is not configured in Provider Settings.');
    err.statusCode = 400;
    throw err;
  }
  const targetVoice = voiceId || '21m00Tcm4TlvDq8ikWAM';
  const resp = await fetch(`${ELEVENLABS_API_BASE}/text-to-speech/${encodeURIComponent(targetVoice)}`, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg'
    },
    body: JSON.stringify({
      text: String(text || 'Hello! Welcome to our AI voice assistant. Kaise madad kar sakta hoon?').slice(0, 300),
      model_id: 'eleven_multilingual_v2',
      voice_settings: {
        stability: Number(voiceSettings.stability ?? 0.5),
        similarity_boost: Number(voiceSettings.similarity ?? 0.75),
        speed: Number(voiceSettings.speed ?? 1.0)
      }
    }),
    signal: AbortSignal.timeout(20000)
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`ElevenLabs TTS preview failed (${resp.status}): ${errText.slice(0, 200)}`);
  }

  const arrayBuf = await resp.arrayBuffer();
  return Buffer.from(arrayBuf);
}

/**
 * Stream ElevenLabs TTS as 8kHz 16-bit Mono PCM chunks ready for Exotel WebSocket
 */
export async function streamElevenLabsTtsPcm8k({
  apiKey,
  voiceId,
  text,
  voiceSettings = {},
  onChunk8k,
  abortSignal
}) {
  if (!apiKey || !text || !String(text).trim()) return 0;

  const targetVoice = voiceId || '21m00Tcm4TlvDq8ikWAM';
  const url = `${ELEVENLABS_API_BASE}/text-to-speech/${encodeURIComponent(targetVoice)}/stream?output_format=pcm_16000&optimize_streaming_latency=3`;

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      text: String(text).trim(),
      model_id: 'eleven_flash_v2_5',
      voice_settings: {
        stability: Number(voiceSettings.stability ?? 0.5),
        similarity_boost: Number(voiceSettings.similarity ?? 0.75),
        speed: Number(voiceSettings.speed ?? 1.0)
      }
    }),
    signal: abortSignal
  });

  if (!resp.ok || !resp.body) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`ElevenLabs streaming TTS error (${resp.status}): ${errText.slice(0, 200)}`);
  }

  let remainder = Buffer.alloc(0);
  let totalChars = String(text).length;

  const reader = resp.body.getReader();
  while (true) {
    if (abortSignal?.aborted) {
      await reader.cancel().catch(() => {});
      break;
    }
    const { done, value } = await reader.read();
    if (done) break;
    if (!value || value.length === 0) continue;

    const combined = remainder.length > 0 ? Buffer.concat([remainder, Buffer.from(value)]) : Buffer.from(value);
    const alignedBytes = combined.length - (combined.length % 4);
    if (alignedBytes > 0) {
      const pcm8k = downsample16kTo8k(combined.subarray(0, alignedBytes));
      if (pcm8k.length > 0 && typeof onChunk8k === 'function') {
        await onChunk8k(pcm8k);
      }
    }
    remainder = combined.subarray(alignedBytes);
  }

  return totalChars;
}

/**
 * ElevenLabs Realtime Streaming STT WebSocket Wrapper
 */
export class ElevenLabsRealtimeStt {
  constructor({ apiKey, languageCode = null, onPartial, onFinal, onError }) {
    this.apiKey = apiKey;
    this.languageCode = languageCode;
    this.onPartial = onPartial;
    this.onFinal = onFinal;
    this.onError = onError;
    this.ws = null;
    this.connected = false;
  }

  connect() {
    if (!this.apiKey) return;
    const params = new URLSearchParams({
      model_id: 'scribe_v2_realtime',
      audio_format: 'pcm_16000',
      commit_strategy: 'vad'
    });
    if (this.languageCode && this.languageCode !== 'auto' && this.languageCode !== 'hinglish') {
      params.set('language_code', this.languageCode);
    }

    const wsUrl = `wss://api.elevenlabs.io/v1/speech-to-text/realtime?${params.toString()}`;
    this.ws = new WebSocket(wsUrl, {
      headers: { 'xi-api-key': this.apiKey }
    });

    this.ws.on('open', () => {
      this.connected = true;
    });

    this.ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.message_type === 'partial_transcript' && msg.text) {
          this.onPartial?.(msg.text, msg.language_code || null);
        } else if ((msg.message_type === 'committed_transcript' || msg.message_type === 'committed_transcript_with_timestamps') && msg.text) {
          this.onFinal?.(msg.text, msg.language_code || null);
        } else if (msg.message_type === 'error') {
          this.onError?.(new Error(msg.error || 'ElevenLabs STT error'));
        }
      } catch (err) {
        logger.warn(`[ElevenLabsSTT] Parse error: ${err.message}`);
      }
    });

    this.ws.on('error', (err) => {
      this.connected = false;
      this.onError?.(err);
    });

    this.ws.on('close', () => {
      this.connected = false;
    });
  }

  sendAudio16k(pcm16kBuf) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !pcm16kBuf?.length) return;
    this.ws.send(
      JSON.stringify({
        message_type: 'input_audio_chunk',
        audio_base_64: pcm16kBuf.toString('base64'),
        sample_rate: 16000
      })
    );
  }

  close() {
    try {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.close();
      }
    } catch (_) {}
    this.connected = false;
  }
}
