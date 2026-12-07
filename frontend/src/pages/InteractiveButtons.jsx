import React, { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import interactiveButtonsService from '../services/interactiveButtons.service';
import '../styles/interactiveButtons.css';

const QUICK_EMOJIS = ['👍', '👎', '✅', '❌', '📞', '🔗', '⭐', '😃'];

export default function InteractiveButtons() {
  const { user, isSuperAdmin } = useAuth();

  // Role validation: Super Admin, Owner, Admin only
  const userRole = (user?.role || '').toLowerCase();
  const isSuper = typeof isSuperAdmin === 'function' ? isSuperAdmin() : Boolean(isSuperAdmin);
  const hasAccess = isSuper || ['superadmin', 'super_admin', 'owner', 'admin'].includes(userRole);

  const [buttons, setButtons] = useState([]);
  const [stats, setStats] = useState({ total: 0, urlCount: 0, phoneCount: 0, quickReplyCount: 0, copyCodeCount: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedType, setSelectedType] = useState('ALL');
  const [selectedButton, setSelectedButton] = useState(null);
  const [viewMode, setViewMode] = useState('table');
  const [showAnalyticsModal, setShowAnalyticsModal] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Modal State matching user reference screenshot
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('feedback_btn');
  const [componentType, setComponentType] = useState('Feedback');
  const [delivery, setDelivery] = useState('Buttons');
  const [messageText, setMessageText] = useState('Are you interested in this property?');
  const [buttonsList, setButtonsList] = useState([
    {
      id: 'helpful',
      label: '👍 Helpful',
      when_chosen: 'Record feedback',
      target: '',
      auto_reply: 'Thanks for your interest.'
    },
    {
      id: 'not_helpful',
      label: '👎 Not Helpful',
      when_chosen: 'Record feedback',
      target: '',
      auto_reply: 'Thanks {{name}}! An agent will contact you shortly.'
    }
  ]);
  const [askFollowUp, setAskFollowUp] = useState(false);
  const [followUpText, setFollowUpText] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (text, type = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadButtons = async () => {
    if (!hasAccess) return;
    try {
      setLoading(true);
      const res = await interactiveButtonsService.getButtons({
        search,
        type: selectedType
      });
      if (res.success && res.data) {
        setButtons(res.data.buttons || []);
        setStats(res.data.stats || { total: 0, urlCount: 0, phoneCount: 0, quickReplyCount: 0, copyCodeCount: 0 });
        if (res.data.buttons?.length > 0 && !selectedButton) {
          setSelectedButton(res.data.buttons[0]);
        }
      }
    } catch (err) {
      console.error('Failed to load interactive buttons:', err);
      showToast(err.response?.data?.error?.message || 'Error loading buttons', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadButtons();
  }, [search, selectedType]);

  const handleOpenCreateModal = () => {
    setEditingId(null);
    setName('feedback_btn');
    setComponentType('Feedback');
    setDelivery('Buttons');
    setMessageText('Are you interested in this property?');
    setButtonsList([
      {
        id: 'helpful',
        label: '👍 Helpful',
        when_chosen: 'Record feedback',
        target: '',
        auto_reply: 'Thanks for your interest.'
      },
      {
        id: 'not_helpful',
        label: '👎 Not Helpful',
        when_chosen: 'Record feedback',
        target: '',
        auto_reply: 'Thanks {{name}}! An agent will contact you shortly.'
      }
    ]);
    setAskFollowUp(false);
    setFollowUpText('');
    setFormError('');
    setShowModal(true);
  };

  const handleOpenEditModal = (item, e) => {
    e.stopPropagation();
    setEditingId(item.id);
    setName(item.title || item.name || 'feedback_btn');
    setComponentType(item.component_type || 'Feedback');
    setDelivery(item.delivery_type === 'keyword_list' ? 'Keyword list' : 'Buttons');
    setMessageText(item.message_text || 'Are you interested in this property?');

    const loadedBtns = Array.isArray(item.buttons_data) && item.buttons_data.length > 0
      ? item.buttons_data
      : (item.button_text ? [{ id: item.value || 'btn_1', label: item.button_text, when_chosen: 'Record feedback', target: item.value || '', auto_reply: '' }] : []);

    setButtonsList(loadedBtns.length > 0 ? loadedBtns : [
      { id: 'btn_1', label: 'Option 1', when_chosen: 'Record feedback', target: '', auto_reply: '' }
    ]);
    setAskFollowUp(Boolean(item.follow_up_enabled));
    setFollowUpText(item.follow_up_text || '');
    setFormError('');
    setShowModal(true);
  };

  const handleAddButton = () => {
    if (buttonsList.length >= 3) {
      showToast('WhatsApp allows a maximum of 3 interactive buttons.', 'error');
      return;
    }
    const nextIdx = buttonsList.length + 1;
    setButtonsList([
      ...buttonsList,
      {
        id: `option_${nextIdx}`,
        label: `Option ${nextIdx}`,
        when_chosen: 'Record feedback',
        target: '',
        auto_reply: ''
      }
    ]);
  };

  const handleRemoveButton = (idx) => {
    if (buttonsList.length <= 1) {
      showToast('A button set must have at least one button.', 'error');
      return;
    }
    const updated = buttonsList.filter((_, i) => i !== idx);
    setButtonsList(updated);
  };

  const handleMoveButton = (idx, direction) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= buttonsList.length) return;
    const updated = [...buttonsList];
    const temp = updated[idx];
    updated[idx] = updated[targetIdx];
    updated[targetIdx] = temp;
    setButtonsList(updated);
  };

  const handleUpdateButtonField = (idx, field, value) => {
    const updated = [...buttonsList];
    updated[idx] = { ...updated[idx], [field]: value };
    // Auto-generate button id from label if not manually customized
    if (field === 'label' && (!updated[idx].id || updated[idx].id.startsWith('btn_') || updated[idx].id.startsWith('option_'))) {
      const cleanSlug = value.toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/[-\s]+/g, '_');
      if (cleanSlug) updated[idx].id = cleanSlug;
    }
    setButtonsList(updated);
  };

  const handleAppendEmoji = (btnIdx, emoji) => {
    const currentLabel = buttonsList[btnIdx]?.label || '';
    if (currentLabel.length + emoji.length <= 20) {
      handleUpdateButtonField(btnIdx, 'label', `${emoji} ${currentLabel}`.trim());
    } else {
      handleUpdateButtonField(btnIdx, 'label', `${emoji}`);
    }
  };

  const handleCopySnippet = (btn, e) => {
    if (e) e.stopPropagation();
    const cardButtons = Array.isArray(btn.buttons_data) && btn.buttons_data.length > 0
      ? btn.buttons_data
      : (btn.button_text ? [{ id: btn.value, label: btn.button_text }] : []);

    const metaComponent = {
      type: 'BUTTONS',
      buttons: cardButtons.map((cb) => ({
        type: cb.when_chosen === 'Open URL' ? 'URL' : (cb.when_chosen === 'Call phone number' ? 'PHONE_NUMBER' : 'QUICK_REPLY'),
        text: cb.label,
        ...(cb.when_chosen === 'Open URL' ? { url: cb.target } : {}),
        ...(cb.when_chosen === 'Call phone number' ? { phone_number: cb.target } : {})
      }))
    };
    navigator.clipboard.writeText(JSON.stringify(metaComponent, null, 2));
    showToast('Meta WhatsApp JSON snippet copied!');
  };

  const handleDuplicateButtonSet = async (item, e) => {
    if (e) e.stopPropagation();
    try {
      const copyTitle = `${item.title || 'button_set'}_copy`;
      const payload = {
        name: copyTitle,
        title: copyTitle,
        component_type: item.component_type || 'Feedback',
        delivery_type: item.delivery_type || 'buttons',
        message_text: item.message_text || '',
        buttons_data: Array.isArray(item.buttons_data) ? item.buttons_data : [],
        follow_up_enabled: item.follow_up_enabled ? 1 : 0,
        follow_up_text: item.follow_up_text || '',
        button_type: item.button_type || 'QUICK_REPLY',
        button_text: item.button_text || item.buttons_data?.[0]?.label || 'Button',
        value: item.value || item.buttons_data?.[0]?.id || 'btn_1'
      };
      const res = await interactiveButtonsService.createButton(payload);
      if (res.success) {
        showToast(`Duplicated as "${copyTitle}"!`);
        loadButtons();
      } else {
        showToast(res.error || 'Failed to duplicate button set.', 'error');
      }
    } catch (err) {
      showToast(err.response?.data?.error || 'Failed to duplicate button set.', 'error');
    }
  };

  const handleSaveButtonSet = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!name.trim()) {
      setFormError('Name is required');
      return;
    }

    if (buttonsList.length === 0) {
      setFormError('Please add at least one button');
      return;
    }

    for (let i = 0; i < buttonsList.length; i++) {
      const b = buttonsList[i];
      if (!b.label?.trim()) {
        setFormError(`Button ${i + 1} Label is required`);
        return;
      }
      if (b.label.length > 20) {
        setFormError(`Button ${i + 1} Label exceeds 20 characters`);
        return;
      }
      if (!b.id?.trim()) {
        setFormError(`Button ${i + 1} Button ID is required`);
        return;
      }
    }

    const payload = {
      name: name.trim(),
      title: name.trim(),
      component_type: componentType,
      delivery_type: delivery === 'Buttons' ? 'buttons' : 'keyword_list',
      message_text: messageText,
      buttons_data: buttonsList,
      follow_up_enabled: askFollowUp ? 1 : 0,
      follow_up_text: followUpText,
      button_type: componentType === 'Call to action' ? 'URL' : 'QUICK_REPLY',
      button_text: buttonsList[0]?.label || 'Button',
      value: buttonsList[0]?.target || buttonsList[0]?.id || 'btn_1'
    };

    try {
      setSubmitting(true);
      if (editingId) {
        await interactiveButtonsService.updateButton(editingId, payload);
        showToast('Button set updated successfully');
      } else {
        await interactiveButtonsService.createButton(payload);
        showToast('Button set created successfully');
      }
      setShowModal(false);
      await loadButtons();
    } catch (err) {
      setFormError(err.response?.data?.error?.message || err.message || 'Failed to save button set');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteButtonSet = async (btn, e) => {
    e.stopPropagation();
    if (!window.confirm(`Are you sure you want to delete the button set "${btn.title}"?`)) {
      return;
    }
    try {
      await interactiveButtonsService.deleteButton(btn.id);
      showToast('Button set deleted');
      if (selectedButton?.id === btn.id) {
        setSelectedButton(null);
      }
      await loadButtons();
    } catch (err) {
      showToast(err.response?.data?.error?.message || 'Failed to delete button set', 'error');
    }
  };

  if (!hasAccess) {
    return (
      <div className="ib-page-container">
        <div className="alert alert-danger d-flex align-items-center gap-3 p-4 rounded-3 shadow-sm" role="alert">
          <i className="bi bi-shield-lock-fill fs-2 text-danger"></i>
          <div>
            <h5 className="mb-1 fw-bold">Access Restricted</h5>
            <p className="mb-0 text-secondary">
              Interactive Buttons management is exclusively available to <strong>Super Admin</strong>, <strong>Owner</strong>, and <strong>Admin</strong> roles.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(buttons.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedButtons = buttons.slice((safePage - 1) * pageSize, safePage * pageSize);

  const getTypeBadgeInfo = (btn) => {
    const raw = (btn.component_type || btn.button_type || 'Feedback').toLowerCase();
    if (raw.includes('quick')) return { label: 'Quick Reply', cls: 'quick-reply' };
    if (raw.includes('call') || raw.includes('cta') || raw === 'url' || raw === 'phone_number') {
      return { label: 'CTA', cls: 'cta' };
    }
    return { label: 'Feedback', cls: 'feedback' };
  };

  const getTapsCount = (btn) => Number(btn.click_count ?? btn.taps_count ?? btn.taps ?? 0);
  const totalTaps = buttons.reduce((sum, b) => sum + getTapsCount(b), 0);

  return (
    <div className="ib-page-container">
      {/* Toast Alert */}
      {toastMessage && (
        <div style={{
          position: 'fixed',
          top: '20px',
          right: '20px',
          zIndex: 9999,
          background: toastMessage.type === 'error' ? '#ef4444' : '#10b981',
          color: '#ffffff',
          padding: '0.75rem 1.25rem',
          borderRadius: '8px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          fontWeight: 600,
          fontSize: '0.88rem'
        }}>
          <i className={`bi ${toastMessage.type === 'error' ? 'bi-exclamation-circle' : 'bi-check-circle-fill'}`}></i>
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* 2-Column Layout matching reference design */}
      <div className="row g-4 align-items-start">
        {/* Left Column: Interactive Buttons Table Card */}
        <div className="col-12 col-lg-8">
          <div className="ib-clean-card">
            <div className="ib-clean-card-header">
              <h2 className="ib-clean-title">Interactive Buttons</h2>
              <div className="ib-clean-header-actions">
                <button
                  type="button"
                  className="ib-btn-analytics-outline"
                  onClick={() => setShowAnalyticsModal(true)}
                >
                  <i className="bi bi-bar-chart-line"></i>
                  <span>Analytics</span>
                </button>
                <button
                  type="button"
                  className="ib-btn-new-green"
                  onClick={handleOpenCreateModal}
                >
                  <i className="bi bi-plus-lg"></i>
                  <span>New button set</span>
                </button>
              </div>
            </div>

            {loading ? (
              <div className="d-flex justify-content-center p-5">
                <div className="spinner-border text-success" role="status"></div>
              </div>
            ) : buttons.length === 0 ? (
              <div className="ib-clean-empty">
                <i className="bi bi-grid fs-1 text-muted mb-2 d-block"></i>
                <div className="fw-semibold text-dark mb-1">No interactive button sets yet</div>
                <p className="text-muted small mb-3">
                  Create your first button set to send quick replies or CTA links.
                </p>
                <button
                  type="button"
                  className="ib-btn-new-green"
                  onClick={handleOpenCreateModal}
                >
                  <i className="bi bi-plus-lg"></i>
                  <span>New button set</span>
                </button>
              </div>
            ) : (
              <>
                <div className="table-responsive">
                  <table className="ib-clean-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Type</th>
                        <th>Delivery</th>
                        <th>Options</th>
                        <th>Taps</th>
                        <th style={{ width: '130px' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedButtons.map((btn) => {
                        const cardButtons = Array.isArray(btn.buttons_data) && btn.buttons_data.length > 0
                          ? btn.buttons_data
                          : (btn.button_text ? [{ id: btn.value, label: btn.button_text }] : []);
                        const typeBadge = getTypeBadgeInfo(btn);
                        const deliveryLabel = btn.delivery_type === 'keyword_list' ? 'Keyword list' : 'Buttons';

                        return (
                          <tr key={btn.id}>
                            <td className="ib-clean-name-cell">{btn.title}</td>
                            <td>
                              <span className={`ib-pill-badge ${typeBadge.cls}`}>
                                {typeBadge.label}
                              </span>
                            </td>
                            <td>
                              <span className="ib-pill-badge delivery">
                                {deliveryLabel}
                              </span>
                            </td>
                            <td className="ib-clean-num-cell">{cardButtons.length}</td>
                            <td className="ib-clean-num-cell">{getTapsCount(btn)}</td>
                            <td>
                              <div className="ib-clean-actions">
                                <button
                                  type="button"
                                  className="ib-icon-action edit"
                                  onClick={(e) => handleOpenEditModal(btn, e)}
                                  title="Edit button set"
                                >
                                  <i className="bi bi-pencil"></i>
                                </button>
                                <button
                                  type="button"
                                  className="ib-icon-action copy"
                                  onClick={(e) => handleDuplicateButtonSet(btn, e)}
                                  title="Duplicate button set"
                                >
                                  <i className="bi bi-copy"></i>
                                </button>
                                <button
                                  type="button"
                                  className="ib-icon-action delete"
                                  onClick={(e) => handleDeleteButtonSet(btn, e)}
                                  title="Delete button set"
                                >
                                  <i className="bi bi-trash"></i>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar */}
                <div className="ib-clean-pagination">
                  <button
                    type="button"
                    className="ib-page-arrow"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage(1)}
                    title="First page"
                  >
                    &laquo;
                  </button>
                  <button
                    type="button"
                    className="ib-page-arrow"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    title="Previous page"
                  >
                    &lsaquo;
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      className={`ib-page-num ${pageNum === safePage ? 'active' : ''}`}
                      onClick={() => setCurrentPage(pageNum)}
                    >
                      {pageNum}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="ib-page-arrow"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    title="Next page"
                  >
                    &rsaquo;
                  </button>
                  <button
                    type="button"
                    className="ib-page-arrow"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage(totalPages)}
                    title="Last page"
                  >
                    &raquo;
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Column: How interactive buttons work */}
        <div className="col-12 col-lg-4">
          <div className="ib-guide-card">
            <h3 className="ib-guide-title">
              <i className="bi bi-info-circle"></i>
              <span>How interactive buttons work</span>
            </h3>
            <p className="ib-guide-intro">
              Buttons let a customer answer with a tap instead of typing. Every tap is recorded against the contact and can update their lead status, tag them, or assign the conversation.
            </p>

            <div className="ib-guide-section">
              <h4>Where they can be used</h4>
              <p>
                Inside the 24-hour window you can send buttons straight from the inbox. To reach contacts outside that window the buttons must be attached to a template and approved by Meta first.
              </p>
            </div>

            <div className="ib-guide-section">
              <h4>Three buttons maximum</h4>
              <p>
                WhatsApp allows at most 3 reply buttons per message, and each label is capped at 20 characters. The form stops you before Meta would reject the send.
              </p>
            </div>

            <div className="ib-guide-section">
              <h4>CTA links are separate</h4>
              <p>
                A link button is a different kind of WhatsApp message and cannot sit alongside reply buttons. Create a separate set for it — clicks are counted through a tracking redirect.
              </p>
            </div>

            <div className="ib-guide-section">
              <h4>IDs, not labels</h4>
              <p>
                Each button keeps a stable ID so reporting survives a rename. Editing a set never rewrites the record of taps that already happened.
              </p>
            </div>

            <div className="ib-guide-callout">
              Attaching a set to a template that Meta has already approved requires submitting a new template — approved templates cannot be edited.
            </div>
          </div>
        </div>
      </div>

      {/* Analytics Modal */}
      {showAnalyticsModal && (
        <div className="ib-modal-backdrop" onClick={() => setShowAnalyticsModal(false)}>
          <div className="ib-analytics-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ib-clean-card-header mb-3">
              <div>
                <h3 className="ib-clean-title mb-1">Interactive Button Analytics</h3>
                <p className="text-muted small mb-0">Live tap &amp; click performance across your button sets</p>
              </div>
              <button
                type="button"
                className="btn-close"
                aria-label="Close"
                onClick={() => setShowAnalyticsModal(false)}
              />
            </div>

            <div className="row g-3 mb-4">
              <div className="col-6 col-sm-4">
                <div className="ib-analytics-stat-box">
                  <span className="ib-analytics-stat-label">Button Sets</span>
                  <span className="ib-analytics-stat-val">{buttons.length}</span>
                </div>
              </div>
              <div className="col-6 col-sm-4">
                <div className="ib-analytics-stat-box">
                  <span className="ib-analytics-stat-label">Total Taps</span>
                  <span className="ib-analytics-stat-val text-success">{totalTaps}</span>
                </div>
              </div>
              <div className="col-12 col-sm-4">
                <div className="ib-analytics-stat-box">
                  <span className="ib-analytics-stat-label">Avg Taps / Set</span>
                  <span className="ib-analytics-stat-val">
                    {buttons.length > 0 ? (totalTaps / buttons.length).toFixed(1) : '0.0'}
                  </span>
                </div>
              </div>
            </div>

            {buttons.length === 0 ? (
              <p className="text-muted small text-center py-3 mb-0">No button sets available yet.</p>
            ) : (
              <div className="table-responsive" style={{ maxHeight: '320px' }}>
                <table className="ib-clean-table">
                  <thead>
                    <tr>
                      <th>Set Name</th>
                      <th>Type</th>
                      <th>Options</th>
                      <th>Taps</th>
                      <th>Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...buttons]
                      .sort((a, b) => getTapsCount(b) - getTapsCount(a))
                      .map((b) => {
                        const taps = getTapsCount(b);
                        const pct = totalTaps > 0 ? Math.round((taps / totalTaps) * 100) : 0;
                        const optLen = Array.isArray(b.buttons_data) && b.buttons_data.length > 0 ? b.buttons_data.length : 1;
                        const typeBadge = getTypeBadgeInfo(b);
                        return (
                          <tr key={b.id}>
                            <td className="ib-clean-name-cell">{b.title}</td>
                            <td>
                              <span className={`ib-pill-badge ${typeBadge.cls}`}>{typeBadge.label}</span>
                            </td>
                            <td className="ib-clean-num-cell">{optLen}</td>
                            <td className="ib-clean-num-cell fw-semibold">{taps}</td>
                            <td style={{ minWidth: '110px' }}>
                              <div className="d-flex align-items-center gap-2">
                                <div className="progress flex-grow-1" style={{ height: '6px' }}>
                                  <div
                                    className="progress-bar bg-success"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="small text-muted">{pct}%</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================
          5. Pixel-Perfect Modal Matching Reference Image
          ========================================================= */}
      {showModal && (
        <div className="ib-modal-overlay" onClick={() => setShowModal(false)}>
          <div className="ib-modal-box" onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="ib-modal-header">
              <h2>{editingId ? 'Edit button set' : 'Create button set'}</h2>
              <button className="ib-modal-close" onClick={() => setShowModal(false)}>
                ✕
              </button>
            </div>

            {/* Modal Body: Split 2-Column Grid */}
            <form onSubmit={handleSaveButtonSet}>
              <div className="ib-modal-body-split">
                {/* Left Side: Form Controls */}
                <div>
                  {formError && (
                    <div className="alert alert-danger py-2 small mb-3">
                      <i className="bi bi-exclamation-triangle-fill me-2"></i>
                      {formError}
                    </div>
                  )}

                  {/* 1. Name */}
                  <div className="ib-field-group">
                    <label className="ib-field-label">Name *</label>
                    <input
                      type="text"
                      className="ib-input"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="feedback_btn"
                      required
                    />
                    <div className="ib-field-help">
                      Internal only — customers never see this.
                    </div>
                  </div>

                  {/* 2. Component type */}
                  <div className="ib-field-group">
                    <label className="ib-field-label">Component type</label>
                    <select
                      className="ib-input"
                      value={componentType}
                      onChange={(e) => setComponentType(e.target.value)}
                    >
                      <option value="Feedback">Feedback</option>
                      <option value="Call to action">Call to action</option>
                      <option value="Custom interactive">Custom interactive</option>
                      <option value="Quick reply">Quick reply</option>
                      <option value="List menu">List menu</option>
                    </select>
                    <div className="ib-field-help">
                      {componentType === 'Feedback'
                        ? 'Exactly two options — one positive, one negative — with an optional follow-up question.'
                        : 'Interactive buttons for fast customer engagement and click-throughs.'}
                    </div>
                  </div>

                  {/* 3. Delivery */}
                  <div className="ib-field-group">
                    <label className="ib-field-label">Delivery</label>
                    <div className="ib-delivery-toggle">
                      <button
                        type="button"
                        className={`ib-delivery-btn ${delivery === 'Buttons' ? 'active' : ''}`}
                        onClick={() => setDelivery('Buttons')}
                      >
                        Buttons
                      </button>
                      <button
                        type="button"
                        className={`ib-delivery-btn ${delivery === 'Keyword list' ? 'active' : ''}`}
                        onClick={() => setDelivery('Keyword list')}
                      >
                        Keyword list
                      </button>
                    </div>
                    <div className="ib-field-help">
                      Tappable buttons. WhatsApp allows 3 at most, and only inside the 24-hour window unless carried by an approved template.
                    </div>
                    <div className="ib-field-note">
                      <strong>ⓘ WhatsApp leaves buttons tappable even after they are used.</strong> Only a recipient's <strong>first answer per message</strong> counts — later taps still show in the inbox but change nothing.
                    </div>
                  </div>

                  {/* 4. Message text */}
                  <div className="ib-field-group">
                    <label className="ib-field-label">Message text</label>
                    <textarea
                      className="ib-input"
                      rows={3}
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      placeholder="Are you interested in this property?"
                    />
                  </div>

                  {/* 5. Buttons Section */}
                  <div className="ib-buttons-section-header">
                    <h3>Buttons</h3>
                    <button
                      type="button"
                      className="ib-add-btn-pill"
                      onClick={handleAddButton}
                      disabled={buttonsList.length >= 3}
                    >
                      + Add button
                    </button>
                  </div>

                  {/* Render each button box */}
                  {buttonsList.map((btn, idx) => (
                    <div key={idx} className="ib-button-box">
                      <div className="ib-button-box-header">
                        <span className="ib-button-box-title">Button {idx + 1}</span>
                        <div className="ib-button-box-controls">
                          <button
                            type="button"
                            className="ib-icon-btn"
                            onClick={() => handleMoveButton(idx, -1)}
                            disabled={idx === 0}
                            title="Move Up"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="ib-icon-btn"
                            onClick={() => handleMoveButton(idx, 1)}
                            disabled={idx === buttonsList.length - 1}
                            title="Move Down"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            className="ib-icon-btn delete"
                            onClick={() => handleRemoveButton(idx)}
                            disabled={buttonsList.length <= 1}
                            title="Delete Button"
                          >
                            <i className="bi bi-trash"></i>
                          </button>
                        </div>
                      </div>

                      <div className="ib-btn-two-col">
                        {/* Label Column */}
                        <div>
                          <label className="ib-field-label">Label *</label>
                          <input
                            type="text"
                            className="ib-input"
                            maxLength={20}
                            value={btn.label}
                            onChange={(e) => handleUpdateButtonField(idx, 'label', e.target.value)}
                            placeholder="Helpful"
                            required
                          />
                          {/* Quick Emoji Bar */}
                          <div className="ib-emoji-bar">
                            {QUICK_EMOJIS.map((em) => (
                              <button
                                key={em}
                                type="button"
                                className="ib-emoji-chip"
                                onClick={() => handleAppendEmoji(idx, em)}
                                title={`Add ${em}`}
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                          <div className="ib-char-indicator">
                            {btn.label?.length || 0}/20
                          </div>
                          <div className="ib-field-help" style={{ fontSize: '0.74rem' }}>
                            An emoji on its own is a valid label — it shows as an icon.
                          </div>
                        </div>

                        {/* Button ID Column */}
                        <div>
                          <label className="ib-field-label">Button ID</label>
                          <input
                            type="text"
                            className="ib-input"
                            value={btn.id}
                            onChange={(e) => handleUpdateButtonField(idx, 'id', e.target.value)}
                            placeholder="helpful"
                            required
                          />
                          <div className="ib-field-help" style={{ marginTop: '0.65rem' }}>
                            Tracking key. Stays stable when the label changes.
                          </div>
                        </div>
                      </div>

                      {/* When Chosen */}
                      <div className="ib-field-group">
                        <label className="ib-field-label">When chosen</label>
                        <select
                          className="ib-input"
                          value={btn.when_chosen || 'Record feedback'}
                          onChange={(e) => handleUpdateButtonField(idx, 'when_chosen', e.target.value)}
                        >
                          <option value="Record feedback">Record feedback</option>
                          <option value="Open URL">Open URL</option>
                          <option value="Call phone number">Call phone number</option>
                          <option value="Send auto-reply">Send auto-reply</option>
                        </select>
                      </div>

                      {btn.when_chosen === 'Open URL' && (
                        <div className="ib-field-group">
                          <label className="ib-field-label">Destination URL</label>
                          <input
                            type="text"
                            className="ib-input"
                            value={btn.target || ''}
                            onChange={(e) => handleUpdateButtonField(idx, 'target', e.target.value)}
                            placeholder="https://example.com/promo"
                            required
                          />
                        </div>
                      )}

                      {btn.when_chosen === 'Call phone number' && (
                        <div className="ib-field-group">
                          <label className="ib-field-label">Phone Number (E.164)</label>
                          <input
                            type="text"
                            className="ib-input"
                            value={btn.target || ''}
                            onChange={(e) => handleUpdateButtonField(idx, 'target', e.target.value)}
                            placeholder="+919876543210"
                            required
                          />
                        </div>
                      )}

                      {/* Auto-reply */}
                      <div className="ib-field-group mb-0">
                        <label className="ib-field-label">Auto-reply (optional)</label>
                        <textarea
                          className="ib-input"
                          rows={2}
                          value={btn.auto_reply || ''}
                          onChange={(e) => handleUpdateButtonField(idx, 'auto_reply', e.target.value)}
                          placeholder="Thanks for your interest."
                        />
                        <div className="ib-field-help">
                          Sent the moment this option is chosen, in addition to the action above. Use <code>{`{{name}}`}</code> for the contact's name. Leave empty to send nothing.
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* 6. Follow-up Toggle */}
                  <div className="ib-followup-row">
                    <label className="ib-switch">
                      <input
                        type="checkbox"
                        checked={askFollowUp}
                        onChange={(e) => setAskFollowUp(e.target.checked)}
                      />
                      <span className="ib-slider"></span>
                    </label>
                    <span className="ib-switch-label">
                      Ask a follow-up after negative feedback
                    </span>
                  </div>

                  {askFollowUp && (
                    <div className="mt-3">
                      <input
                        type="text"
                        className="ib-input"
                        placeholder="e.g. Could you tell us how we can improve?"
                        value={followUpText}
                        onChange={(e) => setFollowUpText(e.target.value)}
                      />
                    </div>
                  )}
                </div>

                {/* Right Side: Sticky Live Preview */}
                <div className="ib-preview-panel">
                  <div className="ib-preview-heading">Preview</div>
                  <div className="ib-preview-card">
                    {/* Message Bubble */}
                    <div className="ib-preview-bubble">
                      {messageText || 'Your message text appears here.'}
                    </div>

                    {/* Preview Buttons */}
                    <div className="ib-preview-buttons-list">
                      {buttonsList.map((btn, idx) => (
                        <div key={idx} className="ib-preview-btn-pill">
                          <span>{btn.label || `Button ${idx + 1}`}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="ib-modal-footer">
                <button
                  type="button"
                  className="ib-btn-cancel-text"
                  onClick={() => setShowModal(false)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="ib-btn-save-green"
                  disabled={submitting}
                >
                  <i className="bi bi-check-lg"></i>
                  <span>{submitting ? 'Saving...' : 'Save'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
