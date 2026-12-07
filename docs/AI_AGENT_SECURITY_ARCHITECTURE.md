# Enterprise AI Security & 8-Layer Agent Architecture

This document records the implemented 8-Layer Workians / CampaignFlow AI Agent architecture and security controls.

## Architecture Overview

1. **Layer 1 — AI API Gateway** ([aiPlatform.routes.js](file:///d:/Yuvi/React_App/Deleted/aisency/backend/src/modules/ai_platform/aiPlatform.routes.js), [requestContext.js](file:///d:/Yuvi/React_App/Deleted/aisency/backend/src/modules/ai_platform/requestContext.js), [rateLimiter.js](file:///d:/Yuvi/React_App/Deleted/aisency/backend/src/modules/ai_platform/rateLimiter.js))
   - Tight `512kb` JSON payload limit, unique `x-request-id` correlation, JWT authentication, strict tenant isolation ([tenant.js](file:///d:/Yuvi/React_App/Deleted/aisency/backend/src/middleware/tenant.js)), Zod schema validation, and Redis-backed tenant/agent rate limiting.
2. **Layer 2 — System Prompt Management** ([promptManager.service.js](file:///d:/Yuvi/React_App/Deleted/aisency/backend/src/modules/ai_platform/promptManager.service.js))
   - Versioned immutable prompt instructions (`agentIdentity`, `businessIdentity`, `personality`, `tone`, `language`, `businessRules`, `allowedActions`, `restrictedActions`, `fallbackBehavior`, `handoffInstructions`), strictly isolated from retrieved untrusted data.
3. **Layer 3 — RAG Knowledge Architecture** ([rag.service.js](file:///d:/Yuvi/React_App/Deleted/aisency/backend/src/modules/ai_platform/rag.service.js), [ssrfGuard.js](file:///d:/Yuvi/React_App/Deleted/aisency/backend/src/modules/ai_platform/ssrfGuard.js))
   - Gemini-compatible embeddings (`text-embedding-004` + deterministic local fallback), Qdrant REST adapter + tenant/agent-isolated vector store, semantic chunking, hybrid scoring, confidence thresholds, SSRF-safe URL ingestion, deletion vector cleanup, and cache invalidation.
4. **Layer 4 — MCP & Tool Integration** ([tools.service.js](file:///d:/Yuvi/React_App/Deleted/aisency/backend/src/modules/ai_platform/tools.service.js))
   - Explicit registry (`capture_lead`, `qualify_lead`, `create_crm_lead`, `check_availability`, `book_callback`, `handoff_to_human`, `send_information`), Zod input & output validation, allowlisting, timeouts, idempotency keys, confirmation gates, audit logging, and SSRF-safe controlled MCP REST adapter.
5. **Layer 5 — OAuth + RBAC + User-Level Authorization** ([rbac.service.js](file:///d:/Yuvi/React_App/Deleted/aisency/backend/src/modules/ai_platform/rbac.service.js), [oauthVault.service.js](file:///d:/Yuvi/React_App/Deleted/aisency/backend/src/modules/ai_platform/oauthVault.service.js))
   - Least-privilege RBAC + resource ownership checks (`403` on violation), AES-256-GCM encrypted user-delegated OAuth token vault with refresh/expiry/revocation, and `public_channel_service` principal scoping for anonymous Widget/WhatsApp visitors.
6. **Layer 6 — AI Guardrails & Injection Protection** ([guardrails.service.js](file:///d:/Yuvi/React_App/Deleted/aisency/backend/src/modules/ai_platform/guardrails.service.js))
   - Input detection (prompt injection, jailbreak, SQLi/XSS, PII), untrusted `<untrusted_retrieved_data>` context isolation, and output checks (system prompt leak blocking, secret redaction, grounding enforcement).
7. **Layer 7 — Redis Cache + Model Router** ([cacheRouter.service.js](file:///d:/Yuvi/React_App/Deleted/aisency/backend/src/modules/ai_platform/cacheRouter.service.js))
   - Permission-aware, tenant/agent/knowledge-version-scoped exact + semantic Redis cache and lightweight/reasoning/tool-calling Model Router.
8. **Layer 8 — Observability + Tracing + Evaluations** ([observability.service.js](file:///d:/Yuvi/React_App/Deleted/aisency/backend/src/modules/ai_platform/observability.service.js), [evaluations.service.js](file:///d:/Yuvi/React_App/Deleted/aisency/backend/src/modules/ai_platform/evaluations.service.js))
   - Full secret-redacted execution traces, cost/latency/cache dashboards, and automated security evaluation gate blocking production publication when mandatory checks fail.
