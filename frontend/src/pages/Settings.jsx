import React, { useState, useEffect, useRef } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import AiwavoHeader from '../components/AiwavoHeader';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';
import iconImg from '../assets/icon.png';
import '../styles/settings.css';

const WHATSAPP_VERTICALS = [
  'OTHER', 'AUTO', 'BEAUTY', 'APPAREL', 'EDU', 'ENTERTAIN', 'EVENT_PLAN',
  'FINANCE', 'GROCERY', 'GOVT', 'HOTEL', 'HEALTH', 'NONPROFIT',
  'PROF_SERVICES', 'RETAIL', 'TRAVEL', 'RESTAURANT', 'NOT_A_BIZ'
];

export default function Settings() {
  const { business } = useAuth();
  const outletContext = useOutletContext();
  const onToggleSidebar = outletContext?.onToggleSidebar;
  const [searchParams] = useSearchParams();
  const isProfileTab = searchParams.get('tab') === 'profile';

  const fileInputRef = useRef(null);
  const [profileData, setProfileData] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [syncingProfile, setSyncingProfile] = useState(false);
  const [uploadingPicture, setUploadingPicture] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    about: '',
    description: '',
    address: '',
    email: '',
    vertical: 'OTHER',
    websites: ['']
  });

  const webhookUrl = `${window.location.origin}/api/webhooks/whatsapp`;
  const verifyToken = 'campaignflow_meta_verify_token_xyz';

  // Security & Masking State
  const [isVerified, setIsVerified] = useState(false);
  const [showUrl, setShowUrl] = useState(false);
  const [showToken, setShowToken] = useState(false);

  // Password Modal State
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [showPasswordPlain, setShowPasswordPlain] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [pendingAction, setPendingAction] = useState(null); // 'COPY_URL' | 'COPY_TOKEN' | 'TOGGLE_URL' | 'TOGGLE_TOKEN'

  // Feedback Toasts
  const [copiedField, setCopiedField] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const MASKED_STRING = '••••••••••••••••••••••••••••••••••••••••';

  const syncFormFromProfile = (d) => {
    if (!d) return;
    const siteList = Array.isArray(d.websites) && d.websites.length > 0
      ? d.websites.slice(0, 2)
      : (d.website ? [d.website] : ['']);
    setProfileForm({
      about: d.about || '',
      description: d.description || '',
      address: d.address || '',
      email: d.email || '',
      vertical: d.vertical || 'OTHER',
      websites: siteList
    });
  };

  const fetchBusinessProfile = async (isSync = false) => {
    try {
      if (isSync) setSyncingProfile(true);
      else setLoadingProfile(true);
      const res = await api.get('/whatsapp/business-profile');
      if (res.data?.success) {
        setProfileData(res.data.data);
        syncFormFromProfile(res.data.data);
        if (isSync) {
          setFeedback({ type: 'success', text: 'WhatsApp Business Profile synced with Meta!' });
        }
      }
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to sync WhatsApp Business Profile' });
    } finally {
      setLoadingProfile(false);
      setSyncingProfile(false);
    }
  };

  const handleSaveBusinessProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setFeedback({ type: '', text: '' });
    try {
      const cleanedWebsites = (profileForm.websites || []).map(w => w.trim()).filter(Boolean).slice(0, 2);
      const res = await api.put('/whatsapp/business-profile', {
        ...profileForm,
        websites: cleanedWebsites
      });
      if (res.data?.success) {
        setProfileData(res.data.data);
        syncFormFromProfile(res.data.data);
        setFeedback({ type: 'success', text: 'WhatsApp Business Profile updated on Meta successfully!' });
      }
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err.response?.data?.error?.message || err.response?.data?.message || 'Failed to update WhatsApp Business Profile'
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRemoveProfilePicture = async () => {
    try {
      setUploadingPicture(true);
      setFeedback({ type: '', text: '' });
      const res = await api.delete('/whatsapp/business-profile/picture');
      if (res.data?.success) {
        setProfileData(res.data.data);
        setFeedback({ type: 'info', text: 'Profile picture removed.' });
      }
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err.response?.data?.error?.message || err.response?.data?.message || 'Failed to remove profile picture'
      });
    } finally {
      setUploadingPicture(false);
    }
  };

  useEffect(() => {
    if (isProfileTab) {
      fetchBusinessProfile(false);
    }
  }, [isProfileTab]);

  const handleProfilePictureChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const formData = new FormData();
    formData.append('picture', file);
    try {
      setUploadingPicture(true);
      setFeedback({ type: '', text: '' });
      const res = await api.post('/whatsapp/business-profile/picture', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (res.data?.success) {
        setProfileData(res.data.data);
        setFeedback({ type: 'success', text: 'Profile picture uploaded to Meta and verified!' });
      }
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err.response?.data?.error?.message || err.response?.data?.message || 'Failed to update profile picture'
      });
    } finally {
      setUploadingPicture(false);
    }
  };

  const formatSyncedDate = (dateStr) => {
    if (!dateStr) return 'Not synced yet';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 'Not synced yet';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) +
      ', ' +
      d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  };

  // Trigger copy or reveal with password verification gate
  const requestProtectedAction = (actionType) => {
    if (isVerified) {
      executeAction(actionType);
      return;
    }

    setPendingAction(actionType);
    setPasswordInput('');
    setPasswordError('');
    setShowPasswordModal(true);
  };

  const executeAction = (actionType) => {
    if (actionType === 'COPY_URL') {
      navigator.clipboard.writeText(webhookUrl);
      setCopiedField('URL');
      setFeedback({ type: 'success', text: 'Callback URL copied to clipboard!' });
      setTimeout(() => setCopiedField(null), 2500);
      setTimeout(() => setFeedback({ type: '', text: '' }), 3500);
    } else if (actionType === 'COPY_TOKEN') {
      navigator.clipboard.writeText(verifyToken);
      setCopiedField('TOKEN');
      setFeedback({ type: 'success', text: 'Verify Token copied to clipboard!' });
      setTimeout(() => setCopiedField(null), 2500);
      setTimeout(() => setFeedback({ type: '', text: '' }), 3500);
    } else if (actionType === 'TOGGLE_URL') {
      setShowUrl((prev) => !prev);
    } else if (actionType === 'TOGGLE_TOKEN') {
      setShowToken((prev) => !prev);
    }
  };

  // Submit Password Verification
  const handleVerifyPassword = async (e) => {
    e.preventDefault();
    if (!passwordInput.trim()) {
      setPasswordError('Please enter your account password.');
      return;
    }

    try {
      setVerifying(true);
      setPasswordError('');

      const res = await api.post('/auth/verify-password', { password: passwordInput });
      if (res.data?.success) {
        setIsVerified(true);
        setShowPasswordModal(false);

        // Auto reveal both fields for user convenience
        setShowUrl(true);
        setShowToken(true);

        // Execute the intended action
        if (pendingAction) {
          executeAction(pendingAction);
        }
      }
    } catch (err) {
      setPasswordError(
        err.response?.data?.error?.message || 'Incorrect password. Please enter your valid account password.'
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div>
      <AiwavoHeader
        title={isProfileTab ? 'WhatsApp Business Profile' : 'Settings'}
        subtitle={isProfileTab ? 'Manage your public WhatsApp Business identity & logo' : 'Platform configuration, tenant profile & Meta Webhook callback'}
        onToggleSidebar={onToggleSidebar}
      />

      <div className="settings-page-container">
        {feedback.text && (
          <div className={`alert alert-${feedback.type} alert-dismissible fade show mb-4`} role="alert">
            <i className={`bi ${feedback.type === 'danger' ? 'bi-exclamation-triangle-fill' : 'bi-check-circle-fill'} me-2`}></i>
            {feedback.text}
            <button type="button" className="btn-close" onClick={() => setFeedback({ type: '', text: '' })}></button>
          </div>
        )}

        {isProfileTab ? (
          <div>
            {/* Top Header Card */}
            <div className="bg-white rounded-4 border p-4 shadow-sm mb-4 d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
              <div>
                <h2 className="fw-bold text-dark mb-1" style={{ fontSize: '18.5px' }}>
                  WhatsApp Business Profile
                </h2>
                <div className="text-secondary" style={{ fontSize: '13px' }}>
                  Last synced {formatSyncedDate(profileData?.lastSyncedAt)}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm fw-semibold d-inline-flex align-items-center gap-2 px-3 py-2"
                style={{
                  borderRadius: '8px',
                  border: '1px solid #86efac',
                  backgroundColor: '#ffffff',
                  color: '#10b981',
                  fontSize: '13.5px'
                }}
                onClick={() => fetchBusinessProfile(true)}
                disabled={syncingProfile || loadingProfile}
              >
                <i className={`bi bi-arrow-clockwise ${syncingProfile ? 'spin' : ''}`}></i>
                <span>{syncingProfile ? 'Syncing...' : 'Sync with WhatsApp'}</span>
              </button>
            </div>

            {loadingProfile && !profileData ? (
              <div className="text-center py-5">
                <div className="spinner-border text-success" role="status"></div>
              </div>
            ) : (
              <div className="row g-4 align-items-start">
                {/* Left Column */}
                <div className="col-12 col-lg-8 d-flex flex-column gap-4">
                  {/* Card 1: Profile Picture */}
                  <div className="bg-white rounded-4 border p-4 shadow-sm">
                    <h4 className="fw-bold text-dark mb-1" style={{ fontSize: '16.5px' }}>
                      Profile Picture
                    </h4>
                    <p className="text-secondary mb-3" style={{ fontSize: '12.5px', lineHeight: 1.5 }}>
                      Max size of 5MB allowed. Image size of 640x640 is recommended. Images with a height or width of less than 192px may cause issues.
                    </p>
                    <div className="d-flex flex-wrap align-items-center gap-3">
                      <img
                        src={profileData?.profilePictureUrl || iconImg}
                        alt="WhatsApp Business Logo"
                        className="rounded-circle border shadow-xs flex-shrink-0"
                        style={{ width: '68px', height: '68px', objectFit: 'cover', backgroundColor: '#f8fafc' }}
                      />
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="d-none"
                        onChange={handleProfilePictureChange}
                      />
                      <div className="d-flex align-items-center gap-2">
                        <button
                          type="button"
                          className="btn btn-sm fw-semibold px-3 py-1"
                          style={{ backgroundColor: 'rgba(var(--bs-success-rgb), var(--bs-bg-opacity, 1))', borderColor: 'rgba(var(--bs-success-rgb), var(--bs-bg-opacity, 1))', color: '#ffffff', borderRadius: '8px', fontSize: '13px' }}
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploadingPicture}
                        >
                          {uploadingPicture ? 'Uploading...' : 'Change'}
                        </button>
                        {profileData?.profilePictureUrl && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary fw-semibold px-3 py-1"
                            style={{ borderRadius: '8px', fontSize: '13px' }}
                            onClick={handleRemoveProfilePicture}
                            disabled={uploadingPicture}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Editable Business Information */}
                  <div className="bg-white rounded-4 border p-4 shadow-sm">
                    <div className="d-flex align-items-center justify-content-between gap-2 mb-3 pb-3 border-bottom">
                      <div>
                        <h4 className="fw-bold text-dark mb-0" style={{ fontSize: '16.5px' }}>
                          Business Information
                        </h4>
                        <div className="text-muted small">
                          {profileData?.businessName || 'Not set'} &middot; {profileData?.phoneNumber || 'Not set'}
                        </div>
                      </div>
                      <span
                        className={`badge px-2 py-1 ${profileData?.connected ? 'bg-success' : 'bg-secondary'}`}
                        style={{ fontSize: '12px', borderRadius: '6px' }}
                      >
                        {profileData?.connected ? 'Connected' : 'Not Connected'}
                      </span>
                    </div>

                    <form onSubmit={handleSaveBusinessProfile}>
                      <div className="row g-3">
                        <div className="col-md-6">
                          <label className="form-label fw-semibold text-dark mb-1" style={{ fontSize: '14px' }}>Description</label>
                          <div className="text-secondary mb-2" style={{ fontSize: '12px' }}>
                            Description of the business. Maximum of 256 characters.
                          </div>
                          <input
                            type="text"
                            maxLength={256}
                            className="form-control bg-light border-0"
                            placeholder="Enter Description"
                            value={profileForm.description}
                            onChange={(e) => setProfileForm({ ...profileForm, description: e.target.value })}
                          />
                        </div>

                        <div className="col-md-6">
                          <label className="form-label fw-semibold text-dark mb-1" style={{ fontSize: '14px' }}>Address</label>
                          <div className="text-secondary mb-2" style={{ fontSize: '12px' }}>
                            Address of the business. Maximum of 256 characters.
                          </div>
                          <input
                            type="text"
                            maxLength={256}
                            className="form-control bg-light border-0"
                            placeholder="Enter Address"
                            value={profileForm.address}
                            onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                          />
                        </div>

                        <div className="col-md-6">
                          <label className="form-label fw-semibold text-dark mb-1" style={{ fontSize: '14px' }}>Email</label>
                          <div className="text-secondary mb-2" style={{ fontSize: '12px' }}>
                            Email address (in valid email format) to contact the business. Maximum of 128 characters.
                          </div>
                          <input
                            type="email"
                            maxLength={128}
                            className="form-control bg-light border-0"
                            placeholder="Enter Email"
                            value={profileForm.email}
                            onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                          />
                        </div>

                        <div className="col-md-6">
                          <label className="form-label fw-semibold text-dark mb-1" style={{ fontSize: '14px' }}>Vertical</label>
                          <div className="text-secondary mb-2" style={{ fontSize: '12px' }}>
                            Industry of the business.
                          </div>
                          <select
                            className="form-select bg-light border-0"
                            value={profileForm.vertical}
                            onChange={(e) => setProfileForm({ ...profileForm, vertical: e.target.value })}
                          >
                            {WHATSAPP_VERTICALS.map((v) => (
                              <option key={v} value={v}>{v}</option>
                            ))}
                          </select>
                        </div>

                        <div className="col-md-6">
                          <label className="form-label fw-semibold text-dark mb-1" style={{ fontSize: '14px' }}>About</label>
                          <div className="text-secondary mb-2" style={{ fontSize: '12px' }}>
                            Short status shown under your business name. Maximum of 139 characters.
                          </div>
                          <input
                            type="text"
                            maxLength={139}
                            className="form-control bg-light border-0"
                            placeholder="Enter About"
                            value={profileForm.about}
                            onChange={(e) => setProfileForm({ ...profileForm, about: e.target.value })}
                          />
                        </div>

                        <div className="col-md-6">
                          <label className="form-label fw-semibold text-dark mb-1" style={{ fontSize: '14px' }}>Websites</label>
                          <div className="text-secondary mb-2" style={{ fontSize: '12px' }}>
                            URLs (including http:// or https://). Maximum of 2 websites with 256 characters each.
                          </div>
                          <div className="d-flex flex-column gap-2">
                            {(profileForm.websites || ['']).map((site, idx) => (
                              <div key={idx} className="d-flex align-items-center gap-2">
                                <input
                                  type="url"
                                  maxLength={256}
                                  className="form-control bg-light border-0"
                                  placeholder="https://yourwebsite.com"
                                  value={site}
                                  onChange={(e) => {
                                    const next = [...(profileForm.websites || [''])];
                                    next[idx] = e.target.value;
                                    setProfileForm({ ...profileForm, websites: next });
                                  }}
                                />
                                {idx === (profileForm.websites?.length || 1) - 1 && (profileForm.websites?.length || 1) < 2 && (
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-secondary"
                                    title="Add second website"
                                    onClick={() => setProfileForm({ ...profileForm, websites: [...(profileForm.websites || ['']), ''] })}
                                  >
                                    <i className="bi bi-plus-lg"></i>
                                  </button>
                                )}
                                {(profileForm.websites?.length || 1) > 1 && (
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-danger"
                                    title="Remove website"
                                    onClick={() => {
                                      const next = (profileForm.websites || []).filter((_, i) => i !== idx);
                                      setProfileForm({ ...profileForm, websites: next.length ? next : [''] });
                                    }}
                                  >
                                    <i className="bi bi-x-lg"></i>
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="d-flex justify-content-end gap-2 mt-4 pt-3 border-top">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary px-3 py-2"
                          style={{ borderRadius: '8px' }}
                          disabled={savingProfile}
                          onClick={() => syncFormFromProfile(profileData)}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="btn btn-sm fw-semibold px-4 py-2"
                          style={{ backgroundColor: 'rgba(var(--bs-success-rgb), var(--bs-bg-opacity, 1))', borderColor: 'rgba(var(--bs-success-rgb), var(--bs-bg-opacity, 1))', color: '#ffffff', borderRadius: '8px' }}
                          disabled={savingProfile}
                        >
                          {savingProfile ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>

                {/* Right Column: About your WhatsApp profile */}
                <div className="col-12 col-lg-4">
                  <div className="bg-white rounded-4 border p-4 shadow-sm">
                    <div className="d-flex align-items-center gap-2 mb-3">
                      <i className="bi bi-info-circle text-success fs-5"></i>
                      <h5 className="fw-bold text-dark mb-0" style={{ fontSize: '16px' }}>
                        About your WhatsApp profile
                      </h5>
                    </div>

                    <p className="text-secondary" style={{ fontSize: '13px', lineHeight: 1.55 }}>
                      This is the identity your customers see when they receive a message from you &mdash; the picture, the name and the business details WhatsApp shows on your profile card.
                    </p>

                    <div className="mb-3">
                      <div className="fw-bold text-dark mb-1" style={{ fontSize: '13px' }}>The picture is yours</div>
                      <p className="text-secondary mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                        Upload your own business logo. Aiwavo never replaces a customer profile picture with its own branding.
                      </p>
                    </div>

                    <div className="mb-3">
                      <div className="fw-bold text-dark mb-1" style={{ fontSize: '13px' }}>Square works best</div>
                      <p className="text-secondary mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                        WhatsApp crops the picture into a circle. A square logo with some padding around it survives that crop cleanly.
                      </p>
                    </div>

                    <div className="mb-3">
                      <div className="fw-bold text-dark mb-1" style={{ fontSize: '13px' }}>Name and number are fixed</div>
                      <p className="text-secondary mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                        Your business name is approved by Meta and changed in Business Manager, not here. The same goes for the phone number.
                      </p>
                    </div>

                    <div className="mb-3">
                      <div className="fw-bold text-dark mb-1" style={{ fontSize: '13px' }}>Updates take a moment</div>
                      <p className="text-secondary mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                        The new picture is sent to Meta and can take a few seconds to appear. We read the profile back afterwards to confirm it took.
                      </p>
                    </div>

                    <div
                      className="p-3 rounded-2 text-secondary"
                      style={{
                        backgroundColor: '#f8fafc',
                        borderLeft: '3px solid #10b981',
                        fontSize: '12.5px',
                        lineHeight: 1.5
                      }}
                    >
                      Changing the picture affects what every one of your customers sees in WhatsApp &mdash; it is not limited to new conversations.
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
        {/* 1. Hero Banner */}
        <div className="settings-hero-banner">
          <div className="settings-hero-left">
            <div className="settings-hero-icon">
              <i className="bi bi-gear-fill"></i>
            </div>
            <div>
              <h1 className="settings-hero-title">Workspace & API Configuration</h1>
              <p className="settings-hero-subtitle">
                Manage your tenant environment, security policies, and official Meta Cloud API Webhook endpoints.
              </p>
            </div>
          </div>
        </div>

        {/* 2. Settings Grid */}
        <div className="row g-4">
          {/* Workspace Profile */}
          <div className="col-12 col-lg-6">
            <div className="settings-card">
              <div className="settings-card-header">
                <h5 className="settings-card-title">
                  <i className="bi bi-building text-success"></i>
                  <span>Workspace Profile</span>
                </h5>
                <span className="badge bg-success-subtle text-success fw-bold px-2 py-1">Verified Tenant</span>
              </div>
              <div className="settings-card-body">
                <div className="mb-3">
                  <label className="settings-label">Workspace Name</label>
                  <input type="text" className="settings-input" defaultValue={business?.name} readOnly />
                </div>
                <div className="mb-3">
                  <label className="settings-label">Tenant Slug Identifier</label>
                  <input type="text" className="settings-input font-monospace" defaultValue={business?.slug} readOnly />
                </div>
                <div className="mb-3">
                  <label className="settings-label">Workspace Timezone</label>
                  <input
                    type="text"
                    className="settings-input"
                    defaultValue={business?.timezone || 'Asia/Kolkata'}
                    readOnly
                  />
                </div>
                <div className="mb-3">
                  <label className="settings-label">Tenant Status</label>
                  <div>
                    <span className="badge bg-success-subtle text-success border border-success-subtle px-3 py-2 fw-bold">
                      <i className="bi bi-patch-check-fill me-1"></i> {business?.status || 'Active'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Meta Webhook Integration Guide */}
          <div className="col-12 col-lg-6">
            <div className="settings-card">
              <div className="settings-card-header">
                <h5 className="settings-card-title">
                  <i className="bi bi-shield-lock-fill text-primary"></i>
                  <span>Meta Cloud API Webhook Setup</span>
                </h5>
                <span className="badge bg-primary-subtle text-primary fw-bold px-2 py-1">v21.0 Required</span>
              </div>
              <div className="settings-card-body">
                <p className="text-muted small mb-3">
                  Configure your Meta Developer App Webhook settings with these endpoints to receive live message
                  delivery statuses and customer replies.
                </p>

                {/* Callback URL */}
                <div className="mb-3">
                  <label className="settings-label">
                    <span>Callback URL</span>
                    {copiedField === 'URL' && (
                      <span className="text-success small fw-bold">
                        <i className="bi bi-check-circle me-1"></i> Copied!
                      </span>
                    )}
                  </label>
                  <div className="d-flex">
                    <input
                      type="text"
                      className={`settings-input font-monospace small ${!showUrl ? 'settings-input-masked' : ''}`}
                      style={{ borderTopRightRadius: 0, borderBottomRightRadius: 0 }}
                      value={showUrl ? webhookUrl : MASKED_STRING}
                      readOnly
                    />
                    <button
                      type="button"
                      className="settings-reveal-btn"
                      onClick={() => requestProtectedAction('TOGGLE_URL')}
                      title={showUrl ? 'Hide URL' : 'Reveal URL (Requires Password)'}
                    >
                      <i className={`bi ${showUrl ? 'bi-eye-slash-fill' : 'bi-eye-fill'}`}></i>
                    </button>
                    <button
                      type="button"
                      className="settings-copy-btn"
                      onClick={() => requestProtectedAction('COPY_URL')}
                      title="Copy Callback URL"
                    >
                      <i className={`bi ${copiedField === 'URL' ? 'bi-check2' : 'bi-clipboard'}`}></i>
                      <span>{copiedField === 'URL' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                {/* Verify Token */}
                <div className="mb-3">
                  <label className="settings-label">
                    <span>Verify Token</span>
                    {copiedField === 'TOKEN' && (
                      <span className="text-success small fw-bold">
                        <i className="bi bi-check-circle me-1"></i> Copied!
                      </span>
                    )}
                  </label>
                  <div className="d-flex">
                    <input
                      type="text"
                      className={`settings-input font-monospace small ${!showToken ? 'settings-input-masked' : ''}`}
                      style={{ borderTopRightRadius: 0, borderBottomRightRadius: 0 }}
                      value={showToken ? verifyToken : MASKED_STRING}
                      readOnly
                    />
                    <button
                      type="button"
                      className="settings-reveal-btn"
                      onClick={() => requestProtectedAction('TOGGLE_TOKEN')}
                      title={showToken ? 'Hide Token' : 'Reveal Token (Requires Password)'}
                    >
                      <i className={`bi ${showToken ? 'bi-eye-slash-fill' : 'bi-eye-fill'}`}></i>
                    </button>
                    <button
                      type="button"
                      className="settings-copy-btn"
                      onClick={() => requestProtectedAction('COPY_TOKEN')}
                      title="Copy Verify Token"
                    >
                      <i className={`bi ${copiedField === 'TOKEN' ? 'bi-check2' : 'bi-clipboard'}`}></i>
                      <span>{copiedField === 'TOKEN' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                <div className="p-3 bg-light rounded-3 small border">
                  <div className="fw-bold text-dark mb-1">
                    <i className="bi bi-info-circle-fill text-primary me-1"></i>
                    Webhook Subscriptions to Enable:
                  </div>
                  <ul className="mb-0 text-muted ps-3">
                    <li>
                      <code>messages</code> (Receives delivery, read statuses, and STOP commands)
                    </li>
                    <li>
                      <code>message_template_status_update</code> (Receives template approval changes)
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Password Verification Security Modal */}
        {showPasswordModal && (
          <div className="settings-modal-overlay">
            <div className="settings-modal-dialog">
              <div className="settings-modal-header">
                <h5 className="settings-modal-title">
                  <i className="bi bi-shield-lock-fill text-success"></i>
                  <span>Security Verification Required</span>
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowPasswordModal(false)}
                ></button>
              </div>

              <form onSubmit={handleVerifyPassword}>
                <div className="settings-modal-body">
                  <p className="text-muted small mb-3">
                    Meta Cloud API Webhook credentials provide direct webhook access to your workspace. Please verify
                    your account password to copy and decrypt these credentials.
                  </p>

                  {passwordError && (
                    <div className="alert alert-danger py-2 px-3 small mb-3">
                      <i className="bi bi-exclamation-triangle-fill me-1"></i>
                      {passwordError}
                    </div>
                  )}

                  <div className="mb-2">
                    <label className="form-label small fw-bold text-dark">Account Password</label>
                    <div className="input-group">
                      <input
                        type={showPasswordPlain ? 'text' : 'password'}
                        className="form-control"
                        placeholder="Enter your login password"
                        value={passwordInput}
                        autoFocus
                        onChange={(e) => setPasswordInput(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={() => setShowPasswordPlain((p) => !p)}
                        title={showPasswordPlain ? 'Hide password' : 'Show password'}
                      >
                        <i className={`bi ${showPasswordPlain ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="settings-modal-footer">
                  <button
                    type="button"
                    className="btn btn-light px-3 fw-semibold"
                    onClick={() => setShowPasswordModal(false)}
                    disabled={verifying}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-success px-4 fw-bold d-inline-flex align-items-center gap-2"
                    style={{ backgroundColor: '#00a859', borderColor: '#00a859' }}
                    disabled={verifying}
                  >
                    {verifying && <span className="spinner-border spinner-border-sm" role="status"></span>}
                    <span>{verifying ? 'Verifying...' : 'Verify & Copy'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}
