import React, { useState, useEffect } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import WhatsAppConnectButton from '../components/WhatsAppConnectButton';
import MetaSetupWizardModal from '../components/MetaSetupWizardModal';
import SystemUserBulkConnectModal from '../components/SystemUserBulkConnectModal';
import AiwavoHeader from '../components/AiwavoHeader';
import { useAuth } from '../hooks/useAuth';
import { encodeHashId } from '../utils/hashId';

export default function WhatsAppAccounts() {
  const { isSuperAdmin, user } = useAuth();
  const isSuper = isSuperAdmin ? isSuperAdmin() : (user?.role === 'superadmin');
  const isSuperAdminClientView = localStorage.getItem('cf_impersonating') === 'true' || Boolean(localStorage.getItem('cf_superadmin_token'));
  const canManageConnections = Boolean(isSuper || isSuperAdminClientView || user?.role === 'owner' || user?.role === 'admin');
  const canDisconnectOrDelete = Boolean(isSuper || user?.role === 'owner');

  const outletContext = useOutletContext();
  const onToggleSidebar = outletContext?.onToggleSidebar;
  const [searchParams] = useSearchParams();
  const isConnectView = searchParams.get('tab') === 'connect';
  const isHealthView = searchParams.get('tab') === 'health';
  const isWebhooksView = searchParams.get('tab') === 'webhooks';
  const isNumbersView = !isHealthView && !isWebhooksView;
  const [showConnectPanel, setShowConnectPanel] = useState(searchParams.get('tab') === 'connect');

  useEffect(() => {
    if (searchParams.get('tab') === 'connect') {
      setShowConnectPanel(true);
    }
  }, [searchParams]);
  const [healthData, setHealthData] = useState(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthRefreshing, setHealthRefreshing] = useState(false);
  const [connectInnerTab, setConnectInnerTab] = useState('meta');
  const [testSelectedAccountId, setTestSelectedAccountId] = useState('');
  const [testingConn, setTestingConn] = useState(false);
  const [testConnResult, setTestConnResult] = useState(null);
  const [pinInput, setPinInput] = useState('');
  const [registeringPin, setRegisteringPin] = useState(false);
  const [pinResult, setPinResult] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncingId, setSyncingId] = useState(null);
  const [verifyingId, setVerifyingId] = useState(null);
  const [settingPrimaryId, setSettingPrimaryId] = useState(null);
  const [showManualModal, setShowManualModal] = useState(false);
  const [showSetupWizard, setShowSetupWizard] = useState(false);
  const [showSystemUserModal, setShowSystemUserModal] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [disconnectModal, setDisconnectModal] = useState(null);
  const [deleteModal, setDeleteModal] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [manualForm, setManualForm] = useState({
    displayName: '',
    phoneNumber: '',
    phoneNumberId: '',
    wabaId: '',
    accessToken: ''
  });

  // In-Software Meta Test Messenger & Webhook Status States
  const [testModal, setTestModal] = useState({
    isOpen: false,
    accountId: '',
    recipientPhone: '919565763089',
    messageType: 'template',
    templateName: 'welcome_msg',
    textBody: 'Hello from CampaignFlow WhatsApp Cloud API!',
    sending: false,
    result: null,
    error: null
  });
  const [webhookStatus, setWebhookStatus] = useState(null);
  const [pingingWebhook, setPingingWebhook] = useState(false);
  const [detectedMeta, setDetectedMeta] = useState(null);
  const [autoConnecting, setAutoConnecting] = useState(false);
  const [readiness, setReadiness] = useState(null);
  const [editingPortfolio, setEditingPortfolio] = useState(false);
  const [portfolioIdInput, setPortfolioIdInput] = useState('');
  const [portfolioNameInput, setPortfolioNameInput] = useState('');
  const [savingPortfolio, setSavingPortfolio] = useState(false);

  // Update Access Token Modal
  const [updateTokenModal, setUpdateTokenModal] = useState(null);
  const [newTokenInput, setNewTokenInput] = useState('');
  const [updatingToken, setUpdatingToken] = useState(false);
  const [tokenUpdateError, setTokenUpdateError] = useState('');

  const handleUpdateToken = async (e) => {
    e.preventDefault();
    if (!newTokenInput.trim()) {
      setTokenUpdateError('Please enter a valid Meta WhatsApp Access Token');
      return;
    }
    try {
      setUpdatingToken(true);
      setTokenUpdateError('');
      const targetId = updateTokenModal.hash_id || encodeHashId(updateTokenModal.id);
      const res = await api.post(`/whatsapp/accounts/${targetId}/update-token`, { accessToken: newTokenInput.trim() });
      if (res.data?.success) {
        setFeedback({ type: 'success', text: 'Ã¢Å“â€¦ Meta Access Token updated and verified with Meta Cloud API successfully!' });
        setUpdateTokenModal(null);
        setNewTokenInput('');
        fetchAccounts();
      }
    } catch (err) {
      setTokenUpdateError(err.response?.data?.message || err.response?.data?.error?.message || err.message || 'Failed to update token');
    } finally {
      setUpdatingToken(false);
    }
  };

  const handleSavePortfolioId = async (e) => {
    e.preventDefault();
    const primaryAcc = accounts.find((a) => a.is_primary) || accounts[0];
    if (!primaryAcc) return;
    try {
      setSavingPortfolio(true);
      const targetId = primaryAcc.hash_id || encodeHashId(primaryAcc.id);
      const res = await api.put(`/whatsapp/accounts/${targetId}/meta-business`, {
        metaBusinessId: portfolioIdInput.trim(),
        metaBusinessName: portfolioNameInput.trim()
      });
      if (res.data?.success) {
        const updatedBizId = res.data.data?.metaBusinessId || '';
        const updatedBizName = res.data.data?.metaBusinessName || '';
        setAccounts((prev) =>
          prev.map((item) =>
            item.id === primaryAcc.id
              ? { ...item, meta_business_id: updatedBizId, meta_business_name: updatedBizName }
              : item
          )
        );
        setEditingPortfolio(false);
        setFeedback({ type: 'success', text: 'Meta Business Portfolio updated! Billing Hub will now pre-select this portfolio.' });
      }
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to update Meta Business Portfolio ID' });
    } finally {
      setSavingPortfolio(false);
    }
  };

  const handleRunConnectionTest = async () => {
    const chosen = accounts.find((a) => String(a.id) === String(testSelectedAccountId)) || accounts.find((a) => a.is_primary) || accounts[0];
    if (!chosen) return;
    try {
      setTestingConn(true);
      setTestConnResult(null);
      const targetId = chosen.hash_id || encodeHashId(chosen.id);
      const res = await api.post(`/whatsapp/accounts/${targetId}/verify`);
      if (res.data?.success) {
        const d = res.data.data || {};
        setTestConnResult({
          success: d.isConnected !== false,
          displayPhoneNumber: d.phoneNumber || chosen.phone_number || 'Ã¢â‚¬â€',
          verifiedName: d.displayName || chosen.verified_name || chosen.display_name || 'Ã¢â‚¬â€',
          wabaId: d.wabaId || chosen.waba_id || 'Ã¢â‚¬â€',
          qualityRating: d.qualityRating || chosen.quality_rating || 'GREEN',
          messagingLimitTier: d.messagingLimitTier || chosen.messaging_limit_tier || 'TIER_250',
          status: d.status || 'CONNECTED'
        });
        fetchAccounts();
      }
    } catch (err) {
      setTestConnResult({
        success: false,
        error: err.response?.data?.error?.message || err.response?.data?.message || err.message || 'Connection test failed'
      });
    } finally {
      setTestingConn(false);
    }
  };

  const handleRegisterPin = async (e) => {
    e.preventDefault();
    const chosen = accounts.find((a) => String(a.id) === String(testSelectedAccountId)) || accounts.find((a) => a.is_primary) || accounts[0];
    if (!chosen) return;
    try {
      setRegisteringPin(true);
      setPinResult(null);
      const targetId = chosen.hash_id || encodeHashId(chosen.id);
      const res = await api.post(`/whatsapp/accounts/${targetId}/register-pin`, { pin: pinInput.trim() });
      if (res.data?.success) {
        setPinResult({ success: true, message: 'Phone number registered with Meta successfully! You can now send messages.' });
        setPinInput('');
      }
    } catch (err) {
      setPinResult({
        success: false,
        message: err.response?.data?.error?.message || err.response?.data?.message || err.message || 'Failed to register phone number'
      });
    } finally {
      setRegisteringPin(false);
    }
  };

  const handleCopy = (text, label) => {
    if (!text) return;
    navigator.clipboard.writeText(String(text));
    setFeedback({ type: 'success', text: `${label} copied to clipboard!` });
  };

  const formatConnectedDate = (dateStr) => {
    if (!dateStr) return '10/31/2026, 08:34 AM';
    const d = new Date(dateStr);
    return (
      d.toLocaleDateString('en-US', {
        month: '2-digit',
        day: '2-digit',
        year: 'numeric'
      }) +
      ', ' +
      d.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      })
    );
  };

  const openTestModal = (accId) => {
    const chosenAcc = accounts.find(a => String(a.id) === String(accId)) || accounts[0];
    const isSandbox = chosenAcc?.phone_number?.includes('555-199') || chosenAcc?.phone_number?.startsWith('+1 555');
    setTestModal(prev => ({
      ...prev,
      isOpen: true,
      accountId: chosenAcc ? String(chosenAcc.id) : '',
      templateName: isSandbox ? 'hello_world' : 'welcome_msg',
      result: null,
      error: null
    }));
  };

  const closeTestModal = () => {
    setTestModal(prev => ({ ...prev, isOpen: false, result: null, error: null }));
  };

  const handleSendTestMessage = async (e) => {
    e.preventDefault();
    if (!testModal.accountId) {
      setTestModal(prev => ({ ...prev, error: 'Please select a WhatsApp sender account.' }));
      return;
    }
    setTestModal(prev => ({ ...prev, sending: true, error: null, result: null }));
    try {
      const res = await api.post(`/whatsapp/accounts/${testModal.accountId}/test-message`, {
        recipientPhone: testModal.recipientPhone,
        messageType: testModal.messageType,
        templateName: testModal.templateName,
        textBody: testModal.textBody
      });
      if (res.data?.success) {
        setTestModal(prev => ({
          ...prev,
          sending: false,
          result: res.data.data
        }));
      }
    } catch (err) {
      setTestModal(prev => ({
        ...prev,
        sending: false,
        error: err.response?.data?.message || err.response?.data?.error?.message || 'Failed to send test message via Meta API.'
      }));
    }
  };

  const handlePingWebhook = async () => {
    setPingingWebhook(true);
    try {
      const res = await api.get('/whatsapp/webhook/ping');
      if (res.data?.success) {
        setWebhookStatus(res.data.data);
        setFeedback({
          type: 'success',
          text: `Ã¢Å“â€¦ Meta Webhook listener is ACTIVE at ${res.data.data.webhookUrl}! Subscribed to messages and template delivery updates.`
        });
      }
    } catch (err) {
      setFeedback({
        type: 'warning',
        text: 'Webhook check: verify your local backend server is running.'
      });
    } finally {
      setPingingWebhook(false);
    }
  };

  useEffect(() => {
    fetchAccounts();
    fetchReadiness();
  }, []);

  const fetchReadiness = async () => {
    try {
      const res = await api.get('/meta/setup/client-readiness');
      if (res.data?.success) {
        setReadiness(res.data.data);
      }
    } catch (_) {}
  };

  const fetchHealth = async (refresh = false) => {
    try {
      if (refresh) setHealthRefreshing(true);
      else setHealthLoading(true);
      const res = await api.get('/whatsapp/health', {
        params: refresh ? { refresh: 'true' } : {}
      });
      if (res.data?.success) {
        setHealthData(res.data.data);
      }
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err.response?.data?.message || 'Failed to load WhatsApp health status.'
      });
    } finally {
      setHealthLoading(false);
      setHealthRefreshing(false);
    }
  };

  useEffect(() => {
    if (isHealthView || isWebhooksView) {
      fetchHealth(false);
    }
  }, [isHealthView, isWebhooksView]);

  const fetchAccounts = async () => {
    try {
      setLoading(true);
      const res = await api.get('/whatsapp/accounts');
      if (res.data?.success) {
        const list = res.data.data || [];
        setAccounts(list);
        const primaryAcc = list.find((a) => a.is_primary) || list[0];
        if (primaryAcc && !primaryAcc.meta_business_id) {
          const targetId = primaryAcc.hash_id || encodeHashId(primaryAcc.id);
          api.get(`/whatsapp/accounts/${targetId}/billing-status`)
            .then((billRes) => {
              const bizId = billRes.data?.data?.metaBusinessId;
              const bizName = billRes.data?.data?.metaBusinessName;
              if (bizId) {
                setAccounts((prev) =>
                  prev.map((item) =>
                    item.id === primaryAcc.id
                      ? { ...item, meta_business_id: bizId, meta_business_name: bizName || item.meta_business_name }
                      : item
                  )
                );
              }
            })
            .catch(() => {});
        }
      }
      checkDetectedMeta();
    } catch (err) {
      console.error('Failed to load WhatsApp accounts', err);
    } finally {
      setLoading(false);
    }
  };

  const checkDetectedMeta = async () => {
    try {
      const res = await api.get('/whatsapp/detect-meta');
      if (res.data?.success && res.data?.detected && !res.data?.alreadyConnected) {
        setDetectedMeta(res.data.account);
      } else {
        setDetectedMeta(null);
      }
    } catch (e) {
      setDetectedMeta(null);
    }
  };

  const handleAutoConnect = async () => {
    setAutoConnecting(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await api.post('/whatsapp/auto-connect');
      setFeedback({
        type: 'success',
        text: `WhatsApp Account "${res.data?.data?.display_name || ''}" (${res.data?.data?.phone_number || ''}) connected successfully! Meta templates synced.`
      });
      fetchAccounts();
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err.response?.data?.message || 'Failed to auto-connect Meta WhatsApp account'
      });
    } finally {
      setAutoConnecting(false);
    }
  };

  const handleOnboardingSuccess = (newAccount) => {
    setFeedback({
      type: 'success',
      text: `Ã°Å¸Å½â€° WhatsApp Business Account "${newAccount.display_name || newAccount.waba_id}" successfully connected and verified with Meta!`
    });
    fetchAccounts();
  };

  const handleOnboardingError = (errMsg) => {
    setFeedback({
      type: 'danger',
      text: errMsg || 'WhatsApp connection failed. Please try again.'
    });
  };

  const handleSetPrimary = async (accountId) => {
    setSettingPrimaryId(accountId);
    setFeedback({ type: '', text: '' });
    try {
      const res = await api.post(`/whatsapp/accounts/${accountId}/primary`);
      if (res.data?.success) {
        setFeedback({
          type: 'success',
          text: `Ã¢Â­Â Default primary sender updated! All broadcasts and chats will default to this number.`
        });
        fetchAccounts();
      }
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err.response?.data?.message || 'Failed to set primary account'
      });
    } finally {
      setSettingPrimaryId(null);
    }
  };

  const handleVerifyAccount = async (accountId) => {
    setVerifyingId(accountId);
    setFeedback({ type: '', text: '' });
    try {
      const res = await api.post(`/whatsapp/accounts/${accountId}/verify`);
      if (res.data?.success) {
        setFeedback({
          type: 'success',
          text: `Account verified! Quality Rating: ${res.data.data.qualityRating || 'GREEN'}, Webhook Subscribed: Active.`
        });
        fetchAccounts();
      }
    } catch (err) {
      setFeedback({
        type: 'warning',
        text: err.response?.data?.message || 'Verification refresh failed. Please check Meta permissions.'
      });
    } finally {
      setVerifyingId(null);
    }
  };

  const handleSyncTemplates = async (accountId) => {
    setSyncingId(accountId);
    setFeedback({ type: '', text: '' });
    try {
      const res = await api.post(`/whatsapp/accounts/${accountId}/sync-templates`);
      setFeedback({
        type: 'success',
        text: `Successfully synced approved templates from Meta Cloud API!`
      });
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err.response?.data?.message || err.response?.data?.error?.message || 'Template synchronization failed'
      });
    } finally {
      setSyncingId(null);
    }
  };

  const [reconnectingId, setReconnectingId] = useState(null);

  const handleDisconnect = async (accountId) => {
    try {
      await api.delete(`/whatsapp/accounts/${accountId}`);
      setDisconnectModal(null);
      setFeedback({ type: 'info', text: 'WhatsApp number deregistered. Click "Register" anytime to reconnect the same account.' });
      fetchAccounts();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to deregister account' });
    }
  };

  const handleReconnectAccount = async (accountId) => {
    setReconnectingId(accountId);
    setFeedback({ type: '', text: '' });
    try {
      const res = await api.post(`/whatsapp/accounts/${accountId}/reconnect`);
      if (res.data?.success) {
        setFeedback({ type: 'success', text: 'WhatsApp number registered & reconnected successfully!' });
        await fetchAccounts();
      }
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err.response?.data?.error?.message || err.response?.data?.message || 'Failed to register/reconnect account'
      });
    } finally {
      setReconnectingId(null);
    }
  };

  const handleDelete = async (accountId) => {
    setDeletingId(accountId);
    try {
      const res = await api.delete(`/whatsapp/accounts/${accountId}/permanent`);
      setDeleteModal(null);
      setFeedback({
        type: 'success',
        text: res.data?.message || 'WhatsApp account deleted from database successfully.'
      });
      fetchAccounts();
      checkDetectedMeta();
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err.response?.data?.message || 'Failed to delete account from database'
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleManualConnect = async (e) => {
    e.preventDefault();
    try {
      await api.post('/whatsapp/connect', manualForm);
      setShowManualModal(false);
      setManualForm({ displayName: '', phoneNumber: '', phoneNumberId: '', wabaId: '', accessToken: '' });
      setFeedback({ type: 'success', text: 'WhatsApp Business account successfully connected!' });
      fetchAccounts();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to connect WhatsApp account' });
    }
  };

  const handleContinueWithFacebook = () => {
    setShowSetupWizard(true);
  };

  return (
    <div>
      <AiwavoHeader
        title="WhatsApp Accounts"
        subtitle="Meta WhatsApp Cloud API v21.0 WABA & Phone Number Management"
        onToggleSidebar={onToggleSidebar}
      />

      <div className="wa-accounts-container">
        {/* Alert / Feedback Notification */}
        {feedback.text && (
          <div className={`alert alert-${feedback.type} alert-dismissible fade show mb-4 shadow-sm`} role="alert">
            <div className="d-flex align-items-center gap-2">
              <i className={`bi ${feedback.type === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'} fs-5`}></i>
              <div>{feedback.text}</div>
            </div>
            <button type="button" className="btn-close" onClick={() => setFeedback({ type: '', text: '' })}></button>
          </div>
        )}

        {/* SuperAdmin Number Allocation Warning Banner (Commented out per request) */}
        {/*
        {readiness && readiness.hasAllocatedNumbers === false && (
          <div className="alert alert-warning border border-warning-subtle shadow-sm rounded-3 p-3 mb-4 d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3" style={{ backgroundColor: '#fffbeb' }}>
            <div className="d-flex align-items-center gap-3">
              <div className="p-2 bg-warning bg-opacity-25 rounded-circle text-dark fs-4">
                <i className="bi bi-shield-lock-fill text-warning"></i>
              </div>
              <div>
                <strong className="d-block text-dark">No WhatsApp Numbers Allocated by Super Admin</strong>
                <span className="small text-secondary">
                  This business workspace has not been assigned any phone numbers in the <strong>Number Allocation & Approval Matrix</strong>. A Super Admin must allocate an approved number before you can connect.
                </span>
              </div>
            </div>
            {isSuperAdmin && (
              <Link to="/admin/numbers" className="btn btn-sm btn-warning text-dark fw-bold text-nowrap">
                <i className="bi bi-diagram-3-fill me-1"></i> Allocate Numbers in Matrix &rarr;
              </Link>
            )}
          </div>
        )}
        */}

        {isNumbersView ? (
          <div className="d-flex flex-column gap-4">
            {/* Unified Header + Connected Numbers Card */}
            <div className="bg-white rounded-4 border p-4 shadow-sm">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
                <div>
                  <h2 className="fw-bold text-dark mb-1" style={{ fontSize: '18.5px' }}>
                    Connected Numbers
                  </h2>
                  <p className="text-muted small mb-0">
                    Connect new WhatsApp Business numbers and manage active or deregistered accounts in one place.
                  </p>
                </div>
                <div className="d-flex align-items-center gap-2">
                  {canManageConnections && accounts.length === 0 && (
                    <button
                      type="button"
                      className="btn btn-sm btn-success fw-semibold d-inline-flex align-items-center gap-1 px-3 py-1"
                      style={{ borderRadius: '8px', backgroundColor: '#10b981', borderColor: '#10b981', fontSize: '13.5px' }}
                      onClick={() => setShowConnectPanel((prev) => !prev)}
                    >
                      <i className={`bi ${showConnectPanel ? 'bi-dash-circle' : 'bi-plus-circle'}`}></i>
                      <span>{showConnectPanel ? 'Hide Connect Panel' : 'Connect Number'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm fw-semibold d-inline-flex align-items-center gap-2 px-3 py-1"
                    style={{
                      borderRadius: '8px',
                      border: '1px solid #86efac',
                      backgroundColor: '#ffffff',
                      color: '#10b981',
                      fontSize: '13.5px'
                    }}
                    onClick={fetchAccounts}
                    disabled={loading}
                  >
                    <i className={`bi bi-arrow-clockwise ${loading ? 'spin' : ''}`}></i>
                    <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
                  </button>
                </div>
              </div>

              {/* Embedded Connect Panel (hidden automatically once at least 1 number is connected) */}
              {!loading && accounts.length === 0 && (
                <div className="row g-4 align-items-start mb-4 pb-4 border-bottom">
            {/* Left Column: Connect to Meta / Test Your Connection */}
            <div className="col-12 col-lg-8">
              <div className="bg-white rounded-4 border p-4 shadow-sm">
                {/* Tabs */}
                <div className="d-flex align-items-center gap-3 border-bottom mb-4">
                  <button
                    type="button"
                    onClick={() => setConnectInnerTab('meta')}
                    className={`btn btn-link text-decoration-none px-2 pb-3 pt-1 fw-semibold d-inline-flex align-items-center gap-2 rounded-0 ${
                      connectInnerTab === 'meta' ? 'text-success border-bottom border-2 border-success' : 'text-secondary'
                    }`}
                    style={{ marginBottom: '-1px', fontSize: '14px' }}
                  >
                    <i className="bi bi-whatsapp"></i>
                    <span>Connect to Meta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConnectInnerTab('test')}
                    className={`btn btn-link text-decoration-none px-2 pb-3 pt-1 fw-semibold d-inline-flex align-items-center gap-2 rounded-0 ${
                      connectInnerTab === 'test' ? 'text-success border-bottom border-2 border-success' : 'text-secondary'
                    }`}
                    style={{ marginBottom: '-1px', fontSize: '14px' }}
                  >
                    <i className="bi bi-lightning-charge"></i>
                    <span>Test Your Connection</span>
                  </button>
                </div>

                {connectInnerTab === 'meta' ? (
                  <div>
                    <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                      <h4 className="fw-bold text-dark mb-0" style={{ fontSize: '18px' }}>
                        Connect with Meta
                      </h4>
                      <span
                        className={`badge px-2 py-1 ${accounts.length > 0 ? 'bg-success' : 'bg-secondary'}`}
                        style={{ fontSize: '12px', borderRadius: '6px' }}
                      >
                        {accounts.length > 0 ? 'Configured' : 'Not Configured'}
                      </span>
                    </div>

                    <p className="text-secondary mb-4" style={{ fontSize: '13.5px', lineHeight: 1.6 }}>
                      Connect your WhatsApp Business Account directly through Meta. You&apos;ll sign in on Meta&apos;s side, pick or create your WhatsApp Business Account, and grant access &mdash; no manual copying of IDs or tokens required.
                    </p>

                    <div className="d-flex flex-wrap align-items-center gap-3">
                      <button
                        type="button"
                        onClick={handleContinueWithFacebook}
                        className="btn btn-success fw-semibold px-3 py-2 d-inline-flex align-items-center gap-2 shadow-xs"
                        style={{ backgroundColor: '#10b981', borderColor: '#10b981', borderRadius: '8px', fontSize: '14px' }}
                      >
                        <i className="bi bi-facebook"></i>
                        <span>Connect your WhatsApp API</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowSystemUserModal(true)}
                        className="btn btn-outline-secondary btn-sm"
                        style={{ borderRadius: '8px' }}
                      >
                        <i className="bi bi-qr-code-scan me-1"></i>
                        1-Click Multi-App Scan
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowManualModal(true)}
                        className="btn btn-outline-secondary btn-sm"
                        style={{ borderRadius: '8px' }}
                      >
                        <i className="bi bi-gear me-1"></i>
                        Manual Setup
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
                      <h4 className="fw-bold text-dark mb-0" style={{ fontSize: '18px' }}>
                        Test Your Connection
                      </h4>
                      {accounts.length > 0 && (
                        <span className="badge bg-success" style={{ fontSize: '12px', borderRadius: '6px' }}>
                          {accounts.length} Connected
                        </span>
                      )}
                    </div>

                    {accounts.length === 0 ? (
                      <div className="alert alert-warning mb-0 small">
                        No WhatsApp account connected yet. Switch to the <strong>Connect to Meta</strong> tab first to connect your WhatsApp Business Account.
                      </div>
                    ) : (
                      <div className="d-flex flex-column gap-4">
                        {accounts.length > 1 && (
                          <div>
                            <label className="form-label small fw-semibold text-dark">Select WhatsApp Number</label>
                            <select
                              className="form-select form-select-sm"
                              style={{ maxWidth: '340px' }}
                              value={testSelectedAccountId || String((accounts.find((a) => a.is_primary) || accounts[0]).id)}
                              onChange={(e) => setTestSelectedAccountId(e.target.value)}
                            >
                              {accounts.map((acc) => (
                                <option key={acc.id} value={String(acc.id)}>
                                  {acc.verified_name || acc.display_name} ({acc.phone_number})
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        {/* Check Connection */}
                        <div className="p-3 rounded-3 border bg-light-subtle">
                          <div className="fw-semibold text-dark mb-1" style={{ fontSize: '14.5px' }}>
                            1. Verify Meta Graph API Reachability
                          </div>
                          <p className="text-muted small mb-3">
                            Confirm this platform can reach Meta and fetch your display phone number and verified business name.
                          </p>
                          <button
                            type="button"
                            className="btn btn-success btn-sm fw-semibold px-3 py-2 d-inline-flex align-items-center gap-2"
                            style={{ backgroundColor: '#10b981', borderColor: '#10b981' }}
                            onClick={handleRunConnectionTest}
                            disabled={testingConn}
                          >
                            <i className={`bi ${testingConn ? 'bi-arrow-repeat spin' : 'bi-lightning-charge-fill'}`}></i>
                            <span>{testingConn ? 'Testing Connection...' : 'Test Your Connection'}</span>
                          </button>

                          {testConnResult && (
                            <div className={`mt-3 p-3 rounded-3 border ${testConnResult.success ? 'bg-white border-success-subtle' : 'bg-danger-subtle border-danger-subtle'}`}>
                              {testConnResult.success ? (
                                <div className="row g-2 small">
                                  <div className="col-12 mb-1">
                                    <span className="badge bg-success">Connected &amp; Verified</span>
                                  </div>
                                  <div className="col-sm-6">
                                    <span className="text-muted">Display Phone Number:</span>{' '}
                                    <strong className="text-dark">{testConnResult.displayPhoneNumber}</strong>
                                  </div>
                                  <div className="col-sm-6">
                                    <span className="text-muted">Verified Business Name:</span>{' '}
                                    <strong className="text-dark">{testConnResult.verifiedName}</strong>
                                  </div>
                                  <div className="col-sm-6">
                                    <span className="text-muted">WABA ID:</span>{' '}
                                    <code>{testConnResult.wabaId}</code>
                                  </div>
                                  <div className="col-sm-6">
                                    <span className="text-muted">Quality / Tier:</span>{' '}
                                    <strong className="text-dark">{testConnResult.qualityRating} &middot; {testConnResult.messagingLimitTier}</strong>
                                  </div>
                                </div>
                              ) : (
                                <div className="small text-danger fw-semibold">{testConnResult.error}</div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Register Number with 6-digit PIN */}
                        <div className="p-3 rounded-3 border bg-light-subtle">
                          <div className="fw-semibold text-dark mb-1" style={{ fontSize: '14.5px' }}>
                            2. Register Number with 6-Digit PIN
                          </div>
                          <p className="text-muted small mb-3">
                            Meta requires a number to be registered with a 6-digit two-step verification PIN before it can send messages, even once connected.
                          </p>
                          <form onSubmit={handleRegisterPin} className="d-flex align-items-center gap-2 flex-wrap">
                            <input
                              type="password"
                              inputMode="numeric"
                              pattern="\d{6}"
                              maxLength={6}
                              required
                              className="form-control form-control-sm"
                              style={{ maxWidth: '180px' }}
                              placeholder="Enter 6-digit PIN"
                              value={pinInput}
                              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            />
                            <button
                              type="submit"
                              className="btn btn-outline-success btn-sm fw-semibold px-3"
                              disabled={registeringPin || pinInput.length !== 6}
                            >
                              {registeringPin ? 'Registering...' : 'Register Number'}
                            </button>
                          </form>
                          {pinResult && (
                            <div className={`mt-2 small fw-semibold ${pinResult.success ? 'text-success' : 'text-danger'}`}>
                              {pinResult.message}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: How connecting works */}
            <div className="col-12 col-lg-4">
              <div className="bg-white rounded-4 border p-4 shadow-sm">
                <div className="d-flex align-items-center gap-2 mb-3">
                  <i className="bi bi-info-circle text-success fs-5"></i>
                  <h5 className="fw-bold text-dark mb-0" style={{ fontSize: '16px' }}>
                    How connecting works
                  </h5>
                </div>

                <p className="text-secondary" style={{ fontSize: '13px', lineHeight: 1.55 }}>
                  Connecting happens on Meta&apos;s side. This app never asks you to copy an ID or a token &mdash; you sign in to Facebook, choose the business and number, and Meta hands the credentials back automatically.
                </p>

                <div className="mb-3">
                  <div className="fw-bold text-dark mb-1" style={{ fontSize: '13px' }}>Before you start</div>
                  <p className="text-secondary mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                    You need a Facebook account with admin access to your business, and a phone number that is not already registered on the WhatsApp consumer or Business app. If it is, delete that account first &mdash; Meta will not let the same number onto the API otherwise.
                  </p>
                </div>

                <div className="mb-3">
                  <div className="fw-bold text-dark mb-1" style={{ fontSize: '13px' }}>What the Meta popup asks for</div>
                  <p className="text-secondary mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                    It walks you through picking or creating a Meta Business account and a WhatsApp Business Account, choosing the sending number, and verifying it by SMS or call. Leave the popup open until it finishes and returns you here.
                  </p>
                </div>

                <div className="mb-3">
                  <div className="fw-bold text-dark mb-1" style={{ fontSize: '13px' }}>Register the number afterwards</div>
                  <p className="text-secondary mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                    Meta requires a number to be registered with a 6-digit PIN before it can send anything, even once connected. Do that in the &ldquo;Test Your Connection&rdquo; tab &mdash; it appears there as soon as a connection exists.
                  </p>
                </div>

                <div className="mb-3">
                  <div className="fw-bold text-dark mb-1" style={{ fontSize: '13px' }}>Check it worked</div>
                  <p className="text-secondary mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                    Use Test Your Connection to confirm this platform can reach Meta. A successful test shows the display phone number and the verified business name Meta has on file.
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
                  Templates cannot be submitted to Meta for review until a valid connection exists &mdash; do this before creating your first WhatsApp template.
                </div>
              </div>
            </div>
          </div>
              )}

            {loading ? (
              <div className="text-center py-5">
                <div className="spinner-border text-success" role="status"></div>
                <div className="text-muted small mt-2">Loading connected numbers...</div>
              </div>
            ) : accounts.length === 0 ? (
              <div className="text-center py-4 border rounded-3 bg-light-subtle">
                <i className="bi bi-whatsapp text-success fs-1 d-block mb-2"></i>
                <h5 className="fw-bold text-dark mb-1">No Connected Numbers Yet</h5>
                <p className="text-muted small mb-0">
                  Use the Connect panel above to link your WhatsApp Business API number.
                </p>
              </div>
            ) : (
              <div className="row g-4">
                {accounts.map((acc) => {
                  const isConnected = acc.connection_status === 'CONNECTED' || acc.status === 'connected';
                  const quality = String(acc.quality_rating || 'GREEN').toUpperCase();
                  const qualityColor = quality === 'RED' ? '#ef4444' : quality === 'YELLOW' ? '#f59e0b' : '#10b981';
                  const qualityDesc =
                    quality === 'RED'
                      ? 'Low quality Ã¢â‚¬â€ pause non-essential broadcasts and review template blocks.'
                      : quality === 'YELLOW'
                      ? 'Medium quality Ã¢â‚¬â€ monitor template feedback to avoid tier reductions.'
                      : 'High quality Ã¢â‚¬â€ your messages are being well received by recipients.';
                  const tier = acc.messaging_limit_tier || 'TIER_250';

                  return (
                    <div key={acc.id} className="col-12 col-lg-6">
                      <div className="bg-white rounded-3 border p-4 h-100 d-flex flex-column justify-content-between shadow-xs">
                        <div>
                          {/* Top Row: Phone Number + Business Name + Active Badge */}
                          <div className="d-flex align-items-start justify-content-between gap-2 pb-3 mb-3 border-bottom">
                            <div>
                              <h3 className="fw-bold text-dark mb-1" style={{ fontSize: '20px', letterSpacing: '-0.01em' }}>
                                {acc.phone_number || acc.display_name || 'WhatsApp Number'}
                              </h3>
                              <div className="text-secondary" style={{ fontSize: '13.5px' }}>
                                {acc.verified_name || acc.display_name || 'WhatsApp Business'}
                              </div>
                            </div>
                            <span
                              className="badge d-inline-flex align-items-center gap-1 px-2 py-1"
                              style={{
                                backgroundColor: isConnected ? '#10b981' : '#ef4444',
                                color: '#ffffff',
                                fontSize: '12px',
                                borderRadius: '6px'
                              }}
                            >
                              <i className={`bi ${isConnected ? 'bi-check-circle' : 'bi-x-circle'}`}></i>
                              <span>{isConnected ? 'Active' : 'Disconnected'}</span>
                            </span>
                          </div>

                          {/* Middle Section: Quality Rating & Messaging Tier */}
                          <div className="pb-3 mb-3 border-bottom">
                            <div className="mb-3">
                              <div className="d-flex align-items-center justify-content-between mb-1">
                                <span className="fw-bold text-dark" style={{ fontSize: '14px' }}>Quality rating</span>
                                <span
                                  className="badge px-2 py-1"
                                  style={{
                                    backgroundColor: qualityColor,
                                    color: '#ffffff',
                                    fontSize: '11.5px',
                                    borderRadius: '5px'
                                  }}
                                >
                                  {quality}
                                </span>
                              </div>
                              <div className="text-secondary" style={{ fontSize: '12.5px', lineHeight: 1.5 }}>
                                {qualityDesc}
                              </div>
                            </div>

                            <div>
                              <div className="d-flex align-items-center justify-content-between mb-1">
                                <span className="fw-bold text-dark" style={{ fontSize: '14px' }}>Messaging tier</span>
                                <span className="fw-bold text-dark" style={{ fontSize: '13.5px' }}>{tier}</span>
                              </div>
                              <div className="text-secondary" style={{ fontSize: '12.5px', lineHeight: 1.5 }}>
                                How many unique customers you can start a conversation with in a rolling 24 hours. Meta raises this automatically as you keep sending good-quality traffic.
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Bottom Section: Deregister / Register */}
                        <div>
                          <p className="text-secondary mb-3" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                            {isConnected
                              ? 'Deregistering removes this number from the WhatsApp Cloud API. Sending and template submission stop until it is registered again \u2014 this is reversible.'
                              : 'This number is currently deregistered. Click Register to reconnect it with the same WhatsApp Business Account.'}
                          </p>
                          <div className="d-flex align-items-center justify-content-between gap-2">
                            {canDisconnectOrDelete && (
                              isConnected ? (
                                /* Deregister button commented out per request
                                <button
                                  type="button"
                                  className="btn btn-sm fw-semibold d-inline-flex align-items-center gap-1 px-3 py-1"
                                  style={{
                                    borderRadius: '8px',
                                    border: '1px solid #fca5a5',
                                    backgroundColor: '#ffffff',
                                    color: '#ef4444',
                                    fontSize: '13px'
                                  }}
                                  onClick={() => setDisconnectModal(acc)}
                                >
                                  <i className="bi bi-x-circle"></i>
                                  <span>Deregister</span>
                                </button>
                                */
                                null
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn-sm fw-semibold d-inline-flex align-items-center gap-1 px-3 py-1"
                                  style={{
                                    borderRadius: '8px',
                                    border: '1px solid #10b981',
                                    backgroundColor: '#10b981',
                                    color: '#ffffff',
                                    fontSize: '13px'
                                  }}
                                  disabled={reconnectingId === acc.id}
                                  onClick={() => handleReconnectAccount(acc.id)}
                                >
                                  <i className={`bi ${reconnectingId === acc.id ? 'bi-arrow-repeat' : 'bi-check-circle'}`}></i>
                                  <span>{reconnectingId === acc.id ? 'Registering...' : 'Register'}</span>
                                </button>
                              )
                            )}
                            <Link
                              to={`/whatsapp/accounts/${acc.hash_id || encodeHashId(acc.id)}`}
                              className="text-success text-decoration-none fw-semibold small ms-auto"
                            >
                              Details &rarr;
                            </Link>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            </div>
          </div>
        ) : isHealthView ? (
          <div className="d-flex flex-column gap-4">
            {/* Top Header Bar */}
            <div className="bg-white rounded-4 border px-4 py-3 shadow-sm d-flex align-items-center justify-content-between gap-3 flex-wrap">
              <div>
                <h2 className="fw-bold text-dark mb-1" style={{ fontSize: '18px' }}>
                  WhatsApp Health
                </h2>
                <div className="text-muted" style={{ fontSize: '12.5px' }}>
                  Last checked:{' '}
                  {healthData?.lastCheckedAt
                    ? new Date(healthData.lastCheckedAt).toLocaleString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true
                      })
                    : 'Ã¢â‚¬â€'}
                </div>
              </div>
              <button
                type="button"
                className="btn fw-semibold d-inline-flex align-items-center gap-2 px-3 py-2"
                style={{
                  backgroundColor: '#22c55e',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '13.5px'
                }}
                onClick={() => fetchHealth(true)}
                disabled={healthLoading || healthRefreshing}
              >
                <i className={`bi bi-arrow-clockwise ${healthRefreshing ? 'spin' : ''}`}></i>
                <span>{healthRefreshing ? 'Refreshing...' : 'Refresh'}</span>
              </button>
            </div>

            {healthLoading && !healthData ? (
              <div className="bg-white rounded-4 border p-5 text-center shadow-sm">
                <div className="spinner-border text-success" role="status"></div>
                <div className="text-muted small mt-2">Checking WhatsApp Cloud API health...</div>
              </div>
            ) : (
              <>
                {/* Row 1: Connection Status & Quality Rating */}
                <div className="row g-4">
                  <div className="col-12 col-md-6 col-lg-4">
                    <div
                      className="bg-white rounded-4 border p-4 shadow-sm h-100"
                      style={{ borderTop: `3px solid ${healthData?.isConnected ? '#22c55e' : '#ef4444'}` }}
                    >
                      <div className="d-flex align-items-center gap-2 mb-3">
                        <i className={`bi bi-link-45deg fs-5 ${healthData?.isConnected ? 'text-success' : 'text-danger'}`}></i>
                        <h3 className="fw-bold text-dark mb-0" style={{ fontSize: '16px' }}>
                          Connection Status
                        </h3>
                      </div>
                      <div className="mb-3">
                        <span
                          className="badge fw-semibold px-2 py-1"
                          style={{
                            backgroundColor: healthData?.isConnected ? '#22c55e' : '#ef4444',
                            color: '#ffffff',
                            borderRadius: '6px',
                            fontSize: '12px'
                          }}
                        >
                          {healthData?.connectionStatus || 'disconnected'}
                        </span>
                      </div>
                      <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                        {healthData?.isConnected
                          ? 'This platform can reach Meta using your saved credentials. Sending and template submission are working.'
                          : 'No active WhatsApp Cloud API connection found. Connect your Meta WhatsApp account to resume sending.'}
                      </p>
                    </div>
                  </div>

                  <div className="col-12 col-md-6 col-lg-4">
                    {(() => {
                      const q = String(healthData?.qualityRating || 'UNKNOWN').toUpperCase();
                      const qColor = q === 'GREEN' ? '#22c55e' : q === 'YELLOW' ? '#f59e0b' : q === 'RED' ? '#ef4444' : '#0ea5e9';
                      return (
                        <div
                          className="bg-white rounded-4 border p-4 shadow-sm h-100"
                          style={{ borderTop: `3px solid ${qColor}` }}
                        >
                          <div className="d-flex align-items-center gap-2 mb-3">
                            <i className="bi bi-star fs-5" style={{ color: qColor }}></i>
                            <h3 className="fw-bold text-dark mb-0" style={{ fontSize: '16px' }}>
                              Quality Rating
                            </h3>
                          </div>
                          <div className="mb-3">
                            <span
                              className="badge fw-semibold px-2 py-1"
                              style={{
                                backgroundColor: qColor,
                                color: '#ffffff',
                                borderRadius: '6px',
                                fontSize: '12px'
                              }}
                            >
                              {q}
                            </span>
                          </div>
                          <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                            {q === 'GREEN'
                              ? 'High quality Ã¢â‚¬â€ your messages are being well received by recipients.'
                              : q === 'YELLOW'
                              ? 'Medium quality Ã¢â‚¬â€ some recipients have blocked or reported recent messages.'
                              : q === 'RED'
                              ? 'Low quality Ã¢â‚¬â€ Meta may restrict sending if negative feedback continues.'
                              : 'Meta has not rated this number yet, usually because it has not sent enough recent messages.'}
                          </p>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Row 2: Sending Allowance */}
                <div className="bg-white rounded-4 border p-4 shadow-sm">
                  <div className="d-flex align-items-start justify-content-between gap-3 flex-wrap mb-3">
                    <div>
                      <h3 className="fw-bold text-dark mb-1" style={{ fontSize: '16px' }}>
                        Sending allowance
                      </h3>
                      <div className="text-muted" style={{ fontSize: '12.5px' }}>
                        Your business portfolio&apos;s limit, reported by Meta
                      </div>
                    </div>

                    <div className="d-flex align-items-center gap-3 flex-wrap" style={{ fontSize: '13.5px' }}>
                      <span>
                        <strong className="text-dark" style={{ fontSize: '18px' }}>
                          {healthData?.sendingAllowance?.dailyLimit === null
                            ? 'Unlimited'
                            : (healthData?.sendingAllowance?.dailyLimit ?? 2000).toLocaleString()}
                        </strong>{' '}
                        <span className="text-muted">per day</span>
                      </span>
                      <span className="text-muted">
                        {healthData?.sendingAllowance?.usedLast24h ?? 0} used in the last 24h
                      </span>
                      <span className="fw-semibold" style={{ color: '#16a34a' }}>
                        {healthData?.sendingAllowance?.remaining === null
                          ? 'Unlimited remaining'
                          : `${(healthData?.sendingAllowance?.remaining ?? 2000).toLocaleString()} remaining`}
                      </span>
                      <i
                        className="bi bi-info-circle text-success"
                        title="Calculated from outbound messages sent via this platform in the past 24 hours."
                      ></i>
                    </div>
                  </div>
                  <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                    The limit counts unique people messaged outside a customer service window, over a moving 24 hours, and is shared by every number in your business portfolio. Used and remaining are counted from messages sent through this platform &mdash; Meta publishes no remaining-quota API, so anything sent from other tools on the same portfolio is not included here.
                  </p>
                </div>

                {/* Row 3: Messaging Tier & Webhook Health */}
                <div className="row g-4">
                  <div className="col-12 col-lg-4">
                    <div
                      className="bg-white rounded-4 border p-4 shadow-sm h-100"
                      style={{ borderTop: '3px solid #0ea5e9' }}
                    >
                      <div className="d-flex align-items-center gap-2 mb-3">
                        <i className="bi bi-graph-up fs-5 text-primary"></i>
                        <h3 className="fw-bold text-dark mb-0" style={{ fontSize: '16px' }}>
                          Messaging Tier
                        </h3>
                      </div>
                      <div className="d-flex align-items-center gap-2 mb-3">
                        <span className="fw-semibold text-secondary" style={{ fontSize: '14px' }}>
                          {healthData?.messagingTier || 'Not yet assigned'}
                        </span>
                        <i
                          className="bi bi-info-circle text-success"
                          title="Meta messaging limit tier for your WhatsApp Business phone number."
                        ></i>
                      </div>
                      <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                        Meta assigns a limit once this number has sent enough messages to be rated. New numbers usually show nothing here until then.
                      </p>
                    </div>
                  </div>

                  <div className="col-12 col-lg-6">
                    <div className="bg-white rounded-4 border p-4 shadow-sm h-100">
                      <h3 className="fw-bold text-dark mb-2" style={{ fontSize: '16px' }}>
                        Webhook Health
                      </h3>
                      <div className="d-flex align-items-center gap-2 mb-3" style={{ fontSize: '13px' }}>
                        <span
                          style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            backgroundColor: healthData?.webhookHealth?.isRecent ? '#22c55e' : '#94a3b8',
                            display: 'inline-block'
                          }}
                        ></span>
                        <span className={healthData?.webhookHealth?.isRecent ? 'text-success fw-semibold' : 'text-muted'}>
                          {healthData?.webhookHealth?.isRecent ? 'Active' : 'No recent activity'}
                        </span>
                      </div>

                      <div className="d-flex flex-column gap-2 mb-3" style={{ fontSize: '13px' }}>
                        <div className="d-flex justify-content-between gap-3">
                          <span className="text-muted">Last event</span>
                          <span className="fw-semibold text-dark">{healthData?.webhookHealth?.lastEvent || 'Ã¢â‚¬â€'}</span>
                        </div>
                        <div className="d-flex justify-content-between gap-3">
                          <span className="text-muted">Received</span>
                          <span className="fw-semibold text-dark">
                            {healthData?.webhookHealth?.receivedAt
                              ? new Date(healthData.webhookHealth.receivedAt).toLocaleString('en-GB', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  hour12: true
                                })
                              : 'Ã¢â‚¬â€'}
                          </span>
                        </div>
                        <div className="d-flex justify-content-between gap-3">
                          <span className="text-muted">Last event for your templates</span>
                          <span className="fw-semibold text-dark">
                            {healthData?.webhookHealth?.lastTemplateEventAt
                              ? new Date(healthData.webhookHealth.lastTemplateEventAt).toLocaleString('en-GB', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  hour12: true
                                })
                              : 'Ã¢â‚¬â€'}
                          </span>
                        </div>
                      </div>

                      <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                        Webhooks are how Meta tells this platform about delivery receipts and template approvals. No recent activity is normal on a quiet account, but it does mean statuses here may be out of date.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Row 4: Template Summary */}
                <div className="row">
                  <div className="col-12 col-lg-6">
                    <div className="bg-white rounded-4 border p-4 shadow-sm">
                      <h3 className="fw-bold text-dark mb-3" style={{ fontSize: '16px' }}>
                        Template Summary
                      </h3>
                      <div className="d-flex flex-wrap gap-2 mb-3">
                        {Object.keys(healthData?.templateSummary || {}).length === 0 ? (
                          <span className="text-muted small">No templates found yet</span>
                        ) : (
                          Object.entries(healthData.templateSummary).map(([statusKey, count]) => {
                            const bg =
                              statusKey === 'approved'
                                ? '#22c55e'
                                : statusKey === 'pending' || statusKey === 'in_appeal'
                                ? '#f59e0b'
                                : statusKey === 'rejected' || statusKey === 'pending_deletion' || statusKey === 'disabled'
                                ? '#ef4444'
                                : '#64748b';
                            return (
                              <span
                                key={statusKey}
                                className="badge fw-semibold px-2 py-1"
                                style={{
                                  backgroundColor: bg,
                                  color: '#ffffff',
                                  borderRadius: '6px',
                                  fontSize: '12px'
                                }}
                              >
                                {statusKey}: {count}
                              </span>
                            );
                          })
                        )}
                      </div>
                      <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                        Where your templates currently sit in Meta&apos;s review process. Only approved templates can be used to start a conversation.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Row 5: Recent Errors */}
                <div className="bg-white rounded-4 border p-4 shadow-sm">
                  <div className="d-flex align-items-center gap-2 mb-3">
                    <i className="bi bi-exclamation-triangle text-danger fs-5"></i>
                    <h3 className="fw-bold text-dark mb-0" style={{ fontSize: '16px' }}>
                      Recent Errors
                    </h3>
                  </div>

                  {!healthData?.recentErrors || healthData.recentErrors.length === 0 ? (
                    <p className="text-muted small mb-0">
                      No recent WhatsApp API or template errors recorded.
                    </p>
                  ) : (
                    <div className="d-flex flex-column">
                      {healthData.recentErrors.map((errItem, idx) => (
                        <div
                          key={errItem.id || idx}
                          className={`py-3 ${idx < healthData.recentErrors.length - 1 ? 'border-bottom' : ''}`}
                        >
                          <div className="fw-semibold text-dark" style={{ fontSize: '13.5px' }}>
                            {errItem.code}
                          </div>
                          <div className="text-muted mt-1" style={{ fontSize: '12.5px' }}>
                            {errItem.message}
                          </div>
                          <div className="text-secondary mt-1" style={{ fontSize: '11.5px' }}>
                            {errItem.timestamp
                              ? new Date(errItem.timestamp).toLocaleString('en-GB', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  hour12: true
                                })
                              : 'Ã¢â‚¬â€'}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        ) : isWebhooksView ? (
          <div className="bg-white rounded-4 border p-4 shadow-sm">
            <h2 className="fw-bold text-dark mb-3" style={{ fontSize: '18.5px' }}>
              Webhook Status
            </h2>

            {healthLoading && !healthData ? (
              <div className="py-4 text-muted small">
                <span className="spinner-border spinner-border-sm text-success me-2" role="status"></span>
                Loading webhook status...
              </div>
            ) : (
              <>
                <div className="d-flex align-items-center gap-2 mb-3" style={{ fontSize: '14px' }}>
                  <span
                    style={{
                      width: '9px',
                      height: '9px',
                      borderRadius: '50%',
                      backgroundColor: healthData?.webhookHealth?.isRecent ? '#22c55e' : '#94a3b8',
                      display: 'inline-block'
                    }}
                  ></span>
                  <span className={healthData?.webhookHealth?.isRecent ? 'text-success fw-semibold' : 'text-secondary'}>
                    {healthData?.webhookHealth?.isRecent ? 'Active' : 'No recent activity'}
                  </span>
                </div>

                <div className="d-flex flex-column gap-2 mb-3" style={{ fontSize: '14px' }}>
                  <div>
                    <strong className="text-dark">Last Webhook Received:</strong>{' '}
                    <span className="text-secondary">
                      {healthData?.webhookHealth?.receivedAt
                        ? new Date(healthData.webhookHealth.receivedAt).toLocaleString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: true
                          })
                        : 'Ã¢â‚¬â€'}
                    </span>
                  </div>
                  <div>
                    <strong className="text-dark">Status:</strong>{' '}
                    <span className="text-secondary">{healthData?.webhookHealth?.status || 'Ã¢â‚¬â€'}</span>
                  </div>
                  <div>
                    <strong className="text-dark">HTTP Status:</strong>{' '}
                    <span className="text-secondary">{healthData?.webhookHealth?.httpStatus || 'Ã¢â‚¬â€'}</span>
                  </div>
                  <div>
                    <strong className="text-dark">Last Event Type:</strong>{' '}
                    <span className="text-secondary">{healthData?.webhookHealth?.lastEvent || 'Ã¢â‚¬â€'}</span>
                  </div>
                  <div>
                    <strong className="text-dark">Last Error:</strong>{' '}
                    <span className="text-secondary">{healthData?.webhookHealth?.lastError || 'Ã¢â‚¬â€'}</span>
                  </div>
                  <div>
                    <strong className="text-dark">Last Event For Your Templates:</strong>{' '}
                    <span className="text-secondary">
                      {healthData?.webhookHealth?.lastTemplateEventAt
                        ? new Date(healthData.webhookHealth.lastTemplateEventAt).toLocaleString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: true
                          })
                        : 'Ã¢â‚¬â€'}
                    </span>
                  </div>
                </div>

                <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                  This reflects the platform&apos;s shared webhook receiver &mdash; Meta allows only one callback URL, so this status is not exclusive to your company.
                </p>
              </>
            )}
          </div>
        ) : (
          <>
        {/* Page Title & Action Bar (Matching Reference Image) */}
        <div className="wa-page-title-bar">
          <div className="wa-page-title-left">
            <div className="wa-brand-square">
              <i className="bi bi-whatsapp"></i>
            </div>
            <div>
              <h1 className="wa-title-heading">Manage Your WhatsApp Accounts</h1>
              <p className="wa-title-subheading">
                Manage all WhatsApp accounts in one place.
              </p>
            </div>
          </div>

          {canManageConnections && (
            <div className="wa-page-title-actions">
              {detectedMeta && (
                <button
                  type="button"
                  disabled={autoConnecting}
                  onClick={handleAutoConnect}
                  className="wa-action-btn-green"
                  title="1-Click Connect Configured Meta WhatsApp Account"
                >
                  {autoConnecting ? (
                    <span className="spinner-border spinner-border-sm" role="status"></span>
                  ) : (
                    <i className="bi bi-lightning-charge-fill"></i>
                  )}
                  <span>Ã¢Å¡Â¡ Auto-Connect {detectedMeta.displayName}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowSystemUserModal(true)}
                className="wa-action-btn-green"
                title="Scan & Bulk Connect all WhatsApp numbers across multiple Meta Apps using System User"
              >
                <i className="bi bi-qr-code-scan"></i>
                <span>1-Click Multi-App Scan</span>
              </button>

              <button
                type="button"
                onClick={handleContinueWithFacebook}
                className="wa-action-btn-outline"
                title="Connect another number via official Meta Facebook dialog"
              >
                <i className="bi bi-whatsapp text-success fs-5"></i>
                <span>+ Connect Another Number</span>
              </button>

              <button
                type="button"
                onClick={() => setShowManualModal(true)}
                className="wa-action-btn-outline"
                title="Advanced Manual Configuration"
              >
                <i className="bi bi-gear fs-5"></i>
                <span>Manual Setup</span>
              </button>
            </div>
          )}
        </div>

        {/* Direct Meta Billing Banner */}
        <div
          className="mb-4 p-3 rounded-3 d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3"
          style={{
            background: '#f0fdf4',
            border: '1px solid #bbf7d0'
          }}
        >
          <div className="d-flex align-items-start gap-3">
            <div
              className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: '40px', height: '40px', background: '#10b981', color: '#fff', fontSize: '1.1rem' }}
            >
              <i className="bi bi-credit-card-2-front-fill"></i>
            </div>
            <div>
              <div className="fw-bold text-dark" style={{ fontSize: '14.5px' }}>
                Direct Meta Billing Active Ã¢â‚¬â€ You Pay Meta Directly
              </div>
              <div className="text-secondary" style={{ fontSize: '13px', lineHeight: 1.5 }}>
                WhatsApp conversation &amp; template charges are billed directly to your own Meta Business Manager payment method (not through our wallet).
                {(() => {
                  const primaryAcc = accounts.find((a) => a.is_primary) || accounts[0];
                  if (!primaryAcc) return null;
                  return (
                    <div className="mt-1 d-flex flex-wrap align-items-center gap-2">
                      <span>
                        <strong>Business Portfolio:</strong>{' '}
                        {primaryAcc.meta_business_name ? (
                          <>
                            <span className="fw-semibold text-dark">{primaryAcc.meta_business_name}</span>{' '}
                            <code>({primaryAcc.meta_business_id})</code>
                          </>
                        ) : (
                          <code>{primaryAcc.meta_business_id || 'Auto-detecting / Not set'}</code>
                        )}
                      </span>
                      <span>&middot;</span>
                      <span>
                        <strong>WABA ID:</strong> <code>{primaryAcc.waba_id || 'Ã¢â‚¬â€'}</code>
                      </span>
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 text-success fw-semibold text-decoration-none"
                        style={{ fontSize: '12.5px' }}
                        onClick={() => {
                          setPortfolioIdInput(primaryAcc.meta_business_id || '');
                          setPortfolioNameInput(primaryAcc.meta_business_name || '');
                          setEditingPortfolio((v) => !v);
                        }}
                      >
                        {editingPortfolio ? 'Cancel' : (primaryAcc.meta_business_id ? 'Change Portfolio' : 'Set Portfolio')}
                      </button>
                    </div>
                  );
                })()}
                {editingPortfolio && (
                  <form onSubmit={handleSavePortfolioId} className="mt-2 d-flex align-items-center gap-2 flex-wrap">
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      style={{ maxWidth: '210px' }}
                      placeholder="Portfolio ID (e.g. 891192441364988)"
                      value={portfolioIdInput}
                      onChange={(e) => setPortfolioIdInput(e.target.value)}
                    />
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      style={{ maxWidth: '210px' }}
                      placeholder="Portfolio Name (optional)"
                      value={portfolioNameInput}
                      onChange={(e) => setPortfolioNameInput(e.target.value)}
                    />
                    <button type="submit" className="btn btn-success btn-sm" disabled={savingPortfolio}>
                      {savingPortfolio ? 'Saving...' : 'Save'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
          <a
            href={
              (accounts.find((a) => a.is_primary) || accounts[0])?.meta_business_id
                ? `https://business.facebook.com/latest/billing_hub/accounts/?business_id=${encodeURIComponent((accounts.find((a) => a.is_primary) || accounts[0]).meta_business_id)}`
                : 'https://business.facebook.com/latest/billing_hub/accounts/'
            }
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-success btn-sm fw-semibold flex-shrink-0 d-inline-flex align-items-center gap-1 px-3 py-2"
          >
            <i className="bi bi-box-arrow-up-right"></i>
            <span>Manage Meta Payment Method</span>
          </a>
        </div>

        {/* 4 Metric / KPI Cards (Matching Reference Image) */}
        <div className="wa-kpi-grid">
          {/* 1. Connected Accounts */}
          <div className="wa-kpi-card">
            <div className="wa-kpi-icon-circle" style={{ background: '#ecfdf5', color: '#10b981' }}>
              <i className="bi bi-telephone-fill"></i>
            </div>
            <div className="wa-kpi-info">
              <span className="wa-kpi-value">
                {accounts.filter(a => a.connection_status === 'CONNECTED' || a.status === 'connected').length || accounts.length}
              </span>
              <span className="wa-kpi-label">Connected Accounts</span>
            </div>
          </div>

          {/* 2. Active Numbers */}
          <div className="wa-kpi-card">
            <div className="wa-kpi-icon-circle" style={{ background: '#f0fdf4', color: '#25d366' }}>
              <i className="bi bi-people-fill"></i>
            </div>
            <div className="wa-kpi-info">
              <span className="wa-kpi-value">{accounts.length}</span>
              <span className="wa-kpi-label">Active Numbers</span>
            </div>
          </div>

          {/* 3. Messages Today */}
          <div className="wa-kpi-card">
            <div className="wa-kpi-icon-circle" style={{ background: '#eff6ff', color: '#3b82f6' }}>
              <i className="bi bi-send-fill"></i>
            </div>
            <div className="wa-kpi-info">
              <span className="wa-kpi-value">0</span>
              <span className="wa-kpi-label">Messages Today</span>
            </div>
          </div>

          {/* 4. Total WABAs */}
          <div className="wa-kpi-card">
            <div className="wa-kpi-icon-circle" style={{ background: '#fff7ed', color: '#f97316' }}>
              <i className="bi bi-layers-fill"></i>
            </div>
            <div className="wa-kpi-info">
              <span className="wa-kpi-value">
                {new Set(accounts.map(a => a.waba_id)).size || (accounts.length > 0 ? accounts.length : 0)}
              </span>
              <span className="wa-kpi-label">Total WABAs</span>
            </div>
          </div>
        </div>

        {/* Multi-Account Info Banner (Matching Reference Image) - Temporarily Commented Out */}
        {/*
        {accounts.length > 0 && !loading && (
          <div className="wa-info-banner">
            <div className="wa-info-icon-circle">
              <i className="bi bi-info-lg"></i>
            </div>
            <div>
              <div className="wa-info-text-title">
                <span>{accounts.length} Connected WhatsApp {accounts.length === 1 ? 'Number' : 'Numbers'}</span>
                <span className="wa-info-pill">Multi-Account Enabled</span>
              </div>
              <p className="wa-info-desc">
                You can connect multiple phone numbers under the same or different WABAs. Broadcast campaigns can round-robin send across all numbers to increase throughput.
              </p>
            </div>
          </div>
        )}
        */}

        {/* Meta Developer In-Software Control Center (Restricted to SuperAdmin Only) */}
        {isSuper && accounts.length > 0 && !loading && (
          <div className="card border-0 shadow-sm mb-4" style={{ borderRadius: '14px', background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)' }}>
            <div className="card-header bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div className="d-flex align-items-center gap-2">
                <div className="p-2 rounded-circle bg-primary-subtle text-primary">
                  <i className="bi bi-cpu-fill fs-5"></i>
                </div>
                <div>
                  <h6 className="mb-0 fw-bold">Meta Developer In-Software Control Center</h6>
                  <p className="text-muted small mb-0">Meta Developer Console ke saare zaroori kaam ab aap seedhe CampaignFlow me aasani se kar sakte hain</p>
                </div>
              </div>
              <div className="d-flex align-items-center gap-2">
                <button
                  onClick={() => openTestModal(accounts[0]?.id)}
                  className="btn btn-sm btn-primary fw-semibold d-inline-flex align-items-center gap-2 shadow-xs"
                  style={{ backgroundColor: '#1877F2', borderColor: '#1877F2' }}
                >
                  <i className="bi bi-send-fill"></i>
                  <span>Send Test Message</span>
                </button>
                <button
                  onClick={handlePingWebhook}
                  disabled={pingingWebhook}
                  className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
                  title="Verify Webhook receiver readiness"
                >
                  {pingingWebhook ? <span className="spinner-border spinner-border-sm me-1"></span> : <i className="bi bi-broadcast"></i>}
                  <span>Ping Webhook</span>
                </button>
              </div>
            </div>
            <div className="card-body p-4">
              <div className="row g-3">
                {/* Tool 1: Test Messenger */}
                <div className="col-lg-4">
                  <div className="p-3 border rounded-3 bg-white h-100 shadow-xs d-flex flex-column justify-content-between">
                    <div>
                      <div className="d-flex align-items-center gap-2 mb-2">
                        <span className="badge bg-primary-subtle text-primary">Live Cloud API</span>
                        <strong className="small">Meta Test Messenger</strong>
                      </div>
                      <p className="text-secondary small mb-3">
                        Test the official <code>hello_world</code> template or custom text message on any mobile number without opening the Meta Developer Console.
                      </p>
                    </div>
                    <button
                      onClick={() => openTestModal(accounts[0]?.id)}
                      className="btn btn-sm btn-outline-primary w-100 fw-semibold"
                    >
                      <i className="bi bi-send me-1"></i> Open Test Messenger
                    </button>
                  </div>
                </div>

                {/* Tool 2: Webhook Credentials */}
                <div className="col-lg-4">
                  <div className="p-3 border rounded-3 bg-white h-100 shadow-xs d-flex flex-column justify-content-between">
                    <div>
                      <div className="d-flex align-items-center gap-2 mb-2">
                        <span className="badge bg-info-subtle text-info">Webhook Config</span>
                        <strong className="small">Webhook Live Status</strong>
                      </div>
                      <div className="small mb-2">
                        <span className="text-muted" style={{ fontSize: '0.75rem' }}>Callback URL:</span>
                        <div className="d-flex align-items-center justify-content-between bg-light p-1 rounded font-monospace small">
                          <span className="text-truncate me-1" style={{ maxWidth: '180px', fontSize: '0.72rem' }}>
                            {window.location.origin.replace('5173', '5000')}/api/webhooks/whatsapp
                          </span>
                          <button
                            className="btn btn-xs btn-link p-0 text-secondary"
                            onClick={() => {
                              navigator.clipboard.writeText(`${window.location.origin.replace('5173', '5000')}/api/webhooks/whatsapp`);
                              setFeedback({ type: 'success', text: 'Webhook Callback URL copied to clipboard!' });
                            }}
                            title="Copy Callback URL"
                          >
                            <i className="bi bi-clipboard"></i>
                          </button>
                        </div>
                      </div>
                      <div className="small mb-2">
                        <span className="text-muted" style={{ fontSize: '0.75rem' }}>Verify Token:</span>
                        <div className="d-flex align-items-center justify-content-between bg-light p-1 rounded font-monospace small">
                          <span style={{ fontSize: '0.72rem' }}>campaignflow_secure_webhook_token_2026</span>
                          <button
                            className="btn btn-xs btn-link p-0 text-secondary"
                            onClick={() => {
                              navigator.clipboard.writeText('campaignflow_secure_webhook_token_2026');
                              setFeedback({ type: 'success', text: 'Verify Token copied to clipboard!' });
                            }}
                            title="Copy Verify Token"
                          >
                            <i className="bi bi-clipboard"></i>
                          </button>
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={handlePingWebhook}
                      disabled={pingingWebhook}
                      className="btn btn-sm btn-outline-secondary w-100"
                    >
                      <i className="bi bi-broadcast me-1"></i> Verify Webhook Health
                    </button>
                  </div>
                </div>

                {/* Tool 3: In-Software WhatsApp Operations */}
                <div className="col-lg-4">
                  <div className="p-3 border rounded-3 bg-white h-100 shadow-xs d-flex flex-column justify-content-between">
                    <div>
                      <div className="d-flex align-items-center gap-2 mb-2">
                        <span className="badge bg-success-subtle text-success">All-In-One</span>
                        <strong className="small">WhatsApp Operations Suite</strong>
                      </div>
                      <p className="text-secondary small mb-3">
                        Launch marketing broadcast campaigns, chat in real-time 2-way inbox, and sync approved Meta templates.
                      </p>
                    </div>
                    <div className="d-grid gap-1">
                      <Link to="/campaigns" className="btn btn-sm btn-outline-success text-start py-1" style={{ fontSize: '0.78rem' }}>
                        <i className="bi bi-megaphone-fill me-1 text-success"></i> Launch Broadcast Campaign
                      </Link>
                      <Link to="/inbox" className="btn btn-sm btn-outline-primary text-start py-1" style={{ fontSize: '0.78rem' }}>
                        <i className="bi bi-chat-dots-fill me-1 text-primary"></i> Two-Way Live Chat Inbox
                      </Link>
                      <Link to="/templates" className="btn btn-sm btn-outline-secondary text-start py-1" style={{ fontSize: '0.78rem' }}>
                        <i className="bi bi-file-earmark-text-fill me-1 text-secondary"></i> Sync & Create Meta Templates
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Embedded Signup Onboarding Banner (If no account connected) */}
        {accounts.length === 0 && !loading && (
          canManageConnections ? (
            <>
              {detectedMeta && (
                <div className="card border-0 shadow-sm mb-4" style={{ background: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)', borderRadius: '14px', borderLeft: '6px solid #10b981' }}>
                  <div className="card-body p-4 p-md-5">
                    <div className="row align-items-center">
                      <div className="col-lg-8">
                        <div className="d-flex align-items-center gap-2 mb-2">
                          <span className="badge bg-success text-white px-3 py-1 fw-bold">
                            Ã¢Å¡Â¡ LIVE META ACCOUNT DETECTED
                          </span>
                          <span className="badge bg-white text-success border border-success fw-semibold">
                            Quality: {detectedMeta.qualityRating || 'GREEN'} Ã¢â‚¬Â¢ {detectedMeta.codeVerificationStatus || 'VERIFIED'}
                          </span>
                        </div>
                        <h3 className="fw-bold text-dark mb-2">
                          Connect {detectedMeta.displayName} ({detectedMeta.phoneNumber})
                        </h3>
                        <p className="text-secondary mb-4" style={{ maxWidth: '640px' }}>
                          Your Meta WhatsApp Business account and Cloud API credentials are active (WABA ID: <code>{detectedMeta.wabaId}</code>). No manual setup required in Facebook Developer Console. Connect directly with 1 click!
                        </p>
                        <div className="d-flex flex-wrap align-items-center gap-3">
                          <button
                            type="button"
                            disabled={autoConnecting}
                            onClick={handleAutoConnect}
                            className="btn btn-success btn-lg d-inline-flex align-items-center gap-2 px-4 py-3 fw-bold shadow"
                            style={{ borderRadius: '10px' }}
                          >
                            {autoConnecting ? (
                              <>
                                <span className="spinner-border spinner-border-sm" role="status"></span>
                                <span>Connecting & Syncing Meta Account...</span>
                              </>
                            ) : (
                              <>
                                <i className="bi bi-lightning-charge-fill fs-5"></i>
                                <span>Ã¢Å¡Â¡ 1-Click Connect & Activate ({detectedMeta.phoneNumber})</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={handleContinueWithFacebook}
                            className="btn btn-outline-primary py-3 px-3 fw-semibold"
                            style={{ borderRadius: '10px' }}
                          >
                            <i className="bi bi-facebook me-1"></i> Connect Another Number
                          </button>
                        </div>
                      </div>
                      <div className="col-lg-4 text-center mt-4 mt-lg-0">
                        <div className="p-4 bg-white rounded-circle shadow-sm d-inline-block border border-success-subtle">
                          <i className="bi bi-whatsapp text-success" style={{ fontSize: '4.5rem' }}></i>
                        </div>
                        <div className="mt-2 fw-bold text-success fs-5">{detectedMeta.phoneNumber}</div>
                        <div className="text-muted small">{detectedMeta.displayName} Ã¢â‚¬Â¢ Cloud API v21.0</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {!detectedMeta && (
                <div className="card border-0 shadow-sm mb-4" style={{ background: 'linear-gradient(135deg, #f0fdf4 0%, #e0f2fe 100%)', borderRadius: '14px' }}>
                  <div className="card-body p-4 p-md-5">
                    <div className="row align-items-center">
                      <div className="col-lg-8 mb-4 mb-lg-0">
                        <span className="badge bg-success-subtle text-success border border-success-subtle mb-2 px-3 py-1 fw-bold">
                          OFFICIAL META EMBEDDED SIGNUP
                        </span>
                        <h3 className="fw-bold text-dark mb-2">Connect Your WhatsApp Business Account in 2 Minutes</h3>
                        <p className="text-secondary mb-4" style={{ maxWidth: '640px' }}>
                          No complex Facebook developer setup required. Click <strong>"Continue with Facebook"</strong> to log in, select or create your Meta Business Portfolio, register your official phone number, and start receiving customer messages and sending broadcasts instantly!
                        </p>

                        {/* 4-Step Visual Onboarding Tracker */}
                        <div className="row g-2 mb-4">
                          <div className="col-6 col-md-3">
                            <div className="p-2 bg-white rounded shadow-xs text-center border">
                              <div className="fw-bold text-primary small">1. Facebook Login</div>
                              <div className="text-muted" style={{ fontSize: '0.72rem' }}>Authenticate with Meta</div>
                            </div>
                          </div>
                          <div className="col-6 col-md-3">
                            <div className="p-2 bg-white rounded shadow-xs text-center border">
                              <div className="fw-bold text-primary small">2. Select WABA</div>
                              <div className="text-muted" style={{ fontSize: '0.72rem' }}>Choose or create account</div>
                            </div>
                          </div>
                          <div className="col-6 col-md-3">
                            <div className="p-2 bg-white rounded shadow-xs text-center border">
                              <div className="fw-bold text-primary small">3. Verify Phone</div>
                              <div className="text-muted" style={{ fontSize: '0.72rem' }}>OTP verification</div>
                            </div>
                          </div>
                          <div className="col-6 col-md-3">
                            <div className="p-2 bg-white rounded shadow-xs text-center border">
                              <div className="fw-bold text-success small">4. Live Inbox Ready</div>
                              <div className="text-muted" style={{ fontSize: '0.72rem' }}>Instant chat & campaigns</div>
                            </div>
                          </div>
                        </div>

                        {readiness && readiness.hasAllocatedNumbers === false ? (
                          <div className="d-flex flex-wrap align-items-center gap-2">
                            <button
                              type="button"
                              onClick={handleContinueWithFacebook}
                              className="btn btn-warning btn-lg d-inline-flex align-items-center gap-2 px-4 py-2 fw-bold text-dark shadow-sm"
                              style={{ borderRadius: '10px' }}
                            >
                              <i className="bi bi-shield-lock-fill fs-5"></i>
                              <span>Number Allocation Required</span>
                            </button>
                            {isSuper && (
                              <Link to="/admin/numbers" className="btn btn-outline-dark btn-lg fw-semibold" style={{ borderRadius: '10px' }}>
                                <i className="bi bi-diagram-3-fill me-1"></i> Allocate Numbers
                              </Link>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={handleContinueWithFacebook}
                            className="btn btn-primary btn-lg d-inline-flex align-items-center gap-2 px-4 py-2 fw-bold shadow-sm"
                            style={{ backgroundColor: '#1877F2', borderColor: '#1877F2', borderRadius: '10px' }}
                          >
                            <i className="bi bi-facebook fs-5"></i>
                            <span>Continue with Facebook</span>
                          </button>
                        )}
                      </div>

                      <div className="col-lg-4 text-center">
                        <div className="p-4 bg-white rounded-circle shadow-sm d-inline-block">
                          <i className="bi bi-whatsapp text-success" style={{ fontSize: '4.5rem' }}></i>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div
              className="card border-0 shadow-sm mb-4 text-center py-5 px-4 d-flex flex-column align-items-center justify-content-center"
              style={{
                borderRadius: '16px',
                background: '#ffffff',
                border: '1px solid #edf2f7'
              }}
            >
              <h4 className="fw-bold mb-2 text-dark" style={{ fontSize: '1.25rem' }}>No WhatsApp Accounts Connected</h4>
              <p className="text-secondary mx-auto mb-0" style={{ maxWidth: '540px', fontSize: '0.92rem', lineHeight: '1.55' }}>
                Please ask your workspace owner or admin to connect a WhatsApp Business number.
              </p>
            </div>
          )
        )}

        {/* Connected Accounts Grid */}
        <div className="row g-4 mb-4">
          {loading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-success" role="status"></div>
              <div className="text-muted small mt-2">Loading WhatsApp accounts...</div>
            </div>
          ) : accounts.length === 0 ? null : (
            accounts.map((acc) => {
              const isConnected = acc.connection_status === 'CONNECTED' || acc.status === 'connected';

              return (
                <div key={acc.id} className="col-12 col-xl-6">
                  <div className="wa-account-card">
                    {/* Top Row: Icon + Name/Badge/Phone + Status/Dots */}
                    <div className="wa-card-header-row">
                      <div className="wa-card-header-left">
                        <div className="wa-avatar-icon">
                          <i className="bi bi-whatsapp"></i>
                        </div>
                        <div>
                          <div className="wa-name-badge-row">
                            <h6 className="wa-account-name">
                              {acc.display_name || acc.verified_name || 'WhatsApp Account'}
                            </h6>
                            {acc.is_primary ? (
                              <span className="wa-primary-badge">
                                <i className="bi bi-star-fill"></i> Primary Default
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="wa-set-default-btn"
                                onClick={() => handleSetPrimary(acc.id)}
                                disabled={settingPrimaryId === acc.id}
                                title="Set as primary default sender"
                              >
                                {settingPrimaryId === acc.id ? (
                                  <span className="spinner-border spinner-border-sm" role="status"></span>
                                ) : (
                                  <i className="bi bi-star"></i>
                                )}
                                <span>Set Default</span>
                              </button>
                            )}
                          </div>
                          <div className="wa-phone-row">
                            <span>{acc.phone_number}</span>
                            <button
                              type="button"
                              className="wa-copy-btn"
                              onClick={() => handleCopy(acc.phone_number, 'Phone number')}
                              title="Copy Phone Number"
                            >
                              <i className="bi bi-clipboard"></i>
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="wa-card-header-right">
                        <span className={`wa-status-pill ${isConnected ? '' : 'disconnected'}`}>
                          <span className="wa-status-dot"></span>
                          <span>{isConnected ? 'Connected' : 'Disconnected'}</span>
                        </span>

                        <div className="dropdown">
                          <button
                            type="button"
                            className="btn btn-sm btn-link text-muted p-0"
                            data-bs-toggle="dropdown"
                            aria-expanded="false"
                            title="More options"
                          >
                            <i className="bi bi-three-dots-vertical fs-5"></i>
                          </button>
                          <ul className="dropdown-menu dropdown-menu-end shadow-sm">
                            <li>
                              <Link to={`/whatsapp/accounts/${acc.hash_id || encodeHashId(acc.id)}`} className="dropdown-item small">
                                <i className="bi bi-eye me-2 text-primary"></i> View Credentials
                              </Link>
                            </li>
                            <li>
                              <button
                                type="button"
                                className="dropdown-item small text-primary"
                                onClick={() => {
                                  setUpdateTokenModal(acc);
                                  setNewTokenInput('');
                                  setTokenUpdateError('');
                                }}
                              >
                                <i className="bi bi-key-fill me-2 text-warning"></i> Update Access Token
                              </button>
                            </li>
                            {isSuper && (
                              <li>
                                <button
                                  type="button"
                                  className="dropdown-item small text-primary"
                                  onClick={() => openTestModal(acc.id)}
                                >
                                  <i className="bi bi-send me-2"></i> Send Test Message
                                </button>
                              </li>
                            )}
                            <li><hr className="dropdown-divider" /></li>
                            <li>
                              <button
                                type="button"
                                className="dropdown-item small text-warning"
                                onClick={() => setDisconnectModal(acc)}
                              >
                                <i className="bi bi-power me-2"></i> Disconnect
                              </button>
                            </li>
                            <li>
                              <button
                                type="button"
                                className="dropdown-item small text-danger"
                                onClick={() => setDeleteModal(acc)}
                              >
                                <i className="bi bi-trash3 me-2"></i> Delete
                              </button>
                            </li>
                          </ul>
                        </div>
                      </div>
                    </div>

                    {/* WABA ID and Phone Number ID Boxes (Temporarily commented out per request) */}
                    {/*
                    <div className="wa-ids-grid">
                      <div className="wa-id-field">
                        <span className="wa-id-label">WABA ID</span>
                        <div className="wa-id-box">
                          <span className="wa-id-value">{acc.waba_id}</span>
                          <button
                            type="button"
                            className="wa-copy-btn"
                            onClick={() => handleCopy(acc.waba_id, 'WABA ID')}
                            title="Copy WABA ID"
                          >
                            <i className="bi bi-clipboard"></i>
                          </button>
                        </div>
                      </div>

                      <div className="wa-id-field">
                        <span className="wa-id-label">Phone Number ID</span>
                        <div className="wa-id-box">
                          <span className="wa-id-value">{acc.phone_number_id}</span>
                          <button
                            type="button"
                            className="wa-copy-btn"
                            onClick={() => handleCopy(acc.phone_number_id, 'Phone Number ID')}
                            title="Copy Phone Number ID"
                          >
                            <i className="bi bi-clipboard"></i>
                          </button>
                        </div>
                      </div>
                    </div>
                    */}

                    {/* Pills Row: Quality, Tier, Webhook */}
                    <div className="wa-badges-row">
                      <span className="wa-badge-quality">
                        <i className="bi bi-shield-check"></i> Quality: {acc.quality_rating || 'GREEN'}
                      </span>
                      <span className="wa-badge-tier">
                        <i className="bi bi-speedometer2"></i> Tier: {acc.messaging_limit_tier || 'TIER_250'}
                      </span>
                      <span className="wa-badge-webhook">
                        <i className="bi bi-link-45deg"></i> Webhook: Subscribed
                      </span>
                    </div>

                    {/* Dates & Verified Row */}
                    <div className="wa-dates-row">
                      <span>
                        <i className="bi bi-calendar3 me-1"></i> Connected: {formatConnectedDate(acc.created_at)}
                      </span>
                      <span className="text-success fw-semibold">
                        <i className="bi bi-check-circle me-1"></i> Verified: Yes
                      </span>
                    </div>

                    {/* Action Buttons: Row 1 (4 buttons) */}
                    <div className="wa-actions-row-1">
                      <button
                        type="button"
                        className="wa-btn-verify"
                        onClick={() => handleVerifyAccount(acc.id)}
                        disabled={verifyingId === acc.id}
                        title="Verify connection health check with Meta"
                      >
                        {verifyingId === acc.id ? (
                          <span className="spinner-border spinner-border-sm" role="status"></span>
                        ) : (
                          <i className="bi bi-shield-check"></i>
                        )}
                        <span>Verify Status</span>
                      </button>

                      <button
                        type="button"
                        className="wa-btn-sync"
                        onClick={() => handleSyncTemplates(acc.id)}
                        disabled={syncingId === acc.id}
                        title="Sync approved WhatsApp Templates"
                      >
                        {syncingId === acc.id ? (
                          <span className="spinner-border spinner-border-sm" role="status"></span>
                        ) : (
                          <i className="bi bi-stack"></i>
                        )}
                        <span>Sync Templates</span>
                      </button>

                      <Link to="/inbox" className="wa-btn-inbox" title="Go to WhatsApp Inbox">
                        <i className="bi bi-chat-dots"></i>
                        <span>Inbox</span>
                      </Link>

                      <Link
                        to={`/whatsapp/accounts/${acc.hash_id || encodeHashId(acc.id)}`}
                        className="wa-btn-details"
                        title="View Details & Credentials"
                      >
                        <i className="bi bi-info-circle"></i>
                        <span>Details</span>
                      </Link>

                      <button
                        type="button"
                        className="btn btn-sm btn-outline-warning text-dark py-1 px-2 d-inline-flex align-items-center gap-1"
                        style={{ borderRadius: '8px', fontSize: '0.8rem', fontWeight: 600 }}
                        onClick={() => {
                          setUpdateTokenModal(acc);
                          setNewTokenInput('');
                          setTokenUpdateError('');
                        }}
                        title="Update Meta Access Token if expired or invalidated"
                      >
                        <i className="bi bi-key-fill"></i>
                        <span>Token</span>
                      </button>
                    </div>

                    {/* Action Buttons: Row 2 (Disconnect & Delete - Only Owner / Admin) */}
                    {canDisconnectOrDelete && (
                      <div className="wa-actions-row-2">
                        <button
                          type="button"
                          className="wa-btn-disconnect"
                          onClick={() => setDisconnectModal(acc)}
                          title="Disconnect WhatsApp Account"
                        >
                          <i className="bi bi-link-45deg"></i>
                          <span>Disconnect</span>
                        </button>

                        <button
                          type="button"
                          className="wa-btn-delete"
                          onClick={() => setDeleteModal(acc)}
                          title="Permanently Delete account from database"
                        >
                          <i className="bi bi-trash3"></i>
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
          </>
        )}

        {/* Disconnect Confirmation Modal */}
        {disconnectModal && (
          <div className="modal show d-block" tabIndex="-1" style={{ background: 'rgba(0,0,0,0.5)' }}>
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title fw-bold text-danger">
                    <i className="bi bi-exclamation-triangle-fill me-2"></i>
                    Disconnect WhatsApp Account?
                  </h5>
                  <button type="button" className="btn-close" onClick={() => setDisconnectModal(null)}></button>
                </div>
                <div className="modal-body">
                  <p>
                    Are you sure you want to disconnect <strong>{disconnectModal.display_name || disconnectModal.phone_number}</strong>?
                  </p>
                  <div className="alert alert-warning small">
                    Disconnecting will stop sending outbound broadcasts and free-form chat replies through this number until reconnected. Existing chat history and contact information will remain safe.
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setDisconnectModal(null)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => handleDisconnect(disconnectModal.id)}
                  >
                    Yes, Disconnect Account
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Update Meta Access Token Modal */}
        {updateTokenModal && (
          <div className="modal show d-block" tabIndex="-1" style={{ background: 'rgba(0,0,0,0.55)' }}>
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '14px', overflow: 'hidden' }}>
                <div className="modal-header bg-primary text-white py-3">
                  <h5 className="modal-title fw-bold d-flex align-items-center gap-2 mb-0">
                    <i className="bi bi-key-fill"></i>
                    Update Meta Access Token
                  </h5>
                  <button type="button" className="btn-close btn-close-white" onClick={() => setUpdateTokenModal(null)}></button>
                </div>
                <form onSubmit={handleUpdateToken}>
                  <div className="modal-body p-4">
                    <p className="mb-2">
                      Update Access Token for <strong>{updateTokenModal.display_name || updateTokenModal.phone_number}</strong> ({updateTokenModal.phone_number}).
                    </p>
                    <div className="alert alert-info small mb-3">
                      <i className="bi bi-info-circle me-1"></i>
                      Paste a fresh <strong>Permanent System User Token</strong> from Meta Business Suite (or Developers Portal). We will verify the token with Meta immediately.
                    </div>

                    {tokenUpdateError && (
                      <div className="alert alert-danger small py-2 mb-3">
                        <i className="bi bi-exclamation-triangle-fill me-1"></i>
                        {tokenUpdateError}
                      </div>
                    )}

                    <div className="mb-3">
                      <label className="form-label small fw-bold">New Meta Access Token *</label>
                      <textarea
                        className="form-control font-monospace small"
                        rows="4"
                        placeholder="EAA..."
                        value={newTokenInput}
                        onChange={(e) => setNewTokenInput(e.target.value)}
                        required
                      />
                      <div className="form-text small text-muted">
                        Must start with <code>EAA...</code> and include <code>whatsapp_business_messaging</code> permissions.
                      </div>
                    </div>
                  </div>
                  <div className="modal-footer bg-light py-2">
                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setUpdateTokenModal(null)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-sm btn-primary" disabled={updatingToken || !newTokenInput.trim()}>
                      {updatingToken ? (
                        <>
                          <span className="spinner-border spinner-border-sm me-1" role="status"></span>
                          Verifying with Meta...
                        </>
                      ) : (
                        <>
                          <i className="bi bi-check2-circle me-1"></i>
                          Verify & Save Token
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Delete Account From Database Modal */}
        {deleteModal && (
          <div className="modal show d-block" tabIndex="-1" style={{ background: 'rgba(0,0,0,0.55)' }}>
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '14px', overflow: 'hidden' }}>
                <div className="modal-header bg-danger text-white py-3">
                  <h5 className="modal-title fw-bold d-flex align-items-center gap-2 mb-0">
                    <i className="bi bi-trash3-fill"></i>
                    Delete Account from Database
                  </h5>
                  <button type="button" className="btn-close btn-close-white" onClick={() => setDeleteModal(null)}></button>
                </div>
                <div className="modal-body p-4">
                  <p className="mb-3">
                    Are you sure you want to permanently delete <strong>{deleteModal.display_name || deleteModal.phone_number}</strong> ({deleteModal.phone_number}) from the database?
                  </p>
                  <div className="p-3 rounded-3 mb-0" style={{ background: '#fef2f2', border: '1px solid #fecaca' }}>
                    <div className="d-flex gap-2">
                      <i className="bi bi-shield-exclamation text-danger fs-5 flex-shrink-0"></i>
                      <div className="small text-danger-emphasis">
                        <strong>Database Only Deletion:</strong> This action will permanently remove this account's records from our local MySQL database.
                        <div className="mt-1 text-muted" style={{ fontSize: '0.78rem' }}>
                          Ã¢Å“â€œ Your WhatsApp Business Account on Meta/Facebook will <u>not</u> be deleted and remains completely safe.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="modal-footer bg-light py-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary px-3"
                    onClick={() => setDeleteModal(null)}
                    disabled={deletingId === deleteModal.id}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger px-3 fw-semibold shadow-xs"
                    disabled={deletingId === deleteModal.id}
                    onClick={() => handleDelete(deleteModal.id)}
                  >
                    {deletingId === deleteModal.id ? (
                      <>
                        <span className="spinner-border spinner-border-sm me-1" role="status"></span>
                        Deleting...
                      </>
                    ) : (
                      <>
                        <i className="bi bi-trash3-fill me-1"></i>
                        Yes, Delete from Database
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Update Meta Access Token Modal */}
        {updateTokenModal && (
          <div className="modal show d-block" tabIndex="-1" style={{ background: 'rgba(0,0,0,0.55)' }}>
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '14px', overflow: 'hidden' }}>
                <div className="modal-header bg-primary text-white py-3">
                  <h5 className="modal-title fw-bold d-flex align-items-center gap-2 mb-0">
                    <i className="bi bi-key-fill"></i>
                    Update Meta Access Token
                  </h5>
                  <button type="button" className="btn-close btn-close-white" onClick={() => setUpdateTokenModal(null)}></button>
                </div>
                <form onSubmit={handleUpdateToken}>
                  <div className="modal-body p-4">
                    <p className="mb-2">
                      Update Access Token for <strong>{updateTokenModal.display_name || updateTokenModal.phone_number}</strong> ({updateTokenModal.phone_number}).
                    </p>
                    <div className="alert alert-info small mb-3">
                      <i className="bi bi-info-circle me-1"></i>
                      Paste a fresh <strong>Permanent System User Token</strong> from Meta Business Suite (or Developers Portal). We will verify the token with Meta immediately.
                    </div>

                    {tokenUpdateError && (
                      <div className="alert alert-danger small py-2 mb-3">
                        <i className="bi bi-exclamation-triangle-fill me-1"></i>
                        {tokenUpdateError}
                      </div>
                    )}

                    <div className="mb-3">
                      <label className="form-label small fw-bold">New Meta Access Token *</label>
                      <textarea
                        className="form-control font-monospace small"
                        rows="4"
                        placeholder="EAA..."
                        value={newTokenInput}
                        onChange={(e) => setNewTokenInput(e.target.value)}
                        required
                      />
                      <div className="form-text small text-muted">
                        Must start with <code>EAA...</code> and include <code>whatsapp_business_messaging</code> permissions.
                      </div>
                    </div>
                  </div>
                  <div className="modal-footer bg-light py-2">
                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setUpdateTokenModal(null)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-sm btn-primary" disabled={updatingToken || !newTokenInput.trim()}>
                      {updatingToken ? (
                        <>
                          <span className="spinner-border spinner-border-sm me-1" role="status"></span>
                          Verifying with Meta...
                        </>
                      ) : (
                        <>
                          <i className="bi bi-check2-circle me-1"></i>
                          Verify & Save Token
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Manual Advanced Connection Modal */}
        {showManualModal && (
          <div className="modal show d-block" tabIndex="-1" style={{ background: 'rgba(0,0,0,0.5)' }}>
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content">
                <form onSubmit={handleManualConnect}>
                  <div className="modal-header">
                    <h5 className="modal-title fw-bold">Manual WABA Credentials Setup</h5>
                    <button type="button" className="btn-close" onClick={() => setShowManualModal(false)}></button>
                  </div>
                  <div className="modal-body">
                    <div className="alert alert-secondary small mb-3">
                      Use this form only if you have custom Meta Permanent System User tokens instead of the one-click Facebook Login.
                    </div>
                    <div className="mb-2">
                      <label className="form-label small fw-semibold">Display / Channel Name</label>
                      <input
                        type="text"
                        required
                        className="form-control form-control-sm"
                        placeholder="e.g. Acme Support"
                        value={manualForm.displayName}
                        onChange={(e) => setManualForm({ ...manualForm, displayName: e.target.value })}
                      />
                    </div>
                    <div className="mb-2">
                      <label className="form-label small fw-semibold">WhatsApp Phone Number</label>
                      <input
                        type="text"
                        required
                        className="form-control form-control-sm"
                        placeholder="+91 98765 43210"
                        value={manualForm.phoneNumber}
                        onChange={(e) => setManualForm({ ...manualForm, phoneNumber: e.target.value })}
                      />
                    </div>
                    <div className="mb-2">
                      <label className="form-label small fw-semibold">Meta Phone Number ID</label>
                      <input
                        type="text"
                        required
                        className="form-control form-control-sm"
                        placeholder="e.g. 1341070215765610"
                        value={manualForm.phoneNumberId}
                        onChange={(e) => setManualForm({ ...manualForm, phoneNumberId: e.target.value })}
                      />
                    </div>
                    <div className="mb-2">
                      <label className="form-label small fw-semibold">Meta WABA ID</label>
                      <input
                        type="text"
                        required
                        className="form-control form-control-sm"
                        placeholder="e.g. 28532933229644434"
                        value={manualForm.wabaId}
                        onChange={(e) => setManualForm({ ...manualForm, wabaId: e.target.value })}
                      />
                    </div>
                    <div className="mb-2">
                      <label className="form-label small fw-semibold">Meta Access Token</label>
                      <textarea
                        required
                        className="form-control form-control-sm"
                        rows="3"
                        placeholder="EAAB..."
                        value={manualForm.accessToken}
                        onChange={(e) => setManualForm({ ...manualForm, accessToken: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setShowManualModal(false)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-sm btn-success">
                      Save Account
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Meta Test Messenger Modal (In-Software Meta Developer Testing Tool - SuperAdmin Only) */}
        {isSuper && testModal.isOpen && (
          <div className="modal show d-block" tabIndex="-1" style={{ background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(4px)', zIndex: 1060 }}>
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '16px', overflow: 'hidden' }}>
                <div
                  className="modal-header py-3 text-white"
                  style={{ background: 'linear-gradient(135deg, #1877F2 0%, #0369a1 100%)' }}
                >
                  <div className="d-flex align-items-center gap-2">
                    <i className="bi bi-send-fill fs-5"></i>
                    <h5 className="modal-title fw-bold mb-0">Meta Test Messenger</h5>
                  </div>
                  <button type="button" className="btn-close btn-close-white" onClick={closeTestModal}></button>
                </div>

                <form onSubmit={handleSendTestMessage}>
                  <div className="modal-body p-4 bg-white">
                    <p className="text-secondary small mb-3">
                      Send a direct official Meta Cloud API test message and verify real-time delivery status without opening the Meta Developer Console.
                    </p>

                    {testModal.error && (
                      <div className="alert alert-danger p-2 small mb-3 d-flex align-items-center gap-2">
                        <i className="bi bi-exclamation-octagon-fill fs-5 flex-shrink-0"></i>
                        <div>{testModal.error}</div>
                      </div>
                    )}

                    {testModal.result && (
                      <div className="alert alert-success p-3 small mb-3 border border-success-subtle bg-success-subtle rounded-3">
                        <div className="d-flex align-items-center gap-2 mb-2 fw-bold text-success fs-6">
                          <i className="bi bi-check-circle-fill"></i> Message Sent Successfully via Meta Cloud API!
                        </div>
                        <div className="mb-1"><strong>Recipient:</strong> +{testModal.result.recipientPhone}</div>
                        <div className="mb-1"><strong>Sender:</strong> {testModal.result.account?.displayName} ({testModal.result.account?.phoneNumber})</div>
                        <div className="mb-1">
                          <strong>Meta Message ID:</strong> <code className="text-dark bg-white px-2 py-1 rounded font-monospace">{testModal.result.messageId}</code>
                        </div>
                        <div className="text-muted mt-2" style={{ fontSize: '0.74rem' }}>
                          <i className="bi bi-shield-check text-success me-1"></i> Verified by WhatsApp Cloud API v21.0
                        </div>
                      </div>
                    )}

                    {/* Sender Account */}
                    <div className="mb-3">
                      <label className="form-label small fw-bold">Sender WhatsApp Account</label>
                      <select
                        className="form-select form-select-sm"
                        value={testModal.accountId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          const sel = accounts.find(a => String(a.id) === String(nextId));
                          const isSand = sel?.phone_number?.includes('555-199') || sel?.phone_number?.startsWith('+1 555');
                          setTestModal(prev => ({
                            ...prev,
                            accountId: nextId,
                            templateName: isSand ? 'hello_world' : 'welcome_msg',
                            error: null,
                            result: null
                          }));
                        }}
                        required
                      >
                        {accounts.map(acc => (
                          <option key={acc.id} value={acc.id}>
                            {acc.display_name} ({acc.phone_number}) {acc.is_primary ? 'Ã¢Ëœâ€¦ Primary' : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Recipient Phone */}
                    <div className="mb-3">
                      <label className="form-label small fw-bold">
                        Recipient Mobile Number <span className="text-danger">*</span>
                      </label>
                      <div className="input-group">
                        <span className="input-group-text bg-light text-muted">
                          <i className="bi bi-telephone-fill"></i>
                        </span>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="e.g. 918601467210 (Country code + Mobile)"
                          value={testModal.recipientPhone}
                          onChange={(e) => setTestModal({ ...testModal, recipientPhone: e.target.value })}
                          required
                        />
                      </div>
                      <div className="form-text small" style={{ fontSize: '0.74rem' }}>
                        Enter with international country code without plus sign (e.g., 91XXXXXXXXXX for India).
                      </div>
                    </div>

                    {/* Message Type */}
                    <div className="mb-3">
                      <label className="form-label small fw-bold">Message Format</label>
                      <div className="d-flex flex-column gap-2 bg-light p-3 rounded border">
                        <div className="form-check">
                          <input
                            className="form-check-input"
                            type="radio"
                            name="testMsgType"
                            id="typeTemplate"
                            checked={testModal.messageType === 'template'}
                            onChange={() => setTestModal({ ...testModal, messageType: 'template' })}
                          />
                          <label className="form-check-label small" htmlFor="typeTemplate">
                            <strong>Approved WhatsApp Template (Recommended)</strong>
                            <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                              Delivers to any verified destination number (for live numbers, use approved templates like <code>welcome_msg</code>).
                            </div>
                          </label>
                        </div>

                        {testModal.messageType === 'template' && (() => {
                          const currentAcc = accounts.find(a => String(a.id) === String(testModal.accountId)) || accounts[0];
                          const isCurrentSandbox = currentAcc?.phone_number?.includes('555-199') || currentAcc?.phone_number?.startsWith('+1 555');

                          return (
                            <div className="ms-4 mt-2">
                              <label className="form-label small fw-bold mb-1">Choose Approved Template</label>
                              <select
                                className="form-select form-select-sm"
                                value={testModal.templateName}
                                onChange={(e) => setTestModal({ ...testModal, templateName: e.target.value })}
                              >
                                <option value="welcome_msg">welcome_msg (Language: en, Approved for +91 Indian Numbers) Ã¢Ëœâ€¦ Recommended</option>
                                <option value="hello">hello (Language: en, Approved)</option>
                                <option value="autumn_flash_sale_v1">autumn_flash_sale_v1 (Language: en_US, Approved)</option>
                                {isCurrentSandbox && (
                                  <option value="hello_world">hello_world (Language: en_US, Meta Sandbox Test numbers only)</option>
                                )}
                              </select>

                              {!isCurrentSandbox && (
                                <div className="alert alert-info py-1 px-2 mt-2 mb-0 small" style={{ fontSize: '0.74rem' }}>
                                  <i className="bi bi-shield-check me-1 text-primary"></i>
                                  <strong>Live Indian Number Selected:</strong> Real registered numbers ({currentAcc?.phone_number || '+91 86014 67210'}) send approved WABA templates like <code>welcome_msg</code>. <em>(Sandbox-only templates like <code>hello_world</code> are restricted by Meta)</em>.
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        <div className="form-check mt-2">
                          <input
                            className="form-check-input"
                            type="radio"
                            name="testMsgType"
                            id="typeText"
                            checked={testModal.messageType === 'text'}
                            onChange={() => setTestModal({ ...testModal, messageType: 'text' })}
                          />
                          <label className="form-check-label small" htmlFor="typeText">
                            <strong>Custom Free-form Text Message</strong>
                            <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                              24-hour active customer service session me text bhejne ke liye.
                            </div>
                          </label>
                        </div>
                      </div>
                    </div>

                    {testModal.messageType === 'text' && (
                      <div className="mb-3">
                        <label className="form-label small fw-bold">Custom Text Message Body</label>
                        <textarea
                          className="form-control form-control-sm"
                          rows="2"
                          value={testModal.textBody}
                          onChange={(e) => setTestModal({ ...testModal, textBody: e.target.value })}
                          placeholder="Enter message text..."
                        />
                      </div>
                    )}
                  </div>

                  <div className="modal-footer bg-light py-2">
                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={closeTestModal}>
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={testModal.sending}
                      className="btn btn-sm btn-primary fw-semibold shadow-xs"
                      style={{ backgroundColor: '#1877F2', borderColor: '#1877F2' }}
                    >
                      {testModal.sending ? (
                        <>
                          <span className="spinner-border spinner-border-sm me-1" role="status"></span>
                          Sending via Meta API...
                        </>
                      ) : (
                        <>
                          <i className="bi bi-send-fill me-1"></i> Send Test Message
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Meta Setup Wizard Modal */}
        <MetaSetupWizardModal
          isOpen={showSetupWizard}
          onClose={() => setShowSetupWizard(false)}
          onSuccess={handleOnboardingSuccess}
        />

        {/* Tareeqa 1: System User Bulk Connect Modal */}
        <SystemUserBulkConnectModal
          isOpen={showSystemUserModal}
          onClose={() => setShowSystemUserModal(false)}
          onSuccess={() => {
            fetchAccounts();
            checkDetectedMeta();
          }}
          detectedToken={detectedMeta?.accessToken}
          readiness={readiness}
        />
      </div>
    </div>
  );
}
