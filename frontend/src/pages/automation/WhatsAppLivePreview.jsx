import React from 'react';

export default function WhatsAppLivePreview({
  step,
  businessName = 'WhatsApp Support',
  triggerKeyword = 'hi',
  fallbackConfig = null,
  showFallbackPrompt = false
}) {
  const content = step?.content || 'Hello! Welcome to our automated WhatsApp assistance.';
  const buttons = Array.isArray(step?.buttons) ? step.buttons : [];

  const previewText = content
    .replace(/\{\{\s*name\s*\}\}/gi, 'Yuvraj')
    .replace(/\{\{\s*full_name\s*\}\}/gi, 'Yuvraj Kushwaha')
    .replace(/\{\{\s*phone\s*\}\}/gi, '+91 95657 63089')
    .replace(/\{\{\s*email\s*\}\}/gi, 'client@example.com')
    .replace(/\{\{\s*city\s*\}\}/gi, 'Mumbai');

  const formatWhatsAppText = (txt) => {
    return txt.split('\n').map((line, i) => {
      const parts = line.split(/(\*[^*]+\*)/g);
      return (
        <span key={i}>
          {parts.map((p, pIdx) => {
            if (p.startsWith('*') && p.endsWith('*')) {
              return <strong key={pIdx}>{p.slice(1, -1)}</strong>;
            }
            return p;
          })}
          {i < txt.split('\n').length - 1 && <br />}
        </span>
      );
    });
  };

  const now = new Date();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="bg-white rounded-4 border p-3 shadow-sm" style={{ borderColor: '#e2e8f0' }}>
      <div className="d-flex align-items-center justify-content-between mb-3">
        <div className="d-flex align-items-center gap-2">
          <span
            className="d-inline-flex align-items-center justify-content-center rounded-circle"
            style={{ width: '26px', height: '26px', backgroundColor: '#25D366', color: '#ffffff', fontSize: '0.85rem' }}
          >
            <i className="bi bi-whatsapp"></i>
          </span>
          <span className="fw-bold text-dark" style={{ fontSize: '0.92rem' }}>
            Live WhatsApp Preview
          </span>
        </div>
        <span
          className="badge rounded-pill px-2 py-1 fw-semibold"
          style={{ backgroundColor: '#dcfce7', color: '#15803d', fontSize: '0.72rem' }}
        >
          ● Real-Time
        </span>
      </div>

      {/* Phone Frame */}
      <div
        className="mx-auto overflow-hidden"
        style={{
          maxWidth: '320px',
          borderRadius: '28px',
          border: '6px solid #0f172a',
          backgroundColor: '#eae6df',
          boxShadow: '0 12px 28px rgba(15, 23, 42, 0.16)'
        }}
      >
        {/* WhatsApp Header */}
        <div
          className="d-flex align-items-center gap-2 px-3 py-2 text-white"
          style={{ backgroundColor: '#075E54' }}
        >
          <i className="bi bi-arrow-left" style={{ fontSize: '1rem' }}></i>
          <div
            className="d-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
            style={{ width: '32px', height: '32px', backgroundColor: '#25D366', color: '#ffffff', fontSize: '1rem' }}
          >
            <i className="bi bi-whatsapp"></i>
          </div>
          <div className="flex-grow-1 overflow-hidden" style={{ lineHeight: 1.2 }}>
            <div className="fw-bold text-truncate" style={{ fontSize: '0.84rem' }}>
              {businessName}
            </div>
            <div style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.8)' }}>
              Business Account
            </div>
          </div>
          <i className="bi bi-three-dots-vertical opacity-75"></i>
        </div>

        {/* Chat Body */}
        <div
          className="p-3 d-flex flex-column gap-2"
          style={{ minHeight: '360px', backgroundColor: '#eae6df' }}
        >
          {/* Customer Trigger Message */}
          <div
            className="bg-white px-3 py-2 shadow-sm align-self-start"
            style={{ borderRadius: '10px', borderTopLeftRadius: '2px', maxWidth: '80%', fontSize: '0.82rem' }}
          >
            <div className="text-dark">{triggerKeyword || 'hi'}</div>
            <div className="text-muted text-end" style={{ fontSize: '0.65rem' }}>{timeStr}</div>
          </div>

          {/* Automated Outbound Bubble */}
          <div
            className="px-3 py-2 shadow-sm align-self-end"
            style={{
              backgroundColor: '#d9fdd3',
              borderRadius: '10px',
              borderTopRightRadius: '2px',
              maxWidth: '88%',
              fontSize: '0.82rem',
              color: '#111827'
            }}
          >
            <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.4 }}>{formatWhatsAppText(previewText)}</div>
            <div className="text-end mt-1" style={{ fontSize: '0.65rem', color: '#64748b' }}>
              {timeStr} <i className="bi bi-check2-all text-primary ms-1"></i>
            </div>
          </div>

          {/* Quick Reply Buttons */}
          {buttons.length > 0 && (
            <div className="d-flex flex-column gap-2 mt-1">
              {buttons.map((btn, idx) => (
                <div
                  key={btn.id || idx}
                  className="bg-white text-center py-2 px-3 shadow-sm fw-semibold d-flex align-items-center justify-content-center gap-2"
                  style={{
                    borderRadius: '10px',
                    color: '#15803d',
                    fontSize: '0.82rem',
                    border: '1px solid #e2e8f0'
                  }}
                >
                  <i className="bi bi-reply" style={{ fontSize: '0.9rem' }}></i>
                  <span>{btn.text || `Option ${idx + 1}`}</span>
                </div>
              ))}
            </div>
          )}

          {/* Fallback Simulation */}
          {showFallbackPrompt && fallbackConfig && (
            <>
              <div
                className="bg-white px-3 py-2 shadow-sm align-self-start mt-2"
                style={{ borderRadius: '10px', borderTopLeftRadius: '2px', maxWidth: '80%', fontSize: '0.82rem' }}
              >
                <div className="text-dark">(Customer sends an unexpected reply)</div>
                <div className="text-muted text-end" style={{ fontSize: '0.65rem' }}>{timeStr}</div>
              </div>
              <div
                className="px-3 py-2 shadow-sm align-self-end"
                style={{ backgroundColor: '#d9fdd3', borderRadius: '10px', maxWidth: '88%', fontSize: '0.82rem' }}
              >
                {fallbackConfig.preQuestionLine && (
                  <div className="mb-1 text-muted small">{fallbackConfig.preQuestionLine}</div>
                )}
                <div className="fw-semibold">{fallbackConfig.question || 'Call back needed?'}</div>
                <div className="text-end mt-1" style={{ fontSize: '0.65rem', color: '#64748b' }}>
                  {timeStr} <i className="bi bi-check2-all text-primary ms-1"></i>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
