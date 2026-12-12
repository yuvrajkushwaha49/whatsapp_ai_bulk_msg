import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../services/api';
import AiwavoHeader from '../components/AiwavoHeader';
import '../styles/dashboard.css';

export default function CampaignBuilder() {
  const navigate = useNavigate();

  // Form State
  const [campaignName, setCampaignName] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [selectedTagId, setSelectedTagId] = useState('');
  const [scheduleFor, setScheduleFor] = useState('');
  const [variableMappings, setVariableMappings] = useState({});

  // Loaded Data State
  const [accounts, setAccounts] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [groups, setGroups] = useState([]);
  const [tags, setTags] = useState([]);
  const [audienceCount, setAudienceCount] = useState(null);
  const [loadingAudience, setLoadingAudience] = useState(false);

  // UI State
  const [initialLoading, setInitialLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showLaunchModal, setShowLaunchModal] = useState(false);
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [accountProfilePic, setAccountProfilePic] = useState('');
  const [toastMsg, setToastMsg] = useState(null);

  const showToast = (type, text) => {
    setToastMsg({ type, text });
    setTimeout(() => {
      setToastMsg((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  };

  useEffect(() => {
    loadPrerequisites();
  }, []);

  const loadPrerequisites = async () => {
    try {
      setInitialLoading(true);
      const [accResult, tplResult, groupResult, tagResult] = await Promise.allSettled([
        api.get('/whatsapp/accounts'),
        api.get('/whatsapp/templates?status=APPROVED&limit=100'),
        api.get('/contact-groups'),
        api.get('/contacts/tags')
      ]);

      const accRes = accResult.status === 'fulfilled' ? accResult.value : null;
      const tplRes = tplResult.status === 'fulfilled' ? tplResult.value : null;
      const groupRes = groupResult.status === 'fulfilled' ? groupResult.value : null;
      const tagRes = tagResult.status === 'fulfilled' ? tagResult.value : null;

      if (accRes?.data?.success && Array.isArray(accRes.data.data) && accRes.data.data.length > 0) {
        const list = accRes.data.data;
        setAccounts(list);
        const primary = list.find((a) => a.is_primary) || list[0];
        setSelectedAccountId(String(primary.id));
      } else {
        setAccounts([]);
        setSelectedAccountId('');
      }

      if (tplRes?.data?.success && Array.isArray(tplRes.data.data)) {
        setTemplates(tplRes.data.data);
      }
      if (groupRes?.data?.success && Array.isArray(groupRes.data.data)) {
        setGroups(groupRes.data.data);
      }
      if (tagRes?.data?.success && Array.isArray(tagRes.data.data)) {
        setTags(tagRes.data.data);
      }
    } catch (err) {
      console.error('Failed to load campaign prerequisites:', err);
    } finally {
      setInitialLoading(false);
    }
  };

  // Fetch live audience estimate when group or tag changes
  useEffect(() => {
    let active = true;
    const fetchPreview = async () => {
      try {
        setLoadingAudience(true);
        const res = await api.post('/campaigns/preview', {
          groupIds: selectedGroupId ? [Number(selectedGroupId)] : [],
          tagIds: selectedTagId ? [Number(selectedTagId)] : []
        });
        if (active && res.data?.success) {
          setAudienceCount(res.data.data?.estimatedCount ?? 0);
        }
      } catch (_) {
        if (active) setAudienceCount(null);
      } finally {
        if (active) setLoadingAudience(false);
      }
    };
    fetchPreview();
    return () => {
      active = false;
    };
  }, [selectedGroupId, selectedTagId]);

  const selectedTemplate = useMemo(() => {
    if (!templateId) return null;
    return templates.find((t) => String(t.id) === String(templateId)) || null;
  }, [templates, templateId]);

  const parsedTemplate = useMemo(() => {
    if (!selectedTemplate) return null;
    let comps = [];
    try {
      comps = Array.isArray(selectedTemplate.components)
        ? selectedTemplate.components
        : JSON.parse(selectedTemplate.components || '[]');
    } catch (_) {
      comps = [];
    }

    const header = comps.find((c) => (c.type || '').toUpperCase() === 'HEADER') || null;
    const body = comps.find((c) => (c.type || '').toUpperCase() === 'BODY') || null;
    const footer = comps.find((c) => (c.type || '').toUpperCase() === 'FOOTER') || null;
    const buttonsComp = comps.find((c) => (c.type || '').toUpperCase() === 'BUTTONS') || null;

    const bodyText = body?.text || '';
    const placeholders = Array.from(new Set(bodyText.match(/\{\{([a-zA-Z0-9_]+)\}\}/g) || []));
    const headerFormat = (header?.format || '').toUpperCase();
    const needsHeaderMedia = ['IMAGE', 'VIDEO', 'DOCUMENT'].includes(headerFormat);

    return {
      header,
      headerFormat,
      needsHeaderMedia,
      bodyText,
      footerText: footer?.text || '',
      buttons: Array.isArray(buttonsComp?.buttons) ? buttonsComp.buttons : [],
      placeholders
    };
  }, [selectedTemplate]);

  // Auto-sync variable mappings & sender account when template changes
  const handleTemplateChange = (newTplId) => {
    setTemplateId(newTplId);
    setPreviewExpanded(false);
    const chosen = templates.find((t) => String(t.id) === String(newTplId));
    if (!chosen) {
      setVariableMappings({});
      return;
    }

    if (chosen.whatsapp_account_id) {
      const matchingAcc = accounts.find((a) => String(a.id) === String(chosen.whatsapp_account_id));
      if (matchingAcc) {
        setSelectedAccountId(String(matchingAcc.id));
      }
    }

    let comps = [];
    try {
      comps = Array.isArray(chosen.components) ? chosen.components : JSON.parse(chosen.components || '[]');
    } catch (_) {
      comps = [];
    }
    const body = comps.find((c) => (c.type || '').toUpperCase() === 'BODY');
    const phs = Array.from(new Set((body?.text || '').match(/\{\{([a-zA-Z0-9_]+)\}\}/g) || []));
    const nextMappings = {};
    phs.forEach((ph, idx) => {
      const clean = ph.replace(/[{}]/g, '');
      const defaultVal = clean.toLowerCase() === 'name' || idx === 0 ? 'contact.name' : '';
      nextMappings[clean] = defaultVal;
      nextMappings[`var_${idx + 1}`] = defaultVal;
    });
    setVariableMappings(nextMappings);
  };

  const handlePlaceholderChange = (cleanKey, idx, value) => {
    setVariableMappings((prev) => ({
      ...prev,
      [cleanKey]: value,
      [`var_${idx + 1}`]: value
    }));
  };

  const selectedAccount = useMemo(() => {
    if (!accounts.length) return null;
    return accounts.find((a) => String(a.id) === String(selectedAccountId)) || accounts[0];
  }, [accounts, selectedAccountId]);

  useEffect(() => {
    let active = true;
    if (!selectedAccount?.id) {
      setAccountProfilePic('');
      return;
    }
    if (selectedAccount.profile_picture_url) {
      setAccountProfilePic(selectedAccount.profile_picture_url);
      return;
    }
    api
      .get(`/whatsapp/accounts/${selectedAccount.hash_id || selectedAccount.id}/business-profile`)
      .then((res) => {
        if (!active) return;
        const pic = res.data?.data?.profilePictureUrl || '';
        setAccountProfilePic(pic);
      })
      .catch(() => {
        if (active) setAccountProfilePic('');
      });
    return () => {
      active = false;
    };
  }, [selectedAccount]);

  const effectiveHeaderImageUrl = useMemo(() => {
    if (!parsedTemplate || parsedTemplate.headerFormat !== 'IMAGE') return '';
    return (
      variableMappings.headerMediaUrl ||
      parsedTemplate.header?.example?.header_handle?.[0] ||
      parsedTemplate.header?.example_url ||
      parsedTemplate.header?.url ||
      ''
    );
  }, [parsedTemplate, variableMappings.headerMediaUrl]);

  // Render preview text with substituted parameter values
  const previewBodyText = useMemo(() => {
    if (!parsedTemplate?.bodyText) return '';
    let text = parsedTemplate.bodyText;
    parsedTemplate.placeholders.forEach((ph, idx) => {
      const clean = ph.replace(/[{}]/g, '');
      const rawVal = variableMappings[clean] ?? variableMappings[`var_${idx + 1}`] ?? '';
      let displayVal = rawVal;
      if (rawVal === 'contact.name') displayVal = 'Priya';
      else if (rawVal === 'contact.phone') displayVal = '+91 98765 43210';
      else if (!rawVal) displayVal = ph;
      text = text.split(ph).join(displayVal);
    });
    return text;
  }, [parsedTemplate, variableMappings]);

  const submitCampaign = async (mode) => {
    let scheduledAtIso = null;
    if (mode === 'schedule' && scheduleFor) {
      const targetDate = new Date(scheduleFor);
      if (isNaN(targetDate.getTime()) || targetDate.getTime() <= Date.now() + 60000) {
        showToast('warning', 'Scheduled date/time must be at least 1 minute in the future.');
        return;
      }
      scheduledAtIso = targetDate.toISOString();
    }

    try {
      setSubmitting(true);
      const payload = {
        name: campaignName.trim(),
        purpose: 'Marketing',
        whatsappAccountId: Number(selectedAccountId),
        whatsappAccountIds: [Number(selectedAccountId)],
        templateId: Number(templateId),
        groupIds: selectedGroupId ? [Number(selectedGroupId)] : [],
        tagIds: selectedTagId ? [Number(selectedTagId)] : [],
        variableMappings,
        scheduledAt: scheduledAtIso
      };

      const createRes = await api.post('/campaigns', payload);
      const newCampaignId = createRes.data?.data?.id;

      if (!newCampaignId) {
        throw new Error('Campaign created but no ID returned.');
      }

      if (mode === 'send') {
        await api.post(`/campaigns/${newCampaignId}/start`);
      }

      setShowLaunchModal(false);
      navigate(`/campaigns/${newCampaignId}`);
    } catch (err) {
      const msg =
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        'Failed to create campaign.';
      showToast('danger', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateCampaign = async (e) => {
    e.preventDefault();
    if (!campaignName.trim()) {
      showToast('warning', 'Campaign Name is required.');
      return;
    }
    if (!templateId) {
      showToast('warning', 'Please select an approved template.');
      return;
    }
    if (accounts.length === 0 || !selectedAccountId) {
      showToast('warning', 'Please connect a WhatsApp Business number first.');
      return;
    }

    if (scheduleFor) {
      await submitCampaign('schedule');
      return;
    }

    setShowLaunchModal(true);
  };

  return (
    <div>
      {/* Floating Toast Notification */}
      {toastMsg && (
        <div
          className={`alert alert-${toastMsg.type || 'warning'} alert-dismissible fade show shadow-lg position-fixed top-0 end-0 m-3`}
          role="alert"
          style={{
            maxWidth: '430px',
            zIndex: 9999,
            borderLeft: `5px solid ${
              toastMsg.type === 'danger' ? '#ef4444' : toastMsg.type === 'success' ? '#10b981' : '#f59e0b'
            }`,
            boxShadow: '0 10px 30px rgba(0,0,0,0.2)'
          }}
        >
          <div className="d-flex align-items-center gap-2">
            <i
              className={`bi ${
                toastMsg.type === 'danger'
                  ? 'bi-x-circle-fill text-danger'
                  : toastMsg.type === 'success'
                  ? 'bi-check-circle-fill text-success'
                  : 'bi-exclamation-triangle-fill text-warning'
              } fs-5`}
            ></i>
            <div className="flex-grow-1">
              <strong className="d-block text-dark">
                {toastMsg.type === 'warning' ? 'Required Action' : toastMsg.type === 'danger' ? 'Error' : 'Notice'}
              </strong>
              <span className="small text-secondary">{toastMsg.text}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn-close"
            onClick={() => setToastMsg(null)}
            aria-label="Close"
          ></button>
        </div>
      )}

      <AiwavoHeader
        title="New Campaign"
        subtitle="Create and launch a WhatsApp template broadcast"
      />

      <div className="container-fluid px-3 px-md-4 pb-5" style={{ maxWidth: '1400px' }}>
        {/* Card 1: New Campaign */}
        <div
          className="card border-0 shadow-sm mb-4"
          style={{ borderRadius: '14px', border: '1px solid #e2e8f0' }}
        >
          <div className="card-body p-4">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
              <h5 className="fw-bold mb-0" style={{ color: '#0f172a', fontSize: '1.1rem' }}>
                New Campaign
              </h5>
              {audienceCount !== null && (
                <span
                  className="badge rounded-pill px-3 py-2 fw-medium"
                  style={{
                    backgroundColor: '#f0fdf4',
                    color: '#15803d',
                    border: '1px solid #bbf7d0',
                    fontSize: '0.8rem'
                  }}
                >
                  <i className="bi bi-people-fill me-1"></i>
                  {loadingAudience ? 'Calculating...' : `${audienceCount} matching contact${audienceCount === 1 ? '' : 's'}`}
                </span>
              )}
            </div>

            {!initialLoading && accounts.length === 0 && (
              <div
                className="d-flex flex-wrap align-items-center justify-content-between gap-3 p-3 mb-4 rounded-3"
                style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a' }}
              >
                <div className="d-flex align-items-center gap-2 text-dark small">
                  <i className="bi bi-whatsapp text-success fs-5"></i>
                  <span>
                    <strong>No WhatsApp number connected.</strong> Connect a WhatsApp Business number before launching a campaign.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/whatsapp')}
                  className="btn btn-sm btn-success fw-semibold"
                >
                  Connect WhatsApp Account
                </button>
              </div>
            )}

            <form onSubmit={handleCreateCampaign}>
              <div className="row g-4 align-items-start">
                {/* Left Form Area */}
                <div className="col-12 col-lg-8">
                  {/* Row 1: Campaign Name + Template */}
                  <div className="row g-3 mb-3">
                    <div className="col-12 col-md-6">
                      <label className="form-label fw-semibold small text-dark mb-1">
                        Campaign Name <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. Diwali Mega Sale"
                        value={campaignName}
                        onChange={(e) => setCampaignName(e.target.value)}
                        style={{ height: '42px', borderRadius: '8px', borderColor: '#cbd5e1' }}
                      />
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="form-label fw-semibold small text-dark mb-1">
                        Template
                      </label>
                      <select
                        className="form-select"
                        value={templateId}
                        onChange={(e) => handleTemplateChange(e.target.value)}
                        style={{ height: '42px', borderRadius: '8px', borderColor: '#cbd5e1' }}
                      >
                        <option value="">Select an approved template</option>
                        {templates.map((tpl) => (
                          <option key={tpl.id} value={tpl.id}>
                            {tpl.name} ({tpl.language || 'en'})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Row 2: Groups + Tags + Schedule For */}
                  <div className="row g-3 mb-3">
                    <div className="col-12 col-md-4">
                      <label className="form-label fw-semibold small text-dark mb-1">
                        Groups
                      </label>
                      <select
                        className="form-select"
                        value={selectedGroupId}
                        onChange={(e) => setSelectedGroupId(e.target.value)}
                        style={{ height: '42px', borderRadius: '8px', borderColor: '#cbd5e1' }}
                      >
                        <option value="">All contacts</option>
                        {groups.map((grp) => (
                          <option key={grp.id} value={grp.id}>
                            {grp.name}
                          </option>
                        ))}
                      </select>
                      <div className="form-text" style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        Leave empty to reach every contact.
                      </div>
                    </div>

                    <div className="col-12 col-md-4">
                      <label className="form-label fw-semibold small text-dark mb-1">
                        Tags (optional)
                      </label>
                      <select
                        className="form-select"
                        value={selectedTagId}
                        onChange={(e) => setSelectedTagId(e.target.value)}
                        style={{ height: '42px', borderRadius: '8px', borderColor: '#cbd5e1' }}
                      >
                        <option value="">Any tag</option>
                        {tags.map((tag) => (
                          <option key={tag.id} value={tag.id}>
                            {tag.name}
                          </option>
                        ))}
                      </select>
                      <div className="form-text" style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        Narrows the audience — contacts must carry one of these.
                      </div>
                    </div>

                    <div className="col-12 col-md-4">
                      <label className="form-label fw-semibold small text-dark mb-1">
                        Schedule For (optional)
                      </label>
                      <div className="position-relative">
                        <input
                          type={scheduleFor ? 'datetime-local' : 'text'}
                          onFocus={(e) => {
                            e.target.type = 'datetime-local';
                          }}
                          onBlur={(e) => {
                            if (!e.target.value) e.target.type = 'text';
                          }}
                          className="form-control"
                          placeholder="Send immediately"
                          value={scheduleFor}
                          onChange={(e) => setScheduleFor(e.target.value)}
                          style={{ height: '42px', borderRadius: '8px', borderColor: '#cbd5e1' }}
                        />
                        {scheduleFor && (
                          <button
                            type="button"
                            className="btn btn-link btn-sm text-muted position-absolute top-50 end-0 translate-middle-y me-4 text-decoration-none"
                            onClick={() => setScheduleFor('')}
                            title="Clear schedule (send immediately)"
                          >
                            <i className="bi bi-x-circle"></i>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Sending Account Selector (shown only when >1 connected numbers exist) */}
                  {accounts.length > 1 && (
                    <div className="row g-3 mb-3">
                      <div className="col-12 col-md-6">
                        <label className="form-label fw-semibold small text-dark mb-1">
                          Sending WhatsApp Number
                        </label>
                        <select
                          className="form-select"
                          value={selectedAccountId}
                          onChange={(e) => setSelectedAccountId(e.target.value)}
                          style={{ height: '42px', borderRadius: '8px', borderColor: '#cbd5e1' }}
                        >
                          {accounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.display_name || acc.verified_name || 'WhatsApp'} ({acc.phone_number})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Dynamic Parameter Values & Header Media (Step 4) */}
                  {parsedTemplate && (parsedTemplate.placeholders.length > 0 || parsedTemplate.needsHeaderMedia) && (
                    <div
                      className="p-3 rounded-3 mb-3"
                      style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}
                    >
                      <div className="fw-semibold small text-dark mb-2">
                        <i className="bi bi-sliders me-1 text-success"></i>
                        Parameter Values
                      </div>
                      <div className="row g-2">
                        {parsedTemplate.needsHeaderMedia && (
                          <div className="col-12">
                            <label className="form-label small text-secondary mb-1">
                              Header {parsedTemplate.headerFormat} URL
                            </label>
                            <input
                              type="url"
                              className="form-control form-control-sm"
                              placeholder={`https://example.com/media.${parsedTemplate.headerFormat === 'IMAGE' ? 'jpg' : parsedTemplate.headerFormat === 'VIDEO' ? 'mp4' : 'pdf'}`}
                              value={variableMappings.headerMediaUrl || ''}
                              onChange={(e) =>
                                setVariableMappings((prev) => ({
                                  ...prev,
                                  headerMediaUrl: e.target.value
                                }))
                              }
                            />
                          </div>
                        )}
                        {parsedTemplate.placeholders.map((ph, idx) => {
                          const clean = ph.replace(/[{}]/g, '');
                          const val = variableMappings[clean] ?? '';
                          const isAutoName = val === 'contact.name';
                          return (
                            <div key={ph} className="col-12 col-md-6">
                              <div className="d-flex justify-content-between align-items-center mb-1">
                                <label className="form-label small text-secondary mb-0">
                                  Placeholder <code>{ph}</code>
                                </label>
                                <button
                                  type="button"
                                  className="btn btn-link btn-sm p-0 text-decoration-none"
                                  style={{ fontSize: '0.72rem', color: isAutoName ? '#16a34a' : '#64748b' }}
                                  onClick={() =>
                                    handlePlaceholderChange(clean, idx, isAutoName ? '' : 'contact.name')
                                  }
                                >
                                  {isAutoName ? '✓ Auto: Contact Name' : 'Use Contact Name'}
                                </button>
                              </div>
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder={isAutoName ? 'Auto-filled per contact' : `Enter value for ${ph}`}
                                value={isAutoName ? '' : val}
                                disabled={isAutoName}
                                onChange={(e) => handlePlaceholderChange(clean, idx, e.target.value)}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Create Campaign Button */}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={submitting || accounts.length === 0}
                      className="btn text-white fw-semibold px-4 py-2 d-inline-flex align-items-center gap-2"
                      style={{
                        backgroundColor: '#25D366',
                        borderColor: '#25D366',
                        borderRadius: '8px',
                        fontSize: '0.9rem',
                        boxShadow: '0 2px 6px rgba(37, 211, 102, 0.25)'
                      }}
                    >
                      {submitting ? (
                        <>
                          <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                          <span>{scheduleFor ? 'Scheduling...' : 'Processing...'}</span>
                        </>
                      ) : (
                        <>
                          <i className="bi bi-check2"></i>
                          <span>Create Campaign</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Right Preview Column */}
                <div className="col-12 col-lg-4">
                  <label className="form-label fw-semibold small text-dark mb-1">
                    Preview
                  </label>
                  {!parsedTemplate ? (
                    <div
                      className="d-flex flex-column align-items-center justify-content-center text-center p-4"
                      style={{
                        minHeight: '150px',
                        borderRadius: '10px',
                        border: '1px solid #e2e8f0',
                        backgroundColor: '#f8fafc',
                        color: '#64748b'
                      }}
                    >
                      <i className="bi bi-chat-left fs-4 mb-2" style={{ color: '#94a3b8' }}></i>
                      <span className="small">Choose a template to see how it will look.</span>
                    </div>
                  ) : (
                    <div>
                      <div
                        style={{
                          borderRadius: '10px',
                          overflow: 'hidden',
                          border: '1px solid #e2e8f0',
                          boxShadow: '0 2px 10px rgba(0,0,0,0.06)'
                        }}
                      >
                        {/* WhatsApp Business Header */}
                        <div
                          className="d-flex align-items-center gap-2 px-3 py-2"
                          style={{ backgroundColor: '#075E54', color: '#ffffff' }}
                        >
                          <div
                            className="d-flex align-items-center justify-content-center rounded-circle fw-bold flex-shrink-0 overflow-hidden"
                            style={{
                              width: '34px',
                              height: '34px',
                              backgroundColor: 'rgba(255,255,255,0.2)',
                              color: '#ffffff',
                              fontSize: '0.9rem'
                            }}
                          >
                            {accountProfilePic ? (
                              <img
                                src={accountProfilePic}
                                alt={selectedAccount?.display_name || 'Business'}
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                onError={() => setAccountProfilePic('')}
                              />
                            ) : (
                              (selectedAccount?.display_name || selectedAccount?.verified_name || 'W')
                                .charAt(0)
                                .toUpperCase()
                            )}
                          </div>
                          <div style={{ lineHeight: 1.2, minWidth: 0 }}>
                            <div className="fw-semibold text-truncate" style={{ fontSize: '0.9rem' }}>
                              {selectedAccount?.display_name || selectedAccount?.verified_name || 'WhatsApp Business'}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.82)' }}>
                              business account
                            </div>
                          </div>
                        </div>

                        {/* WhatsApp Chat Area */}
                        <div style={{ backgroundColor: '#eae6df', padding: '14px' }}>
                          <div
                            className="bg-white p-3"
                            style={{
                              borderRadius: '8px',
                              boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                              fontSize: '0.86rem',
                              color: '#111827',
                              wordBreak: 'break-word'
                            }}
                          >
                            {parsedTemplate.header && (
                              <div className="mb-2">
                                {parsedTemplate.headerFormat === 'TEXT' ? (
                                  <div className="fw-bold">{parsedTemplate.header.text}</div>
                                ) : parsedTemplate.headerFormat === 'IMAGE' && effectiveHeaderImageUrl ? (
                                  <img
                                    src={effectiveHeaderImageUrl}
                                    alt="Header preview"
                                    className="img-fluid rounded-2"
                                    style={{ maxHeight: '160px', width: '100%', objectFit: 'cover' }}
                                    onError={(e) => {
                                      e.target.style.display = 'none';
                                    }}
                                  />
                                ) : (
                                  <div
                                    className="d-flex align-items-center justify-content-center rounded-2 py-3 text-secondary small"
                                    style={{ backgroundColor: '#f1f5f9', border: '1px dashed #cbd5e1' }}
                                  >
                                    <i className="bi bi-image me-2"></i>
                                    {parsedTemplate.headerFormat} Header
                                  </div>
                                )}
                              </div>
                            )}

                            <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>
                              {!previewExpanded && previewBodyText.length > 140
                                ? `${previewBodyText.slice(0, 140).trimEnd()}\n...`
                                : previewBodyText}
                            </div>

                            {previewBodyText.length > 140 && (
                              <button
                                type="button"
                                className="btn btn-link p-0 text-decoration-none fw-medium mt-1"
                                style={{ fontSize: '0.84rem', color: '#0d9488' }}
                                onClick={() => setPreviewExpanded((v) => !v)}
                              >
                                {previewExpanded ? 'Show less' : 'Read more'}
                              </button>
                            )}

                            {parsedTemplate.footerText && (
                              <div className="mt-2 text-muted" style={{ fontSize: '0.75rem' }}>
                                {parsedTemplate.footerText}
                              </div>
                            )}

                            <div className="text-end mt-1" style={{ fontSize: '0.7rem', color: '#64748b' }}>
                              {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>

                            {parsedTemplate.buttons.length > 0 && (
                              <div className="mt-2 pt-2 border-top d-flex flex-column gap-1">
                                {parsedTemplate.buttons.map((btn, idx) => (
                                  <div
                                    key={idx}
                                    className="text-center py-1 rounded-2 fw-semibold"
                                    style={{
                                      fontSize: '0.8rem',
                                      color: '#0d9488',
                                      backgroundColor: '#f8fafc'
                                    }}
                                  >
                                    {btn.text}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      <p className="mb-0 mt-2" style={{ fontSize: '0.75rem', color: '#64748b', lineHeight: 1.4 }}>
                        An approximation — WhatsApp controls the final rendering.{' '}
                        <code>{'{{name}}'}</code> is shown as &quot;Priya&quot;; each contact sees their own.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>

        {/* Card 2: How a campaign gets sent */}
        <div
          className="card border-0 shadow-sm"
          style={{ borderRadius: '14px', border: '1px solid #e2e8f0' }}
        >
          <div className="card-body p-4">
            <h6 className="fw-bold d-flex align-items-center gap-2 mb-3" style={{ color: '#0f172a' }}>
              <i className="bi bi-info-circle" style={{ color: '#25D366' }}></i>
              <span>How a campaign gets sent</span>
            </h6>
            <p className="text-secondary small mb-3">
              Creating a campaign is a five-step flow — fill these in from top to bottom:
            </p>

            <div className="d-flex flex-column gap-3 small">
              <div>
                <div className="fw-bold text-dark">1. Name it</div>
                <div className="text-secondary">A label for your own reference — customers never see it.</div>
              </div>
              <div>
                <div className="fw-bold text-dark">2. Pick a Template</div>
                <div className="text-secondary">
                  Only templates already approved by Meta appear here. Nothing to choose? Go create and submit one first from{' '}
                  <Link to="/templates" className="text-decoration-none fw-medium" style={{ color: '#16a34a' }}>
                    WhatsApp → Templates
                  </Link>
                  .
                </div>
              </div>
              <div>
                <div className="fw-bold text-dark">3. Choose your Audience</div>
                <div className="text-secondary">
                  Send to All Contacts, everyone in one Group, or everyone with one Tag.
                </div>
              </div>
              <div>
                <div className="fw-bold text-dark">4. Fill Parameter Values</div>
                <div className="text-secondary">
                  If your template has <code>{'{{placeholders}}'}</code>, give each one a value. A{' '}
                  <code>{'{{name}}'}</code> placeholder fills itself in automatically per contact.
                </div>
              </div>
              <div>
                <div className="fw-bold text-dark">5. Schedule (optional)</div>
                <div className="text-secondary">
                  Leave blank to send immediately, or pick a future date/time to send later.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Draft vs Send Now Confirmation Modal */}
      {showLaunchModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          role="dialog"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)', zIndex: 9998 }}
        >
          <div className="modal-dialog modal-dialog-centered" role="document">
            <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '14px' }}>
              <div className="modal-header border-bottom-0 pb-1">
                <h5 className="modal-title fw-bold text-dark d-flex align-items-center gap-2">
                  <i className="bi bi-send-check text-success"></i>
                  <span>Send Now or Save as Draft?</span>
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  disabled={submitting}
                  onClick={() => setShowLaunchModal(false)}
                  aria-label="Close"
                ></button>
              </div>
              <div className="modal-body pt-2">
                <p className="text-secondary small mb-0">
                  Campaign <strong className="text-dark">&quot;{campaignName.trim()}&quot;</strong>{' '}
                  {audienceCount !== null ? `(${audienceCount} matching contact${audienceCount === 1 ? '' : 's'}) ` : ''}
                  create hone ke liye ready hai. Kya aap isse abhi send karna chahte hain ya draft me save karna chahte hain?
                </p>
              </div>
              <div className="modal-footer border-top-0 pt-1 d-flex justify-content-end gap-2">
                <button
                  type="button"
                  className="btn btn-light btn-sm px-3"
                  disabled={submitting}
                  onClick={() => setShowLaunchModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm px-3 fw-semibold"
                  disabled={submitting}
                  onClick={() => submitCampaign('draft')}
                >
                  <i className="bi bi-file-earmark-text me-1"></i>
                  Save as Draft
                </button>
                <button
                  type="button"
                  className="btn btn-sm px-3 fw-semibold text-white"
                  style={{ backgroundColor: '#25D366', borderColor: '#25D366' }}
                  disabled={submitting}
                  onClick={() => submitCampaign('send')}
                >
                  {submitting ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span>
                      Sending...
                    </>
                  ) : (
                    <>
                      <i className="bi bi-send-fill me-1"></i>
                      Send Now
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
