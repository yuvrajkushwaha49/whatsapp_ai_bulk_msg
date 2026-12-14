import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../hooks/useAuth';

const LEAD_STATUSES = [
  'New Lead',
  'Callback Requested',
  'Grey Lead',
  'Qualified',
  'Converted',
  'Lost'
];

const LEAD_SOURCES = ['Facebook', 'WhatsApp', 'Manual', 'Website', 'Instagram', 'Referral'];

function getStatusBadgeStyle(status) {
  const s = String(status || 'New Lead').toLowerCase();
  if (s === 'new lead') return { backgroundColor: '#2563eb', color: '#ffffff' };
  if (s === 'callback requested') return { backgroundColor: '#ea580c', color: '#ffffff' };
  if (s === 'grey lead') return { backgroundColor: '#9ca3af', color: '#ffffff' };
  if (s === 'qualified' || s === 'converted') return { backgroundColor: '#22c55e', color: '#ffffff' };
  if (s === 'lost') return { backgroundColor: '#ef4444', color: '#ffffff' };
  return { backgroundColor: '#2563eb', color: '#ffffff' };
}

function formatDateTime(dateVal) {
  if (!dateVal) return '—';
  const d = new Date(dateVal);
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

export default function LeadDetailView({ id }) {
  const navigate = useNavigate();
  const { user, isSuperAdmin } = useAuth();
  const canDelete = Boolean((isSuperAdmin && isSuperAdmin()) || user?.role === 'superadmin' || user?.role === 'owner');

  const [detail, setDetail] = useState(null);
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  // Follow-up modal
  const [showFollowupModal, setShowFollowupModal] = useState(false);
  const [followupDate, setFollowupDate] = useState('');
  const [followupNote, setFollowupNote] = useState('');

  // Edit modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    phone: '',
    email: '',
    company: '',
    state: '',
    district: '',
    dl_number: '',
    gst_number: '',
    source: 'Manual'
  });

  const showToast = (text, type = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3200);
  };

  const loadDetail = async () => {
    try {
      setLoading(true);
      const [res, usersRes] = await Promise.all([
        api.get(`/contacts/${id}`),
        api.get('/users').catch(() => ({ data: { data: [] } }))
      ]);
      const payload = res.data?.data || res.data;
      setDetail(payload);
      setAgents(usersRes.data?.data || usersRes.data?.users || []);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load lead details.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [id]);

  const contact = detail?.contact || {};
  const cf = typeof contact.custom_fields === 'string'
    ? (() => { try { return JSON.parse(contact.custom_fields); } catch (_) { return {}; } })()
    : (contact.custom_fields || {});

  const leadStatus = cf.lead_status || 'New Lead';
  const leadSource = cf.source || 'WhatsApp';
  const campaignNames = Array.from(
    new Set((detail?.campaignHistory || []).map(c => c.campaign_name).filter(Boolean))
  ).join(', ');

  const journeyEvents = Array.isArray(cf.journey) && cf.journey.length > 0
    ? cf.journey
    : [
        {
          id: 'initial',
          title: `Lead created as ${leadStatus} from ${leadSource}`,
          subtitle: cf.source === 'Manual' ? 'Added manually' : `Synced via ${leadSource}`,
          actor: user?.business_name || user?.name || 'Workspace',
          timestamp: contact.created_at,
          type: 'created'
        }
      ];

  const handleStatusChange = async (newStatus) => {
    try {
      setSaving(true);
      const existingJourney = Array.isArray(cf.journey) ? cf.journey : journeyEvents;
      const res = await api.put(`/contacts/${id}`, {
        customFields: {
          lead_status: newStatus,
          journey: [
            {
              id: Date.now(),
              title: `Status changed to ${newStatus}`,
              actor: user?.name || 'User',
              timestamp: new Date().toISOString(),
              type: 'status'
            },
            ...existingJourney
          ]
        }
      });
      if (res.data?.data) setDetail(res.data.data);
      showToast(`Status updated to ${newStatus}`);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update status.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleOwnerChange = async (newAgentId) => {
    try {
      setSaving(true);
      const agentObj = agents.find(a => String(a.id) === String(newAgentId));
      const existingJourney = Array.isArray(cf.journey) ? cf.journey : journeyEvents;
      const res = await api.put(`/contacts/${id}`, {
        assigned_user_id: newAgentId ? Number(newAgentId) : null,
        customFields: {
          journey: [
            {
              id: Date.now(),
              title: agentObj ? `Assigned to ${agentObj.name}` : 'Unassigned lead owner',
              actor: user?.name || 'User',
              timestamp: new Date().toISOString(),
              type: 'owner'
            },
            ...existingJourney
          ]
        }
      });
      if (res.data?.data) setDetail(res.data.data);
      showToast(agentObj ? `Assigned to ${agentObj.name}` : 'Lead unassigned');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to assign owner.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddFollowup = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const existingJourney = Array.isArray(cf.journey) ? cf.journey : journeyEvents;
      const existingFollowups = Array.isArray(cf.followups) ? cf.followups : [];
      const res = await api.put(`/contacts/${id}`, {
        customFields: {
          next_followup: followupDate || cf.next_followup || '',
          followups: [
            {
              id: Date.now(),
              date: followupDate,
              note: followupNote.trim(),
              createdAt: new Date().toISOString(),
              by: user?.name || 'User'
            },
            ...existingFollowups
          ],
          journey: [
            {
              id: Date.now(),
              title: followupDate
                ? `Follow-up scheduled for ${formatDateTime(followupDate)}`
                : 'Follow-up note added',
              subtitle: followupNote.trim() || undefined,
              actor: user?.name || 'User',
              timestamp: new Date().toISOString(),
              type: 'followup'
            },
            ...existingJourney
          ]
        }
      });
      if (res.data?.data) setDetail(res.data.data);
      setShowFollowupModal(false);
      setFollowupDate('');
      setFollowupNote('');
      showToast('Follow-up added!');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to add follow-up.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = () => {
    setEditForm({
      name: contact.name || '',
      phone: contact.phone || '',
      email: contact.email || '',
      company: cf.company || '',
      state: cf.state || '',
      district: cf.district || '',
      dl_number: cf.dl_number || '',
      gst_number: cf.gst_number || '',
      source: cf.source || 'WhatsApp'
    });
    setShowEditModal(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await api.put(`/contacts/${id}`, {
        name: editForm.name.trim(),
        phone: editForm.phone.trim(),
        email: editForm.email.trim(),
        customFields: {
          company: editForm.company.trim(),
          state: editForm.state.trim(),
          district: editForm.district.trim(),
          dl_number: editForm.dl_number.trim(),
          gst_number: editForm.gst_number.trim(),
          source: editForm.source
        }
      });
      if (res.data?.data) setDetail(res.data.data);
      setShowEditModal(false);
      showToast('Lead updated!');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update lead.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete lead "${contact.name || contact.phone}"?`)) return;
    try {
      await api.delete(`/contacts/${id}`);
      navigate('/contacts?view=leads');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete lead.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="container-fluid py-5 text-center">
        <div className="spinner-border text-success" role="status"></div>
      </div>
    );
  }

  return (
    <div className="container-fluid py-2">
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            zIndex: 9999,
            background: toast.type === 'error' ? '#ef4444' : '#22c55e',
            color: '#fff',
            padding: '0.65rem 1.15rem',
            borderRadius: '8px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            fontSize: '0.88rem',
            fontWeight: 600
          }}
        >
          {toast.text}
        </div>
      )}

      {/* Top Header */}
      <div className="d-flex align-items-center justify-content-between gap-3 flex-wrap mb-4">
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-sm border-0 bg-transparent text-dark p-1"
            onClick={() => navigate('/contacts?view=leads')}
            title="Back to Lead Manager"
          >
            <i className="bi bi-arrow-left fs-5"></i>
          </button>
          <h2 className="fw-bold text-dark mb-0" style={{ fontSize: '20px' }}>
            {contact.name || contact.phone || 'Lead'}
          </h2>
          <span
            className="badge fw-semibold px-2 py-1 ms-1"
            style={{
              ...getStatusBadgeStyle(leadStatus),
              borderRadius: '6px',
              fontSize: '12px'
            }}
          >
            {leadStatus}
          </span>
        </div>

        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-sm fw-semibold d-inline-flex align-items-center gap-1 px-3 py-2"
            style={{
              borderRadius: '8px',
              border: '1px solid #86efac',
              backgroundColor: '#ffffff',
              color: '#16a34a',
              fontSize: '13px'
            }}
            onClick={() => setShowFollowupModal(true)}
          >
            <i className="bi bi-plus-lg"></i>
            <span>Add Follow-up</span>
          </button>
          <button
            type="button"
            className="btn btn-sm fw-semibold d-inline-flex align-items-center gap-1 px-3 py-2"
            style={{
              borderRadius: '8px',
              border: '1px solid #86efac',
              backgroundColor: '#ffffff',
              color: '#16a34a',
              fontSize: '13px'
            }}
            onClick={openEdit}
          >
            <i className="bi bi-pencil"></i>
            <span>Edit</span>
          </button>
          {canDelete && (
            <button
              type="button"
              className="btn btn-sm fw-semibold d-inline-flex align-items-center gap-1 px-3 py-2 border-0 bg-transparent text-danger"
              style={{ fontSize: '13px' }}
              onClick={handleDelete}
            >
              <i className="bi bi-trash"></i>
              <span>Delete</span>
            </button>
          )}
        </div>
      </div>

      {/* 2-Column Content */}
      <div className="row g-4 align-items-start">
        {/* Left Column */}
        <div className="col-12 col-lg-5 d-flex flex-column gap-4">
          {/* Lead Info Card */}
          <div className="bg-white rounded-4 border p-4 shadow-sm">
            <h3 className="fw-bold text-dark mb-3" style={{ fontSize: '16px' }}>
              Lead Info
            </h3>
            <div className="row g-3" style={{ fontSize: '13.5px' }}>
              <div className="col-6">
                <div className="text-muted small">Phone</div>
                <div className="text-dark fw-medium">{contact.phone || '—'}</div>
              </div>
              <div className="col-6">
                <div className="text-muted small">Email</div>
                <div className="text-dark">{contact.email || '—'}</div>
              </div>
              <div className="col-6">
                <div className="text-muted small">State</div>
                <div className="text-dark">{cf.state || '—'}</div>
              </div>
              <div className="col-6">
                <div className="text-muted small">District</div>
                <div className="text-dark">{cf.district || '—'}</div>
              </div>
              <div className="col-6">
                <div className="text-muted small">Company</div>
                <div className="text-dark">{cf.company || '—'}</div>
              </div>
              <div className="col-6">
                <div className="text-muted small">DL Number</div>
                <div className="text-dark">{cf.dl_number || '—'}</div>
              </div>
              <div className="col-6">
                <div className="text-muted small">GST Number</div>
                <div className="text-dark">{cf.gst_number || '—'}</div>
              </div>
              <div className="col-6">
                <div className="text-muted small">Source</div>
                <div className="text-dark">{leadSource}</div>
              </div>
              <div className="col-6">
                <div className="text-muted small">Campaigns</div>
                <div className="text-dark">{campaignNames || '—'}</div>
              </div>
              <div className="col-6">
                <div className="text-muted small">Added by</div>
                <div className="text-dark">{user?.business_name || user?.name || 'Workspace'}</div>
              </div>
              <div className="col-6">
                <div className="text-muted small">Created</div>
                <div className="text-dark">{formatDateTime(contact.created_at)}</div>
              </div>
              <div className="col-6">
                <div className="text-muted small">Next follow-up</div>
                <div className="text-dark">{cf.next_followup ? formatDateTime(cf.next_followup) : '—'}</div>
              </div>
            </div>

            <div className="mt-4 pt-1 d-flex flex-wrap align-items-center gap-4">
              <button
                type="button"
                className="btn btn-sm p-0 border-0 bg-transparent fw-semibold d-inline-flex align-items-center gap-2"
                style={{ color: '#22c55e', fontSize: '13.5px' }}
                onClick={() => {
                  const digits = String(contact.phone || '').replace(/\D/g, '');
                  const waPhone = digits.length === 10 ? `91${digits}` : digits;
                  if (waPhone) {
                    window.open(`https://web.whatsapp.com/send?phone=${waPhone}`, '_blank', 'noopener,noreferrer');
                  }
                }}
              >
                <i className="bi bi-whatsapp"></i>
                <span>Open WhatsApp chat</span>
              </button>

              <button
                type="button"
                className="btn btn-sm p-0 border-0 bg-transparent fw-semibold d-inline-flex align-items-center gap-2"
                style={{ color: '#0f766e', fontSize: '13.5px' }}
                onClick={() =>
                  navigate(
                    `/inbox?contactId=${contact.id}&phone=${encodeURIComponent(contact.phone || '')}&name=${encodeURIComponent(contact.name || '')}`
                  )
                }
              >
                <i className="bi bi-chat-dots"></i>
                <span>Open Inbox Chat</span>
              </button>
            </div>
          </div>

          {/* Status & Owner Card */}
          <div className="bg-white rounded-4 border p-4 shadow-sm">
            <h3 className="fw-bold text-dark mb-3" style={{ fontSize: '16px' }}>
              Status &amp; Owner
            </h3>
            <div className="mb-3">
              <label className="form-label text-muted small mb-1">Status</label>
              <select
                className="form-select"
                style={{ borderRadius: '8px', fontSize: '13.5px' }}
                value={leadStatus}
                disabled={saving}
                onChange={(e) => handleStatusChange(e.target.value)}
              >
                {LEAD_STATUSES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label text-muted small mb-1">Assigned To</label>
              <select
                className="form-select"
                style={{ borderRadius: '8px', fontSize: '13.5px' }}
                value={contact.assigned_user_id || ''}
                disabled={saving}
                onChange={(e) => handleOwnerChange(e.target.value)}
              >
                <option value="">Unassigned</option>
                {agents.map((ag) => (
                  <option key={ag.id} value={ag.id}>{ag.name}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Right Column: Journey */}
        <div className="col-12 col-lg-7">
          <div className="bg-white rounded-4 border p-4 shadow-sm">
            <h3 className="fw-bold text-dark mb-4" style={{ fontSize: '16px' }}>
              Journey
            </h3>
            <div className="d-flex flex-column gap-4">
              {journeyEvents.map((ev, idx) => (
                <div key={ev.id || idx} className="d-flex align-items-start gap-3">
                  <div
                    className="d-flex align-items-center justify-content-center flex-shrink-0 text-white"
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '50%',
                      backgroundColor: '#22c55e',
                      fontSize: '14px'
                    }}
                  >
                    <i className={`bi ${ev.type === 'followup' ? 'bi-calendar-check' : ev.type === 'status' ? 'bi-arrow-repeat' : 'bi-plus-lg'}`}></i>
                  </div>
                  <div>
                    <div className="fw-semibold text-dark" style={{ fontSize: '14px' }}>
                      {ev.title}
                    </div>
                    <div className="text-muted" style={{ fontSize: '12.5px' }}>
                      {ev.actor ? `${ev.actor} · ` : ''}{formatDateTime(ev.timestamp)}
                    </div>
                    {ev.subtitle && (
                      <div className="text-dark mt-1" style={{ fontSize: '13px' }}>
                        {ev.subtitle}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Add Follow-up Modal */}
      {showFollowupModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            zIndex: 1050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem'
          }}
          onClick={() => setShowFollowupModal(false)}
        >
          <div
            className="bg-white rounded-4 shadow-lg p-4 w-100"
            style={{ maxWidth: '460px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h5 className="fw-bold text-dark mb-0">Add Follow-up</h5>
              <button type="button" className="btn-close" onClick={() => setShowFollowupModal(false)} />
            </div>
            <form onSubmit={handleAddFollowup}>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Next Follow-up Date &amp; Time</label>
                <input
                  type="datetime-local"
                  className="form-control form-control-sm"
                  value={followupDate}
                  onChange={(e) => setFollowupDate(e.target.value)}
                />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Note</label>
                <textarea
                  className="form-control form-control-sm"
                  rows={3}
                  required
                  value={followupNote}
                  onChange={(e) => setFollowupNote(e.target.value)}
                  placeholder="Call summary or next step..."
                />
              </div>
              <div className="d-flex justify-content-end gap-2">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary px-3"
                  onClick={() => setShowFollowupModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-sm text-white fw-semibold px-4"
                  style={{ backgroundColor: '#22c55e' }}
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Follow-up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Lead Modal */}
      {showEditModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            zIndex: 1050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem'
          }}
          onClick={() => setShowEditModal(false)}
        >
          <div
            className="bg-white rounded-4 shadow-lg p-4 w-100"
            style={{ maxWidth: '580px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h5 className="fw-bold text-dark mb-0">Edit Lead</h5>
              <button type="button" className="btn-close" onClick={() => setShowEditModal(false)} />
            </div>
            <form onSubmit={handleSaveEdit}>
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Name</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Phone</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    required
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Email</label>
                  <input
                    type="email"
                    className="form-control form-control-sm"
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Company</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={editForm.company}
                    onChange={(e) => setEditForm({ ...editForm, company: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">State</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={editForm.state}
                    onChange={(e) => setEditForm({ ...editForm, state: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">District</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={editForm.district}
                    onChange={(e) => setEditForm({ ...editForm, district: e.target.value })}
                  />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">DL Number</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={editForm.dl_number}
                    onChange={(e) => setEditForm({ ...editForm, dl_number: e.target.value })}
                  />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">GST Number</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={editForm.gst_number}
                    onChange={(e) => setEditForm({ ...editForm, gst_number: e.target.value })}
                  />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Source</label>
                  <select
                    className="form-select form-select-sm"
                    value={editForm.source}
                    onChange={(e) => setEditForm({ ...editForm, source: e.target.value })}
                  >
                    {LEAD_SOURCES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="d-flex justify-content-end gap-2 mt-4">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary px-3"
                  onClick={() => setShowEditModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-sm text-white fw-semibold px-4"
                  style={{ backgroundColor: '#22c55e' }}
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
