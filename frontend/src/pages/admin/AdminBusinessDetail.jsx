import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { COUNTRY_OPTIONS, INDIAN_STATES, resolveCompanyLogoUrl } from './companyConstants';
import { NAV_FEATURE_SECTIONS, ALL_NAV_FEATURE_KEYS } from '../../utils/navFeatures';
import '../../styles/adminTenantDetail.css';
import '../../styles/adminDashboard.css';

function formatRelativeTime(dateInput) {
  if (!dateInput) return 'never checked';
  const diffMs = Math.max(0, Date.now() - new Date(dateInput).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} minute${mins > 1 ? 's' : ''} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days > 1 ? 's' : ''} ago`;
  const months = Math.floor(days / 30);
  return `${months} month${months > 1 ? 's' : ''} ago`;
}

function formatDateTime(dateInput) {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

export default function AdminBusinessDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('members'); // 'members' | 'campaigns' | 'leads_templates'
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Feature Flag State
  const [automationEnabled, setAutomationEnabled] = useState(true);
  const [automationsLimit, setAutomationsLimit] = useState(5);
  const [aiAgentsLimit, setAiAgentsLimit] = useState(3);
  const [savingFeatures, setSavingFeatures] = useState(false);

  // Per-User Navbar & Feature Access Modal State
  const [navModalUser, setNavModalUser] = useState(null);
  const [navHiddenItems, setNavHiddenItems] = useState([]);
  const [loadingNavAccess, setLoadingNavAccess] = useState(false);
  const [savingNavAccess, setSavingNavAccess] = useState(false);

  // Per-User Daily & Weekly AI Token Limits Modal State
  const [tokenModalUser, setTokenModalUser] = useState(null);
  const [tokenForm, setTokenForm] = useState({ dailyTokenLimit: '', weeklyTokenLimit: '' });
  const [savingTokenLimits, setSavingTokenLimits] = useState(false);

  const openUserTokenModal = (u) => {
    setTokenModalUser(u);
    setTokenForm({
      dailyTokenLimit: u.daily_token_limit !== null && u.daily_token_limit !== undefined ? String(u.daily_token_limit) : '',
      weeklyTokenLimit: u.weekly_token_limit !== null && u.weekly_token_limit !== undefined ? String(u.weekly_token_limit) : ''
    });
  };

  const handleSaveUserTokenLimits = async (e) => {
    e.preventDefault();
    if (!tokenModalUser) return;
    setSavingTokenLimits(true);
    try {
      await api.patch(`/admin/platform-users/${tokenModalUser.id}/token-limits`, {
        dailyTokenLimit: tokenForm.dailyTokenLimit.trim() === '' ? null : Number(tokenForm.dailyTokenLimit),
        weeklyTokenLimit: tokenForm.weeklyTokenLimit.trim() === '' ? null : Number(tokenForm.weeklyTokenLimit)
      });
      setFeedback({
        type: 'success',
        text: `Daily & Weekly AI token limits updated for ${tokenModalUser.name}.`
      });
      setTokenModalUser(null);
      await fetchBusinessDetail();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to save AI token limits.' });
    } finally {
      setSavingTokenLimits(false);
    }
  };

  const openUserNavModal = async (u) => {
    setNavModalUser(u);
    setLoadingNavAccess(true);
    try {
      const res = await api.get(`/admin/platform-users/${u.id}`);
      const d = res.data?.data;
      setNavHiddenItems(Array.isArray(d?.hidden_nav_items) ? d.hidden_nav_items : []);
    } catch (_) {
      setNavHiddenItems([]);
    } finally {
      setLoadingNavAccess(false);
    }
  };

  const handleSaveUserNavAccess = async () => {
    if (!navModalUser) return;
    setSavingNavAccess(true);
    try {
      await api.patch(`/admin/platform-users/${navModalUser.id}/nav-access`, {
        hiddenNavItems: navHiddenItems
      });
      setFeedback({
        type: 'success',
        text: `Navbar & feature permissions updated for ${navModalUser.name}.`
      });
      setNavModalUser(null);
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to save user navbar permissions.' });
    } finally {
      setSavingNavAccess(false);
    }
  };

  // Modal States
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    phone: '',
    gst_number: '',
    website: '',
    logo_url: '',
    address: '',
    country: 'India',
    state: '',
    city: '',
    postal_code: '',
    description: '',
    timezone: 'Asia/Kolkata',
    status: 'active',
    allowedNumbersInput: ''
  });
  const [uploadingEditLogo, setUploadingEditLogo] = useState(false);
  const [updatingBiz, setUpdatingBiz] = useState(false);

  const [showPlanModal, setShowPlanModal] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [updatingPlan, setUpdatingPlan] = useState(false);

  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [resettingPass, setResettingPass] = useState(false);

  const fetchTenantDetail = async () => {
    try {
      setLoading(true);
      const [resDetail, resPlans] = await Promise.all([
        api.get(`/admin/businesses/${id}`),
        api.get('/admin/billing/plans').catch(() => ({ data: { data: [] } }))
      ]);

      if (resDetail.data?.success) {
        const d = resDetail.data.data;
        setData(d);
        const b = d.business;
        setAutomationEnabled(b.automation_enabled !== undefined ? Boolean(b.automation_enabled) : true);
        setAutomationsLimit(b.automations_limit !== undefined ? Number(b.automations_limit) : 5);
        setAiAgentsLimit(b.ai_agents_limit !== undefined && b.ai_agents_limit !== null ? Number(b.ai_agents_limit) : 3);
        setEditForm({
          name: b.name || '',
          email: b.email || '',
          phone: b.phone || '',
          gst_number: b.gst_number || '',
          website: b.website || '',
          logo_url: b.logo_url || '',
          address: b.address || '',
          country: b.country || 'India',
          state: b.state || '',
          city: b.city || '',
          postal_code: b.postal_code || '',
          description: b.description || '',
          timezone: b.timezone || 'Asia/Kolkata',
          status: b.status || 'active',
          allowedNumbersInput: Array.isArray(b.allowed_phone_numbers) ? b.allowed_phone_numbers.join(', ') : ''
        });
      }
      if (resPlans.data?.success) {
        setPlans(resPlans.data.data);
      }
    } catch (err) {
      console.error('Failed to load company details:', err);
      setFeedback({
        type: 'danger',
        text: err.response?.data?.message || 'Failed to load company details.'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) {
      fetchTenantDetail();
    }
  }, [id]);

  const handleToggleAutomationFeature = async (nextVal) => {
    setAutomationEnabled(nextVal);
    setSavingFeatures(true);
    try {
      await api.patch(`/admin/businesses/${id}/features`, {
        automation_enabled: nextVal
      });
      setFeedback({
        type: 'success',
        text: `Automation messages ${nextVal ? 'enabled' : 'disabled'} for ${data?.business?.name}.`
      });
    } catch (err) {
      setAutomationEnabled(!nextVal);
      setFeedback({ type: 'danger', text: 'Failed to update Automation messages toggle.' });
    } finally {
      setSavingFeatures(false);
    }
  };

  const handleSaveAutomationsLimit = async () => {
    setSavingFeatures(true);
    try {
      const val = Math.max(0, Number(automationsLimit) || 0);
      await api.patch(`/admin/businesses/${id}/features`, {
        automations_limit: val
      });
      setAutomationsLimit(val);
      setFeedback({
        type: 'success',
        text: `Automations allowed limit saved (${val}).`
      });
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Failed to save automations limit.' });
    } finally {
      setSavingFeatures(false);
    }
  };

  const handleSaveAiAgentsLimit = async () => {
    setSavingFeatures(true);
    try {
      const val = Math.max(0, Number(aiAgentsLimit) || 0);
      await api.patch(`/admin/businesses/${id}/features`, {
        ai_agents_limit: val
      });
      setAiAgentsLimit(val);
      setFeedback({
        type: 'success',
        text: `AI Agents allowed limit saved (${val}).`
      });
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Failed to save AI Agents limit.' });
    } finally {
      setSavingFeatures(false);
    }
  };

  const handleDeleteCompany = async () => {
    if (!data?.business) return;
    if (!window.confirm(`Are you sure you want to permanently delete "${data.business.name}"?`)) return;

    try {
      await api.delete(`/admin/businesses/${id}`);
      navigate('/admin/tenants');
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err.response?.data?.message || 'Failed to delete company.'
      });
    }
  };

  const handleToggleStatus = async () => {
    if (!data?.business) return;
    const target = data.business.status === 'active' ? 'suspended' : 'active';
    if (!window.confirm(`Change status of "${data.business.name}" to "${target.toUpperCase()}"?`)) return;

    try {
      await api.patch(`/admin/businesses/${id}/status`, { status: target });
      setFeedback({ type: 'success', text: `Company status updated to ${target.toUpperCase()}` });
      await fetchTenantDetail();
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Failed to update status.' });
    }
  };

  const handleEditLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('logo', file);
    setUploadingEditLogo(true);
    try {
      const res = await api.post('/admin/upload-logo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (res.data?.success && res.data?.data?.url) {
        setEditForm(prev => ({ ...prev, logo_url: res.data.data.url }));
      }
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err.response?.data?.message || 'Failed to upload company logo.'
      });
    } finally {
      setUploadingEditLogo(false);
      e.target.value = '';
    }
  };

  const handleSaveGovernance = async (e) => {
    e.preventDefault();
    setUpdatingBiz(true);
    setFeedback({ type: '', text: '' });
    try {
      const allowedArr = editForm.allowedNumbersInput
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);

      await api.patch(`/admin/businesses/${id}`, {
        name: editForm.name,
        email: editForm.email,
        phone: editForm.phone,
        gst_number: editForm.gst_number,
        website: editForm.website,
        logo_url: editForm.logo_url,
        address: editForm.address,
        country: editForm.country,
        state: editForm.state,
        city: editForm.city,
        postal_code: editForm.postal_code,
        description: editForm.description,
        timezone: editForm.timezone,
        status: editForm.status,
        allowed_phone_numbers: allowedArr
      });

      setFeedback({ type: 'success', text: 'Company profile updated successfully!' });
      setShowEditModal(false);
      await fetchTenantDetail();
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err.response?.data?.message || 'Failed to update company profile.'
      });
    } finally {
      setUpdatingBiz(false);
    }
  };

  const handleChangePlan = async (e) => {
    e.preventDefault();
    if (!selectedPlanId) return;
    setUpdatingPlan(true);
    try {
      await api.patch(`/admin/billing/tenants/${id}/plan`, {
        planId: Number(selectedPlanId)
      });
      setFeedback({ type: 'success', text: 'Subscription plan updated!' });
      setShowPlanModal(false);
      await fetchTenantDetail();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to update plan.' });
    } finally {
      setUpdatingPlan(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      setFeedback({ type: 'danger', text: 'Password must be at least 6 characters.' });
      return;
    }
    setResettingPass(true);
    try {
      const res = await api.post(`/admin/businesses/${id}/reset-owner-password`, {
        password: newPassword
      });
      setFeedback({ type: 'success', text: res.data?.message || 'Owner password reset successfully!' });
      setShowPasswordModal(false);
      setNewPassword('');
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to reset password.' });
    } finally {
      setResettingPass(false);
    }
  };

  const handleToggleAccountAdminStatus = async (accId, currentStatus) => {
    const nextStatus = currentStatus === 'ACTIVE' ? 'DEACTIVE' : 'ACTIVE';
    try {
      await api.patch(`/admin/whatsapp-accounts/${accId}/admin-status`, {
        adminStatus: nextStatus
      });
      setFeedback({ type: 'success', text: `WhatsApp number status changed to ${nextStatus}` });
      await fetchTenantDetail();
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Failed to update WhatsApp account status' });
    }
  };

  if (loading) {
    return (
      <div className="cd-wrapper d-flex align-items-center justify-content-center">
        <div className="spinner-border text-success" role="status">
          <span className="visually-hidden">Loading Company Details...</span>
        </div>
      </div>
    );
  }

  if (!data?.business) {
    return (
      <div className="cd-wrapper">
        <div className="alert alert-danger shadow-sm">
          <h5>Company Not Found</h5>
          <p className="mb-0">The requested company does not exist or has been removed.</p>
          <button className="btn btn-outline-danger btn-sm mt-3" onClick={() => navigate('/admin/tenants')}>
            ← Back to Companies
          </button>
        </div>
      </div>
    );
  }

  const {
    business,
    owner,
    users = [],
    subscription,
    whatsappAccounts = [],
    campaigns = [],
    templates = [],
    leads = [],
    metrics = {},
    auditLogs = []
  } = data;

  const statusLower = (business.status || 'active').toLowerCase();
  const statusLabel = statusLower.charAt(0).toUpperCase() + statusLower.slice(1);
  const contactLine = [business.email || owner?.email, business.phone].filter(Boolean).join(' · ');

  const latestActivity = auditLogs[0]
    ? `${formatRelativeTime(auditLogs[0].created_at)} — ${auditLogs[0].action}`
    : `${formatRelativeTime(business.updated_at || business.created_at)}`;

  const sent30d = Number(metrics.sent30d || 0);
  const delivered30d = Number(metrics.delivered30d || 0);
  const read30d = Number(metrics.read30d || 0);
  const failed30d = Number(metrics.failed30d || 0);
  const pct = (val) => (sent30d > 0 ? ((val / sent30d) * 100).toFixed(1) : '0.0');

  return (
    <div className="cd-wrapper">
      {/* Global Feedback Banner */}
      {feedback.text && (
        <div className={`alert alert-${feedback.type} alert-dismissible fade show mb-3 shadow-sm`} role="alert">
          {feedback.text}
          <button type="button" className="btn-close" onClick={() => setFeedback({ type: '', text: '' })}></button>
        </div>
      )}

      {/* 1. Top Hero Row: Main Company Card + Right Green Delivery Card */}
      <div className="cd-top-grid">
        {/* Left Main White Card */}
        <div className="cd-card">
          <div className="cd-hero-header">
            <button
              type="button"
              className="cd-back-link"
              onClick={() => navigate('/admin/tenants')}
            >
              <i className="bi bi-arrow-left"></i>
              <span>Companies</span>
            </button>

            <div className="cd-header-actions">
              <button
                type="button"
                className="cd-btn-outline-slate"
                onClick={() => {
                  setSelectedPlanId(subscription?.plan_id || '');
                  setShowPlanModal(true);
                }}
                title="Change Plan"
              >
                <i className="bi bi-award"></i>
                <span>{subscription?.plan_name || 'Plan'}</span>
              </button>
              <button
                type="button"
                className="cd-btn-outline-slate"
                onClick={() => setShowPasswordModal(true)}
                title="Reset Owner Password"
              >
                <i className="bi bi-key"></i>
                <span>Reset Pass</span>
              </button>
              <button
                type="button"
                className="cd-btn-outline-slate"
                onClick={handleToggleStatus}
                title={statusLower === 'active' ? 'Suspend Company' : 'Activate Company'}
              >
                <i className={`bi ${statusLower === 'active' ? 'bi-pause-circle' : 'bi-play-circle'}`}></i>
                <span>{statusLower === 'active' ? 'Suspend' : 'Activate'}</span>
              </button>
              <button
                type="button"
                className="cd-btn-outline-green"
                onClick={() => setShowEditModal(true)}
              >
                <i className="bi bi-pencil"></i>
                <span>Edit</span>
              </button>
              <button
                type="button"
                className="cd-btn-outline-red"
                onClick={handleDeleteCompany}
              >
                <i className="bi bi-trash"></i>
                <span>Delete</span>
              </button>
            </div>
          </div>

          <div className="cd-hero-body">
            {/* Mint Company Identity Card */}
            <div className="cd-identity-box">
              <div className="cd-logo-wrap">
                {business.logo_url ? (
                  <img src={resolveCompanyLogoUrl(business.logo_url)} alt={business.name} />
                ) : (
                  <span className="cd-logo-monogram">
                    {(business.name || 'C').charAt(0).toUpperCase()}
                  </span>
                )}
              </div>

              <h1 className="cd-company-title">{business.name}</h1>
              {contactLine && <div className="cd-company-contact">{contactLine}</div>}

              <span className={`cd-status-badge ${statusLower}`}>
                {statusLabel}
              </span>

              <div className="cd-meta-lines">
                <div>Last active {latestActivity}</div>
                <div>Account {statusLower}</div>
                <div>Created {formatDateTime(business.created_at)}</div>
                {business.gst_number && <div>GST {business.gst_number}</div>}
                {(business.city || business.state) && (
                  <div>{[business.city, business.state, business.postal_code].filter(Boolean).join(', ')}</div>
                )}
                {business.website && (
                  <a
                    href={/^https?:\/\//i.test(business.website) ? business.website : `https://${business.website}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-success text-decoration-none mt-1"
                  >
                    <i className="bi bi-globe2 me-1"></i>
                    {business.website}
                  </a>
                )}
              </div>
            </div>

            {/* 2x3 Metric Tiles Grid */}
            <div className="cd-metrics-grid">
              <div className="cd-metric-tile members">
                <div className="cd-metric-left">
                  <span className="cd-metric-icon"><i className="bi bi-people"></i></span>
                  <div>
                    <div className="cd-metric-name">Members</div>
                  </div>
                </div>
                <span className="cd-metric-val">{metrics.membersCount ?? users.length}</span>
              </div>

              <div className="cd-metric-tile contacts">
                <div className="cd-metric-left">
                  <span className="cd-metric-icon"><i className="bi bi-person-vcard"></i></span>
                  <div>
                    <div className="cd-metric-name">Contacts</div>
                  </div>
                </div>
                <span className="cd-metric-val">{metrics.contactsCount || 0}</span>
              </div>

              <div className="cd-metric-tile campaigns">
                <div className="cd-metric-left">
                  <span className="cd-metric-icon"><i className="bi bi-send"></i></span>
                  <div>
                    <div className="cd-metric-name">Campaigns</div>
                  </div>
                </div>
                <span className="cd-metric-val">{metrics.campaignsCount || 0}</span>
              </div>

              <div className="cd-metric-tile templates">
                <div className="cd-metric-left">
                  <span className="cd-metric-icon"><i className="bi bi-file-earmark-text"></i></span>
                  <div>
                    <div className="cd-metric-name">Templates</div>
                  </div>
                </div>
                <span className="cd-metric-val">{metrics.templatesCount || 0}</span>
              </div>

              <div className="cd-metric-tile leads">
                <div className="cd-metric-left">
                  <span className="cd-metric-icon"><i className="bi bi-briefcase"></i></span>
                  <div>
                    <div className="cd-metric-name">Leads</div>
                  </div>
                </div>
                <span className="cd-metric-val">{metrics.leadsCount || 0}</span>
              </div>

              <div className="cd-metric-tile conversations">
                <div className="cd-metric-left">
                  <span className="cd-metric-icon"><i className="bi bi-chat-dots"></i></span>
                  <div>
                    <div className="cd-metric-name">Conversations</div>
                    <div className="cd-metric-sub">
                      {metrics.conversationsInCount || 0} in · {metrics.conversationsOutCount || 0} out
                    </div>
                  </div>
                </div>
                <span className="cd-metric-val">{metrics.conversationsCount || 0}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Gradient Card: WhatsApp Delivery 30 Days */}
        <div className="cd-delivery-card">
          <div>
            <div className="cd-delivery-eyebrow">WHATSAPP DELIVERY · 30 DAYS</div>
            <div className="cd-delivery-hero-num">{sent30d.toLocaleString()}</div>
            <div className="cd-delivery-hero-sub">campaign messages sent</div>

            <div className="cd-delivery-bars">
              <div>
                <div className="cd-delivery-bar-head">
                  <span>Delivered</span>
                  <span>{delivered30d.toLocaleString()}</span>
                </div>
                <div className="cd-delivery-track">
                  <div className="cd-delivery-fill" style={{ width: `${Math.min(100, Number(pct(delivered30d)))}%` }} />
                </div>
                <div className="cd-delivery-pct">{pct(delivered30d)}%</div>
              </div>

              <div>
                <div className="cd-delivery-bar-head">
                  <span>Read</span>
                  <span>{read30d.toLocaleString()}</span>
                </div>
                <div className="cd-delivery-track">
                  <div className="cd-delivery-fill" style={{ width: `${Math.min(100, Number(pct(read30d)))}%` }} />
                </div>
                <div className="cd-delivery-pct">{pct(read30d)}%</div>
              </div>

              <div>
                <div className="cd-delivery-bar-head">
                  <span>Failed</span>
                  <span>{failed30d.toLocaleString()}</span>
                </div>
                <div className="cd-delivery-track">
                  <div className="cd-delivery-fill" style={{ width: `${Math.min(100, Number(pct(failed30d)))}%` }} />
                </div>
                <div className="cd-delivery-pct">{pct(failed30d)}%</div>
              </div>
            </div>
          </div>

          <div className="cd-delivery-footer">
            {Number(metrics.totalMessagesSent || 0).toLocaleString()} sent all time · {Number(metrics.totalMessagesFailed || 0).toLocaleString()} failed
          </div>
        </div>
      </div>

      {/* 2. Middle Row: WhatsApp Health + Recent Activity */}
      <div className="cd-mid-grid">
        {/* WhatsApp Health Card */}
        <div className="cd-card">
          <div className="cd-card-head">
            <h2 className="cd-card-title">WhatsApp health</h2>
            <span className="small text-muted">
              {whatsappAccounts.length} {whatsappAccounts.length === 1 ? 'number' : 'numbers'}
            </span>
          </div>

          {whatsappAccounts.length === 0 ? (
            <div className="text-muted small py-3">
              No WhatsApp numbers connected for this company yet.
            </div>
          ) : (
            whatsappAccounts.map(acc => {
              const isConn = acc.status === 'connected' || acc.connection_status === 'CONNECTED';
              return (
                <div key={acc.id} className="cd-wa-row">
                  <div className="cd-wa-left">
                    <span className={`cd-wa-dot ${isConn ? 'connected' : 'offline'}`} />
                    <div>
                      <div className="fw-semibold text-dark" style={{ fontSize: '0.9rem' }}>
                        {acc.phone_number || 'Unknown number'}
                        {acc.is_primary === 1 && (
                          <span className="cd-wa-default-pill">Default</span>
                        )}
                      </div>
                      <div className="small text-muted">
                        {acc.verified_name || acc.display_name || 'No verified name'}
                      </div>
                    </div>
                  </div>

                  <div className="text-end">
                    <div className="fw-semibold text-dark" style={{ fontSize: '0.84rem' }}>
                      {acc.quality_rating && acc.quality_rating !== 'UNKNOWN' ? acc.quality_rating : 'Not reported'}
                    </div>
                    <div className="small text-success">
                      <i className="bi bi-check-circle me-1"></i>
                      {acc.status || 'connected'}
                    </div>
                    <div className="text-muted" style={{ fontSize: '0.73rem' }}>
                      {acc.last_verified_at ? formatRelativeTime(acc.last_verified_at) : 'never checked'}
                      {' · '}
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 text-decoration-none"
                        style={{ fontSize: '0.73rem' }}
                        onClick={() => handleToggleAccountAdminStatus(acc.id, acc.admin_status)}
                      >
                        {acc.admin_status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Recent Activity Card */}
        <div className="cd-card">
          <div className="cd-card-head">
            <h2 className="cd-card-title">Recent activity</h2>
          </div>

          {auditLogs.length === 0 ? (
            <div className="text-muted small py-3">
              No recent activity recorded for this company yet.
            </div>
          ) : (
            <div className="cd-timeline">
              {auditLogs.slice(0, 4).map((log) => (
                <div key={log.id} className="cd-timeline-item">
                  <span className="cd-timeline-icon">
                    <i className="bi bi-activity"></i>
                  </span>
                  <div>
                    <div className="fw-medium text-dark" style={{ fontSize: '0.88rem' }}>
                      {log.details?.message || log.action}
                    </div>
                    <div className="text-muted" style={{ fontSize: '0.76rem' }}>
                      {formatRelativeTime(log.created_at)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. Features Card */}
      <div className="cd-card cd-features-card">
        <h2 className="cd-card-title mb-1">Features</h2>
        <p className="small text-muted mb-3">
          Switch optional features on or off for this company. Changes apply immediately.
        </p>

        <div className="mb-3">
          <div className="cd-feature-header-row">
            <label className="cd-toggle-switch" htmlFor="feature-automation-toggle">
              <input
                id="feature-automation-toggle"
                name="automation_enabled"
                type="checkbox"
                checked={automationEnabled}
                disabled={savingFeatures}
                onChange={(e) => handleToggleAutomationFeature(e.target.checked)}
              />
              <span className="cd-toggle-slider"></span>
            </label>
            <label htmlFor="feature-automation-toggle" className="fw-semibold text-dark mb-0" style={{ fontSize: '14px', cursor: 'pointer' }}>
              Automation messages
            </label>
          </div>
          <div className="small text-muted mt-1">
            Lets the company admin build automatic WhatsApp conversations (product info, menus, questions) that offer customers a call back. Turning it off stops every automated conversation the company has running.
          </div>
        </div>

        <div className="row g-4">
          <div className="col-md-6">
            <label htmlFor="automations-allowed-input" className="fw-semibold text-dark small d-block">Automations allowed</label>
            <div className="cd-limit-row">
              <input
                id="automations-allowed-input"
                name="automations_limit"
                type="number"
                min="0"
                max="1000"
                className="cd-limit-input"
                value={automationsLimit}
                onChange={(e) => setAutomationsLimit(e.target.value)}
                disabled={savingFeatures}
              />
              <button
                type="button"
                className="cd-btn-outline-green"
                disabled={savingFeatures}
                onClick={handleSaveAutomationsLimit}
              >
                {savingFeatures ? 'Saving...' : 'Save'}
              </button>
            </div>
            <small className="text-muted d-block mt-2">
              How many automations the company admin can create. Default 5. Lowering it keeps the ones they already have, but they can't add more until they are below it.
            </small>
          </div>

          <div className="col-md-6">
            <label htmlFor="ai-agents-allowed-input" className="fw-semibold text-dark small d-block">AI Agents allowed</label>
            <div className="cd-limit-row">
              <input
                id="ai-agents-allowed-input"
                name="ai_agents_limit"
                type="number"
                min="0"
                max="1000"
                className="cd-limit-input"
                value={aiAgentsLimit}
                onChange={(e) => setAiAgentsLimit(e.target.value)}
                disabled={savingFeatures}
              />
              <button
                type="button"
                className="cd-btn-outline-green"
                disabled={savingFeatures}
                onClick={handleSaveAiAgentsLimit}
              >
                {savingFeatures ? 'Saving...' : 'Save'}
              </button>
            </div>
            <small className="text-muted d-block mt-2">
              How many AI Agents this company can create in Agent Studio. Default 3. Set 0 to block creating new AI Agents.
            </small>
          </div>
        </div>
      </div>

      {/* 4. Bottom Tabbed Card: Members · Campaigns · Leads & templates */}
      <div className="cd-card cd-tabs-card">
        <div className="cd-tabs-header">
          <button
            type="button"
            className={`cd-tab-btn ${activeTab === 'members' ? 'active' : ''}`}
            onClick={() => setActiveTab('members')}
          >
            Members · {users.length}
          </button>
          <button
            type="button"
            className={`cd-tab-btn ${activeTab === 'campaigns' ? 'active' : ''}`}
            onClick={() => setActiveTab('campaigns')}
          >
            Campaigns · {campaigns.length}
          </button>
          <button
            type="button"
            className={`cd-tab-btn ${activeTab === 'leads_templates' ? 'active' : ''}`}
            onClick={() => setActiveTab('leads_templates')}
          >
            Leads &amp; templates
          </button>
        </div>

        {/* Tab 1: Members */}
        {activeTab === 'members' && (
          <div className="table-responsive">
            <table className="table cd-table align-middle">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>AI Token Quota</th>
                  <th>Last seen</th>
                  <th className="text-end">Access & Limits</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="text-center py-4 text-muted">
                      No members registered for this company.
                    </td>
                  </tr>
                ) : (
                  users.map(u => {
                    const roleLabel = u.role === 'owner' ? 'Admin' : u.role.charAt(0).toUpperCase() + u.role.slice(1);
                    const uStatus = u.status || 'active';
                    const dailyUsed = Number(u.daily_tokens_used || 0);
                    const weeklyUsed = Number(u.weekly_tokens_used || 0);
                    const dailyLimitText = u.daily_token_limit !== null && u.daily_token_limit !== undefined ? Number(u.daily_token_limit).toLocaleString() : '∞';
                    const weeklyLimitText = u.weekly_token_limit !== null && u.weekly_token_limit !== undefined ? Number(u.weekly_token_limit).toLocaleString() : '∞';
                    return (
                      <tr key={u.id}>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            <span className="cd-member-avatar">
                              {(u.name || 'U').charAt(0).toUpperCase()}
                            </span>
                            <div>
                              <div className="fw-semibold text-dark">{u.name}</div>
                              <div className="small text-muted">{u.email}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="badge bg-info text-white px-2 py-1" style={{ fontSize: '0.74rem' }}>
                            {roleLabel}
                          </span>
                        </td>
                        <td>
                          <span className="d-inline-flex align-items-center gap-1 small fw-medium text-dark">
                            <span
                              style={{
                                width: '7px',
                                height: '7px',
                                borderRadius: '50%',
                                background: uStatus === 'active' ? '#10b981' : '#ef4444'
                              }}
                            />
                            {uStatus.charAt(0).toUpperCase() + uStatus.slice(1)}
                          </span>
                        </td>
                        <td className="small">
                          <div className="text-dark">
                            Daily: <strong>{dailyUsed.toLocaleString()}</strong> / {dailyLimitText}
                          </div>
                          <div className="text-muted">
                            Weekly: <strong>{weeklyUsed.toLocaleString()}</strong> / {weeklyLimitText}
                          </div>
                        </td>
                        <td className="small text-muted">
                          {formatRelativeTime(u.updated_at || u.created_at)}
                        </td>
                        <td className="text-end">
                          <div className="d-inline-flex gap-2">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              onClick={() => openUserTokenModal(u)}
                            >
                              <i className="bi bi-cpu me-1"></i>
                              AI Tokens
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-success"
                              onClick={() => openUserNavModal(u)}
                            >
                              <i className="bi bi-sliders me-1"></i>
                              Navbar Access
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
        )}

        {/* Tab 2: Campaigns */}
        {activeTab === 'campaigns' && (
          <div className="table-responsive">
            <table className="table cd-table align-middle">
              <thead>
                <tr>
                  <th>Campaign</th>
                  <th>Status</th>
                  <th>Sent</th>
                  <th>Delivered</th>
                  <th>Failed</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="text-center py-4 text-muted">
                      No campaigns launched by this company yet.
                    </td>
                  </tr>
                ) : (
                  campaigns.map(c => (
                    <tr key={c.id}>
                      <td className="fw-semibold text-dark">{c.name}</td>
                      <td>
                        <span className="badge bg-light text-dark border text-capitalize">{c.status}</span>
                      </td>
                      <td>{Number(c.sent_count || 0).toLocaleString()}</td>
                      <td className="text-success fw-semibold">{Number(c.delivered_count || 0).toLocaleString()}</td>
                      <td className="text-danger">{Number(c.failed_count || 0).toLocaleString()}</td>
                      <td className="small text-muted">{formatDateTime(c.created_at)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: Leads & Templates */}
        {activeTab === 'leads_templates' && (
          <div className="p-4">
            <div className="row g-4">
              <div className="col-lg-6">
                <h6 className="fw-bold text-dark mb-3">Templates ({templates.length})</h6>
                {templates.length === 0 ? (
                  <p className="small text-muted">No WhatsApp templates created yet.</p>
                ) : (
                  <div className="table-responsive border rounded">
                    <table className="table table-sm mb-0 align-middle">
                      <thead className="table-light">
                        <tr>
                          <th>Name</th>
                          <th>Category</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {templates.map(t => (
                          <tr key={t.id}>
                            <td className="fw-medium">{t.name}</td>
                            <td className="small text-muted">{t.category}</td>
                            <td>
                              <span className="badge bg-success-subtle text-success">{t.status}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="col-lg-6">
                <h6 className="fw-bold text-dark mb-3">Callback Leads ({leads.length})</h6>
                {leads.length === 0 ? (
                  <p className="small text-muted">No callback leads captured yet.</p>
                ) : (
                  <div className="table-responsive border rounded">
                    <table className="table table-sm mb-0 align-middle">
                      <thead className="table-light">
                        <tr>
                          <th>Contact</th>
                          <th>Phone</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {leads.map(l => (
                          <tr key={l.id}>
                            <td className="fw-medium">{l.contact_name || 'Customer'}</td>
                            <td className="small font-monospace">{l.contact_phone}</td>
                            <td>
                              <span className="badge bg-warning-subtle text-dark">{l.status}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal 1: Edit Company Profile & Settings */}
      {showEditModal && (
        <div className="tenant-modal-backdrop">
          <div className="tenant-modal-box" style={{ maxWidth: '680px', width: '95%' }}>
            <div className="tenant-modal-header">
              <h5 className="tenant-modal-title">Edit Company Profile &amp; Settings</h5>
              <button
                type="button"
                className="btn-close"
                disabled={updatingBiz}
                onClick={() => setShowEditModal(false)}
              ></button>
            </div>
            <form onSubmit={handleSaveGovernance}>
              <div className="tenant-modal-body" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
                <div className="row g-3">
                  <div className="col-12">
                    <label className="form-label small fw-semibold text-muted">Company Logo</label>
                    <div className="d-flex align-items-center gap-3 p-2 bg-light rounded border">
                      {editForm.logo_url ? (
                        <img
                          src={resolveCompanyLogoUrl(editForm.logo_url)}
                          alt="Logo"
                          style={{ width: '48px', height: '48px', objectFit: 'contain', borderRadius: '8px', background: '#fff' }}
                        />
                      ) : (
                        <i className="bi bi-image fs-4 text-muted ms-2"></i>
                      )}
                      <div className="flex-grow-1">
                        <div className="d-flex gap-2 align-items-center mb-1">
                          <label className={`btn btn-sm btn-outline-success mb-0 ${uploadingEditLogo ? 'disabled' : ''}`}>
                            {uploadingEditLogo ? 'Uploading...' : 'Upload Logo'}
                            <input
                              type="file"
                              accept=".png,.jpg,.jpeg,.webp,.svg"
                              className="d-none"
                              disabled={updatingBiz || uploadingEditLogo}
                              onChange={handleEditLogoUpload}
                            />
                          </label>
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Logo URL"
                            value={editForm.logo_url}
                            onChange={(e) => setEditForm({ ...editForm, logo_url: e.target.value })}
                            disabled={updatingBiz}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="col-md-6">
                    <label className="form-label small fw-semibold text-muted">Company Name *</label>
                    <input
                      type="text"
                      className="form-control"
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                      required
                      disabled={updatingBiz}
                    />
                  </div>

                  <div className="col-md-6">
                    <label className="form-label small fw-semibold text-muted">Email</label>
                    <input
                      type="email"
                      className="form-control"
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                      disabled={updatingBiz}
                    />
                  </div>

                  <div className="col-md-6">
                    <label className="form-label small fw-semibold text-muted">Phone</label>
                    <input
                      type="tel"
                      className="form-control"
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                      disabled={updatingBiz}
                    />
                  </div>

                  <div className="col-md-6">
                    <label className="form-label small fw-semibold text-muted">GST Number</label>
                    <input
                      type="text"
                      className="form-control text-uppercase font-monospace"
                      value={editForm.gst_number}
                      onChange={(e) => setEditForm({ ...editForm, gst_number: e.target.value })}
                      disabled={updatingBiz}
                    />
                  </div>

                  <div className="col-md-6">
                    <label className="form-label small fw-semibold text-muted">Website</label>
                    <input
                      type="url"
                      className="form-control"
                      value={editForm.website}
                      onChange={(e) => setEditForm({ ...editForm, website: e.target.value })}
                      disabled={updatingBiz}
                    />
                  </div>

                  <div className="col-md-3">
                    <label className="form-label small fw-semibold text-muted">Timezone</label>
                    <select
                      className="form-select"
                      value={editForm.timezone}
                      onChange={(e) => setEditForm({ ...editForm, timezone: e.target.value })}
                      disabled={updatingBiz}
                    >
                      <option value="Asia/Kolkata">Asia/Kolkata (IST +5:30)</option>
                      <option value="Asia/Dubai">Asia/Dubai (GST +4:00)</option>
                      <option value="Europe/London">Europe/London (GMT/BST)</option>
                      <option value="America/New_York">America/New_York (EST/EDT)</option>
                      <option value="UTC">UTC</option>
                    </select>
                  </div>

                  <div className="col-md-3">
                    <label className="form-label small fw-semibold text-muted">Status</label>
                    <select
                      className="form-select"
                      value={editForm.status}
                      onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                      disabled={updatingBiz}
                    >
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                      <option value="pending">Pending</option>
                    </select>
                  </div>

                  <div className="col-12">
                    <label className="form-label small fw-semibold text-muted">Address</label>
                    <textarea
                      className="form-control"
                      rows="2"
                      value={editForm.address}
                      onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                      disabled={updatingBiz}
                    />
                  </div>

                  <div className="col-md-3">
                    <label className="form-label small fw-semibold text-muted">Country</label>
                    <select
                      className="form-select"
                      value={editForm.country}
                      onChange={(e) => setEditForm({ ...editForm, country: e.target.value, state: '' })}
                      disabled={updatingBiz}
                    >
                      {COUNTRY_OPTIONS.map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div className="col-md-3">
                    <label className="form-label small fw-semibold text-muted">State</label>
                    {editForm.country === 'India' ? (
                      <select
                        className="form-select"
                        value={editForm.state}
                        onChange={(e) => setEditForm({ ...editForm, state: e.target.value })}
                        disabled={updatingBiz}
                      >
                        <option value="">Select State</option>
                        {INDIAN_STATES.map(s => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        className="form-control"
                        value={editForm.state}
                        onChange={(e) => setEditForm({ ...editForm, state: e.target.value })}
                        disabled={updatingBiz}
                      />
                    )}
                  </div>

                  <div className="col-md-3">
                    <label className="form-label small fw-semibold text-muted">City</label>
                    <input
                      type="text"
                      className="form-control"
                      value={editForm.city}
                      onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                      disabled={updatingBiz}
                    />
                  </div>

                  <div className="col-md-3">
                    <label className="form-label small fw-semibold text-muted">Postal Code</label>
                    <input
                      type="text"
                      className="form-control"
                      value={editForm.postal_code}
                      onChange={(e) => setEditForm({ ...editForm, postal_code: e.target.value })}
                      disabled={updatingBiz}
                    />
                  </div>

                  <div className="col-12">
                    <label className="form-label small fw-semibold text-muted">Description</label>
                    <textarea
                      className="form-control"
                      rows="2"
                      value={editForm.description}
                      onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                      disabled={updatingBiz}
                    />
                  </div>

                  <div className="col-12">
                    <label className="form-label small fw-semibold text-muted">
                      Allowed / Pre-Approved Phone Numbers (Comma Separated)
                    </label>
                    <input
                      type="text"
                      className="form-control font-monospace"
                      placeholder="e.g. +91 70814 99089, +91 86014 67210"
                      value={editForm.allowedNumbersInput}
                      onChange={(e) => setEditForm({ ...editForm, allowedNumbersInput: e.target.value })}
                      disabled={updatingBiz}
                    />
                  </div>
                </div>
              </div>

              <div className="tenant-modal-footer">
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  disabled={updatingBiz}
                  onClick={() => setShowEditModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-success btn-sm"
                  disabled={updatingBiz || uploadingEditLogo}
                >
                  {updatingBiz ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Change Subscription Plan */}
      {showPlanModal && (
        <div className="tenant-modal-backdrop">
          <div className="tenant-modal-box">
            <div className="tenant-modal-header">
              <h5 className="tenant-modal-title">Change Company Subscription Plan</h5>
              <button
                type="button"
                className="btn-close"
                disabled={updatingPlan}
                onClick={() => setShowPlanModal(false)}
              ></button>
            </div>
            <form onSubmit={handleChangePlan}>
              <div className="tenant-modal-body">
                <p className="text-muted small mb-3">
                  Switch <strong>{business.name}</strong> to a different plan tier. Quotas and limits apply immediately.
                </p>

                <div className="mb-3">
                  <label className="form-label small fw-semibold text-muted">Select Plan</label>
                  <select
                    className="form-select"
                    value={selectedPlanId}
                    onChange={(e) => setSelectedPlanId(e.target.value)}
                    required
                    disabled={updatingPlan}
                  >
                    <option value="">-- Choose Subscription Plan --</option>
                    {plans.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} — ${Number(p.monthly_price).toFixed(2)}/mo ({Number(p.max_messages_per_month).toLocaleString()} msgs)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="tenant-modal-footer">
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  disabled={updatingPlan}
                  onClick={() => setShowPlanModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-success btn-sm"
                  disabled={updatingPlan || !selectedPlanId}
                >
                  {updatingPlan ? 'Updating...' : 'Update Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Reset Owner Password */}
      {showPasswordModal && (
        <div className="tenant-modal-backdrop">
          <div className="tenant-modal-box">
            <div className="tenant-modal-header">
              <h5 className="tenant-modal-title">Reset Owner Password</h5>
              <button
                type="button"
                className="btn-close"
                disabled={resettingPass}
                onClick={() => setShowPasswordModal(false)}
              ></button>
            </div>
            <form onSubmit={handleResetPassword}>
              <div className="tenant-modal-body">
                <div className="p-3 bg-light rounded-3 mb-3 border">
                  <div className="small text-muted">Company: <strong>{business.name}</strong></div>
                  <div className="small text-muted">Owner Email: <strong>{owner?.email || 'N/A'}</strong></div>
                </div>

                <div className="mb-3">
                  <label className="form-label small fw-semibold text-muted">New Password</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Enter at least 6 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    disabled={resettingPass}
                  />
                  <div className="d-flex justify-content-end mt-1">
                    <button
                      type="button"
                      className="btn btn-link btn-sm p-0 text-decoration-none"
                      onClick={() => {
                        const gen = 'Pass@' + Math.random().toString(36).slice(-6) + '!';
                        setNewPassword(gen);
                      }}
                    >
                      Generate Strong Password
                    </button>
                  </div>
                </div>
              </div>

              <div className="tenant-modal-footer">
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  disabled={resettingPass}
                  onClick={() => setShowPasswordModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-success btn-sm"
                  disabled={resettingPass || !newPassword}
                >
                  {resettingPass ? 'Resetting...' : 'Set New Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Per-User Navbar & Feature Access Modal */}
      {navModalUser && (
        <div
          className="tenant-modal-backdrop"
          style={{ background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)', zIndex: 1060 }}
          onClick={() => !savingNavAccess && setNavModalUser(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              maxWidth: '860px',
              width: '95%',
              boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)',
              border: '1px solid #e2e8f0',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              maxHeight: '88vh'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="d-flex justify-content-between align-items-center px-4 py-3 border-bottom"
              style={{ background: '#ffffff' }}
            >
              <div className="d-flex align-items-center gap-2">
                <span
                  className="d-inline-flex align-items-center justify-content-center rounded-3"
                  style={{ width: 38, height: 38, background: '#dcfce7', color: '#16a34a', fontSize: '1.1rem' }}
                >
                  <i className="bi bi-sliders"></i>
                </span>
                <div>
                  <h6 className="mb-0 fw-bold text-dark">
                    Navbar & Feature Access — {navModalUser.name}
                  </h6>
                  <small className="text-muted">
                    {navModalUser.email} · Toggle OFF to hide items from this user's sidebar
                  </small>
                </div>
              </div>
              <button
                type="button"
                className="btn-close"
                disabled={savingNavAccess}
                onClick={() => setNavModalUser(null)}
              />
            </div>

            <div className="px-4 py-3" style={{ background: '#f8fafc', overflowY: 'auto', flex: 1 }}>
              {loadingNavAccess ? (
                <div className="text-center py-5 text-muted small">Loading user permissions...</div>
              ) : (
                <>
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 bg-white border rounded-3 px-3 py-2">
                    <span className="small text-muted">
                      Visible Features:{' '}
                      <strong className="text-success">{ALL_NAV_FEATURE_KEYS.length - navHiddenItems.length}</strong> /{' '}
                      {ALL_NAV_FEATURE_KEYS.length}
                    </span>
                    <div className="d-flex gap-2">
                      <button type="button" className="btn btn-sm btn-outline-success rounded-pill px-3" onClick={() => setNavHiddenItems([])}>
                        Show All
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger rounded-pill px-3"
                        onClick={() => setNavHiddenItems(ALL_NAV_FEATURE_KEYS.filter((k) => k !== 'dashboard'))}
                      >
                        Hide All (Except Dashboard)
                      </button>
                    </div>
                  </div>

                  <div style={{ columnCount: 2, columnGap: '1rem' }}>
                    {NAV_FEATURE_SECTIONS.map((sec) => (
                      <div
                        key={sec.heading}
                        className="bg-white border rounded-3 p-3 mb-3"
                        style={{ breakInside: 'avoid', boxShadow: '0 1px 3px rgba(15, 23, 42, 0.03)' }}
                      >
                        <div className="small fw-bold text-uppercase text-muted mb-2 pb-1 border-bottom" style={{ letterSpacing: '0.04em', fontSize: '0.72rem' }}>
                          {sec.heading}
                        </div>
                        {sec.items.map((item, idx) => {
                          const isShown = !navHiddenItems.includes(item.key);
                          return (
                            <div
                              key={item.key}
                              className={`d-flex justify-content-between align-items-center py-2 ${idx < sec.items.length - 1 ? 'border-bottom' : ''}`}
                              style={{ borderColor: '#f1f5f9' }}
                            >
                              <span className="small fw-medium text-dark">
                                <i className={`bi ${item.icon} me-2 text-success`}></i>
                                {item.label}
                              </span>
                              <div className="form-check form-switch mb-0">
                                <input
                                  className="form-check-input"
                                  type="checkbox"
                                  checked={isShown}
                                  onChange={() =>
                                    setNavHiddenItems((prev) =>
                                      prev.includes(item.key)
                                        ? prev.filter((k) => k !== item.key)
                                        : [...prev, item.key]
                                    )
                                  }
                                  style={{
                                    cursor: 'pointer',
                                    width: '2.4em',
                                    height: '1.25em',
                                    backgroundColor: isShown ? '#16a34a' : '#cbd5e1',
                                    borderColor: isShown ? '#16a34a' : '#cbd5e1'
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div
              className="d-flex justify-content-end gap-2 px-4 py-3 border-top"
              style={{ background: '#ffffff' }}
            >
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm px-3"
                disabled={savingNavAccess}
                onClick={() => setNavModalUser(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-success btn-sm px-4 fw-semibold"
                disabled={savingNavAccess || loadingNavAccess}
                onClick={handleSaveUserNavAccess}
              >
                <i className="bi bi-check2-circle me-1"></i>
                {savingNavAccess ? 'Saving...' : 'Save Access'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Per-User Daily & Weekly AI Token Limits Modal */}
      {tokenModalUser && (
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
          onClick={() => !savingTokenLimits && setTokenModalUser(null)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '520px',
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
                  <i className="bi bi-cpu text-primary me-2"></i>
                  AI Token Limits — {tokenModalUser.name}
                </h5>
                <div className="small text-muted">{tokenModalUser.email}</div>
              </div>
              <button
                type="button"
                className="btn-close"
                disabled={savingTokenLimits}
                onClick={() => setTokenModalUser(null)}
              />
            </div>

            <form onSubmit={handleSaveUserTokenLimits}>
              <div className="p-4">
                <div className="row g-2 mb-3">
                  <div className="col-6">
                    <div className="p-2 rounded border bg-light small">
                      <div className="text-muted">Today Used</div>
                      <div className="fw-bold text-dark fs-6">
                        {Number(tokenModalUser.daily_tokens_used || 0).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <div className="col-6">
                    <div className="p-2 rounded border bg-light small">
                      <div className="text-muted">7-Day Used</div>
                      <div className="fw-bold text-dark fs-6">
                        {Number(tokenModalUser.weekly_tokens_used || 0).toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mb-3">
                  <label className="form-label fw-semibold small mb-1">
                    Daily AI Token Limit (leave blank for Unlimited)
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="form-control"
                    placeholder="Unlimited (e.g. 10000)"
                    value={tokenForm.dailyTokenLimit}
                    onChange={(e) => setTokenForm({ ...tokenForm, dailyTokenLimit: e.target.value })}
                  />
                  <div className="d-flex flex-wrap gap-1 mt-2">
                    {[
                      { label: 'Unlimited', val: '' },
                      { label: '5,000', val: '5000' },
                      { label: '20,000', val: '20000' },
                      { label: '50,000', val: '50000' }
                    ].map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        className="btn btn-outline-secondary btn-sm py-0 px-2"
                        style={{ fontSize: '0.75rem' }}
                        onClick={() => setTokenForm({ ...tokenForm, dailyTokenLimit: p.val })}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mb-1">
                  <label className="form-label fw-semibold small mb-1">
                    Weekly AI Token Limit (leave blank for Unlimited)
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="form-control"
                    placeholder="Unlimited (e.g. 50000)"
                    value={tokenForm.weeklyTokenLimit}
                    onChange={(e) => setTokenForm({ ...tokenForm, weeklyTokenLimit: e.target.value })}
                  />
                  <div className="d-flex flex-wrap gap-1 mt-2">
                    {[
                      { label: 'Unlimited', val: '' },
                      { label: '25,000', val: '25000' },
                      { label: '100,000', val: '100000' },
                      { label: '250,000', val: '250000' }
                    ].map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        className="btn btn-outline-secondary btn-sm py-0 px-2"
                        style={{ fontSize: '0.75rem' }}
                        onClick={() => setTokenForm({ ...tokenForm, weeklyTokenLimit: p.val })}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="d-flex justify-content-end gap-2 px-4 py-3 border-top bg-light">
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm px-3"
                  disabled={savingTokenLimits}
                  onClick={() => setTokenModalUser(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm px-4 fw-semibold"
                  disabled={savingTokenLimits}
                >
                  <i className="bi bi-check2-circle me-1"></i>
                  {savingTokenLimits ? 'Saving...' : 'Save Token Limits'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
