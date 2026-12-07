import React, { useState, useEffect } from 'react';
import api from '../services/api';
import '../styles/exportContacts.css';

export default function ExportContacts() {
  const [groups, setGroups] = useState([]);
  const [tags, setTags] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState('all');
  const [selectedTag, setSelectedTag] = useState('all');

  const [matchingCount, setMatchingCount] = useState(0);
  const [loadingCount, setLoadingCount] = useState(true);

  const [stats, setStats] = useState({
    totalContacts: 0,
    optedInContacts: 0,
    groupsCount: 0,
    tagsCount: 0
  });

  const [exporting, setExporting] = useState(false);
  const [exportingFormat, setExportingFormat] = useState(null); // 'csv' or 'excel'
  const [toastMsg, setToastMsg] = useState(null);

  const showToast = (type, text) => {
    setToastMsg({ type, text });
    setTimeout(() => {
      setToastMsg(null);
    }, 4000);
  };

  // Initial load: groups, tags, and stats
  useEffect(() => {
    loadFilterOptions();
    loadOverallStats();
  }, []);

  // Update matching count when filters change
  useEffect(() => {
    loadMatchingCount();
  }, [selectedGroup, selectedTag]);

  const loadFilterOptions = async () => {
    try {
      const [groupsRes, tagsRes] = await Promise.allSettled([
        api.get('/contact-groups'),
        api.get('/contacts/tags')
      ]);

      if (groupsRes.status === 'fulfilled' && groupsRes.value.data?.success) {
        setGroups(groupsRes.value.data.data || []);
      }
      if (tagsRes.status === 'fulfilled' && tagsRes.value.data?.success) {
        setTags(tagsRes.value.data.data || []);
      }
    } catch (err) {
      console.error('[ExportContacts] Failed to load filter options:', err);
    }
  };

  const loadOverallStats = async () => {
    try {
      const res = await api.get('/contacts', { params: { limit: 1 } });
      if (res.data?.success) {
        setStats({
          totalContacts: res.data.pagination?.total || 0,
          optedInContacts: res.data.stats?.optedIn || 0,
          groupsCount: groups.length,
          tagsCount: tags.length
        });
      }
    } catch (_) {}
  };

  const loadMatchingCount = async () => {
    try {
      setLoadingCount(true);
      const params = {};
      if (selectedGroup && selectedGroup !== 'all') params.groupId = selectedGroup;
      if (selectedTag && selectedTag !== 'all') params.tagId = selectedTag;

      const res = await api.get('/contacts/export/count', { params });
      if (res.data?.success) {
        setMatchingCount(res.data.count);
      }
    } catch (err) {
      console.error('[ExportContacts] Error counting contacts:', err);
    } finally {
      setLoadingCount(false);
    }
  };

  const refreshAll = () => {
    loadFilterOptions();
    loadOverallStats();
    loadMatchingCount();
    showToast('success', 'Filters and stats refreshed.');
  };

  const handleExport = async (format = 'csv') => {
    try {
      setExporting(true);
      setExportingFormat(format);

      const params = { format };
      if (selectedGroup && selectedGroup !== 'all') params.groupId = selectedGroup;
      if (selectedTag && selectedTag !== 'all') params.tagId = selectedTag;

      const res = await api.get('/contacts/export', {
        params,
        responseType: 'blob'
      });

      const isExcel = format === 'excel';
      const mimeType = isExcel
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv;charset=utf-8;';

      const blob = new Blob([res.data], { type: mimeType });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;

      const dateStr = new Date().toISOString().slice(0, 10);
      link.setAttribute('download', `contacts_export_${dateStr}.${isExcel ? 'xlsx' : 'csv'}`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);

      showToast('success', `Successfully exported ${matchingCount} contacts as ${isExcel ? 'Excel (.xlsx)' : 'CSV'}.`);
    } catch (err) {
      console.error('[ExportContacts] Export failed:', err);
      showToast('danger', 'Failed to export contacts. Please try again or verify filters.');
    } finally {
      setExporting(false);
      setExportingFormat(null);
    }
  };

  return (
    <div className="container-fluid py-2">
      {/* Toast Alert */}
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

      {/* 2-Column Layout matching reference design */}
      <div className="row g-4 align-items-start">
        {/* Left Column: Export Contacts Card */}
        <div className="col-12 col-lg-8">
          <div className="bg-white rounded-4 border p-4 shadow-sm">
            <div className="d-flex align-items-center justify-content-between gap-3 mb-3">
              <h2 className="fw-bold text-dark mb-0" style={{ fontSize: '18.5px' }}>
                Export Contacts
              </h2>
              <span className="text-muted small">
                {loadingCount ? 'Calculating...' : `${matchingCount} contact${matchingCount === 1 ? '' : 's'} matching`}
              </span>
            </div>

            <div className="row g-3 mb-4">
              <div className="col-12 col-md-6">
                <label className="form-label text-dark fw-semibold mb-1" style={{ fontSize: '13.5px' }}>
                  Group (optional)
                </label>
                <select
                  className="form-select"
                  style={{ borderRadius: '8px', fontSize: '13.5px', height: '40px' }}
                  value={selectedGroup}
                  onChange={(e) => setSelectedGroup(e.target.value)}
                >
                  <option value="all">All Groups</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} {g.member_count !== undefined ? `(${g.member_count})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-12 col-md-6">
                <label className="form-label text-dark fw-semibold mb-1" style={{ fontSize: '13.5px' }}>
                  Tag (optional)
                </label>
                <select
                  className="form-select"
                  style={{ borderRadius: '8px', fontSize: '13.5px', height: '40px' }}
                  value={selectedTag}
                  onChange={(e) => setSelectedTag(e.target.value)}
                >
                  <option value="all">All Tags</option>
                  {tags.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Action Buttons: Export CSV (green) + Export Excel (existing action preserved) */}
            <div className="d-flex flex-wrap align-items-center gap-3">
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
                disabled={exporting || matchingCount === 0}
                onClick={() => handleExport('csv')}
              >
                {exportingFormat === 'csv' ? (
                  <span className="spinner-border spinner-border-sm" role="status"></span>
                ) : (
                  <i className="bi bi-download"></i>
                )}
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                className="btn fw-semibold d-inline-flex align-items-center gap-2 px-3 py-2"
                style={{
                  backgroundColor: '#ffffff',
                  color: '#16a34a',
                  border: '1px solid #86efac',
                  borderRadius: '8px',
                  fontSize: '13.5px'
                }}
                disabled={exporting || matchingCount === 0}
                onClick={() => handleExport('excel')}
              >
                {exportingFormat === 'excel' ? (
                  <span className="spinner-border spinner-border-sm" role="status"></span>
                ) : (
                  <i className="bi bi-file-earmark-excel"></i>
                )}
                <span>Export Excel</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: About this export */}
        <div className="col-12 col-lg-4">
          <div className="bg-white rounded-4 border p-4 shadow-sm">
            <h3 className="fw-bold text-dark d-flex align-items-center gap-2 mb-3" style={{ fontSize: '16px' }}>
              <i className="bi bi-info-circle text-success"></i>
              <span>About this export</span>
            </h3>

            <p className="text-muted mb-3" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
              Downloads your contacts as a CSV file. Leave both filters on &ldquo;All&rdquo; to export everything, or narrow the file down to a single group, a single tag, or both at once.
            </p>

            <div className="mb-3">
              <div className="fw-bold text-dark mb-1" style={{ fontSize: '13.5px' }}>
                What&apos;s in the file
              </div>
              <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                Four columns &mdash; Name, Phone, Group and Tags &mdash; sorted by name. A contact with several tags gets them all in one cell, separated by semicolons.
              </p>
            </div>

            <div className="mb-3">
              <div className="fw-bold text-dark mb-1" style={{ fontSize: '13.5px' }}>
                Opted-out contacts are included
              </div>
              <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                This is a record of every contact matching your filters, including people who have opted out. It is not a ready-to-send list &mdash; check consent before messaging anyone from it.
              </p>
            </div>

            <div className="mb-3">
              <div className="fw-bold text-dark mb-1" style={{ fontSize: '13.5px' }}>
                It does not round-trip
              </div>
              <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                Import CSV only reads the name and phone columns, so re-importing this file recreates the contacts but not their group or tag assignments. Reassign those after importing.
              </p>
            </div>

            <div className="mb-3">
              <div className="fw-bold text-dark mb-1" style={{ fontSize: '13.5px' }}>
                You only export what you can see
              </div>
              <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                Admins export the whole company. Team leads and members export their own team&apos;s contacts only. Every export is written to the audit log.
              </p>
            </div>

            <div
              className="p-3 rounded-2 text-secondary"
              style={{
                backgroundColor: '#f8fafc',
                borderLeft: '3px solid #22c55e',
                fontSize: '12.5px',
                lineHeight: 1.5
              }}
            >
              Exports open cleanly in Excel, Numbers and Google Sheets. Keep the file somewhere safe &mdash; it contains your customers&rsquo; phone numbers.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
