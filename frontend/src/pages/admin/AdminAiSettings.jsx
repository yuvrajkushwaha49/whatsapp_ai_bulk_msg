import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import api from '../../services/api';
import AiwavoHeader from '../../components/AiwavoHeader';
import '../../styles/adminDashboard.css';

const PROVIDER_MODELS = {
  gemini: 'gemini-3.5-flash-lite',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-latest'
};

export default function AdminAiSettings() {
  const outletContext = useOutletContext();
  const onToggleSidebar = outletContext?.onToggleSidebar;

  const [loading, setLoading] = useState(true);
  const [addingModel, setAddingModel] = useState(false);
  const [testing, setTesting] = useState(false);
  const [savingTuning, setSavingTuning] = useState(false);
  const [alert, setAlert] = useState(null);
  const [currentMeta, setCurrentMeta] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [modalAlert, setModalAlert] = useState(null);

  const [modelForm, setModelForm] = useState({
    name: '',
    provider: 'gemini',
    model: 'gemini-3.5-flash-lite',
    apiKey: '',
    enabled: true,
    isDefault: false
  });

  const [tuning, setTuning] = useState({
    embeddingModel: 'text-embedding-004',
    temperature: 0.2,
    maxOutputTokens: 900
  });

  const [embedLimits, setEmbedLimits] = useState({
    globalMaxEmbedSites: 1,
    companies: [],
    selectedCompanyId: '',
    companyMaxEmbedSites: ''
  });
  const [savingLimits, setSavingLimits] = useState(false);

  const syncFromMeta = (d) => {
    if (!d) return;
    setCurrentMeta(d);
    setTuning({
      embeddingModel: d.embeddingModel || 'text-embedding-004',
      temperature: Number(d.temperature ?? 0.2),
      maxOutputTokens: Number(d.maxOutputTokens ?? 900)
    });
  };

  const loadConfig = async () => {
    setLoading(true);
    try {
      const [cfgRes, limRes] = await Promise.all([
        api.get('/ai-gateway/ai-config'),
        api.get('/ai-gateway/admin/embed-limits').catch(() => ({ data: { data: null } }))
      ]);
      syncFromMeta(cfgRes.data?.data);
      const lim = limRes.data?.data;
      if (lim) {
        setEmbedLimits((prev) => ({
          ...prev,
          globalMaxEmbedSites: lim.globalMaxEmbedSites || 1,
          companies: lim.companies || []
        }));
      }
    } catch (err) {
      setAlert({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to load AI configuration.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const handleToggleMasterAi = async () => {
    const nextEnabled = !(currentMeta?.aiEnabled ?? true);
    setAlert(null);
    try {
      const res = await api.patch('/ai-gateway/admin/ai-config/toggle', { enabled: nextEnabled });
      syncFromMeta(res.data?.data);
      setAlert({
        type: nextEnabled ? 'success' : 'warning',
        text: `Platform AI is now ${nextEnabled ? 'ENABLED' : 'DISABLED'}.`
      });
    } catch (err) {
      setAlert({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to toggle AI.' });
    }
  };

  const handleTestFormOrActive = async (customProfile = null) => {
    setTesting(true);
    if (customProfile) setAlert(null);
    else setModalAlert(null);
    try {
      const payload = customProfile
        ? { activeProvider: customProfile.provider, toolModel: customProfile.model }
        : {
            activeProvider: modelForm.provider,
            toolModel: modelForm.model,
            ...(modelForm.apiKey.trim() ? { apiKey: modelForm.apiKey.trim() } : {})
          };
      const res = await api.post('/ai-gateway/admin/ai-config/test', payload);
      const d = res.data?.data;
      const msg = {
        type: 'success',
        text: `API Working! ${d?.provider} (${d?.model}) responded in ${d?.latencyMs}ms.`
      };
      if (customProfile) setAlert(msg);
      else setModalAlert(msg);
    } catch (err) {
      const msg = {
        type: 'danger',
        text: err.response?.data?.error?.message || 'API connection test failed.'
      };
      if (customProfile) setAlert(msg);
      else setModalAlert(msg);
    } finally {
      setTesting(false);
    }
  };

  const handleAddModelProfile = async (e) => {
    e.preventDefault();
    setAddingModel(true);
    setModalAlert(null);
    try {
      const res = await api.post('/ai-gateway/admin/ai-config/models', modelForm);
      const data = res.data?.data;
      syncFromMeta(data);
      setModelForm({
        name: '',
        provider: 'gemini',
        model: 'gemini-3.5-flash-lite',
        apiKey: '',
        enabled: true,
        isDefault: false
      });
      setShowAddModal(false);
      const ver = data?.verification;
      setAlert({
        type: 'success',
        text: `AI Model Verified & Added! (${ver?.provider || modelForm.provider} / ${ver?.model || modelForm.model} · ${ver?.latencyMs ?? 0}ms)`
      });
    } catch (err) {
      setModalAlert({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to verify & add AI model.' });
    } finally {
      setAddingModel(false);
    }
  };

  const handleToggleProfile = async (profile) => {
    try {
      const res = await api.patch(`/ai-gateway/admin/ai-config/models/${profile.id}`, {
        enabled: !profile.enabled
      });
      syncFromMeta(res.data?.data);
    } catch (err) {
      setAlert({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to update model profile.' });
    }
  };

  const handleSetDefaultProfile = async (profile) => {
    try {
      const res = await api.patch(`/ai-gateway/admin/ai-config/models/${profile.id}`, {
        isDefault: true
      });
      syncFromMeta(res.data?.data);
      setAlert({ type: 'success', text: `"${profile.name}" set as Default AI Model.` });
    } catch (err) {
      setAlert({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to set default model.' });
    }
  };

  const handleDeleteProfile = async (profileId) => {
    try {
      const res = await api.delete(`/ai-gateway/admin/ai-config/models/${profileId}`);
      syncFromMeta(res.data?.data);
      setAlert({ type: 'info', text: 'AI Model profile removed.' });
    } catch (err) {
      setAlert({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to delete model profile.' });
    }
  };

  const handleSaveTuning = async (e) => {
    e.preventDefault();
    if (!currentMeta) return;
    setSavingTuning(true);
    setAlert(null);
    try {
      const res = await api.put('/ai-gateway/admin/ai-config', {
        activeProvider: currentMeta.activeProvider || 'gemini',
        lightModel: currentMeta.lightModel || 'gemini-3.5-flash-lite',
        toolModel: currentMeta.toolModel || 'gemini-3.5-flash-lite',
        reasoningModel: currentMeta.reasoningModel || 'gemini-3.5-flash-lite',
        fallbackModel: currentMeta.fallbackModel || 'gemini-3.5-flash-lite',
        embeddingModel: tuning.embeddingModel,
        temperature: Number(tuning.temperature),
        maxOutputTokens: Number(tuning.maxOutputTokens)
      });
      syncFromMeta(res.data?.data);
      setAlert({ type: 'success', text: 'Advanced tuning parameters saved!' });
    } catch (err) {
      setAlert({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to save tuning parameters.' });
    } finally {
      setSavingTuning(false);
    }
  };

  const handleSaveEmbedLimits = async (e) => {
    e.preventDefault();
    setSavingLimits(true);
    setAlert(null);
    try {
      const res = await api.put('/ai-gateway/admin/embed-limits', {
        globalMaxEmbedSites: Number(embedLimits.globalMaxEmbedSites || 1),
        ...(embedLimits.selectedCompanyId
          ? {
              tenantId: Number(embedLimits.selectedCompanyId),
              tenantMaxEmbedSites: embedLimits.companyMaxEmbedSites === '' ? null : Number(embedLimits.companyMaxEmbedSites)
            }
          : {})
      });
      const lim = res.data?.data;
      if (lim) {
        setEmbedLimits((prev) => ({
          ...prev,
          globalMaxEmbedSites: lim.globalMaxEmbedSites,
          companies: lim.companies || []
        }));
      }
      setAlert({ type: 'success', text: 'Website embed site count limits saved!' });
    } catch (err) {
      setAlert({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to save embed site limits.' });
    } finally {
      setSavingLimits(false);
    }
  };

  const aiEnabled = currentMeta?.aiEnabled ?? true;
  const models = currentMeta?.models || [];

  return (
    <div>
      <AiwavoHeader
        title="AI Models & API Keys"
        subtitle="Unified Super Admin control for AI ON/OFF toggle, multiple AI models, encrypted keys & tuning"
        onToggleSidebar={onToggleSidebar}
      />

      <div className="p-4">
        {alert && (
          <div className={`alert alert-${alert.type} d-flex justify-content-between align-items-center`}>
            <span>{alert.text}</span>
            <button type="button" className="btn-close" onClick={() => setAlert(null)}></button>
          </div>
        )}

        {/* 1. Master AI ON/OFF Toggle & Active Engine Status */}
        {currentMeta && (
          <div className="cf-card mb-4">
            <div className="cf-card-body d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div>
                <div className="small text-muted">Active Default AI Engine</div>
                <div className="fw-bold fs-5 text-capitalize">
                  <i className="bi bi-cpu text-success me-2"></i>
                  {currentMeta.activeProvider} ({currentMeta.toolModel})
                </div>
                <div className="d-flex flex-wrap gap-2 mt-1">
                  <span
                    className={`badge ${
                      !aiEnabled
                        ? 'bg-danger'
                        : currentMeta.mode === 'live'
                        ? 'bg-success'
                        : 'bg-warning text-dark'
                    }`}
                  >
                    {!aiEnabled ? 'AI DISABLED' : currentMeta.mode === 'live' ? 'LIVE API MODE' : 'OFFLINE GROUNDED FALLBACK'}
                  </span>
                  <span className="badge bg-light text-dark border">
                    Key: {currentMeta.hasApiKey ? `${currentMeta.apiKeyMasked} (${currentMeta.keySource})` : 'Not Set'}
                  </span>
                </div>
              </div>

              <div className="form-check form-switch mb-0">
                <input
                  className="form-check-input"
                  type="checkbox"
                  role="switch"
                  id="masterAiToggle"
                  style={{ width: '3em', height: '1.5em', cursor: 'pointer' }}
                  checked={aiEnabled}
                  onChange={handleToggleMasterAi}
                />
                <label className="form-check-label fw-bold ms-2" htmlFor="masterAiToggle" style={{ cursor: 'pointer' }}>
                  {aiEnabled ? 'AI Enabled (ON)' : 'AI Disabled (OFF)'}
                </label>
              </div>
            </div>
          </div>
        )}

        {/* 2. Multiple AI Model Profiles (Like Multiple Meta App Profiles) */}
        <div className="cf-card mb-4">
          <div className="cf-card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div>
              <h5 className="mb-0 fw-bold">Multiple AI Model Profiles</h5>
              <p className="text-muted small mb-0">
                Add multiple AI models (Gemini, OpenAI, Anthropic), toggle ON/OFF, and choose which one is active. If all are OFF, default <code>.env</code> is used automatically.
              </p>
            </div>
            <div className="d-flex flex-wrap align-items-center gap-2">
              <span className={`badge ${currentMeta?.activeProfileName ? 'bg-success' : 'bg-info text-dark'}`}>
                {currentMeta?.activeProfileName
                  ? `Active: ${currentMeta.activeProfileName} (${currentMeta.toolModel})`
                  : `Default .env Active (${currentMeta?.toolModel || 'gemini-3.5-flash-lite'})`}
              </span>
              {currentMeta?.hasApiKey && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-success"
                  onClick={() => handleTestFormOrActive({ provider: currentMeta.activeProvider, model: currentMeta.toolModel })}
                  disabled={testing}
                >
                  <i className="bi bi-plug me-1"></i>
                  {testing ? 'Testing...' : 'Test Active Key'}
                </button>
              )}
              <button
                type="button"
                className="btn btn-sm btn-success"
                onClick={() => {
                  setModalAlert(null);
                  setShowAddModal(true);
                }}
              >
                <i className="bi bi-plus-circle me-1"></i>
                Add AI Model
              </button>
            </div>
          </div>
          <div className="cf-card-body">
            {loading ? (
              <div className="text-muted small py-3">Loading AI models...</div>
            ) : (
              <>
                {currentMeta?.keySource === 'env' && models.length > 0 && (
                  <div className="alert alert-info py-2 px-3 small mb-2">
                    <i className="bi bi-info-circle me-1"></i>
                    All saved AI profiles are currently <strong>OFF</strong> — system is automatically using <strong>Server .env (Default)</strong>.
                  </div>
                )}
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead>
                      <tr className="small text-muted">
                        <th>Profile</th>
                        <th>Provider / Model</th>
                        <th>Key</th>
                        <th>Use (ON/OFF)</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {models.map((m) => (
                        <tr key={m.id} className="small">
                          <td>
                            <div className="fw-semibold">
                              {m.name}
                              {m.isDefault && m.enabled && <span className="badge bg-primary ms-1">Default</span>}
                              {m.isActive && <span className="badge bg-success ms-1">ACTIVE</span>}
                            </div>
                          </td>
                          <td>
                            <div className="text-capitalize fw-medium">{m.provider}</div>
                            <code>{m.model}</code>
                          </td>
                          <td className="font-monospace">{m.apiKeyMasked || '—'}</td>
                          <td>
                            <div className="form-check form-switch mb-0">
                              <input
                                className="form-check-input"
                                type="checkbox"
                                checked={m.enabled}
                                onChange={() => handleToggleProfile(m)}
                              />
                            </div>
                          </td>
                          <td className="text-end">
                            {!m.isDefault && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-success me-1"
                                onClick={() => handleSetDefaultProfile(m)}
                              >
                                Set Default
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() => handleDeleteProfile(m.id)}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                      {currentMeta?.envDefault && (
                        <tr className="small table-light">
                          <td>
                            <div className="fw-semibold">
                              {currentMeta.envDefault.name}
                              <span className="badge bg-secondary ms-1">.env</span>
                              {currentMeta.envDefault.isActive && (
                                <span className="badge bg-success ms-1">ACTIVE</span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="text-capitalize fw-medium">{currentMeta.envDefault.provider}</div>
                            <code>{currentMeta.envDefault.model}</code>
                          </td>
                          <td className="font-monospace">{currentMeta.envDefault.apiKeyMasked}</td>
                          <td>
                            <span className={`badge ${currentMeta.envDefault.isActive ? 'bg-success-subtle text-success border border-success' : 'bg-light text-muted border'}`}>
                              {currentMeta.envDefault.isActive ? 'Fallback Active' : 'Auto Standby'}
                            </span>
                          </td>
                          <td className="text-end text-muted" style={{ fontSize: 11 }}>
                            System Default
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>

        {/* 3. Compact Advanced Tuning (No duplicate Provider/Key fields) */}
        <div className="cf-card mb-4">
          <div className="cf-card-header">
            <h6 className="mb-0 fw-bold">Advanced Tuning (Optional)</h6>
          </div>
          <div className="cf-card-body">
            <form onSubmit={handleSaveTuning} className="row g-3 align-items-end">
              <div className="col-md-4">
                <label className="form-label small fw-semibold mb-1">Embedding Model (RAG)</label>
                <input
                  className="form-control form-control-sm"
                  value={tuning.embeddingModel}
                  onChange={(e) => setTuning({ ...tuning, embeddingModel: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold mb-1">Temperature (0 – 2)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="2"
                  className="form-control form-control-sm"
                  value={tuning.temperature}
                  onChange={(e) => setTuning({ ...tuning, temperature: e.target.value })}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold mb-1">Max Output Tokens</label>
                <input
                  type="number"
                  min="64"
                  max="8192"
                  className="form-control form-control-sm"
                  value={tuning.maxOutputTokens}
                  onChange={(e) => setTuning({ ...tuning, maxOutputTokens: e.target.value })}
                />
              </div>
              <div className="col-md-2">
                <button type="submit" className="btn btn-sm btn-success w-100" disabled={savingTuning}>
                  {savingTuning ? 'Saving...' : 'Save Tuning'}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* 4. Super Admin Website Embed Site Limits */}
        <div className="cf-card">
          <div className="cf-card-header">
            <h6 className="mb-0 fw-bold">
              <i className="bi bi-globe2 text-success me-2"></i>
              Website Embed Site Limits (Kitni Websites Par Code Use Ho Sakta Hai)
            </h6>
          </div>
          <div className="cf-card-body">
            <form onSubmit={handleSaveEmbedLimits} className="row g-3 align-items-end">
              <div className="col-md-3">
                <label className="form-label small fw-semibold mb-1">Default Max Sites / Agent</label>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  className="form-control form-control-sm"
                  value={embedLimits.globalMaxEmbedSites}
                  onChange={(e) => setEmbedLimits({ ...embedLimits, globalMaxEmbedSites: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold mb-1">Company Override (Optional)</label>
                <select
                  className="form-select form-select-sm"
                  value={embedLimits.selectedCompanyId}
                  onChange={(e) => {
                    const cid = e.target.value;
                    const comp = embedLimits.companies.find((c) => String(c.id) === String(cid));
                    setEmbedLimits({
                      ...embedLimits,
                      selectedCompanyId: cid,
                      companyMaxEmbedSites: comp?.maxEmbedSites ?? ''
                    });
                  }}
                >
                  <option value="">-- Global Default Only --</option>
                  {embedLimits.companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.maxEmbedSites ? `${c.maxEmbedSites} sites` : 'default'})
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold mb-1">Company Max Sites</label>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  placeholder="Blank = Default"
                  className="form-control form-control-sm"
                  value={embedLimits.companyMaxEmbedSites}
                  disabled={!embedLimits.selectedCompanyId}
                  onChange={(e) => setEmbedLimits({ ...embedLimits, companyMaxEmbedSites: e.target.value })}
                />
              </div>
              <div className="col-md-2">
                <button type="submit" className="btn btn-sm btn-success w-100" disabled={savingLimits}>
                  {savingLimits ? 'Saving...' : 'Save Limits'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Add AI Model Profile Modal Popup */}
      {showAddModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(3px)',
            zIndex: 1055,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem'
          }}
          onClick={() => !addingModel && setShowAddModal(false)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '640px',
              background: '#ffffff',
              borderRadius: '14px',
              boxShadow: '0 24px 48px rgba(15, 23, 42, 0.22)',
              overflow: 'hidden'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="d-flex justify-content-between align-items-center px-4 py-3 border-bottom">
              <div>
                <h5 className="fw-bold mb-0 text-dark" style={{ fontSize: '1.05rem' }}>
                  <i className="bi bi-plus-circle text-success me-2"></i>
                  Add AI Model Profile (Verified Live Before Saving)
                </h5>
                <div className="small text-muted">Provider key is tested live and AES-256-GCM encrypted at rest.</div>
              </div>
              <button
                type="button"
                className="btn-close"
                disabled={addingModel}
                onClick={() => setShowAddModal(false)}
              />
            </div>

            <form onSubmit={handleAddModelProfile}>
              <div className="p-4">
                {modalAlert && (
                  <div className={`alert alert-${modalAlert.type} py-2 px-3 small mb-3`}>
                    {modalAlert.text}
                  </div>
                )}

                <div className="row g-3">
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold mb-1">Profile Name <span className="text-danger">*</span></label>
                    <input
                      className="form-control form-control-sm"
                      placeholder="e.g. Gemini Primary"
                      value={modelForm.name}
                      onChange={(e) => setModelForm({ ...modelForm, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold mb-1">Provider</label>
                    <select
                      className="form-select form-select-sm"
                      value={modelForm.provider}
                      onChange={(e) => {
                        const prov = e.target.value;
                        setModelForm({
                          ...modelForm,
                          provider: prov,
                          model: PROVIDER_MODELS[prov] || 'gemini-3.5-flash-lite'
                        });
                      }}
                    >
                      <option value="gemini">Google Gemini</option>
                      <option value="openai">OpenAI</option>
                      <option value="anthropic">Anthropic</option>
                    </select>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold mb-1">Model Name <span className="text-danger">*</span></label>
                    <input
                      className="form-control form-control-sm font-monospace"
                      name="ai_model_name_profile"
                      autoComplete="off"
                      value={modelForm.model}
                      onChange={(e) => setModelForm({ ...modelForm, model: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold mb-1">API Key (AES-256-GCM Encrypted) <span className="text-danger">*</span></label>
                    <input
                      type="password"
                      className="form-control form-control-sm font-monospace"
                      name="ai_api_key_profile"
                      autoComplete="new-password"
                      placeholder="Paste API key"
                      value={modelForm.apiKey}
                      onChange={(e) => setModelForm({ ...modelForm, apiKey: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-12 d-flex flex-wrap gap-4 pt-1">
                    <label className="form-check small mb-0">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={modelForm.enabled}
                        onChange={(e) => setModelForm({ ...modelForm, enabled: e.target.checked })}
                      />
                      <span className="form-check-label">Enabled (ON)</span>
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
                </div>
              </div>

              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 px-4 py-3 border-top bg-light">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => handleTestFormOrActive(null)}
                  disabled={testing || addingModel || !modelForm.apiKey.trim()}
                >
                  <i className="bi bi-plug me-1"></i>
                  {testing ? 'Testing...' : 'Test Key'}
                </button>
                <div className="d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    disabled={addingModel}
                    onClick={() => setShowAddModal(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-sm btn-success fw-semibold" disabled={addingModel || testing}>
                    <i className="bi bi-plus-circle me-1"></i>
                    {addingModel ? 'Verifying & Adding...' : 'Verify & Add AI Model'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
