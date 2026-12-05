import React, { useState, useEffect } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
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
  name: '',
  ownerEmail: '',
  password: ''
};

export default function AdminTenants() {
  const { onToggleSidebar } = useOutletContext() || {};
  const navigate = useNavigate();

  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Create Company & Owner modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newBusinessForm, setNewBusinessForm] = useState(INITIAL_FORM_STATE);
  const [sameAsCompanyEmail, setSameAsCompanyEmail] = useState(true);
  const [modalError, setModalError] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [creating, setCreating] = useState(false);

  const fetchTenants = async () => {
    try {
      setLoading(true);
      const res = await api.get('/admin/businesses');
      if (res.data?.success) {
        setBusinesses(res.data.data);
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
  }, []);

  const handleToggleStatus = async (bizId, currentStatus) => {
    const newStatus = currentStatus === 'active' ? 'suspended' : 'active';
    if (!window.confirm(`Are you sure you want to change company status to "${newStatus}"?`)) return;

    try {
      await api.patch(`/admin/businesses/${bizId}/status`, { status: newStatus });
      setFeedback({ type: 'success', text: `Company status updated to ${newStatus}` });
      fetchTenants();
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Failed to update company status' });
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
        setNewBusinessForm(prev => ({ ...prev, logoUrl: res.data.data.url }));
      }
    } catch (err) {
      setModalError(err.response?.data?.message || 'Failed to upload company logo. Supported: PNG, JPG, WEBP, SVG.');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleCloseAddModal = () => {
    if (creating || uploadingLogo) return;
    setShowAddModal(false);
    setModalError('');
  };

  const handleCreateBusiness = async (e) => {
    e.preventDefault();
    setModalError('');

    const effectiveOwnerEmail = sameAsCompanyEmail
      ? newBusinessForm.companyEmail
      : newBusinessForm.ownerEmail;

    if (
      !newBusinessForm.businessName.trim() ||
      !newBusinessForm.companyEmail.trim() ||
      !newBusinessForm.phone.trim() ||
      !newBusinessForm.gstNumber.trim() ||
      !newBusinessForm.logoUrl.trim() ||
      !newBusinessForm.address.trim() ||
      !newBusinessForm.country.trim() ||
      !newBusinessForm.state.trim() ||
      !newBusinessForm.city.trim() ||
      !newBusinessForm.postalCode.trim() ||
      !newBusinessForm.name.trim() ||
      !effectiveOwnerEmail.trim() ||
      !newBusinessForm.password.trim()
    ) {
      setModalError('Please fill in all required (*) fields including Company Logo.');
      return;
    }

    setCreating(true);
    setFeedback({ type: '', text: '' });
    try {
      const payload = {
        companyName: newBusinessForm.businessName.trim(),
        businessName: newBusinessForm.businessName.trim(),
        companyEmail: newBusinessForm.companyEmail.trim(),
        email: newBusinessForm.companyEmail.trim(),
        phone: newBusinessForm.phone.trim(),
        gstNumber: newBusinessForm.gstNumber.trim().toUpperCase(),
        website: newBusinessForm.website.trim(),
        logoUrl: newBusinessForm.logoUrl.trim(),
        address: newBusinessForm.address.trim(),
        country: newBusinessForm.country.trim(),
        state: newBusinessForm.state.trim(),
        city: newBusinessForm.city.trim(),
        postalCode: newBusinessForm.postalCode.trim(),
        description: newBusinessForm.description.trim(),
        timezone: newBusinessForm.timezone,
        name: newBusinessForm.name.trim(),
        ownerEmail: effectiveOwnerEmail.trim(),
        password: newBusinessForm.password
      };

      const res = await api.post('/admin/businesses', payload);
      if (res.data?.success) {
        setFeedback({
          type: 'success',
          text: `🎉 Company "${payload.companyName}" created! Owner Login: ${payload.ownerEmail}`
        });
        setShowAddModal(false);
        setNewBusinessForm(INITIAL_FORM_STATE);
        setSameAsCompanyEmail(true);
        await fetchTenants();
      }
    } catch (err) {
      setModalError(err.response?.data?.message || 'Failed to create company and owner account.');
    } finally {
      setCreating(false);
    }
  };

  const filteredBusinesses = businesses.filter(b => {
    const q = search.toLowerCase();
    return (
      (b.name && b.name.toLowerCase().includes(q)) ||
      (b.slug && b.slug.toLowerCase().includes(q)) ||
      (b.email && b.email.toLowerCase().includes(q)) ||
      (b.phone && b.phone.toLowerCase().includes(q)) ||
      (b.gst_number && b.gst_number.toLowerCase().includes(q)) ||
      (b.city && b.city.toLowerCase().includes(q)) ||
      (b.owner_name && b.owner_name.toLowerCase().includes(q)) ||
      (b.owner_email && b.owner_email.toLowerCase().includes(q))
    );
  });

  return (
    <div>
      <AiwavoHeader
        title="All Company"
        subtitle="Master Company Directory, Business Profiles, and Account Provisioning"
        onToggleSidebar={onToggleSidebar}
      />

      <div className="p-4">
        {feedback.text && (
          <div className={`alert alert-${feedback.type} alert-dismissible fade show mb-4 shadow-sm`} role="alert">
            {feedback.text}
            <button type="button" className="btn-close" onClick={() => setFeedback({ type: '', text: '' })}></button>
          </div>
        )}

        <div className="cf-card">
          <div className="cf-card-header d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div>
              <h5 className="mb-0 fw-bold">All Company ({businesses.length})</h5>
              <small className="text-muted">Manage all registered companies, GST/location profiles, owners, and access</small>
            </div>
            <div className="d-flex align-items-center gap-2">
              <div className="input-group input-group-sm admin-search-input-box">
                <span className="input-group-text bg-white border-end-0">
                  <i className="bi bi-search text-muted"></i>
                </span>
                <input
                  type="text"
                  className="form-control border-start-0"
                  placeholder="Search companies, GST, city or owners..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <button
                className="btn btn-outline-secondary btn-sm"
                onClick={fetchTenants}
                title="Refresh"
              >
                <i className="bi bi-arrow-clockwise"></i>
              </button>
              <button
                className="btn btn-primary btn-sm d-flex align-items-center gap-2 shadow-xs"
                onClick={() => {
                  setModalError('');
                  setShowAddModal(true);
                }}
              >
                <i className="bi bi-plus-circle-fill"></i>
                <span>Add Company</span>
              </button>
            </div>
          </div>

          <div className="table-responsive">
            <table className="table cf-table align-middle">
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Contact & Location</th>
                  <th>Primary Owner</th>
                  <th>Users</th>
                  <th>Plan</th>
                  <th>Status</th>
                  <th>Joined Date</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="8" className="text-center py-5">
                      <div className="spinner-border text-primary" role="status"></div>
                    </td>
                  </tr>
                ) : filteredBusinesses.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="text-center py-5 text-muted">
                      No companies found matching "{search}"
                    </td>
                  </tr>
                ) : (
                  filteredBusinesses.map(b => (
                    <tr key={b.id}>
                      <td>
                        <div className="d-flex align-items-center gap-2">
                          {b.logo_url ? (
                            <img
                              src={resolveCompanyLogoUrl(b.logo_url)}
                              alt={b.name}
                              style={{
                                width: '38px',
                                height: '38px',
                                borderRadius: '8px',
                                objectFit: 'cover',
                                border: '1px solid #e2e8f0',
                                flexShrink: 0
                              }}
                            />
                          ) : (
                            <div
                              className="d-flex align-items-center justify-content-center bg-light border text-primary fw-bold"
                              style={{ width: '38px', height: '38px', borderRadius: '8px', flexShrink: 0 }}
                            >
                              <i className="bi bi-building"></i>
                            </div>
                          )}
                          <div>
                            <div
                              className="fw-semibold text-dark cursor-pointer text-primary-hover"
                              role="button"
                              onClick={() => navigate(`/admin/businesses/${b.id}`)}
                              title="Click to view company details"
                            >
                              {b.name} <i className="bi bi-arrow-up-right small text-muted"></i>
                            </div>
                            <div className="small text-muted">
                              {b.gst_number ? (
                                <span className="font-monospace">GST: {b.gst_number}</span>
                              ) : (
                                <code>{b.slug}</code>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="small text-dark">{b.email || b.owner_email || '—'}</div>
                        <div className="small text-muted">
                          {b.phone ? `${b.phone}` : 'No phone'}
                          {(b.city || b.state) ? ` • ${[b.city, b.state].filter(Boolean).join(', ')}` : ''}
                        </div>
                      </td>
                      <td>
                        <div className="fw-semibold text-dark small">{b.owner_name || 'N/A'}</div>
                        <div className="small text-muted">{b.owner_email || 'N/A'}</div>
                      </td>
                      <td>
                        <span className="badge bg-light text-dark border">
                          {b.userCount || 1} Users
                        </span>
                      </td>
                      <td>
                        <span className="badge bg-primary-subtle text-primary">
                          {b.planName}
                        </span>
                      </td>
                      <td>
                        <span className={`badge-status badge-${b.status}`}>
                          {b.status}
                        </span>
                      </td>
                      <td className="small text-muted">
                        {new Date(b.created_at).toLocaleDateString()}
                      </td>
                      <td className="text-end">
                        <button
                          onClick={() => navigate(`/admin/businesses/${b.id}`)}
                          className="btn btn-sm btn-outline-primary me-2"
                          title="View Company Details & Settings"
                        >
                          Details
                        </button>
                        <button
                          onClick={() => handleToggleStatus(b.id, b.status)}
                          className={`btn btn-sm ${b.status === 'active' ? 'btn-outline-danger' : 'btn-outline-success'}`}
                        >
                          {b.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal: Add Company */}
      {showAddModal && (
        <div className="modal show d-block admin-modal-backdrop-show" tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg">
            <div className="modal-content shadow-lg border-0 rounded-4 overflow-hidden">
              <div className="modal-header bg-primary text-white py-3 px-4">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-buildings-fill fs-5"></i>
                  <div>
                    <h5 className="modal-title fw-bold mb-0">Add Company</h5>
                    <small className="text-white-50">Register a new company profile, billing/GST details, and primary owner account</small>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  disabled={creating}
                  onClick={handleCloseAddModal}
                ></button>
              </div>

              <form onSubmit={handleCreateBusiness} className="d-flex flex-column overflow-hidden">
                <div className="modal-body p-4" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
                  {modalError && (
                    <div className="alert alert-danger py-2 px-3 small mb-3">
                      <i className="bi bi-exclamation-triangle-fill me-2"></i>
                      {modalError}
                    </div>
                  )}

                  <div className="row g-3">
                    {/* Section 1: Company Details */}
                    <div className="col-12">
                      <div className="d-flex align-items-center gap-2 text-primary fw-bold pb-2 border-bottom">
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
                          {newBusinessForm.logoUrl ? (
                            <img
                              src={resolveCompanyLogoUrl(newBusinessForm.logoUrl)}
                              alt="Company Logo Preview"
                              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            />
                          ) : (
                            <i className="bi bi-image text-muted fs-4"></i>
                          )}
                        </div>
                        <div className="flex-grow-1">
                          <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                            <label className={`btn btn-sm btn-outline-primary mb-0 ${uploadingLogo ? 'disabled' : ''}`}>
                              {uploadingLogo ? (
                                <>
                                  <span className="spinner-border spinner-border-sm me-1"></span>
                                  Uploading...
                                </>
                              ) : (
                                <>
                                  <i className="bi bi-upload me-1"></i>
                                  {newBusinessForm.logoUrl ? 'Change Logo' : 'Upload Logo'}
                                </>
                              )}
                              <input
                                type="file"
                                accept=".png,.jpg,.jpeg,.webp,.svg"
                                className="d-none"
                                disabled={creating || uploadingLogo}
                                onChange={handleLogoUpload}
                              />
                            </label>
                            {newBusinessForm.logoUrl && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                disabled={creating}
                                onClick={() => setNewBusinessForm(prev => ({ ...prev, logoUrl: '' }))}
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
                            value={newBusinessForm.logoUrl}
                            onChange={(e) => setNewBusinessForm({ ...newBusinessForm, logoUrl: e.target.value })}
                            required
                            disabled={creating}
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
                        placeholder="e.g. Acme Retail Pvt. Ltd."
                        value={newBusinessForm.businessName}
                        onChange={(e) => setNewBusinessForm({ ...newBusinessForm, businessName: e.target.value })}
                        required
                        disabled={creating}
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label fw-semibold small text-muted">
                        Email <span className="text-danger">*</span>
                      </label>
                      <input
                        type="email"
                        className="form-control"
                        placeholder="e.g. info@acmeretail.com"
                        value={newBusinessForm.companyEmail}
                        onChange={(e) => setNewBusinessForm({ ...newBusinessForm, companyEmail: e.target.value })}
                        required
                        disabled={creating}
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label fw-semibold small text-muted">
                        Phone <span className="text-danger">*</span>
                      </label>
                      <input
                        type="tel"
                        className="form-control"
                        placeholder="e.g. +91 98765 43210"
                        value={newBusinessForm.phone}
                        onChange={(e) => setNewBusinessForm({ ...newBusinessForm, phone: e.target.value })}
                        required
                        disabled={creating}
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label fw-semibold small text-muted">
                        GST Number <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        className="form-control text-uppercase font-monospace"
                        placeholder="e.g. 22AAAAA0000A1Z5"
                        value={newBusinessForm.gstNumber}
                        onChange={(e) => setNewBusinessForm({ ...newBusinessForm, gstNumber: e.target.value })}
                        required
                        disabled={creating}
                      />
                    </div>

                    <div className="col-md-7">
                      <label className="form-label fw-semibold small text-muted">Website</label>
                      <input
                        type="url"
                        className="form-control"
                        placeholder="https://www.acmeretail.com"
                        value={newBusinessForm.website}
                        onChange={(e) => setNewBusinessForm({ ...newBusinessForm, website: e.target.value })}
                        disabled={creating}
                      />
                    </div>

                    <div className="col-md-5">
                      <label className="form-label fw-semibold small text-muted">Timezone</label>
                      <select
                        className="form-select"
                        value={newBusinessForm.timezone}
                        onChange={(e) => setNewBusinessForm({ ...newBusinessForm, timezone: e.target.value })}
                        disabled={creating}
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
                        value={newBusinessForm.address}
                        onChange={(e) => setNewBusinessForm({ ...newBusinessForm, address: e.target.value })}
                        required
                        disabled={creating}
                      />
                    </div>

                    <div className="col-md-3">
                      <label className="form-label fw-semibold small text-muted">
                        Country <span className="text-danger">*</span>
                      </label>
                      <select
                        className="form-select"
                        value={newBusinessForm.country}
                        onChange={(e) => setNewBusinessForm({ ...newBusinessForm, country: e.target.value, state: '' })}
                        required
                        disabled={creating}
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
                      {newBusinessForm.country === 'India' ? (
                        <select
                          className="form-select"
                          value={newBusinessForm.state}
                          onChange={(e) => setNewBusinessForm({ ...newBusinessForm, state: e.target.value })}
                          required
                          disabled={creating}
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
                          value={newBusinessForm.state}
                          onChange={(e) => setNewBusinessForm({ ...newBusinessForm, state: e.target.value })}
                          required
                          disabled={creating}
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
                        placeholder="e.g. Mumbai"
                        value={newBusinessForm.city}
                        onChange={(e) => setNewBusinessForm({ ...newBusinessForm, city: e.target.value })}
                        required
                        disabled={creating}
                      />
                    </div>

                    <div className="col-md-3">
                      <label className="form-label fw-semibold small text-muted">
                        Postal Code <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. 400001"
                        value={newBusinessForm.postalCode}
                        onChange={(e) => setNewBusinessForm({ ...newBusinessForm, postalCode: e.target.value })}
                        required
                        disabled={creating}
                      />
                    </div>

                    <div className="col-12">
                      <label className="form-label fw-semibold small text-muted">Description</label>
                      <textarea
                        className="form-control"
                        rows="2"
                        placeholder="Brief description about the company, industry, or notes..."
                        value={newBusinessForm.description}
                        onChange={(e) => setNewBusinessForm({ ...newBusinessForm, description: e.target.value })}
                        disabled={creating}
                      />
                    </div>

                    {/* Section 2: Owner Account Details */}
                    <div className="col-12 mt-4">
                      <div className="d-flex align-items-center justify-content-between pb-2 border-bottom">
                        <div className="d-flex align-items-center gap-2 text-primary fw-bold">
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
                            disabled={creating}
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
                        value={newBusinessForm.name}
                        onChange={(e) => setNewBusinessForm({ ...newBusinessForm, name: e.target.value })}
                        required
                        disabled={creating}
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label fw-semibold small text-muted">
                        Owner Login Email <span className="text-danger">*</span>
                      </label>
                      <input
                        type="email"
                        className="form-control"
                        placeholder="e.g. rahul@acmeretail.com"
                        value={sameAsCompanyEmail ? newBusinessForm.companyEmail : newBusinessForm.ownerEmail}
                        onChange={(e) => setNewBusinessForm({ ...newBusinessForm, ownerEmail: e.target.value })}
                        required
                        disabled={creating || sameAsCompanyEmail}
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
                          value={newBusinessForm.password}
                          onChange={(e) => setNewBusinessForm({ ...newBusinessForm, password: e.target.value })}
                          required
                          disabled={creating}
                        />
                        <button
                          type="button"
                          className="btn btn-outline-secondary btn-sm"
                          disabled={creating}
                          onClick={() => {
                            const gen = 'Pass@' + Math.random().toString(36).slice(-6) + '!';
                            setNewBusinessForm({ ...newBusinessForm, password: gen });
                          }}
                        >
                          Generate Random
                        </button>
                      </div>
                      <small className="text-muted">Share these login credentials with the company owner.</small>
                    </div>
                  </div>
                </div>

                <div className="modal-footer bg-light py-3 px-4 d-flex justify-content-between">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm px-4"
                    disabled={creating}
                    onClick={handleCloseAddModal}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm px-4 d-flex align-items-center gap-2"
                    disabled={creating || uploadingLogo}
                  >
                    {creating ? (
                      <>
                        <span className="spinner-border spinner-border-sm" role="status"></span>
                        <span>Creating Company...</span>
                      </>
                    ) : (
                      <>
                        <i className="bi bi-check-circle-fill"></i>
                        <span>Add Company</span>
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
