import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useOutletContext } from 'react-router-dom';
import api from '../../services/api';
import AiwavoHeader from '../../components/AiwavoHeader';
import { NAV_FEATURE_SECTIONS, ALL_NAV_FEATURE_KEYS } from '../../utils/navFeatures';
import '../../styles/adminDashboard.css';

export default function AdminPlatformUserDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { onToggleSidebar } = useOutletContext() || {};

  const [userDetail, setUserDetail] = useState(null);
  const [hiddenItems, setHiddenItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/admin/platform-users/${id}`);
      const d = res.data?.data;
      setUserDetail(d);
      setHiddenItems(Array.isArray(d?.hidden_nav_items) ? d.hidden_nav_items : []);
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to load user details.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [id]);

  const toggleFeature = (key) => {
    setHiddenItems((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.patch(`/admin/platform-users/${id}/nav-access`, {
        hiddenNavItems: hiddenItems
      });
      setHiddenItems(res.data?.data?.hidden_nav_items || hiddenItems);
      setFeedback({
        type: 'success',
        text: 'User navbar & feature permissions saved! Changes apply on this user’s dashboard.'
      });
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to save permissions.' });
    } finally {
      setSaving(false);
    }
  };

  const visibleCount = ALL_NAV_FEATURE_KEYS.length - hiddenItems.length;

  return (
    <div>
      <AiwavoHeader
        title="Platform User Detail & Feature Access"
        subtitle="Control which sidebar navbar items and features are visible for this specific user"
        onToggleSidebar={onToggleSidebar}
      />

      <div className="p-4">
        <div className="mb-3 d-flex justify-content-between align-items-center">
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => navigate('/admin/platform-users')}>
            ← Back to Platform Users
          </button>
          {userDetail && (
            <button type="button" className="btn btn-sm btn-success" onClick={handleSave} disabled={saving}>
              <i className="bi bi-check2-circle me-1"></i>
              {saving ? 'Saving...' : 'Save Feature Access'}
            </button>
          )}
        </div>

        {feedback && (
          <div className={`alert alert-${feedback.type} d-flex justify-content-between align-items-center`}>
            <span>{feedback.text}</span>
            <button type="button" className="btn-close" onClick={() => setFeedback(null)}></button>
          </div>
        )}

        {loading ? (
          <div className="cf-card p-4 text-center text-muted">Loading user details...</div>
        ) : !userDetail ? (
          <div className="cf-card p-4 text-center text-danger">User not found.</div>
        ) : (
          <>
            {/* User Profile Summary */}
            <div className="cf-card mb-4">
              <div className="cf-card-body d-flex flex-wrap justify-content-between align-items-center gap-3">
                <div>
                  <h5 className="fw-bold mb-1">{userDetail.name}</h5>
                  <div className="small text-muted">
                    {userDetail.email} · Company: <strong>{userDetail.company_name}</strong> · Role:{' '}
                    <strong className="text-capitalize">{userDetail.role}</strong>
                  </div>
                </div>
                <div className="d-flex flex-wrap gap-2 align-items-center">
                  <span className={`badge ${userDetail.status === 'active' ? 'bg-success' : 'bg-danger'}`}>
                    {userDetail.status}
                  </span>
                  <span className="badge bg-light text-dark border">
                    Visible Features: {visibleCount} / {ALL_NAV_FEATURE_KEYS.length}
                  </span>
                </div>
              </div>
            </div>

            {/* Per-User Navbar & Feature Visibility Matrix */}
            <div className="cf-card">
              <div className="cf-card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
                <div>
                  <h6 className="mb-0 fw-bold">
                    <i className="bi bi-sliders text-success me-2"></i>
                    Sidebar Navbar & Feature Access (Per-User)
                  </h6>
                  <small className="text-muted">Toggle OFF to hide a navbar link / feature for {userDetail.name}</small>
                </div>
                <div className="d-flex gap-2">
                  <button type="button" className="btn btn-sm btn-outline-success" onClick={() => setHiddenItems([])}>
                    Show All
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger"
                    onClick={() => setHiddenItems(ALL_NAV_FEATURE_KEYS.filter((k) => k !== 'dashboard'))}
                  >
                    Hide All (Except Dashboard)
                  </button>
                </div>
              </div>

              <div className="cf-card-body">
                <div className="row g-3">
                  {NAV_FEATURE_SECTIONS.map((sec) => (
                    <div key={sec.heading} className="col-12 col-md-6 col-lg-4">
                      <div className="border rounded-3 p-3 h-100 bg-light">
                        <div className="small fw-bold text-muted mb-2">{sec.heading}</div>
                        {sec.items.map((item) => {
                          const isShown = !hiddenItems.includes(item.key);
                          return (
                            <div
                              key={item.key}
                              className="d-flex justify-content-between align-items-center py-1 border-bottom border-white"
                            >
                              <span className="small">
                                <i className={`bi ${item.icon} me-2 text-success`}></i>
                                {item.label}
                              </span>
                              <div className="form-check form-switch mb-0">
                                <input
                                  className="form-check-input"
                                  type="checkbox"
                                  checked={isShown}
                                  onChange={() => toggleFeature(item.key)}
                                  style={{ cursor: 'pointer' }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 text-end">
                  <button type="button" className="btn btn-success" onClick={handleSave} disabled={saving}>
                    <i className="bi bi-check2-circle me-1"></i>
                    {saving ? 'Saving...' : 'Save Feature Access'}
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
