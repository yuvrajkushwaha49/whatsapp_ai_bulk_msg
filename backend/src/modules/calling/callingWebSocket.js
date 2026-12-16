import { WebSocketServer } from 'ws';
import { executeQuery } from '../../database/db.js';
import { CallSession, registerCallSession } from './callingConversation.service.js';
import { findCallAgentByPhoneNumber } from './callingAgents.service.js';
import logger from '../../utils/logger.js';

let wss = null;

/**
 * Attach raw WebSocket server for Exotel AgentStream media ONLY on /ws/calling/exotel
 * Keeps Socket.IO (/socket.io) completely untouched.
 */
export function initCallingWebSocketServer(httpServer) {
  if (wss) return wss;
  wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const urlPath = (request.url || '').split('?')[0];
    if (urlPath === '/ws/calling/exotel') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
    // Other upgrade paths (like /socket.io) are handled by Socket.IO
  });

  wss.on('connection', (ws) => {
    let session = null;

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        const evt = msg.event;

        if (evt === 'start') {
          const startData = msg.start || {};
          const streamSid = startData.stream_sid || msg.stream_sid || `str_${Date.now()}`;
          const callSid = startData.call_sid || '';
          const customParams = startData.custom_parameters || {};

          let businessId = Number(customParams.businessId || 0);
          let agentId = Number(customParams.agentId || 0);
          let callId = Number(customParams.callId || 0);
          let callerNumber = startData.from || startData.to || '';

          // Resolve from existing ai_calls record by callSid if available
          if ((!businessId || !agentId || !callId) && callSid) {
            const rows = await executeQuery(
              'SELECT id, business_id, agent_id, from_number, to_number FROM ai_calls WHERE exotel_call_sid = ? LIMIT 1',
              [callSid]
            ).catch(() => []);
            if (rows?.[0]) {
              callId = rows[0].id;
              businessId = rows[0].business_id;
              agentId = rows[0].agent_id;
              callerNumber = rows[0].from_number || rows[0].to_number || callerNumber;
            }
          }

          // Fallback: resolve inbound agent by dialed Exotel number
          if ((!businessId || !agentId) && startData.to) {
            const agent = await findCallAgentByPhoneNumber(startData.to).catch(() => null);
            if (agent) {
              businessId = agent.business_id;
              agentId = agent.id;
            }
          }

          if (businessId && agentId) {
            session = new CallSession({
              ws,
              streamSid,
              callSid,
              businessId,
              agentId,
              callId: callId || Date.now(),
              callerNumber
            });
            registerCallSession(callSid || streamSid, session);
            await session.init();
            logger.info(`📞 [CallingWS] Stream started for callSid=${callSid} (biz=${businessId}, agent=${agentId})`);
          } else {
            logger.warn(`[CallingWS] Could not resolve business/agent for stream start callSid=${callSid}`);
          }
        } else if (evt === 'media' && session) {
          const payload = msg.media?.payload;
          if (payload) session.handleIncomingMedia(payload);
        } else if (evt === 'stop' && session) {
          await session.endSession('stream_stopped');
          session = null;
        }
      } catch (err) {
        logger.error(`[CallingWS] Message handling error: ${err.message}`);
      }
    });

    ws.on('close', () => {
      if (session) {
        session.endSession('ws_closed').catch(() => {});
        session = null;
      }
    });
  });

  logger.info('🎙️ [CallingWS] Exotel WebSocket media gateway ready at /ws/calling/exotel');
  return wss;
}
