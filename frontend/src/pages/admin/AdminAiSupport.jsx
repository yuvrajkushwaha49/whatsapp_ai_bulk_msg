import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import api from '../../services/api';
import AiwavoHeader from '../../components/AiwavoHeader';
import '../../styles/adminDashboard.css';

const SUPPORT_PROVIDER_MODELS = {
  gemini: 'gemini-3.5-flash-lite',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-latest'
};

export default function AdminAiSupport() {
  const { onToggleSidebar } = useOutletContext() || {};
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [analytics, setAnalytics] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [kbStatus, setKbStatus] = useState(null);
  const [geminiApiKeyInput, setGeminiApiKeyInput] = useState('');
  const [settings, setSettings] = useState({
    ai_chat_enabled: 'true',
    active_provider: 'gemini',
    gemini_model: 'gemini-3.5-flash-lite',
    ai_temperature: '0.3',
    ai_max_tokens: '1000',
    rate_limit_per_minute: '20',
    has_gemini_key: false,
    models: []
  });
  const [modelForm, setModelForm] = useState({
    name: '',
    provider: 'gemini',
    model: 'gemini-3.5-flash-lite',
    apiKey: '',
    enabled: true,
    isDefault: true
  });
  const [addingModel, setAddingModel] = useState(false);
  const [testingModel, setTestingModel] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [selectedConvMessages, setSelectedConvMessages] = useState([]);
  const [convModalLoading, setConvModalLoading] = useState(false);
  const [searchConv, setSearchConv] = useState('');

  useEffect(() => {
    fetchAllData();
  }, []);

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const [analyticsRes, convsRes, kbRes, settingsRes] = await Promise.all([
        api.get('/ai/admin/analytics?timeRange=30d').catch(() => ({ data: {} })),
        api.get('/ai/admin/conversations?limit=30').catch(() => ({ data: {} })),
        api.get('/ai/admin/knowledge-base/status').catch(() => ({ data: {} })),
        api.get('/ai/admin/settings').catch(() => ({ data: {} }))
      ]);

      if (analyticsRes.data?.success) setAnalytics(analyticsRes.data);
      if (convsRes.data?.success) setConversations(convsRes.data.conversations || []);
      if (kbRes.data?.success) setKbStatus(kbRes.data.status || {});
      if (settingsRes.data?.success) setSettings(settingsRes.data.settings || {});
    } catch (err) {
      console.error('Failed to load AI Admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleGlobalAi = async () => {
    const nextVal = settings.ai_chat_enabled === 'true' ? 'false' : 'true';
    try {
      await api.post('/ai/admin/settings', { ai_chat_enabled: nextVal });
      setSettings(prev => ({ ...prev, ai_chat_enabled: nextVal }));
      setStatusMessage({ type: 'success', text: `AI Support Assistant ${nextVal === 'true' ? 'enabled' : 'disabled'} globally.` });
    } catch (err) {
      setStatusMessage({ type: 'danger', text: 'Failed to update AI status.' });
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    setStatusMessage(null);
    try {
      await api.post('/ai/admin/settings', {
        ...settings,
        ...(geminiApiKeyInput.trim() ? { gemini_api_key: geminiApiKeyInput.trim() } : {})
      });
      setGeminiApiKeyInput('');
      setStatusMessage({ type: 'success', text: 'AI Support Assistant configuration & API key verified and saved.' });
      await fetchAllData();
    } catch (err) {
      setStatusMessage({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to save settings.' });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestSupportModel = async (customProfile = null) => {
    setTestingModel(true);
    setStatusMessage(null);
    try {
      const payload = customProfile
        ? { provider: customProfile.provider, model: customProfile.model }
        : {
            provider: modelForm.provider,
            model: modelForm.model,
            ...(modelForm.apiKey.trim() ? { apiKey: modelForm.apiKey.trim() } : {})
          };
      const res = await api.post('/ai/admin/settings/test', payload);
      const d = res.data?.data;
      setStatusMessage({
        type: 'success',
        text: `Support AI Key Working! ${d?.provider} (${d?.model}) responded in ${d?.latencyMs}ms.`
      });
    } catch (err) {
      setStatusMessage({
        type: 'danger',
        text: err.response?.data?.error?.message || 'Support AI connection test failed.'
      });
    } finally {
      setTestingModel(false);
    }
  };

  const handleAddSupportModel = async (e) => {
    e.preventDefault();
    setAddingModel(true);
    setStatusMessage(null);
    try {
      const res = await api.post('/ai/admin/settings/models', modelForm);
      const ver = res.data?.verification;
      setModelForm({
        name: '',
        provider: 'gemini',
        model: 'gemini-3.5-flash-lite',
        apiKey: '',
        enabled: true,
        isDefault: false
      });
      setStatusMessage({
        type: 'success',
        text: `Support AI Model Verified & Added! (${ver?.provider || modelForm.provider} / ${ver?.model || modelForm.model} · ${ver?.latencyMs ?? 0}ms)`
      });
      await fetchAllData();
    } catch (err) {
      setStatusMessage({
        type: 'danger',
        text: err.response?.data?.error?.message || 'Failed to verify & add Support AI model.'
      });
    } finally {
      setAddingModel(false);
    }
  };

  const handleToggleSupportProfile = async (profile) => {
    try {
      await api.patch(`/ai/admin/settings/models/${profile.id}`, { enabled: !profile.enabled });
      await fetchAllData();
    } catch (err) {
      setStatusMessage({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to update model profile.' });
    }
  };

  const handleSetDefaultSupportProfile = async (profile) => {
    try {
      await api.patch(`/ai/admin/settings/models/${profile.id}`, { isDefault: true });
      setStatusMessage({ type: 'success', text: `"${profile.name}" set as Primary Default Support AI Model.` });
      await fetchAllData();
    } catch (err) {
      setStatusMessage({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to set default model.' });
    }
  };

  const handleDeleteSupportProfile = async (profileId) => {
    try {
      await api.delete(`/ai/admin/settings/models/${profileId}`);
      setStatusMessage({ type: 'success', text: 'Support AI model profile removed.' });
      await fetchAllData();
    } catch (err) {
      setStatusMessage({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to remove model profile.' });
    }
  };

  const handleReindexKnowledgeBase = async () => {
    setReindexing(true);
    setStatusMessage(null);
    try {
      const res = await api.post('/ai/admin/knowledge-base/reindex');
      if (res.data?.success) {
        setStatusMessage({
          type: 'success',
          text: `Knowledge Base indexed successfully! (${res.data.indexedFiles} documents, ${res.data.totalChunks} chunks)`
        });
        const kbRes = await api.get('/ai/admin/knowledge-base/status');
        if (kbRes.data?.success) setKbStatus(kbRes.data.status);
      }
    } catch (err) {
      setStatusMessage({ type: 'danger', text: 'Failed to re-index knowledge base.' });
    } finally {
      setReindexing(false);
    }
  };

  const handleInspectConversation = async (conv) => {
    setSelectedConversation(conv);
    setConvModalLoading(true);
    try {
      const res = await api.get(`/ai/conversations/${conv.id}`);
      if (res.data?.success) {
        setSelectedConvMessages(res.data.messages || []);
      }
    } catch (err) {
      console.error('Failed to fetch conversation messages:', err);
    } finally {
      setConvModalLoading(false);
    }
  };

  const filteredConversations = conversations.filter(c => {
    if (!searchConv) return true;
    const s = searchConv.toLowerCase();
    return (
      (c.conversation_title && c.conversation_title.toLowerCase().includes(s)) ||
      (c.business_name && c.business_name.toLowerCase().includes(s)) ||
      (c.user_name && c.user_name.toLowerCase().includes(s))
    );
  });

  const summary = analytics?.summary || {};

  return (
    <div>
      <AiwavoHeader
        title="AI Support Assistant Center"
        subtitle="Monitor support conversations, knowledge base indexing, usage costs & Gemini API settings"
        onToggleSidebar={onToggleSidebar}
      />
      <div className="p-4" style={{ maxWidth: '1400px', margin: '0 auto' }}>
      {/* Top Toolbar */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4 bg-white p-3 rounded-3 border">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <span
            className="d-inline-flex align-items-center justify-content-center rounded-3"
            style={{ width: 38, height: 38, background: '#dcfce7', color: '#16a34a', fontSize: '1.15rem' }}
          >
            <i className="bi bi-robot"></i>
          </span>
          <div>
            <div className="fw-bold small text-dark">
              Support AI Key:{' '}
              {settings.has_gemini_key ? (
                <span className="text-success">
                  Connected ({settings.active_provider || 'gemini'} · {settings.gemini_model} · {settings.gemini_key_masked || 'Configured'})
                </span>
              ) : (
                <span className="text-danger">API Key Not Configured (Offline Fallback)</span>
              )}
            </div>
            <div className="text-muted" style={{ fontSize: 12 }}>
              Dedicated multi-model AI keys for AI Support Assistant (separate from AI Agent Builder)
            </div>
          </div>
        </div>

        {/* Global Chatbot Switch & Configure Key Button */}
        <div className="d-flex align-items-center gap-3">
          <button
            type="button"
            className="btn btn-sm btn-outline-success"
            onClick={() => setActiveTab('settings')}
          >
            <i className="bi bi-key me-1"></i>
            {settings.has_gemini_key ? 'Manage Support Models' : 'Add Support AI Model'}
          </button>
          <div className="d-flex align-items-center gap-2 border-start ps-3">
            <span className={`badge ${settings.ai_chat_enabled === 'true' ? 'bg-success' : 'bg-secondary'}`}>
              {settings.ai_chat_enabled === 'true' ? 'ACTIVE' : 'DISABLED'}
            </span>
            <span className="small fw-semibold text-dark">Global AI Support</span>
            <div className="form-check form-switch mb-0">
              <input
                className="form-check-input"
                type="checkbox"
                role="switch"
                checked={settings.ai_chat_enabled === 'true'}
                onChange={handleToggleGlobalAi}
                style={{ cursor: 'pointer', width: '2.4em', height: '1.2em' }}
              />
            </div>
          </div>
        </div>
      </div>

      {statusMessage && (
        <div className={`alert alert-${statusMessage.type} alert-dismissible fade show`} role="alert">
          {statusMessage.text}
          <button type="button" className="btn-close" onClick={() => setStatusMessage(null)}></button>
        </div>
      )}

      {/* Navigation Pills */}
      <div className="d-flex flex-wrap gap-2 mb-4 bg-white p-2 rounded-3 border">
        {[
          { id: 'overview', icon: 'bi-speedometer2', label: 'Overview & KPIs' },
          { id: 'conversations', icon: 'bi-chat-left-dots', label: `Conversations (${conversations.length})` },
          { id: 'knowledge', icon: 'bi-book', label: `Knowledge Base (${kbStatus?.totalDocuments || 0})` },
          { id: 'settings', icon: 'bi-gear-fill', label: 'AI & Model Settings' }
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`btn btn-sm rounded-pill px-3 fw-semibold ${activeTab === t.id ? 'btn-success' : 'btn-light text-dark'}`}
            onClick={() => setActiveTab(t.id)}
          >
            <i className={`bi ${t.icon} me-2`}></i>
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status"></div>
          <p className="text-muted mt-2">Loading AI Support Center...</p>
        </div>
      ) : (
        <>
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div>
              {/* KPI Stat Cards */}
              <div className="row g-3 mb-4">
                <div className="col-12 col-sm-6 col-lg-3">
                  <div className="card border-0 shadow-sm rounded-3 p-3 bg-white">
                    <div className="d-flex align-items-center justify-content-between mb-2">
                      <span className="text-muted small fw-semibold">Total Conversations</span>
                      <div className="rounded-circle bg-primary-subtle p-2 text-primary">
                        <i className="bi bi-chat-text fs-5"></i>
                      </div>
                    </div>
                    <h3 className="fw-bold mb-0">{summary.totalConversations || 0}</h3>
                    <span className="small text-muted mt-1">Across all client workspaces</span>
                  </div>
                </div>

                <div className="col-12 col-sm-6 col-lg-3">
                  <div className="card border-0 shadow-sm rounded-3 p-3 bg-white">
                    <div className="d-flex align-items-center justify-content-between mb-2">
                      <span className="text-muted small fw-semibold">Total AI Requests</span>
                      <div className="rounded-circle bg-success-subtle p-2 text-success">
                        <i className="bi bi-cpu fs-5"></i>
                      </div>
                    </div>
                    <h3 className="fw-bold mb-0">{summary.totalRequests || 0}</h3>
                    <span className="small text-success mt-1">
                      {summary.successfulRequests || 0} Successful · {summary.blockedRequests || 0} Guarded
                    </span>
                  </div>
                </div>

                <div className="col-12 col-sm-6 col-lg-3">
                  <div className="card border-0 shadow-sm rounded-3 p-3 bg-white">
                    <div className="d-flex align-items-center justify-content-between mb-2">
                      <span className="text-muted small fw-semibold">Estimated Cost (USD)</span>
                      <div className="rounded-circle bg-warning-subtle p-2 text-warning">
                        <i className="bi bi-currency-dollar fs-5"></i>
                      </div>
                    </div>
                    <h3 className="fw-bold mb-0">${summary.totalEstimatedCost || '0.0000'}</h3>
                    <span className="small text-muted mt-1">
                      {summary.totalTokens ? (summary.totalTokens / 1000).toFixed(1) + 'k' : '0'} Tokens Used
                    </span>
                  </div>
                </div>

                <div className="col-12 col-sm-6 col-lg-3">
                  <div className="card border-0 shadow-sm rounded-3 p-3 bg-white">
                    <div className="d-flex align-items-center justify-content-between mb-2">
                      <span className="text-muted small fw-semibold">Helpful Feedback</span>
                      <div className="rounded-circle bg-info-subtle p-2 text-info">
                        <i className="bi bi-hand-thumbs-up fs-5"></i>
                      </div>
                    </div>
                    <h3 className="fw-bold mb-0">{summary.helpfulPercentage || 100}%</h3>
                    <span className="small text-muted mt-1">Client satisfaction rating</span>
                  </div>
                </div>
              </div>

              {/* Status Overview Grid */}
              <div className="row g-4">
                <div className="col-12 col-lg-6">
                  <div className="card border-0 shadow-sm rounded-3 p-4 bg-white h-100">
                    <h5 className="fw-bold mb-3 d-flex align-items-center gap-2">
                      <i className="bi bi-shield-check text-success"></i>
                      <span>AI Service Readiness & Health</span>
                    </h5>
                    <ul className="list-group list-group-flush">
                      <li className="list-group-item px-0 d-flex justify-content-between align-items-center">
                        <span>Google Gemini Provider:</span>
                        <span className="badge bg-success-subtle text-success border border-success-subtle px-2 py-1">
                          Connected (Official SDK)
                        </span>
                      </li>
                      <li className="list-group-item px-0 d-flex justify-content-between align-items-center">
                        <span>Active AI Model:</span>
                        <code>{settings.gemini_model || 'gemini-1.5-flash'}</code>
                      </li>
                      <li className="list-group-item px-0 d-flex justify-content-between align-items-center">
                        <span>Gemini API Key:</span>
                        <span className="badge bg-primary-subtle text-primary border border-primary-subtle">
                          {settings.has_gemini_key ? 'Configured in Backend .env' : 'Fallback Synthesizer Active'}
                        </span>
                      </li>
                      <li className="list-group-item px-0 d-flex justify-content-between align-items-center">
                        <span>Knowledge Base Status:</span>
                        <span className="fw-semibold text-dark">
                          {kbStatus?.totalDocuments || 0} Documents ({kbStatus?.totalChunks || 0} Chunks)
                        </span>
                      </li>
                      <li className="list-group-item px-0 d-flex justify-content-between align-items-center">
                        <span>Avg AI Response Time:</span>
                        <span className="fw-semibold">{summary.avgResponseTimeMs || 0} ms</span>
                      </li>
                    </ul>
                  </div>
                </div>

                <div className="col-12 col-lg-6">
                  <div className="card border-0 shadow-sm rounded-3 p-4 bg-white h-100">
                    <h5 className="fw-bold mb-3 d-flex align-items-center gap-2">
                      <i className="bi bi-layers-fill text-primary"></i>
                      <span>Knowledge Base Topic Coverage</span>
                    </h5>
                    <div className="row g-2">
                      {kbStatus?.categories && kbStatus.categories.map((cat, i) => (
                        <div key={i} className="col-6">
                          <div className="p-2 border rounded-2 d-flex justify-content-between align-items-center bg-light">
                            <span className="text-capitalize small fw-semibold">{cat.category}</span>
                            <span className="badge bg-secondary">{cat.count} files</span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 text-end">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
                        onClick={handleReindexKnowledgeBase}
                        disabled={reindexing}
                      >
                        <i className={`bi bi-arrow-repeat ${reindexing ? 'spin' : ''}`}></i>
                        <span>{reindexing ? 'Re-indexing...' : 'Re-index Knowledge Base'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CONVERSATIONS */}
          {activeTab === 'conversations' && (
            <div className="card border-0 shadow-sm rounded-3 bg-white p-3">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <h5 className="fw-bold mb-0">Customer Support Conversations</h5>
                <div style={{ maxWidth: '300px' }}>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="Search by title, business, user..."
                    value={searchConv}
                    onChange={(e) => setSearchConv(e.target.value)}
                  />
                </div>
              </div>

              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>ID</th>
                      <th>Conversation Title</th>
                      <th>Business Workspace</th>
                      <th>User</th>
                      <th>Messages</th>
                      <th>Created At</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredConversations.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-center py-4 text-muted">
                          No conversations found.
                        </td>
                      </tr>
                    ) : (
                      filteredConversations.map((conv) => (
                        <tr key={conv.id}>
                          <td>#{conv.id}</td>
                          <td className="fw-semibold text-dark">{conv.conversation_title}</td>
                          <td>
                            <span className="badge bg-light text-dark border">
                              {conv.business_name || `Tenant #${conv.tenant_id}`}
                            </span>
                          </td>
                          <td>
                            <div className="small fw-semibold">{conv.user_name || 'User'}</div>
                            <div className="small text-muted">{conv.user_email}</div>
                          </td>
                          <td>
                            <span className="badge bg-secondary-subtle text-secondary">
                              {conv.message_count || 1} msgs
                            </span>
                          </td>
                          <td className="small text-muted">
                            {new Date(conv.created_at).toLocaleString()}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary d-flex align-items-center gap-1"
                              onClick={() => handleInspectConversation(conv)}
                            >
                              <i className="bi bi-eye"></i>
                              <span>Inspect</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: KNOWLEDGE BASE */}
          {activeTab === 'knowledge' && (
            <div className="card border-0 shadow-sm rounded-3 bg-white p-4">
              <div className="d-flex align-items-center justify-content-between mb-4">
                <div>
                  <h5 className="fw-bold mb-1">Grounding Knowledge Base</h5>
                  <p className="text-muted small mb-0">
                    All markdown documentation files indexed for grounded search in <code>/backend/knowledge-base/</code>.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary d-flex align-items-center gap-2"
                  onClick={handleReindexKnowledgeBase}
                  disabled={reindexing}
                >
                  <i className={`bi bi-arrow-repeat ${reindexing ? 'spin' : ''}`}></i>
                  <span>{reindexing ? 'Indexing Documents...' : 'Re-index Knowledge Base Now'}</span>
                </button>
              </div>

              <div className="row g-3">
                <div className="col-12 col-md-4">
                  <div className="p-3 bg-light rounded-3 border">
                    <span className="text-muted small">Total Document Files</span>
                    <h3 className="fw-bold mb-0">{kbStatus?.totalDocuments || 0}</h3>
                  </div>
                </div>
                <div className="col-12 col-md-4">
                  <div className="p-3 bg-light rounded-3 border">
                    <span className="text-muted small">Total Indexed Chunks</span>
                    <h3 className="fw-bold mb-0">{kbStatus?.totalChunks || 0}</h3>
                  </div>
                </div>
                <div className="col-12 col-md-4">
                  <div className="p-3 bg-light rounded-3 border">
                    <span className="text-muted small">Last Full Indexing</span>
                    <h5 className="fw-bold mb-0 text-dark">
                      {kbStatus?.lastIndexedAt ? new Date(kbStatus.lastIndexedAt).toLocaleString() : 'Never'}
                    </h5>
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <h6 className="fw-bold mb-3">Indexed Category Breakdown</h6>
                <div className="table-responsive">
                  <table className="table table-bordered align-middle">
                    <thead className="table-light">
                      <tr>
                        <th>Category</th>
                        <th>Documents</th>
                        <th>Search Engine Support</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {kbStatus?.categories && kbStatus.categories.map((c, i) => (
                        <tr key={i}>
                          <td className="fw-semibold text-capitalize">{c.category}</td>
                          <td>{c.count} files</td>
                          <td>MySQL FULLTEXT + Token Search</td>
                          <td><span className="badge bg-success">Indexed</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: SETTINGS */}
          {activeTab === 'settings' && (
            <div className="d-flex flex-column gap-4" style={{ maxWidth: '960px' }}>
              {/* Multiple AI Models & Auto Fallback (like AI Agent Builder) */}
              <div className="card border rounded-3 bg-white p-4">
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                  <div>
                    <h5 className="fw-bold mb-1">AI Support Models & API Keys (Multi-Model + Auto Fallback)</h5>
                    <p className="text-muted small mb-0">
                      Connect multiple AI models (Google Gemini, OpenAI, Anthropic) dedicated to AI Support Assistant — separate from AI Agent Builder.
                    </p>
                  </div>
                  {settings.has_gemini_key && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-success"
                      onClick={() => handleTestSupportModel({ provider: settings.active_provider || 'gemini', model: settings.gemini_model })}
                      disabled={testingModel}
                    >
                      <i className="bi bi-plug me-1"></i>
                      {testingModel ? 'Testing...' : 'Test Active Key'}
                    </button>
                  )}
                </div>

                <form onSubmit={handleAddSupportModel} className="border rounded p-3 bg-light mb-3">
                  <div className="small fw-bold mb-2">Add AI Model (Verified Live Before Saving)</div>
                  <div className="row g-2 align-items-end">
                    <div className="col-md-3">
                      <label className="form-label small mb-1">Profile Name</label>
                      <input
                        className="form-control form-control-sm"
                        placeholder="e.g. Gemini Primary"
                        value={modelForm.name}
                        onChange={(e) => setModelForm({ ...modelForm, name: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small mb-1">Provider</label>
                      <select
                        className="form-select form-select-sm"
                        value={modelForm.provider}
                        onChange={(e) => {
                          const prov = e.target.value;
                          setModelForm({
                            ...modelForm,
                            provider: prov,
                            model: SUPPORT_PROVIDER_MODELS[prov] || 'gemini-3.5-flash-lite'
                          });
                        }}
                      >
                        <option value="gemini">Google Gemini</option>
                        <option value="openai">OpenAI</option>
                        <option value="anthropic">Anthropic</option>
                      </select>
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small mb-1">Model Name</label>
                      <input
                        className="form-control form-control-sm"
                        value={modelForm.model}
                        onChange={(e) => setModelForm({ ...modelForm, model: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small mb-1">API Key (AES-256-GCM Encrypted)</label>
                      <input
                        type="password"
                        className="form-control form-control-sm"
                        placeholder="Paste API key"
                        value={modelForm.apiKey}
                        onChange={(e) => setModelForm({ ...modelForm, apiKey: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-12 d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2">
                      <div className="d-flex gap-3">
                        <label className="form-check small mb-0">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={modelForm.enabled}
                            onChange={(e) => setModelForm({ ...modelForm, enabled: e.target.checked })}
                          />
                          <span className="form-check-label">Enabled</span>
                        </label>
                        <label className="form-check small mb-0">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={modelForm.isDefault}
                            onChange={(e) => setModelForm({ ...modelForm, isDefault: e.target.checked })}
                          />
                          <span className="form-check-label">Set as Primary Default</span>
                        </label>
                      </div>
                      <div className="d-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-success"
                          onClick={() => handleTestSupportModel(null)}
                          disabled={testingModel || addingModel || !modelForm.apiKey.trim()}
                        >
                          <i className="bi bi-plug me-1"></i>
                          {testingModel ? 'Testing...' : 'Test Key'}
                        </button>
                        <button type="submit" className="btn btn-sm btn-success" disabled={addingModel || testingModel}>
                          <i className="bi bi-plus-circle me-1"></i>
                          {addingModel ? 'Verifying & Adding...' : 'Verify & Add AI Model'}
                        </button>
                      </div>
                    </div>
                  </div>
                </form>

                {(!settings.models || settings.models.length === 0) ? (
                  <div className="text-muted small text-center py-2">
                    {settings.has_gemini_key
                      ? `Legacy key (${settings.gemini_key_masked}) is currently active. Add a model profile above to manage multiple models & automatic fallbacks.`
                      : 'No AI models added yet. Add Gemini, OpenAI, or Anthropic above — primary Default model runs first, others act as automatic fallbacks.'}
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-sm align-middle mb-0">
                      <thead>
                        <tr className="small text-muted">
                          <th>Name</th>
                          <th>Provider</th>
                          <th>Model</th>
                          <th>Key</th>
                          <th>Use (ON/OFF)</th>
                          <th className="text-end">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {settings.models.map((m) => (
                          <tr key={m.id} className="small">
                            <td className="fw-semibold">
                              {m.name} {m.isDefault && <span className="badge bg-success ms-1">Default</span>}
                            </td>
                            <td className="text-capitalize">{m.provider}</td>
                            <td><code>{m.model}</code></td>
                            <td>{m.apiKeyMasked || '—'}</td>
                            <td>
                              <div className="form-check form-switch mb-0">
                                <input
                                  className="form-check-input"
                                  type="checkbox"
                                  checked={m.enabled}
                                  onChange={() => handleToggleSupportProfile(m)}
                                />
                              </div>
                            </td>
                            <td className="text-end">
                              {!m.isDefault && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-success me-1"
                                  onClick={() => handleSetDefaultSupportProfile(m)}
                                >
                                  Set Default
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={() => handleDeleteSupportProfile(m.id)}
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Support Assistant Tuning & Rate Limits */}
              <div className="card border rounded-3 bg-white p-4">
                <div className="mb-3">
                  <h5 className="fw-bold mb-1">Support Assistant Tuning & Limits</h5>
                  <p className="text-muted small mb-0">
                    Configure response temperature, max output tokens, rate limits, or legacy Gemini fallback key.
                  </p>
                </div>

                <form onSubmit={handleSaveSettings}>
                  <div className="mb-3">
                    <label className="form-label fw-semibold small">
                      Legacy Single Gemini Fallback Key (Optional — Encrypted at Rest)
                    </label>
                    <input
                      type="password"
                      className="form-control"
                      placeholder={
                        settings.has_gemini_key
                          ? `Current active key: ${settings.gemini_key_masked || 'Configured'} (leave blank to keep unchanged)`
                          : 'Paste dedicated Gemini API key (AIza...)'
                      }
                      value={geminiApiKeyInput}
                      onChange={(e) => setGeminiApiKeyInput(e.target.value)}
                    />
                  </div>

                  <div className="row g-3 mb-3">
                    <div className="col-12 col-md-4">
                      <label className="form-label fw-semibold small">Creativity Temperature (0.0 to 1.0)</label>
                      <input
                        type="number"
                        step="0.05"
                        min="0.0"
                        max="1.0"
                        className="form-control"
                        value={settings.ai_temperature || '0.3'}
                        onChange={(e) => setSettings({ ...settings, ai_temperature: e.target.value })}
                      />
                    </div>

                    <div className="col-12 col-md-4">
                      <label className="form-label fw-semibold small">Max Output Tokens</label>
                      <input
                        type="number"
                        className="form-control"
                        value={settings.ai_max_tokens || '1000'}
                        onChange={(e) => setSettings({ ...settings, ai_max_tokens: e.target.value })}
                      />
                    </div>

                    <div className="col-12 col-md-4">
                      <label className="form-label fw-semibold small">Rate Limit (Req/min/user)</label>
                      <input
                        type="number"
                        className="form-control"
                        value={settings.rate_limit_per_minute || '20'}
                        onChange={(e) => setSettings({ ...settings, rate_limit_per_minute: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="d-flex align-items-center gap-2">
                    <button type="submit" className="btn btn-success" disabled={savingSettings}>
                      {savingSettings ? 'Saving...' : 'Save Tuning & Limits'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </>
      )}

      {/* Inspect Conversation Modal */}
      {selectedConversation && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-lg modal-dialog-scrollable">
            <div className="modal-content">
              <div className="modal-header">
                <div>
                  <h5 className="modal-title fw-bold">Conversation #{selectedConversation.id}</h5>
                  <span className="small text-muted">
                    {selectedConversation.business_name} ({selectedConversation.user_email})
                  </span>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setSelectedConversation(null)}
                ></button>
              </div>
              <div className="modal-body bg-light">
                {convModalLoading ? (
                  <div className="text-center py-4">
                    <div className="spinner-border text-primary" role="status"></div>
                  </div>
                ) : selectedConvMessages.length === 0 ? (
                  <p className="text-muted text-center py-4">No messages recorded in this conversation.</p>
                ) : (
                  selectedConvMessages.map((msg, i) => (
                    <div
                      key={i}
                      className={`d-flex mb-3 ${msg.role === 'user' ? 'justify-content-end' : 'justify-content-start'}`}
                    >
                      <div
                        className={`p-3 rounded-3 shadow-sm ${msg.role === 'user' ? 'bg-primary text-white' : 'bg-white text-dark'}`}
                        style={{ maxWidth: '80%' }}
                      >
                        <div className="small fw-bold opacity-75 mb-1">
                          {msg.role === 'user' ? 'User' : 'AI Support Assistant'} · {new Date(msg.createdAt).toLocaleTimeString()}
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSelectedConversation(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
