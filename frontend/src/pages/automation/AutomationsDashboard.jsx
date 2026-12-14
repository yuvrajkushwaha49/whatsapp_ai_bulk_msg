import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import NewAutomationModal from './NewAutomationModal';
import AutomationTourModal from './AutomationTourModal';
import '../../styles/automations.css';

export default function AutomationsDashboard() {
  const navigate = useNavigate();

  const [automations, setAutomations] = useState([]);
  const [stats, setStats] = useState({
    totalAutomations: 0,
    publishedCount: 0,
    draftCount: 0,
    totalConversations: 0,
    totalCallbacks: 0
  });

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showHowItWorks, setShowHowItWorks] = useState(true);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showTour, setShowTour] = useState(false);
  const [tourStepId, setTourStepId] = useState('dash_new');
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    loadAutomations();
  }, [statusFilter]);

  const loadAutomations = async () => {
    setLoading(true);
    try {
      const res = await api.get('/automations', {
        params: { search, status: statusFilter }
      });
      if (res.data?.success && res.data?.data) {
        setAutomations(res.data.data);
        if (res.data.stats) {
          setStats(res.data.stats);
        }
      }
    } catch (err) {
      setFeedback({ type: 'danger', message: err.response?.data?.message || 'Failed to load automations' });
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadAutomations();
  };

  const handleDuplicate = async (autoId) => {
    try {
      const res = await api.post(`/automations/${autoId}/duplicate`);
      if (res.data?.success && res.data?.data) {
        setFeedback({ type: 'success', message: 'Automation duplicated as draft.' });
        loadAutomations();
      }
    } catch (err) {
      setFeedback({ type: 'danger', message: err.response?.data?.message || 'Failed to duplicate' });
    }
  };

  const handleTogglePause = async (autoId) => {
    try {
      const res = await api.post(`/automations/${autoId}/pause`);
      if (res.data?.success) {
        setFeedback({ type: 'info', message: res.data.message });
        loadAutomations();
      }
    } catch (err) {
      setFeedback({ type: 'danger', message: err.response?.data?.message || 'Failed to toggle status' });
    }
  };

  const handleDelete = async (autoId, autoName) => {
    if (!window.confirm(`Are you sure you want to delete automation "${autoName}"?`)) return;

    try {
      const res = await api.delete(`/automations/${autoId}`);
      if (res.data?.success) {
        setFeedback({ type: 'success', message: 'Automation deleted.' });
        loadAutomations();
      }
    } catch (err) {
      setFeedback({ type: 'danger', message: err.response?.data?.message || 'Failed to delete' });
    }
  };

  const handleCreated = (newAuto, startWithTour = false) => {
    setShowNewModal(false);
    const tourQuery = startWithTour ? '?tour=1' : '';
    navigate(`/automations/${newAuto.hashId || newAuto.id}/builder${tourQuery}`);
  };

  const formatRelativeDays = (dateVal) => {
    if (!dateVal) return '—';
    const diffMs = Date.now() - new Date(dateVal).getTime();
    if (Number.isNaN(diffMs)) return '—';
    const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (days <= 0) {
      const hours = Math.floor(diffMs / (1000 * 60 * 60));
      if (hours <= 0) return 'Just now';
      return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    }
    return `${days} day${days > 1 ? 's' : ''} ago`;
  };

  const filteredAutomations = automations.filter((auto) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    const keywords = (auto.triggers?.keywords || []).join(' ').toLowerCase();
    return (
      (auto.name || '').toLowerCase().includes(q) ||
      (auto.purpose || '').toLowerCase().includes(q) ||
      keywords.includes(q)
    );
  });

  const maxAutomations = stats.maxAutomations || 5;

  return (
    <div className="container-fluid py-2">
      {/* Global Feedback Alert */}
      {feedback && (
        <div className={`alert alert-${feedback.type} alert-dismissible fade show d-flex align-items-center mb-3`} role="alert">
          <i className={`bi ${feedback.type === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'} me-2 fs-5`}></i>
          <div className="flex-grow-1">{feedback.message}</div>
          <button type="button" className="btn-close" onClick={() => setFeedback(null)}></button>
        </div>
      )}

      {/* Top 4 KPI Stat Cards */}
      <div
        className="mb-3"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '14px'
        }}
      >
        <div
          className="bg-white rounded-4 border p-3 d-flex align-items-center gap-3 shadow-sm"
          style={{ borderColor: '#e2e8f0', cursor: 'pointer' }}
          onClick={() => setStatusFilter('ALL')}
        >
          <div
            className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
            style={{ width: '44px', height: '44px', backgroundColor: '#dcfce7', color: '#16a34a', fontSize: '1.2rem' }}
          >
            <i className="bi bi-robot"></i>
          </div>
          <div>
            <div className="text-secondary fw-medium" style={{ fontSize: '12.5px' }}>Total Automations</div>
            <div className="fw-bold text-dark" style={{ fontSize: '22px', lineHeight: 1.15 }}>
              {stats.totalAutomations ?? automations.length}
            </div>
          </div>
        </div>

        <div
          className="bg-white rounded-4 border p-3 d-flex align-items-center gap-3 shadow-sm"
          style={{ borderColor: '#e2e8f0', cursor: 'pointer' }}
          onClick={() => setStatusFilter('published')}
        >
          <div
            className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
            style={{ width: '44px', height: '44px', backgroundColor: '#dcfce7', color: '#16a34a', fontSize: '1.2rem' }}
          >
            <i className="bi bi-broadcast"></i>
          </div>
          <div>
            <div className="text-secondary fw-medium" style={{ fontSize: '12.5px' }}>Active (Live)</div>
            <div className="fw-bold text-dark" style={{ fontSize: '22px', lineHeight: 1.15 }}>
              {stats.publishedCount ?? 0}
            </div>
          </div>
        </div>

        <div
          className="bg-white rounded-4 border p-3 d-flex align-items-center gap-3 shadow-sm"
          style={{ borderColor: '#e2e8f0' }}
        >
          <div
            className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
            style={{ width: '44px', height: '44px', backgroundColor: '#dcfce7', color: '#16a34a', fontSize: '1.2rem' }}
          >
            <i className="bi bi-chat-dots-fill"></i>
          </div>
          <div>
            <div className="text-secondary fw-medium" style={{ fontSize: '12.5px' }}>Conversations</div>
            <div className="fw-bold text-dark" style={{ fontSize: '22px', lineHeight: 1.15 }}>
              {stats.totalConversations ?? 0}
            </div>
          </div>
        </div>

        <div
          className="bg-white rounded-4 border p-3 d-flex align-items-center gap-3 shadow-sm"
          style={{ borderColor: '#e2e8f0' }}
        >
          <div
            className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
            style={{ width: '44px', height: '44px', backgroundColor: '#dcfce7', color: '#16a34a', fontSize: '1.2rem' }}
          >
            <i className="bi bi-telephone-inbound-fill"></i>
          </div>
          <div>
            <div className="text-secondary fw-medium" style={{ fontSize: '12.5px' }}>Call Backs</div>
            <div className="fw-bold text-dark" style={{ fontSize: '22px', lineHeight: 1.15 }}>
              {stats.totalCallbacks ?? 0}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-4 border p-4 shadow-sm" style={{ borderColor: '#e2e8f0' }}>
        {/* Top Header */}
        <div className="d-flex align-items-start justify-content-between gap-3 flex-wrap pb-3 mb-3 border-bottom" style={{ borderColor: '#f1f5f9' }}>
          <div>
            <div className="d-flex align-items-center gap-2 flex-wrap mb-1">
              <h2 className="fw-bold text-dark mb-0" style={{ fontSize: '19px', letterSpacing: '-0.01em' }}>
                Automation messages
              </h2>
              <span
                className="badge rounded-pill fw-semibold"
                style={{ backgroundColor: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0', fontSize: '11.5px', padding: '4px 10px' }}
              >
                {automations.length} of {maxAutomations} used
              </span>
            </div>
            <p className="text-secondary mb-0" style={{ fontSize: '13px' }}>
              Automatic WhatsApp conversations that explain your products, answer common questions and collect call-back requests.
            </p>
          </div>

          <div className="d-flex align-items-center gap-2 flex-wrap">
            <button
              type="button"
              className="btn fw-semibold d-inline-flex align-items-center gap-2 px-3"
              style={{
                borderRadius: '8px',
                border: '1px solid #bbf7d0',
                backgroundColor: '#f0fdf4',
                color: '#15803d',
                height: '38px',
                fontSize: '13.5px'
              }}
              onClick={() => {
                setTourStepId('dash_new');
                setShowTour(true);
              }}
            >
              <i className="bi bi-compass"></i>
              <span>Automation Flow Tour</span>
            </button>
            <button
              type="button"
              className="btn fw-semibold d-inline-flex align-items-center gap-2 px-3"
              style={{
                borderRadius: '8px',
                border: '1px solid #86efac',
                backgroundColor: '#ffffff',
                color: '#16a34a',
                height: '38px',
                fontSize: '13.5px'
              }}
              onClick={() => navigate('/products')}
            >
              <i className="bi bi-bag"></i>
              <span>Product library</span>
            </button>
            <button
              type="button"
              data-tour-target="new-automation-btn"
              className="btn fw-semibold d-inline-flex align-items-center gap-2 px-3"
              style={{
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#22c55e',
                color: '#ffffff',
                height: '38px',
                fontSize: '13.5px',
                boxShadow: '0 1px 3px rgba(34, 197, 94, 0.25)'
              }}
              onClick={() => {
                setShowNewModal(true);
                if (showTour && tourStepId === 'dash_new') {
                  setTourStepId('dash_template');
                }
              }}
            >
              <i className="bi bi-plus-lg"></i>
              <span>New automation</span>
            </button>
          </div>
        </div>

        {/* How this works Box */}
        <div className="rounded-3 p-3 mb-4" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
          <div
            className="d-flex align-items-center justify-content-between"
            style={{ cursor: 'pointer' }}
            onClick={() => setShowHowItWorks(!showHowItWorks)}
          >
            <div className="d-flex align-items-center gap-2">
              <i className="bi bi-info-circle-fill text-success"></i>
              <h3 className="fw-bold text-dark mb-0" style={{ fontSize: '14px' }}>
                How this works
              </h3>
            </div>
            <button
              type="button"
              className="btn btn-sm border-0 bg-transparent text-secondary p-0"
              aria-label="Toggle How this works"
            >
              <i className={`bi ${showHowItWorks ? 'bi-dash-lg' : 'bi-plus-lg'}`}></i>
            </button>
          </div>

          {showHowItWorks && (
            <div className="mt-3">
              <div className="row g-3 mb-3">
                <div className="col-12 col-md-6 col-lg-3">
                  <div className="bg-white rounded-3 border p-3 h-100" style={{ borderColor: '#e2e8f0' }}>
                    <div className="d-flex align-items-center gap-2 mb-1">
                      <span className="badge rounded-circle d-inline-flex align-items-center justify-content-center" style={{ width: '22px', height: '22px', backgroundColor: '#dcfce7', color: '#15803d' }}>1</span>
                      <div className="fw-bold text-dark" style={{ fontSize: '13px' }}>Something starts it</div>
                    </div>
                    <div className="text-secondary" style={{ fontSize: '12px', lineHeight: 1.5 }}>
                      A customer taps a campaign button you linked to it, or sends one of its keywords (like &quot;menu&quot;).
                    </div>
                  </div>
                </div>

                <div className="col-12 col-md-6 col-lg-3">
                  <div className="bg-white rounded-3 border p-3 h-100" style={{ borderColor: '#e2e8f0' }}>
                    <div className="d-flex align-items-center gap-2 mb-1">
                      <span className="badge rounded-circle d-inline-flex align-items-center justify-content-center" style={{ width: '22px', height: '22px', backgroundColor: '#dcfce7', color: '#15803d' }}>2</span>
                      <div className="fw-bold text-dark" style={{ fontSize: '13px' }}>The bot talks</div>
                    </div>
                    <div className="text-secondary" style={{ fontSize: '12px', lineHeight: 1.5 }}>
                      It sends your steps: text, offers, pictures, product lists, buttons, menus and questions &mdash; and waits for each answer.
                    </div>
                  </div>
                </div>

                <div className="col-12 col-md-6 col-lg-3">
                  <div className="bg-white rounded-3 border p-3 h-100" style={{ borderColor: '#e2e8f0' }}>
                    <div className="d-flex align-items-center gap-2 mb-1">
                      <span className="badge rounded-circle d-inline-flex align-items-center justify-content-center" style={{ width: '22px', height: '22px', backgroundColor: '#dcfce7', color: '#15803d' }}>3</span>
                      <div className="fw-bold text-dark" style={{ fontSize: '13px' }}>Unexpected reply?</div>
                    </div>
                    <div className="text-secondary" style={{ fontSize: '12px', lineHeight: 1.5 }}>
                      If the customer types something else, they get your fallback message and are offered a call back.
                    </div>
                  </div>
                </div>

                <div className="col-12 col-md-6 col-lg-3">
                  <div className="bg-white rounded-3 border p-3 h-100" style={{ borderColor: '#e2e8f0' }}>
                    <div className="d-flex align-items-center gap-2 mb-1">
                      <span className="badge rounded-circle d-inline-flex align-items-center justify-content-center" style={{ width: '22px', height: '22px', backgroundColor: '#dcfce7', color: '#15803d' }}>4</span>
                      <div className="fw-bold text-dark" style={{ fontSize: '13px' }}>Call back = hot lead</div>
                    </div>
                    <div className="text-secondary" style={{ fontSize: '12px', lineHeight: 1.5 }}>
                      &quot;Yes, call me&quot; puts them in the Lead Manager as Callback Requested &mdash; ready for your team.
                    </div>
                  </div>
                </div>
              </div>

              <div
                className="bg-white border rounded-2 px-3 py-2 text-secondary d-flex align-items-center gap-2"
                style={{ fontSize: '12px', borderColor: '#e2e8f0' }}
              >
                <i className="bi bi-shield-check text-success flex-shrink-0"></i>
                <span>
                  Safe by design: edits stay a draft until you publish; &quot;STOP&quot; always unsubscribes; the bot never sends more than 15 messages in one conversation or keeps going after 24 hours of silence.
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Search + Status Filter Pills */}
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
          <form onSubmit={handleSearchSubmit} style={{ width: '260px', maxWidth: '100%' }}>
            <div className="position-relative">
              <i
                className="bi bi-search text-muted position-absolute"
                style={{ left: '11px', top: '50%', transform: 'translateY(-50%)', fontSize: '13px' }}
              ></i>
              <input
                type="text"
                className="form-control form-control-sm bg-white"
                style={{ paddingLeft: '32px', borderRadius: '8px', height: '38px', fontSize: '13px', borderColor: '#cbd5e1' }}
                placeholder="Search automations..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </form>

          <div className="d-flex align-items-center gap-1 flex-wrap">
            {[
              { key: 'ALL', label: 'All' },
              { key: 'published', label: 'Live (On)' },
              { key: 'draft', label: 'Draft' },
              { key: 'paused', label: 'Paused' }
            ].map((pill) => {
              const active = statusFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setStatusFilter(pill.key)}
                  className="btn btn-sm fw-semibold px-3"
                  style={{
                    borderRadius: '999px',
                    height: '34px',
                    fontSize: '12.5px',
                    backgroundColor: active ? '#dcfce7' : '#ffffff',
                    color: active ? '#15803d' : '#475569',
                    border: active ? '1px solid #86efac' : '1px solid #e2e8f0'
                  }}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Table */}
        <div className="table-responsive rounded-3 border" style={{ borderColor: '#e2e8f0' }}>
          <table className="table table-hover align-middle mb-0" style={{ fontSize: '13.5px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                <th className="fw-semibold text-secondary py-3 ps-3 border-bottom text-nowrap">Automation</th>
                <th className="fw-semibold text-secondary py-3 border-bottom text-nowrap">Status</th>
                <th className="fw-semibold text-secondary py-3 border-bottom text-nowrap">Starts with</th>
                <th className="fw-semibold text-secondary py-3 border-bottom text-nowrap">Conversations</th>
                <th className="fw-semibold text-secondary py-3 border-bottom text-nowrap">Call backs</th>
                <th className="fw-semibold text-secondary py-3 border-bottom text-nowrap">Updated</th>
                <th className="fw-semibold text-secondary py-3 pe-3 border-bottom text-end text-nowrap" style={{ width: '150px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="text-center py-5 text-muted">
                    <span className="spinner-border spinner-border-sm me-2 text-success" role="status"></span>
                    Loading automations...
                  </td>
                </tr>
              ) : filteredAutomations.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-center py-5">
                    <div className="text-muted mb-2">
                      <i className="bi bi-robot fs-1 opacity-50"></i>
                    </div>
                    <div className="fw-bold text-dark mb-1">No automations found</div>
                    <p className="text-muted small mb-3">
                      {search
                        ? 'No automations match your search. Try clearing the search box.'
                        : 'Create your first automated WhatsApp workflow to guide customers and generate leads.'}
                    </p>
                    <button
                      type="button"
                      className="btn btn-sm text-white fw-semibold px-3"
                      style={{ backgroundColor: '#22c55e', borderRadius: '8px' }}
                      onClick={() => setShowNewModal(true)}
                    >
                      <i className="bi bi-plus-lg me-1"></i> New automation
                    </button>
                  </td>
                </tr>
              ) : (
                filteredAutomations.map((auto) => {
                  const keywords = auto.triggers?.keywords || [];
                  const startsWithText =
                    auto.triggers?.buttonId || auto.triggers?.templateName
                      ? 'Campaign button'
                      : keywords.length > 0
                      ? keywords.slice(0, 2).join(', ')
                      : 'Campaign button';
                  const callbacksCount = Number(auto.total_callbacks || 0);

                  return (
                    <tr key={auto.id}>
                      <td className="py-3">
                        <div
                          className="fw-medium"
                          style={{ color: '#22c55e', cursor: 'pointer' }}
                          onClick={() => navigate(`/automations/${auto.hashId || auto.id}/builder`)}
                        >
                          {auto.name}
                        </div>
                        {auto.purpose && (
                          <div className="text-muted text-truncate" style={{ maxWidth: '460px', fontSize: '12px' }}>
                            {auto.purpose}
                          </div>
                        )}
                      </td>

                      <td className="py-3">
                        {auto.status === 'published' ? (
                          <span
                            className="badge fw-semibold px-2 py-1"
                            style={{ backgroundColor: '#22c55e', color: '#fff', borderRadius: '6px', fontSize: '11.5px' }}
                          >
                            On
                          </span>
                        ) : auto.status === 'paused' ? (
                          <span
                            className="badge fw-semibold px-2 py-1"
                            style={{ backgroundColor: '#f59e0b', color: '#fff', borderRadius: '6px', fontSize: '11.5px' }}
                          >
                            Paused
                          </span>
                        ) : (
                          <span
                            className="badge fw-semibold px-2 py-1"
                            style={{ backgroundColor: '#0ea5e9', color: '#fff', borderRadius: '6px', fontSize: '11.5px' }}
                          >
                            Draft
                          </span>
                        )}
                      </td>

                      <td className="py-3 text-dark">{startsWithText}</td>
                      <td className="py-3 text-dark">{auto.total_conversations || 0}</td>
                      <td
                        className={`py-3 ${callbacksCount > 0 ? 'fw-semibold' : 'text-dark'}`}
                        style={callbacksCount > 0 ? { color: '#ea580c' } : undefined}
                      >
                        {callbacksCount}
                      </td>
                      <td className="py-3 text-secondary">{formatRelativeDays(auto.updated_at)}</td>

                      <td className="py-3 text-end">
                        <div className="d-inline-flex align-items-center gap-3">
                          <button
                            type="button"
                            className="btn btn-sm p-1 border-0 bg-transparent text-success"
                            onClick={() => navigate(`/automations/${auto.hashId || auto.id}/builder`)}
                            title="Edit Automation"
                          >
                            <i className="bi bi-pencil"></i>
                          </button>

                          {auto.status === 'published' ? (
                            <button
                              type="button"
                              className="btn btn-sm p-1 border-0 bg-transparent"
                              style={{ color: '#d97706' }}
                              onClick={() => handleTogglePause(auto.id)}
                              title="Pause Automation"
                            >
                              <i className="bi bi-pause"></i>
                            </button>
                          ) : auto.status === 'paused' ? (
                            <button
                              type="button"
                              className="btn btn-sm p-1 border-0 bg-transparent text-success"
                              onClick={() => handleTogglePause(auto.id)}
                              title="Resume Automation"
                            >
                              <i className="bi bi-play-fill"></i>
                            </button>
                          ) : null}

                          <button
                            type="button"
                            className="btn btn-sm p-1 border-0 bg-transparent text-success"
                            onClick={() => handleDuplicate(auto.id)}
                            title="Duplicate Automation"
                          >
                            <i className="bi bi-copy"></i>
                          </button>

                          <button
                            type="button"
                            className="btn btn-sm p-1 border-0 bg-transparent text-danger"
                            onClick={() => handleDelete(auto.id, auto.name)}
                            title="Delete Automation"
                          >
                            <i className="bi bi-trash"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Automation Modal */}
      <NewAutomationModal
        isOpen={showNewModal}
        onClose={() => setShowNewModal(false)}
        onCreated={handleCreated}
        activeTourStep={showTour ? tourStepId : null}
        onTourAdvance={(nextStepId) => setTourStepId(nextStepId)}
      />

      {/* Interactive Automation Flow Tour */}
      <AutomationTourModal
        mode="dashboard"
        isOpen={showTour}
        externalStepId={tourStepId}
        onStepChange={(stepId) => {
          setTourStepId(stepId);
          if (stepId === 'dash_new') {
            setShowNewModal(false);
          } else if (stepId === 'dash_template' || stepId === 'dash_details') {
            setShowNewModal(true);
          }
        }}
        onClose={() => {
          setShowTour(false);
          setTourStepId('dash_new');
        }}
      />
    </div>
  );
}
