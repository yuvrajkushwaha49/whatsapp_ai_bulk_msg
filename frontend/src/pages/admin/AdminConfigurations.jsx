import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useOutletContext } from 'react-router-dom';
import api from '../../services/api';
import AiwavoHeader from '../../components/AiwavoHeader';
import '../../styles/adminDashboard.css';

const CONFIG_SECTIONS = [
  {
    key: 'general',
    title: 'General',
    icon: 'bi-sliders',
    desc: 'Application-wide preferences.',
    to: '/admin/settings/general'
  },
  {
    key: 'meta',
    title: 'Meta Platform',
    icon: 'bi-facebook',
    desc: 'WhatsApp Business API app credentials and connection test.',
    to: '/admin/meta'
  },
  {
    key: 'webhooks',
    title: 'Webhooks',
    icon: 'bi-lightning-charge-fill',
    desc: 'Meta webhook delivery status and recent events.',
    to: '/admin/settings/webhooks'
  },
  {
    key: 'email',
    title: 'Email Service',
    icon: 'bi-envelope',
    desc: 'Outgoing email provider, SMTP/Brevo credentials, and test email.',
    to: '/admin/settings/email'
  },
  {
    key: 'leads',
    title: 'Lead Management',
    icon: 'bi-funnel',
    desc: 'Lead statuses, sources and capture keywords â€” platform defaults or per company.',
    to: '/admin/settings/leads'
  },
  {
    key: 'security',
    title: 'Security',
    icon: 'bi-shield',
    desc: 'Platform security settings.',
    to: '/admin/settings/security'
  },
  {
    key: 'maintenance',
    title: 'Maintenance',
    icon: 'bi-wrench',
    desc: 'Maintenance mode and system upkeep.',
    to: '/admin/settings/maintenance'
  }
];

