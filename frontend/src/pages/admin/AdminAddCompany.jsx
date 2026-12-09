import React, { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import api from '../../services/api';
import AiwavoHeader from '../../components/AiwavoHeader';
import { COUNTRY_OPTIONS, INDIAN_STATES, resolveCompanyLogoUrl } from './companyConstants';
import '../../styles/adminDashboard.css';

export default function AdminAddCompany() {
  const { onToggleSidebar } = useOutletContext() || {};
  const navigate = useNavigate();

  const [form, setForm] = useState({
    companyName: '',
    email: '',
    phone: '',
    gstNumber: '',
    website: '',
    logoUrl: '',
    address: '',
    country: 'India',
    state: '',
    city: '',
    postalCode: '',
    description: ''
  });

  const [logoFileName, setLogoFileName] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('logo', file);

    setUploadingLogo(true);
    setError('');
    try {
      const res = await api.post('/admin/upload-logo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (res.data?.success && res.data?.data?.url) {
        setForm(prev => ({ ...prev, logoUrl: res.data.data.url }));
        setLogoFileName(file.name);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to upload company logo. Supported: PNG, JPG, WEBP, SVG.');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (
      !form.companyName.trim() ||
      !form.email.trim() ||
      !form.phone.trim() ||
      !form.gstNumber.trim() ||
      !form.logoUrl.trim() ||
      !form.address.trim() ||
      !form.country.trim() ||
      !form.state.trim() ||
      !form.city.trim() ||
      !form.postalCode.trim()
    ) {
      setError('Please fill in all required (*) fields including Company Logo.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/admin/businesses', {
        companyName: form.companyName.trim(),
        businessName: form.companyName.trim(),
        companyEmail: form.email.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        gstNumber: form.gstNumber.trim().toUpperCase(),
        website: form.website.trim(),
        logoUrl: form.logoUrl.trim(),
        address: form.address.trim(),
        country: form.country.trim(),
        state: form.state.trim(),
        city: form.city.trim(),
        postalCode: form.postalCode.trim(),
        description: form.description.trim(),
        timezone: 'Asia/Kolkata'
      });

      if (res.data?.success) {
        const genPass = res.data?.data?.generatedPassword;
        const emailInfo = res.data?.data?.welcomeEmail;
        const mailNote = emailInfo?.delivered
          ? ` Welcome email with ID & Password sent via ${emailInfo.provider || 'SMTP'}.`
          : ' (Configure SMTP in Email Service to auto-send welcome emails.)';
        const successMsg = genPass
          ? `Company "${form.companyName.trim()}" created! Owner login: ${form.email.trim()} (Initial password: ${genPass}).${mailNote}`
          : `Company "${form.companyName.trim()}" created successfully!${mailNote}`;

        navigate('/admin/tenants', {
          state: { feedback: { type: 'success', text: successMsg } }
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create company. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <AiwavoHeader
        title="Add Company"
        subtitle="Register a new client company profile and provision its primary workspace"
        onToggleSidebar={onToggleSidebar}
      />

      <div className="p-4">
        <div className="add-company-card">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h2 className="add-company-title mb-0">Add Company</h2>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => navigate('/admin/tenants')}
            >
              <i className="bi bi-arrow-left me-1"></i> Back to Companies
            </button>
          </div>

          {error && (
            <div className="alert alert-danger py-2 px-3 small mb-3" role="alert">
              <i className="bi bi-exclamation-triangle-fill me-2"></i>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="row g-3">
              {/* Row 1: Company Name * | Email * */}
              <div className="col-md-6">
                <label htmlFor="add-company-name" className="add-company-label">
                  Company Name <span className="text-danger">*</span>
                </label>
                <input
                  id="add-company-name"
                  name="companyName"
                  type="text"
                  className="form-control add-company-input"
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  required
                  disabled={submitting}
                />
              </div>

              <div className="col-md-6">
                <label htmlFor="add-company-email" className="add-company-label">
                  Email <span className="text-danger">*</span>
                </label>
                <input
                  id="add-company-email"
                  name="email"
                  type="email"
                  className="form-control add-company-input"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                  disabled={submitting}
                />
              </div>

              {/* Row 2: Phone * | GST Number * */}
              <div className="col-md-6">
                <label htmlFor="add-company-phone" className="add-company-label">
                  Phone <span className="text-danger">*</span>
                </label>
                <input
                  id="add-company-phone"
                  name="phone"
                  type="tel"
                  className="form-control add-company-input"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  required
                  disabled={submitting}
                />
              </div>

              <div className="col-md-6">
                <label htmlFor="add-company-gst" className="add-company-label">
                  GST Number <span className="text-danger">*</span>
                </label>
                <input
                  id="add-company-gst"
                  name="gstNumber"
                  type="text"
                  className="form-control add-company-input company-gst-input"
                  value={form.gstNumber}
                  onChange={(e) => setForm({ ...form, gstNumber: e.target.value })}
                  required
                  disabled={submitting}
                />
              </div>

              {/* Row 3: Website | Company Logo * */}
              <div className="col-md-6">
                <label htmlFor="add-company-website" className="add-company-label">
                  Website
                </label>
                <input
                  id="add-company-website"
                  name="website"
                  type="url"
                  className="form-control add-company-input"
                  placeholder="https://example.com"
                  value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  disabled={submitting}
                />
              </div>

              <div className="col-md-6">
                <label htmlFor="add-company-logo-file" className="add-company-label">
                  Company Logo <span className="text-danger">*</span>
                </label>
                <div className="d-flex align-items-center gap-2 flex-wrap">
                  <label
                    htmlFor="add-company-logo-file"
                    className={`add-company-choose-btn ${uploadingLogo ? 'disabled' : ''}`}
                  >
                    {uploadingLogo ? (
                      <>
                        <span className="spinner-border spinner-border-sm"></span>
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <i className="bi bi-plus-lg"></i>
                        <span>{form.logoUrl ? 'Change Logo' : 'Choose Logo'}</span>
                      </>
                    )}
                    <input
                      id="add-company-logo-file"
                      name="logo"
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.svg"
                      className="d-none"
                      disabled={submitting || uploadingLogo}
                      onChange={handleLogoUpload}
                    />
                  </label>

                  {form.logoUrl && (
                    <div className="d-flex align-items-center gap-2 px-2 py-1 border rounded bg-light">
                      <img
                        src={resolveCompanyLogoUrl(form.logoUrl)}
                        alt="Logo preview"
                        style={{ width: '28px', height: '28px', objectFit: 'contain', borderRadius: '4px' }}
                      />
                      <span className="small text-dark text-truncate" style={{ maxWidth: '110px' }}>
                        {logoFileName || 'Logo ready'}
                      </span>
                      <button
                        type="button"
                        className="btn-close"
                        style={{ fontSize: '0.6rem' }}
                        aria-label="Remove logo"
                        onClick={() => {
                          setForm(prev => ({ ...prev, logoUrl: '' }));
                          setLogoFileName('');
                        }}
                      ></button>
                    </div>
                  )}
                </div>
              </div>

              {/* Row 4: Address * */}
              <div className="col-12">
                <label htmlFor="add-company-address" className="add-company-label">
                  Address <span className="text-danger">*</span>
                </label>
                <textarea
                  id="add-company-address"
                  name="address"
                  rows="3"
                  className="form-control add-company-textarea"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  required
                  disabled={submitting}
                />
              </div>

              {/* Row 5: Country * | State * | City * | Postal Code * */}
              <div className="col-md-3">
                <label htmlFor="add-company-country" className="add-company-label">
                  Country <span className="text-danger">*</span>
                </label>
                <select
                  id="add-company-country"
                  name="country"
                  className="form-select add-company-input"
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value, state: '' })}
                  required
                  disabled={submitting}
                >
                  {COUNTRY_OPTIONS.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div className="col-md-3">
                <label htmlFor="add-company-state" className="add-company-label">
                  State <span className="text-danger">*</span>
                </label>
                {form.country === 'India' ? (
                  <select
                    id="add-company-state"
                    name="state"
                    className="form-select add-company-input"
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    required
                    disabled={submitting}
                  >
                    <option value="">Select a s...</option>
                    {INDIAN_STATES.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="add-company-state"
                    name="state"
                    type="text"
                    className="form-control add-company-input"
                    placeholder="State"
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    required
                    disabled={submitting}
                  />
                )}
              </div>

              <div className="col-md-3">
                <label htmlFor="add-company-city" className="add-company-label">
                  City <span className="text-danger">*</span>
                </label>
                <input
                  id="add-company-city"
                  name="city"
                  type="text"
                  className="form-control add-company-input"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  required
                  disabled={submitting}
                />
              </div>

              <div className="col-md-3">
                <label htmlFor="add-company-postal" className="add-company-label">
                  Postal Code <span className="text-danger">*</span>
                </label>
                <input
                  id="add-company-postal"
                  name="postalCode"
                  type="text"
                  className="form-control add-company-input"
                  value={form.postalCode}
                  onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                  required
                  disabled={submitting}
                />
              </div>

              {/* Row 6: Description */}
              <div className="col-12">
                <label htmlFor="add-company-description" className="add-company-label">
                  Description
                </label>
                <textarea
                  id="add-company-description"
                  name="description"
                  rows="3"
                  className="form-control add-company-textarea"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  disabled={submitting}
                />
              </div>

              {/* Submit Button */}
              <div className="col-12 mt-3">
                <button
                  type="submit"
                  className="add-company-submit-btn"
                  disabled={submitting || uploadingLogo}
                >
                  {submitting ? (
                    <>
                      <span className="spinner-border spinner-border-sm"></span>
                      <span>Creating Company...</span>
                    </>
                  ) : (
                    <>
                      <i className="bi bi-check-lg"></i>
                      <span>Create Company</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
