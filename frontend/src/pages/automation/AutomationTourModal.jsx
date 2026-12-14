import React, { useState, useEffect } from 'react';

const TOUR_STEPS = [
  {
    id: 'overview',
    tab: null,
    badge: 'Overview',
    icon: 'bi-diagram-3-fill',
    title: 'WhatsApp Automation Flow Kaise Kaam Karta Hai?',
    description:
      'Automation aapke WhatsApp number par 24/7 automatic reply flow chalata hai. Jab bhi koi customer aapka trigger keyword bhejta hai ya button tap karta hai, system step-by-step reply bhejta hai.',
    highlights: [
      'Customer message bhejta hai (e.g. "hi", "price", "menu")',
      'System matching Automation start karta hai aur Welcome Message bhejta hai',
      'Customer buttons par tap karke next step, callback, ya human agent se connect hota hai'
    ]
  },
  {
    id: 'starts',
    tab: 'starts',
    badge: 'Step 1 of 5',
    icon: 'bi-lightning-charge-fill',
    title: '1. Get Started — Trigger & WhatsApp Number',
    description:
      'Yahan aap decide karte hain ki ye automation kab aur kis WhatsApp number par start hoga.',
    highlights: [
      'Connected WhatsApp Number select karein jis par replies aayenge',
      'Trigger Keywords add karein (jaise: hi, hello, price, details)',
      'Optional: Kisi WhatsApp Template ke button click se bhi is flow ko start kar sakte hain'
    ]
  },
  {
    id: 'messages',
    tab: 'messages',
    badge: 'Step 2 of 5',
    icon: 'bi-chat-dots-fill',
    title: '2. Messages — Steps, Variables & Quick Reply Buttons',
    description:
      'Yahan aap customer ko bheje jaane wale messages aur interactive buttons banate hain. Right side par aapko Live WhatsApp Preview dikhta hai.',
    highlights: [
      'Left panel me "+ Add Step" se multiple follow-up messages bana sakte hain',
      '"Insert: Name / Phone / City" se customer ka naam automatically message me add hota hai',
      'Har button ke tap par action set karein: Go to Next Step, Specific Step, Request Callback, ya Human Agent'
    ]
  },
  {
    id: 'fallback',
    tab: 'fallback',
    badge: 'Step 3 of 5',
    icon: 'bi-telephone-fill',
    title: '3. Fallback & Call Back — Unexpected Replies Handle Karein',
    description:
      'Agar customer button tap karne ke bajaye kuch alag text likh de, toh flow rukne ke bajaye Fallback message bhejta hai.',
    highlights: [
      'Customer ko polite fallback prompt bhejein (jaise: "Kya aapko callback chahiye?")',
      'Yes / No buttons se lead ko automatically Callback Requested mark kar sakte hain',
      'Customer details Lead Manager me save rehti hain'
    ]
  },
  {
    id: 'review',
    tab: 'review',
    badge: 'Step 4 of 5',
    icon: 'bi-clipboard-check-fill',
    title: '4. Review — Save Draft & Publish',
    description:
      'Live karne se pehle saare steps aur triggers ko ek jagah check karein.',
    highlights: [
      '"Save Draft" se aapka kaam safe rehta hai bina customer ko bheje',
      '"Publish" click karte hi automation WhatsApp par live ho jaata hai',
      'Published automation ko aap kabhi bhi Pause ya Edit kar sakte hain'
    ]
  },
  {
    id: 'results',
    tab: 'results',
    badge: 'Step 5 of 5',
    icon: 'bi-graph-up-arrow',
    title: '5. Results — Live Performance Track Karein',
    description:
      'Publish hone ke baad yahan dekhein ki kitne customers ne automation trigger kiya aur kaunse buttons sabse zyada tap hue.',
    highlights: [
      'Total triggered conversations aur active runs track karein',
      'Har step aur button click ka breakdown dekhein',
      'Leads & Inbox ke saath real-time sync hota hai'
    ]
  }
];

