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
  const [targetRect, setTargetRect] = useState(null);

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
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === steps.length - 1;

  // Track highlighted target element position on screen
  useEffect(() => {
    if (!isOpen || !current?.targetSelector) {
      setTargetRect(null);
      return;
    }

    const updateRect = () => {
      const el = document.querySelector(current.targetSelector);
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          setTargetRect({
            top: r.top,
            left: r.left,
            width: r.width,
            height: r.height
          });
          return;
        }
      }
      setTargetRect(null);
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
  const showBelow = targetRect ? targetRect.top < 155 : false;
  const targetCenterX = targetRect
    ? targetRect.left + targetRect.width / 2
    : window.innerWidth / 2;
  const pillLeft = Math.min(
    window.innerWidth - pillWidth - 16,
    Math.max(16, targetCenterX - pillWidth / 2)
  );
  const arrowLeftInPill = Math.min(
    pillWidth - 28,
    Math.max(20, targetCenterX - pillLeft - 18)
  );

  const containerStyle = targetRect
    ? showBelow
      ? {
          position: 'fixed',
          top: `${targetRect.top + targetRect.height + 10}px`,
          left: `${pillLeft}px`,
          width: `${pillWidth}px`,
          pointerEvents: 'none',
          transition: 'all 0.22s ease'
        }
      : {
          position: 'fixed',
          bottom: `${Math.max(16, window.innerHeight - targetRect.top + 10)}px`,
          left: `${pillLeft}px`,
          width: `${pillWidth}px`,
          pointerEvents: 'none',
          transition: 'all 0.22s ease'
        }
    : {
        position: 'fixed',
        top: '24px',
        left: `${pillLeft}px`,
        width: `${pillWidth}px`,
        pointerEvents: 'none',
        transition: 'all 0.22s ease'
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
      {/* Glowing green box around the active target */}
      {targetRect && (
        <div
          style={{
            position: 'fixed',
            top: `${targetRect.top - 5}px`,
            left: `${targetRect.left - 5}px`,
            width: `${targetRect.width + 10}px`,
            height: `${targetRect.height + 10}px`,
            border: '2.5px solid #22c55e',
            borderRadius: '12px',
            boxShadow: '0 0 0 4px rgba(34, 197, 94, 0.22), 0 0 22px rgba(34, 197, 94, 0.55)',
            pointerEvents: 'none',
            transition: 'all 0.22s ease'
          }}
        />
      )}

      {/* Single-Step Inline Pointer Pill + Curved Green Arrow */}
      <div style={containerStyle}>
        {targetRect && showBelow && (
          <svg
            width="36"
            height="22"
            viewBox="0 0 36 22"
            fill="none"
            style={{ marginLeft: `${arrowLeftInPill}px`, marginBottom: '-2px', display: 'block', pointerEvents: 'none' }}
          >
            <path
              d="M18 20 C18 11, 21 6, 18 3"
              stroke="#16a34a"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M12 8 L18 2 L24 8"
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
            padding: '8px 12px',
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

          <div className="d-flex align-items-center justify-content-between gap-2 mt-2 pt-1.5 border-top" style={{ borderColor: '#f1f5f9' }}>
            <span className="text-muted fw-semibold" style={{ fontSize: '0.7rem' }}>
              {stepIdx + 1} / {steps.length}
            </span>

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

        {targetRect && !showBelow && (
          <svg
            width="40"
            height="24"
            viewBox="0 0 40 24"
            fill="none"
            style={{ marginLeft: `${arrowLeftInPill}px`, marginTop: '-1px', display: 'block', pointerEvents: 'none' }}
          >
            <path
              d="M28 2 C26 10, 20 16, 16 20"
              stroke="#16a34a"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M11 15 L15 21 L22 18"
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
