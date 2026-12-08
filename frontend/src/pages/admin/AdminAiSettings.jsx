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
  const [alert, setAlert] = useState(null);
  const [currentMeta, setCurrentMeta] = useState(null);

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

  return (
    <div>
      <AiwavoHeader
        title="AI Models & API Keys"
        subtitle="Super Admin control for platform-wide LLM provider, model routing, and encrypted API keys"
        onToggleSidebar={onToggleSidebar}
      />

      <div className="p-4">
        {alert && (
          <div className={`alert alert-${alert.type} d-flex justify-content-between align-items-center`}>
            <span>{alert.text}</span>
            <button type="button" className="btn-close" onClick={() => setAlert(null)}></button>
          </div>
        )}

        {currentMeta && (
          <div className="cf-card mb-4">
            <div className="cf-card-body d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div>
                <div className="small text-muted">Current Active AI Engine</div>
                <div className="fw-bold fs-5 text-capitalize">
                  <i className="bi bi-cpu text-success me-2"></i>
                  {currentMeta.activeProvider} ({currentMeta.toolModel})
                </div>
              </div>
              <div className="d-flex flex-wrap gap-2">
                <span className={`badge ${currentMeta.mode === 'live' ? 'bg-success' : 'bg-warning text-dark'}`}>
                  {currentMeta.mode === 'live' ? 'LIVE API MODE' : 'OFFLINE GROUNDED FALLBACK'}
                </span>
                <span className="badge bg-light text-dark border">
                  Key: {currentMeta.hasApiKey ? `${currentMeta.apiKeyMasked} (${currentMeta.keySource})` : 'Not Set'}
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="cf-card">
          <div className="cf-card-header">
            <h6 className="mb-0 fw-bold">Configure AI Provider & Model Router (Layer 7)</h6>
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
