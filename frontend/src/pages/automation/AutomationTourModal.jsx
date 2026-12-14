import React, { useState, useEffect } from 'react';

const DASHBOARD_TOUR_STEPS = [
  {
    id: 'dash_new',
    tab: null,
    targetSelector: '[data-tour-target="new-automation-btn"]',
    pointerStep: 'Step 1',
    pointerText: 'Click Here',
    hintText: 'Click "+ New automation" to start creating a new WhatsApp automation.'
  },
  {
    id: 'dash_template',
    tab: null,
    targetSelector: '[data-tour-target="template-picker"]',
    pointerStep: 'Step 2',
    pointerText: 'Select Starting Template',
    hintText: 'Choose a template that fits your use case (e.g. Product Enquiry or Blank Canvas).'
  },
  {
    id: 'dash_details',
    tab: null,
    targetSelector: '[data-tour-target="automation-details"]',
    pointerStep: 'Step 3',
    pointerText: 'Enter Name & Create',
    hintText: 'Enter an Automation Name and click "Create and Continue".'
  }
];

const BUILDER_TOUR_STEPS = [
  {
    id: 'starts',
    tab: 'starts',
    targetSelector: '[data-tour-target="builder-tab-starts"]',
    pointerStep: 'Step 1',
    pointerText: 'Set Number & Keywords',
    hintText: 'Select your WhatsApp number and add trigger keywords (e.g. hi, price, demo).'
  },
  {
    id: 'messages',
    tab: 'messages',
    targetSelector: '[data-tour-target="builder-tab-messages"]',
    pointerStep: 'Step 2',
    pointerText: 'Build Messages & Buttons',
    hintText: 'Write your welcome message and add Quick Reply buttons with actions.'
  },
  {
    id: 'fallback',
    tab: 'fallback',
    targetSelector: '[data-tour-target="builder-tab-fallback"]',
    pointerStep: 'Step 3',
    pointerText: 'Configure Fallback & Callback',
    hintText: 'Enable Fallback to offer a callback when a customer sends an unexpected reply.'
  },
  {
    id: 'review',
    tab: 'review',
    targetSelector: '[data-tour-target="builder-publish-btn"]',
    pointerStep: 'Step 4',
    pointerText: 'Publish Your Flow',
    hintText: 'Review all steps and click the green "Publish" button to go live.'
  },
  {
    id: 'results',
    tab: 'results',
    targetSelector: '[data-tour-target="builder-tab-results"]',
    pointerStep: 'Step 5',
    pointerText: 'Track Live Results',
    hintText: 'Monitor triggered conversations, button clicks, and callbacks here.'
  }
];

function measureTargetWithBounds(selector) {
  const el = document.querySelector(selector);
  if (!el) return null;

  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;

  // Determine visible clip container (modal body vs main viewport below sticky navbar)
  const modalBody = el.closest('.modal-body, .modal-automation-body');
  let boundTop = 68;
  let boundBottom = window.innerHeight - 12;

  if (modalBody) {
    const mb = modalBody.getBoundingClientRect();
    boundTop = Math.max(12, mb.top + 2);
    boundBottom = Math.min(window.innerHeight - 12, mb.bottom - 2);
  }

  const visibleTop = Math.max(r.top, boundTop);
  const visibleBottom = Math.min(r.bottom, boundBottom);
  const isVisible = visibleBottom - visibleTop >= 18 && r.right > 0 && r.left < window.innerWidth;

  return {
    raw: { top: r.top, left: r.left, width: r.width, height: r.height, bottom: r.bottom },
    clamped: {
      top: visibleTop,
      left: Math.max(8, r.left),
      width: Math.min(r.width, window.innerWidth - 16),
      height: Math.max(0, visibleBottom - visibleTop),
      bottom: visibleBottom
    },
    bounds: { top: boundTop, bottom: boundBottom },
    isVisible
  };
}

