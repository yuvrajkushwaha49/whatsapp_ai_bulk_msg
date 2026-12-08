import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import api from '../../services/api';
import AiwavoHeader from '../../components/AiwavoHeader';
import '../../styles/adminDashboard.css';

const PROVIDER_PRESETS = {
  gemini: {
    lightModel: 'gemini-3.5-flash-lite',
    toolModel: 'gemini-3.5-flash-lite',
    reasoningModel: 'gemini-3.5-flash-lite',
    embeddingModel: 'text-embedding-004',
    fallbackModel: 'gemini-3.5-flash-lite'
  },
  openai: {
    lightModel: 'gpt-4o-mini',
    toolModel: 'gpt-4o',
    reasoningModel: 'gpt-4o',
    embeddingModel: 'text-embedding-3-small',
    fallbackModel: 'gpt-4o-mini'
  },
  anthropic: {
    lightModel: 'claude-3-5-haiku-latest',
    toolModel: 'claude-3-5-sonnet-latest',
    reasoningModel: 'claude-3-7-sonnet-latest',
    embeddingModel: 'text-embedding-004',
    fallbackModel: 'claude-3-5-haiku-latest'
  }
};

export default function AdminAiSettings() {
  const outletContext = useOutletContext();
  const onToggleSidebar = outletContext?.onToggleSidebar;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [addingModel, setAddingModel] = useState(false);
  const [alert, setAlert] = useState(null);
  const [currentMeta, setCurrentMeta] = useState(null);

  const [newModelForm, setNewModelForm] = useState({
    name: '',
    provider: 'gemini',
    model: 'gemini-3.5-flash-lite',
    apiKey: '',
    enabled: true,
    isDefault: true
  });

  const [form, setForm] = useState({
    activeProvider: 'gemini',
    apiKey: '',
    clearApiKey: false,
    ...PROVIDER_PRESETS.gemini,
    temperature: 0.2,
    maxOutputTokens: 900
  });

  const loadConfig = async () => {
    setLoading(true);
    try {
      const res = await api.get('/ai-gateway/ai-config');
      const d = res.data?.data;
      if (d) {
        setCurrentMeta(d);
        setForm({
          activeProvider: d.activeProvider || 'gemini',
          apiKey: '',
          clearApiKey: false,
          lightModel: d.lightModel || 'gemini-3.5-flash-lite',
          toolModel: d.toolModel || 'gemini-3.5-flash-lite',
          reasoningModel: d.reasoningModel || 'gemini-3.5-flash-lite',
          embeddingModel: d.embeddingModel || 'text-embedding-004',
          fallbackModel: d.fallbackModel || 'gemini-3.5-flash-lite',
          temperature: Number(d.temperature ?? 0.2),
          maxOutputTokens: Number(d.maxOutputTokens ?? 900)
        });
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
      setCurrentMeta(res.data?.data);
      setAlert({
        type: nextEnabled ? 'success' : 'warning',
        text: `Platform AI is now ${nextEnabled ? 'ENABLED' : 'DISABLED'}.`
      });
    } catch (err) {
      setAlert({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to toggle AI.' });
    }
  };

  const handleAddModelProfile = async (e) => {
    e.preventDefault();
    setAddingModel(true);
    setAlert(null);
    try {
      const res = await api.post('/ai-gateway/admin/ai-config/models', newModelForm);
      const data = res.data?.data;
      setCurrentMeta(data);
      setNewModelForm({
        name: '',
        provider: 'gemini',
        model: 'gemini-3.5-flash-lite',
        apiKey: '',
        enabled: true,
        isDefault: false
      });
      const ver = data?.verification;
      setAlert({
        type: 'success',
        text: `AI Model Verified & Added! (${ver?.provider || newModelForm.provider} / ${ver?.model || newModelForm.model} · ${ver?.latencyMs ?? 0}ms)`
      });
    } catch (err) {
      setAlert({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to verify & add AI model.' });
    } finally {
      setAddingModel(false);
    }
  };

  const handleToggleProfile = async (profile) => {
    try {
      const res = await api.patch(`/ai-gateway/admin/ai-config/models/${profile.id}`, {
        enabled: !profile.enabled
      });
      setCurrentMeta(res.data?.data);
    } catch (err) {
      setAlert({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to update model profile.' });
    }
  };

  const handleSetDefaultProfile = async (profile) => {
    try {
      const res = await api.patch(`/ai-gateway/admin/ai-config/models/${profile.id}`, {
        isDefault: true
      });
      setCurrentMeta(res.data?.data);
      setAlert({ type: 'success', text: `"${profile.name}" set as Default AI Model.` });
    } catch (err) {
      setAlert({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to set default model.' });
    }
  };

  const handleDeleteProfile = async (profileId) => {
    try {
      const res = await api.delete(`/ai-gateway/admin/ai-config/models/${profileId}`);
      setCurrentMeta(res.data?.data);
      setAlert({ type: 'info', text: 'AI Model profile removed.' });
    } catch (err) {
      setAlert({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to delete model profile.' });
    }
  };

  const handleProviderChange = (provider) => {
    const preset = PROVIDER_PRESETS[provider] || PROVIDER_PRESETS.gemini;
    setForm((prev) => ({
      ...prev,
      activeProvider: provider,
      ...preset
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setAlert(null);
    try {
      const payload = {
        activeProvider: form.activeProvider,
        lightModel: form.lightModel,
        toolModel: form.toolModel,
        reasoningModel: form.reasoningModel,
        embeddingModel: form.embeddingModel,
        fallbackModel: form.fallbackModel,
        temperature: Number(form.temperature),
        maxOutputTokens: Number(form.maxOutputTokens),
        clearApiKey: form.clearApiKey
      };
      if (form.apiKey.trim()) {
        payload.apiKey = form.apiKey.trim();
      }
      const res = await api.put('/ai-gateway/admin/ai-config', payload);
      const saved = res.data?.data;
      setCurrentMeta(saved);
      setForm((prev) => ({ ...prev, apiKey: '', clearApiKey: false }));
      const ver = saved?.verification;
      if (ver && !ver.skipped && ver.ok) {
        setAlert({
          type: 'success',
          text: `API Verified & Saved! ${ver.provider} (${ver.model}) responded in ${ver.latencyMs}ms.`
        });
      } else {
        setAlert({ type: 'success', text: 'Platform AI Provider & Models saved!' });
      }
    } catch (err) {
      setAlert({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to save AI configuration.' });
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setAlert(null);
    try {
      const res = await api.post('/ai-gateway/admin/ai-config/test', {
        activeProvider: form.activeProvider,
        toolModel: form.toolModel,
        ...(form.apiKey.trim() ? { apiKey: form.apiKey.trim() } : {})
      });
      const d = res.data?.data;
      setAlert({
        type: 'success',
        text: `API Working! ${d?.provider} (${d?.model}) responded in ${d?.latencyMs}ms.`
      });
    } catch (err) {
      setAlert({
        type: 'danger',
        text: err.response?.data?.error?.message || 'API connection test failed.'
      });
    } finally {
      setTesting(false);
    }
  };

  const aiEnabled = currentMeta?.aiEnabled ?? true;
  const models = currentMeta?.models || [];

  return (
    <div>
      <AiwavoHeader
        title="AI Models & API Keys"
        subtitle="Super Admin control for AI ON/OFF toggle, multiple AI models, routing, and encrypted API keys"
        onToggleSidebar={onToggleSidebar}
      />

      <div className="p-4">
        {alert && (
          <div className={`alert alert-${alert.type} d-flex justify-content-between align-items-center`}>
            <span>{alert.text}</span>
            <button type="button" className="btn-close" onClick={() => setAlert(null)}></button>
          </div>
        )}

        {/* Master AI Enable/Disable Toggle Card */}
        {currentMeta && (
          <div className="cf-card mb-4">
            <div className="cf-card-body d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div>
                <div className="small text-muted">Current Active AI Engine</div>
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

              <div className="d-flex align-items-center gap-3">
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
          </div>
        )}

        {/* Multiple AI Models Manager */}
        <div className="cf-card mb-4">
          <div className="cf-card-header d-flex justify-content-between align-items-center">
            <h6 className="mb-0 fw-bold">
              <i className="bi bi-layers text-success me-2"></i>
              Multiple AI Models & Fallback Pool ({models.length})
            </h6>
          </div>
          <div className="cf-card-body">
            <form onSubmit={handleAddModelProfile} className="border rounded p-3 bg-light mb-3">
              <div className="small fw-bold mb-2">Add New AI Model Profile (Verified Live on Add)</div>
              <div className="row g-2 align-items-end">
                <div className="col-md-3">
                  <label className="form-label small mb-1">Profile Name</label>
                  <input
                    className="form-control form-control-sm"
                    placeholder="e.g. Gemini Primary"
                    value={newModelForm.name}
                    onChange={(e) => setNewModelForm({ ...newModelForm, name: e.target.value })}
                    required
                  />
                </div>
                <div className="col-md-2">
                  <label className="form-label small mb-1">Provider</label>
                  <select
                    className="form-select form-select-sm"
                    value={newModelForm.provider}
                    onChange={(e) => {
                      const prov = e.target.value;
                      setNewModelForm({
                        ...newModelForm,
                        provider: prov,
                        model: PROVIDER_PRESETS[prov]?.toolModel || 'gemini-3.5-flash-lite'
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
                    value={newModelForm.model}
                    onChange={(e) => setNewModelForm({ ...newModelForm, model: e.target.value })}
                    required
                  />
                </div>
                <div className="col-md-4">
                  <label className="form-label small mb-1">API Key (Encrypted)</label>
                  <input
                    type="password"
                    className="form-control form-control-sm"
                    placeholder="Paste API key"
                    value={newModelForm.apiKey}
                    onChange={(e) => setNewModelForm({ ...newModelForm, apiKey: e.target.value })}
                    required
                  />
                </div>
                <div className="col-12 d-flex justify-content-between align-items-center mt-2">
                  <div className="d-flex gap-3">
                    <label className="form-check small mb-0">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={newModelForm.enabled}
                        onChange={(e) => setNewModelForm({ ...newModelForm, enabled: e.target.checked })}
                      />
                      <span className="form-check-label">Enabled</span>
                    </label>
                    <label className="form-check small mb-0">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={newModelForm.isDefault}
                        onChange={(e) => setNewModelForm({ ...newModelForm, isDefault: e.target.checked })}
                      />
                      <span className="form-check-label">Set as Primary Default</span>
                    </label>
                  </div>
                  <button type="submit" className="btn btn-sm btn-success" disabled={addingModel}>
                    <i className="bi bi-plus-circle me-1"></i>
                    {addingModel ? 'Verifying & Adding...' : 'Verify & Add AI Model'}
                  </button>
                </div>
              </div>
            </form>

            {models.length === 0 ? (
              <div className="text-muted small text-center py-2">
                No extra model profiles added yet. Add Gemini, OpenAI, or Anthropic models above for multi-model switching & automatic fallback.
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
                    {models.map((m) => (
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
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Default Provider & Advanced Model Routing */}
        <div className="cf-card">
          <div className="cf-card-header">
            <h6 className="mb-0 fw-bold">Default Provider & Advanced Model Router (Layer 7)</h6>
          </div>
          <div className="cf-card-body">
            {loading ? (
              <div className="text-muted small py-3">Loading AI settings...</div>
            ) : (
              <form onSubmit={handleSave}>
                <div className="row g-3">
                  <div className="col-md-4">
                    <label className="form-label small fw-semibold">AI Provider</label>
                    <select
                      className="form-select"
                      value={form.activeProvider}
                      onChange={(e) => handleProviderChange(e.target.value)}
                    >
                      <option value="gemini">Google Gemini (@google/genai)</option>
                      <option value="openai">OpenAI (GPT-4o / Mini)</option>
                      <option value="anthropic">Anthropic Claude</option>
                    </select>
                  </div>

                  <div className="col-md-8">
                    <label className="form-label small fw-semibold">
                      Provider API Key (AES-256-GCM Encrypted at Rest)
                    </label>
                    <input
                      type="password"
                      className="form-control"
                      placeholder={
                        currentMeta?.hasApiKey
                          ? `Current key: ${currentMeta.apiKeyMasked} (leave blank to keep unchanged)`
                          : 'Paste your Gemini / OpenAI / Anthropic API key'
                      }
                      value={form.apiKey}
                      onChange={(e) => setForm({ ...form, apiKey: e.target.value, clearApiKey: false })}
                    />
                    {currentMeta?.keySource === 'superadmin_db' && (
                      <label className="form-check small mt-1">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={form.clearApiKey}
                          onChange={(e) => setForm({ ...form, clearApiKey: e.target.checked, apiKey: '' })}
                        />
                        <span className="form-check-label text-danger">Clear saved DB API key (revert to .env)</span>
                      </label>
                    )}
                  </div>

                  <div className="col-md-4">
                    <label className="form-label small fw-semibold">Lightweight Model (Simple FAQ)</label>
                    <input
                      className="form-control"
                      value={form.lightModel}
                      onChange={(e) => setForm({ ...form, lightModel: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label small fw-semibold">Tool-Calling Model</label>
                    <input
                      className="form-control"
                      value={form.toolModel}
                      onChange={(e) => setForm({ ...form, toolModel: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label small fw-semibold">Complex Reasoning Model</label>
                    <input
                      className="form-control"
                      value={form.reasoningModel}
                      onChange={(e) => setForm({ ...form, reasoningModel: e.target.value })}
                      required
                    />
                  </div>

                  <div className="col-md-4">
                    <label className="form-label small fw-semibold">Embedding Model (RAG)</label>
                    <input
                      className="form-control"
                      value={form.embeddingModel}
                      onChange={(e) => setForm({ ...form, embeddingModel: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label small fw-semibold">Fallback Model</label>
                    <input
                      className="form-control"
                      value={form.fallbackModel}
                      onChange={(e) => setForm({ ...form, fallbackModel: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small fw-semibold">Temperature</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="2"
                      className="form-control"
                      value={form.temperature}
                      onChange={(e) => setForm({ ...form, temperature: e.target.value })}
                    />
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small fw-semibold">Max Tokens</label>
                    <input
                      type="number"
                      min="64"
                      max="8192"
                      className="form-control"
                      value={form.maxOutputTokens}
                      onChange={(e) => setForm({ ...form, maxOutputTokens: e.target.value })}
                    />
                  </div>
                </div>

                <div className="mt-4 d-flex justify-content-end gap-2">
                  <button
                    type="button"
                    className="btn btn-outline-success"
                    onClick={handleTestConnection}
                    disabled={testing || saving}
                  >
                    <i className="bi bi-plug me-1"></i>
                    {testing ? 'Testing API...' : 'Test Connection'}
                  </button>
                  <button type="submit" className="btn btn-success" disabled={saving || testing}>
                    <i className="bi bi-check2-circle me-1"></i>
                    {saving ? 'Verifying & Saving...' : 'Verify & Save AI Settings'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
