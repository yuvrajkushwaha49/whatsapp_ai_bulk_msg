import React, { useState, useEffect } from 'react';
import { useOutletContext, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import api from '../../services/api';
import AiwavoHeader from '../../components/AiwavoHeader';
import { COUNTRY_OPTIONS, INDIAN_STATES, resolveCompanyLogoUrl } from './companyConstants';
import '../../styles/adminDashboard.css';

const INITIAL_FORM_STATE = {
  businessName: '',
  companyEmail: '',
  phone: '',
  gstNumber: '',
  website: '',
  logoUrl: '',
  address: '',
  country: 'India',
  state: '',
  city: '',
  postalCode: '',
  description: '',
  timezone: 'Asia/Kolkata',
  status: 'active',
  name: '',
  ownerEmail: '',
  password: ''
};

function formatRelativeActivity(dateInput) {
  if (!dateInput) return '—';
  const diffMs = Math.max(0, Date.now() - new Date(dateInput).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min${mins > 1 ? 's' : ''} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days > 1 ? 's' : ''} ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month${months > 1 ? 's' : ''} ago`;
  const years = Math.floor(months / 12);
  return `${years} year${years > 1 ? 's' : ''} ago`;
}

function isRecentlyActive(biz) {
  if (biz.status !== 'active') return false;
  const ref = biz.last_activity_at || biz.updated_at || biz.created_at;
  if (!ref) return false;
  const diffDays = (Date.now() - new Date(ref).getTime()) / (1000 * 60 * 60 * 24);
  return diffDays <= 14;
}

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

export default function AdminTenants() {
  const { onToggleSidebar } = useOutletContext() || {};
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [verificationFilter, setVerificationFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Add / Edit Company Modal State
  const [modalMode, setModalMode] = useState(null); // null | 'add' | 'edit'
  const [editingBizId, setEditingBizId] = useState(null);
  const [companyForm, setCompanyForm] = useState(INITIAL_FORM_STATE);
  const [sameAsCompanyEmail, setSameAsCompanyEmail] = useState(true);
  const [modalError, setModalError] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingCompany, setSavingCompany] = useState(false);

  const fetchTenants = async () => {
    try {
      setLoading(true);
      const res = await api.get('/admin/businesses');
      if (res.data?.success) {
        setBusinesses(res.data.data || []);
      }
    } catch (err) {
      console.error('Failed to load companies', err);
      setFeedback({ type: 'danger', text: 'Failed to load company list' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTenants();
    if (location.state?.feedback?.text) {
      setFeedback(location.state.feedback);
      window.history.replaceState({}, document.title);
    }
  }, []);

  useEffect(() => {
    if (searchParams.get('action') === 'add') {
      navigate('/admin/companies/add', { replace: true });
    }
  }, [searchParams, navigate]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, verificationFilter, pageSize]);

  const openAddModal = () => {
    setModalMode('add');
    setEditingBizId(null);
    setCompanyForm(INITIAL_FORM_STATE);
    setSameAsCompanyEmail(true);
    setModalError('');
  };

  const openEditModal = (biz) => {
    setModalMode('edit');
    setEditingBizId(biz.id);
    setCompanyForm({
      ...INITIAL_FORM_STATE,
      businessName: biz.name || '',
      companyEmail: biz.email || biz.owner_email || '',
      phone: biz.phone || '',
      gstNumber: biz.gst_number || '',
      website: biz.website || '',
      logoUrl: biz.logo_url || '',
      address: biz.address || '',
      country: biz.country || 'India',
      state: biz.state || '',
      city: biz.city || '',
      postalCode: biz.postal_code || '',
      description: biz.description || '',
      timezone: biz.timezone || 'Asia/Kolkata',
      status: biz.status || 'active'
    });
    setModalError('');
  };

  const handleCloseModal = () => {
    if (savingCompany || uploadingLogo) return;
    setModalMode(null);
    setEditingBizId(null);
    setModalError('');
    if (searchParams.get('action') === 'add') {
      setSearchParams({});
    }
  };

  const handleToggleStatus = async (bizId, currentStatus) => {
    const newStatus = currentStatus === 'active' ? 'suspended' : 'active';
    if (!window.confirm(`Are you sure you want to change company status to "${newStatus}"?`)) return;

    try {
      await api.patch(`/admin/businesses/${bizId}/status`, { status: newStatus });
      setFeedback({ type: 'success', text: `Company status updated to ${newStatus}` });
      await fetchTenants();
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Failed to update company status' });
    }
  };

  const handleDeleteCompany = async (biz) => {
    if (!window.confirm(`Are you sure you want to permanently delete "${biz.name}" and all its associated tenant users?`)) {
      return;
    }

    try {
      await api.delete(`/admin/businesses/${biz.id}`);
      setFeedback({ type: 'success', text: `Company "${biz.name}" deleted successfully.` });
      await fetchTenants();
    } catch (err) {
      setFeedback({
        type: 'danger',
        text: err.response?.data?.message || 'Failed to delete company'
      });
    }
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('logo', file);

    setUploadingLogo(true);
    setModalError('');
    try {
      const res = await api.post('/admin/upload-logo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (res.data?.success && res.data?.data?.url) {
        setCompanyForm(prev => ({ ...prev, logoUrl: res.data.data.url }));
      }
    } catch (err) {
      setModalError(err.response?.data?.message || 'Failed to upload company logo. Supported: PNG, JPG, WEBP, SVG.');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleSaveCompany = async (e) => {
    e.preventDefault();
    setModalError('');

    const isAdd = modalMode === 'add';
    const effectiveOwnerEmail = sameAsCompanyEmail
      ? companyForm.companyEmail
      : companyForm.ownerEmail;

    if (
      !companyForm.businessName.trim() ||
      !companyForm.companyEmail.trim() ||
      !companyForm.phone.trim() ||
      !companyForm.gstNumber.trim() ||
      !companyForm.logoUrl.trim() ||
      !companyForm.address.trim() ||
      !companyForm.country.trim() ||
      !companyForm.state.trim() ||
      !companyForm.city.trim() ||
      !companyForm.postalCode.trim()
    ) {
      setModalError('Please fill in all required (*) Company fields including Company Logo.');
      return;
    }

    if (isAdd && (!companyForm.name.trim() || !effectiveOwnerEmail.trim() || !companyForm.password.trim())) {
      setModalError('Please fill in Owner Full Name, Owner Login Email, and Initial Password.');
      return;
    }

    setSavingCompany(true);
    setFeedback({ type: '', text: '' });
    try {
      const commonPayload = {
        companyName: companyForm.businessName.trim(),
        businessName: companyForm.businessName.trim(),
        name: isAdd ? companyForm.name.trim() : companyForm.businessName.trim(),
        companyEmail: companyForm.companyEmail.trim(),
        email: companyForm.companyEmail.trim(),
        phone: companyForm.phone.trim(),
        gstNumber: companyForm.gstNumber.trim().toUpperCase(),
        gst_number: companyForm.gstNumber.trim().toUpperCase(),
        website: companyForm.website.trim(),
        logoUrl: companyForm.logoUrl.trim(),
        logo_url: companyForm.logoUrl.trim(),
        address: companyForm.address.trim(),
        country: companyForm.country.trim(),
        state: companyForm.state.trim(),
        city: companyForm.city.trim(),
        postalCode: companyForm.postalCode.trim(),
        postal_code: companyForm.postalCode.trim(),
        description: companyForm.description.trim(),
        timezone: companyForm.timezone,
        status: companyForm.status
      };

      if (isAdd) {
        const res = await api.post('/admin/businesses', {
          ...commonPayload,
          ownerName: companyForm.name.trim(),
          ownerEmail: effectiveOwnerEmail.trim(),
          password: companyForm.password
        });
        if (res.data?.success) {
          setFeedback({
            type: 'success',
            text: `🎉 Company "${commonPayload.companyName}" created! Owner Login: ${effectiveOwnerEmail.trim()}`
          });
          setModalMode(null);
          await fetchTenants();
        }
      } else {
        const res = await api.patch(`/admin/businesses/${editingBizId}`, commonPayload);
        if (res.data?.success) {
          setFeedback({
            type: 'success',
            text: `Company "${commonPayload.companyName}" updated successfully.`
          });
          setModalMode(null);
          await fetchTenants();
        }
      }
    } catch (err) {
      setModalError(err.response?.data?.message || 'Failed to save company details.');
    } finally {
      setSavingCompany(false);
    }
  };

  // Filtered list
  const filteredBusinesses = businesses.filter(b => {
    const q = search.toLowerCase().trim();
    const matchesSearch = !q || (
      (b.name && b.name.toLowerCase().includes(q)) ||
      (b.email && b.email.toLowerCase().includes(q)) ||
      (b.owner_email && b.owner_email.toLowerCase().includes(q)) ||
      (b.phone && b.phone.toLowerCase().includes(q)) ||
      (b.gst_number && b.gst_number.toLowerCase().includes(q)) ||
      (b.website && b.website.toLowerCase().includes(q)) ||
      (b.city && b.city.toLowerCase().includes(q))
    );

    const matchesStatus = statusFilter === 'ALL' || (b.status || '').toLowerCase() === statusFilter;

    const isVerified = b.email_verified !== 0 && b.email_verified !== false;
    const matchesVerification =
      verificationFilter === 'ALL' ||
      (verificationFilter === 'verified' && isVerified) ||
      (verificationFilter === 'unverified' && !isVerified);

    return matchesSearch && matchesStatus && matchesVerification;
  });

  // Pagination calculations
  const totalItems = filteredBusinesses.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const paginatedBusinesses = filteredBusinesses.slice(startIndex, endIndex);

  const visiblePageNumbers = () => {
    const pages = [];
    const maxButtons = 5;
    let start = Math.max(1, safePage - 2);
    let end = Math.min(totalPages, start + maxButtons - 1);
    if (end - start < maxButtons - 1) {
      start = Math.max(1, end - maxButtons + 1);
    }
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  };

  return (
    <div>
      <AiwavoHeader
        title="All Company"
        subtitle="Master Company Directory, Business Profiles, Verification & Account Control"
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
          {/* Card Header */}
          <div className="company-dir-top">
            <div>
              <h5 className="company-dir-heading">Companies ({totalItems})</h5>
            </div>
            <div className="d-flex align-items-center gap-2">
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                onClick={fetchTenants}
                title="Refresh Companies"
              >
                <i className="bi bi-arrow-clockwise"></i>
              </button>
              <button
                type="button"
                className="company-btn-add"
                onClick={() => navigate('/admin/companies/add')}
              >
                <i className="bi bi-plus-lg"></i>
                <span>Add Company</span>
              </button>
            </div>
          </div>

          {/* Search & Filter Row */}
          <div className="company-filter-row">
            <div className="company-search-wrap">
              <i className="bi bi-search"></i>
              <input
                id="company-search-input"
                name="companySearch"
                type="text"
                aria-label="Search companies by name or email"
                className="company-search-input"
                placeholder="Search by name or email"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              id="company-status-filter"
              name="statusFilter"
              aria-label="Filter companies by status"
              className="form-select company-filter-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="pending">Pending</option>
            </select>

            <select
              id="company-verification-filter"
              name="verificationFilter"
              aria-label="Filter companies by email verification"
              className="form-select company-filter-select"
              value={verificationFilter}
              onChange={(e) => setVerificationFilter(e.target.value)}
            >
              <option value="ALL">All Verification</option>
              <option value="verified">Verified</option>
              <option value="unverified">Pending</option>
            </select>
          </div>

          {/* Companies Table */}
          <div className="table-responsive">
            <table className="table company-table align-middle">
              <thead>
                <tr>
                  <th style={{ width: '64px' }}>Logo</th>
                  <th>Company Name</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>GST Number</th>
                  <th>Website</th>
                  <th>Email Verification</th>
                  <th>Status</th>
                  <th>Last Activity</th>
                  <th>Created</th>
                  <th className="text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="11" className="text-center py-5">
                      <div className="spinner-border text-success" role="status"></div>
                    </td>
                  </tr>
                ) : paginatedBusinesses.length === 0 ? (
                  <tr>
                    <td colSpan="11" className="text-center py-5 text-muted">
                      No companies found matching your filters.
                    </td>
                  </tr>
                ) : (
                  paginatedBusinesses.map(b => {
                    const emailDisplay = b.email || b.owner_email || '—';
                    const isVerified = b.email_verified !== 0 && b.email_verified !== false;
                    const activityActive = isRecentlyActive(b);
                    const lastActDate = b.last_activity_at || b.updated_at || b.created_at;
                    const statusLower = (b.status || 'active').toLowerCase();
                    const statusLabel = statusLower.charAt(0).toUpperCase() + statusLower.slice(1);
                    const statusColor = statusLower === 'active' ? 'green' : statusLower === 'pending' ? 'amber' : 'red';
                    const websiteHref = b.website
                      ? (/^https?:\/\//i.test(b.website) ? b.website : `https://${b.website}`)
                      : '';

                    return (
                      <tr key={b.id}>
                        <td>
                          {b.logo_url ? (
                            <img
                              src={resolveCompanyLogoUrl(b.logo_url)}
                              alt={b.name}
                              className="company-logo-thumb"
                            />
                          ) : (
                            <div className="company-logo-fallback">
                              {(b.name || 'C').charAt(0).toUpperCase()}
                            </div>
                          )}
                        </td>

                        <td>
                          <span
                            className="company-name-link"
                            role="button"
                            onClick={() => navigate(`/admin/businesses/${b.id}`)}
                            title="View Company Details"
                          >
                            {b.name}
                          </span>
                        </td>

                        <td>{emailDisplay}</td>

                        <td className="text-nowrap">{b.phone || '—'}</td>

                        <td className="font-monospace text-nowrap">{b.gst_number || '—'}</td>

                        <td>
                          {websiteHref ? (
                            <a
                              href={websiteHref}
                              target="_blank"
                              rel="noreferrer"
                              className="company-website-link"
                              title={b.website}
                            >
                              {b.website}
                            </a>
                          ) : '—'}
                        </td>

                        <td>
                          <span className={`company-pill ${isVerified ? 'green' : 'amber'}`}>
                            {isVerified ? 'Verified' : 'Pending'}
                          </span>
                        </td>

                        <td>
                          <span className={`company-pill ${statusColor}`}>
                            {statusLabel}
                          </span>
                        </td>

                        <td>
                          <div>
                            <span className={`company-pill ${activityActive ? 'green' : 'red'}`}>
                              {activityActive ? 'Active' : 'Inactive'}
                            </span>
                            <div className="company-activity-time">
                              {formatRelativeActivity(lastActDate)}
                            </div>
                          </div>
                        </td>

                        <td>
                          <div className="company-created-cell">
                            {formatCreatedDate(b.created_at)}
                          </div>
                        </td>

                        <td className="text-center">
                          <div className="company-actions-wrap">
                            <button
                              type="button"
                              className="company-action-icon-btn view"
                              onClick={() => navigate(`/admin/businesses/${b.id}`)}
                              title="View Company"
                            >
                              <i className="bi bi-eye"></i>
                            </button>
                            <button
                              type="button"
                              className="company-action-icon-btn edit"
                              onClick={() => openEditModal(b)}
                              title="Edit Company"
                            >
                              <i className="bi bi-pencil"></i>
                            </button>
                            <button
                              type="button"
                              className={`company-action-icon-btn ${statusLower === 'active' ? 'pause' : 'play'}`}
                              onClick={() => handleToggleStatus(b.id, b.status)}
                              title={statusLower === 'active' ? 'Suspend Company' : 'Activate Company'}
                            >
                              <i className={`bi ${statusLower === 'active' ? 'bi-pause' : 'bi-play-fill'}`}></i>
                            </button>
                            <button
                              type="button"
                              className="company-action-icon-btn delete"
                              onClick={() => handleDeleteCompany(b)}
                              title="Delete Company"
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

          {/* Pagination Footer */}
          <div className="company-pagination-bar">
            <div className="d-flex align-items-center gap-3 flex-wrap">
              <span>
                {totalItems === 0
                  ? 'Showing 0 companies'
                  : `Showing ${startIndex + 1} to ${endIndex} of ${totalItems} companies`}
              </span>
              <div className="d-flex align-items-center gap-2">
                <label htmlFor="company-rows-select" className="mb-0">Rows:</label>
                <select
                  id="company-rows-select"
                  name="pageSize"
                  className="form-select form-select-sm"
                  style={{ width: '74px' }}
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>

            <div className="d-flex align-items-center gap-1">
              <button
                type="button"
                className="company-page-btn"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              >
                <i className="bi bi-chevron-left"></i>
              </button>

              {visiblePageNumbers().map(pageNum => (
                <button
                  key={pageNum}
                  type="button"
                  className={`company-page-btn ${safePage === pageNum ? 'active' : ''}`}
                  onClick={() => setCurrentPage(pageNum)}
                >
                  {pageNum}
                </button>
              ))}

              <button
                type="button"
                className="company-page-btn"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              >
                <i className="bi bi-chevron-right"></i>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modal: Add / Edit Company */}
      {modalMode && (
        <div className="modal show d-block admin-modal-backdrop-show" tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg">
            <div className="modal-content shadow-lg border-0 rounded-4 overflow-hidden">
              <div className="modal-header text-white py-3 px-4" style={{ background: '#10b981' }}>
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-buildings-fill fs-5"></i>
                  <div>
                    <h5 className="modal-title fw-bold mb-0">
                      {modalMode === 'add' ? 'Add Company' : `Edit Company: ${companyForm.businessName}`}
                    </h5>
                    <small className="text-white-50">
                      {modalMode === 'add'
                        ? 'Register a new company profile, GST/location details, and primary owner account'
                        : 'Update company profile, GST, logo, contact and address details'}
                    </small>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  disabled={savingCompany}
                  onClick={handleCloseModal}
                ></button>
              </div>

              <form onSubmit={handleSaveCompany} className="d-flex flex-column overflow-hidden">
                <div className="modal-body p-4" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
                  {modalError && (
                    <div className="alert alert-danger py-2 px-3 small mb-3">
                      <i className="bi bi-exclamation-triangle-fill me-2"></i>
                      {modalError}
                    </div>
                  )}

                  <div className="row g-3">
                    <div className="col-12">
                      <div className="d-flex align-items-center gap-2 text-success fw-bold pb-2 border-bottom">
                        <i className="bi bi-building"></i>
                        <span>Company Details</span>
                      </div>
                    </div>

                    {/* Company Logo * */}
                    <div className="col-12">
                      <label className="form-label fw-semibold small text-muted">
                        Company Logo <span className="text-danger">*</span>
                      </label>
                      <div className="d-flex align-items-center gap-3 p-3 bg-light rounded-3 border">
                        <div
                          className="d-flex align-items-center justify-content-center bg-white border rounded-3 overflow-hidden"
                          style={{ width: '64px', height: '64px', flexShrink: 0 }}
                        >
                          {companyForm.logoUrl ? (
                            <img
                              src={resolveCompanyLogoUrl(companyForm.logoUrl)}
                              alt="Company Logo Preview"
                              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            />
                          ) : (
                            <i className="bi bi-image text-muted fs-4"></i>
                          )}
                        </div>
                        <div className="flex-grow-1">
                          <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                            <label className={`btn btn-sm btn-outline-success mb-0 ${uploadingLogo ? 'disabled' : ''}`}>
                              {uploadingLogo ? (
                                <>
                                  <span className="spinner-border spinner-border-sm me-1"></span>
                                  Uploading...
                                </>
                              ) : (
                                <>
                                  <i className="bi bi-upload me-1"></i>
                                  {companyForm.logoUrl ? 'Change Logo' : 'Upload Logo'}
                                </>
                              )}
                              <input
                                type="file"
                                accept=".png,.jpg,.jpeg,.webp,.svg"
                                className="d-none"
                                disabled={savingCompany || uploadingLogo}
                                onChange={handleLogoUpload}
                              />
                            </label>
                            {companyForm.logoUrl && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                disabled={savingCompany}
                                onClick={() => setCompanyForm(prev => ({ ...prev, logoUrl: '' }))}
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <small className="text-muted d-block">
                            PNG, JPG, WEBP or SVG (max 5MB). Or paste logo URL below:
                          </small>
                          <input
                            type="text"
                            className="form-control form-control-sm mt-1"
                            placeholder="Uploaded path or https://example.com/logo.png"
                            value={companyForm.logoUrl}
                            onChange={(e) => setCompanyForm({ ...companyForm, logoUrl: e.target.value })}
                            required
                            disabled={savingCompany}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="col-md-6">
                      <label className="form-label fw-semibold small text-muted">
                        Company Name <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. Arlak Biotech"
                        value={companyForm.businessName}
                        onChange={(e) => setCompanyForm({ ...companyForm, businessName: e.target.value })}
                        required
                        disabled={savingCompany}
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label fw-semibold small text-muted">
                        Email <span className="text-danger">*</span>
                      </label>
                      <input
                        type="email"
                        className="form-control"
                        placeholder="e.g. arlak.bdm@gmail.com"
                        value={companyForm.companyEmail}
                        onChange={(e) => setCompanyForm({ ...companyForm, companyEmail: e.target.value })}
                        required
                        disabled={savingCompany}
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label fw-semibold small text-muted">
                        Phone <span className="text-danger">*</span>
                      </label>
                      <input
                        type="tel"
                        className="form-control"
                        placeholder="e.g. 9316363636"
                        value={companyForm.phone}
                        onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })}
                        required
                        disabled={savingCompany}
                      />
                    </div>

                    <div className="col-md-6">
                      <label htmlFor="company-gst-input" className="form-label fw-semibold small text-muted">
                        GST Number <span className="text-danger">*</span>
                      </label>
                      <input
                        id="company-gst-input"
                        name="gstNumber"
                        type="text"
                        className="form-control font-monospace company-gst-input"
                        placeholder="e.g. 03AAGCA5095C1Z1"
                        value={companyForm.gstNumber}
                        onChange={(e) => setCompanyForm({ ...companyForm, gstNumber: e.target.value })}
                        required
                        disabled={savingCompany}
                      />
                    </div>

                    <div className="col-md-7">
                      <label className="form-label fw-semibold small text-muted">Website</label>
                      <input
                        type="url"
                        className="form-control"
                        placeholder="https://www.company.com/"
                        value={companyForm.website}
                        onChange={(e) => setCompanyForm({ ...companyForm, website: e.target.value })}
                        disabled={savingCompany}
                      />
                    </div>

                    <div className="col-md-5">
                      <label className="form-label fw-semibold small text-muted">Timezone</label>
                      <select
                        className="form-select"
                        value={companyForm.timezone}
                        onChange={(e) => setCompanyForm({ ...companyForm, timezone: e.target.value })}
                        disabled={savingCompany}
                      >
                        <option value="Asia/Kolkata">Asia/Kolkata (IST +5:30)</option>
                        <option value="Asia/Dubai">Asia/Dubai (GST +4:00)</option>
                        <option value="Europe/London">Europe/London (GMT/BST)</option>
                        <option value="America/New_York">America/New_York (EST/EDT)</option>
                        <option value="UTC">UTC</option>
                      </select>
                    </div>

                    <div className="col-12">
                      <label className="form-label fw-semibold small text-muted">
                        Address <span className="text-danger">*</span>
                      </label>
                      <textarea
                        className="form-control"
                        rows="2"
                        placeholder="Street address, building, floor, landmark"
                        value={companyForm.address}
                        onChange={(e) => setCompanyForm({ ...companyForm, address: e.target.value })}
                        required
                        disabled={savingCompany}
                      />
                    </div>

                    <div className="col-md-3">
                      <label className="form-label fw-semibold small text-muted">
                        Country <span className="text-danger">*</span>
                      </label>
                      <select
                        className="form-select"
                        value={companyForm.country}
                        onChange={(e) => setCompanyForm({ ...companyForm, country: e.target.value, state: '' })}
                        required
                        disabled={savingCompany}
                      >
                        {COUNTRY_OPTIONS.map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>

                    <div className="col-md-3">
                      <label className="form-label fw-semibold small text-muted">
                        State <span className="text-danger">*</span>
                      </label>
                      {companyForm.country === 'India' ? (
                        <select
                          className="form-select"
                          value={companyForm.state}
                          onChange={(e) => setCompanyForm({ ...companyForm, state: e.target.value })}
                          required
                          disabled={savingCompany}
                        >
                          <option value="">Select State</option>
                          {INDIAN_STATES.map(s => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          className="form-control"
                          placeholder="State / Province"
                          value={companyForm.state}
                          onChange={(e) => setCompanyForm({ ...companyForm, state: e.target.value })}
                          required
                          disabled={savingCompany}
                        />
                      )}
                    </div>

                    <div className="col-md-3">
                      <label className="form-label fw-semibold small text-muted">
                        City <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. Chandigarh"
                        value={companyForm.city}
                        onChange={(e) => setCompanyForm({ ...companyForm, city: e.target.value })}
                        required
                        disabled={savingCompany}
                      />
                    </div>

                    <div className="col-md-3">
                      <label className="form-label fw-semibold small text-muted">
                        Postal Code <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. 160002"
                        value={companyForm.postalCode}
                        onChange={(e) => setCompanyForm({ ...companyForm, postalCode: e.target.value })}
                        required
                        disabled={savingCompany}
                      />
                    </div>

                    <div className="col-12">
                      <label className="form-label fw-semibold small text-muted">Description</label>
                      <textarea
                        className="form-control"
                        rows="2"
                        placeholder="Brief description about the company, industry, or notes..."
                        value={companyForm.description}
                        onChange={(e) => setCompanyForm({ ...companyForm, description: e.target.value })}
                        disabled={savingCompany}
                      />
                    </div>

                    {modalMode === 'edit' ? (
                      <div className="col-md-6">
                        <label className="form-label fw-semibold small text-muted">Company Status</label>
                        <select
                          className="form-select"
                          value={companyForm.status}
                          onChange={(e) => setCompanyForm({ ...companyForm, status: e.target.value })}
                          disabled={savingCompany}
                        >
                          <option value="active">Active</option>
                          <option value="suspended">Suspended</option>
                          <option value="pending">Pending</option>
                        </select>
                      </div>
                    ) : (
                      <>
                        {/* Section 2: Owner Account Details */}
                        <div className="col-12 mt-4">
                          <div className="d-flex align-items-center justify-content-between pb-2 border-bottom">
                            <div className="d-flex align-items-center gap-2 text-success fw-bold">
                              <i className="bi bi-person-badge"></i>
                              <span>Owner Login Credentials</span>
                            </div>
                            <div className="form-check form-switch mb-0">
                              <input
                                className="form-check-input"
                                type="checkbox"
                                id="sameAsCompanyEmailSwitch"
                                checked={sameAsCompanyEmail}
                                onChange={(e) => setSameAsCompanyEmail(e.target.checked)}
                                disabled={savingCompany}
                              />
                              <label className="form-check-label small text-muted" htmlFor="sameAsCompanyEmailSwitch">
                                Owner email same as Company Email
                              </label>
                            </div>
                          </div>
                        </div>

                        <div className="col-md-6">
                          <label className="form-label fw-semibold small text-muted">
                            Owner Full Name <span className="text-danger">*</span>
                          </label>
                          <input
                            type="text"
                            className="form-control"
                            placeholder="e.g. Rahul Sharma"
                            value={companyForm.name}
                            onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
                            required
                            disabled={savingCompany}
                          />
                        </div>

                        <div className="col-md-6">
                          <label className="form-label fw-semibold small text-muted">
                            Owner Login Email <span className="text-danger">*</span>
                          </label>
                          <input
                            type="email"
                            className="form-control"
                            placeholder="e.g. rahul@company.com"
                            value={sameAsCompanyEmail ? companyForm.companyEmail : companyForm.ownerEmail}
                            onChange={(e) => setCompanyForm({ ...companyForm, ownerEmail: e.target.value })}
                            required
                            disabled={savingCompany || sameAsCompanyEmail}
                          />
                        </div>

                        <div className="col-12">
                          <label className="form-label fw-semibold small text-muted">
                            Initial Login Password <span className="text-danger">*</span>
                          </label>
                          <div className="input-group">
                            <input
                              type="text"
                              className="form-control font-monospace"
                              placeholder="Set password (e.g. Rahul@12345)"
                              value={companyForm.password}
                              onChange={(e) => setCompanyForm({ ...companyForm, password: e.target.value })}
                              required
                              disabled={savingCompany}
                            />
                            <button
                              type="button"
                              className="btn btn-outline-secondary btn-sm"
                              disabled={savingCompany}
                              onClick={() => {
                                const gen = 'Pass@' + Math.random().toString(36).slice(-6) + '!';
                                setCompanyForm({ ...companyForm, password: gen });
                              }}
                            >
                              Generate Random
                            </button>
                          </div>
                          <small className="text-muted">Share these login credentials with the company owner.</small>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="modal-footer bg-light py-3 px-4 d-flex justify-content-between">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm px-4"
                    disabled={savingCompany}
                    onClick={handleCloseModal}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="company-btn-add"
                    disabled={savingCompany || uploadingLogo}
                  >
                    {savingCompany ? (
                      <>
                        <span className="spinner-border spinner-border-sm" role="status"></span>
                        <span>{modalMode === 'add' ? 'Creating Company...' : 'Saving Changes...'}</span>
                      </>
                    ) : (
                      <>
                        <i className="bi bi-check-circle-fill"></i>
                        <span>{modalMode === 'add' ? 'Add Company' : 'Save Changes'}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
