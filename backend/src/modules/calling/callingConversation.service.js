import { GoogleGenAI } from '@google/genai';
import { executeQuery, isUsingFallback, getMemoryStore, saveMemoryStore } from '../../database/db.js';
import { getRuntimeAiConfig } from '../ai_platform/aiConfig.service.js';
import { getCallingProviderConfig } from './callingConfig.service.js';
import { getCallAgentById, getCallingAgentContext } from './callingAgents.service.js';
import { ElevenLabsRealtimeStt, streamElevenLabsTtsPcm8k } from './elevenlabs.service.js';
import { upsample8kTo16k, computeRmsEnergy, chunkPcmBuffer } from './audioProcessor.js';
import { syncCallToCrm } from './callingCrm.service.js';
import { emitToTenant } from '../../socket.js';
import logger from '../../utils/logger.js';

const activeSessions = new Map();

export function getActiveCallSessionsCount(businessId = null) {
  if (!businessId) return activeSessions.size;
  let count = 0;
  for (const sess of activeSessions.values()) {
    if (Number(sess.businessId) === Number(businessId)) count++;
  }
  return count;
}

export function getActiveSessionByCallId(callId) {
  for (const sess of activeSessions.values()) {
    if (Number(sess.callId) === Number(callId)) return sess;
  }
  return null;
}

function detectSpokenLanguage(text, currentLang = null) {
  const s = String(text || '').trim();
  if (!s) return currentLang || 'en';

  // Explicit user switch requests
  if (/(speak in hindi|hindi me|hindi mein|hindi please)/i.test(s)) return 'hi';
  if (/(speak in english|english please|english me|english mein)/i.test(s)) return 'en';
  if (/(hinglish)/i.test(s)) return 'hinglish';

  // Keep locked language if already determined and no explicit switch requested
  if (currentLang) return currentLang;

  // Devanagari script -> Hindi
  if (/[\u0900-\u097F]/.test(s)) return 'hi';

  // Common Hindi/Hinglish Roman words
  if (/\b(namaste|kaise|kya|hai|haan|nahi|chahiye|batao|bataye|kitna|paisa|rupay|aap|mera|meri|hum|ji|bhai|sir|madam)\b/i.test(s)) {
    return 'hinglish';
  }

  return 'en';
}

function buildVoiceSystemInstruction(agent, activeLang, kbContext) {
  const langRule =
    activeLang === 'hi'
      ? 'Respond strictly in natural, polite conversational Hindi (Devanagari or simple Hindi).'
      : activeLang === 'hinglish'
        ? 'Respond strictly in natural, polite Hinglish (everyday Hindi + English mix used in India).'
        : 'Respond strictly in natural, clear, polite English.';

  return [
    `You are ${agent.name}, an AI Voice Calling Agent (${agent.personality || 'sales'} persona).`,
    agent.purpose ? `Purpose: ${agent.purpose}` : '',
    agent.system_instructions ? `Custom Instructions: ${agent.system_instructions}` : '',
    `Language Rule: ${langRule} Do NOT randomly switch languages unless the caller explicitly asks.`,
    `Voice Formatting Rules: This is a live phone call. Keep every response concise (1 to 3 short spoken sentences), natural, and easy to hear. Never output markdown, asterisks, bullet points, emojis, or URLs.`,
    `Sales & Lead Capture Goal: Listen carefully, answer from verified knowledge, ask 1 short clarifying question at a time, and collect the caller's name, requirement, and callback/appointment preference naturally.`,
    kbContext ? `Verified Business Knowledge:\n${kbContext}` : ''
  ].filter(Boolean).join('\n\n');
}

