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
    desc: 'Lead statuses, sources and capture keywords — platform defaults or per company.',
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

export default function AdminConfigurations() {
  const { section } = useParams();
  const navigate = useNavigate();
  const { onToggleSidebar } = useOutletContext() || {};
  const activeSection = section || 'overview';

  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const loadSettings = async () => {
    try {
      setLoading(true);
      const res = await api.get('/admin/platform-settings');
      if (res.data?.success) {
        setSettings(res.data.data);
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
        setSettings(prev => ({ ...prev, ...res.data.data }));
      }
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Failed to save configuration' });
    } finally {
      setSaving(false);
    }
  };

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
                ← Configuration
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
