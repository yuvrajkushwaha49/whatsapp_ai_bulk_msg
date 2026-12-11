import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { encodeHashId } from '../utils/hashId';
import api from '../services/api';
import { useAuth } from '../hooks/useAuth';

export default function CampaignReports() {
  const { user } = useAuth();
  const [campaigns, setCampaigns] = useState([]);
  const [totalContacts, setTotalContacts] = useState(0);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [responseFilter, setResponseFilter] = useState('all');
  const [timeFilter, setTimeFilter] = useState('all');
  const [sortField, setSortField] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');
  const [toastMsg, setToastMsg] = useState(null);

  const showToast = (type, text) => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const fetchCampaignReports = async () => {
    try {
      setLoading(true);
      const [campRes, contactRes] = await Promise.allSettled([
        api.get('/campaigns'),
        api.get('/contacts', { params: { limit: 1 } })
      ]);
      if (campRes.status === 'fulfilled' && campRes.value.data?.success && Array.isArray(campRes.value.data.data)) {
        setCampaigns(campRes.value.data.data);
      }
      if (contactRes.status === 'fulfilled' && contactRes.value.data?.success) {
        setTotalContacts(Number(contactRes.value.data.pagination?.total || contactRes.value.data.stats?.total || 0));
      }
    } catch (err) {
      console.error('[CampaignReports] Error fetching reports:', err);
      showToast('danger', 'Failed to fetch campaign reports from database.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCampaignReports();
  }, []);

  const handleExportAll = async (format = 'csv') => {
    try {
      setExporting(true);
      if (format === 'excel') {
        const headers = ['Campaign Name', 'Template', 'WhatsApp Number', 'Created By', 'Created', 'Scheduled', 'Status', 'Total', 'Sent', 'Delivered', 'Read', 'Failed'];
        const rowsHtml = sortedCampaigns.map((c) => {
          const total = Number(c.total_recipients || 0);
          const sent = Number(c.sent_count || 0);
          const del = Number(c.delivered_count || 0);
          const read = Number(c.read_count || 0);
          const failed = Number(c.failed_count || 0);
          return `<tr><td>${c.name || ''}</td><td>${c.template_name || ''}</td><td>${c.phone_number || c.phone_number_id || ''}</td><td>${c.created_by_name || user?.business_name || user?.name || ''}</td><td>${c.created_at || ''}</td><td>${c.scheduled_at || ''}</td><td>${c.status || ''}</td><td>${total}</td><td>${sent}</td><td>${del}</td><td>${read}</td><td>${failed}</td></tr>`;
        }).join('');
        const html = `<html><head><meta charset="UTF-8"/></head><body><table><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr>${rowsHtml}</table></body></html>`;
        const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `campaign_reports_${new Date().toISOString().slice(0, 10)}.xls`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        showToast('success', 'Campaign report exported to Excel.');
        return;
      }

      const res = await api.get('/analytics/export', { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      const dateStr = new Date().toISOString().slice(0, 10);
      link.setAttribute('download', `campaign_reports_all_${dateStr}.csv`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);

      showToast('success', 'All campaign reports exported successfully.');
    } catch (err) {
      console.error('[CampaignReports] Export failed:', err);
      showToast('danger', 'Failed to export campaign reports.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportSingle = async (campaignId, campaignName) => {
    try {
      setDownloadingId(campaignId);
      const res = await api.get(`/campaigns/${campaignId}/export`, { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      const dateStr = new Date().toISOString().slice(0, 10);
      const cleanName = (campaignName || `campaign_${campaignId}`).toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      link.setAttribute('download', `${cleanName}_report_${dateStr}.csv`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);

      showToast('success', `Exported report for "${campaignName}".`);
    } catch (err) {
      console.error('[CampaignReports] Single export failed:', err);
      showToast('danger', 'Failed to export this campaign report.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const filteredCampaigns = useMemo(() => {
    const now = Date.now();
    return campaigns.filter((c) => {
      const matchesStatus = statusFilter === 'all' || (c.status || '').toLowerCase() === statusFilter.toLowerCase();
      const matchesSearch =
        !searchTerm.trim() ||
        (c.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (c.template_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (c.account_name || '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesResponse =
        responseFilter === 'all'
          ? true
          : responseFilter === 'replied'
          ? Number(c.replied_count || c.read_count || 0) > 0
          : Number(c.replied_count || c.read_count || 0) === 0;
      let matchesTime = true;
      if (timeFilter !== 'all' && c.created_at) {
        const createdMs = new Date(c.created_at).getTime();
        const daysMs = timeFilter === 'today' ? 86400000 : timeFilter === '7d' ? 7 * 86400000 : 30 * 86400000;
        matchesTime = now - createdMs <= daysMs;
      }
      return matchesStatus && matchesSearch && matchesResponse && matchesTime;
    });
  }, [campaigns, statusFilter, searchTerm, responseFilter, timeFilter]);

  const sortedCampaigns = useMemo(() => {
    const arr = [...filteredCampaigns];
    arr.sort((a, b) => {
      let valA;
      let valB;
      if (sortField === 'name' || sortField === 'status') {
        valA = String(a[sortField] || '').toLowerCase();
        valB = String(b[sortField] || '').toLowerCase();
        return sortDir === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      if (sortField === 'created_at' || sortField === 'scheduled_at') {
        valA = a[sortField] ? new Date(a[sortField]).getTime() : 0;
        valB = b[sortField] ? new Date(b[sortField]).getTime() : 0;
      } else {
        valA = Number(a[sortField] || 0);
        valB = Number(b[sortField] || 0);
      }
      return sortDir === 'asc' ? valA - valB : valB - valA;
    });
    return arr;
  }, [filteredCampaigns, sortField, sortDir]);

  const totalSent = campaigns.reduce((acc, c) => acc + Number(c.sent_count || 0), 0);
  const totalDelivered = campaigns.reduce((acc, c) => acc + Number(c.delivered_count || 0), 0);
  const totalRead = campaigns.reduce((acc, c) => acc + Number(c.read_count || 0), 0);
  const totalFailed = campaigns.reduce((acc, c) => acc + Number(c.failed_count || 0), 0);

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

  const formatDateTime = (val) => {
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

  const renderSortIcon = (field) => {
    const active = sortField === field;
    return (
      <i
        className={`bi ${active ? (sortDir === 'asc' ? 'bi-sort-up text-success' : 'bi-sort-down text-success') : 'bi-arrow-down-up text-muted'}`}
        style={{ fontSize: '11px', marginLeft: '4px' }}
      ></i>
    );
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

      {/* Main Campaign Report Card */}
      <div className="bg-white rounded-4 border p-4 shadow-sm">
        <div className="d-flex align-items-center justify-content-between gap-3 flex-wrap mb-3">
          <h2 className="fw-bold text-dark mb-0" style={{ fontSize: '18.5px' }}>
            Campaign Report
          </h2>

          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              onClick={() => handleExportAll('csv')}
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
              onClick={() => handleExportAll('excel')}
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

        {/* Filters */}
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
              placeholder="Search campaign name"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <select
            className="form-select form-select-sm"
            style={{ width: 'auto', minWidth: '135px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="completed">completed</option>
            <option value="draft">draft</option>
            <option value="running">running</option>
            <option value="scheduled">scheduled</option>
            <option value="paused">paused</option>
            <option value="failed">failed</option>
          </select>

          <select
            className="form-select form-select-sm"
            style={{ width: 'auto', minWidth: '140px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
            value={responseFilter}
            onChange={(e) => setResponseFilter(e.target.value)}
          >
            <option value="all">Any Response</option>
            <option value="replied">Has Engagement</option>
            <option value="no_reply">No Engagement</option>
          </select>

          <select
            className="form-select form-select-sm"
            style={{ width: 'auto', minWidth: '120px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
            value={timeFilter}
            onChange={(e) => setTimeFilter(e.target.value)}
          >
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>
        </div>

        {/* Table */}
        <div className="table-responsive">
          <table className="table align-middle mb-0" style={{ fontSize: '13px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f9fafb' }}>
                <th className="fw-bold text-dark py-3 border-bottom" style={{ cursor: 'pointer' }} onClick={() => handleSort('name')}>
                  Campaign Name {renderSortIcon('name')}
                </th>
                <th className="fw-bold text-dark py-3 border-bottom">Template</th>
                <th className="fw-bold text-dark py-3 border-bottom">WhatsApp Number</th>
                <th className="fw-bold text-dark py-3 border-bottom">Created By</th>
                <th
                  className={`fw-bold py-3 border-bottom ${sortField === 'created_at' ? 'text-success' : 'text-dark'}`}
                  style={{ cursor: 'pointer', backgroundColor: sortField === 'created_at' ? '#ecfdf5' : undefined }}
                  onClick={() => handleSort('created_at')}
                >
                  Created {renderSortIcon('created_at')}
                </th>
                <th className="fw-bold text-dark py-3 border-bottom" style={{ cursor: 'pointer' }} onClick={() => handleSort('scheduled_at')}>
                  Scheduled {renderSortIcon('scheduled_at')}
                </th>
                <th className="fw-bold text-dark py-3 border-bottom" style={{ cursor: 'pointer' }} onClick={() => handleSort('status')}>
                  Status {renderSortIcon('status')}
                </th>
                <th className="fw-bold text-dark py-3 border-bottom" style={{ cursor: 'pointer' }} onClick={() => handleSort('total_recipients')}>
                  Total {renderSortIcon('total_recipients')}
                </th>
                <th className="fw-bold text-dark py-3 border-bottom" style={{ cursor: 'pointer' }} onClick={() => handleSort('sent_count')}>
                  Sent {renderSortIcon('sent_count')}
                </th>
                <th className="fw-bold text-dark py-3 border-bottom" style={{ cursor: 'pointer' }} onClick={() => handleSort('delivered_count')}>
                  Delivered {renderSortIcon('delivered_count')}
                </th>
                <th className="fw-bold text-dark py-3 border-bottom" style={{ cursor: 'pointer' }} onClick={() => handleSort('read_count')}>
                  Read {renderSortIcon('read_count')}
                </th>
                <th className="fw-bold text-dark py-3 border-bottom" style={{ cursor: 'pointer' }} onClick={() => handleSort('failed_count')}>
                  Failed {renderSortIcon('failed_count')}
                </th>
                <th className="fw-bold text-dark py-3 border-bottom text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="13" className="text-center py-5">
                    <div className="spinner-border text-success" role="status"></div>
                    <div className="text-muted small mt-2">Loading campaign reports...</div>
                  </td>
                </tr>
              ) : sortedCampaigns.length === 0 ? (
                <tr>
                  <td colSpan="13" className="text-center py-5 text-muted">
                    No campaign reports found matching your criteria.
                  </td>
                </tr>
              ) : (
                sortedCampaigns.map((c) => {
                  const statusLower = String(c.status || 'draft').toLowerCase();
                  const statusBg =
                    statusLower === 'completed'
                      ? '#22c55e'
                      : statusLower === 'draft'
                      ? '#0ea5e9'
                      : statusLower === 'scheduled'
                      ? '#25d366'
                      : statusLower === 'running' || statusLower === 'processing'
                      ? '#f59e0b'
                      : statusLower === 'failed' || statusLower === 'cancelled'
                      ? '#ef4444'
                      : '#64748b';

                  return (
                    <tr key={c.id}>
                      <td className="py-3">
                        <Link
                          to={`/campaigns/${c.hash_id || encodeHashId(c.id)}`}
                          className="fw-medium text-decoration-none"
                          style={{ color: '#22c55e' }}
                        >
                          {c.name}
                        </Link>
                      </td>
                      <td className="py-3 text-dark">{c.template_name || 'Ã¢â‚¬â€'}</td>
                      <td className="py-3 text-dark">{c.phone_number || c.account_name || c.whatsapp_account_id || 'Ã¢â‚¬â€'}</td>
                      <td className="py-3 text-dark">{c.created_by_name || user?.business_name || user?.name || 'Workspace'}</td>
                      <td className="py-3 text-secondary" style={{ minWidth: '115px' }}>
                        {formatDateTime(c.created_at)}
                      </td>
                      <td className="py-3 text-secondary">{formatDateTime(c.scheduled_at)}</td>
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
                      <td className="py-3 text-dark">{Number(c.total_recipients || 0)}</td>
                      <td className="py-3 text-dark">{Number(c.sent_count || 0)}</td>
                      <td className="py-3 text-dark">{Number(c.delivered_count || 0)}</td>
                      <td className="py-3 text-dark">{Number(c.read_count || 0)}</td>
                      <td className="py-3 text-dark">{Number(c.failed_count || 0)}</td>
                      <td className="py-3 text-end">
                        <div className="d-inline-flex align-items-center gap-2">
                          <Link
                            to={`/campaigns/${c.hash_id || encodeHashId(c.id)}`}
                            className="btn btn-sm p-1 border-0 bg-transparent text-success"
                            title="View Campaign Details"
                          >
                            <i className="bi bi-eye"></i>
                          </Link>
                          <button
                            type="button"
                            className="btn btn-sm p-1 border-0 bg-transparent text-success"
                            title="Download Campaign CSV Report"
                            disabled={downloadingId === c.id}
                            onClick={() => handleExportSingle(c.id, c.name)}
                          >
                            {downloadingId === c.id ? (
                              <span className="spinner-border spinner-border-sm" role="status"></span>
                            ) : (
                              <i className="bi bi-download"></i>
                            )}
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
      </div>
    </div>
  );
}
