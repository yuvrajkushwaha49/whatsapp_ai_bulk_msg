import crypto from 'crypto';
import { Router } from 'express';
import { GoogleGenAI } from '@google/genai';
import * as aiCopyService from './ai.service.js';
import * as chatbotService from '../../services/ai/chatbot.service.js';
import * as conversationService from '../../services/ai/conversation.service.js';
import * as knowledgeBaseService from '../../services/ai/knowledgeBase.service.js';
import * as geminiService from '../../services/ai/gemini.service.js';
import { verifyAiProviderConnection } from '../ai_platform/aiConfig.service.js';
import { authenticate } from '../../middleware/auth.js';
import { requireTenant, requireSuperAdmin } from '../../middleware/tenant.js';
import { executeQuery } from '../../database/db.js';
import { encryptToken } from '../../utils/crypto.js';

const router = Router();

// All AI routes require user authentication
router.use(authenticate);

// 1. Client & Common AI Chatbot Endpoints

/**
 * POST /api/ai/chat
 * Send a message to the WhatsApp SaaS AI Support Assistant
 */
router.post('/chat', requireTenant, async (req, res, next) => {
  try {
    const { conversationId, message } = req.body;
    const tenantId = req.businessId;
    const userId = req.user.id;

    const result = await chatbotService.processChatMessage({
      tenantId,
      userId,
      conversationId: conversationId ? Number(conversationId) : null,
      message
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/ai/conversations
 * Create a fresh conversation
 */
router.post('/conversations', requireTenant, async (req, res, next) => {
  try {
    const { title } = req.body || {};
    const tenantId = req.businessId;
    const userId = req.user.id;

    const conv = await conversationService.createConversation(tenantId, userId, title);
    res.status(201).json({ success: true, conversation: conv });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/ai/conversations
 * Get authenticated user's active conversations
 */
router.get('/conversations', requireTenant, async (req, res, next) => {
  try {
    const tenantId = req.businessId;
    const userId = req.user.id;
    const { page = 1, limit = 20 } = req.query;

    const data = await conversationService.getConversations(tenantId, userId, { page, limit });
    res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/ai/conversations/:id
 * Get conversation history after validating tenant ownership
 */
router.get('/conversations/:id', requireTenant, async (req, res, next) => {
  try {
    const conversationId = Number(req.params.id);
    const tenantId = req.businessId;
    const userId = req.user.id;
    const isSuper = req.user.role === 'superadmin';

    const data = await conversationService.getConversationWithMessages(conversationId, tenantId, userId, isSuper);
    res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/ai/conversations/:id
 * Delete or archive conversation
 */
router.delete('/conversations/:id', requireTenant, async (req, res, next) => {
  try {
    const conversationId = Number(req.params.id);
    const tenantId = req.businessId;
    const userId = req.user.id;
    const isSuper = req.user.role === 'superadmin';

    const result = await conversationService.deleteConversation(conversationId, tenantId, userId, isSuper);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/ai/feedback
 * Submit helpful / not helpful feedback for an assistant response
 */
router.post('/feedback', requireTenant, async (req, res, next) => {
  try {
    const { conversationId, messageId, feedbackType, feedbackComment } = req.body;
    const tenantId = req.businessId;
    const userId = req.user.id;

    const result = await conversationService.saveFeedback({
      conversationId: Number(conversationId),
      messageId: Number(messageId),
      userId,
      tenantId,
      feedbackType,
      feedbackComment
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

import { GoogleGenAI } from '@google/genai';
import { encryptToken, decryptToken } from '../../utils/crypto.js';
// 2. Super Admin Suite Endpoints
import { GoogleGenAI } from '@google/genai';
import { encryptToken, decryptToken } from '../../utils/crypto.js';

/**
 * GET /api/ai/admin/analytics
 * Real database-calculated analytics on AI usage, tokens, feedback, cost
 */
router.get('/admin/analytics', requireSuperAdmin, async (req, res, next) => {
  try {
    const { timeRange = '30d', tenantId } = req.query;
    const data = await conversationService.getAdminAnalytics({ timeRange, tenantId });
    res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/ai/admin/conversations
 * Super Admin conversation monitoring across tenants
 */
router.get('/admin/conversations', requireSuperAdmin, async (req, res, next) => {
  try {
    const { page = 1, limit = 20, tenantId, search } = req.query;
    const data = await conversationService.getAdminConversations({ page, limit, tenantId, search });
    res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/ai/admin/knowledge-base/status
 * Check Knowledge Base indexing status
 */
router.get('/admin/knowledge-base/status', requireSuperAdmin, async (req, res, next) => {
  try {
    const status = await knowledgeBaseService.getKnowledgeBaseStatus();
    res.json({ success: true, status });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/ai/admin/knowledge-base/reindex
 * Trigger on-demand document re-indexing
 */
router.post('/admin/knowledge-base/reindex', requireSuperAdmin, async (req, res, next) => {
  try {
    const result = await knowledgeBaseService.indexKnowledgeBase();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/ai/admin/settings
 * Read current AI settings (without exposing secret keys)
 */
router.get('/admin/settings', requireSuperAdmin, async (req, res, next) => {
  try {
    const config = await geminiService.getModelConfig();
    const rows = await executeQuery('SELECT setting_key, setting_value, updated_at FROM ai_settings');
    const settingsMap = {};
    if (Array.isArray(rows)) {
      rows.forEach(r => {
        settingsMap[r.setting_key] = r.setting_value;
      });
    }

    const effectiveKey = config.apiKey || '';
    const hasKey = Boolean(effectiveKey && effectiveKey !== 'placeholder_gemini_key' && !String(effectiveKey).startsWith('placeholder'));
    const maskedKey = hasKey && effectiveKey.length >= 8 ? `${effectiveKey.slice(0, 4)}...${effectiveKey.slice(-4)}` : (hasKey ? '****' : null);
    const models = await geminiService.getSupportModelProfiles();

    res.json({
      success: true,
      settings: {
        ai_chat_enabled: settingsMap.ai_chat_enabled ?? 'true',
        active_provider: config.provider || 'gemini',
        gemini_model: config.model,
        ai_temperature: settingsMap.ai_temperature || String(config.temperature),
        ai_max_tokens: settingsMap.ai_max_tokens || String(config.maxTokens),
        ai_request_timeout: settingsMap.ai_request_timeout || String(config.timeoutMs),
        rate_limit_per_minute: settingsMap.rate_limit_per_minute || '20',
        has_gemini_key: hasKey,
        gemini_key_masked: maskedKey,
        models
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/ai/admin/settings
 * Update permitted AI settings
 */
router.post('/admin/settings', requireSuperAdmin, async (req, res, next) => {
  try {
    const allowedKeys = [
      'ai_chat_enabled',
      'gemini_model',
      'ai_temperature',
      'ai_max_tokens',
      'ai_request_timeout',
      'rate_limit_per_minute'
    ];

    const updates = req.body || {};

    // Verify & encrypt dedicated AI Support Gemini API key if provided
    if (updates.clear_gemini_key) {
      await executeQuery(`DELETE FROM ai_settings WHERE setting_key = 'gemini_api_key_encrypted'`);
    } else if (updates.gemini_api_key && String(updates.gemini_api_key).trim()) {
      const cleanKey = String(updates.gemini_api_key).trim();
      const targetModel = /^gemini-(1\.5|2\.5)-/i.test(String(updates.gemini_model || ''))
        ? 'gemini-3.5-flash-lite'
        : (updates.gemini_model || 'gemini-3.5-flash-lite');
      try {
        const ai = new GoogleGenAI({ apiKey: cleanKey });
        await ai.models.generateContent({
          model: targetModel,
          contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }],
          config: { maxOutputTokens: 10, temperature: 0 }
        });
      } catch (verErr) {
        return res.status(422).json({
          success: false,
          error: { code: 'AI_API_VERIFICATION_FAILED', message: verErr?.message || 'Gemini API Key verification failed.' }
        });
      }
      const encKey = encryptToken(cleanKey);
      await executeQuery(
        `INSERT INTO ai_settings (setting_key, setting_value)
         VALUES ('gemini_api_key_encrypted', ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = NOW()`,
        [encKey]
      );
    }

    for (const key of Object.keys(updates)) {
      if (allowedKeys.includes(key)) {
        await executeQuery(
          `INSERT INTO ai_settings (setting_key, setting_value)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = NOW()`,
          [key, String(updates[key])]
        );
      }
    }

    geminiService.clearSettingsCache();
    res.json({ success: true, message: 'AI settings updated successfully.' });
  } catch (err) {
    next(err);
  }
});

async function saveSupportModelsList(models) {
  await executeQuery(
    `INSERT INTO ai_settings (setting_key, setting_value)
     VALUES ('support_models_json', ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = NOW()`,
    [JSON.stringify(models)]
  );
  geminiService.clearSettingsCache();
}

/**
 * POST /api/ai/admin/settings/test
 * Verify live connectivity for a Support AI provider/model/key
 */
router.post('/admin/settings/test', requireSuperAdmin, async (req, res, next) => {
  try {
    const config = await geminiService.getModelConfig();
    const provider = req.body?.provider || config.provider || 'gemini';
    const model = geminiService.normalizeSupportModel(provider, req.body?.model || config.model);
    const apiKey = req.body?.apiKey ? String(req.body.apiKey).trim() : config.apiKey;

    const result = await verifyAiProviderConnection({ provider, apiKey, model });
    if (!result.ok) {
      return res.status(422).json({
        success: false,
        error: { code: 'AI_API_VERIFICATION_FAILED', message: result.error }
      });
    }
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/ai/admin/settings/models
 * Add a new verified AI Model profile for AI Support Assistant
 */
router.post('/admin/settings/models', requireSuperAdmin, async (req, res, next) => {
  try {
    const { name, provider = 'gemini', model, apiKey, enabled = true, isDefault = false } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Profile name is required.' } });
    }
    if (!['gemini', 'openai', 'anthropic'].includes(provider)) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid AI provider.' } });
    }
    const cleanKey = String(apiKey || '').trim();
    if (!cleanKey) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Valid API Key is required.' } });
    }

    const cleanModel = geminiService.normalizeSupportModel(provider, model);
    const verification = await verifyAiProviderConnection({ provider, apiKey: cleanKey, model: cleanModel });
    if (!verification.ok) {
      return res.status(422).json({
        success: false,
        error: { code: 'AI_API_VERIFICATION_FAILED', message: verification.error || 'AI API verification failed.' }
      });
    }

    const config = await geminiService.getModelConfig();
    const current = Array.isArray(config.rawModels) ? [...config.rawModels] : [];
    const shouldBeDefault = Boolean(isDefault) || current.length === 0;
    const updated = shouldBeDefault ? current.map((m) => ({ ...m, isDefault: false })) : current;

    updated.push({
      id: crypto.randomUUID(),
      name: String(name).trim(),
      provider,
      model: cleanModel,
      encryptedApiKey: encryptToken(cleanKey),
      enabled: Boolean(enabled),
      isDefault: shouldBeDefault,
      createdAt: new Date().toISOString()
    });

    await saveSupportModelsList(updated);
    const models = await geminiService.getSupportModelProfiles();
    res.json({ success: true, models, verification });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/ai/admin/settings/models/:profileId
 * Toggle enabled or set as primary default for Support AI model profile
 */
router.patch('/admin/settings/models/:profileId', requireSuperAdmin, async (req, res, next) => {
  try {
    const { profileId } = req.params;
    const { enabled, isDefault } = req.body || {};
    const config = await geminiService.getModelConfig();
    const current = Array.isArray(config.rawModels) ? [...config.rawModels] : [];
    const idx = current.findIndex((m) => m.id === profileId);
    if (idx === -1) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Model profile not found.' } });
    }

    let updated = current.map((m, i) => {
      if (i !== idx) return isDefault === true ? { ...m, isDefault: false } : m;
      return {
        ...m,
        ...(enabled !== undefined ? { enabled: Boolean(enabled) } : {}),
        ...(isDefault !== undefined ? { isDefault: Boolean(isDefault), ...(isDefault ? { enabled: true } : {}) } : {})
      };
    });

    await saveSupportModelsList(updated);
    const models = await geminiService.getSupportModelProfiles();
    res.json({ success: true, models });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/ai/admin/settings/models/:profileId
 * Remove a Support AI model profile
 */
router.delete('/admin/settings/models/:profileId', requireSuperAdmin, async (req, res, next) => {
  try {
    const { profileId } = req.params;
    const config = await geminiService.getModelConfig();
    const current = Array.isArray(config.rawModels) ? [...config.rawModels] : [];
    const target = current.find((m) => m.id === profileId);
    if (!target) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Model profile not found.' } });
    }

    let updated = current.filter((m) => m.id !== profileId);
    if (target.isDefault && updated.length > 0) {
      const firstEnabledIdx = updated.findIndex((m) => m.enabled !== false);
      const promoteIdx = firstEnabledIdx >= 0 ? firstEnabledIdx : 0;
      updated[promoteIdx] = { ...updated[promoteIdx], isDefault: true };
    }

    await saveSupportModelsList(updated);
    const models = await geminiService.getSupportModelProfiles();
    res.json({ success: true, models });
  } catch (err) {
    next(err);
  }
});

// 3. Existing Legacy Endpoint Preservation
router.post('/generate-copy', requireTenant, async (req, res, next) => {
  try {
    const result = await aiCopyService.generateCopy(req.body);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

export default router;
