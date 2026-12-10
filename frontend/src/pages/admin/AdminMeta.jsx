import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import api from '../../services/api';
import AiwavoHeader from '../../components/AiwavoHeader';

export default function AdminMeta() {
  const { onToggleSidebar } = useOutletContext() || {};

  const [metaConfigStatus, setMetaConfigStatus] = useState(null);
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
    isDefault: false
  });
  const [addingProfile, setAddingProfile] = useState(false);
  const [testingProfile, setTestingProfile] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [modalFeedback, setModalFeedback] = useState({ type: '', text: '' });

  const openAddProfileModal = () => {
    setModalFeedback({ type: '', text: '' });
    setShowAddModal(true);
  };

  const handleTestProfileForm = async () => {
    setTestingProfile(true);
    setModalFeedback({ type: '', text: '' });
    try {
      const res = await api.post('/admin/meta-integration/test', {
        metaAppId: profileForm.metaAppId,
        metaAppSecret: profileForm.metaAppSecret,
        graphApiVersion: profileForm.graphApiVersion
      });
      const d = res.data?.data;
      if (d?.success) {
        setModalFeedback({ type: 'success', text: `✅ Meta App Verified! Connected as "${d.appName}" (${d.appId}).` });
      } else {
        setModalFeedback({ type: 'warning', text: d?.message || 'Meta App verification failed.' });
      }
    } catch (err) {
      setModalFeedback({ type: 'danger', text: err.response?.data?.message || 'Meta App verification failed.' });
    } finally {
      setTestingProfile(false);
    }
  };

  const handleAddProfile = async (e) => {
    e.preventDefault();
    setAddingProfile(true);
    setModalFeedback({ type: '', text: '' });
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
      setShowAddModal(false);
      setFeedback({
        type: 'success',
        text: `✅ Meta App Profile verified & added! Connected as "${d?.verification?.appName || 'Meta App'}".`
      });
      await fetchPlatformMetaConfig();
    } catch (err) {
      setModalFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to verify & add Meta App profile.' });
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
        setMetaConfigStatus(res.data.data);
      }
    } catch (err) {
      console.warn('Failed to load platform meta config', err);
    }
  };

  useEffect(() => {
    fetchPlatformMetaConfig();
  }, []);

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
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <span className={`badge ${metaConfigStatus?.activeSource === 'profile' ? 'bg-success' : 'bg-info text-dark'}`}>
                    {metaConfigStatus?.activeSource === 'profile'
                      ? `Active: ${metaConfigStatus.activeProfileName} (${metaConfigStatus.metaAppId})`
                      : `Default .env Active (${metaConfigStatus?.metaAppId || '—'})`}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm btn-success"
                    onClick={openAddProfileModal}
                  >
                    <i className="bi bi-plus-circle me-1"></i>
                    Add Meta App
                  </button>
                </div>
              </div>
              <div className="cf-card-body">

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
                              {p.isDefault && p.enabled && <span className="badge bg-primary ms-1">Default</span>}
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

      {/* Add Meta App Profile Modal Popup */}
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
          onClick={() => !addingProfile && setShowAddModal(false)}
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
                  Add Meta App Profile (Verified Live Before Saving)
                </h5>
                <div className="small text-muted">Meta Graph API credentials are tested live and AES-256 encrypted.</div>
              </div>
              <button
                type="button"
                className="btn-close"
                disabled={addingProfile}
                onClick={() => setShowAddModal(false)}
              />
            </div>

            <form onSubmit={handleAddProfile}>
              <div className="p-4">
                {modalFeedback.text && (
                  <div className={`alert alert-${modalFeedback.type} py-2 px-3 small mb-3`}>
                    {modalFeedback.text}
                  </div>
                )}

                <div className="row g-3">
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold mb-1">Profile Name <span className="text-danger">*</span></label>
                    <input
                      className="form-control form-control-sm"
                      placeholder="e.g. CampaignFlow Live"
                      value={profileForm.name}
                      onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold mb-1">Meta App ID <span className="text-danger">*</span></label>
                    <input
                      className="form-control form-control-sm font-monospace"
                      name="meta_app_id_profile"
                      autoComplete="off"
                      placeholder="e.g. 1165054629187576"
                      value={profileForm.metaAppId}
                      onChange={(e) => setProfileForm({ ...profileForm, metaAppId: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold mb-1">Meta App Secret <span className="text-danger">*</span></label>
                    <input
                      type="password"
                      className="form-control form-control-sm font-monospace"
                      name="meta_app_secret_profile"
                      autoComplete="new-password"
                      placeholder="Paste App Secret"
                      value={profileForm.metaAppSecret}
                      onChange={(e) => setProfileForm({ ...profileForm, metaAppSecret: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold mb-1">Embedded Signup Config ID</label>
                    <input
                      className="form-control form-control-sm font-monospace"
                      placeholder="e.g. 1153688433853632"
                      value={profileForm.embeddedSignupConfigId}
                      onChange={(e) => setProfileForm({ ...profileForm, embeddedSignupConfigId: e.target.value })}
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label small fw-semibold mb-1">Graph Version</label>
                    <input
                      className="form-control form-control-sm font-monospace"
                      value={profileForm.graphApiVersion}
                      onChange={(e) => setProfileForm({ ...profileForm, graphApiVersion: e.target.value })}
                    />
                  </div>
                  <div className="col-md-8">
                    <label className="form-label small fw-semibold mb-1">Webhook Verify Token</label>
                    <input
                      className="form-control form-control-sm font-monospace"
                      value={profileForm.webhookVerifyToken}
                      onChange={(e) => setProfileForm({ ...profileForm, webhookVerifyToken: e.target.value })}
                    />
                  </div>
                  <div className="col-12 d-flex flex-wrap gap-4 pt-1">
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
                </div>
              </div>

              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 px-4 py-3 border-top bg-light">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={handleTestProfileForm}
                  disabled={testingProfile || addingProfile || !profileForm.metaAppId || !profileForm.metaAppSecret}
                >
                  <i className="bi bi-plug me-1"></i>
                  {testingProfile ? 'Testing...' : 'Test Key'}
                </button>
                <div className="d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    disabled={addingProfile}
                    onClick={() => setShowAddModal(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-sm btn-success fw-semibold" disabled={addingProfile || testingProfile}>
                    <i className="bi bi-plus-circle me-1"></i>
                    {addingProfile ? 'Verifying & Adding...' : 'Verify & Add Meta App'}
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

