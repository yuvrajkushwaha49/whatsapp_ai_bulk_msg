import React, { useState, useEffect } from 'react';

const DASHBOARD_TOUR_STEPS = [
  {
    id: 'dash_new',
    tab: null,
    targetSelector: '[data-tour-target="new-automation-btn"]',
    pointerStep: 'Step 1',
    pointerText: 'Yahan Click Karein',
    badge: 'Step 1 of 3 • Start Here',
    shortName: 'Select Template',
    icon: 'bi-plus-circle-fill',
    title: '1. "+ New automation" par Click Karein',
    description:
      'Naya WhatsApp automation banane ke liye upar green "+ New automation" button par click karein.',
    doNow: [
      'Highlighted "+ New automation" button dabayein — ya neeche "Next: Select Template" dabayein, main modal open kar dunga!',
      'Modal open hone ke baad aapko Starting Template choose karna hoga.'
    ],
    nextTitle: 'Select Starting Template (e.g. Product Enquiry, Support Menu)'
  },
  {
    id: 'dash_template',
    tab: null,
    targetSelector: '[data-tour-target="template-picker"]',
    pointerStep: 'Step 2',
    pointerText: 'Starting Template Select Karein',
    badge: 'Step 2 of 3 • Template',
    shortName: 'Name & Details',
    icon: 'bi-grid-1x2-fill',
    title: '2. Select Starting Template',
    description:
      'Modal ke Step 1 me apne use-case ke hisaab se Starting Template select karein.',
    doNow: [
      'Agar aapko ready-made messages chahiye to "Product Enquiry", "Lead Qualification", ya "Support Menu" select karein.',
      'Agar bilkul scratch se banana hai to "Blank Canvas" select karein.'
    ],
    nextTitle: 'Automation Name, Purpose & Create and Continue'
  },
  {
    id: 'dash_details',
    tab: null,
    targetSelector: '[data-tour-target="automation-details"]',
    pointerStep: 'Step 3',
    pointerText: 'Name Likhein & Create Karein',
    badge: 'Step 3 of 3 • Details & Create',
    shortName: 'Open Builder',
    icon: 'bi-pencil-square',
    title: '3. Name Likhein & Create Karein',
    description:
      'Step 2 (Automation Details) me apna Automation Name aur Purpose fill karein.',
    doNow: [
      'Automation Name likhein (jaise: "Festival Offer Bot" ya "Customer Support").',
      '"Step-by-Step Automation Flow Tour Start Karein" checked rehne dein.',
      'Ab green "Create and Continue" button dabayein — aage Builder me Trigger, Messages, Fallback & Publish ka guide chalega!'
    ],
    nextTitle: 'Builder me 1. Get Started (Trigger) → 2. Messages → 3. Fallback → 4. Publish'
  }
];

