import React, { useState, useEffect, useMemo } from 'react';
import api from '../services/api';

export default function MessageReports() {
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [timeRange, setTimeRange] = useState('All Time');
  const [statusFilter, setStatusFilter] = useState('all');
  const [responseFilter, setResponseFilter] = useState('all');
  const [answeredFilter, setAnsweredFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');
  const [toastMsg, setToastMsg] = useState(null);

  const [campaigns, setCampaigns] = useState([]);
  const [totalContacts, setTotalContacts] = useState(0);
  const [messageData, setMessageData] = useState({
    inboundCount: 0,
    outboundCount: 0,
    deliveredCount: 0,
    readCount: 0,
    failedCount: 0,
    messages: []
  });

  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  const showToast = (type, text) => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const fetchMessageReports = async () => {
    try {
      setLoading(true);
      const [msgRes, campRes, contactRes] = await Promise.allSettled([
        api.get('/analytics/messages', { params: { timeRange } }),
        api.get('/campaigns'),
        api.get('/contacts', { params: { limit: 1 } })
      ]);

      if (msgRes.status === 'fulfilled' && msgRes.value.data?.success && msgRes.value.data.data) {
        setMessageData(msgRes.value.data.data);
      }
      if (campRes.status === 'fulfilled' && campRes.value.data?.success && Array.isArray(campRes.value.data.data)) {
        setCampaigns(campRes.value.data.data);
      }
      if (contactRes.status === 'fulfilled' && contactRes.value.data?.success) {
        setTotalContacts(Number(contactRes.value.data.pagination?.total || contactRes.value.data.stats?.total || 0));
      }
    } catch (err) {
      console.error('[MessageReports] Error fetching message analytics:', err);
      showToast('danger', 'Failed to load message reports from database.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMessageReports();
  }, [timeRange]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const filteredMessages = useMemo(() => {
    return (messageData.messages || []).filter((msg) => {
      if (statusFilter !== 'all' && (msg.message_status || '').toLowerCase() !== statusFilter.toLowerCase()) {
        return false;
      }
      if (responseFilter === 'replied' && !msg.response) return false;
      if (responseFilter === 'none' && msg.response) return false;
      if (answeredFilter === 'answered' && (msg.direction || '').toUpperCase() !== 'INBOUND' && !msg.response) return false;
      if (answeredFilter === 'unanswered' && ((msg.direction || '').toUpperCase() === 'INBOUND' || msg.response)) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const name = (msg.recipient_name || '').toLowerCase();
        const phone = (msg.customer_phone || '').toLowerCase();
        const camp = (msg.campaign_name || '').toLowerCase();
        const tpl = (msg.template_name || '').toLowerCase();
        if (!name.includes(q) && !phone.includes(q) && !camp.includes(q) && !tpl.includes(q)) return false;
      }
      return true;
    });
  }, [messageData.messages, statusFilter, responseFilter, answeredFilter, searchTerm]);

  const sortedMessages = useMemo(() => {
    const arr = [...filteredMessages];
    arr.sort((a, b) => {
      if (sortField === 'message_status') {
        const va = String(a.message_status || '').toLowerCase();
        const vb = String(b.message_status || '').toLowerCase();
        return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
      return sortDir === 'asc' ? ta - tb : tb - ta;
    });
    return arr;
  }, [filteredMessages, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedMessages.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedMessages = sortedMessages.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleExport = (format = 'csv') => {
    try {
      setExporting(true);
      const dateStr = new Date().toISOString().slice(0, 10);
      if (format === 'excel') {
        const rowsHtml = sortedMessages
          .map(
            (m) =>
              `<tr><td>${m.recipient_name || ''}</td><td>${m.customer_phone || ''}</td><td>${m.campaign_name || ''}</td><td>${m.template_name || ''}</td><td>${m.message_status || ''}</td><td>${m.response || ''}</td><td>${m.meta_message_id || ''}</td><td>${m.created_at || ''}</td></tr>`
          )
          .join('');
        const html = `<html><head><meta charset="UTF-8"/></head><body><table><tr><th>Recipient</th><th>Number</th><th>Campaign</th><th>Template</th><th>Status</th><th>Response</th><th>Meta Message ID</th><th>Sent At</th></tr>${rowsHtml}</table></body></html>`;
        const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `message_reports_${dateStr}.xls`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
        showToast('success', `Exported ${sortedMessages.length} message records to Excel.`);
        return;
      }

      let csv = 'Recipient,Number,Campaign,Template,Status,Response,Meta Message ID,Sent At\n';
      sortedMessages.forEach((m) => {
        csv += `"${(m.recipient_name || '').replace(/"/g, '""')}","${m.customer_phone || ''}","${(m.campaign_name || '').replace(/"/g, '""')}","${(m.template_name || '').replace(/"/g, '""')}","${m.message_status || ''}","${(m.response || '').replace(/"/g, '""')}","${m.meta_message_id || ''}","${m.created_at || ''}"\n`;
      });

      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.setAttribute('download', `message_reports_${dateStr}.csv`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);

      showToast('success', `Exported ${sortedMessages.length} message records successfully.`);
    } catch (err) {
      console.error('[MessageReports] Export failed:', err);
      showToast('danger', 'Failed to export message reports.');
    } finally {
      setExporting(false);
    }
  };

  const totalSent = campaigns.length > 0
    ? campaigns.reduce((acc, c) => acc + Number(c.sent_count || 0), 0)
    : Number(messageData.outboundCount || 0);
  const totalDelivered = campaigns.length > 0
    ? campaigns.reduce((acc, c) => acc + Number(c.delivered_count || 0), 0)
    : Number(messageData.deliveredCount || 0);
  const totalRead = campaigns.length > 0
    ? campaigns.reduce((acc, c) => acc + Number(c.read_count || 0), 0)
    : Number(messageData.readCount || 0);
  const totalFailed = campaigns.length > 0
    ? campaigns.reduce((acc, c) => acc + Number(c.failed_count || 0), 0)
    : Number(messageData.failedCount || 0);

  const renderTintedKpi = (label, value, icon, borderColor, bgColor, iconBg, iconColor) => (
    <div
      className="rounded-3 p-3 d-flex align-items-center gap-3 h-100"
      style={{
        backgroundColor: bgColor,
        border: `1px solid ${borderColor}30`,
        borderLeft: `3px solid ${borderColor}`
      }}
    >
      <div
        className="d-flex align-items-center justify-content-center flex-shrink-0"
        style={{
          width: '36px',
          height: '36px',
          borderRadius: '50%',
          backgroundColor: iconBg,
          color: iconColor,
          fontSize: '15px'
        }}
      >
        <i className={`bi ${icon}`}></i>
      </div>
      <div>
        <div className="fw-bold text-dark" style={{ fontSize: '20px', lineHeight: 1.15 }}>
          {value}
        </div>
        <div className="text-muted" style={{ fontSize: '11.5px' }}>
          {label}
        </div>
      </div>
    </div>
  );

  const formatSentAt = (val) => {
    if (!val) return 'Ã¢â‚¬â€';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return 'Ã¢â‚¬â€';
    return d.toLocaleString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  };

  return (
    <div className="container-fluid py-2 pb-5">
      {toastMsg && (
        <div
          className={`alert alert-${toastMsg.type} alert-dismissible fade show shadow-sm position-fixed top-0 end-0 m-3 z-3`}
          role="alert"
          style={{ maxWidth: '420px', zIndex: 1080 }}
        >
          <div className="d-flex align-items-center gap-2">
            <i className={`bi ${toastMsg.type === 'success' ? 'bi-check-circle-fill' : 'bi-info-circle-fill'}`}></i>
            <span>{toastMsg.text}</span>
          </div>
          <button type="button" className="btn-close" onClick={() => setToastMsg(null)}></button>
        </div>
      )}

      {/* Top 6 KPI Cards */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-md-4 col-lg-2">
          {renderTintedKpi('Total Campaigns', campaigns.length.toLocaleString(), 'bi-megaphone', '#25d366', '#faf5ff', '#dcfce7', '#16a34a')}
        </div>
        <div className="col-6 col-md-4 col-lg-2">
          {renderTintedKpi('Messages Sent', totalSent.toLocaleString(), 'bi-send', '#25d366', '#eef2ff', '#e0e7ff', '#15803d')}
        </div>
        <div className="col-6 col-md-4 col-lg-2">
          {renderTintedKpi('Delivered', totalDelivered.toLocaleString(), 'bi-check-circle', '#22c55e', '#f0fdf4', '#dcfce7', '#16a34a')}
        </div>
        <div className="col-6 col-md-4 col-lg-2">
          {renderTintedKpi('Read', totalRead.toLocaleString(), 'bi-eye', '#3b82f6', '#eff6ff', '#dbeafe', '#2563eb')}
        </div>
        <div className="col-6 col-md-4 col-lg-2">
          {renderTintedKpi('Failed', totalFailed.toLocaleString(), 'bi-x-circle', '#ef4444', '#fef2f2', '#fee2e2', '#dc2626')}
        </div>
        <div className="col-6 col-md-4 col-lg-2">
          {renderTintedKpi('Total Contacts', totalContacts.toLocaleString(), 'bi-people', '#06b6d4', '#ecfeff', '#cffafe', '#0891b2')}
        </div>
      </div>

      {/* Main Message Report Card */}
      <div className="bg-white rounded-4 border p-4 shadow-sm">
        <div className="d-flex align-items-center justify-content-between gap-3 flex-wrap mb-3">
          <h2 className="fw-bold text-dark mb-0" style={{ fontSize: '18.5px' }}>
            Message Report
          </h2>

          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              onClick={() => handleExport('csv')}
              disabled={exporting}
              className="btn btn-sm fw-semibold d-inline-flex align-items-center gap-2 px-3 py-2"
              style={{
                borderRadius: '8px',
                border: '1px solid #86efac',
                backgroundColor: '#ffffff',
                color: '#16a34a',
                fontSize: '13px'
              }}
            >
              <i className="bi bi-download"></i>
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => handleExport('excel')}
              disabled={exporting}
              className="btn btn-sm fw-semibold d-inline-flex align-items-center gap-2 px-3 py-2"
              style={{
                borderRadius: '8px',
                border: '1px solid #86efac',
                backgroundColor: '#ffffff',
                color: '#16a34a',
                fontSize: '13px'
              }}
            >
              <i className="bi bi-file-earmark-excel"></i>
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        {/* Filter Row */}
        <div className="d-flex flex-wrap gap-2 mb-4 align-items-center">
          <div className="position-relative" style={{ minWidth: '220px', maxWidth: '250px', flex: '1 1 220px' }}>
            <i
              className="bi bi-search text-muted position-absolute"
              style={{ left: '11px', top: '50%', transform: 'translateY(-50%)', fontSize: '13px' }}
            ></i>
            <input
              type="text"
              className="form-control form-control-sm"
              style={{ paddingLeft: '32px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
              placeholder="Search recipient name or number"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
            />
          </div>

          <select
            className="form-select form-select-sm"
            style={{ width: 'auto', minWidth: '130px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">All Statuses</option>
            <option value="sent">sent</option>
            <option value="delivered">delivered</option>
            <option value="read">read</option>
            <option value="failed">failed</option>
          </select>

          <select
            className="form-select form-select-sm"
            style={{ width: 'auto', minWidth: '135px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
            value={responseFilter}
            onChange={(e) => {
              setResponseFilter(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">Any Response</option>
            <option value="replied">Has Response</option>
            <option value="none">No Response</option>
          </select>

          <select
            className="form-select form-select-sm"
            style={{ width: 'auto', minWidth: '145px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
            value={answeredFilter}
            onChange={(e) => {
              setAnsweredFilter(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">Answered or not</option>
            <option value="answered">Answered</option>
            <option value="unanswered">Not Answered</option>
          </select>

          <select
            className="form-select form-select-sm"
            style={{ width: 'auto', minWidth: '120px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
            value={timeRange}
            onChange={(e) => {
              setTimeRange(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="All Time">All Time</option>
            <option value="Today">Today</option>
            <option value="Last 7 Days">Last 7 Days</option>
            <option value="Last 30 Days">Last 30 Days</option>
            <option value="This Month">This Month</option>
          </select>
        </div>

        {/* Table */}
        <div className="table-responsive">
          <table className="table align-middle mb-0" style={{ fontSize: '13px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f9fafb' }}>
                <th className="fw-bold text-dark py-3 border-bottom">Recipient</th>
                <th className="fw-bold text-dark py-3 border-bottom">Number</th>
                <th className="fw-bold text-dark py-3 border-bottom">Campaign</th>
                <th className="fw-bold text-dark py-3 border-bottom">Template</th>
                <th
                  className="fw-bold text-dark py-3 border-bottom"
                  style={{ cursor: 'pointer' }}
                  onClick={() => handleSort('message_status')}
                >
                  Status <i className="bi bi-arrow-down-up text-muted" style={{ fontSize: '11px' }}></i>
                </th>
                <th className="fw-bold text-dark py-3 border-bottom">Response</th>
                <th className="fw-bold text-dark py-3 border-bottom">Meta Message ID</th>
                <th
                  className="fw-bold text-dark py-3 border-bottom"
                  style={{ cursor: 'pointer' }}
                  onClick={() => handleSort('created_at')}
                >
                  Sent At <i className="bi bi-arrow-down-up text-muted" style={{ fontSize: '11px' }}></i>
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" className="text-center py-5">
                    <div className="spinner-border text-success" role="status"></div>
                    <div className="text-muted small mt-2">Loading message report...</div>
                  </td>
                </tr>
              ) : paginatedMessages.length === 0 ? (
                <tr>
                  <td colSpan="8" className="text-center py-5 text-muted">
                    No messages found matching your filters.
                  </td>
                </tr>
              ) : (
                paginatedMessages.map((msg, idx) => {
                  const stLower = String(msg.message_status || 'sent').toLowerCase();
                  const stBg =
                    stLower === 'failed'
                      ? '#ef4444'
                      : stLower === 'read'
                      ? '#3b82f6'
                      : stLower === 'delivered'
                      ? '#22c55e'
                      : '#0ea5e9';

                  return (
                    <tr key={`${msg.id}_${idx}`}>
                      <td className="py-3 text-dark fw-medium">{msg.recipient_name || 'Ã¢â‚¬â€'}</td>
                      <td className="py-3 text-dark">{String(msg.customer_phone || '').replace(/^\+/, '') || 'Ã¢â‚¬â€'}</td>
                      <td className="py-3 text-dark">{msg.campaign_name || 'Ã¢â‚¬â€'}</td>
                      <td className="py-3 text-dark">{msg.template_name || 'Ã¢â‚¬â€'}</td>
                      <td className="py-3">
                        <span
                          className="badge fw-semibold px-2 py-1"
                          style={{
                            backgroundColor: stBg,
                            color: '#ffffff',
                            borderRadius: '6px',
                            fontSize: '11.5px'
                          }}
                        >
                          {stLower}
                        </span>
                      </td>
                      <td className="py-3 text-secondary">{msg.response || 'Ã¢â‚¬â€'}</td>
                      <td className="py-3 text-secondary" style={{ maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {msg.meta_message_id || 'Ã¢â‚¬â€'}
                      </td>
                      <td className="py-3 text-secondary" style={{ whiteSpace: 'nowrap' }}>
                        {stLower === 'failed' && !msg.meta_message_id ? 'Ã¢â‚¬â€' : formatSentAt(msg.created_at)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {sortedMessages.length > 0 && (
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 pt-3">
            <div className="text-muted small">
              Showing {paginatedMessages.length} of {sortedMessages.length} messages
            </div>
            <div className="d-flex align-items-center gap-2">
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
                {safePage}
              </span>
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
          </div>
        )}
      </div>
    </div>
  );
}
