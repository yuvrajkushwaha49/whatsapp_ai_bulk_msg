# AI Calling Agent Module — Setup & API Reference

## 1. Environment Variables (`backend/.env`)
Optional platform-level defaults (per-tenant encrypted keys can also be configured in **AI Calling → Calling Settings**):

```env
EXOTEL_ACCOUNT_SID=your_exotel_sid
EXOTEL_API_KEY=your_exotel_api_key
EXOTEL_API_TOKEN=your_exotel_api_token
EXOTEL_SUBDOMAIN=api.exotel.com
EXOTEL_CALLER_ID=+91XXXXXXXXXX
EXOTEL_APP_ID=your_voicebot_flow_id
EXOTEL_WEBHOOK_SECRET=optional_webhook_secret
ELEVENLABS_API_KEY=your_elevenlabs_api_key
PUBLIC_API_URL=https://aiveexa.com
```

## 2. Exotel Configuration
- **Inbound Webhook**: `POST https://<your-domain>/api/calling/webhooks/exotel/inbound`
- **Status Callback**: `POST https://<your-domain>/api/calling/webhooks/exotel/status`
- **Bidirectional Media Stream (PCM 16-bit 8kHz Mono)**: `wss://<your-domain>/ws/calling/exotel`

## 3. REST API Endpoints (`/api/calling`)
All endpoints (except `/webhooks/exotel/*`) require `Authorization: Bearer <JWT>` and tenant context:
- `GET / PUT /api/calling/settings` — Encrypted Exotel & ElevenLabs credentials
- `GET /api/calling/voices` & `POST /api/calling/voices/preview` — ElevenLabs voice library & audio preview
- `GET / POST /api/calling/agents` & `GET / PUT / DELETE /api/calling/agents/:id` — AI Calling Agent Builder
- `GET / POST / DELETE /api/calling/agents/:id/knowledge` — Agent-isolated knowledge base
- `GET / POST /api/calling/campaigns` & `POST /api/calling/campaigns/:id/start` — Outbound calling campaigns
- `POST /api/calling/outbound/single` — Trigger single AI call
- `GET /api/calling/calls`, `GET /api/calling/calls/:id`, `POST /api/calling/calls/:id/hangup` — Live & historical calls + transcripts
- `GET /api/calling/analytics` & `GET /api/calling/usage` — Calling KPIs & usage logs