function formatHealthDate(dateInput) {
  if (!dateInput) return 'Never';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return 'Never';
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

export default function AdminConfigurations() {
  const { section } = useParams();
  const navigate = useNavigate();
  const { onToggleSidebar } = useOutletContext() || {};
  const activeSection = section || 'overview';

  const [settings, setSettings] = useState(null);
  const [systemHealth, setSystemHealth] = useState(null);
  const [refreshingHealth, setRefreshingHealth] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState(null);
  const [refreshingWebhook, setRefreshingWebhook] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [showSmtpPassword, setShowSmtpPassword] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState(null);
  const [lmTab, setLmTab] = useState('statuses');
  const [lmCompanyId, setLmCompanyId] = useState('');
  const [lmCompanies, setLmCompanies] = useState([]);
  const [lmConfig, setLmConfig] = useState({ statuses: [], sources: [], captureKeywords: [] });
  const [lmSaving, setLmSaving] = useState(false);
  const [lmModal, setLmModal] = useState(null); // { mode: 'add' | 'edit', tab, item: { id, name, order, color, locked } }
  const [securityOverview, setSecurityOverview] = useState(null);
  const [forcingLogout, setForcingLogout] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const fetchSystemHealth = async (showSpinner = false) => {
    try {
      if (showSpinner) setRefreshingHealth(true);
      const res = await api.get('/admin/system-health');
      if (res.data?.success) {
        setSystemHealth(res.data.data);
      }
    } catch (err) {
      console.error('Failed to fetch system health:', err);
    } finally {
      setRefreshingHealth(false);
    }
  };

  const fetchWebhookStatus = async (showSpinner = false) => {
    try {
      if (showSpinner) setRefreshingWebhook(true);
      const res = await api.get('/admin/webhooks-status');
      if (res.data?.success) {
        setWebhookStatus(res.data.data);
      }
    } catch (err) {
      console.error('Failed to fetch webhook status:', err);
    } finally {
      setRefreshingWebhook(false);
    }
  };

  const fetchLeadManagement = async (companyId = lmCompanyId) => {
    try {
      const query = companyId ? `?businessId=${companyId}` : '';
      const res = await api.get(`/admin/lead-management${query}`);
      if (res.data?.success && res.data.data?.config) {
        setLmConfig(res.data.data.config);
      }
    } catch (err) {
      console.error('Failed to fetch lead management config:', err);
    }
  };

  const fetchSecurityOverview = async () => {
    try {
      const res = await api.get('/admin/security/overview');
      if (res.data?.success) {
        setSecurityOverview(res.data.data);
      }
    } catch (err) {
      console.error('Failed to fetch security overview:', err);
    }
  };

  const loadSettings = async () => {
    try {
      setLoading(true);
      const [settingsRes, healthRes, webhookRes, lmRes, bizRes, secRes] = await Promise.all([
        api.get('/admin/platform-settings'),
        api.get('/admin/system-health').catch(() => ({ data: null })),
        api.get('/admin/webhooks-status').catch(() => ({ data: null })),
        api.get('/admin/lead-management').catch(() => ({ data: null })),
        api.get('/admin/businesses').catch(() => ({ data: null })),
        api.get('/admin/security/overview').catch(() => ({ data: null }))
      ]);
      if (settingsRes.data?.success) {
        setSettings(settingsRes.data.data);
        setTestEmailTo((prev) => prev || settingsRes.data.data?.email?.fromEmail || '');
      }
      if (healthRes.data?.success) {
        setSystemHealth(healthRes.data.data);
      }
      if (webhookRes.data?.success) {
        setWebhookStatus(webhookRes.data.data);
      }
      if (lmRes.data?.success && lmRes.data.data?.config) {
        setLmConfig(lmRes.data.data.config);
      }
      if (bizRes.data?.success) {
        setLmCompanies(bizRes.data.data?.businesses || bizRes.data.data || []);
      }
      if (secRes.data?.success) {
        setSecurityOverview(secRes.data.data);
      }
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Failed to load platform configurations' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await api.put('/admin/platform-settings', settings);
      if (res.data?.success) {
        setFeedback({ type: 'success', text: 'Platform configuration saved successfully!' });
        setSettings(res.data.data);
        fetchSecurityOverview();
      }
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Failed to save configuration' });
    } finally {
      setSaving(false);
    }
  };

  const handleResetEmail = async () => {
    setFeedback({ type: '', text: '' });
    setTestEmailResult(null);
    await loadSettings();
  };

  const handleSendTestEmail = async (e) => {
    e.preventDefault();
    setSendingTestEmail(true);
    setTestEmailResult(null);
    try {
      const res = await api.post('/admin/email-test', { to: testEmailTo });
      if (res.data?.success) {
        setTestEmailResult({
          success: true,
          message: `Test email sent to ${res.data.data?.to || testEmailTo} via ${res.data.data?.provider || 'Email Service'}.`
        });
      }
    } catch (err) {
      setTestEmailResult({
        success: false,
        message: err.response?.data?.message || err.message || 'Failed to send test email.'
      });
    } finally {
      setSendingTestEmail(false);
    }
  };

  const persistLeadManagement = async (nextConfig) => {
    setLmSaving(true);
    try {
      const res = await api.put('/admin/lead-management', {
        businessId: lmCompanyId ? Number(lmCompanyId) : null,
        ...nextConfig
      });
      if (res.data?.success && res.data.data?.config) {
        setLmConfig(res.data.data.config);
        setFeedback({ type: 'success', text: 'Lead management updated successfully.' });
      }
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Failed to save lead management settings.' });
    } finally {
      setLmSaving(false);
    }
  };

  const handleOpenLmAdd = () => {
    const currentList = lmConfig[lmTab] || [];
    const nextOrder = currentList.length > 0 ? Math.max(...currentList.map(i => Number(i.order) || 0)) + 1 : 0;
    setLmModal({
      mode: 'add',
      tab: lmTab,
      item: {
        id: `${lmTab}_${Date.now()}`,
        name: '',
        order: nextOrder,
        color: '#2563eb',
        locked: false
      }
    });
  };

  const handleOpenLmEdit = (item) => {
    setLmModal({
      mode: 'edit',
      tab: lmTab,
      item: { ...item }
    });
  };

  const handleDeleteLmItem = async (item) => {
    if (item.locked) return;
    const currentList = lmConfig[lmTab] || [];
    const nextList = currentList.filter((i) => i.id !== item.id);
    await persistLeadManagement({
      ...lmConfig,
      [lmTab]: nextList
    });
  };

  const handleSaveLmModal = async (e) => {
    e.preventDefault();
    if (!lmModal || !lmModal.item.name.trim()) return;
    const { mode, tab, item } = lmModal;
    const cleaned = {
      ...item,
      name: item.name.trim(),
      order: Number(item.order) || 0
    };
    const currentList = lmConfig[tab] || [];
    const nextList = mode === 'add'
      ? [...currentList, cleaned]
      : currentList.map((existing) => (existing.id === cleaned.id ? cleaned : existing));

    await persistLeadManagement({
      ...lmConfig,
      [tab]: nextList
    });
    setLmModal(null);
  };

  const handleForceLogoutAll = async () => {
    setForcingLogout(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await api.post('/admin/security/force-logout-all');
      if (res.data?.success) {
        setFeedback({
          type: 'success',
          text: `All active user sessions invalidated (Session Epoch v${res.data.data?.tokenVersion || ''}).`
        });
        await fetchSecurityOverview();
      }
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Failed to invalidate active sessions.' });
    } finally {
      setForcingLogout(false);
    }
  };

  const selectedCompanyObj = lmCompanies.find((c) => String(c.id) === String(lmCompanyId));
  const selectedCompanyName =
    selectedCompanyObj?.business_name || selectedCompanyObj?.name || selectedCompanyObj?.company_name || '';

  const updateGroupField = (group, field, value) => {
    setSettings(prev => ({
      ...prev,
      [group]: {
        ...(prev?.[group] || {}),
        [field]: value
      }
    }));
  };

  const activeMeta = CONFIG_SECTIONS.find(s => s.key === activeSection);

  return (
    <div>
      <AiwavoHeader
        title={activeSection === 'overview' ? 'Configuration' : (activeMeta?.title || 'Configuration')}
        subtitle="Manage Global Platform Settings, Meta Platform, Webhooks, Email Service, Leads, Security & Maintenance"
        onToggleSidebar={onToggleSidebar}
      />

      <div className="p-4">
        {feedback.text && (
          <div className={`alert alert-${feedback.type} alert-dismissible fade show mb-4 shadow-sm`} role="alert">
            {feedback.text}
            <button type="button" className="btn-close" onClick={() => setFeedback({ type: '', text: '' })}></button>
          </div>
        )}

        {loading || !settings ? (
          <div className="text-center py-5">
            <div className="spinner-border text-success" role="status"></div>
          </div>
        ) : activeSection === 'overview' ? (
          <div>
            <h2 className="config-page-heading">Configuration</h2>
            <div className="row g-3">
              {CONFIG_SECTIONS.map(item => (
                <div key={item.key} className="col-12 col-md-6 col-xl-4">
                  <div
                    className="config-overview-card"
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(item.to)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') navigate(item.to);
                    }}
                  >
                    <div className="config-card-header-row">
                      <span className="config-card-icon-circle">
                        <i className={`bi ${item.icon}`}></i>
                      </span>
                      <h3 className="config-card-title">{item.title}</h3>
                    </div>
                    <p className="config-card-desc">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : activeSection === 'general' ? (
          <div>
            {/* Configuration - General Live Health Card matching Reference Image */}
            <div className="config-general-card">
              <div className="config-general-header">
                <h2 className="config-general-title">Configuration - General</h2>
                <button
                  type="button"
                  className="config-refresh-btn"
                  disabled={refreshingHealth}
                  onClick={() => fetchSystemHealth(true)}
                >
                  <i className={`bi bi-arrow-clockwise ${refreshingHealth ? 'spinner-border spinner-border-sm' : ''}`}></i>
                  <span>{refreshingHealth ? 'Refreshing...' : 'Refresh'}</span>
                </button>
              </div>

              {/* 1. Scheduler / Cron Health */}
              <div className="config-health-section">
                <h3 className="config-health-subtitle">Scheduler / Cron Health</h3>
                <span className={`config-health-badge ${systemHealth?.scheduler?.color || 'green'}`}>
                  {systemHealth?.scheduler?.status || 'Healthy'}
                </span>
                <div className="config-health-meta">
                  <strong>Last triggered:</strong> {formatHealthDate(systemHealth?.scheduler?.lastTriggeredAt)}
                  {systemHealth?.scheduler?.intervalSeconds ? ` (every ${systemHealth.scheduler.intervalSeconds}s)` : ''}
                </div>
                <p className="config-health-desc">
                  This platform relies on the server background scheduler (<code>campaignScheduler</code> / cron runner) â€” it drives scheduled campaign sending and this heartbeat check itself. A &ldquo;Healthy&rdquo; status means the last check-in was within the last two minutes; &ldquo;Stale&rdquo; means the scheduler was working before but has stopped recently (a crashed process or server restart without workers enabled); &ldquo;Never run&rdquo; means it has not triggered since startup.
                </p>
              </div>

              {/* 2. Queue / Redis */}
              <div className="config-health-section">
                <h3 className="config-health-subtitle">Queue / Redis</h3>
                <span className={`config-health-badge ${systemHealth?.queue?.healthy ? 'green' : 'red'}`}>
                  {systemHealth?.queue?.statusLabel || 'Checking queue status...'}
                </span>
                <div className="config-health-meta">
                  <strong>Waiting:</strong> Incoming messages {systemHealth?.queue?.waiting?.incomingMessages ?? 0} &middot; Campaign sends {systemHealth?.queue?.waiting?.campaignSends ?? 0} &middot; Imports, emails, syncs {systemHealth?.queue?.waiting?.importsEmailsSyncs ?? 0}
                </div>
                <div
                  className="config-health-meta fw-semibold"
                  style={{ color: (systemHealth?.queue?.failedJobs || 0) > 0 ? '#dc2626' : '#0f172a' }}
                >
                  Failed jobs: {systemHealth?.queue?.failedJobs ?? 0}
                </div>
                <div className="config-health-meta">
                  <strong>Last fallback to MySQL:</strong> {systemHealth?.queue?.lastFallbackAt ? formatHealthDate(systemHealth.queue.lastFallbackAt) : 'None recorded'}
                </div>
                <p className="config-health-desc">
                  Background work â€” incoming WhatsApp messages, campaign sends, imports and emails â€” waits in Redis until a worker picks it up. If Redis stops, new work falls back to MySQL automatically (<code>FOR UPDATE SKIP LOCKED</code>) and a worker processes it, so nothing is lost and the app stays up; this panel turns red until Redis is back.
                </p>
              </div>

              {/* 3. Database Backup */}
              <div className="config-health-section">
                <h3 className="config-health-subtitle">Database Backup</h3>
                <span className={`config-health-badge ${systemHealth?.backup?.color || 'amber'}`}>
                  {systemHealth?.backup?.status || 'Unknown'}
                </span>
                <div className="config-health-meta">
                  <strong>Last attempt:</strong> {formatHealthDate(systemHealth?.backup?.lastAttemptAt)}
                </div>
                <div className="config-health-meta">
                  <strong>Last successful backup:</strong> {formatHealthDate(systemHealth?.backup?.lastSuccessAt)}
                </div>
                <div className="config-health-meta">
                  <strong>File:</strong> {systemHealth?.backup?.fileLabel || 'â€”'}
                </div>
                <div className="config-health-meta">
                  <strong>Detail:</strong> {systemHealth?.backup?.detail || 'â€”'}
                </div>
                <p className="config-health-desc">
                  Every 72 hours at midnight (UTC) a full recovery bundle should be pushed to a separate backup location: a complete database dump, the <code>.env</code> file, and uploaded media storage (template headers, logos, and chat attachments). All three are needed â€” a restore without the original <code>.env</code> encryption key cannot decrypt the stored WhatsApp access tokens.
                </p>
                <p className="config-health-desc">
                  &ldquo;Overdue&rdquo; or &ldquo;Last backup failed&rdquo; both mean you currently have no recent off-server copy. Check the detail above, or run <code>npm run backup --prefix backend</code> on the server to sync and verify backup status.
                </p>
              </div>
            </div>

            {/* Secondary Card: Application Preferences (temporarily commented out)
            <div className="config-detail-card" style={{ maxWidth: '100%' }}>
              <div className="d-flex align-items-center justify-content-between pb-3 mb-4 border-bottom">
                <div className="d-flex align-items-center gap-3">
                  <span className="config-card-icon-circle" style={{ width: '36px', height: '36px', fontSize: '16px' }}>
                    <i className="bi bi-sliders"></i>
                  </span>
                  <div>
                    <h4 className="fw-bold text-dark mb-0" style={{ fontSize: '18px' }}>
                      Application Preferences
                    </h4>
                    <div className="text-muted" style={{ fontSize: '13.5px' }}>Application-wide defaults across new tenants.</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  style={{ fontSize: '13.5px' }}
                  onClick={() => navigate('/admin/settings')}
                >
                  &larr; Configuration
                </button>
              </div>

              <form onSubmit={handleSave}>
                <div className="row g-3">
                  <div className="col-md-6">
                    <label htmlFor="cfg-platform-name" className="form-label">Platform Brand Name</label>
                    <input
                      id="cfg-platform-name"
                      name="platformName"
                      type="text"
                      className="form-control"
                      value={settings.general.platformName || ''}
                      onChange={(e) => updateGroupField('general', 'platformName', e.target.value)}
                    />
                  </div>
                  <div className="col-md-6">
                    <label htmlFor="cfg-support-email" className="form-label">Support Email</label>
                    <input
                      id="cfg-support-email"
                      name="supportEmail"
                      type="email"
                      className="form-control"
                      value={settings.general.supportEmail || ''}
                      onChange={(e) => updateGroupField('general', 'supportEmail', e.target.value)}
                    />
                  </div>
                  <div className="col-md-4">
                    <label htmlFor="cfg-timezone" className="form-label">Default Timezone</label>
                    <input
                      id="cfg-timezone"
                      name="defaultTimezone"
                      type="text"
                      className="form-control"
                      value={settings.general.defaultTimezone || 'Asia/Kolkata'}
                      onChange={(e) => updateGroupField('general', 'defaultTimezone', e.target.value)}
                    />
                  </div>
                  <div className="col-md-4">
                    <label htmlFor="cfg-country" className="form-label">Default Country</label>
                    <input
                      id="cfg-country"
                      name="defaultCountry"
                      type="text"
                      className="form-control"
                      value={settings.general.defaultCountry || 'India'}
                      onChange={(e) => updateGroupField('general', 'defaultCountry', e.target.value)}
                    />
                  </div>
                  <div className="col-md-4">
                    <label htmlFor="cfg-auto-limit" className="form-label">Default Automations Allowed</label>
                    <input
                      id="cfg-auto-limit"
                      name="defaultAutomationsLimit"
                      type="number"
                      min="0"
                      className="form-control"
                      value={settings.general.defaultAutomationsLimit ?? 5}
                      onChange={(e) => updateGroupField('general', 'defaultAutomationsLimit', Number(e.target.value))}
                    />
                  </div>
                </div>

                <div className="mt-4 pt-3 border-top d-flex justify-content-end">
                  <button type="submit" className="company-btn-add" disabled={saving}>
                    <i className="bi bi-check-circle-fill"></i>
                    <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
                  </button>
                </div>
              </form>
            </div>
            */}
          </div>
        ) : activeSection === 'webhooks' ? (
          <div className="config-general-card">
            <div className="config-general-header">
              <h2 className="config-general-title">Webhooks</h2>
              <button
                type="button"
                className="config-refresh-btn"
                disabled={refreshingWebhook}
                onClick={() => fetchWebhookStatus(true)}
              >
                <i className={`bi bi-arrow-clockwise ${refreshingWebhook ? 'spinner-border spinner-border-sm' : ''}`}></i>
                <span>{refreshingWebhook ? 'Refreshing...' : 'Refresh'}</span>
              </button>
            </div>

            <div className="config-webhooks-grid">
              <div className="config-webhook-box">
                <div className="config-webhook-box-title">Webhook Status</div>
                <div>
                  <span
                    className={`config-webhook-badge ${
                      webhookStatus?.status === 'success'
                        ? 'green'
                        : webhookStatus?.status === 'failed'
                        ? 'red'
                        : 'amber'
                    }`}
                  >
                    {webhookStatus?.status || 'idle'}
                  </span>
                </div>
              </div>

              <div className="config-webhook-box">
                <div className="config-webhook-box-title">Last Webhook Received</div>
                <div className="config-webhook-box-value">
                  {webhookStatus?.lastWebhookReceivedAt ? formatHealthDate(webhookStatus.lastWebhookReceivedAt) : 'Never'}
                </div>
              </div>

              <div className="config-webhook-box">
                <div className="config-webhook-box-title">Last Event Type</div>
                <div className="config-webhook-box-value">
                  {webhookStatus?.lastEventType || 'â€”'}
                </div>
              </div>

              <div className="config-webhook-box">
                <div className="config-webhook-box-title">Last HTTP Status</div>
                <div className="config-webhook-box-value">
                  {webhookStatus?.lastHttpStatus ?? 'â€”'}
                </div>
              </div>

              <div className="config-webhook-box config-webhook-box--full">
                <div className="config-webhook-box-title">Last Error</div>
                <div
                  className="config-webhook-box-value"
                  style={{ color: webhookStatus?.lastError ? '#dc2626' : '#475569' }}
                >
                  {webhookStatus?.lastError || 'â€”'}
                </div>
              </div>

              <div className="config-webhook-box">
                <div className="config-webhook-box-title">Webhook Callback URL</div>
                <div className="config-webhook-box-value" style={{ wordBreak: 'break-all' }}>
                  {webhookStatus?.webhookCallbackUrl || 'â€”'}
                </div>
              </div>

              <div className="config-webhook-box">
                <div className="config-webhook-box-title">Webhook Verify Token</div>
                <div className="config-webhook-box-value" style={{ wordBreak: 'break-all' }}>
                  {webhookStatus?.webhookVerifyToken || 'â€”'}
                </div>
              </div>
            </div>

            <p className="config-webhook-note">
              These values are configured on the Meta Platform page.
            </p>
          </div>
        ) : activeSection === 'email' ? (
          <div>
            {/* Card 1: Configuration - Email Service */}
            <div className="config-general-card">
              <div className="mb-4">
                <h2 className="config-general-title">Configuration - Email Service</h2>
              </div>

              <form onSubmit={handleSave}>
                <div className="row g-3">
                  <div className="col-md-6">
                    <label htmlFor="cfg-email-provider" className="form-label">Provider *</label>
                    <select
                      id="cfg-email-provider"
                      name="provider"
                      className="form-select"
                      value={settings.email.provider || 'Brevo'}
                      onChange={(e) => updateGroupField('email', 'provider', e.target.value)}
                    >
                      <option value="Brevo">Brevo</option>
                      <option value="Custom SMTP">Custom SMTP</option>
                    </select>
                  </div>

                  <div className="col-md-6">
                    <label htmlFor="cfg-email-apikey" className="form-label">API Key (recommended)</label>
                    <div className="config-email-input-wrap">
                      <input
                        id="cfg-email-apikey"
                        name="apiKey"
                        type={showApiKey ? 'text' : 'password'}
                        className={`form-control pe-5 ${settings.email.apiKeyConfigured && !settings.email.apiKey ? 'config-email-apikey-filled' : ''}`}
                        placeholder={settings.email.apiKeyConfigured ? 'â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢' : 'Enter Brevo API key'}
                        value={settings.email.apiKey || ''}
                        onChange={(e) => updateGroupField('email', 'apiKey', e.target.value)}
                      />
                      <button
                        type="button"
                        className="config-email-eye-btn"
                        aria-label={showApiKey ? 'Hide API Key' : 'Show API Key'}
                        onClick={() => setShowApiKey((v) => !v)}
                      >
                        <i className={`bi ${showApiKey ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                      </button>
                    </div>
                    <p className="config-email-helper">
                      From Brevo &rarr; SMTP &amp; API settings &rarr; API Keys tab. When set, this is used instead of SMTP and is the simpler, recommended integration. Brevo may block requests from unrecognised server IPs &mdash; see Security &rarr; Authorised IPs in your Brevo account if a test send fails.
                    </p>
                  </div>

                  <div className="col-md-6">
                    <label htmlFor="cfg-smtp-user" className="form-label">SMTP Username</label>
                    <input
                      id="cfg-smtp-user"
                      name="smtpUsername"
                      type="text"
                      className="form-control"
                      placeholder="your-smtp-login@example.com"
                      value={settings.email.smtpUsername || ''}
                      onChange={(e) => updateGroupField('email', 'smtpUsername', e.target.value)}
                    />
                    <p className="config-email-helper">Only used when no API Key is set above.</p>
                  </div>

                  <div className="col-md-6">
                    <label htmlFor="cfg-smtp-pass" className="form-label">SMTP Password</label>
                    <div className="config-email-input-wrap">
                      <input
                        id="cfg-smtp-pass"
                        name="smtpPassword"
                        type={showSmtpPassword ? 'text' : 'password'}
                        className="form-control pe-5"
                        placeholder={settings.email.smtpPasswordConfigured ? 'Leave blank to keep existing' : 'Leave blank to keep existing'}
                        value={settings.email.smtpPassword || ''}
                        onChange={(e) => updateGroupField('email', 'smtpPassword', e.target.value)}
                      />
                      <button
                        type="button"
                        className="config-email-eye-btn"
                        aria-label={showSmtpPassword ? 'Hide SMTP Password' : 'Show SMTP Password'}
                        onClick={() => setShowSmtpPassword((v) => !v)}
                      >
                        <i className={`bi ${showSmtpPassword ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                      </button>
                    </div>
                    <p className="config-email-helper">
                      Brevo&apos;s SMTP password is a separate &ldquo;SMTP key&rdquo; from the SMTP tab &mdash; not your account password and not the API Key above.
                    </p>
                  </div>

                  {settings.email.provider === 'Custom SMTP' && (
                    <>
                      <div className="col-md-6">
                        <label htmlFor="cfg-smtp-host-custom" className="form-label">SMTP Host</label>
                        <input
                          id="cfg-smtp-host-custom"
                          name="smtpHost"
                          type="text"
                          className="form-control"
                          placeholder="smtp.gmail.com"
                          value={settings.email.smtpHost || ''}
                          onChange={(e) => updateGroupField('email', 'smtpHost', e.target.value)}
                        />
                      </div>
                      <div className="col-md-6">
                        <label htmlFor="cfg-smtp-port-custom" className="form-label">SMTP Port</label>
                        <input
                          id="cfg-smtp-port-custom"
                          name="smtpPort"
                          type="number"
                          className="form-control"
                          placeholder="587"
                          value={settings.email.smtpPort ?? 587}
                          onChange={(e) => updateGroupField('email', 'smtpPort', Number(e.target.value))}
                        />
                      </div>
                    </>
                  )}

                  <div className="col-md-6">
                    <label htmlFor="cfg-sender-email" className="form-label">Sender Email *</label>
                    <input
                      id="cfg-sender-email"
                      name="fromEmail"
                      type="email"
                      required
                      className="form-control"
                      value={settings.email.fromEmail || ''}
                      onChange={(e) => updateGroupField('email', 'fromEmail', e.target.value)}
                    />
                  </div>

                  <div className="col-md-6">
                    <label htmlFor="cfg-sender-name" className="form-label">Sender Name *</label>
                    <input
                      id="cfg-sender-name"
                      name="fromName"
                      type="text"
                      required
                      className="form-control"
                      value={settings.email.fromName || ''}
                      onChange={(e) => updateGroupField('email', 'fromName', e.target.value)}
                    />
                  </div>
                </div>

                <h3 className="config-email-subheading">Email Settings</h3>
                <div className="row g-3 align-items-start">
                  <div className="col-md-4">
                    <label htmlFor="cfg-daily-limit" className="form-label">Daily Sending Limit</label>
                    <input
                      id="cfg-daily-limit"
                      name="dailySendingLimit"
                      type="number"
                      min="0"
                      className="form-control"
                      value={settings.email.dailySendingLimit ?? ''}
                      onChange={(e) => updateGroupField('email', 'dailySendingLimit', e.target.value === '' ? '' : Number(e.target.value))}
                    />
                  </div>

                  <div className="col-md-4">
                    <label htmlFor="cfg-expiry-mins" className="form-label">Verification Link Expiry (minutes) *</label>
                    <input
                      id="cfg-expiry-mins"
                      name="verificationLinkExpiryMinutes"
                      type="number"
                      min="1"
                      required
                      className="form-control"
                      value={settings.email.verificationLinkExpiryMinutes ?? 1440}
                      onChange={(e) => updateGroupField('email', 'verificationLinkExpiryMinutes', Number(e.target.value))}
                    />
                    <p className="config-email-helper">
                      &asymp; {((Number(settings.email.verificationLinkExpiryMinutes) || 0) / 60).toFixed(1)} hours
                    </p>
                  </div>

                  <div className="col-md-4">
                    <label className="form-label d-block">Queue Emails</label>
                    <div className="form-check form-switch config-email-switch mt-1">
                      <input
                        id="cfg-queue-emails"
                        type="checkbox"
                        role="switch"
                        className="form-check-input"
                        checked={Boolean(settings.email.queueEmails)}
                        onChange={(e) => updateGroupField('email', 'queueEmails', e.target.checked)}
                      />
                    </div>
                  </div>
                </div>

                <div className="d-flex align-items-center gap-2 mt-4">
                  <button type="submit" className="company-btn-add" disabled={saving}>
                    <i className="bi bi-check2"></i>
                    <span>{saving ? 'Saving...' : 'Save'}</span>
                  </button>
                  <button type="button" className="config-email-reset-btn" onClick={handleResetEmail} disabled={saving}>
                    <i className="bi bi-arrow-clockwise"></i>
                    <span>Reset</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Card 2: Send Test Email */}
            <div className="config-general-card">
              <h3 className="config-general-title mb-3" style={{ fontSize: '18px' }}>Send Test Email</h3>
              <form onSubmit={handleSendTestEmail}>
                <label htmlFor="cfg-test-email-to" className="form-label">Send test email to</label>
                <div className="config-test-email-row">
                  <input
                    id="cfg-test-email-to"
                    type="email"
                    required
                    className="form-control config-test-email-input"
                    placeholder="recipient@example.com"
                    value={testEmailTo}
                    onChange={(e) => setTestEmailTo(e.target.value)}
                  />
                  <button type="submit" className="company-btn-add" disabled={sendingTestEmail}>
                    <i className="bi bi-send"></i>
                    <span>{sendingTestEmail ? 'Sending...' : 'Send Test Email'}</span>
                  </button>
                </div>
              </form>

              {testEmailResult && (
                <div className="config-test-result-box">
                  <span className={`config-webhook-badge ${testEmailResult.success ? 'green' : 'red'}`}>
                    {testEmailResult.success ? 'Success' : 'Failed'}
                  </span>
                  <div className="config-test-result-msg">{testEmailResult.message}</div>
                </div>
              )}
            </div>
          </div>
        ) : activeSection === 'leads' ? (
          <div>
            <div className="config-general-card">
              <div className="config-lm-header">
                <div>
                  <h2 className="config-general-title">Lead Management</h2>
                  <p className="config-lm-subtitle">
                    {lmCompanyId
                      ? `Editing ${selectedCompanyName || 'selected company'}'s own lead configuration copy.`
                      : 'Editing the platform defaults. A company starts from these the first time it uses leads; after that it keeps its own copy.'}
                  </p>
                </div>
                <select
                  aria-label="Select company scope"
                  className="form-select config-lm-company-select"
                  value={lmCompanyId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setLmCompanyId(nextId);
                    fetchLeadManagement(nextId);
                  }}
                >
                  <option value="">Platform Defaults</option>
                  {lmCompanies.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.business_name || c.name || c.company_name || `Company #${c.id}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="config-lm-tabs" role="tablist">
                {[
                  { key: 'statuses', label: 'Statuses' },
                  { key: 'sources', label: 'Sources' },
                  { key: 'captureKeywords', label: 'Capture Keywords' }
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={lmTab === tab.key}
                    className={`config-lm-tab-btn ${lmTab === tab.key ? 'active' : ''}`}
                    onClick={() => setLmTab(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="config-lm-subbar">
                <p className="config-lm-subtext">
                  {lmTab === 'statuses'
                    ? 'The stages a lead moves through. New Lead and Grey Lead are used by the app itself, so they can be renamed but not deleted.'
                    : lmTab === 'sources'
                    ? 'Where a lead came from. WhatsApp is given to every lead captured from or converted in the inbox, so it can be renamed but not deleted.'
                    : 'A free-text WhatsApp reply containing one of these words or phrases (whole words, any case) captures the sender as a Grey Lead.'}
                </p>
                <button type="button" className="company-btn-add flex-shrink-0" onClick={handleOpenLmAdd} disabled={lmSaving}>
                  <i className="bi bi-plus-lg"></i>
                  <span>
                    {lmTab === 'statuses' ? 'Add Status' : lmTab === 'sources' ? 'Add Source' : 'Add Keyword'}
                  </span>
                </button>
              </div>

              <div className="table-responsive">
                <table className="config-lm-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th className="text-end" style={{ width: '90px' }}>Order</th>
                      <th style={{ width: '110px' }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {(lmConfig[lmTab] || []).map((item) => (
                      <tr key={item.id}>
                        <td>
                          {lmTab === 'statuses' ? (
                            <span
                              className="config-lm-status-pill"
                              style={{ backgroundColor: item.color || '#2563eb' }}
                            >
                              {item.hasCheck && <i className="bi bi-check-circle me-1"></i>}
                              {item.name}
                            </span>
                          ) : (
                            <span className="config-lm-item-name">{item.name}</span>
                          )}
                        </td>
                        <td className="text-end text-muted">{item.order}</td>
                        <td>
                          <div className="config-lm-actions">
                            <span className="config-lm-lock-slot">
                              {item.locked && <i className="bi bi-lock text-muted" title="System item (cannot be deleted)"></i>}
                            </span>
                            <button
                              type="button"
                              className="config-lm-icon-btn edit"
                              title="Edit"
                              onClick={() => handleOpenLmEdit(item)}
                              disabled={lmSaving}
                            >
                              <i className="bi bi-pencil"></i>
                            </button>
                            <span className="config-lm-del-slot">
                              {!item.locked && (
                                <button
                                  type="button"
                                  className="config-lm-icon-btn delete"
                                  title="Delete"
                                  onClick={() => handleDeleteLmItem(item)}
                                  disabled={lmSaving}
                                >
                                  <i className="bi bi-trash"></i>
                                </button>
                              )}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {lmModal && (
              <div className="config-lm-modal-backdrop" onClick={() => setLmModal(null)}>
                <div className="config-lm-modal" onClick={(e) => e.stopPropagation()}>
                  <div className="d-flex align-items-center justify-content-between mb-3">
                    <h4 className="fw-bold mb-0" style={{ fontSize: '17px' }}>
                      {lmModal.mode === 'add' ? 'Add' : 'Edit'}{' '}
                      {lmModal.tab === 'statuses' ? 'Status' : lmModal.tab === 'sources' ? 'Source' : 'Keyword'}
                    </h4>
                    <button type="button" className="btn-close" onClick={() => setLmModal(null)}></button>
                  </div>

                  <form onSubmit={handleSaveLmModal}>
                    <div className="mb-3">
                      <label className="form-label">Name *</label>
                      <input
                        type="text"
                        required
                        className="form-control"
                        autoFocus
                        value={lmModal.item.name}
                        onChange={(e) =>
                          setLmModal((prev) => ({ ...prev, item: { ...prev.item, name: e.target.value } }))
                        }
                      />
                    </div>

                    <div className="mb-3">
                      <label className="form-label">Order</label>
                      <input
                        type="number"
                        className="form-control"
                        value={lmModal.item.order}
                        onChange={(e) =>
                          setLmModal((prev) => ({ ...prev, item: { ...prev.item, order: Number(e.target.value) } }))
                        }
                      />
                    </div>

                    {lmModal.tab === 'statuses' && (
                      <div className="mb-3">
                        <label className="form-label">Badge Color</label>
                        <div className="d-flex align-items-center gap-2 flex-wrap">
                          {['#2563eb', '#94a3b8', '#f59e0b', '#10b981', '#ef4444', '#475569', '#f97316', '#25d366'].map((col) => (
                            <button
                              key={col}
                              type="button"
                              className={`config-lm-color-dot ${lmModal.item.color === col ? 'active' : ''}`}
                              style={{ backgroundColor: col }}
                              onClick={() =>
                                setLmModal((prev) => ({ ...prev, item: { ...prev.item, color: col } }))
                              }
                            />
                          ))}
                          <input
                            type="color"
                            className="form-control form-control-color"
                            value={lmModal.item.color || '#2563eb'}
                            onChange={(e) =>
                              setLmModal((prev) => ({ ...prev, item: { ...prev.item, color: e.target.value } }))
                            }
                          />
                        </div>
                      </div>
                    )}

                    <div className="d-flex justify-content-end gap-2 mt-4">
                      <button type="button" className="btn btn-light" onClick={() => setLmModal(null)}>
                        Cancel
                      </button>
                      <button type="submit" className="company-btn-add" disabled={lmSaving}>
                        <i className="bi bi-check2"></i>
                        <span>{lmSaving ? 'Saving...' : 'Save'}</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        ) : activeSection === 'security' ? (
          <div>
            {/* Card 1: Configuration - Security */}
            <div className="config-general-card">
              <div className="mb-4">
                <h2 className="config-general-title">Configuration - Security</h2>
                <p className="config-lm-subtitle">
                  Enforce password strength, brute-force protection, session lifetime, and API/webhook hardening across the platform.
                </p>
              </div>

              <form onSubmit={handleSave}>
                <h3 className="config-email-subheading mt-0">Password &amp; Registration Policy</h3>
                <div className="row g-3">
                  <div className="col-md-4">
                    <label htmlFor="cfg-min-pass" className="form-label">Minimum Password Length *</label>
                    <input
                      id="cfg-min-pass"
                      name="minPasswordLength"
                      type="number"
                      min="6"
                      max="32"
                      className="form-control"
                      value={settings.security.minPasswordLength ?? 6}
                      onChange={(e) => updateGroupField('security', 'minPasswordLength', Number(e.target.value))}
                    />
                    <p className="config-email-helper">Enforced on signup and password reset (6â€“32 chars).</p>
                  </div>

                  <div className="col-md-4">
                    <label className="form-label d-block">Require Strong Password</label>
                    <div className="form-check form-switch config-email-switch mt-1">
                      <input
                        id="cfg-strong-pass"
                        type="checkbox"
                        role="switch"
                        className="form-check-input"
                        checked={Boolean(settings.security.requireStrongPassword)}
                        onChange={(e) => updateGroupField('security', 'requireStrongPassword', e.target.checked)}
                      />
                    </div>
                    <p className="config-email-helper">Require uppercase, number, and special character.</p>
                  </div>

                  <div className="col-md-4">
                    <label className="form-label d-block">Allow Public Self-Signup</label>
                    <div className="form-check form-switch config-email-switch mt-1">
                      <input
                        id="cfg-self-signup"
                        type="checkbox"
                        role="switch"
                        className="form-check-input"
                        checked={settings.security.allowSelfSignup !== false}
                        onChange={(e) => updateGroupField('security', 'allowSelfSignup', e.target.checked)}
                      />
                    </div>
                    <p className="config-email-helper">Disable to restrict onboarding to SuperAdmin only.</p>
                  </div>

                  <div className="col-md-4">
                    <label className="form-label d-block">Require Email Verification on Login</label>
                    <div className="form-check form-switch config-email-switch mt-1">
                      <input
                        id="cfg-email-verify"
                        type="checkbox"
                        role="switch"
                        className="form-check-input"
                        checked={Boolean(settings.security.enforceEmailVerification)}
                        onChange={(e) => updateGroupField('security', 'enforceEmailVerification', e.target.checked)}
                      />
                    </div>
                    <p className="config-email-helper">Block unverified users from signing in.</p>
                  </div>
                </div>

                <h3 className="config-email-subheading">Brute-Force &amp; Rate Limiting</h3>
                <div className="row g-3">
                  <div className="col-md-4">
                    <label htmlFor="cfg-max-failed" className="form-label">Max Failed Login Attempts</label>
                    <input
                      id="cfg-max-failed"
                      name="maxFailedLoginAttempts"
                      type="number"
                      min="0"
                      max="50"
                      className="form-control"
                      value={settings.security.maxFailedLoginAttempts ?? 5}
                      onChange={(e) => updateGroupField('security', 'maxFailedLoginAttempts', Number(e.target.value))}
                    />
                    <p className="config-email-helper">Set 0 to disable account lockout.</p>
                  </div>

                  <div className="col-md-4">
                    <label htmlFor="cfg-lockout-mins" className="form-label">Lockout Duration (Minutes)</label>
                    <input
                      id="cfg-lockout-mins"
                      name="lockoutDurationMinutes"
                      type="number"
                      min="1"
                      max="1440"
                      className="form-control"
                      value={settings.security.lockoutDurationMinutes ?? 15}
                      onChange={(e) => updateGroupField('security', 'lockoutDurationMinutes', Number(e.target.value))}
                    />
                    <p className="config-email-helper">Cooldown period after exceeding failed attempts.</p>
                  </div>

                  <div className="col-md-4">
                    <label htmlFor="cfg-rate-limit" className="form-label">Auth Rate Limit (Req / Min)</label>
                    <input
                      id="cfg-rate-limit"
                      name="authRateLimitPerMinute"
                      type="number"
                      min="0"
                      max="500"
                      className="form-control"
                      value={settings.security.authRateLimitPerMinute ?? 30}
                      onChange={(e) => updateGroupField('security', 'authRateLimitPerMinute', Number(e.target.value))}
                    />
                    <p className="config-email-helper">Per-IP cap on login, signup, and OTP endpoints.</p>
                  </div>
                </div>

                <h3 className="config-email-subheading">Sessions, Access &amp; Webhook Hardening</h3>
                <div className="row g-3">
                  <div className="col-md-4">
                    <label htmlFor="cfg-session-hours" className="form-label">Session Timeout (Hours)</label>
                    <input
                      id="cfg-session-hours"
                      name="sessionTimeoutHours"
                      type="number"
                      min="1"
                      max="720"
                      className="form-control"
                      value={settings.security.sessionTimeoutHours ?? 24}
                      onChange={(e) => updateGroupField('security', 'sessionTimeoutHours', Number(e.target.value))}
                    />
                    <p className="config-email-helper">JWT access token lifetime for new logins.</p>
                  </div>

                  <div className="col-md-8">
                    <label htmlFor="cfg-ip-allowlist" className="form-label">SuperAdmin IP Allowlist (Optional)</label>
                    <input
                      id="cfg-ip-allowlist"
                      name="adminIpAllowlist"
                      type="text"
                      className="form-control"
                      placeholder="e.g. 103.21.44.10, 49.36.12.88 (leave blank to allow all IPs)"
                      value={settings.security.adminIpAllowlist || ''}
                      onChange={(e) => updateGroupField('security', 'adminIpAllowlist', e.target.value)}
                    />
                    <p className="config-email-helper">Comma-separated trusted IPv4/IPv6 addresses for /api/admin access.</p>
                  </div>

                  <div className="col-md-6">
                    <label className="form-label d-block">Allow SuperAdmin Client Workspace Switching</label>
                    <div className="form-check form-switch config-email-switch mt-1">
                      <input
                        id="cfg-impersonate"
                        type="checkbox"
                        role="switch"
                        className="form-check-input"
                        checked={Boolean(settings.security.allowClientImpersonation)}
                        onChange={(e) => updateGroupField('security', 'allowClientImpersonation', e.target.checked)}
                      />
                    </div>
                    <p className="config-email-helper">Controls SuperAdmin Switch Workspace / impersonation access.</p>
                  </div>

                  <div className="col-md-6">
                    <label className="form-label d-block">Require Strict Meta Webhook Signature (HMAC SHA-256)</label>
                    <div className="form-check form-switch config-email-switch mt-1">
                      <input
                        id="cfg-strict-webhook"
                        type="checkbox"
                        role="switch"
                        className="form-check-input"
                        checked={Boolean(settings.security.requireWebhookSignature)}
                        onChange={(e) => updateGroupField('security', 'requireWebhookSignature', e.target.checked)}
                      />
                    </div>
                    <p className="config-email-helper">Reject unsigned POST payloads missing x-hub-signature-256.</p>
                  </div>
                </div>

                <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mt-4 pt-3 border-top">
                  <button type="submit" className="company-btn-add" disabled={saving}>
                    <i className="bi bi-check2"></i>
                    <span>{saving ? 'Saving...' : 'Save Security Policy'}</span>
                  </button>

                  <button
                    type="button"
                    className="config-sec-danger-btn"
                    onClick={handleForceLogoutAll}
                    disabled={forcingLogout}
                  >
                    <i className="bi bi-box-arrow-right"></i>
                    <span>{forcingLogout ? 'Invalidating...' : 'Force Logout All Sessions'}</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Card 2: Security Health Summary */}
            <div className="config-general-card">
              <div className="config-general-header">
                <h3 className="config-general-title" style={{ fontSize: '18px' }}>Security Health Summary</h3>
                <button type="button" className="config-refresh-btn" onClick={fetchSecurityOverview}>
                  <i className="bi bi-arrow-clockwise"></i>
                  <span>Refresh</span>
                </button>
              </div>

              <div className="config-sec-summary-grid">
                <div className="config-webhook-box">
                  <div className="config-webhook-box-title">JWT Secret Strength</div>
                  <span className={`config-webhook-badge ${securityOverview?.health?.jwtSecretHealthy ? 'green' : 'amber'}`}>
                    {securityOverview?.health?.jwtSecretStrength || 'Checking...'}
                  </span>
                </div>

                <div className="config-webhook-box">
                  <div className="config-webhook-box-title">Encryption Key Status</div>
                  <span className={`config-webhook-badge ${securityOverview?.health?.encryptionKeyHealthy ? 'green' : 'amber'}`}>
                    {securityOverview?.health?.encryptionKeyStatus || 'Checking...'}
                  </span>
                </div>

                <div className="config-webhook-box">
                  <div className="config-webhook-box-title">CORS Origin Protection</div>
                  <span className="config-webhook-badge green">
                    {securityOverview?.health?.corsMode || 'Whitelist Enabled'}
                  </span>
                </div>

                <div className="config-webhook-box">
                  <div className="config-webhook-box-title">Recent Failed Logins</div>
                  <div className="config-webhook-box-value fw-semibold">
                    {securityOverview?.health?.recentFailedLogins ?? 0}
                  </div>
                </div>

                <div className="config-webhook-box">
                  <div className="config-webhook-box-title">Active Lockouts</div>
                  <div className="config-webhook-box-value fw-semibold">
                    {securityOverview?.health?.activeLockouts ?? 0}
                  </div>
                </div>

                <div className="config-webhook-box">
                  <div className="config-webhook-box-title">Global Session Epoch</div>
                  <div className="config-webhook-box-value fw-semibold">
                    v{securityOverview?.health?.tokenVersion ?? 1}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="config-detail-card">
            <div className="d-flex align-items-center justify-content-between pb-3 mb-4 border-bottom">
              <div className="d-flex align-items-center gap-3">
                <span className="config-card-icon-circle" style={{ width: '36px', height: '36px', fontSize: '16px' }}>
                  <i className={`bi ${activeMeta?.icon || 'bi-gear'}`}></i>
                </span>
                <div>
                  <h4 className="fw-bold text-dark mb-0" style={{ fontSize: '19px' }}>
                    {activeMeta?.title}
                  </h4>
                  <div className="text-muted" style={{ fontSize: '13.5px' }}>{activeMeta?.desc}</div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                style={{ fontSize: '13.5px' }}
                onClick={() => navigate('/admin/settings')}
              >
                â† Configuration
              </button>
            </div>

            <form onSubmit={handleSave}>
              {activeSection === 'general' && (
                <div className="row g-3">
                  <div className="col-md-6">
                    <label htmlFor="cfg-platform-name" className="form-label">Platform Brand Name</label>
                    <input
                      id="cfg-platform-name"
                      name="platformName"
                      type="text"
                      className="form-control"
                      value={settings.general.platformName || ''}
                      onChange={(e) => updateGroupField('general', 'platformName', e.target.value)}
                    />
                  </div>
                  <div className="col-md-6">
                    <label htmlFor="cfg-support-email" className="form-label">Support Email</label>
                    <input
                      id="cfg-support-email"
                      name="supportEmail"
                      type="email"
                      className="form-control"
                      value={settings.general.supportEmail || ''}
                      onChange={(e) => updateGroupField('general', 'supportEmail', e.target.value)}
                    />
                  </div>
                  <div className="col-md-4">
                    <label htmlFor="cfg-timezone" className="form-label">Default Timezone</label>
                    <input
                      id="cfg-timezone"
                      name="defaultTimezone"
                      type="text"
                      className="form-control"
                      value={settings.general.defaultTimezone || 'Asia/Kolkata'}
                      onChange={(e) => updateGroupField('general', 'defaultTimezone', e.target.value)}
                    />
                  </div>
                  <div className="col-md-4">
                    <label htmlFor="cfg-country" className="form-label">Default Country</label>
                    <input
                      id="cfg-country"
                      name="defaultCountry"
                      type="text"
                      className="form-control"
                      value={settings.general.defaultCountry || 'India'}
                      onChange={(e) => updateGroupField('general', 'defaultCountry', e.target.value)}
                    />
                  </div>
                  <div className="col-md-4">
                    <label htmlFor="cfg-auto-limit" className="form-label">Default Automations Allowed</label>
                    <input
                      id="cfg-auto-limit"
                      name="defaultAutomationsLimit"
                      type="number"
                      min="0"
                      className="form-control"
                      value={settings.general.defaultAutomationsLimit ?? 5}
                      onChange={(e) => updateGroupField('general', 'defaultAutomationsLimit', Number(e.target.value))}
                    />
                  </div>
                </div>
              )}

              {activeSection === 'webhooks' && (
                <div className="row g-3">
                  <div className="col-12">
                    <div className="p-3 bg-light rounded border" style={{ fontSize: '14px' }}>
                      <strong>Captured Webhook Events:</strong> {settings.webhooks.webhookEventsCount ?? 0}
                    </div>
                  </div>
                  <div className="col-md-6">
                    <label htmlFor="cfg-retry-count" className="form-label">Retry Attempts</label>
                    <input
                      id="cfg-retry-count"
                      name="retryCount"
                      type="number"
                      min="0"
                      max="10"
                      className="form-control"
                      value={settings.webhooks.retryCount ?? 3}
                      onChange={(e) => updateGroupField('webhooks', 'retryCount', Number(e.target.value))}
                    />
                  </div>
                  <div className="col-12">
                    <div className="form-check form-switch">
                      <input
                        id="cfg-auto-retry"
                        name="autoRetryFailed"
                        className="form-check-input"
                        type="checkbox"
                        checked={Boolean(settings.webhooks.autoRetryFailed)}
                        onChange={(e) => updateGroupField('webhooks', 'autoRetryFailed', e.target.checked)}
                      />
                      <label htmlFor="cfg-auto-retry" className="form-check-label fw-semibold">
                        Automatically retry failed webhook deliveries
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {activeSection === 'email' && (
                <div className="row g-3">
                  <div className="col-12">
                    <div className="alert alert-info py-2 px-3 mb-2" style={{ fontSize: '14px' }}>
                      SMTP Status: <strong>{settings.email.smtpConfigured ? 'Configured via Environment' : 'Using Development / Env Defaults'}</strong>
                    </div>
                  </div>
                  <div className="col-md-6">
                    <label htmlFor="cfg-from-name" className="form-label">Sender Name</label>
                    <input
                      id="cfg-from-name"
                      name="fromName"
                      type="text"
                      className="form-control"
                      value={settings.email.fromName || ''}
                      onChange={(e) => updateGroupField('email', 'fromName', e.target.value)}
                    />
                  </div>
                  <div className="col-md-6">
                    <label htmlFor="cfg-from-email" className="form-label">Sender Email</label>
                    <input
                      id="cfg-from-email"
                      name="fromEmail"
                      type="email"
                      className="form-control"
                      value={settings.email.fromEmail || ''}
                      onChange={(e) => updateGroupField('email', 'fromEmail', e.target.value)}
                    />
                  </div>
                </div>
              )}

              {activeSection === 'leads' && (
                <div className="row g-3">
                  <div className="col-md-6">
                    <label htmlFor="cfg-lead-status" className="form-label">Default Lead Status</label>
                    <select
                      id="cfg-lead-status"
                      name="defaultLeadStatus"
                      className="form-select"
                      value={settings.leads.defaultLeadStatus || 'pending'}
                      onChange={(e) => updateGroupField('leads', 'defaultLeadStatus', e.target.value)}
                    >
                      <option value="pending">Pending</option>
                      <option value="contacted">Contacted</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                  <div className="col-12">
                    <div className="form-check form-switch">
                      <input
                        id="cfg-lead-notify"
                        name="notifyEmailOnCallback"
                        className="form-check-input"
                        type="checkbox"
                        checked={Boolean(settings.leads.notifyEmailOnCallback)}
                        onChange={(e) => updateGroupField('leads', 'notifyEmailOnCallback', e.target.checked)}
                      />
                      <label htmlFor="cfg-lead-notify" className="form-check-label fw-semibold">
                        Notify company owner when callback lead is captured
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {activeSection === 'security' && (
                <div className="row g-3">
                  <div className="col-md-6">
                    <label htmlFor="cfg-min-pass" className="form-label">Minimum Password Length</label>
                    <input
                      id="cfg-min-pass"
                      name="minPasswordLength"
                      type="number"
                      min="6"
                      max="32"
                      className="form-control"
                      value={settings.security.minPasswordLength ?? 6}
                      onChange={(e) => updateGroupField('security', 'minPasswordLength', Number(e.target.value))}
                    />
                  </div>
                  <div className="col-md-6">
                    <label htmlFor="cfg-session-hours" className="form-label">Session Timeout (Hours)</label>
                    <input
                      id="cfg-session-hours"
                      name="sessionTimeoutHours"
                      type="number"
                      min="1"
                      max="720"
                      className="form-control"
                      value={settings.security.sessionTimeoutHours ?? 24}
                      onChange={(e) => updateGroupField('security', 'sessionTimeoutHours', Number(e.target.value))}
                    />
                  </div>
                  <div className="col-12">
                    <div className="form-check form-switch">
                      <input
                        id="cfg-impersonate"
                        name="allowClientImpersonation"
                        className="form-check-input"
                        type="checkbox"
                        checked={Boolean(settings.security.allowClientImpersonation)}
                        onChange={(e) => updateGroupField('security', 'allowClientImpersonation', e.target.checked)}
                      />
                      <label htmlFor="cfg-impersonate" className="form-check-label fw-semibold">
                        Allow SuperAdmin Client Workspace Switching
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {activeSection === 'maintenance' && (
                <div className="row g-3">
                  <div className="col-12">
                    <div className="p-3 bg-light rounded border" style={{ fontSize: '14px' }}>
                      <strong>Database Engine:</strong> {settings.maintenance.databaseMode || 'Connected'}
                    </div>
                  </div>
                  <div className="col-12">
                    <div className="form-check form-switch mb-2">
                      <input
                        id="cfg-maint-mode"
                        name="maintenanceMode"
                        className="form-check-input"
                        type="checkbox"
                        checked={Boolean(settings.maintenance.maintenanceMode)}
                        onChange={(e) => updateGroupField('maintenance', 'maintenanceMode', e.target.checked)}
                      />
                      <label htmlFor="cfg-maint-mode" className="form-check-label fw-semibold">
                        Enable Scheduled Maintenance Banner
                      </label>
                    </div>
                  </div>
                  <div className="col-12">
                    <label htmlFor="cfg-maint-msg" className="form-label">Maintenance Message</label>
                    <textarea
                      id="cfg-maint-msg"
                      name="maintenanceMessage"
                      rows="2"
                      className="form-control"
                      value={settings.maintenance.maintenanceMessage || ''}
                      onChange={(e) => updateGroupField('maintenance', 'maintenanceMessage', e.target.value)}
                    />
                  </div>
                </div>
              )}

              <div className="mt-4 pt-3 border-top d-flex justify-content-end">
                <button type="submit" className="company-btn-add" disabled={saving}>
                  <i className="bi bi-check-circle-fill"></i>
                  <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