async function saveTranscriptTurn({ businessId, callId, speaker, text, language = null }) {
  if (!callId || !text) return;
  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (!store.ai_call_transcripts) store.ai_call_transcripts = [];
    store.ai_call_transcripts.push({
      id: Date.now() + Math.random(),
      business_id: Number(businessId),
      call_id: Number(callId),
      speaker,
      text,
      language,
      is_final: true,
      created_at: new Date().toISOString()
    });
    saveMemoryStore();
  } else {
    await executeQuery(
      `INSERT INTO ai_call_transcripts (business_id, call_id, speaker, text, language, is_final)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [Number(businessId), Number(callId), speaker, String(text), language]
    ).catch(() => {});
  }

  try {
    emitToTenant(Number(businessId), 'calling:transcript', {
      callId: Number(callId),
      speaker,
      text,
      language,
      timestamp: new Date().toISOString()
    });
  } catch (_) {}
}

async function streamLlmResponse({ agent, providerCfg, systemInstruction, history, userText, onSentence }) {
  const runtimeAi = await getRuntimeAiConfig().catch(() => ({}));
  const provider = agent.llm_provider || providerCfg.defaultLlmProvider || runtimeAi.activeProvider || 'gemini';
  const model = agent.llm_model || providerCfg.defaultLlmModel || runtimeAi.toolModel || 'gemini-2.5-flash';
  const temperature = Number(agent.temperature ?? 0.4);
  const maxTokens = Number(agent.max_tokens ?? 300);

  let fullText = '';
  let sentenceBuf = '';
  let inputTokens = Math.ceil((systemInstruction.length + userText.length) / 4);
  let outputTokens = 0;

  const flushSentences = async (force = false) => {
    while (true) {
      const match = sentenceBuf.match(/^([\s\S]*?[.!?।\n])(\s+|$)/);
      if (match) {
        const sentence = match[1].trim();
        sentenceBuf = sentenceBuf.slice(match[0].length);
        if (sentence) await onSentence(sentence);
      } else {
        break;
      }
    }
    if (force && sentenceBuf.trim()) {
      const rem = sentenceBuf.trim();
      sentenceBuf = '';
      await onSentence(rem);
    }
  };

  if (provider === 'openai' && (process.env.OPENAI_API_KEY || runtimeAi.apiKey)) {
    const apiKey = process.env.OPENAI_API_KEY || runtimeAi.apiKey;
    const messages = [
      { role: 'system', content: systemInstruction },
      ...history.slice(-10).map((h) => ({ role: h.speaker === 'customer' ? 'user' : 'assistant', content: h.text })),
      { role: 'user', content: userText }
    ];

    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: model.includes('gpt') ? model : 'gpt-4o-mini', messages, temperature, max_tokens: maxTokens, stream: true }),
      signal: AbortSignal.timeout(15000)
    });

    if (resp.ok && resp.body) {
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let lineBuf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        lineBuf += decoder.decode(value, { stream: true });
        const lines = lineBuf.split('\n');
        lineBuf = lines.pop() || '';
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const payload = line.slice(6).trim();
          if (payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload);
            const delta = parsed?.choices?.[0]?.delta?.content || '';
            if (delta) {
              fullText += delta;
              sentenceBuf += delta;
              await flushSentences(false);
            }
          } catch (_) {}
        }
      }
      await flushSentences(true);
      outputTokens = Math.ceil(fullText.length / 4);
      return { text: fullText, inputTokens, outputTokens };
    }
  }

  // Default: Google Gemini Streaming
  const geminiKey = process.env.GEMINI_API_KEY || runtimeAi.apiKey;
  if (geminiKey && !String(geminiKey).startsWith('placeholder')) {
    const ai = new GoogleGenAI({ apiKey: geminiKey });
    const promptWithHistory = [
      ...history.slice(-10).map((h) => `${h.speaker === 'customer' ? 'Caller' : 'Agent'}: ${h.text}`),
      `Caller: ${userText}`
    ].join('\n');

    const stream = await ai.models.generateContentStream({
      model: model.includes('gemini') ? model : 'gemini-2.5-flash',
      contents: [{ role: 'user', parts: [{ text: promptWithHistory }] }],
      config: { systemInstruction, temperature, maxOutputTokens: maxTokens }
    });

    for await (const chunk of stream) {
      const delta = chunk?.text || '';
      if (delta) {
        fullText += delta;
        sentenceBuf += delta;
        await flushSentences(false);
      }
    }
    await flushSentences(true);
    outputTokens = Math.ceil(fullText.length / 4);
    return { text: fullText, inputTokens, outputTokens };
  }

  // Offline safe fallback
  const fallback = 'Thank you for sharing that. Could you please confirm your name so our specialist can assist you right away?';
  await onSentence(fallback);
  return { text: fallback, inputTokens, outputTokens: Math.ceil(fallback.length / 4) };
}

/**
 * Isolated Real-Time Call Session
 */
export class CallSession {
  constructor({ ws, streamSid, callSid, businessId, agentId, callId, callerNumber }) {
    this.ws = ws;
    this.streamSid = streamSid;
    this.callSid = callSid;
    this.businessId = Number(businessId);
    this.agentId = Number(agentId);
    this.callId = Number(callId);
    this.callerNumber = callerNumber;

    this.agent = null;
    this.providerCfg = null;
    this.stt = null;
    this.lockedLanguage = null;
    this.history = [];
    this.isSpeaking = false;
    this.ttsAbortController = null;
    this.lastActivityAt = Date.now();
    this.startedAt = Date.now();
    this.sttSeconds = 0;
    this.ttsChars = 0;
    this.llmInTokens = 0;
    this.llmOutTokens = 0;
    this.silenceTimer = null;
    this.maxDurationTimer = null;
    this.closed = false;
  }

  async init() {
    this.agent = await getCallAgentById(this.businessId, this.agentId);
    this.providerCfg = await getCallingProviderConfig(this.businessId, true);

    if (this.agent.language_mode && this.agent.language_mode !== 'auto') {
      this.lockedLanguage = this.agent.language_mode;
    }

    // Initialize ElevenLabs Realtime STT if API key present
    if (this.providerCfg.elevenlabsApiKey) {
      this.stt = new ElevenLabsRealtimeStt({
        apiKey: this.providerCfg.elevenlabsApiKey,
        languageCode: this.lockedLanguage,
        onPartial: () => {
          this.lastActivityAt = Date.now();
        },
        onFinal: (transcript, lang) => {
          this.handleCallerUtterance(transcript, lang).catch((err) => {
            logger.error(`[CallSession:${this.callId}] Utterance error: ${err.message}`);
          });
        },
        onError: (err) => {
          logger.warn(`[CallSession:${this.callId}] STT warning: ${err.message}`);
        }
      });
      this.stt.connect();
    }

    // Silence & max duration timers
    const silenceMs = (this.agent.silence_timeout_sec || 12) * 1000;
    this.silenceTimer = setInterval(() => {
      if (this.closed) return;
      if (!this.isSpeaking && Date.now() - this.lastActivityAt > silenceMs) {
        this.lastActivityAt = Date.now();
        const prompt = this.lockedLanguage === 'hi' || this.lockedLanguage === 'hinglish'
          ? 'Kya aap line par hain? Main aapki kaise madad kar sakta hoon?'
          : 'Are you still there? How can I help you further?';
        this.speakText(prompt).catch(() => {});
      }
    }, 3000);

    const maxMs = (this.agent.max_duration_sec || 600) * 1000;
    this.maxDurationTimer = setTimeout(() => {
      this.endSession('max_duration_reached').catch(() => {});
    }, maxMs);

    // Speak initial greeting
    if (this.agent.greeting_text) {
      await saveTranscriptTurn({
        businessId: this.businessId,
        callId: this.callId,
        speaker: 'ai',
        text: this.agent.greeting_text,
        language: this.lockedLanguage
      });
      this.history.push({ speaker: 'ai', text: this.agent.greeting_text });
      await this.speakText(this.agent.greeting_text);
    }
  }

  handleIncomingMedia(base64Payload) {
    if (this.closed || !base64Payload) return;
    const pcm8k = Buffer.from(base64Payload, 'base64');
    this.sttSeconds += pcm8k.length / 16000;

    // Fast VAD check for barge-in interruption
    const energy = computeRmsEnergy(pcm8k);
    if (energy > 0.04) {
      this.lastActivityAt = Date.now();
      if (this.isSpeaking && this.agent?.barge_in_enabled) {
        this.interruptAiSpeech();
      }
    }

    if (this.stt) {
      const pcm16k = upsample8kTo16k(pcm8k);
      this.stt.sendAudio16k(pcm16k);
    }
  }

  interruptAiSpeech() {
    if (this.ttsAbortController) {
      this.ttsAbortController.abort();
      this.ttsAbortController = null;
    }
    this.isSpeaking = false;
    if (this.ws && this.ws.readyState === 1 && this.streamSid) {
      this.ws.send(JSON.stringify({ event: 'clear', streamSid: this.streamSid }));
    }
  }

  async speakText(text) {
    if (this.closed || !text || !this.providerCfg?.elevenlabsApiKey) return;
    this.interruptAiSpeech();

    const controller = new AbortController();
    this.ttsAbortController = controller;
    this.isSpeaking = true;

    try {
      const chars = await streamElevenLabsTtsPcm8k({
        apiKey: this.providerCfg.elevenlabsApiKey,
        voiceId: this.agent?.voice_id,
        text,
        voiceSettings: this.agent?.voice_settings || {},
        abortSignal: controller.signal,
        onChunk8k: async (pcm8k) => {
          if (this.closed || controller.signal.aborted || !this.ws || this.ws.readyState !== 1) return;
          const frames = chunkPcmBuffer(pcm8k, 3200);
          for (const frame of frames) {
            if (controller.signal.aborted || this.ws.readyState !== 1) break;
            this.ws.send(
              JSON.stringify({
                event: 'media',
                streamSid: this.streamSid,
                media: { payload: frame.toString('base64') }
              })
            );
          }
        }
      });
      this.ttsChars += chars;
    } catch (err) {
      if (err.name !== 'AbortError') {
        logger.warn(`[CallSession:${this.callId}] TTS stream warning: ${err.message}`);
      }
    } finally {
      if (this.ttsAbortController === controller) {
        this.isSpeaking = false;
        this.ttsAbortController = null;
      }
    }
  }

  async handleCallerUtterance(transcript, detectedLangHint = null) {
    const cleanText = String(transcript || '').trim();
    if (!cleanText || this.closed) return;

    this.lastActivityAt = Date.now();
    this.lockedLanguage = detectSpokenLanguage(cleanText, this.lockedLanguage || detectedLangHint);

    await saveTranscriptTurn({
      businessId: this.businessId,
      callId: this.callId,
      speaker: 'customer',
      text: cleanText,
      language: this.lockedLanguage
    });
    this.history.push({ speaker: 'customer', text: cleanText });

    const kbContext = await getCallingAgentContext(this.businessId, this.agentId, cleanText);
    const systemInstruction = buildVoiceSystemInstruction(this.agent, this.lockedLanguage, kbContext);

    const llmRes = await streamLlmResponse({
      agent: this.agent,
      providerCfg: this.providerCfg,
      systemInstruction,
      history: this.history,
      userText: cleanText,
      onSentence: async (sentence) => {
        if (!this.closed) {
          await this.speakText(sentence);
        }
      }
    });

    this.llmInTokens += llmRes.inputTokens;
    this.llmOutTokens += llmRes.outputTokens;

    if (llmRes.text) {
      this.history.push({ speaker: 'ai', text: llmRes.text });
      await saveTranscriptTurn({
        businessId: this.businessId,
        callId: this.callId,
        speaker: 'ai',
        text: llmRes.text,
        language: this.lockedLanguage
      });
    }
  }

  async endSession(reason = 'completed') {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.silenceTimer);
    clearTimeout(this.maxDurationTimer);
    this.interruptAiSpeech();
    if (this.stt) this.stt.close();

    activeSessions.delete(this.callSid || String(this.callId));

    const durationSec = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
    const customerTurns = this.history.filter((h) => h.speaker === 'customer').map((h) => h.text);
    const summary = customerTurns.length > 0
      ? `AI Call (${this.lockedLanguage || 'en'}, ${durationSec}s): Caller discussed "${customerTurns.slice(0, 3).join(' / ')}".`
      : `AI Call (${durationSec}s) ended (${reason}).`;

    // Extract structured details
    const combinedCustomerText = customerTurns.join(' ');
    const nameMatch = combinedCustomerText.match(/(?:my name is|i am|this is|name is)\s+([A-Za-z][A-Za-z\s]{1,30})/i);
    const emailMatch = combinedCustomerText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const extraction = {
      customer_name: nameMatch?.[1]?.trim() || null,
      customer_email: emailMatch?.[0]?.toLowerCase() || null,
      intent: /price|cost|buy|book|demo|interested|quote/i.test(combinedCustomerText) ? 'qualified' : 'inquiry',
      requirement: customerTurns.slice(0, 2).join(' | ').slice(0, 300) || null,
      sentiment: /thank|great|good|yes|sure/i.test(combinedCustomerText) ? 'positive' : 'neutral'
    };

    if (!isUsingFallback()) {
      await executeQuery(
        `UPDATE ai_calls SET status = 'completed', duration_sec = ?, detected_language = ?, outcome = ?, summary = ?, ended_at = NOW() WHERE id = ?`,
        [durationSec, this.lockedLanguage || 'en', extraction.intent, summary, this.callId]
      ).catch(() => {});

      await executeQuery(
        `INSERT INTO ai_call_extractions (business_id, call_id, customer_name, customer_email, intent, requirement, sentiment, extracted_json, synced_to_crm)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE
           customer_name = VALUES(customer_name),
           customer_email = VALUES(customer_email),
           intent = VALUES(intent),
           requirement = VALUES(requirement),
           sentiment = VALUES(sentiment),
           extracted_json = VALUES(extracted_json),
           synced_to_crm = 1`,
        [
          this.businessId,
          this.callId,
          extraction.customer_name,
          extraction.customer_email,
          extraction.intent,
          extraction.requirement,
          extraction.sentiment,
          JSON.stringify(extraction)
        ]
      ).catch(() => {});

      const estCost = Number(((durationSec / 60) * 0.03 + (this.ttsChars * 0.00003)).toFixed(6));
      await executeQuery(
        `INSERT INTO ai_call_usage_logs (business_id, call_id, agent_id, duration_sec, stt_seconds, tts_characters, llm_input_tokens, llm_output_tokens, estimated_cost_usd)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          this.businessId,
          this.callId,
          this.agentId,
          durationSec,
          Math.round(this.sttSeconds),
          this.ttsChars,
          this.llmInTokens,
          this.llmOutTokens,
          estCost
        ]
      ).catch(() => {});
    }

    // Sync into unified CRM (contacts & leads)
    if (this.callerNumber) {
      await syncCallToCrm({
        businessId: this.businessId,
        callId: this.callId,
        agentName: this.agent?.name || 'AI Calling Agent',
        phone: this.callerNumber,
        extraction,
        summary,
        outcome: extraction.intent
      }).catch(() => {});
    }

    try {
      emitToTenant(this.businessId, 'calling:call_updated', {
        callId: this.callId,
        status: 'completed',
        durationSec,
        summary
      });
    } catch (_) {}
  }
}

export function registerCallSession(key, session) {
  activeSessions.set(key, session);
}
