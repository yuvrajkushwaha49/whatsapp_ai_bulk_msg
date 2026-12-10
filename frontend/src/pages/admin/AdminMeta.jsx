import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import api from '../../services/api';
import AiwavoHeader from '../../components/AiwavoHeader';

export default function AdminMeta() {
  const { onToggleSidebar } = useOutletContext() || {};

  const [metaConfig, setMetaConfig] = useState({
    metaAppId: '',
    metaAppSecret: '',
    embeddedSignupConfigId: '',
    graphApiVersion: 'v21.0',
    webhookVerifyToken: 'campaignflow_secure_webhook_token_2026',
    isEnabled: true,
    useEnvFallback: true
  });
  const [metaConfigStatus, setMetaConfigStatus] = useState(null);
  const [savingMeta, setSavingMeta] = useState(false);
  const [testingMeta, setTestingMeta] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [showSecret, setShowSecret] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Multiple Meta App Profiles State
  const [profileForm, setProfileForm] = useState({
    name: '',
    metaAppId: '',
    metaAppSecret: '',
    embeddedSignupConfigId: '',
    graphApiVersion: 'v21.0',
    webhookVerifyToken: 'campaignflow_secure_webhook_token_2026',
    enabled: true,
    isDefault: true
  });
  const [addingProfile, setAddingProfile] = useState(false);
  const [testingProfile, setTestingProfile] = useState(false);

  const handleTestProfileForm = async () => {
    setTestingProfile(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await api.post('/admin/meta-integration/test', {
        metaAppId: profileForm.metaAppId,
        metaAppSecret: profileForm.metaAppSecret,
        graphApiVersion: profileForm.graphApiVersion
      });
      const d = res.data?.data;
      if (d?.success) {
        setFeedback({ type: 'success', text: `✅ Meta App Verified! Connected as "${d.appName}" (${d.appId}).` });
      } else {
        setFeedback({ type: 'warning', text: d?.message || 'Meta App verification failed.' });
      }
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Meta App verification failed.' });
    } finally {
      setTestingProfile(false);
    }
  };

  const handleAddProfile = async (e) => {
    e.preventDefault();
    setAddingProfile(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await api.post('/admin/meta-integration/profiles', profileForm);
      const d = res.data?.data;
      setProfileForm({
        name: '',
        metaAppId: '',
        metaAppSecret: '',
        embeddedSignupConfigId: '',
        graphApiVersion: 'v21.0',
        webhookVerifyToken: 'campaignflow_secure_webhook_token_2026',
        enabled: true,
        isDefault: false
      });
      setFeedback({
        type: 'success',
        text: `✅ Meta App Profile verified & added! Connected as "${d?.verification?.appName || 'Meta App'}".`
      });
      await fetchPlatformMetaConfig();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to verify & add Meta App profile.' });
    } finally {
      setAddingProfile(false);
    }
  };

  const handleToggleProfile = async (profile) => {
    setFeedback({ type: '', text: '' });
    try {
      await api.patch(`/admin/meta-integration/profiles/${profile.id}`, {
        enabled: !profile.enabled
      });
      await fetchPlatformMetaConfig();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to update Meta App profile.' });
    }
  };

  const handleSetDefaultProfile = async (profile) => {
    setFeedback({ type: '', text: '' });
    try {
      await api.patch(`/admin/meta-integration/profiles/${profile.id}`, {
        isDefault: true
      });
      setFeedback({ type: 'success', text: `"${profile.name}" set as Primary Active Meta App.` });
      await fetchPlatformMetaConfig();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to set default Meta App profile.' });
    }
  };

  const handleDeleteProfile = async (profileId) => {
    setFeedback({ type: '', text: '' });
    try {
      await api.delete(`/admin/meta-integration/profiles/${profileId}`);
      setFeedback({ type: 'success', text: 'Meta App profile deleted.' });
      await fetchPlatformMetaConfig();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to delete Meta App profile.' });
    }
  };

  const fetchPlatformMetaConfig = async () => {
    try {
      const res = await api.get('/admin/meta-integration');
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        setMetaConfigStatus(d);
        setMetaConfig({
          metaAppId: d.metaAppId || '',
          metaAppSecret: '',
          embeddedSignupConfigId: d.embeddedSignupConfigId || '',
          graphApiVersion: d.graphApiVersion || 'v21.0',
          webhookVerifyToken: d.webhookVerifyToken || 'campaignflow_secure_webhook_token_2026',
          isEnabled: d.isEnabled !== undefined ? d.isEnabled : true,
          useEnvFallback: d.useEnvFallback !== undefined ? d.useEnvFallback : true
        });
      }
    } catch (err) {
      console.warn('Failed to load platform meta config', err);
    }
  };

  useEffect(() => {
    fetchPlatformMetaConfig();
  }, []);

  const handleToggleEnvFallback = async (checked) => {
    const updated = { ...metaConfig, useEnvFallback: checked };
    setMetaConfig(updated);
    try {
      const res = await api.post('/admin/meta-integration', updated);
      if (res.data?.success) {
        setFeedback({
          type: 'success',
          text: checked
            ? 'Server .env mode enabled: System will now use backend/.env credentials by default.'
            : 'Database-only mode enabled: System will strictly use database credentials only.'
        });
        fetchPlatformMetaConfig();
      }
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to update environment fallback setting.' });
    }
  };

  const handleSaveMetaConfig = async (e) => {
    e.preventDefault();
    setSavingMeta(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await api.post('/admin/meta-integration', metaConfig);
      if (res.data?.success) {
        setFeedback({ type: 'success', text: 'Platform Meta Developer App configuration saved and encrypted at rest!' });
        fetchPlatformMetaConfig();
      }
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to save Meta configuration.' });
    } finally {
      setSavingMeta(false);
    }
  };

  const handleTestMetaConnection = async () => {
    setTestingMeta(true);
    setTestResult(null);
    setFeedback({ type: '', text: '' });
    try {
      const res = await api.post('/admin/meta-integration/test', {
        metaAppId: metaConfig.metaAppId,
        metaAppSecret: metaConfig.metaAppSecret,
        graphApiVersion: metaConfig.graphApiVersion
      });
      setTestResult(res.data?.data);
      if (res.data?.data?.success) {
        setFeedback({ type: 'success', text: `✅ Meta Graph API connection verified! Connected as "${res.data.data.appName}".` });
      } else {
        setFeedback({ type: 'warning', text: `Verification failed: ${res.data?.data?.message}` });
      }
      fetchPlatformMetaConfig();
    } catch (err) {
      const msg = err.response?.data?.message || 'Meta API verification failed';
      setTestResult({ success: false, message: msg });
      setFeedback({ type: 'danger', text: msg });
    } finally {
      setTestingMeta(false);
    }
  };

  const webhookCallbackUrl = `${window.location.origin.replace('5173', '5000').replace('5174', '5000')}/api/webhooks/whatsapp`;

  return (
    <div>
      <AiwavoHeader
        title="Meta Platform Developer App Integration"
        subtitle="Configure the shared Meta App for Multi-Tenant Embedded Signup & Graph API"
        onToggleSidebar={onToggleSidebar}
      />

      <div className="p-4">
        {feedback.text && (
          <div className={`alert alert-${feedback.type} alert-dismissible fade show mb-4 shadow-sm`} role="alert">
            {feedback.text}
            <button type="button" className="btn-close" onClick={() => setFeedback({ type: '', text: '' })}></button>
          </div>
        )}

        <div className="row g-4">
          <div className="col-12 col-lg-7">
            {/* Multiple Platform Meta App Profiles */}
            <div className="cf-card mb-4">
              <div className="cf-card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div>
                  <h5 className="mb-0 fw-bold">Multiple Meta App Profiles</h5>
                  <p className="text-muted small mb-0">
                    Add multiple Meta Apps, toggle ON/OFF, and choose which one is active. If all are OFF, default <code>.env</code> is used automatically.
                  </p>
                </div>
                <span className={`badge ${metaConfigStatus?.activeSource === 'profile' ? 'bg-success' : 'bg-info text-dark'}`}>
                  {metaConfigStatus?.activeSource === 'profile'
                    ? `Active: ${metaConfigStatus.activeProfileName} (${metaConfigStatus.metaAppId})`
                    : `Default .env Active (${metaConfigStatus?.metaAppId || '—'})`}
                </span>
              </div>
              <div className="cf-card-body">
                <form onSubmit={handleAddProfile} className="border rounded p-3 bg-light mb-3">
                  <div className="small fw-bold mb-2">Add Meta App Profile (Verified Live Before Saving)</div>
                  <div className="row g-2">
                    <div className="col-md-4">
                      <label className="form-label small mb-1">Profile Name</label>
                      <input
                        className="form-control form-control-sm"
                        placeholder="e.g. CampaignFlow Live"
                        value={profileForm.name}
                        onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small mb-1">Meta App ID</label>
                      <input
                        className="form-control form-control-sm font-monospace"
                        placeholder="e.g. 1165054629187576"
                        value={profileForm.metaAppId}
                        onChange={(e) => setProfileForm({ ...profileForm, metaAppId: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small mb-1">Meta App Secret</label>
                      <input
                        type="password"
                        className="form-control form-control-sm font-monospace"
                        placeholder="Paste App Secret"
                        value={profileForm.metaAppSecret}
                        onChange={(e) => setProfileForm({ ...profileForm, metaAppSecret: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small mb-1">Embedded Signup Config ID</label>
                      <input
                        className="form-control form-control-sm font-monospace"
                        placeholder="e.g. 1153688433853632"
                        value={profileForm.embeddedSignupConfigId}
                        onChange={(e) => setProfileForm({ ...profileForm, embeddedSignupConfigId: e.target.value })}
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small mb-1">Graph Version</label>
                      <input
                        className="form-control form-control-sm font-monospace"
                        value={profileForm.graphApiVersion}
                        onChange={(e) => setProfileForm({ ...profileForm, graphApiVersion: e.target.value })}
                      />
                    </div>
                    <div className="col-md-5">
                      <label className="form-label small mb-1">Webhook Verify Token</label>
                      <input
                        className="form-control form-control-sm font-monospace"
                        value={profileForm.webhookVerifyToken}
                        onChange={(e) => setProfileForm({ ...profileForm, webhookVerifyToken: e.target.value })}
                      />
                    </div>
                    <div className="col-12 d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2">
                      <div className="d-flex gap-3">
                        <label className="form-check small mb-0">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={profileForm.enabled}
                            onChange={(e) => setProfileForm({ ...profileForm, enabled: e.target.checked })}
                          />
                          <span className="form-check-label">Enabled (ON)</span>
                        </label>
                        <label className="form-check small mb-0">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={profileForm.isDefault}
                            onChange={(e) => setProfileForm({ ...profileForm, isDefault: e.target.checked })}
                          />
                          <span className="form-check-label">Set as Primary Default</span>
                        </label>
                      </div>
                      <div className="d-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={handleTestProfileForm}
                          disabled={testingProfile || addingProfile || !profileForm.metaAppId || !profileForm.metaAppSecret}
                        >
                          <i className="bi bi-plug me-1"></i>
                          {testingProfile ? 'Testing...' : 'Test Key'}
                        </button>
                        <button type="submit" className="btn btn-sm btn-success" disabled={addingProfile || testingProfile}>
                          <i className="bi bi-plus-circle me-1"></i>
                          {addingProfile ? 'Verifying & Adding...' : 'Verify & Add Meta App'}
                        </button>
                      </div>
                    </div>
                  </div>
                </form>

                {metaConfigStatus?.activeSource === 'env' && (metaConfigStatus?.profiles?.length || 0) > 0 && (
                  <div className="alert alert-info py-2 px-3 small mb-2">
                    <i className="bi bi-info-circle me-1"></i>
                    All saved profiles are currently <strong>OFF</strong> — system is automatically using <strong>Server .env (Default)</strong>.
                  </div>
                )}
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead>
                      <tr className="small text-muted">
                        <th>Profile</th>
                        <th>App ID / Config ID</th>
                        <th>Secret</th>
                        <th>Use (ON/OFF)</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(metaConfigStatus?.profiles || []).map((p) => (
                        <tr key={p.id} className="small">
                          <td>
                            <div className="fw-semibold">
                              {p.name}
                              {p.isDefault && <span className="badge bg-primary ms-1">Default</span>}
                              {p.isActive && <span className="badge bg-success ms-1">ACTIVE</span>}
                            </div>
                          </td>
                          <td className="font-monospace">
                            <div>{p.metaAppId}</div>
                            {p.embeddedSignupConfigId && (
                              <div className="text-muted" style={{ fontSize: 11 }}>Cfg: {p.embeddedSignupConfigId}</div>
                            )}
                          </td>
                          <td className="font-monospace">{p.appSecretMasked}</td>
                          <td>
                            <div className="form-check form-switch mb-0">
                              <input
                                className="form-check-input"
                                type="checkbox"
                                checked={p.enabled}
                                onChange={() => handleToggleProfile(p)}
                              />
                            </div>
                          </td>
                          <td className="text-end">
                            {!p.isDefault && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-success me-1"
                                onClick={() => handleSetDefaultProfile(p)}
                              >
                                Set Default
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() => handleDeleteProfile(p.id)}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                      {metaConfigStatus?.envDefault && (
                        <tr className="small table-light">
                          <td>
                            <div className="fw-semibold">
                              {metaConfigStatus.envDefault.name}
                              <span className="badge bg-secondary ms-1">.env</span>
                              {metaConfigStatus.envDefault.isActive && (
                                <span className="badge bg-success ms-1">ACTIVE</span>
                              )}
                            </div>
                          </td>
                          <td className="font-monospace">
                            <div>{metaConfigStatus.envDefault.metaAppId || '—'}</div>
                            {metaConfigStatus.envDefault.embeddedSignupConfigId && (
                              <div className="text-muted" style={{ fontSize: 11 }}>
                                Cfg: {metaConfigStatus.envDefault.embeddedSignupConfigId}
                              </div>
                            )}
                          </td>
                          <td className="font-monospace">{metaConfigStatus.envDefault.appSecretMasked}</td>
                          <td>
                            <span className={`badge ${metaConfigStatus.envDefault.isActive ? 'bg-success-subtle text-success border border-success' : 'bg-light text-muted border'}`}>
                              {metaConfigStatus.envDefault.isActive ? 'Fallback Active' : 'Auto Standby'}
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
              </div>
            </div>

            <div className="cf-card mb-4">
              <div className="cf-card-header d-flex align-items-center justify-content-between">
                <div>
                  <h5 className="mb-0 fw-bold">Platform Meta App Configuration</h5>
                  <p className="text-muted small mb-0">Common Meta Developer App credentials shared across all client tenants</p>
                </div>
                <span className={`badge ${metaConfigStatus?.readinessStatus === 'ready' ? 'bg-success' : 'bg-warning text-dark'}`}>
                  {metaConfigStatus?.readinessStatus === 'ready' ? 'READY FOR CLIENTS' : 'CONFIG NEEDED'}
                </span>
              </div>

              <div className="cf-card-body">
                <form onSubmit={handleSaveMetaConfig}>
                  <div className="mb-3">
                    <label className="form-label small fw-bold">Meta App ID <span className="text-danger">*</span></label>
                    <input
                      type="text"
                      className="form-control font-monospace"
                      placeholder="e.g. 1504824461464867"
                      value={metaConfig.metaAppId}
                      onChange={(e) => setMetaConfig({ ...metaConfig, metaAppId: e.target.value })}
                      required
                    />
                    <div className="form-text small">Meta Developer Dashboard → App Settings → Basic → App ID</div>
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-bold">Meta App Secret <span className="text-danger">*</span></label>
                    <div className="input-group">
                      <input
                        type={showSecret ? 'text' : 'password'}
                        className="form-control font-monospace"
                        placeholder={metaConfigStatus?.appSecretConfigured ? '•••••••••••••••••••••••• (Encrypted at Rest)' : 'Paste 32-character Meta App Secret'}
                        value={metaConfig.metaAppSecret}
                        onChange={(e) => setMetaConfig({ ...metaConfig, metaAppSecret: e.target.value })}
                      />
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={() => setShowSecret(!showSecret)}
                      >
                        <i className={`bi bi-eye${showSecret ? '-slash' : ''}`}></i>
                      </button>
                    </div>
                    <div className="form-text small">Encrypted using AES-256 at rest. Never exposed in plain text.</div>
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-bold">Embedded Signup Configuration ID (Optional)</label>
                    <input
                      type="text"
                      className="form-control font-monospace"
                      placeholder="e.g. 1153688433853632"
                      value={metaConfig.embeddedSignupConfigId}
                      onChange={(e) => setMetaConfig({ ...metaConfig, embeddedSignupConfigId: e.target.value })}
                    />
                    <div className="form-text small">Meta WhatsApp → Quickstart / Configuration ID for the embedded onboarding popup.</div>
                  </div>

                  <div className="row g-3 mb-3">
                    <div className="col-sm-6">
                      <label className="form-label small fw-bold">Graph API Version</label>
                      <input
                        type="text"
                        className="form-control font-monospace"
                        value={metaConfig.graphApiVersion}
                        onChange={(e) => setMetaConfig({ ...metaConfig, graphApiVersion: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-sm-6">
                      <label className="form-label small fw-bold">Webhook Verify Token</label>
                      <input
                        type="text"
                        className="form-control font-monospace"
                        value={metaConfig.webhookVerifyToken}
                        onChange={(e) => setMetaConfig({ ...metaConfig, webhookVerifyToken: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  <div className="mb-3">
                    <div className="form-check form-switch">
                      <input
                        className="form-check-input"
                        type="checkbox"
                        role="switch"
                        id="enableMetaIntegration"
                        checked={metaConfig.isEnabled}
                        onChange={(e) => setMetaConfig({ ...metaConfig, isEnabled: e.target.checked })}
                      />
                      <label className="form-check-label small fw-bold" htmlFor="enableMetaIntegration">
                        Enable Platform Meta Integration for Clients
                      </label>
                    </div>
                  </div>

                  <div className="mb-4 p-3 rounded-3 border bg-light-subtle">
                    <div className="form-check form-switch mb-1">
                      <input
                        className="form-check-input"
                        type="checkbox"
                        role="switch"
                        id="useEnvFallbackToggle"
                        checked={metaConfig.useEnvFallback}
                        onChange={(e) => handleToggleEnvFallback(e.target.checked)}
                      />
                      <label className="form-check-label small fw-bold" htmlFor="useEnvFallbackToggle">
                        Use Server .env Credentials by Default (Environment Fallback)
                      </label>
                    </div>
                    <div className="form-text small">
                      {metaConfig.useEnvFallback ? (
                        <span className="text-success d-flex align-items-center gap-1 mt-1">
                          <i className="bi bi-check-circle-fill"></i>
                          <span><strong>ON:</strong> System always prioritizes and uses server <code>backend/.env</code> credentials by default.</span>
                        </span>
                      ) : (
                        <span className="text-secondary d-flex align-items-center gap-1 mt-1">
                          <i className="bi bi-slash-circle-fill"></i>
                          <span><strong>OFF:</strong> Strictly use database credentials only. Server <code>.env</code> file is completely ignored.</span>
                        </span>
                      )}
                    </div>
                    {metaConfigStatus?.activeSource && (
                      <div className="mt-2 pt-2 border-top d-flex align-items-center gap-2">
                        <span className="text-muted small">Current Active Source:</span>
                        <span className={`badge ${metaConfigStatus.activeSource === 'database' ? 'bg-primary' : 'bg-info text-dark'}`}>
                          {metaConfigStatus.activeSource === 'database' ? 'Database (Saved Here)' : 'Server .env File'}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="d-flex gap-2">
                    <button
                      type="submit"
                      disabled={savingMeta}
                      className="btn btn-primary d-flex align-items-center gap-2"
                    >
                      {savingMeta ? (
                        <>
                          <span className="spinner-border spinner-border-sm" role="status"></span>
                          <span>Saving Encrypted...</span>
                        </>
                      ) : (
                        <>
                          <i className="bi bi-shield-lock-fill"></i>
                          <span>Save & Encrypt Config</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={testingMeta || !metaConfig.metaAppId}
                      onClick={handleTestMetaConnection}
                      className="btn btn-outline-secondary d-flex align-items-center gap-2"
                    >
                      {testingMeta ? (
                        <>
                          <span className="spinner-border spinner-border-sm" role="status"></span>
                          <span>Testing Connection...</span>
                        </>
                      ) : (
                        <>
                          <i className="bi bi-lightning-charge"></i>
                          <span>Test Meta Graph API</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {testResult && (
                  <div className={`mt-4 p-3 rounded-3 border ${testResult.success ? 'bg-success-subtle border-success' : 'bg-danger-subtle border-danger'}`}>
                    <div className="d-flex align-items-center gap-2 mb-1">
                      <i className={`bi ${testResult.success ? 'bi-check-circle-fill text-success' : 'bi-x-circle-fill text-danger'} fs-5`}></i>
                      <strong className={testResult.success ? 'text-success' : 'text-danger'}>
                        {testResult.success ? 'Meta API Connection Successful!' : 'Connection Test Failed'}
                      </strong>
                    </div>
                    <div className="small text-muted mb-2">{testResult.message}</div>
                    {testResult.appId && (
                      <div className="font-monospace small bg-white p-2 rounded border">
                        <div><strong>App Name:</strong> {testResult.appName}</div>
                        <div><strong>App ID:</strong> {testResult.appId}</div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="col-12 col-lg-5">
            {/* Meta Webhook Endpoint */}
            <div className="cf-card mb-4">
              <div className="cf-card-header">
                <h6 className="mb-0 fw-bold">Platform Webhook Callback URL</h6>
              </div>
              <div className="cf-card-body">
                <p className="text-muted small mb-2">Configure this URL in Meta Developer Dashboard → WhatsApp → Configuration:</p>
                <div className="input-group mb-3">
                  <input
                    type="text"
                    className="form-control font-monospace small bg-light"
                    value={webhookCallbackUrl}
                    readOnly
                  />
                  <button
                    className="btn btn-outline-secondary"
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(webhookCallbackUrl);
                      alert('Webhook URL copied to clipboard!');
                    }}
                    title="Copy URL"
                  >
                    <i className="bi bi-clipboard"></i>
                  </button>
                </div>

                <div className="p-3 bg-light rounded-3 border">
                  <div className="fw-bold small text-dark mb-1">Webhook Fields to Subscribe:</div>
                  <div className="d-flex flex-wrap gap-1">
                    {['messages', 'message_template_status_update', 'account_update', 'phone_number_name_update'].map(f => (
                      <span key={f} className="badge bg-secondary font-monospace" style={{ fontSize: '0.72rem' }}>{f}</span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Valid OAuth Redirect URIs */}
            <div className="cf-card mb-4">
              <div className="cf-card-header d-flex align-items-center justify-content-between">
                <h6 className="mb-0 fw-bold">Valid OAuth Redirect URIs</h6>
                <span className="badge bg-danger-subtle text-danger border border-danger-subtle">Required by Meta</span>
              </div>
              <div className="cf-card-body">
                <div className="alert alert-warning border border-warning-subtle p-2 mb-3 small">
                  <i className="bi bi-exclamation-triangle-fill me-1"></i>
                  <strong>Avoid URL Blocked Error:</strong> If Meta displays <em>"URL Blocked: This redirect failed because the redirect URI is not whitelisted"</em>, you must whitelist this URL in your Meta App.
                </div>
                <p className="text-muted small mb-2">
                  Go to <strong>Meta Developer Dashboard → Products → Facebook Login for Business → Settings</strong> and add this URL to <strong>Valid OAuth Redirect URIs</strong>:
                </p>
                <div className="input-group mb-3">
                  <input
                    type="text"
                    className="form-control font-monospace small bg-light"
                    value={`${window.location.origin}/whatsapp/callback`}
                    readOnly
                  />
                  <button
                    className="btn btn-outline-secondary"
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}/whatsapp/callback`);
                      alert('Redirect URI copied to clipboard!');
                    }}
                    title="Copy Redirect URI"
                  >
                    <i className="bi bi-clipboard"></i>
                  </button>
                </div>

                <div className="small text-muted border-top pt-2">
                  <div className="fw-bold mb-1">Also verify in Meta Dashboard:</div>
                  <ul className="ps-3 mb-0 small text-secondary">
                    <li>Client OAuth Login: <strong className="text-success">Yes / ON</strong></li>
                    <li>Web OAuth Login: <strong className="text-success">Yes / ON</strong></li>
                    <li>App Domains (App Settings → Basic): <code>{window.location.hostname}</code></li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

