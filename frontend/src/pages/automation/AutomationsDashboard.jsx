import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import NewAutomationModal from './NewAutomationModal';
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

  const handleCreated = (newAuto) => {
    setShowNewModal(false);
    navigate(`/automations/${newAuto.hashId || newAuto.id}/builder`);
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

      <div className="bg-white rounded-4 border p-4 shadow-sm">
        {/* Top Header */}
        <div className="d-flex align-items-start justify-content-between gap-3 flex-wrap mb-4">
          <div>
            <h2 className="fw-bold text-dark mb-1" style={{ fontSize: '19px' }}>
              Automation messages
            </h2>
            <p className="text-muted mb-1" style={{ fontSize: '13.5px' }}>
              Automatic WhatsApp conversations that explain your products, answer common questions and collect call-back requests.
            </p>
            <div className="text-muted" style={{ fontSize: '12.5px' }}>
              {automations.length} of {maxAutomations} automations used
            </div>
          </div>

          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className="btn fw-semibold d-inline-flex align-items-center gap-2 px-3 py-2"
              style={{
                borderRadius: '8px',
                border: '1px solid #86efac',
                backgroundColor: '#ffffff',
                color: '#16a34a',
                fontSize: '13.5px'
              }}
              onClick={() => navigate('/products')}
            >
              <i className="bi bi-bag"></i>
              <span>Product library</span>
            </button>
            <button
              type="button"
              className="btn fw-semibold d-inline-flex align-items-center gap-2 px-3 py-2"
              style={{
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#22c55e',
                color: '#ffffff',
                fontSize: '13.5px'
              }}
              onClick={() => setShowNewModal(true)}
            >
              <i className="bi bi-plus-lg"></i>
              <span>New automation</span>
            </button>
          </div>
        </div>

        {/* How this works Box */}
        <div className="border rounded-3 p-3 mb-4 bg-white">
          <div
            className="d-flex align-items-center justify-content-between"
            style={{ cursor: 'pointer' }}
            onClick={() => setShowHowItWorks(!showHowItWorks)}
          >
            <h3 className="fw-bold text-dark mb-0" style={{ fontSize: '14.5px' }}>
              How this works
            </h3>
            <button
              type="button"
              className="btn btn-sm border-0 bg-transparent text-muted p-0"
              aria-label="Toggle How this works"
            >
              <i className={`bi ${showHowItWorks ? 'bi-dash-lg' : 'bi-plus-lg'}`}></i>
            </button>
          </div>

          {showHowItWorks && (
            <div className="mt-3">
              <div className="row g-3 mb-3">
                <div className="col-12 col-md-6 col-lg-3">
                  <div className="d-flex align-items-start gap-2">
                    <i className="bi bi-play-btn text-success mt-1"></i>
                    <div>
                      <div className="fw-bold text-dark mb-1" style={{ fontSize: '13px' }}>
                        1. Something starts it
                      </div>
                      <div className="text-muted" style={{ fontSize: '12px', lineHeight: 1.5 }}>
                        A customer taps a campaign button you linked to it, or sends one of its keywords (like &quot;menu&quot;).
                      </div>
                    </div>
                  </div>
                </div>

                <div className="col-12 col-md-6 col-lg-3">
                  <div className="d-flex align-items-start gap-2">
                    <i className="bi bi-chat-square-text text-success mt-1"></i>
                    <div>
                      <div className="fw-bold text-dark mb-1" style={{ fontSize: '13px' }}>
                        2. The bot talks
                      </div>
                      <div className="text-muted" style={{ fontSize: '12px', lineHeight: 1.5 }}>
                        It sends your steps: text, offers, pictures, product lists, buttons, menus and questions &mdash; and waits for each answer.
                      </div>
                    </div>
                  </div>
                </div>

                <div className="col-12 col-md-6 col-lg-3">
                  <div className="d-flex align-items-start gap-2">
                    <i className="bi bi-question-lg text-success mt-1"></i>
                    <div>
                      <div className="fw-bold text-dark mb-1" style={{ fontSize: '13px' }}>
                        3. Unexpected reply?
                      </div>
                      <div className="text-muted" style={{ fontSize: '12px', lineHeight: 1.5 }}>
                        If the customer types something else, they get your fallback message and are offered a call back.
                      </div>
                    </div>
                  </div>
                </div>

                <div className="col-12 col-md-6 col-lg-3">
                  <div className="d-flex align-items-start gap-2">
                    <i className="bi bi-telephone text-success mt-1"></i>
                    <div>
                      <div className="fw-bold text-dark mb-1" style={{ fontSize: '13px' }}>
                        4. Call back = hot lead
                      </div>
                      <div className="text-muted" style={{ fontSize: '12px', lineHeight: 1.5 }}>
                        &quot;Yes, call me&quot; puts them in the Lead Manager as Callback Requested &mdash; blinking until someone opens it.
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div
                className="border rounded-2 px-3 py-2 text-muted d-flex align-items-center gap-2"
                style={{ fontSize: '12px', backgroundColor: '#fafafa' }}
              >
                <i className="bi bi-shield-check text-success flex-shrink-0"></i>
                <span>
                  Safe by design: edits stay a draft until you publish; &quot;STOP&quot; always unsubscribes; the bot never sends more than 15 messages in one conversation or keeps going after 24 hours of silence.
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Search Bar */}
        <form onSubmit={handleSearchSubmit} className="mb-3" style={{ maxWidth: '240px' }}>
          <div className="position-relative">
            <i
              className="bi bi-search text-muted position-absolute"
              style={{ left: '11px', top: '50%', transform: 'translateY(-50%)', fontSize: '13px' }}
            ></i>
            <input
              type="text"
              className="form-control form-control-sm"
              style={{ paddingLeft: '32px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
              placeholder="Search automations"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </form>

        {/* Table */}
        <div className="table-responsive">
          <table className="table align-middle mb-0" style={{ fontSize: '13.5px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f9fafb' }}>
                <th className="fw-bold text-dark py-3 border-bottom">Automation</th>
                <th className="fw-bold text-dark py-3 border-bottom">Status</th>
                <th className="fw-bold text-dark py-3 border-bottom">Starts with</th>
                <th className="fw-bold text-dark py-3 border-bottom">Conversations</th>
                <th className="fw-bold text-dark py-3 border-bottom">Call backs</th>
                <th className="fw-bold text-dark py-3 border-bottom">Updated</th>
                <th className="fw-bold text-dark py-3 border-bottom text-end" style={{ width: '150px' }}></th>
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
      />
    </div>
  );
}
