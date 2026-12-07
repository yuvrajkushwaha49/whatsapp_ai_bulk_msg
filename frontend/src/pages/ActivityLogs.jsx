import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../hooks/useAuth';
import '../styles/logs.css';

export default function ActivityLogs() {
  const { user, isSuperAdmin } = useAuth();
  const outletContext = useOutletContext();
  const onToggleSidebar = outletContext?.onToggleSidebar;

  const [logs, setLogs] = useState([]);
  const [businesses, setBusinesses] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [selectedBusinessId, setSelectedBusinessId] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);

  const superAdmin = isSuperAdmin ? isSuperAdmin() : user?.role === 'superadmin';

  useEffect(() => {
    fetchLogs();
  }, [category, selectedBusinessId, currentPage]);

  // Debounced search
  useEffect(() => {
    const handler = setTimeout(() => {
      fetchLogs();
    }, 300);
    return () => clearTimeout(handler);
  }, [search]);

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const params = {
        page: currentPage,
        limit: 20
      };

      if (category !== 'ALL') params.category = category;
      if (search.trim()) params.search = search.trim();
      if (superAdmin && selectedBusinessId !== 'ALL') params.businessId = selectedBusinessId;

      const res = await api.get('/activity-logs', { params });
      if (res.data?.success) {
        const data = res.data.data;
        setLogs(data.logs || []);
        if (data.pagination) setPagination(data.pagination);
        if (data.businesses) setBusinesses(data.businesses);
      }
    } catch (err) {
      console.error('Failed to load activity logs:', err);
    } finally {
      setLoading(false);
    }
  };

  // Export CSV
  const handleExportCSV = () => {
    if (logs.length === 0) return;
    const headers = ['ID', 'Timestamp', 'User', 'Role', 'Company', 'Action', 'Entity', 'Details', 'IP'];
    const rows = logs.map(l => [
      l.id,
      new Date(l.created_at).toISOString(),
      `"${l.user_name || ''}"`,
      `"${l.user_role || ''}"`,
      `"${l.business_name || ''}"`,
      `"${l.action || ''}"`,
      `"${l.entity_type || ''}"`,
      `"${(typeof l.details === 'object' ? l.details?.message || JSON.stringify(l.details) : l.details || '').replace(/"/g, '""')}"`,
      l.ip_address || ''
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `audit_logs_${new Date().toISOString().substring(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatLogDate = (dateStr) => {
    if (!dateStr) return '—';
    let date = new Date(dateStr);
    if (typeof dateStr === 'string' && !dateStr.endsWith('Z') && !dateStr.includes('+')) {
      date = new Date(dateStr.replace(' ', 'T') + 'Z');
    }
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  };

  const getLogDescription = (details) => {
    if (!details) return '—';
    if (typeof details === 'string') {
      try {
        const parsed = JSON.parse(details);
        return parsed?.message || parsed?.description || parsed?.error || details;
      } catch (_) {
        return details;
      }
    }
    if (typeof details === 'object') {
      return details.message || details.description || details.error || JSON.stringify(details);
    }
    return String(details);
  };

  const totalPages = Math.max(1, Number(pagination.totalPages || 1));

  return (
    <div className="container-fluid py-2 pb-5">
      <div className="bg-white rounded-4 border p-4 shadow-sm">
        {/* Header with existing actions */}
        <div className="d-flex align-items-center justify-content-between gap-3 flex-wrap mb-4">
          <h2 className="fw-bold text-dark mb-0" style={{ fontSize: '18.5px' }}>
            Audit Logs
          </h2>

          <div className="d-flex align-items-center gap-2 flex-wrap">
            <div className="position-relative" style={{ minWidth: '180px' }}>
              <i
                className="bi bi-search text-muted position-absolute"
                style={{ left: '10px', top: '50%', transform: 'translateY(-50%)', fontSize: '12.5px' }}
              ></i>
              <input
                type="text"
                className="form-control form-control-sm"
                style={{ paddingLeft: '30px', borderRadius: '8px', height: '34px', fontSize: '12.5px' }}
                placeholder="Search logs..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>

            <select
              className="form-select form-select-sm"
              style={{ width: 'auto', minWidth: '130px', borderRadius: '8px', height: '34px', fontSize: '12.5px' }}
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="ALL">All Categories</option>
              <option value="AUTH">Auth</option>
              <option value="CAMPAIGNS">Campaigns</option>
              <option value="TEMPLATES">Templates</option>
              <option value="CONTACTS">Contacts</option>
              <option value="WHATSAPP">WhatsApp</option>
              <option value="TEAM">Team</option>
              <option value="BILLING">Billing</option>
            </select>

            {superAdmin && businesses.length > 0 && (
              <select
                className="form-select form-select-sm"
                style={{ width: 'auto', minWidth: '140px', borderRadius: '8px', height: '34px', fontSize: '12.5px' }}
                value={selectedBusinessId}
                onChange={(e) => {
                  setSelectedBusinessId(e.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="ALL">All Companies</option>
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={fetchLogs}
              disabled={loading}
              className="btn btn-sm fw-semibold d-inline-flex align-items-center gap-1 px-3"
              style={{
                borderRadius: '8px',
                border: '1px solid #86efac',
                backgroundColor: '#ffffff',
                color: '#16a34a',
                height: '34px',
                fontSize: '12.5px'
              }}
              title="Refresh logs"
            >
              <i className={`bi bi-arrow-clockwise ${loading ? 'spin' : ''}`}></i>
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleExportCSV}
              disabled={logs.length === 0}
              className="btn btn-sm fw-semibold d-inline-flex align-items-center gap-1 px-3"
              style={{
                borderRadius: '8px',
                border: '1px solid #86efac',
                backgroundColor: '#ffffff',
                color: '#16a34a',
                height: '34px',
                fontSize: '12.5px'
              }}
              title="Export CSV"
            >
              <i className="bi bi-download"></i>
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="table-responsive">
          <table className="table align-middle mb-0" style={{ fontSize: '13px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f9fafb' }}>
                <th className="fw-bold text-dark py-3 border-bottom" style={{ width: '145px' }}>Date</th>
                <th className="fw-bold text-dark py-3 border-bottom" style={{ width: '240px' }}>Action</th>
                <th className="fw-bold text-dark py-3 border-bottom">Description</th>
                <th className="fw-bold text-dark py-3 border-bottom" style={{ width: '150px' }}>User</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="4" className="text-center py-5">
                    <div className="spinner-border text-success" role="status"></div>
                    <div className="text-muted small mt-2">Loading audit logs...</div>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan="4" className="text-center py-5 text-muted">
                    No audit logs found matching your filters.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 text-secondary" style={{ lineHeight: 1.35 }}>
                      {formatLogDate(log.created_at)}
                    </td>
                    <td className="py-3 text-dark fw-medium">
                      {String(log.action || 'system_event').toLowerCase()}
                    </td>
                    <td className="py-3 text-dark" style={{ lineHeight: 1.45 }}>
                      {getLogDescription(log.details)}
                    </td>
                    <td className="py-3 text-secondary">
                      {log.user_name || log.business_name || 'System'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 pt-3">
          <div className="text-muted small">
            Showing <strong>{logs.length}</strong> of <strong>{pagination.total}</strong> total events
          </div>

          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className="btn btn-sm border-0 bg-transparent text-muted"
              disabled={currentPage <= 1 || loading}
              onClick={() => setCurrentPage(1)}
            >
              &laquo;
            </button>
            <button
              type="button"
              className="btn btn-sm border-0 bg-transparent text-muted"
              disabled={currentPage <= 1 || loading}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              &lsaquo;
            </button>
            <span
              className="d-inline-flex align-items-center justify-content-center"
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                backgroundColor: '#ecfdf5',
                color: '#16a34a',
                fontWeight: 700,
                fontSize: '13px'
              }}
            >
              {currentPage}
            </span>
            <button
              type="button"
              className="btn btn-sm border-0 bg-transparent text-muted"
              disabled={currentPage >= totalPages || loading}
              onClick={() => setCurrentPage((p) => p + 1)}
            >
              &rsaquo;
            </button>
            <button
              type="button"
              className="btn btn-sm border-0 bg-transparent text-muted"
              disabled={currentPage >= totalPages || loading}
              onClick={() => setCurrentPage(totalPages)}
            >
              &raquo;
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