export default function AutomationTourModal({ isOpen, onClose, onSelectTab }) {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setStepIdx(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const current = TOUR_STEPS[stepIdx];
    if (current?.tab && typeof onSelectTab === 'function') {
      onSelectTab(current.tab);
    }
  }, [stepIdx, isOpen]);

  if (!isOpen) return null;

  const current = TOUR_STEPS[stepIdx];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  return (
    <div
      className="modal fade show d-block"
      tabIndex="-1"
      role="dialog"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)', zIndex: 9998 }}
    >
      <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: '560px' }}>
        <div className="modal-content border-0 shadow-lg overflow-hidden" style={{ borderRadius: '16px' }}>
          {/* Header */}
          <div
            className="px-4 py-3 d-flex align-items-center justify-content-between"
            style={{ backgroundColor: '#f0fdf4', borderBottom: '1px solid #dcfce7' }}
          >
            <div className="d-flex align-items-center gap-2">
              <span
                className="d-inline-flex align-items-center justify-content-center rounded-circle"
                style={{ width: '34px', height: '34px', backgroundColor: '#16a34a', color: '#ffffff' }}
              >
                <i className={`bi ${current.icon}`}></i>
              </span>
              <div>
                <span
                  className="badge rounded-pill fw-semibold"
                  style={{ backgroundColor: '#dcfce7', color: '#15803d', fontSize: '0.7rem' }}
                >
                  {current.badge}
                </span>
                <div className="fw-bold text-dark" style={{ fontSize: '0.95rem' }}>
                  Automation Flow Tour
                </div>
              </div>
            </div>
            <button
              type="button"
              className="btn-close"
              onClick={onClose}
              aria-label="Close"
            ></button>
          </div>

          {/* Body */}
          <div className="p-4 bg-white">
            <h5 className="fw-bold text-dark mb-2" style={{ fontSize: '1.08rem' }}>
              {current.title}
            </h5>
            <p className="text-secondary mb-3" style={{ fontSize: '0.88rem', lineHeight: 1.55 }}>
              {current.description}
            </p>

            <div
              className="p-3 rounded-3 d-flex flex-column gap-2"
              style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}
            >
              {current.highlights.map((item, idx) => (
                <div key={idx} className="d-flex align-items-start gap-2" style={{ fontSize: '0.84rem' }}>
                  <i className="bi bi-check-circle-fill text-success mt-1 flex-shrink-0"></i>
                  <span className="text-dark">{item}</span>
                </div>
              ))}
            </div>

            {/* Step Dots */}
            <div className="d-flex align-items-center justify-content-center gap-2 mt-4">
              {TOUR_STEPS.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStepIdx(idx)}
                  title={s.title}
                  className="btn p-0 border-0"
                  style={{
                    width: idx === stepIdx ? '24px' : '8px',
                    height: '8px',
                    borderRadius: '999px',
                    backgroundColor: idx === stepIdx ? '#16a34a' : '#cbd5e1',
                    transition: 'all 0.2s ease'
                  }}
                />
              ))}
            </div>
          </div>

          {/* Footer */}
          <div className="px-4 py-3 bg-light border-top d-flex align-items-center justify-content-between">
            <button
              type="button"
              className="btn btn-sm btn-link text-secondary text-decoration-none fw-medium px-0"
              onClick={onClose}
            >
              Skip Tour
            </button>

            <div className="d-flex align-items-center gap-2">
              {!isFirst && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary px-3 fw-semibold"
                  style={{ borderRadius: '8px' }}
                  onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                >
                  <i className="bi bi-arrow-left me-1"></i> Previous
                </button>
              )}

              {!isLast ? (
                <button
                  type="button"
                  className="btn btn-sm text-white px-3 fw-semibold"
                  style={{ backgroundColor: '#16a34a', borderColor: '#16a34a', borderRadius: '8px' }}
                  onClick={() => setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
                >
                  Next <i className="bi bi-arrow-right ms-1"></i>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm text-white px-3 fw-semibold"
                  style={{ backgroundColor: '#16a34a', borderColor: '#16a34a', borderRadius: '8px' }}
                  onClick={onClose}
                >
                  <i className="bi bi-check2 me-1"></i> Got It, Start Building
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