const TOUR_STEPS = [
  {
    id: 'overview',
    tab: 'starts',
    targetSelector: '[data-tour-target="builder-tab-starts"]',
    pointerStep: 'Step 1',
    pointerText: 'Yahan Se Start Karein',
    badge: 'Step 1 of 6 • Overview',
    shortName: 'Trigger Setup',
    icon: 'bi-diagram-3-fill',
    title: 'Automation Flow Kaise Kaam Karta Hai?',
    description:
      'Jab bhi koi customer aapke WhatsApp par keyword bhejta hai ya button dabata hai, ye automation 24/7 automatic reply flow chalata hai.',
    doNow: [
      'Neeche diye gaye steps follow karein: pehle Trigger set karenge, fir Messages & Buttons, fir Fallback, aur last me Publish!',
      'Ye tour screen ko block nahi karta — aap saath-saath form fill kar sakte hain.'
    ],
    nextTitle: '1. Get Started (Trigger & Number Set Karein)'
  },
  {
    id: 'starts',
    tab: 'starts',
    targetSelector: '[data-tour-target="builder-tab-starts"]',
    pointerStep: 'Step 2',
    pointerText: 'Number & Keywords Set Karein',
    badge: 'Step 2 of 6 • Get Started',
    shortName: 'Messages & Buttons',
    icon: 'bi-lightning-charge-fill',
    title: '1. Get Started — Trigger & WhatsApp Number',
    description:
      'Yahan decide karein ki ye automation kab aur kis WhatsApp number par start hoga.',
    doNow: [
      'Connected WhatsApp Number select karein jis par customer messages aayenge.',
      'Trigger Keywords add karein (jaise: hi, price, demo, menu) — customer ye likhte hi flow start hoga.',
      'Optional: Template Reply trigger select karein agar broadcast reply par flow chalana ho.'
    ],
    nextTitle: '2. Messages & Quick Reply Buttons Banayein'
  },
  {
    id: 'messages',
    tab: 'messages',
    targetSelector: '[data-tour-target="builder-tab-messages"]',
    pointerStep: 'Step 3',
    pointerText: 'Messages & Buttons Banayein',
    badge: 'Step 3 of 6 • Messages',
    shortName: 'Fallback & Callback',
    icon: 'bi-chat-dots-fill',
    title: '2. Messages — Steps, Variables & Buttons',
    description:
      'Yahan customer ko jaane wale messages aur tap karne wale Quick Reply buttons banate hain. Right side me Live WhatsApp Preview dikhega.',
    doNow: [
      'Step 1 (Welcome Message) me apna message likhein aur {{name}} / {{phone}} variable insert karein.',
      'Quick Reply Buttons ON karke up to 3 buttons add karein (e.g. "View Pricing", "Talk to Human").',
      'Har button ke aage "When Customer Taps" action set karein: Go to Next Step, Specific Step, Request Callback, ya Human Agent.',
      'Left panel me "+ Add Step" se aur follow-up messages add kar sakte hain.'
    ],
    nextTitle: '3. Fallback & Call Back Set Karein'
  },
  {
    id: 'fallback',
    tab: 'fallback',
    targetSelector: '[data-tour-target="builder-tab-fallback"]',
    pointerStep: 'Step 4',
    pointerText: 'Fallback & Callback Set Karein',
    badge: 'Step 4 of 6 • Fallback',
    shortName: 'Review & Publish',
    icon: 'bi-telephone-fill',
    title: '3. Fallback & Call Back — Unexpected Replies',
    description:
      'Agar customer button dabane ke bajaye kuch aur text likh de, to flow rukne ke bajaye polite Fallback message bhejta hai.',
    doNow: [
      'Fallback toggle ON karein aur ek simple question likhein (e.g. "Kya aapko callback chahiye?").',
      'Yes / No button labels set karein — "Yes" dabate hi lead Lead Manager me Callback Requested mark ho jaati hai.'
    ],
    nextTitle: '4. Review, Save Draft & Publish Live'
  },
  {
    id: 'review',
    tab: 'review',
    targetSelector: '[data-tour-target="builder-publish-btn"]',
    pointerStep: 'Step 5',
    pointerText: 'Yahan Se Publish Karein',
    badge: 'Step 5 of 6 • Review & Publish',
    shortName: 'Live Results',
    icon: 'bi-clipboard-check-fill',
    title: '4. Review — Check Karein & Publish Karein',
    description:
      'Live karne se pehle saare triggers, steps aur fallback ek jagah verify karein.',
    doNow: [
      'Agar koi warning ya missing field dikhe to use fix karein.',
      'Top-right par green "Publish" button dabayein — click karte hi automation WhatsApp par LIVE ho jayega!'
    ],
    nextTitle: '5. Results — Live Performance Track Karein'
  },
  {
    id: 'results',
    tab: 'results',
    targetSelector: '[data-tour-target="builder-tab-results"]',
    pointerStep: 'Step 6',
    pointerText: 'Live Results Yahan Dekhein',
    badge: 'Step 6 of 6 • Results',
    shortName: 'Done',
    icon: 'bi-graph-up-arrow',
    title: '5. Results — Conversations & Callbacks Dekhein',
    description:
      'Publish hone ke baad yahan real-time analytics dikhta hai ki kitne logon ne automation start kiya aur kaunsa button tap kiya.',
    doNow: [
      'Total Conversations aur Callback Requests yahan track karein.',
      'Visual flow dekhne ke liye upar "Visual Canvas (Beta)" switch bhi use kar sakte hain!'
    ],
    nextTitle: null
  }
];

