import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import api from '../../services/api';
import AiwavoHeader from '../../components/AiwavoHeader';
import '../../styles/adminDashboard.css';

const STATUS_BADGE_MAP = {
  pending: { label: 'Pending', cls: 'amber' },
  in_progress: { label: 'In Progress', cls: 'green' },
  resolved: { label: 'Resolved', cls: 'green' },
  closed: { label: 'Closed', cls: 'red' }
};

function formatCreatedDate(dateInput) {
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

export default function AdminContactRequests() {
  const { onToggleSidebar } = useOutletContext() || {};

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      const res = await api.get('/admin/contact-requests');
      if (res.data?.success) {
        setRequests(res.data.data || []);
      }
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Failed to load contact requests' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter]);

  const handleStatusChange = async (reqItem, nextStatus) => {
    setUpdatingId(reqItem.id);
    try {
      await api.patch(`/admin/contact-requests/${reqItem.id}/status`, { status: nextStatus });
      setFeedback({ type: 'success', text: `Request #${reqItem.id} status updated to "${nextStatus.replace('_', ' ')}".` });
      if (selectedRequest?.id === reqItem.id) {
        setSelectedRequest(prev => ({ ...prev, status: nextStatus }));
      }
      await fetchRequests();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to update request status' });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteRequest = async (reqItem) => {
    if (!window.confirm(`Delete contact request from "${reqItem.email}" ("${reqItem.subject}")?`)) return;
    try {
      await api.delete(`/admin/contact-requests/${reqItem.id}`);
      setFeedback({ type: 'success', text: 'Contact request deleted.' });
      if (selectedRequest?.id === reqItem.id) setSelectedRequest(null);
      await fetchRequests();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to delete contact request' });
    }
  };

  const filtered = requests.filter(r => {
    const q = search.toLowerCase().trim();
    const matchesSearch = !q || (
      (r.email && r.email.toLowerCase().includes(q)) ||
      (r.subject && r.subject.toLowerCase().includes(q)) ||
      (r.description && r.description.toLowerCase().includes(q)) ||
      (r.city && r.city.toLowerCase().includes(q))
    );
    const matchesStatus = statusFilter === 'ALL' || (r.status || 'pending') === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginated = filtered.slice(startIndex, startIndex + pageSize);

  return (
    <div>
      <AiwavoHeader
        title="Contact Requests"
        subtitle="Inbound Support Tickets, Enterprise Inquiries & Visitor Requests"
        onToggleSidebar={onToggleSidebar}
      />

      <div className="p-4">
        {feedback.text && (
          <div className={`alert alert-${feedback.type} alert-dismissible fade show mb-4 shadow-sm`} role="alert">
            {feedback.text}
            <button type="button" className="btn-close" onClick={() => setFeedback({ type: '', text: '' })}></button>
          </div>
        )}

        <div className="company-dir-card">
          <div className="company-dir-top">
            <h5 className="company-dir-heading">Contact Requests</h5>
          </div>

          <div className="company-filter-row">
            <div className="company-search-wrap" style={{ width: '250px', flex: '0 1 250px' }}>
              <i className="bi bi-search"></i>
              <input
                id="contact-requests-search"
                name="contactRequestsSearch"
                type="text"
                aria-label="Search email or subject"
                className="company-search-input"
                placeholder="Search email or subject"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              id="contact-requests-status"
              name="requestStatusFilter"
              aria-label="Filter contact requests by status"
              className="form-select company-filter-select"
              style={{ minWidth: '145px' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>

          <div className="table-responsive">
            <table className="table company-table align-middle" style={{ minWidth: '920px' }}>
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Subject</th>
                  <th>Description</th>
                  <th>IP Address</th>
                  <th>City</th>
                  <th>User Agent</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th className="text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="9" className="text-center py-4">
                      <div className="spinner-border text-success" role="status"></div>
                    </td>
                  </tr>
                ) : paginated.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="text-muted py-3 px-3">
                      No contact requests found.
                    </td>
                  </tr>
                ) : (
                  paginated.map(r => {
                    const st = STATUS_BADGE_MAP[r.status] || { label: r.status || 'Pending', cls: 'amber' };
                    return (
                      <tr key={r.id}>
                        <td className="text-dark fw-medium">{r.email}</td>
                        <td className="text-dark">{r.subject}</td>
                        <td>
                          <div
                            className="text-muted text-truncate"
                            style={{ maxWidth: '190px' }}
                            title={r.description}
                          >
                            {r.description}
                          </div>
                        </td>
                        <td className="font-monospace small text-muted">{r.ip_address || '—'}</td>
                        <td>{r.city || '—'}</td>
                        <td>
                          <div
                            className="text-muted small text-truncate"
                            style={{ maxWidth: '140px' }}
                            title={r.user_agent || ''}
                          >
                            {r.user_agent || '—'}
                          </div>
                        </td>
                        <td>
                          <span className={`company-pill ${st.cls}`}>{st.label}</span>
                        </td>
                        <td>
                          <div className="company-created-cell">
                            {formatCreatedDate(r.created_at)}
                          </div>
                        </td>
                        <td className="text-center">
                          <div className="company-actions-wrap">
                            <button
                              type="button"
                              className="company-action-icon-btn view"
                              onClick={() => setSelectedRequest(r)}
                              title="View & Manage Request"
                            >
                              <i className="bi bi-eye"></i>
                            </button>
                            <button
                              type="button"
                              className="company-action-icon-btn delete"
                              onClick={() => handleDeleteRequest(r)}
                              title="Delete Request"
                            >
                              <i className="bi bi-trash"></i>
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

          {/* Centered Pagination Row matching Screenshot */}
          <div className="company-pagination-bar justify-content-center">
            <div className="d-flex align-items-center gap-2">
              <button
                type="button"
                className="company-page-btn border-0"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage(1)}
                title="First Page"
                aria-label="First Page"
              >
                &laquo;
              </button>
              <button
                type="button"
                className="company-page-btn border-0"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                title="Previous Page"
                aria-label="Previous Page"
              >
                &lsaquo;
              </button>

              {totalPages > 1 && (
                <span className="px-2 small text-dark fw-semibold">
                  {safePage} / {totalPages}
                </span>
              )}

              <button
                type="button"
                className="company-page-btn border-0"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                title="Next Page"
                aria-label="Next Page"
              >
                &rsaquo;
              </button>
              <button
                type="button"
                className="company-page-btn border-0"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage(totalPages)}
                title="Last Page"
                aria-label="Last Page"
              >
                &raquo;
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* View & Update Status Modal */}
      {selectedRequest && (
        <div className="modal show d-block admin-modal-backdrop-show" tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow-lg border-0 rounded-4 overflow-hidden">
              <div className="modal-header text-white py-3 px-4" style={{ background: '#10b981' }}>
                <h5 className="modal-title fw-bold mb-0">Contact Request #{selectedRequest.id}</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setSelectedRequest(null)}
                ></button>
              </div>
              <div className="modal-body p-4">
                <div className="mb-3">
                  <div className="small text-muted fw-semibold">Email</div>
                  <div className="fw-semibold text-dark">{selectedRequest.email}</div>
                </div>
                <div className="mb-3">
                  <div className="small text-muted fw-semibold">Subject</div>
                  <div className="fw-medium text-dark">{selectedRequest.subject}</div>
                </div>
                <div className="mb-3">
                  <div className="small text-muted fw-semibold">Description</div>
                  <div className="p-3 bg-light rounded border small text-dark" style={{ whiteSpace: 'pre-wrap' }}>
                    {selectedRequest.description}
                  </div>
                </div>
                <div className="row g-2 mb-3 small text-muted">
                  <div className="col-6"><strong>IP Address:</strong> {selectedRequest.ip_address || '—'}</div>
                  <div className="col-6"><strong>City:</strong> {selectedRequest.city || '—'}</div>
                  <div className="col-12 text-break"><strong>User Agent:</strong> {selectedRequest.user_agent || '—'}</div>
                </div>
                <div>
                  <label htmlFor="modal-request-status" className="form-label small fw-semibold text-muted">Status</label>
                  <select
                    id="modal-request-status"
                    name="modalRequestStatus"
                    className="form-select"
                    disabled={updatingId === selectedRequest.id}
                    value={selectedRequest.status || 'pending'}
                    onChange={(e) => handleStatusChange(selectedRequest, e.target.value)}
                  >
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer bg-light py-3 px-4">
                <button
                  type="button"
                  className="btn btn-outline-danger btn-sm me-auto"
                  onClick={() => handleDeleteRequest(selectedRequest)}
                >
                  <i className="bi bi-trash me-1"></i> Delete
                </button>
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  onClick={() => setSelectedRequest(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
