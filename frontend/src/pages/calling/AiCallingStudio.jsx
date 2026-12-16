import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { getSocket, initSocket } from '../../services/socket';

const TABS = [
  { key: 'dashboard', path: '/calling', label: 'Dashboard', icon: 'bi-speedometer2' },
  { key: 'agents', path: '/calling/agents', label: 'AI Agents', icon: 'bi-headset' },
  { key: 'voices', path: '/calling/voices', label: 'Voice Library', icon: 'bi-soundwave' },
  { key: 'campaigns', path: '/calling/campaigns', label: 'Campaigns', icon: 'bi-megaphone' },
  { key: 'calls', path: '/calling/calls', label: 'Calls & Transcripts', icon: 'bi-telephone-inbound' },
  { key: 'usage', path: '/calling/usage', label: 'Analytics & Usage', icon: 'bi-bar-chart-line' },
  { key: 'settings', path: '/calling/settings', label: 'Provider Settings', icon: 'bi-sliders' }
];

const EMPTY_AGENT = {
  name: '',
  description: '',
  purpose: '',
  industry: 'sales',
  status: 'active',
  assigned_phone_number: '',
  voice_provider: 'elevenlabs',
  voice_id: '21m00Tcm4TlvDq8ikWAM',
  voice_name: 'Rachel',
  voice_settings: { stability: 0.5, similarity: 0.75, speed: 1.0 },
  language_mode: 'auto',
  supported_languages: ['en', 'hi', 'hinglish'],
  llm_provider: 'gemini',
  llm_model: 'gemini-2.5-flash',
  temperature: 0.4,
  max_tokens: 300,
  personality: 'sales',
  system_instructions: '',
  greeting_text: 'Hello! Thank you for calling. How can I help you today?',
  max_duration_sec: 600,
  silence_timeout_sec: 12,
  barge_in_enabled: true
};

