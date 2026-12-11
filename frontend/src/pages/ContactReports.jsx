import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { encodeHashId } from '../utils/hashId';
import api from '../services/api';

export default function ContactReports() {
  const [contacts, setContacts] = useState([]);
  const [groups, setGroups] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    optedIn: 0,
    unsubscribed: 0,
    suppressed: 0
  });
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 1
  });

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [optInFilter, setOptInFilter] = useState('all');
  const [leadStatusFilter, setLeadStatusFilter] = useState('all');
  const [responseFilter, setResponseFilter] = useState('all');
  const [timeFilter, setTimeFilter] = useState('all');
  const [sortField, setSortField] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');
  const [toastMsg, setToastMsg] = useState(null);

  const showToast = (type, text) => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const fetchGroups = async () => {
    try {
      const res = await api.get('/contact-groups');
      if (res.data?.success) {
        setGroups(res.data.data || []);
      }
    } catch (_) {}
  };

  const fetchContactReports = async (page = 1) => {
    try {
      setLoading(true);
      const params = {
        page,
        limit: 25,
        search: searchTerm.trim() || undefined,
        groupId: groupFilter !== 'all' ? groupFilter : undefined
      };

      if (optInFilter === 'opted_in') {
        params.optedIn = '1';
      } else if (optInFilter === 'opted_out') {
        params.optedIn = '0';
      }

      const res = await api.get('/contacts', { params });
      if (res.data?.success) {
        setContacts(res.data.contacts || []);
        if (res.data.stats) setStats(res.data.stats);
        if (res.data.pagination) setPagination(res.data.pagination);
      }
    } catch (err) {
      console.error('[ContactReports] Error loading reports from DB:', err);
      showToast('danger', 'Failed to load contact reports from database.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGroups();
  }, []);

  useEffect(() => {
    fetchContactReports(1);
  }, [optInFilter, groupFilter]);

  useEffect(() => {
    const handler = setTimeout(() => {
      fetchContactReports(1);
    }, 350);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  const handleExport = async (format = 'csv') => {
    try {
      setExporting(true);
      const params = { format };
      if (groupFilter !== 'all') params.groupId = groupFilter;
      if (optInFilter === 'opted_in') params.optedIn = '1';
      if (optInFilter === 'opted_out') params.optedIn = '0';

      const res = await api.get('/contacts/export', {
        params,
        responseType: 'blob'
      });

      const isExcel = format === 'excel';
      const blob = new Blob([res.data], {
        type: isExcel
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'text/csv;charset=utf-8;'
      });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      const dateStr = new Date().toISOString().slice(0, 10);
      link.setAttribute('download', `contact_reports_${dateStr}.${isExcel ? 'xlsx' : 'csv'}`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);

      showToast('success', `Exported contact report as ${isExcel ? 'Excel' : 'CSV'}.`);
    } catch (err) {
      console.error('[ContactReports] Export failed:', err);
      showToast('danger', 'Failed to export contact reports.');
    } finally {
      setExporting(false);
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

  const getCustom = (c) => {
    if (!c?.custom_fields) return {};
    if (typeof c.custom_fields === 'string') {
      try { return JSON.parse(c.custom_fields); } catch (_) { return {}; }
    }
    return c.custom_fields;
  };

  const filteredContacts = useMemo(() => {
    const now = Date.now();
    return contacts.filter((c) => {
      const cf = getCustom(c);
      const leadStatus = cf.lead_status || '';
      if (leadStatusFilter !== 'all' && leadStatus.toLowerCase() !== leadStatusFilter.toLowerCase()) {
        return false;
      }
      const campCount = Array.isArray(c.campaign_names) ? c.campaign_names.length : 0;
      if (responseFilter === 'replied' && campCount === 0 && !leadStatus) return false;
      if (responseFilter === 'none' && (campCount > 0 || leadStatus)) return false;

      if (timeFilter !== 'all' && c.created_at) {
        const createdMs = new Date(c.created_at).getTime();
        const daysMs = timeFilter === 'today' ? 86400000 : timeFilter === '7d' ? 7 * 86400000 : 30 * 86400000;
        if (now - createdMs > daysMs) return false;
      }
      return true;
    });
  }, [contacts, leadStatusFilter, responseFilter, timeFilter]);

  const sortedContacts = useMemo(() => {
    const arr = [...filteredContacts];
    arr.sort((a, b) => {
      if (sortField === 'name') {
        const na = String(a.name || '').toLowerCase();
        const nb = String(b.name || '').toLowerCase();
        return sortDir === 'asc' ? na.localeCompare(nb) : nb.localeCompare(na);
      }
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
      return sortDir === 'asc' ? ta - tb : tb - ta;
    });
    return arr;
  }, [filteredContacts, sortField, sortDir]);

  const invalidCount = Math.max(0, Number(stats.suppressed || 0) - Number(stats.unsubscribed || 0));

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
    if (!val) return 'â€”';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return 'â€”';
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

      {/* Top 5 KPI Cards */}
      <div className="row row-cols-2 row-cols-md-3 row-cols-lg-5 g-3 mb-4">
        <div className="col">
          {renderTintedKpi('Total Contacts', Number(stats.total || 0).toLocaleString(), 'bi-people', '#06b6d4', '#ecfeff', '#cffafe', '#0891b2')}
        </div>
        <div className="col">
          {renderTintedKpi('Active Contacts', Number(stats.optedIn || 0).toLocaleString(), 'bi-check-circle', '#22c55e', '#f0fdf4', '#dcfce7', '#16a34a')}
        </div>
        <div className="col">
          {renderTintedKpi('Invalid Contacts', invalidCount.toLocaleString(), 'bi-exclamation-triangle', '#ef4444', '#fef2f2', '#fee2e2', '#dc2626')}
        </div>
        <div className="col">
          {renderTintedKpi('Opted Out', Number(stats.unsubscribed || 0).toLocaleString(), 'bi-slash-circle', '#f97316', '#fff7ed', '#ffedd5', '#ea580c')}
        </div>
        <div className="col">
          {renderTintedKpi('Contact Groups', groups.length.toLocaleString(), 'bi-tags', '#25d366', '#faf5ff', '#dcfce7', '#16a34a')}
        </div>
      </div>

      {/* Main Contact Report Card */}
      <div className="bg-white rounded-4 border p-4 shadow-sm">
        <div className="d-flex align-items-center justify-content-between gap-3 flex-wrap mb-3">
          <h2 className="fw-bold text-dark mb-0" style={{ fontSize: '18.5px' }}>
            Contact Report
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
          <div className="position-relative" style={{ minWidth: '200px', maxWidth: '230px', flex: '1 1 200px' }}>
            <i
              className="bi bi-search text-muted position-absolute"
              style={{ left: '11px', top: '50%', transform: 'translateY(-50%)', fontSize: '13px' }}
            ></i>
            <input
              type="text"
              className="form-control form-control-sm"
              style={{ paddingLeft: '32px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
              placeholder="Search name or phone"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <select
            className="form-select form-select-sm"
            style={{ width: 'auto', minWidth: '125px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
          >
            <option value="all">All Groups</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>

          <select
            className="form-select form-select-sm"
            style={{ width: 'auto', minWidth: '125px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
            value={optInFilter}
            onChange={(e) => setOptInFilter(e.target.value)}
          >
            <option value="all">All Contacts</option>
            <option value="opted_in">Opted In</option>
            <option value="opted_out">Opted Out</option>
          </select>

          <select
            className="form-select form-select-sm"
            style={{ width: 'auto', minWidth: '145px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
            value={leadStatusFilter}
            onChange={(e) => setLeadStatusFilter(e.target.value)}
          >
            <option value="all">Any Lead Status</option>
            <option value="New Lead">New Lead</option>
            <option value="Interested">Interested</option>
            <option value="Callback Requested">Callback Requested</option>
            <option value="Grey Lead">Grey Lead</option>
            <option value="Qualified">Qualified</option>
            <option value="Converted">Converted</option>
            <option value="Lost">Lost</option>
          </select>

          <select
            className="form-select form-select-sm"
            style={{ width: 'auto', minWidth: '135px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
            value={responseFilter}
            onChange={(e) => setResponseFilter(e.target.value)}
          >
            <option value="all">Any Response</option>
            <option value="replied">Has Engagement</option>
            <option value="none">No Engagement</option>
          </select>

          <select
            className="form-select form-select-sm"
            style={{ width: 'auto', minWidth: '115px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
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
                  Contact Name <i className="bi bi-arrow-down-up text-muted" style={{ fontSize: '11px' }}></i>
                </th>
                <th className="fw-bold text-dark py-3 border-bottom">Phone Number</th>
                <th className="fw-bold text-dark py-3 border-bottom">Group</th>
                <th className="fw-bold text-dark py-3 border-bottom" style={{ cursor: 'pointer' }} onClick={() => handleSort('created_at')}>
                  Imported On <i className="bi bi-arrow-down-up text-muted" style={{ fontSize: '11px' }}></i>
                </th>
                <th className="fw-bold text-dark py-3 border-bottom">Total Campaigns</th>
                <th className="fw-bold text-dark py-3 border-bottom">Last Broadcast</th>
                <th className="fw-bold text-dark py-3 border-bottom">Lead Status</th>
                <th className="fw-bold text-dark py-3 border-bottom">Opt-In Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" className="text-center py-5">
                    <div className="spinner-border text-success" role="status"></div>
                    <div className="text-muted small mt-2">Loading contact report...</div>
                  </td>
                </tr>
              ) : sortedContacts.length === 0 ? (
                <tr>
                  <td colSpan="8" className="text-center py-5 text-muted">
                    No contacts found matching your filters.
                  </td>
                </tr>
              ) : (
                sortedContacts.map((c) => {
                  const cf = getCustom(c);
                  const groupName = c.groups?.[0]?.name || 'â€”';
                  const campCount = Array.isArray(c.campaign_names) ? c.campaign_names.length : 0;
                  const lastBroadcast = cf.last_broadcast_at ? formatDateTime(cf.last_broadcast_at) : 'â€”';
                  const leadStatus = cf.lead_status || '';
                  const isOptedIn = Boolean(c.is_opted_in);

                  const leadBadgeBg =
                    leadStatus.toLowerCase() === 'interested' || leadStatus.toLowerCase() === 'qualified' || leadStatus.toLowerCase() === 'converted'
                      ? '#22c55e'
                      : leadStatus.toLowerCase() === 'callback requested'
                      ? '#ea580c'
                      : leadStatus.toLowerCase() === 'grey lead'
                      ? '#9ca3af'
                      : '#2563eb';

                  return (
                    <tr key={c.id}>
                      <td className="py-3">
                        <Link
                          to={`/contacts/${c.hash_id || encodeHashId(c.id)}`}
                          className="fw-medium text-dark text-decoration-none"
                        >
                          {c.name || 'Anonymous'}
                        </Link>
                      </td>
                      <td className="py-3 text-dark">{String(c.phone || '').replace(/^\+/, '')}</td>
                      <td className="py-3 text-dark">{groupName}</td>
                      <td className="py-3 text-secondary" style={{ whiteSpace: 'nowrap' }}>
                        {formatDateTime(c.created_at)}
                      </td>
                      <td className="py-3 text-dark">{campCount}</td>
                      <td className="py-3 text-secondary" style={{ whiteSpace: 'nowrap' }}>
                        {lastBroadcast}
                      </td>
                      <td className="py-3">
                        {leadStatus ? (
                          <span
                            className="badge fw-semibold px-2 py-1"
                            style={{
                              backgroundColor: leadBadgeBg,
                              color: '#ffffff',
                              borderRadius: '6px',
                              fontSize: '11.5px'
                            }}
                          >
                            {leadStatus}
                          </span>
                        ) : (
                          <span className="text-muted">â€”</span>
                        )}
                      </td>
                      <td className="py-3">
                        <span
                          className="badge fw-semibold px-2 py-1"
                          style={{
                            backgroundColor: isOptedIn ? '#22c55e' : '#ef4444',
                            color: '#ffffff',
                            borderRadius: '6px',
                            fontSize: '11.5px'
                          }}
                        >
                          {isOptedIn ? 'Opted In' : 'Opted Out'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 pt-3">
            <div className="text-muted small">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} contacts)
            </div>
            <div className="d-flex align-items-center gap-2">
              <button
                type="button"
                className="btn btn-sm border-0 bg-transparent text-muted"
                disabled={pagination.page <= 1 || loading}
                onClick={() => fetchContactReports(1)}
              >
                &laquo;
              </button>
              <button
                type="button"
                className="btn btn-sm border-0 bg-transparent text-muted"
                disabled={pagination.page <= 1 || loading}
                onClick={() => fetchContactReports(pagination.page - 1)}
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
                {pagination.page}
              </span>
              <button
                type="button"
                className="btn btn-sm border-0 bg-transparent text-muted"
                disabled={pagination.page >= pagination.totalPages || loading}
                onClick={() => fetchContactReports(pagination.page + 1)}
              >
                &rsaquo;
              </button>
              <button
                type="button"
                className="btn btn-sm border-0 bg-transparent text-muted"
                disabled={pagination.page >= pagination.totalPages || loading}
                onClick={() => fetchContactReports(pagination.totalPages)}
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