export default function AutomationTourModal({
  isOpen,
  onClose,
  onSelectTab,
  onStartCreate,
  mode = 'builder',
  externalStepId = null,
  onStepChange
}) {
  const steps = mode === 'dashboard' ? DASHBOARD_TOUR_STEPS : TOUR_STEPS;
  const [stepIdx, setStepIdx] = useState(0);
  const [minimized, setMinimized] = useState(false);
  const [targetRect, setTargetRect] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setStepIdx(0);
      setMinimized(false);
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

  if (!isOpen) return null;

  const current = steps[stepIdx] || steps[0];
  const nextStep = stepIdx < steps.length - 1 ? steps[stepIdx + 1] : null;
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === steps.length - 1;
  const progressPct = Math.round(((stepIdx + 1) / steps.length) * 100);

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

    updateRect();
    const t1 = setTimeout(updateRect, 120);
    const t2 = setTimeout(updateRect, 350);
    window.addEventListener('resize', updateRect);
    window.addEventListener('scroll', updateRect, true);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect, true);
    };
  }, [isOpen, current?.targetSelector, stepIdx, minimized]);

  if (minimized) {
    return (
      <div
        style={{
          position: 'fixed',
          bottom: '20px',
          right: '20px',
          zIndex: 10050
        }}
      >
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="btn shadow-lg d-flex align-items-center gap-2 px-3 py-2 fw-semibold"
          style={{
            backgroundColor: '#16a34a',
            color: '#ffffff',
            borderRadius: '999px',
            border: '2px solid #bbf7d0'
          }}
        >
          <i className="bi bi-compass-fill"></i>
          <span>Automation Flow Tour ({stepIdx + 1}/{steps.length})</span>
          <i className="bi bi-chevron-up"></i>
        </button>
      </div>
    );
  }

  return (
    <>
      {/* Direct Image-Style Glowing Highlight & Pointer Callout */}
      {targetRect && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            pointerEvents: 'none',
            zIndex: 10055
          }}
        >
          {/* Glowing green box around target */}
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
              transition: 'all 0.22s ease'
            }}
          />

          {/* Floating Step Pill + Curved Green Arrow */}
          {(() => {
            const showBelow = targetRect.top < 88;
            const centerX = Math.min(
              window.innerWidth - 135,
              Math.max(135, targetRect.left + targetRect.width / 2)
            );
            const pillTop = showBelow
              ? targetRect.top + targetRect.height + 24
              : Math.max(10, targetRect.top - 72);

            return (
              <div
                style={{
                  position: 'fixed',
                  top: `${pillTop}px`,
                  left: `${centerX}px`,
                  transform: 'translateX(-50%)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  transition: 'all 0.22s ease'
                }}
              >
                {showBelow && (
                  <svg width="36" height="24" viewBox="0 0 36 24" fill="none" style={{ marginBottom: '-2px' }}>
                    <path
                      d="M18 22 C18 12, 22 6, 18 3"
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
                  className="d-inline-flex align-items-center gap-2 bg-white shadow-lg"
                  style={{
                    border: '1.5px solid #86efac',
                    borderRadius: '999px',
                    padding: '5px 14px 5px 6px',
                    whiteSpace: 'nowrap',
                    boxShadow: '0 8px 22px rgba(22, 163, 74, 0.22)'
                  }}
                >
                  <span
                    className="badge rounded-pill fw-bold"
                    style={{
                      backgroundColor: '#16a34a',
                      color: '#ffffff',
                      fontSize: '0.74rem',
                      padding: '5px 10px'
                    }}
                  >
                    {current.pointerStep}
                  </span>
                  <span className="fw-bold text-dark" style={{ fontSize: '0.84rem' }}>
                    {current.pointerText}
                  </span>
                </div>

                {!showBelow && (
                  <svg width="40" height="28" viewBox="0 0 40 28" fill="none" style={{ marginTop: '-1px' }}>
                    <path
                      d="M28 2 C26 12, 20 18, 16 24"
                      stroke="#16a34a"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                    />
                    <path
                      d="M11 19 L15 25 L22 22"
                      stroke="#16a34a"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </div>
            );
          })()}
        </div>
      )}

      <div
        style={{
          position: 'fixed',
          bottom: '20px',
          right: '20px',
          width: '430px',
          maxWidth: 'calc(100vw - 24px)',
          zIndex: 10050
        }}
      >
      <div
        className="card border-0 shadow-lg overflow-hidden"
        style={{
          borderRadius: '16px',
          boxShadow: '0 20px 45px rgba(15, 23, 42, 0.22)',
          border: '1px solid #bbf7d0'
        }}
      >
        {/* Top Progress Bar */}
        <div style={{ height: '4px', backgroundColor: '#dcfce7', width: '100%' }}>
          <div
            style={{
              height: '100%',
              width: `${progressPct}%`,
              backgroundColor: '#16a34a',
              transition: 'width 0.25s ease'
            }}
          />
        </div>

        {/* Header */}
        <div
          className="px-3 py-2.5 d-flex align-items-center justify-content-between"
          style={{ backgroundColor: '#f0fdf4', borderBottom: '1px solid #dcfce7' }}
        >
          <div className="d-flex align-items-center gap-2">
            <span
              className="d-inline-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
              style={{ width: '32px', height: '32px', backgroundColor: '#16a34a', color: '#ffffff' }}
            >
              <i className={`bi ${current.icon}`}></i>
            </span>
            <div>
              <span
                className="badge rounded-pill fw-semibold"
                style={{ backgroundColor: '#dcfce7', color: '#15803d', fontSize: '0.68rem' }}
              >
                {current.badge}
              </span>
              <div className="fw-bold text-dark" style={{ fontSize: '0.88rem' }}>
                Automation Flow Tour
              </div>
            </div>
          </div>

          <div className="d-flex align-items-center gap-1">
            <button
              type="button"
              className="btn btn-sm btn-link text-secondary p-1"
              onClick={() => setMinimized(true)}
              title="Minimize tour"
            >
              <i className="bi bi-dash-lg"></i>
            </button>
            <button
              type="button"
              className="btn-close"
              style={{ fontSize: '0.72rem' }}
              onClick={onClose}
              aria-label="Close"
            ></button>
          </div>
        </div>

        {/* Body */}
        <div className="p-3 bg-white" style={{ maxHeight: '62vh', overflowY: 'auto' }}>
          <h6 className="fw-bold text-dark mb-1" style={{ fontSize: '0.98rem' }}>
            {current.title}
          </h6>
          <p className="text-secondary mb-2.5" style={{ fontSize: '0.82rem', lineHeight: 1.5 }}>
            {current.description}
          </p>

          {/* Action Checklist */}
          <div
            className="p-2.5 rounded-3 d-flex flex-column gap-2 mb-2.5"
            style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}
          >
            <div className="fw-bold text-uppercase" style={{ fontSize: '0.68rem', color: '#15803d', letterSpacing: '0.04em' }}>
              <i className="bi bi-hand-index-thumb me-1"></i> Abhi Ye Karein:
            </div>
            {current.doNow.map((item, idx) => (
              <div key={idx} className="d-flex align-items-start gap-2" style={{ fontSize: '0.8rem' }}>
                <i className="bi bi-check-circle-fill text-success mt-1 flex-shrink-0"></i>
                <span className="text-dark">{item}</span>
              </div>
            ))}
          </div>

          {/* What's Next Box */}
          {current.nextTitle && (
            <div
              className="px-2.5 py-2 rounded-3 d-flex align-items-center justify-content-between gap-2"
              style={{ backgroundColor: '#f0fdf4', border: '1px dashed #86efac', fontSize: '0.78rem' }}
            >
              <div>
                <span className="fw-bold text-success">Next Kya Hai: </span>
                <span className="text-dark">{current.nextTitle}</span>
              </div>
              <i className="bi bi-arrow-right-circle-fill text-success flex-shrink-0"></i>
            </div>
          )}

          {/* Step Dots */}
          <div className="d-flex align-items-center justify-content-center gap-1.5 mt-3">
            {steps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIdx(idx)}
                title={s.title}
                className="btn p-0 border-0"
                style={{
                  width: idx === stepIdx ? '22px' : '8px',
                  height: '7px',
                  borderRadius: '999px',
                  backgroundColor: idx === stepIdx ? '#16a34a' : idx < stepIdx ? '#86efac' : '#cbd5e1',
                  transition: 'all 0.2s ease'
                }}
              />
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="px-3 py-2.5 bg-light border-top d-flex align-items-center justify-content-between gap-2">
          <button
            type="button"
            className="btn btn-sm btn-link text-secondary text-decoration-none fw-medium px-0"
            style={{ fontSize: '0.8rem' }}
            onClick={onClose}
          >
            Skip Tour
          </button>

          <div className="d-flex align-items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary px-2.5 fw-semibold"
                style={{ borderRadius: '8px', fontSize: '0.78rem' }}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              >
                <i className="bi bi-arrow-left me-1"></i> Back
              </button>
            )}

            {!isLast ? (
              <button
                type="button"
                className="btn btn-sm text-white px-3 fw-semibold"
                style={{ backgroundColor: '#16a34a', borderColor: '#16a34a', borderRadius: '8px', fontSize: '0.78rem' }}
                onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
              >
                Next: {nextStep?.shortName} <i className="bi bi-arrow-right ms-1"></i>
              </button>
            ) : onStartCreate ? (
              <button
                type="button"
                className="btn btn-sm text-white px-3 fw-semibold"
                style={{ backgroundColor: '#16a34a', borderColor: '#16a34a', borderRadius: '8px', fontSize: '0.78rem' }}
                onClick={() => {
                  onClose();
                  onStartCreate();
                }}
              >
                <i className="bi bi-plus-circle me-1"></i> Create New Automation
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-sm text-white px-3 fw-semibold"
                style={{ backgroundColor: '#16a34a', borderColor: '#16a34a', borderRadius: '8px', fontSize: '0.78rem' }}
                onClick={onClose}
              >
                <i className="bi bi-check2-circle me-1"></i> Done, Start Building
              </button>
            )}
          </div>
        </div>
      </div>
      </div>
    </>
  );
}