export default function AutomationTourModal({
  isOpen,
  onClose,
  onSelectTab,
  mode = 'builder',
  externalStepId = null,
  onStepChange
}) {
  const steps = mode === 'dashboard' ? DASHBOARD_TOUR_STEPS : BUILDER_TOUR_STEPS;
  const [stepIdx, setStepIdx] = useState(0);
  const [targetInfo, setTargetInfo] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setStepIdx(0);
    }
  }, [isOpen, mode]);

  useEffect(() => {
    if (!isOpen || !externalStepId) return;
    const foundIdx = steps.findIndex(s => s.id === externalStepId);
    if (foundIdx !== -1 && foundIdx !== stepIdx) {
      setStepIdx(foundIdx);
    }
  }, [externalStepId, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const current = steps[stepIdx];
    if (current?.tab && typeof onSelectTab === 'function') {
      onSelectTab(current.tab);
    }
    if (current?.id && typeof onStepChange === 'function') {
      onStepChange(current.id);
    }
  }, [stepIdx, isOpen]);

  const current = steps[stepIdx] || steps[0];
  const nextStep = stepIdx < steps.length - 1 ? steps[stepIdx + 1] : null;
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === steps.length - 1;

  // Track highlighted target element position on screen & clamp to visible bounds
  useEffect(() => {
    if (!isOpen || !current?.targetSelector) {
      setTargetInfo(null);
      return;
    }

    const updateRect = () => {
      setTargetInfo(measureTargetWithBounds(current.targetSelector));
    };

    const scrollAndMeasure = () => {
      const el = document.querySelector(current.targetSelector);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
      updateRect();
    };

    scrollAndMeasure();
    const t0 = setTimeout(scrollAndMeasure, 60);
    const t1 = setTimeout(updateRect, 220);
    const t2 = setTimeout(updateRect, 450);
    window.addEventListener('resize', updateRect);
    window.addEventListener('scroll', updateRect, true);

    return () => {
      clearTimeout(t0);
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect, true);
    };
  }, [isOpen, current?.targetSelector, stepIdx]);

  if (!isOpen) return null;

  const pillWidth = Math.min(330, window.innerWidth - 32);
  const isVisible = Boolean(targetInfo?.isVisible);
  const rect = targetInfo?.clamped;

  // Decide whether pill sits above target, below target, or docked cleanly when target is scrolled off-screen
  let placement = 'docked';
  if (isVisible && rect && targetInfo?.bounds) {
    const spaceAbove = rect.top - targetInfo.bounds.top;
    const spaceBelow = targetInfo.bounds.bottom - rect.bottom;
    if (spaceAbove >= 165) {
      placement = 'above';
    } else if (spaceBelow >= 165) {
      placement = 'below';
    } else {
      placement = 'docked';
    }
  }

  const targetCenterX = rect
    ? rect.left + rect.width / 2
    : window.innerWidth / 2;
  const pillLeft = Math.min(
    window.innerWidth - pillWidth - 16,
    Math.max(16, targetCenterX - pillWidth / 2)
  );
  const arrowLeftInPill = Math.min(
    pillWidth - 28,
    Math.max(20, targetCenterX - pillLeft - 18)
  );

  let containerStyle;
  if (placement === 'above' && rect) {
    containerStyle = {
      position: 'fixed',
      bottom: `${Math.max(16, window.innerHeight - rect.top + 8)}px`,
      left: `${pillLeft}px`,
      width: `${pillWidth}px`,
      pointerEvents: 'none',
      transition: 'all 0.18s ease'
    };
  } else if (placement === 'below' && rect) {
    containerStyle = {
      position: 'fixed',
      top: `${Math.min(window.innerHeight - 150, rect.bottom + 8)}px`,
      left: `${pillLeft}px`,
      width: `${pillWidth}px`,
      pointerEvents: 'none',
      transition: 'all 0.18s ease'
    };
  } else {
    // Target is scrolled off-screen (or no vertical room): dock cleanly at bottom-right so Next/Back is NEVER lost or clipped
    containerStyle = {
      position: 'fixed',
      bottom: '20px',
      right: '20px',
      width: `${pillWidth}px`,
      pointerEvents: 'none',
      transition: 'all 0.18s ease'
    };
  }

  const handleFocusTarget = () => {
    if (!current?.targetSelector) return;
    const el = document.querySelector(current.targetSelector);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      setTimeout(() => setTargetInfo(measureTargetWithBounds(current.targetSelector)), 260);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 10055
      }}
    >
      {/* Glowing green box around the active target (strictly clamped inside visible bounds) */}
      {isVisible && rect && (
        <div
          style={{
            position: 'fixed',
            top: `${rect.top - 4}px`,
            left: `${rect.left - 4}px`,
            width: `${rect.width + 8}px`,
            height: `${rect.height + 8}px`,
            border: '2.5px solid #22c55e',
            borderRadius: '12px',
            boxShadow: '0 0 0 4px rgba(34, 197, 94, 0.22), 0 0 20px rgba(34, 197, 94, 0.5)',
            pointerEvents: 'none',
            transition: 'all 0.15s ease'
          }}
        />
      )}

      {/* Single-Step Inline Pointer Pill + Curved Green Arrow */}
      <div style={containerStyle}>
        {placement === 'below' && (
          <svg
            width="36"
            height="20"
            viewBox="0 0 36 20"
            fill="none"
            style={{ marginLeft: `${arrowLeftInPill}px`, marginBottom: '-2px', display: 'block', pointerEvents: 'none' }}
          >
            <path
              d="M18 18 C18 10, 21 5, 18 2"
              stroke="#16a34a"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M12 7 L18 1 L24 7"
              stroke="#16a34a"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}

        <div
          className="bg-white shadow-lg"
          style={{
            border: '1.5px solid #86efac',
            borderRadius: '16px',
            padding: '9px 12px',
            width: '100%',
            pointerEvents: 'auto',
            boxShadow: '0 10px 26px rgba(22, 163, 74, 0.22)'
          }}
        >
          <div className="d-flex align-items-center justify-content-between gap-2">
            <div className="d-flex align-items-center gap-2">
              <span
                className="badge rounded-pill fw-bold"
                style={{
                  backgroundColor: '#16a34a',
                  color: '#ffffff',
                  fontSize: '0.73rem',
                  padding: '4px 10px'
                }}
              >
                {current.pointerStep}
              </span>
              <span className="fw-bold text-dark" style={{ fontSize: '0.84rem' }}>
                {current.pointerText}
              </span>
            </div>

            <button
              type="button"
              className="btn-close"
              style={{ fontSize: '0.62rem' }}
              onClick={onClose}
              aria-label="Close Tour"
            />
          </div>

          <div className="text-secondary mt-1" style={{ fontSize: '0.75rem', lineHeight: 1.35 }}>
            {current.hintText}
          </div>

          {nextStep && (
            <div className="mt-1.5 px-2 py-1 rounded-2" style={{ backgroundColor: '#f0fdf4', fontSize: '0.71rem', color: '#15803d' }}>
              <strong>Up Next:</strong> {nextStep.pointerText}
            </div>
          )}

          <div className="d-flex align-items-center justify-content-between gap-2 mt-2 pt-1.5 border-top" style={{ borderColor: '#f1f5f9' }}>
            <div className="d-flex align-items-center gap-2">
              <span className="text-muted fw-semibold" style={{ fontSize: '0.7rem' }}>
                {stepIdx + 1} / {steps.length}
              </span>
              {!isVisible && current.targetSelector && (
                <button
                  type="button"
                  className="btn btn-link p-0 text-success fw-semibold text-decoration-none"
                  style={{ fontSize: '0.7rem' }}
                  onClick={handleFocusTarget}
                >
                  <i className="bi bi-crosshair me-1"></i>Show Step
                </button>
              )}
            </div>

            <div className="d-flex align-items-center gap-1.5">
              {!isFirst && (
                <button
                  type="button"
                  className="btn btn-sm btn-light border py-0 px-2 fw-semibold"
                  style={{ fontSize: '0.72rem', borderRadius: '999px', height: '24px' }}
                  onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                >
                  Back
                </button>
              )}
              {!isLast ? (
                <button
                  type="button"
                  className="btn btn-sm text-white py-0 px-2.5 fw-semibold"
                  style={{ backgroundColor: '#16a34a', borderColor: '#16a34a', fontSize: '0.72rem', borderRadius: '999px', height: '24px' }}
                  onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
                >
                  Next <i className="bi bi-arrow-right"></i>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm text-white py-0 px-2.5 fw-semibold"
                  style={{ backgroundColor: '#16a34a', borderColor: '#16a34a', fontSize: '0.72rem', borderRadius: '999px', height: '24px' }}
                  onClick={onClose}
                >
                  Done <i className="bi bi-check2"></i>
                </button>
              )}
            </div>
          </div>
        </div>

        {placement === 'above' && (
          <svg
            width="40"
            height="22"
            viewBox="0 0 40 22"
            fill="none"
            style={{ marginLeft: `${arrowLeftInPill}px`, marginTop: '-1px', display: 'block', pointerEvents: 'none' }}
          >
            <path
              d="M28 2 C26 9, 20 15, 16 19"
              stroke="#16a34a"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M11 14 L15 20 L22 17"
              stroke="#16a34a"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
    </div>
  );
}
