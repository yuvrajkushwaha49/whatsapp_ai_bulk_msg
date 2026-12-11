import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import ResendCampaignModal from '../components/ResendCampaignModal';
import { encodeHashId } from '../utils/hashId';

export default function Broadcast() {
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  const [resendTarget, setResendTarget] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  const fetchBroadcasts = async (isBackground = false) => {
    try {
      if (!isBackground) setLoading(true);
      const res = await api.get('/campaigns');
      if (res.data?.success) {
        setCampaigns(res.data.data || []);
      }
    } catch (err) {
      console.error('Failed to load broadcasts:', err);
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  useEffect(() => {
    fetchBroadcasts();
    const timer = setInterval(() => fetchBroadcasts(true), 10000);
    return () => clearInterval(timer);
  }, []);

  const totalPages = Math.max(1, Math.ceil(campaigns.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = campaigns.slice((safePage - 1) * pageSize, safePage * pageSize);

  const fmtMetric = (count, total) => {
    const c = Number(count || 0);
    const t = Number(total || 0);
    const pct = t > 0 ? Math.round((c / t) * 100) : 0;
    return `${c} (${pct}%)`;
  };

  const handleResendSuccess = (result) => {
    setToastMsg(result?.message || 'Broadcast re-dispatched!');
    fetchBroadcasts();
    setTimeout(() => setToastMsg(''), 4000);
  };

  return (
    <div className="container-fluid py-2">
      {toastMsg && (
        <div className="alert alert-success alert-dismissible fade show mb-3 shadow-sm" role="alert">
          <i className="bi bi-check-circle-fill me-2"></i>
          {toastMsg}
          <button type="button" className="btn-close" onClick={() => setToastMsg('')}></button>
        </div>
      )}

      <div className="bg-white rounded-4 border p-4 shadow-sm">
        <div className="d-flex align-items-center justify-content-between gap-3 mb-3">
          <h2 className="fw-bold text-dark mb-0" style={{ fontSize: '18.5px' }}>
            Broadcast
          </h2>
          <Link
            to="/campaigns/new"
            className="btn btn-sm fw-semibold d-inline-flex align-items-center gap-1 px-3 py-2 text-decoration-none"
            style={{
              backgroundColor: '#22c55e',
              color: '#ffffff',
              borderRadius: '8px',
              fontSize: '13px'
            }}
          >
            <i className="bi bi-plus-lg"></i>
            <span>New Broadcast</span>
          </Link>
        </div>

        <div className="table-responsive">
          <table className="table align-middle mb-0" style={{ fontSize: '13.5px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f9fafb' }}>
                <th className="fw-bold text-dark py-3 border-bottom">Name</th>
                <th className="fw-bold text-dark py-3 border-bottom">Status</th>
                <th className="fw-bold text-dark py-3 border-bottom">Total</th>
                <th className="fw-bold text-dark py-3 border-bottom">Sent</th>
                <th className="fw-bold text-dark py-3 border-bottom">Delivered</th>
                <th className="fw-bold text-dark py-3 border-bottom">Read</th>
                <th className="fw-bold text-dark py-3 border-bottom">Failed</th>
                <th className="py-3 border-bottom text-end" style={{ width: '130px' }}></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" className="text-center py-5">
                    <div className="spinner-border text-success" role="status"></div>
                    <div className="text-muted small mt-2">Loading broadcasts...</div>
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan="8" className="text-center py-5 text-muted">
                    <i className="bi bi-megaphone fs-1 d-block mb-2 opacity-50"></i>
                    <div className="fw-semibold text-dark mb-1">No broadcasts yet</div>
                    <p className="small mb-3">Create a broadcast campaign to reach your WhatsApp contacts.</p>
                    <Link
                      to="/campaigns/new"
                      className="btn btn-sm text-white fw-semibold px-3 text-decoration-none"
                      style={{ backgroundColor: '#22c55e', borderRadius: '8px' }}
                    >
                      <i className="bi bi-plus-lg me-1"></i> New Broadcast
                    </Link>
                  </td>
                </tr>
              ) : (
                paginated.map((camp) => {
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

                  const total = Number(camp.total_recipients || 0);

                  return (
                    <tr key={camp.id}>
                      <td className="py-3 text-dark fw-medium">{camp.name}</td>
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
                      <td className="py-3 text-dark">{total}</td>
                      <td className="py-3 text-dark">{fmtMetric(camp.sent_count, total)}</td>
                      <td className="py-3 text-dark">{fmtMetric(camp.delivered_count, total)}</td>
                      <td className="py-3 text-dark">{fmtMetric(camp.read_count, total)}</td>
                      <td className="py-3 text-dark">{fmtMetric(camp.failed_count, total)}</td>
                      <td className="py-3 text-end">
                        <div className="d-inline-flex align-items-center gap-3">
                          <Link
                            to={`/campaigns/${camp.hash_id || encodeHashId(camp.id)}`}
                            className="text-decoration-none fw-semibold d-inline-flex align-items-center gap-1"
                            style={{ color: '#22c55e', fontSize: '13px' }}
                          >
                            <i className="bi bi-eye"></i>
                            <span>View</span>
                          </Link>
                          <button
                            type="button"
                            className="btn btn-sm p-1 border-0 bg-transparent text-success"
                            title="Resend Broadcast"
                            onClick={() => setResendTarget(camp)}
                          >
                            <i className="bi bi-arrow-repeat"></i>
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

        {/* Pagination */}
        {campaigns.length > 0 && (
          <div className="d-flex align-items-center justify-content-center gap-2 pt-3">
            <button
              type="button"
              className="btn btn-sm border-0 bg-transparent text-muted"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage(1)}
            >
              &laquo;
            </button>
            <button
              type="button"
              className="btn btn-sm border-0 bg-transparent text-muted"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              &lsaquo;
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
              <button
                key={pageNum}
                type="button"
                onClick={() => setCurrentPage(pageNum)}
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '50%',
                  border: 'none',
                  backgroundColor: pageNum === safePage ? '#ecfdf5' : 'transparent',
                  color: pageNum === safePage ? '#16a34a' : '#6b7280',
                  fontWeight: pageNum === safePage ? 700 : 500,
                  fontSize: '13px'
                }}
              >
                {pageNum}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-sm border-0 bg-transparent text-muted"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              &rsaquo;
            </button>
            <button
              type="button"
              className="btn btn-sm border-0 bg-transparent text-muted"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage(totalPages)}
            >
              &raquo;
            </button>
          </div>
        )}
      </div>

      <ResendCampaignModal
        isOpen={Boolean(resendTarget)}
        campaign={resendTarget}
        onClose={() => setResendTarget(null)}
        onSuccess={handleResendSuccess}
      />
    </div>
  );
}
