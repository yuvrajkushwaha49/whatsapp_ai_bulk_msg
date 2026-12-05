import React, { useState, useEffect } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import AiwavoHeader from '../../components/AiwavoHeader';
import '../../styles/adminDashboard.css';

export default function AdminContactRequests() {
  const { onToggleSidebar } = useOutletContext() || {};
  const navigate = useNavigate();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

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

  const handleStatusChange = async (reqItem, nextStatus) => {
    try {
      await api.patch(`/admin/contact-requests/${reqItem.id}/status`, { status: nextStatus });
      setFeedback({ type: 'success', text: `Request #${reqItem.id} updated to "${nextStatus}"` });
      fetchRequests();
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Failed to update request status' });
    }
  };

  const filtered = requests.filter(r => {
    const q = search.toLowerCase().trim();
    const matchesSearch = !q || (
      (r.contact_name && r.contact_name.toLowerCase().includes(q)) ||
      (r.contact_phone && r.contact_phone.toLowerCase().includes(q)) ||
      (r.company_name && r.company_name.toLowerCase().includes(q)) ||
      (r.notes && r.notes.toLowerCase().includes(q))
    );
    const matchesStatus = statusFilter === 'ALL' || (r.status || 'pending') === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div>
      <AiwavoHeader
        title="Contact Requests"
        subtitle="Global Lead Callbacks & Customer Support Requests across Companies"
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
            <h5 className="company-dir-heading">Contact Requests ({filtered.length})</h5>
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={fetchRequests} title="Refresh">
              <i className="bi bi-arrow-clockwise"></i>
            </button>
          </div>

          <div className="company-filter-row">
            <div className="company-search-wrap">
              <i className="bi bi-search"></i>
              <input
                id="contact-requests-search"
                name="contactRequestsSearch"
                type="text"
                className="company-search-input"
                placeholder="Search contact, phone or company"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              id="contact-requests-status"
              name="requestStatusFilter"
              className="form-select company-filter-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="contacted">Contacted</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>

          <div className="table-responsive">
            <table className="table company-table align-middle" style={{ minWidth: '820px' }}>
              <thead>
                <tr>
                  <th>Contact</th>
                  <th>Phone</th>
                  <th>Company</th>
                  <th>Notes / Query</th>
                  <th>Requested At</th>
                  <th className="text-end">Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="6" className="text-center py-5">
                      <div className="spinner-border text-success" role="status"></div>
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="text-center py-5 text-muted">
                      No contact or callback requests captured yet.
                    </td>
                  </tr>
                ) : (
                  filtered.map(r => (
                    <tr key={r.id}>
                      <td className="fw-semibold text-dark">{r.contact_name || 'Customer'}</td>
                      <td className="font-monospace">{r.contact_phone || '—'}</td>
                      <td>
                        {r.business_id ? (
                          <span
                            className="company-name-link"
                            role="button"
                            onClick={() => navigate(`/admin/businesses/${r.business_id}`)}
                          >
                            {r.company_name}
                          </span>
                        ) : (
                          r.company_name
                        )}
                      </td>
                      <td className="small text-muted">{r.notes || 'Callback requested via automation'}</td>
                      <td className="small text-muted">
                        {r.created_at ? new Date(r.created_at).toLocaleString() : '—'}
                      </td>
                      <td className="text-end">
                        <select
                          aria-label={`Update status for request ${r.id}`}
                          className="form-select form-select-sm d-inline-block"
                          style={{ width: '130px' }}
                          value={r.status || 'pending'}
                          onChange={(e) => handleStatusChange(r, e.target.value)}
                        >
                          <option value="pending">Pending</option>
                          <option value="contacted">Contacted</option>
                          <option value="resolved">Resolved</option>
                          <option value="closed">Closed</option>
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
