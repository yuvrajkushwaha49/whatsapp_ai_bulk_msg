import React, { useState } from 'react';
import WhatsAppLivePreview from '../WhatsAppLivePreview';

export default function MessagesBuilderTab({ definition, onChange, businessName }) {
  const steps = definition.steps || [];
  const [selectedStepId, setSelectedStepId] = useState(steps[0]?.id || 'step_1');

  const selectedStep = steps.find((s) => s.id === selectedStepId) || steps[0] || {
    id: 'step_1',
    name: 'Welcome Message',
    messageType: 'text',
    isFirst: true,
    content: '',
    buttons: []
  };

  const buttonsEnabled = (selectedStep.buttons || []).length > 0;

  const handleAddStep = () => {
    const newIndex = steps.length + 1;
    const newId = `step_${Date.now()}`;
    const newStep = {
      id: newId,
      name: `Step ${newIndex}: Follow-up`,
      messageType: 'interactive_buttons',
      isFirst: false,
      content: 'Here is the next option for you. Please select below:',
      buttons: [
        { id: `btn_${Date.now()}_1`, text: 'Learn More', action: 'next_step', targetStepId: null },
        { id: `btn_${Date.now()}_2`, text: 'Talk to Human', action: 'human_handover', targetStepId: null }
      ]
    };

    const updated = [...steps, newStep];
    onChange({ ...definition, steps: updated });
    setSelectedStepId(newId);
  };

  const handleDeleteStep = (stepIdToDelete) => {
    if (steps.length <= 1) {
      alert('An automation requires at least one message step.');
      return;
    }

    const updated = steps.filter((s) => s.id !== stepIdToDelete);
    if (updated.length > 0 && !updated.some((s) => s.isFirst)) {
      updated[0].isFirst = true;
    }

    onChange({ ...definition, steps: updated });
    if (selectedStepId === stepIdToDelete) {
      setSelectedStepId(updated[0]?.id || null);
    }
  };

  const handleMoveStep = (index, direction) => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= steps.length) return;

    const updated = [...steps];
    const temp = updated[index];
    updated[index] = updated[targetIndex];
    updated[targetIndex] = temp;

    updated.forEach((s, i) => {
      s.isFirst = i === 0;
    });

    onChange({ ...definition, steps: updated });
  };

  const handleUpdateStepField = (field, value) => {
    const updated = steps.map((s) => {
      if (s.id === selectedStep.id) {
        return { ...s, [field]: value };
      }
      return s;
    });
    onChange({ ...definition, steps: updated });
  };

  const handleInsertTag = (tag) => {
    const current = selectedStep.content || '';
    handleUpdateStepField('content', `${current} {{${tag}}}`.trim());
  };

  const handleToggleQuickReplies = () => {
    if (buttonsEnabled) {
      handleUpdateStepField('buttons', []);
    } else {
      handleUpdateStepField('buttons', [
        { id: `btn_${Date.now()}_1`, text: 'Learn More', action: 'next_step', targetStepId: null },
        { id: `btn_${Date.now()}_2`, text: 'Talk to Human', action: 'human_handover', targetStepId: null }
      ]);
    }
  };

  const handleAddButton = () => {
    const currentButtons = selectedStep.buttons || [];
    if (currentButtons.length >= 3) {
      alert('WhatsApp Cloud API allows a maximum of 3 Quick Reply buttons per message.');
      return;
    }

    const newBtn = {
      id: `btn_${Date.now()}`,
      text: `Option ${currentButtons.length + 1}`,
      action: 'next_step',
      targetStepId: null
    };

    handleUpdateStepField('buttons', [...currentButtons, newBtn]);
  };

  const handleUpdateButton = (btnIdx, field, val) => {
    const currentButtons = [...(selectedStep.buttons || [])];
    currentButtons[btnIdx] = { ...currentButtons[btnIdx], [field]: val };
    handleUpdateStepField('buttons', currentButtons);
  };

  const handleDeleteButton = (btnIdx) => {
    const currentButtons = (selectedStep.buttons || []).filter((_, idx) => idx !== btnIdx);
    handleUpdateStepField('buttons', currentButtons);
  };

  return (
    <div className="row g-3 align-items-start">
      {/* LEFT COLUMN: Automation Steps + How It Works? */}
      <div className="col-12 col-lg-3 d-flex flex-column gap-3">
        {/* Automation Steps Card */}
        <div className="bg-white rounded-4 border p-3 shadow-sm" style={{ borderColor: '#e2e8f0' }}>
          <h6 className="fw-bold text-dark mb-1" style={{ fontSize: '0.98rem' }}>
            Automation Steps
          </h6>
          <p className="text-secondary mb-3" style={{ fontSize: '0.78rem' }}>
            Build your conversation flow step by step.
          </p>

          <div className="d-flex flex-column gap-2 mb-3">
            {steps.map((step, idx) => {
              const isActive = step.id === selectedStep.id;
              return (
                <div
                  key={step.id}
                  onClick={() => setSelectedStepId(step.id)}
                  className="p-2 rounded-3 d-flex align-items-center justify-content-between gap-2"
                  style={{
                    cursor: 'pointer',
                    border: isActive ? '1.5px solid #22c55e' : '1px solid #e2e8f0',
                    backgroundColor: isActive ? '#f0fdf4' : '#ffffff',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div className="d-flex align-items-center gap-2 overflow-hidden">
                    <span
                      className="d-inline-flex align-items-center justify-content-center rounded-circle fw-bold flex-shrink-0"
                      style={{
                        width: '26px',
                        height: '26px',
                        backgroundColor: isActive ? '#16a34a' : '#e2e8f0',
                        color: isActive ? '#ffffff' : '#475569',
                        fontSize: '0.78rem'
                      }}
                    >
                      {idx + 1}
                    </span>
                    <div className="overflow-hidden">
                      <div className="fw-semibold text-dark text-truncate" style={{ fontSize: '0.84rem' }}>
                        {step.name || `Step ${idx + 1}`}
                      </div>
                      <div className="text-secondary text-truncate" style={{ fontSize: '0.72rem' }}>
                        {step.isFirst ? '(First message to user)' : `(${(step.buttons || []).length} buttons)`}
                      </div>
                    </div>
                  </div>

                  <div className="d-flex align-items-center gap-1 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                    {steps.length > 1 && (
                      <>
                        <button
                          type="button"
                          className="btn btn-link btn-sm text-muted p-0"
                          disabled={idx === 0}
                          onClick={() => handleMoveStep(idx, 'up')}
                          title="Move Up"
                        >
                          <i className="bi bi-chevron-up" style={{ fontSize: '0.75rem' }}></i>
                        </button>
                        <button
                          type="button"
                          className="btn btn-link btn-sm text-muted p-0"
                          disabled={idx === steps.length - 1}
                          onClick={() => handleMoveStep(idx, 'down')}
                          title="Move Down"
                        >
                          <i className="bi bi-chevron-down" style={{ fontSize: '0.75rem' }}></i>
                        </button>
                        <button
                          type="button"
                          className="btn btn-link btn-sm text-danger p-0 ms-1"
                          onClick={() => handleDeleteStep(step.id)}
                          title="Delete Step"
                        >
                          <i className="bi bi-trash" style={{ fontSize: '0.78rem' }}></i>
                        </button>
                      </>
                    )}
                    <i className="bi bi-chevron-right text-success ms-1" style={{ fontSize: '0.8rem' }}></i>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleAddStep}
            className="btn btn-sm w-100 fw-semibold d-flex align-items-center justify-content-center gap-1 py-2"
            style={{
              border: '1px dashed #86efac',
              backgroundColor: '#f8fafc',
              color: '#15803d',
              borderRadius: '8px',
              fontSize: '0.84rem'
            }}
          >
            <i className="bi bi-plus-lg"></i>
            <span>Add Step</span>
          </button>
        </div>

        {/* How It Works Card */}
        <div className="bg-white rounded-4 border overflow-hidden shadow-sm" style={{ borderColor: '#e2e8f0' }}>
          <div className="px-3 py-2 d-flex align-items-center gap-2" style={{ backgroundColor: '#dcfce7' }}>
            <i className="bi bi-lightbulb-fill text-warning"></i>
            <span className="fw-bold" style={{ color: '#15803d', fontSize: '0.9rem' }}>
              How It Works?
            </span>
          </div>
          <div className="p-3 d-flex flex-column gap-3" style={{ fontSize: '0.8rem' }}>
            <div className="d-flex align-items-start gap-2">
              <span
                className="d-inline-flex align-items-center justify-content-center rounded-circle fw-bold text-white flex-shrink-0"
                style={{ width: '22px', height: '22px', backgroundColor: '#22c55e', fontSize: '0.72rem' }}
              >
                1
              </span>
              <span className="text-dark fw-medium">Write a welcome message</span>
            </div>
            <div className="d-flex align-items-start gap-2">
              <span
                className="d-inline-flex align-items-center justify-content-center rounded-circle fw-bold text-white flex-shrink-0"
                style={{ width: '22px', height: '22px', backgroundColor: '#22c55e', fontSize: '0.72rem' }}
              >
                2
              </span>
              <div>
                <div className="text-dark fw-medium">Add quick reply buttons</div>
                <div className="text-muted" style={{ fontSize: '0.72rem' }}>(e.g., Learn More, Talk to Human)</div>
              </div>
            </div>
            <div className="d-flex align-items-start gap-2">
              <span
                className="d-inline-flex align-items-center justify-content-center rounded-circle fw-bold text-white flex-shrink-0"
                style={{ width: '22px', height: '22px', backgroundColor: '#22c55e', fontSize: '0.72rem' }}
              >
                3
              </span>
              <div>
                <div className="text-dark fw-medium">Save and Publish</div>
                <div className="text-muted" style={{ fontSize: '0.72rem' }}>to make it live on WhatsApp</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MIDDLE COLUMN: Step Editor */}
      <div className="col-12 col-lg-5">
        <div className="bg-white rounded-4 border p-4 shadow-sm" style={{ borderColor: '#e2e8f0' }}>
          {/* Editor Header */}
          <div className="d-flex justify-content-between align-items-start gap-2 pb-3 mb-3 border-bottom" style={{ borderColor: '#f1f5f9' }}>
            <div className="d-flex align-items-start gap-2">
              <span
                className="d-inline-flex align-items-center justify-content-center rounded-circle flex-shrink-0 mt-1"
                style={{ width: '32px', height: '32px', backgroundColor: '#22c55e', color: '#ffffff', fontSize: '0.95rem' }}
              >
                <i className="bi bi-chat-dots-fill"></i>
              </span>
              <div>
                <h5 className="fw-bold text-dark mb-0" style={{ fontSize: '1.05rem' }}>
                  Edit {selectedStep.name || 'Welcome Message'}
                </h5>
                <div className="text-secondary" style={{ fontSize: '0.78rem' }}>
                  {selectedStep.isFirst
                    ? 'This is the first message your customer will receive on WhatsApp.'
                    : 'Configure the reply message and interactive buttons for this step.'}
                </div>
              </div>
            </div>

            {selectedStep.isFirst && (
              <span
                className="badge rounded-pill px-2 py-1 fw-semibold d-inline-flex align-items-center gap-1 flex-shrink-0"
                style={{ backgroundColor: '#dcfce7', color: '#15803d', fontSize: '0.72rem' }}
              >
                <i className="bi bi-chat-square-text"></i>
                <span>Starting Step</span>
              </span>
            )}
          </div>

          {/* Step Name */}
          <div className="mb-3">
            <label className="form-label small fw-bold text-dark mb-1">
              Step Name <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              className="form-control"
              style={{ borderRadius: '8px', height: '40px', fontSize: '0.88rem', borderColor: '#cbd5e1' }}
              value={selectedStep.name || ''}
              onChange={(e) => handleUpdateStepField('name', e.target.value)}
              maxLength={60}
              placeholder="Welcome Message"
            />
            <div className="form-text text-muted" style={{ fontSize: '0.73rem' }}>
              A short name to identify this step (e.g., Welcome Message)
            </div>
          </div>

          {/* Message Content */}
          <div className="mb-3">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-1">
              <label className="form-label small fw-bold text-dark mb-0">
                Message Content <span className="text-danger">*</span>
              </label>
              <div className="d-flex gap-1 align-items-center flex-wrap">
                <span className="text-muted" style={{ fontSize: '0.74rem' }}>Insert:</span>
                <button
                  type="button"
                  onClick={() => handleInsertTag('name')}
                  className="btn btn-sm py-0 px-2 fw-medium d-inline-flex align-items-center gap-1"
                  style={{ backgroundColor: '#dcfce7', color: '#15803d', borderRadius: '999px', fontSize: '0.73rem', border: '1px solid #bbf7d0' }}
                >
                  <i className="bi bi-person"></i> Name
                </button>
                <button
                  type="button"
                  onClick={() => handleInsertTag('phone')}
                  className="btn btn-sm py-0 px-2 fw-medium d-inline-flex align-items-center gap-1"
                  style={{ backgroundColor: '#dcfce7', color: '#15803d', borderRadius: '999px', fontSize: '0.73rem', border: '1px solid #bbf7d0' }}
                >
                  <i className="bi bi-telephone"></i> Phone
                </button>
                <button
                  type="button"
                  onClick={() => handleInsertTag('city')}
                  className="btn btn-sm py-0 px-2 fw-medium d-inline-flex align-items-center gap-1"
                  style={{ backgroundColor: '#dcfce7', color: '#15803d', borderRadius: '999px', fontSize: '0.73rem', border: '1px solid #bbf7d0' }}
                >
                  <i className="bi bi-geo-alt"></i> City
                </button>
              </div>
            </div>

            <textarea
              className="form-control"
              rows="4"
              style={{ borderRadius: '8px', fontSize: '0.88rem', borderColor: '#cbd5e1' }}
              placeholder="Hello {{name}}! 👋 Welcome to our WhatsApp service. How can we assist you today?"
              value={selectedStep.content || ''}
              onChange={(e) => handleUpdateStepField('content', e.target.value)}
              maxLength={4096}
            ></textarea>
            <div className="text-end mt-1 text-muted" style={{ fontSize: '0.72rem' }}>
              {(selectedStep.content || '').length} / 4096 characters
            </div>
          </div>

          {/* Quick Reply Buttons */}
          <div className="border-top pt-3" style={{ borderColor: '#f1f5f9' }}>
            <div className="d-flex justify-content-between align-items-center mb-2">
              <div className="d-flex align-items-start gap-2">
                <i className="bi bi-grid-fill text-success mt-1"></i>
                <div>
                  <div className="fw-bold text-dark" style={{ fontSize: '0.88rem' }}>
                    Quick Reply Buttons <span className="fw-normal text-muted">(Optional)</span>
                  </div>
                  <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                    Add up to 3 buttons so customers can reply with one tap.
                  </div>
                </div>
              </div>
              <div className="form-check form-switch m-0">
                <input
                  className="form-check-input"
                  type="checkbox"
                  role="switch"
                  checked={buttonsEnabled}
                  onChange={handleToggleQuickReplies}
                  style={{
                    cursor: 'pointer',
                    width: '2.4em',
                    height: '1.25em',
                    backgroundColor: buttonsEnabled ? '#22c55e' : undefined,
                    borderColor: buttonsEnabled ? '#22c55e' : undefined
                  }}
                />
              </div>
            </div>

            {(selectedStep.buttons || []).length > 0 && (
              <div className="d-flex flex-column gap-2 mt-2">
                {(selectedStep.buttons || []).map((btn, bIdx) => (
                  <div
                    key={btn.id || bIdx}
                    className="p-2 rounded-3"
                    style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}
                  >
                    <div className="d-flex align-items-center gap-2">
                      <i className="bi bi-grip-vertical text-muted flex-shrink-0"></i>

                      <div className="flex-grow-1">
                        <label className="form-label mb-1 text-secondary fw-medium" style={{ fontSize: '0.7rem' }}>
                          Button Text <span className="text-danger">*</span>
                        </label>
                        <input
                          type="text"
                          className="form-control form-control-sm bg-white"
                          value={btn.text || ''}
                          onChange={(e) => handleUpdateButton(bIdx, 'text', e.target.value)}
                          maxLength={25}
                          placeholder="e.g. Learn More"
                        />
                      </div>

                      <div style={{ minWidth: '170px' }}>
                        <label className="form-label mb-1 text-secondary fw-medium" style={{ fontSize: '0.7rem' }}>
                          When Customer Taps <span className="text-danger">*</span>
                        </label>
                        <select
                          className="form-select form-select-sm bg-white"
                          value={btn.action || 'next_step'}
                          onChange={(e) => handleUpdateButton(bIdx, 'action', e.target.value)}
                        >
                          <option value="next_step">Go to Next Step</option>
                          <option value="go_to_step">Go to Specific Step</option>
                          <option value="request_callback">Request Callback</option>
                          <option value="human_handover">Transfer to Human Agent</option>
                          <option value="end_conversation">End Conversation</option>
                        </select>
                      </div>

                      <button
                        type="button"
                        className="btn btn-sm btn-link text-danger p-1 mt-3 flex-shrink-0"
                        onClick={() => handleDeleteButton(bIdx)}
                        title="Remove Button"
                      >
                        <i className="bi bi-trash"></i>
                      </button>
                    </div>

                    {btn.action === 'go_to_step' && (
                      <div className="mt-2 ps-4">
                        <select
                          className="form-select form-select-sm bg-white"
                          value={btn.targetStepId || ''}
                          onChange={(e) => handleUpdateButton(bIdx, 'targetStepId', e.target.value)}
                        >
                          <option value="">Select target step...</option>
                          {steps
                            .filter((s) => s.id !== selectedStep.id)
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                        </select>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {(selectedStep.buttons || []).length < 3 && (
              <button
                type="button"
                onClick={handleAddButton}
                className="btn btn-sm w-100 fw-semibold mt-2 py-2 d-flex align-items-center justify-content-center gap-1"
                style={{
                  border: '1px dashed #86efac',
                  backgroundColor: '#f0fdf4',
                  color: '#15803d',
                  borderRadius: '8px',
                  fontSize: '0.84rem'
                }}
              >
                <i className="bi bi-plus-lg"></i>
                <span>Add Button</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN: Live WhatsApp Preview */}
      <div className="col-12 col-lg-4">
        <WhatsAppLivePreview
          step={selectedStep}
          businessName={businessName}
          triggerKeyword={definition.triggers?.keywords?.[0] || 'hi'}
        />
      </div>
    </div>
  );
}
