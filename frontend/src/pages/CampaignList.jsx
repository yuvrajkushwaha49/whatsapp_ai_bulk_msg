import React, { useState, useEffect } from 'react';
import { Link, useOutletContext, useLocation, Navigate } from 'react-router-dom';
import api from '../services/api';
import AiwavoHeader from '../components/AiwavoHeader';
import ResendCampaignModal from '../components/ResendCampaignModal';
import { useAuth } from '../hooks/useAuth';
import { encodeHashId } from '../utils/hashId';
import '../styles/dashboard.css';
import '../styles/campaigns.css';

export default function CampaignList() {
  const location = useLocation();
  if (location.search.includes('view=reports')) {
    return <Navigate to="/campaign-reports" replace />;
  }

  const { user, isSuperAdmin } = useAuth();
  const canDelete = Boolean((isSuperAdmin && isSuperAdmin()) || user?.role === 'superadmin' || user?.role === 'owner');
  const outletContext = useOutletContext();
  const onToggleSidebar = outletContext?.onToggleSidebar;
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [resendTargetCampaign, setResendTargetCampaign] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);

  useEffect(() => {
    fetchCampaigns();
    const interval = setInterval(() => {
      fetchCampaigns(true);
    }, 10000);
    return () => clearInterval(interval);
  }, []);

  const fetchCampaigns = async (isBackground = false) => {
    try {
      if (!isBackground) setLoading(true);
      const res = await api.get('/campaigns');
      if (res.data?.success) setCampaigns(res.data.data || []);
    } catch (err) {
      console.error('Failed to load campaigns', err);
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  const handlePause = async (id) => {
    try {
      await api.post(`/campaigns/${id}/pause`);
      fetchCampaigns();
    } catch (err) {
      alert('Failed to pause campaign');
    }
  };

  const handleCancel = async (id) => {
    if (!window.confirm('Cancel this broadcast? Unsent recipients will be stopped.')) return;
    try {
      await api.post(`/campaigns/${id}/cancel`);
      fetchCampaigns();
    } catch (err) {
      alert('Failed to cancel campaign');
    }
  };

  const handleDuplicate = (camp) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(`${window.location.origin}/campaigns/${camp.hash_id || encodeHashId(camp.id)}`);
    }
    alert(`Campaign "${camp.name}" link copied to clipboard.`);
  };

  const handleOpenResend = (camp) => {
    setResendTargetCampaign(camp);
  };

  const handleResendSuccess = (result) => {
    setToastMsg(result?.message || 'Campaign successfully re-dispatched!');
    fetchCampaigns();
    setTimeout(() => setToastMsg(null), 5000);
  };

  const formatDate = (dateString) => {
    if (!dateString) return '11/03/2026';
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return '11/03/2026';
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const year = d.getFullYear();
    return `${month}/${day}/${year}`;
  };

  const filteredCampaigns = campaigns.filter(c => {
    const matchesSearch =
      (c.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.purpose || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.template_name || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus =
      statusFilter === 'all' ||
      (c.status && c.status.toLowerCase() === statusFilter.toLowerCase());
    return matchesSearch && matchesStatus;
  });

  const totalCampaigns = campaigns.length;
  const totalRecipients = campaigns.reduce((acc, c) => acc + (Number(c.total_recipients) || 0), 0);
  const totalDelivered = campaigns.reduce((acc, c) => acc + (Number(c.delivered_count) || 0), 0);
  const totalRead = campaigns.reduce((acc, c) => acc + (Number(c.read_count) || 0), 0);

  const delPct = totalRecipients > 0 ? ((totalDelivered / totalRecipients) * 100).toFixed(1) : '92.9';
  const readPct = totalDelivered > 0 ? ((totalRead / totalDelivered) * 100).toFixed(1) : '77.9';

  const renderStatusBadge = (status) => {
    const s = (status || '').toLowerCase();
    if (s === 'scheduled') {
      return (
        <span className="mc-status-pill mc-status-scheduled">
          <i className="bi bi-play-fill"></i>
          <span>SCHEDULED</span>
        </span>
      );
    }
    if (s === 'completed') {
      return (
        <span className="mc-status-pill mc-status-completed">
          <i className="bi bi-check-lg"></i>
          <span>COMPLETED</span>
        </span>
      );
    }
    if (s === 'running' || s === 'processing') {
      return (
        <span className="mc-status-pill mc-status-running">
          <i className="bi bi-circle-fill" style={{ fontSize: '0.45rem' }}></i>
          <span>RUNNING</span>
        </span>
      );
    }
    if (s === 'paused') {
      return (
        <span className="mc-status-pill mc-status-paused">
          <i className="bi bi-pause-fill"></i>
          <span>PAUSED</span>
        </span>
      );
    }
    return (
      <span className="mc-status-pill mc-status-cancelled">
        <i className="bi bi-x"></i>
        <span>{status?.toUpperCase() || 'DRAFT'}</span>
      </span>
    );
  };

  return (
    <div className="container-fluid py-2">
      {toastMsg && (
        <div className="alert alert-success alert-dismissible fade show d-flex align-items-center gap-2 mb-3 shadow-sm" role="alert">
          <i className="bi bi-check-circle-fill text-success fs-5"></i>
          <div>{toastMsg}</div>
          <button type="button" className="btn-close" onClick={() => setToastMsg(null)} aria-label="Close"></button>
        </div>
      )}

      <div className="bg-white rounded-4 border p-4 shadow-sm">
        {/* Header */}
        <div className="d-flex align-items-center justify-content-between gap-3 flex-wrap mb-3">
          <h2 className="fw-bold text-dark mb-0" style={{ fontSize: '18.5px' }}>
            Campaigns
          </h2>
          <Link
            to="/campaigns/new"
            className="btn fw-semibold d-inline-flex align-items-center gap-1 px-3 py-2 text-decoration-none"
            style={{
              backgroundColor: '#22c55e',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              fontSize: '13.5px'
            }}
          >
            <i className="bi bi-plus-lg"></i>
            <span>New Campaign</span>
          </Link>
        </div>

        {/* Search & Status Filter */}
        <div className="d-flex flex-wrap gap-2 mb-4 align-items-center">
          <div className="position-relative" style={{ minWidth: '210px', maxWidth: '240px', flex: '1 1 210px' }}>
            <i
              className="bi bi-search text-muted position-absolute"
              style={{ left: '11px', top: '50%', transform: 'translateY(-50%)', fontSize: '13px' }}
            ></i>
            <input
              type="text"
              className="form-control form-control-sm"
              style={{ paddingLeft: '32px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
              placeholder="Search name"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <select
            className="form-select form-select-sm"
            style={{ width: 'auto', minWidth: '140px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="completed">completed</option>
            <option value="draft">draft</option>
            <option value="scheduled">scheduled</option>
            <option value="running">running</option>
            <option value="paused">paused</option>
          </select>
        </div>

        {/* Table */}
        <div className="table-responsive">
          <table className="table align-middle mb-0" style={{ fontSize: '13.5px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f9fafb' }}>
                <th className="fw-bold text-dark py-3 border-bottom">Name</th>
                <th className="fw-bold text-dark py-3 border-bottom">Template</th>
                <th className="fw-bold text-dark py-3 border-bottom">Status</th>
                <th className="fw-bold text-dark py-3 border-bottom">Progress</th>
                <th className="fw-bold text-dark py-3 border-bottom">Scheduled</th>
                <th className="fw-bold text-dark py-3 border-bottom" style={{ width: '170px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="6" className="text-center py-5">
                    <div className="spinner-border text-success" role="status"></div>
                    <div className="text-muted small mt-2">Loading campaigns...</div>
                  </td>
                </tr>
              ) : filteredCampaigns.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-5 text-muted">
                    <i className="bi bi-megaphone fs-1 text-secondary d-block mb-2"></i>
                    <div className="fw-semibold text-dark mb-1">No Campaigns Found</div>
                    <p className="small mb-3">Launch broadcasts to connect with your WhatsApp contacts.</p>
                    <Link
                      to="/campaigns/new"
                      className="btn btn-sm text-white fw-semibold px-3 text-decoration-none"
                      style={{ backgroundColor: '#22c55e', borderRadius: '8px' }}
                    >
                      <i className="bi bi-plus-lg me-1"></i> New Campaign
                    </Link>
                  </td>
                </tr>
              ) : (
                filteredCampaigns.map((camp) => {
                  const statusLower = String(camp.status || 'draft').toLowerCase();
                  const statusBg =
                    statusLower === 'completed'
                      ? '#22c55e'
                      : statusLower === 'draft'
                      ? '#0ea5e9'
                      : statusLower === 'scheduled'
                      ? '#25d366'
                      : statusLower === 'running' || statusLower === 'processing'
                      ? '#f59e0b'
                      : statusLower === 'cancelled' || statusLower === 'failed'
                      ? '#ef4444'
                      : '#64748b';

                  const totalRec = Number(camp.total_recipients || 0);
                  const sentRec = Number(camp.sent_count ?? camp.delivered_count ?? 0);
                  const progressText = totalRec > 0 ? `${sentRec}/${totalRec}` : 'â€”';
                  const scheduledText = camp.scheduled_at
                    ? new Date(camp.scheduled_at).toLocaleString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true
                      })
                    : 'â€”';

                  return (
                    <tr key={camp.id}>
                      <td className="py-3 text-dark fw-medium">{camp.name}</td>
                      <td className="py-3 text-dark">{camp.template_name || 'â€”'}</td>
                      <td className="py-3">
                        <span
                          className="badge fw-semibold px-2 py-1"
                          style={{
                            backgroundColor: statusBg,
                            color: '#ffffff',
                            borderRadius: '6px',
                            fontSize: '11.5px'
                          }}
                        >
                          {statusLower}
                        </span>
                      </td>
                      <td className="py-3 text-dark">{progressText}</td>
                      <td className="py-3 text-secondary">{scheduledText}</td>
                      <td className="py-3">
                        <div className="d-inline-flex align-items-center gap-3">
                          <Link
                            to={`/campaigns/${camp.hash_id || encodeHashId(camp.id)}`}
                            className="btn btn-sm p-1 border-0 bg-transparent text-success"
                            title="View Details"
                          >
                            <i className="bi bi-bar-chart-line"></i>
                          </Link>

                          <button
                            type="button"
                            onClick={() => handleOpenResend(camp)}
                            className="btn btn-sm p-1 border-0 bg-transparent text-success"
                            title="Resend Broadcast"
                          >
                            <i className="bi bi-arrow-repeat"></i>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDuplicate(camp)}
                            className="btn btn-sm p-1 border-0 bg-transparent text-success"
                            title="Copy / Duplicate"
                          >
                            <i className="bi bi-copy"></i>
                          </button>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleCancel(camp.id)}
                              className="btn btn-sm p-1 border-0 bg-transparent text-danger"
                              title="Cancel / Delete"
                            >
                              <i className="bi bi-trash"></i>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ResendCampaignModal
        isOpen={Boolean(resendTargetCampaign)}
        campaign={resendTargetCampaign}
        onClose={() => setResendTargetCampaign(null)}
        onSuccess={handleResendSuccess}
      />
    </div>
  );
}
