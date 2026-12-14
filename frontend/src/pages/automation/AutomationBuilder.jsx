import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import HowItStartsTab from './tabs/HowItStartsTab';
import MessagesBuilderTab from './tabs/MessagesBuilderTab';
import FallbackCallbackTab from './tabs/FallbackCallbackTab';
import ReviewPublishTab from './tabs/ReviewPublishTab';
import ResultsTab from './tabs/ResultsTab';
import AutomationTourModal from './AutomationTourModal';
import '../../styles/automations.css';

export default function AutomationBuilder() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState('messages');
  const [automation, setAutomation] = useState(null);
  const [definition, setDefinition] = useState({
    triggers: { keywords: ['menu'], buttonId: null },
    steps: [],
    fallback: {}
  });

  const [whatsappAccounts, setWhatsappAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [lastSavedText, setLastSavedText] = useState('Saved just now');
  const [showTour, setShowTour] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    loadAutomationData();
    loadAccounts();
  }, [id]);

  useEffect(() => {
    if (searchParams.get('tour') === '1') {
      setShowTour(true);
      setActiveTab('starts');
    }
  }, [searchParams]);

  const loadAutomationData = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/automations/${id}`);
      if (res.data?.success && res.data?.data) {
        const auto = res.data.data;
        setAutomation(auto);
        if (auto.draft_definition) {
          setDefinition(auto.draft_definition);
        }
        setLastSavedText('Saved just now');
      }
    } catch (err) {
      setFeedback({ type: 'danger', message: err.response?.data?.message || 'Failed to load automation' });
    } finally {
      setLoading(false);
    }
  };

  const loadAccounts = async () => {
    try {
      const res = await api.get('/whatsapp/accounts');
      if (res.data?.success && res.data?.data) {
        setWhatsappAccounts(res.data.data.accounts || res.data.data || []);
      }
    } catch (_) {}
  };

  const handleDefinitionChange = (nextDef) => {
    setDefinition(nextDef);
    setLastSavedText('Unsaved changes');
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.put(`/automations/${id}`, {
        name: automation.name,
        purpose: automation.purpose,
        whatsappAccountId: automation.whatsapp_account_id,
        definition
      });
      if (res.data?.success) {
        setAutomation(res.data.data);
        setLastSavedText('Saved just now');
        setFeedback({ type: 'success', message: 'Draft saved successfully!' });
      }
    } catch (err) {
      setFeedback({ type: 'danger', message: err.response?.data?.message || 'Failed to save draft' });
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    setFeedback(null);
    try {
      await api.put(`/automations/${id}`, {
        name: automation.name,
        purpose: automation.purpose,
        whatsappAccountId: automation.whatsapp_account_id,
        definition
      });

      const res = await api.post(`/automations/${id}/publish`);
      if (res.data?.success) {
        setAutomation(res.data.data);
        setLastSavedText('Saved just now');
        setFeedback({ type: 'success', message: res.data.message || 'Automation published successfully!' });
        setActiveTab('results');
      }
    } catch (err) {
      setFeedback({ type: 'danger', message: err.response?.data?.message || 'Failed to publish automation' });
    } finally {
      setPublishing(false);
    }
  };

  const handlePauseToggle = async () => {
    try {
      const res = await api.post(`/automations/${id}/pause`);
      if (res.data?.success) {
        setAutomation(res.data.data);
        setFeedback({ type: 'info', message: res.data.message });
      }
    } catch (err) {
      setFeedback({ type: 'danger', message: err.response?.data?.message || 'Failed to toggle pause status' });
    }
  };

  if (loading) {
    return (
      <div className="builder-wrapper align-items-center justify-content-center p-5">
        <div className="spinner-border text-success" role="status"></div>
        <div className="text-muted small mt-2">Loading Automation Builder...</div>
      </div>
    );
  }

  if (!automation) {
    return (
      <div className="builder-wrapper align-items-center justify-content-center p-5 text-center">
        <i className="bi bi-exclamation-circle text-danger fs-1 mb-2"></i>
        <h5 className="fw-bold">Automation Not Found</h5>
        <button className="btn btn-emerald mt-2" onClick={() => navigate('/automations')}>
          Back to Automations
        </button>
      </div>
    );
  }

  const activeAccount =
    whatsappAccounts.find((a) => String(a.id) === String(automation.whatsapp_account_id)) ||
    whatsappAccounts.find((a) => a.is_primary) ||
    whatsappAccounts[0] ||
    null;
  const activeBusinessName =
    activeAccount?.display_name || activeAccount?.verified_name || 'WhatsApp Support';

  const stepsMeta = [
    { key: 'starts', num: 1, title: '1. Get Started', sub: 'Set basic details', icon: 'bi-check-lg' },
    { key: 'messages', num: 2, title: '2. Messages', sub: 'Write your message', icon: 'bi-chat-dots-fill' },
    { key: 'fallback', num: 3, title: '3. Fallback & Call Back', sub: 'Handle other replies', icon: 'bi-telephone' },
    { key: 'review', num: 4, title: '4. Review', sub: 'Check everything', icon: 'bi-eye' },
    { key: 'results', num: 5, title: '5. Results', sub: 'Live analytics', icon: 'bi-graph-up-arrow' }
  ];

  const activeStepIndex = stepsMeta.findIndex((s) => s.key === activeTab);

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: 'calc(100vh - 64px)', padding: '16px 20px 32px' }}>
      <div className="mx-auto" style={{ maxWidth: '1420px' }}>
        {/* Breadcrumb */}
        <div className="d-flex align-items-center gap-2 text-muted small mb-3" style={{ fontSize: '0.82rem' }}>
          <button
            type="button"
            className="btn btn-link p-0 text-secondary text-decoration-none d-inline-flex align-items-center"
            onClick={() => navigate('/dashboard')}
            title="Dashboard"
          >
            <i className="bi bi-house-door"></i>
          </button>
          <i className="bi bi-chevron-right" style={{ fontSize: '0.7rem' }}></i>
          <button
            type="button"
            className="btn btn-link p-0 text-secondary text-decoration-none fw-medium"
            onClick={() => navigate('/automations')}
          >
            Automation
          </button>
          <i className="bi bi-chevron-right" style={{ fontSize: '0.7rem' }}></i>
          <span className="fw-semibold text-dark text-truncate" style={{ maxWidth: '240px' }}>
            {automation.name || 'Untitled'}
          </span>
        </div>

        {/* Top Header Card */}
        <div
          className="bg-white rounded-4 border px-4 py-3 mb-3 shadow-sm d-flex flex-wrap align-items-center justify-content-between gap-3"
          style={{ borderColor: '#e2e8f0' }}
        >
          <div className="d-flex align-items-center gap-3">
            <div
              className="d-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
              style={{ width: '44px', height: '44px', backgroundColor: '#25D366', color: '#ffffff', fontSize: '1.35rem' }}
            >
              <i className="bi bi-whatsapp"></i>
            </div>
            <div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <input
                  type="text"
                  className="form-control form-control-sm border-0 p-0 fw-bold text-dark bg-transparent"
                  style={{ fontSize: '1.25rem', width: 'auto', minWidth: '120px', maxWidth: '300px', boxShadow: 'none' }}
                  value={automation.name || ''}
                  onChange={(e) => {
                    setAutomation({ ...automation, name: e.target.value });
                    setLastSavedText('Unsaved changes');
                  }}
                  placeholder="Automation Name"
                />
                <span
                  className="badge rounded-pill px-2 py-1 fw-semibold d-inline-flex align-items-center gap-1"
                  style={{
                    backgroundColor: automation.status === 'published' ? '#dcfce7' : automation.status === 'paused' ? '#fef3c7' : '#f0fdf4',
                    color: automation.status === 'published' ? '#15803d' : automation.status === 'paused' ? '#b45309' : '#16a34a',
                    border: '1px solid #bbf7d0',
                    fontSize: '0.74rem'
                  }}
                >
                  <i className={`bi ${automation.status === 'published' ? 'bi-check-circle-fill' : automation.status === 'paused' ? 'bi-pause-circle-fill' : 'bi-check2'}`}></i>
                  <span>{automation.status === 'published' ? 'Published' : automation.status === 'paused' ? 'Paused' : 'Draft'}</span>
                </span>
              </div>
              <div className="text-secondary" style={{ fontSize: '0.82rem' }}>
                Create an automated WhatsApp message flow for your customers.
              </div>
            </div>
          </div>

          <div className="d-flex align-items-center gap-2 flex-wrap">
            {/* Mode Switcher: Classic Editor vs Visual Canvas (Beta) */}
            <div className="d-flex align-items-center bg-light border rounded-3 p-1">
              <button
                type="button"
                className="btn btn-sm bg-white shadow-sm fw-bold text-success py-1 px-2 rounded-2"
                style={{ fontSize: '0.78rem' }}
              >
                <i className="bi bi-list-check me-1"></i> Classic Editor
              </button>
              <button
                type="button"
                className="btn btn-sm text-muted fw-semibold py-1 px-2 rounded-2"
                style={{ fontSize: '0.78rem' }}
                onClick={() => navigate(`/automations/${id}/canvas`)}
                title="Try modern Drag & Drop Flow Canvas"
              >
                <i className="bi bi-diagram-3 me-1"></i> Visual Canvas (Beta)
              </button>
            </div>

            <button
              type="button"
              className="btn btn-sm fw-semibold px-3 d-inline-flex align-items-center gap-1"
              style={{
                backgroundColor: '#f0fdf4',
                color: '#15803d',
                border: '1px solid #bbf7d0',
                borderRadius: '8px',
                height: '38px'
              }}
              onClick={() => setShowTour(true)}
            >
              <i className="bi bi-compass"></i>
              <span>Flow Tour</span>
            </button>

            <span className="d-inline-flex align-items-center gap-1 text-secondary me-2" style={{ fontSize: '0.8rem' }}>
              <i className={`bi ${lastSavedText === 'Saved just now' ? 'bi-check-circle-fill text-success' : 'bi-clock text-warning'}`}></i>
              <span>{saving ? 'Saving...' : lastSavedText}</span>
            </span>

            {automation.status === 'published' && (
              <button
                type="button"
                className="btn btn-sm btn-outline-warning fw-semibold"
                onClick={handlePauseToggle}
                style={{ borderRadius: '8px', height: '38px' }}
              >
                <i className="bi bi-pause-fill me-1"></i> Pause
              </button>
            )}

            {automation.status === 'paused' && (
              <button
                type="button"
                className="btn btn-sm btn-outline-success fw-semibold"
                onClick={handlePauseToggle}
                style={{ borderRadius: '8px', height: '38px' }}
              >
                <i className="bi bi-play-fill me-1"></i> Resume
              </button>
            )}

            {automation.status !== 'published' && (
              <button
                type="button"
                className="btn btn-sm bg-white border fw-semibold text-dark px-3 d-inline-flex align-items-center gap-2"
                style={{ borderRadius: '8px', height: '38px', borderColor: '#cbd5e1' }}
                onClick={handleSaveDraft}
                disabled={saving || publishing}
              >
                <i className="bi bi-floppy"></i>
                <span>{saving ? 'Saving...' : 'Save Draft'}</span>
              </button>
            )}

            {automation.status === 'published' ? (
              <button
                type="button"
                className="btn btn-sm fw-semibold px-3 d-inline-flex align-items-center gap-2"
                style={{
                  backgroundColor: '#dcfce7',
                  color: '#15803d',
                  border: '1px solid #86efac',
                  borderRadius: '8px',
                  height: '38px',
                  cursor: 'default'
                }}
                disabled
              >
                <i className="bi bi-check-circle-fill"></i>
                <span>Published</span>
              </button>
            ) : (
              <button
                type="button"
                data-tour-target="builder-publish-btn"
                className="btn btn-sm text-white fw-semibold px-3 d-inline-flex align-items-center gap-2"
                style={{ backgroundColor: '#16a34a', borderColor: '#16a34a', borderRadius: '8px', height: '38px' }}
                onClick={() => setActiveTab('review')}
                disabled={publishing}
              >
                <i className="bi bi-send-fill"></i>
                <span>Publish</span>
              </button>
            )}
          </div>
        </div>

        {/* 5-Step Progress Stepper */}
        <div
          className="bg-white rounded-4 border px-3 py-2 mb-3 shadow-sm"
          style={{ borderColor: '#e2e8f0', overflowX: 'auto' }}
        >
          <div className="d-flex align-items-center justify-content-between gap-2" style={{ minWidth: '780px' }}>
            {stepsMeta.map((step, idx) => {
              const isActive = activeTab === step.key;
              const isCompleted = idx < activeStepIndex;
              return (
                <React.Fragment key={step.key}>
                  <button
                    type="button"
                    data-tour-target={`builder-tab-${step.key}`}
                    onClick={() => setActiveTab(step.key)}
                    className="btn border-0 d-flex align-items-center gap-2 px-3 py-2 text-start"
                    style={{
                      backgroundColor: isActive ? '#dcfce7' : 'transparent',
                      borderRadius: '999px',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span
                      className="d-inline-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
                      style={{
                        width: '32px',
                        height: '32px',
                        backgroundColor: isActive ? '#16a34a' : isCompleted ? '#dcfce7' : '#f1f5f9',
                        color: isActive ? '#ffffff' : isCompleted ? '#16a34a' : '#64748b',
                        fontSize: '0.9rem'
                      }}
                    >
                      <i className={`bi ${isCompleted ? 'bi-check-lg' : step.icon}`}></i>
                    </span>
                    <div style={{ lineHeight: 1.2 }}>
                      <div
                        className="fw-bold"
                        style={{ fontSize: '0.84rem', color: isActive ? '#14532d' : '#0f172a' }}
                      >
                        {step.title}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: isActive ? '#166534' : '#64748b' }}>
                        {step.sub}
                      </div>
                    </div>
                  </button>
                  {idx < stepsMeta.length - 1 && (
                    <div style={{ flex: '1 1 20px', height: '1px', backgroundColor: '#e2e8f0', minWidth: '16px' }}></div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Global Feedback Banner */}
        {feedback && (
          <div
            className={`alert alert-${feedback.type} mb-3 alert-dismissible fade show py-2 small d-flex align-items-center justify-content-between rounded-3`}
            role="alert"
          >
            <div>
              <i className={`bi ${feedback.type === 'success' ? 'bi-check-circle-fill' : 'bi-info-circle-fill'} me-2`}></i>
              {feedback.message}
            </div>
            <button type="button" className="btn-close py-2" onClick={() => setFeedback(null)}></button>
          </div>
        )}

        {/* Active Tab Pane */}
        <div>
          {activeTab === 'starts' && (
            <HowItStartsTab
              definition={definition}
              onChange={handleDefinitionChange}
              whatsappAccounts={whatsappAccounts}
              currentAccountId={automation.whatsapp_account_id}
              onAccountChange={(accId) => {
                setAutomation({ ...automation, whatsapp_account_id: accId });
                setLastSavedText('Unsaved changes');
              }}
            />
          )}

          {activeTab === 'messages' && (
            <MessagesBuilderTab
              definition={definition}
              onChange={handleDefinitionChange}
              businessName={activeBusinessName}
            />
          )}

          {activeTab === 'fallback' && (
            <FallbackCallbackTab
              definition={definition}
              onChange={handleDefinitionChange}
            />
          )}

          {activeTab === 'review' && (
            <ReviewPublishTab
              automation={automation}
              definition={definition}
              onSaveDraft={handleSaveDraft}
              onPublish={handlePublish}
              saving={saving}
              publishing={publishing}
            />
          )}

          {activeTab === 'results' && (
            <ResultsTab automationId={automation.id} />
          )}
        </div>
      </div>

      <AutomationTourModal
        isOpen={showTour}
        onClose={() => {
          setShowTour(false);
          if (searchParams.get('tour') === '1') {
            searchParams.delete('tour');
            setSearchParams(searchParams, { replace: true });
          }
        }}
        onSelectTab={(tabKey) => setActiveTab(tabKey)}
      />
    </div>
  );
}