export default function AiCallingStudio({ initialTab = 'dashboard' }) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState(initialTab);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState(null);

  const [analytics, setAnalytics] = useState({});
  const [agents, setAgents] = useState([]);
  const [voices, setVoices] = useState([]);
  const [calls, setCalls] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [usageLogs, setUsageLogs] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [settings, setSettings] = useState({});

  // Single Quick Call Form
  const [quickCall, setQuickCall] = useState({ agentId: '', toNumber: '', contactName: '' });

  // Agent Builder Modal
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [editingAgentId, setEditingAgentId] = useState(null);
  const [agentForm, setAgentForm] = useState(EMPTY_AGENT);
  const [agentKbList, setAgentKbList] = useState([]);
  const [kbForm, setKbForm] = useState({ title: '', sourceType: 'faq', content: '' });

  // Campaign Modal
  const [campModalOpen, setCampModalOpen] = useState(false);
  const [campForm, setCampForm] = useState({ name: '', description: '', agentId: '', contactIds: [] });

  // Call Detail Modal
  const [callDetail, setCallDetail] = useState(null);

  // Voice Preview
  const [previewText, setPreviewText] = useState('Namaste! Welcome to our company. How can I help you today?');
  const [previewAudioUrl, setPreviewAudioUrl] = useState(null);

  // Settings Form
  const [settingsForm, setSettingsForm] = useState({
    exotelAccountSid: '',
    exotelApiKey: '',
    exotelApiToken: '',
    exotelSubdomain: 'api.exotel.com',
    exotelCallerId: '',
    exotelAppId: '',
    exotelWebhookSecret: '',
    elevenlabsApiKey: '',
    defaultLlmProvider: 'gemini',
    defaultLlmModel: 'gemini-2.5-flash',
    maxConcurrentCalls: 5
  });

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const showAlert = (type, text) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 6000);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [anRes, agRes, callsRes, campRes, cfgRes, ctsRes] = await Promise.allSettled([
        api.get('/calling/analytics'),
        api.get('/calling/agents'),
        api.get('/calling/calls?limit=50'),
        api.get('/calling/campaigns'),
        api.get('/calling/settings'),
        api.get('/contacts?limit=100')
      ]);

      if (anRes.status === 'fulfilled') setAnalytics(anRes.value.data?.data || {});
      if (agRes.status === 'fulfilled') {
        const list = agRes.value.data?.data || [];
        setAgents(list);
        if (list.length > 0 && !quickCall.agentId) {
          setQuickCall((q) => ({ ...q, agentId: String(list[0].id) }));
        }
      }
      if (callsRes.status === 'fulfilled') setCalls(callsRes.value.data?.data || []);
      if (campRes.status === 'fulfilled') setCampaigns(campRes.value.data?.data || []);
      if (cfgRes.status === 'fulfilled') {
        const d = cfgRes.value.data?.data || {};
        setSettings(d);
        setSettingsForm((prev) => ({
          ...prev,
          exotelAccountSid: d.exotelAccountSid || '',
          exotelSubdomain: d.exotelSubdomain || 'api.exotel.com',
          exotelCallerId: d.exotelCallerId || '',
          exotelAppId: d.exotelAppId || '',
          defaultLlmProvider: d.defaultLlmProvider || 'gemini',
          defaultLlmModel: d.defaultLlmModel || 'gemini-2.5-flash',
          maxConcurrentCalls: d.maxConcurrentCalls || 5
        }));
      }
      if (ctsRes.status === 'fulfilled') {
        setContacts(ctsRes.value.data?.data?.contacts || ctsRes.value.data?.data || []);
      }
    } catch (err) {
      showAlert('danger', err.message || 'Failed to load AI Calling data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    const socket = getSocket() || initSocket();
    if (socket) {
      const onCallUpdate = () => loadAll();
      socket.on('calling:call_updated', onCallUpdate);
      return () => socket.off('calling:call_updated', onCallUpdate);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'voices' || agentModalOpen) {
      api.get('/calling/voices').then((r) => setVoices(r.data?.data?.voices || [])).catch(() => {});
    }
    if (activeTab === 'usage') {
      api.get('/calling/usage').then((r) => setUsageLogs(r.data?.data || [])).catch(() => {});
    }
  }, [activeTab, agentModalOpen]);

  const handleQuickOutboundCall = async (e) => {
    e.preventDefault();
    if (!quickCall.agentId || !quickCall.toNumber.trim()) return;
    try {
      await api.post('/calling/outbound/single', {
        agentId: Number(quickCall.agentId),
        toNumber: quickCall.toNumber.trim(),
        contactName: quickCall.contactName.trim() || null
      });
      showAlert('success', 'Outbound AI call initiated!');
      setQuickCall((q) => ({ ...q, toNumber: '', contactName: '' }));
      loadAll();
    } catch (err) {
      showAlert('danger', err.response?.data?.error?.message || err.response?.data?.message || 'Failed to initiate call.');
    }
  };

  const openAgentModal = async (agent = null) => {
    if (agent) {
      setEditingAgentId(agent.id);
      setAgentForm({
        ...EMPTY_AGENT,
        ...agent,
        voice_settings: agent.voice_settings || EMPTY_AGENT.voice_settings,
        supported_languages: agent.supported_languages || EMPTY_AGENT.supported_languages
      });
      api.get(`/calling/agents/${agent.id}/knowledge`).then((r) => setAgentKbList(r.data?.data || [])).catch(() => setAgentKbList([]));
    } else {
      setEditingAgentId(null);
      setAgentForm(EMPTY_AGENT);
      setAgentKbList([]);
    }
    setAgentModalOpen(true);
  };

  const handleSaveAgent = async (e) => {
    e.preventDefault();
    try {
      if (editingAgentId) {
        await api.put(`/calling/agents/${editingAgentId}`, agentForm);
        showAlert('success', 'AI Calling Agent updated!');
      } else {
        await api.post('/calling/agents', agentForm);
        showAlert('success', 'AI Calling Agent created!');
      }
      setAgentModalOpen(false);
      loadAll();
    } catch (err) {
      showAlert('danger', err.response?.data?.error?.message || err.response?.data?.message || 'Failed to save agent.');
    }
  };

  const handleAddKb = async () => {
    if (!editingAgentId || !kbForm.content.trim()) return;
    try {
      await api.post(`/calling/agents/${editingAgentId}/knowledge`, kbForm);
      setKbForm({ title: '', sourceType: 'faq', content: '' });
      const r = await api.get(`/calling/agents/${editingAgentId}/knowledge`);
      setAgentKbList(r.data?.data || []);
    } catch (err) {
      showAlert('danger', err.response?.data?.error?.message || 'Failed to add knowledge.');
    }
  };

  const handlePreviewVoice = async (voiceId) => {
    try {
      const resp = await api.post('/calling/voices/preview', { voiceId, text: previewText }, { responseType: 'blob' });
      const url = URL.createObjectURL(resp.data);
      setPreviewAudioUrl(url);
      new Audio(url).play().catch(() => {});
    } catch (err) {
      showAlert('danger', err.response?.data?.error?.message || 'Configure ElevenLabs API key in Provider Settings to preview voices.');
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      await api.put('/calling/settings', settingsForm);
      showAlert('success', 'Exotel & ElevenLabs settings saved securely (encrypted at rest).');
      loadAll();
    } catch (err) {
      showAlert('danger', err.response?.data?.error?.message || 'Failed to save settings.');
    }
  };

  const handleCreateCampaign = async (e) => {
    e.preventDefault();
    try {
      await api.post('/calling/campaigns', campForm);
      showAlert('success', 'Outbound calling campaign created!');
      setCampModalOpen(false);
      setCampForm({ name: '', description: '', agentId: '', contactIds: [] });
      loadAll();
    } catch (err) {
      showAlert('danger', err.response?.data?.error?.message || 'Failed to create campaign.');
    }
  };

  const openCallDetailModal = async (callId) => {
    try {
      const res = await api.get(`/calling/calls/${callId}`);
      setCallDetail(res.data?.data || null);
    } catch (err) {
      showAlert('danger', 'Could not load call details.');
    }
  };

  return (
    <div className="container-fluid py-3" style={{ maxWidth: 1400 }}>
      {banner && (
        <div className={`alert alert-${banner.type} d-flex justify-content-between align-items-center`} role="alert">
          <span>{banner.text}</span>
          <button type="button" className="btn-close" onClick={() => setBanner(null)}></button>
        </div>
      )}

      {/* Header */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h4 className="fw-bold mb-0">AI Calling Studio</h4>
          <div className="text-muted small">
            Exotel Telephony + ElevenLabs Voice (Hindi, English, Hinglish) + Unified CRM Sync
          </div>
        </div>
        <button
          type="button"
          className="btn text-white fw-semibold btn-sm px-3"
          style={{ background: 'linear-gradient(90deg, #064e3b 0%, #065f46 100%)', borderRadius: 8 }}
          onClick={() => openAgentModal(null)}
        >
          <i className="bi bi-plus-lg me-1"></i> Create AI Call Agent
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="bg-white border rounded-3 p-2 mb-3 d-flex flex-wrap gap-2 shadow-sm">
        {TABS.map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setActiveTab(t.key);
                navigate(t.path);
              }}
              className="btn btn-sm fw-semibold d-inline-flex align-items-center gap-2"
              style={
                active
                  ? { background: 'linear-gradient(90deg, #064e3b 0%, #065f46 100%)', color: '#fff', borderRadius: 8 }
                  : { background: 'transparent', color: '#475569', borderRadius: 8 }
              }
            >
              <i className={`bi ${t.icon}`}></i>
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB: DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div>
          <div className="row g-3 mb-3">
            {[
              { label: 'Total Calls', val: analytics.totalCalls || 0, icon: 'bi-telephone', bg: '#ecfdf5', color: '#065f46' },
              { label: 'Live Calls', val: analytics.liveCalls || 0, icon: 'bi-broadcast', bg: '#eff6ff', color: '#2563eb' },
              { label: 'Completed', val: analytics.completedCalls || 0, icon: 'bi-check-circle', bg: '#f0fdf4', color: '#16a34a' },
              { label: 'Avg Duration', val: `${analytics.avgDurationSec || 0}s`, icon: 'bi-clock', bg: '#fffbeb', color: '#d97706' }
            ].map((k) => (
              <div key={k.label} className="col-6 col-md-3">
                <div className="bg-white border rounded-3 p-3 d-flex align-items-center gap-3 shadow-sm">
                  <div className="rounded-3 d-flex align-items-center justify-content-center" style={{ width: 42, height: 42, background: k.bg, color: k.color }}>
                    <i className={`bi ${k.icon} fs-5`}></i>
                  </div>
                  <div>
                    <div className="text-muted small">{k.label}</div>
                    <div className="fw-bold fs-5">{k.val}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="row g-3">
            <div className="col-lg-5">
              <div className="bg-white border rounded-3 p-3 shadow-sm">
                <h6 className="fw-bold mb-2"><i className="bi bi-telephone-outbound me-2 text-success"></i>Launch Outbound AI Call</h6>
                <form onSubmit={handleQuickOutboundCall} className="d-flex flex-column gap-2">
                  <select
                    className="form-select form-select-sm"
                    value={quickCall.agentId}
                    onChange={(e) => setQuickCall({ ...quickCall, agentId: e.target.value })}
                    required
                  >
                    <option value="">Select AI Calling Agent...</option>
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({a.language_mode})</option>
                    ))}
                  </select>
                  <input
                    className="form-control form-control-sm"
                    placeholder="Customer Phone (e.g. +919876543210)"
                    value={quickCall.toNumber}
                    onChange={(e) => setQuickCall({ ...quickCall, toNumber: e.target.value })}
                    required
                  />
                  <input
                    className="form-control form-control-sm"
                    placeholder="Customer Name (optional)"
                    value={quickCall.contactName}
                    onChange={(e) => setQuickCall({ ...quickCall, contactName: e.target.value })}
                  />
                  <button
                    type="submit"
                    className="btn btn-sm text-white fw-semibold"
                    style={{ background: 'linear-gradient(90deg, #064e3b 0%, #065f46 100%)' }}
                  >
                    <i className="bi bi-telephone-fill me-1"></i> Start AI Call
                  </button>
                </form>
              </div>
            </div>

            <div className="col-lg-7">
              <div className="bg-white border rounded-3 p-3 shadow-sm">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <h6 className="fw-bold mb-0">Recent Calls</h6>
                  <button type="button" className="btn btn-link btn-sm p-0 text-success" onClick={() => setActiveTab('calls')}>View All →</button>
                </div>
                {calls.length === 0 ? (
                  <div className="text-muted small py-3 text-center">No AI calls yet. Configure Exotel in Provider Settings or create an Agent.</div>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-sm align-middle mb-0 small">
                      <thead><tr><th>Contact</th><th>Direction</th><th>Agent</th><th>Status</th><th>Duration</th></tr></thead>
                      <tbody>
                        {calls.slice(0, 5).map((c) => (
                          <tr key={c.id} style={{ cursor: 'pointer' }} onClick={() => openCallDetailModal(c.id)}>
                            <td>{c.contact_name || c.to_number}</td>
                            <td><span className="badge bg-light text-dark border">{c.direction}</span></td>
                            <td>{c.agent_name || '-'}</td>
                            <td><span className="badge bg-success-subtle text-success">{c.status}</span></td>
                            <td>{c.duration_sec || 0}s</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: AI AGENTS */}
      {activeTab === 'agents' && (
        <div className="row g-3">
          {agents.length === 0 ? (
            <div className="col-12">
              <div className="bg-white border rounded-3 p-4 text-center text-muted">
                No AI Calling Agents created yet. Click <strong>Create AI Call Agent</strong> to build your first voice agent.
              </div>
            </div>
          ) : (
            agents.map((ag) => (
              <div key={ag.id} className="col-md-4">
                <div className="bg-white border rounded-3 p-3 h-100 d-flex flex-column justify-content-between shadow-sm">
                  <div>
                    <div className="d-flex justify-content-between align-items-start mb-2">
                      <h6 className="fw-bold mb-0">{ag.name}</h6>
                      <span className={`badge ${ag.status === 'active' ? 'bg-success' : 'bg-secondary'}`}>{ag.status}</span>
                    </div>
                    <div className="small text-muted mb-2">{ag.description || ag.purpose || 'AI Voice Calling Agent'}</div>
                    <div className="small">
                      <div><strong>Voice:</strong> {ag.voice_name || ag.voice_id}</div>
                      <div><strong>Language:</strong> {ag.language_mode} · <strong>LLM:</strong> {ag.llm_provider}</div>
                      <div><strong>Number:</strong> {ag.assigned_phone_number || 'Default Exotel Caller ID'}</div>
                    </div>
                  </div>
                  <div className="d-flex justify-content-end gap-2 mt-3 pt-2 border-top">
                    <button type="button" className="btn btn-sm btn-outline-success" onClick={() => openAgentModal(ag)}>Configure</button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={async () => {
                        if (!window.confirm(`Delete "${ag.name}"?`)) return;
                        await api.delete(`/calling/agents/${ag.id}`);
                        loadAll();
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: VOICE LIBRARY */}
      {activeTab === 'voices' && (
        <div className="bg-white border rounded-3 p-3 shadow-sm">
          <div className="row g-2 align-items-center mb-3">
            <div className="col-md-8">
              <label className="form-label small fw-semibold mb-1">Preview Sample Script (English / Hindi / Hinglish)</label>
              <input className="form-control form-control-sm" value={previewText} onChange={(e) => setPreviewText(e.target.value)} />
            </div>
            {previewAudioUrl && (
              <div className="col-md-4">
                <audio controls src={previewAudioUrl} className="w-100 mt-3" style={{ height: 34 }} />
              </div>
            )}
          </div>
          <div className="row g-2">
            {voices.map((v) => (
              <div key={v.voice_id} className="col-md-4">
                <div className="border rounded-3 p-2.5 d-flex justify-content-between align-items-center">
                  <div>
                    <div className="fw-semibold small">{v.name}</div>
                    <div className="text-muted" style={{ fontSize: 11 }}>{v.category} · {v.voice_id}</div>
                  </div>
                  <button type="button" className="btn btn-sm btn-outline-success" onClick={() => handlePreviewVoice(v.voice_id)}>
                    <i className="bi bi-play-fill"></i> Preview
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: CAMPAIGNS */}
      {activeTab === 'campaigns' && (
        <div className="bg-white border rounded-3 p-3 shadow-sm">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h6 className="fw-bold mb-0">Outbound Calling Campaigns</h6>
            <button type="button" className="btn btn-sm text-white" style={{ background: '#065f46' }} onClick={() => setCampModalOpen(true)}>
              + New Call Campaign
            </button>
          </div>
          {campaigns.length === 0 ? (
            <div className="text-muted small py-3 text-center">No outbound campaigns yet. Create one using your existing CRM contacts.</div>
          ) : (
            <table className="table table-sm align-middle small">
              <thead><tr><th>Campaign</th><th>Agent</th><th>Contacts</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {campaigns.map((cp) => (
                  <tr key={cp.id}>
                    <td className="fw-semibold">{cp.name}</td>
                    <td>{cp.agent_name}</td>
                    <td>{cp.total_contacts}</td>
                    <td><span className="badge bg-info-subtle text-info">{cp.status}</span></td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn-success"
                        onClick={async () => {
                          await api.post(`/calling/campaigns/${cp.id}/start`);
                          showAlert('success', 'Campaign launched!');
                          loadAll();
                        }}
                      >
                        Start Calls
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* TAB: CALLS & TRANSCRIPTS */}
      {activeTab === 'calls' && (
        <div className="bg-white border rounded-3 p-3 shadow-sm">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h6 className="fw-bold mb-0">Call History, Live Calls & Transcripts</h6>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={loadAll}>Refresh</button>
          </div>
          <div className="table-responsive">
            <table className="table table-sm align-middle small">
              <thead><tr><th>ID</th><th>Contact / Number</th><th>Direction</th><th>Agent</th><th>Language</th><th>Status</th><th>Duration</th><th>Actions</th></tr></thead>
              <tbody>
                {calls.map((c) => (
                  <tr key={c.id}>
                    <td>#{c.id}</td>
                    <td>
                      <div className="fw-semibold">{c.contact_name || c.to_number}</div>
                      <div className="text-muted" style={{ fontSize: 11 }}>{c.direction === 'inbound' ? c.from_number : c.to_number}</div>
                    </td>
                    <td>{c.direction}</td>
                    <td>{c.agent_name}</td>
                    <td>{c.detected_language || '-'}</td>
                    <td><span className="badge bg-success-subtle text-success">{c.status}</span></td>
                    <td>{c.duration_sec || 0}s</td>
                    <td className="d-flex gap-1">
                      <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => openCallDetailModal(c.id)}>Transcript</button>
                      {['initiated', 'ringing', 'in_progress'].includes(c.status) && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={async () => {
                            await api.post(`/calling/calls/${c.id}/hangup`);
                            loadAll();
                          }}
                        >
                          Hangup
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: ANALYTICS & USAGE */}
      {activeTab === 'usage' && (
        <div className="bg-white border rounded-3 p-3 shadow-sm">
          <h6 className="fw-bold mb-3">Calling Analytics & Usage Logs</h6>
          <div className="row g-3 mb-3">
            <div className="col-md-4"><div className="border rounded p-2.5"><div className="small text-muted">Total Talk Minutes</div><div className="fw-bold fs-5">{analytics.totalMinutes || 0} min</div></div></div>
            <div className="col-md-4"><div className="border rounded p-2.5"><div className="small text-muted">TTS Characters</div><div className="fw-bold fs-5">{analytics.totalTtsChars || 0}</div></div></div>
            <div className="col-md-4"><div className="border rounded p-2.5"><div className="small text-muted">Estimated AI Voice Cost</div><div className="fw-bold fs-5">${analytics.totalUsageCostUsd || 0}</div></div></div>
          </div>
          <table className="table table-sm small">
            <thead><tr><th>Call</th><th>Agent</th><th>Duration</th><th>TTS Chars</th><th>LLM Tokens</th><th>Est. Cost</th></tr></thead>
            <tbody>
              {usageLogs.map((u) => (
                <tr key={u.id}>
                  <td>#{u.call_id}</td><td>{u.agent_name}</td><td>{u.duration_sec}s</td><td>{u.tts_characters}</td><td>{(u.llm_input_tokens || 0) + (u.llm_output_tokens || 0)}</td><td>${u.estimated_cost_usd}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB: PROVIDER SETTINGS */}
      {activeTab === 'settings' && (
        <div className="bg-white border rounded-3 p-3 shadow-sm">
          <h6 className="fw-bold mb-1">Exotel & ElevenLabs Provider Settings</h6>
          <p className="small text-muted mb-3">Credentials are encrypted with AES-256-GCM before storing in MySQL.</p>
          <form onSubmit={handleSaveSettings} className="row g-3">
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Exotel Account SID</label>
              <input className="form-control form-control-sm" value={settingsForm.exotelAccountSid} onChange={(e) => setSettingsForm({ ...settingsForm, exotelAccountSid: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Exotel API Key {settings.hasExotelApiKey && <span className="text-success">(Configured)</span>}</label>
              <input type="password" className="form-control form-control-sm" placeholder="Leave blank to keep existing" value={settingsForm.exotelApiKey} onChange={(e) => setSettingsForm({ ...settingsForm, exotelApiKey: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Exotel API Token {settings.hasExotelApiToken && <span className="text-success">(Configured)</span>}</label>
              <input type="password" className="form-control form-control-sm" placeholder="Leave blank to keep existing" value={settingsForm.exotelApiToken} onChange={(e) => setSettingsForm({ ...settingsForm, exotelApiToken: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Exotel Caller ID (Virtual Number)</label>
              <input className="form-control form-control-sm" value={settingsForm.exotelCallerId} onChange={(e) => setSettingsForm({ ...settingsForm, exotelCallerId: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Exotel App ID (Voicebot Flow)</label>
              <input className="form-control form-control-sm" value={settingsForm.exotelAppId} onChange={(e) => setSettingsForm({ ...settingsForm, exotelAppId: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">ElevenLabs API Key {settings.hasElevenlabsApiKey && <span className="text-success">(Configured)</span>}</label>
              <input type="password" className="form-control form-control-sm" placeholder="Leave blank to keep existing" value={settingsForm.elevenlabsApiKey} onChange={(e) => setSettingsForm({ ...settingsForm, elevenlabsApiKey: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Default LLM Provider</label>
              <select className="form-select form-select-sm" value={settingsForm.defaultLlmProvider} onChange={(e) => setSettingsForm({ ...settingsForm, defaultLlmProvider: e.target.value })}>
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI GPT</option>
              </select>
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Max Concurrent Calls</label>
              <input type="number" min={1} max={50} className="form-control form-control-sm" value={settingsForm.maxConcurrentCalls} onChange={(e) => setSettingsForm({ ...settingsForm, maxConcurrentCalls: Number(e.target.value) })} />
            </div>
            <div className="col-12">
              <button type="submit" className="btn btn-sm text-white fw-semibold px-4" style={{ background: 'linear-gradient(90deg, #064e3b 0%, #065f46 100%)' }}>
                Save Provider Settings
              </button>
            </div>
          </form>

          <div className="mt-4 pt-3 border-top small">
            <div className="fw-bold mb-2">Exotel Webhook &amp; Media Stream Endpoints</div>
            <div><strong>Inbound Webhook:</strong> <code>{settings.webhookInboundUrl}</code></div>
            <div><strong>Status Callback:</strong> <code>{settings.webhookStatusUrl}</code></div>
            <div><strong>Bidirectional Media WSS:</strong> <code>{settings.websocketStreamUrl}</code></div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT CALL AGENT */}
      {agentModalOpen && (
        <div className="modal show d-block" style={{ background: 'rgba(15,23,42,0.55)', zIndex: 1055 }}>
          <div className="modal-dialog modal-lg modal-dialog-scrollable">
            <div className="modal-content">
              <div className="modal-header">
                <h6 className="modal-title fw-bold">{editingAgentId ? 'Configure AI Calling Agent' : 'Create AI Calling Agent'}</h6>
                <button type="button" className="btn-close" onClick={() => setAgentModalOpen(false)}></button>
              </div>
              <form onSubmit={handleSaveAgent}>
                <div className="modal-body row g-2.5 small">
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Agent Name *</label>
                    <input className="form-control form-control-sm" required value={agentForm.name} onChange={(e) => setAgentForm({ ...agentForm, name: e.target.value })} />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label fw-semibold">Language Mode</label>
                    <select className="form-select form-select-sm" value={agentForm.language_mode} onChange={(e) => setAgentForm({ ...agentForm, language_mode: e.target.value })}>
                      <option value="auto">Auto Detect (EN / HI / Hinglish)</option>
                      <option value="en">English</option>
                      <option value="hi">Hindi</option>
                      <option value="hinglish">Hinglish</option>
                    </select>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label fw-semibold">Personality</label>
                    <select className="form-select form-select-sm" value={agentForm.personality} onChange={(e) => setAgentForm({ ...agentForm, personality: e.target.value })}>
                      <option value="sales">Sales-oriented</option>
                      <option value="support">Support-oriented</option>
                      <option value="professional">Professional</option>
                      <option value="friendly">Friendly</option>
                      <option value="custom">Custom</option>
                    </select>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">ElevenLabs Voice</label>
                    <select
                      className="form-select form-select-sm"
                      value={agentForm.voice_id}
                      onChange={(e) => {
                        const v = voices.find((x) => x.voice_id === e.target.value);
                        setAgentForm({ ...agentForm, voice_id: e.target.value, voice_name: v?.name || e.target.value });
                      }}
                    >
                      {voices.map((v) => (
                        <option key={v.voice_id} value={v.voice_id}>{v.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label fw-semibold">LLM Provider</label>
                    <select className="form-select form-select-sm" value={agentForm.llm_provider} onChange={(e) => setAgentForm({ ...agentForm, llm_provider: e.target.value })}>
                      <option value="gemini">Google Gemini</option>
                      <option value="openai">OpenAI GPT</option>
                    </select>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label fw-semibold">Exotel Number</label>
                    <input className="form-control form-control-sm" placeholder="+91..." value={agentForm.assigned_phone_number} onChange={(e) => setAgentForm({ ...agentForm, assigned_phone_number: e.target.value })} />
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-semibold">Initial Greeting</label>
                    <input className="form-control form-control-sm" value={agentForm.greeting_text} onChange={(e) => setAgentForm({ ...agentForm, greeting_text: e.target.value })} />
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-semibold">System Instructions</label>
                    <textarea rows={3} className="form-control form-control-sm" value={agentForm.system_instructions} onChange={(e) => setAgentForm({ ...agentForm, system_instructions: e.target.value })} />
                  </div>

                  {editingAgentId && (
                    <div className="col-12 border-top pt-2 mt-2">
                      <div className="fw-bold mb-1">Agent Knowledge Base ({agentKbList.length})</div>
                      <div className="d-flex gap-2 mb-2">
                        <input className="form-control form-control-sm" placeholder="Title (e.g. Pricing FAQ)" value={kbForm.title} onChange={(e) => setKbForm({ ...kbForm, title: e.target.value })} />
                        <input className="form-control form-control-sm" placeholder="Knowledge content..." value={kbForm.content} onChange={(e) => setKbForm({ ...kbForm, content: e.target.value })} />
                        <button type="button" className="btn btn-sm btn-outline-success text-nowrap" onClick={handleAddKb}>+ Add</button>
                      </div>
                      {agentKbList.map((k) => (
                        <div key={k.id} className="d-flex justify-content-between border rounded px-2 py-1 mb-1">
                          <span><strong>{k.title}</strong> ({k.source_type})</span>
                          <button
                            type="button"
                            className="btn btn-link btn-sm text-danger p-0"
                            onClick={async () => {
                              await api.delete(`/calling/agents/${editingAgentId}/knowledge/${k.id}`);
                              setAgentKbList((prev) => prev.filter((x) => x.id !== k.id));
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-sm btn-light border" onClick={() => setAgentModalOpen(false)}>Cancel</button>
                  <button type="submit" className="btn btn-sm text-white" style={{ background: '#065f46' }}>Save Agent</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE CAMPAIGN */}
      {campModalOpen && (
        <div className="modal show d-block" style={{ background: 'rgba(15,23,42,0.55)', zIndex: 1055 }}>
          <div className="modal-dialog">
            <form onSubmit={handleCreateCampaign} className="modal-content">
              <div className="modal-header">
                <h6 className="modal-title fw-bold">Create Outbound Calling Campaign</h6>
                <button type="button" className="btn-close" onClick={() => setCampModalOpen(false)}></button>
              </div>
              <div className="modal-body d-flex flex-column gap-2 small">
                <input className="form-control form-control-sm" placeholder="Campaign Name" required value={campForm.name} onChange={(e) => setCampForm({ ...campForm, name: e.target.value })} />
                <select className="form-select form-select-sm" required value={campForm.agentId} onChange={(e) => setCampForm({ ...campForm, agentId: Number(e.target.value) })}>
                  <option value="">Select AI Agent...</option>
                  {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
                <div className="fw-semibold mt-1">Select CRM Contacts ({campForm.contactIds.length} selected)</div>
                <div className="border rounded p-2" style={{ maxHeight: 180, overflowY: 'auto' }}>
                  {contacts.map((ct) => (
                    <label key={ct.id} className="d-flex align-items-center gap-2 mb-1">
                      <input
                        type="checkbox"
                        checked={campForm.contactIds.includes(ct.id)}
                        onChange={(e) => {
                          setCampForm((prev) => ({
                            ...prev,
                            contactIds: e.target.checked
                              ? [...prev.contactIds, ct.id]
                              : prev.contactIds.filter((id) => id !== ct.id)
                          }));
                        }}
                      />
                      <span>{ct.name || ct.first_name || ct.phone} ({ct.phone})</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-sm btn-light border" onClick={() => setCampModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-sm text-white" style={{ background: '#065f46' }}>Create Campaign</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CALL DETAIL & TRANSCRIPT */}
      {callDetail && (
        <div className="modal show d-block" style={{ background: 'rgba(15,23,42,0.55)', zIndex: 1055 }}>
          <div className="modal-dialog modal-lg modal-dialog-scrollable">
            <div className="modal-content">
              <div className="modal-header">
                <h6 className="modal-title fw-bold">Call #{callDetail.call?.id} — {callDetail.call?.contact_name || callDetail.call?.to_number}</h6>
                <button type="button" className="btn-close" onClick={() => setCallDetail(null)}></button>
              </div>
              <div className="modal-body small">
                {callDetail.call?.summary && (
                  <div className="alert alert-success py-2"><strong>Summary:</strong> {callDetail.call.summary}</div>
                )}
                {callDetail.call?.recording_url && (
                  <div className="mb-3"><audio controls src={callDetail.call.recording_url} className="w-100" /></div>
                )}
                <div className="fw-bold mb-2">Transcript</div>
                {(!callDetail.transcripts || callDetail.transcripts.length === 0) ? (
                  <div className="text-muted">No transcript turns recorded for this call.</div>
                ) : (
                  <div className="d-flex flex-column gap-2">
                    {callDetail.transcripts.map((t) => (
                      <div key={t.id} className={`p-2 rounded border ${t.speaker === 'ai' ? 'bg-light' : 'bg-white'}`}>
                        <strong className="text-uppercase" style={{ fontSize: 11 }}>{t.speaker}:</strong> {t.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
