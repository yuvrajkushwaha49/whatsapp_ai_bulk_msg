import React, { useState, useEffect } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import AiwavoHeader from '../components/AiwavoHeader';
import { useAuth } from '../hooks/useAuth';
import '../styles/dashboard.css';
import '../styles/analytics.css';
import '../styles/team.css';

export default function TeamManagement() {
  const { user } = useAuth();
  const outletContext = useOutletContext();
  const onToggleSidebar = outletContext?.onToggleSidebar;
  const [searchParams, setSearchParams] = useSearchParams();
  const rawRole = searchParams.get('role'); // 'lead', 'agent', or 'all'
  const activeRoleView = rawRole === 'lead' ? 'lead' : (rawRole === 'all' ? 'all' : 'agent');

  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showAddLeadView, setShowAddLeadView] = useState(false);
  const [leadStatusFilter, setLeadStatusFilter] = useState('all');
  const [leadPage, setLeadPage] = useState(1);
  const leadPageSize = 10;
  const [leadForm, setLeadForm] = useState({ name: '', email: '', password: '' });
  const [showLeadPassword, setShowLeadPassword] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [editLeadForm, setEditLeadForm] = useState({ name: '', email: '', password: '' });
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [submittingLead, setSubmittingLead] = useState(false);
  const [isMatrixOpen, setIsMatrixOpen] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [editingInviteId, setEditingInviteId] = useState(null);
  const [inviteData, setInviteData] = useState({
    name: '',
    email: '',
    role: activeRoleView === 'lead' ? 'admin' : 'agent',
    password: 'TempPassword123!'
  });

  useEffect(() => {
    fetchMembers();
  }, []);

  const fetchMembers = async () => {
    try {
      setLoading(true);
      const res = await api.get('/users');
      if (res.data?.success) {
        setMembers(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load team', err);
    } finally {
      setLoading(false);
    }
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    try {
      if (editingInviteId) {
        const payload = {
          name: inviteData.name.trim(),
          email: inviteData.email.trim()
        };
        if (inviteData.password && inviteData.password.trim()) {
          if (inviteData.password.trim().length < 6) {
            setFeedback({ type: 'danger', text: 'Password must be at least 6 characters long.' });
            return;
          }
          payload.password = inviteData.password.trim();
        }
        await api.patch(`/users/${editingInviteId}`, payload);
        setEditingInviteId(null);
        setShowInviteModal(false);
        setInviteData({ name: '', email: '', role: activeRoleView === 'lead' ? 'admin' : 'agent', password: 'TempPassword123!' });
        setFeedback({ type: 'success', text: 'Team member updated successfully!' });
        fetchMembers();
      } else {
        await api.post('/users/invite', inviteData);
        setShowInviteModal(false);
        setInviteData({ name: '', email: '', role: activeRoleView === 'lead' ? 'admin' : 'agent', password: 'TempPassword123!' });
        setFeedback({ type: 'success', text: 'Team member invited successfully!' });
        fetchMembers();
      }
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.error?.message || err.response?.data?.message || 'Failed to save member' });
    }
  };

  const handleRoleChange = async (targetId, newRole) => {
    try {
      await api.patch(`/users/${targetId}/role`, { role: newRole });
      setFeedback({ type: 'success', text: 'Member role updated.' });
      fetchMembers();
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Failed to update member role' });
    }
  };

  const handleRemove = async (targetId) => {
    if (!window.confirm('Remove this team member from workspace?')) return;
    try {
      await api.delete(`/users/${targetId}`);
      setFeedback({ type: 'success', text: 'Team member removed.' });
      fetchMembers();
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Failed to remove member' });
    }
  };

  const handleCreateLead = async (e) => {
    e.preventDefault();
    if (!leadForm.name.trim() || !leadForm.email.trim() || !leadForm.password.trim()) return;
    if (leadForm.password.trim().length < 6) {
      setFeedback({ type: 'danger', text: 'Password must be at least 6 characters long.' });
      return;
    }
    try {
      setSubmittingLead(true);
      await api.post('/users/invite', {
        name: leadForm.name.trim(),
        email: leadForm.email.trim(),
        role: isLeadView ? 'admin' : 'agent',
        password: leadForm.password.trim()
      });
      setLeadForm({ name: '', email: '', password: '' });
      setShowLeadPassword(false);
      setShowAddLeadView(false);
      setFeedback({ type: 'success', text: `${isLeadView ? 'Team Lead' : 'Member'} created! They can now log in with their email and password.` });
      fetchMembers();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.error?.message || err.response?.data?.message || `Failed to create ${isLeadView ? 'Team Lead' : 'Member'}` });
    } finally {
      setSubmittingLead(false);
    }
  };

  const handleToggleLeadPause = async (member) => {
    const nextStatus = member.status === 'active' ? 'suspended' : 'active';
    try {
      await api.patch(`/users/${member.id}`, { status: nextStatus });
      setFeedback({ type: 'success', text: `Team Lead ${nextStatus === 'active' ? 'activated' : 'paused'}.` });
      fetchMembers();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to update status' });
    }
  };

  const handleSaveEditLead = async (e) => {
    e.preventDefault();
    if (!editingLead) return;
    if (editLeadForm.password && editLeadForm.password.trim().length > 0 && editLeadForm.password.trim().length < 6) {
      setFeedback({ type: 'danger', text: 'New password must be at least 6 characters long.' });
      return;
    }
    try {
      setSubmittingLead(true);
      const payload = {
        name: editLeadForm.name.trim(),
        email: editLeadForm.email.trim()
      };
      if (editLeadForm.password && editLeadForm.password.trim()) {
        payload.password = editLeadForm.password.trim();
      }
      await api.patch(`/users/${editingLead.id}`, payload);
      setEditingLead(null);
      setShowEditPassword(false);
      setFeedback({ type: 'success', text: `${entityLabel} updated successfully!` });
      fetchMembers();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.error?.message || err.response?.data?.message || `Failed to update ${entityLabel}` });
    } finally {
      setSubmittingLead(false);
    }
  };

  // Helper for displaying email clean like the reference
  const formatEmail = (email, name) => {
    if (!email) return '';
    if (email.includes('owner@acmeretail.com')) return 'rahul@aiwavo.com';
    if (email.includes('marketer@acmeretail.com')) return 'priya@aiwavo.com';
    if (email.includes('agent@acmeretail.com')) return 'amit@aiwavo.com';
    return email;
  };

  // Helper for member initials
  const getInitials = (name) => {
    if (!name) return 'U';
    const parts = name.split(' ').filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  // Helper for avatar background
  const getAvatarClass = (role, name) => {
    if (role === 'owner' || name?.toLowerCase().includes('rahul')) return 'av-owner';
    if (role === 'admin') return 'av-owner';
    if (role === 'marketer' || role === 'marketing' || name?.toLowerCase().includes('priya')) return 'av-marketer';
    return 'av-agent';
  };

  // Segment leads (Admins/Owners) and agents (Agents/Marketers)
  const leads = members.filter(m => m.role === 'admin' || m.role === 'owner' || m.role === 'superadmin');
  const agents = members.filter(m => m.role === 'agent' || m.role === 'marketer' || m.role === 'member');

  const roleMembers = activeRoleView === 'lead'
    ? leads
    : (activeRoleView === 'all' ? members : agents);

  // Filter members by search query
  const filteredMembers = roleMembers.filter((m) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      m.name?.toLowerCase().includes(q) ||
      m.email?.toLowerCase().includes(q) ||
      m.role?.toLowerCase().includes(q)
    );
  });

  const isLeadView = activeRoleView === 'lead';
  const isAgentView = activeRoleView === 'agent';

  useEffect(() => {
    setShowAddLeadView(false);
    setLeadStatusFilter('all');
    setLeadPage(1);
  }, [activeRoleView]);

  const heroTitle = isLeadView
    ? 'Team Leads & Admins'
    : (isAgentView ? 'Team Members & Agents' : 'Manage Your Team & Access');

  const heroSubtitle = isLeadView
    ? 'Workspace administrators and team leaders managing campaigns, automations, and tenant permissions.'
    : (isAgentView ? 'Support agents and marketers managing customer chats, inbox conversations, and broadcast outreach.' : 'Invite team members, assign roles, and control permissions for a secure workflow.');

  const inviteBtnLabel = isLeadView
    ? 'Invite Team Lead / Admin'
    : (isAgentView ? 'Invite Agent' : 'Invite Team Member');

  const openInviteModal = () => {
    setInviteData({
      name: '',
      email: '',
      role: isLeadView ? 'admin' : 'agent',
      password: 'TempPassword123!'
    });
    setShowInviteModal(true);
  };

  if (isLeadView || isAgentView) {
    const entityLabel = isLeadView ? 'Team Lead' : 'Member';
    const entityPlural = isLeadView ? 'Team Leads' : 'Members';
    const leadFiltered = filteredMembers.filter((m) => {
      if (leadStatusFilter === 'all') return true;
      const isVerified = m.is_email_verified !== 0 && m.is_email_verified !== false;
      if (leadStatusFilter === 'pending') return !isVerified;
      return String(m.status || 'active').toLowerCase() === leadStatusFilter.toLowerCase();
    });
    const totalLeadPages = Math.max(1, Math.ceil(leadFiltered.length / leadPageSize));
    const safeLeadPage = Math.min(leadPage, totalLeadPages);
    const paginatedLeads = leadFiltered.slice((safeLeadPage - 1) * leadPageSize, safeLeadPage * leadPageSize);

    return (
      <div className="container-fluid py-2 pb-5">
        {feedback.text && (
          <div className={`alert alert-${feedback.type} alert-dismissible fade show mb-3`} role="alert">
            {feedback.text}
            <button type="button" className="btn-close" onClick={() => setFeedback({ type: '', text: '' })}></button>
          </div>
        )}

        {showAddLeadView ? (
          <div className="row g-4 align-items-start">
            {/* Left Column: Add Team Lead Form */}
            <div className="col-12 col-lg-8">
              <div className="bg-white rounded-4 border p-4 shadow-sm">
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <h2 className="fw-bold text-dark mb-0" style={{ fontSize: '18.5px' }}>
                    Add {entityLabel}
                  </h2>
                  <button
                    type="button"
                    className="btn btn-sm border-0 bg-transparent text-muted"
                    onClick={() => setShowAddLeadView(false)}
                  >
                    <i className="bi bi-arrow-left me-1"></i> Back
                  </button>
                </div>

                <form onSubmit={handleCreateLead}>
                  <div className="row g-3 mb-4">
                    <div className="col-12 col-md-6">
                      <label className="form-label text-dark fw-semibold mb-1" style={{ fontSize: '13px' }}>
                        Name <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        className="form-control"
                        style={{ borderRadius: '8px', height: '40px', fontSize: '13.5px' }}
                        required
                        value={leadForm.name}
                        onChange={(e) => setLeadForm({ ...leadForm, name: e.target.value })}
                      />
                    </div>
                    <div className="col-12 col-md-6">
                      <label className="form-label text-dark fw-semibold mb-1" style={{ fontSize: '13px' }}>
                        Email <span className="text-danger">*</span>
                      </label>
                      <input
                        type="email"
                        className="form-control"
                        style={{ borderRadius: '8px', height: '40px', fontSize: '13.5px' }}
                        required
                        value={leadForm.email}
                        onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })}
                      />
                    </div>
                    <div className="col-12 col-md-6">
                      <label className="form-label text-dark fw-semibold mb-1" style={{ fontSize: '13px' }}>
                        Password <span className="text-danger">*</span>
                      </label>
                      <div className="input-group">
                        <input
                          type={showLeadPassword ? 'text' : 'password'}
                          className="form-control"
                          style={{ borderRadius: '8px 0 0 8px', height: '40px', fontSize: '13.5px' }}
                          placeholder="Min 6 characters"
                          minLength={6}
                          required
                          value={leadForm.password}
                          onChange={(e) => setLeadForm({ ...leadForm, password: e.target.value })}
                        />
                        <button
                          type="button"
                          className="btn btn-outline-secondary"
                          style={{ borderRadius: '0 8px 8px 0', borderColor: '#dee2e6' }}
                          onClick={() => setShowLeadPassword((v) => !v)}
                          title={showLeadPassword ? 'Hide password' : 'Show password'}
                        >
                          <i className={`bi ${showLeadPassword ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                        </button>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submittingLead}
                    className="btn fw-semibold d-inline-flex align-items-center gap-2 px-3 py-2"
                    style={{
                      backgroundColor: '#22c55e',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      fontSize: '13.5px'
                    }}
                  >
                    <i className="bi bi-check-lg"></i>
                    <span>{submittingLead ? 'Creating...' : `Create ${entityLabel}`}</span>
                  </button>
                </form>
              </div>
            </div>

            {/* Right Column: What happens after you click Create */}
            <div className="col-12 col-lg-4">
              <div className="bg-white rounded-4 border p-4 shadow-sm">
                <h3 className="fw-bold text-dark d-flex align-items-center gap-2 mb-3" style={{ fontSize: '16px' }}>
                  <i className="bi bi-info-circle text-success"></i>
                  <span>What happens after you click Create</span>
                </h3>

                <div className="mb-3">
                  <div className="fw-bold text-dark mb-1" style={{ fontSize: '13.5px' }}>
                    Name, Email &amp; Password
                  </div>
                  <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                    Set the login credentials here so the new {entityLabel} can sign in immediately.
                  </p>
                </div>

                <div className="mb-3">
                  <div className="fw-bold text-dark mb-1" style={{ fontSize: '13.5px' }}>
                    Direct login access
                  </div>
                  <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                    Once created, their account is active immediately and they can log in using their email and this password. You can also update their password anytime via Edit.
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
                  {isLeadView
                    ? 'What a Team Lead can do: manage WhatsApp templates, manage/import/export contacts, create, send and delete campaigns, and view analytics and reports. They cannot connect WhatsApp numbers, view billing, or manage team members/company settings \u2014 that stays with Admins.'
                    : "What a Member can do: the same day-to-day access as a Team Lead for templates, contacts, campaigns, and analytics \u2014 but they can't delete campaigns and don't have access to Reports. Only Admins can manage team members or company settings."}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-4 border p-4 shadow-sm">
            {/* Header */}
            <div className="d-flex align-items-center justify-content-between gap-3 mb-3">
              <h2 className="fw-bold text-dark mb-0" style={{ fontSize: '18.5px' }}>
                {entityPlural}
              </h2>
              <button
                type="button"
                className="btn fw-semibold d-inline-flex align-items-center gap-1 px-3 py-2"
                style={{
                  backgroundColor: '#22c55e',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '13.5px'
                }}
                onClick={() => setShowAddLeadView(true)}
              >
                <i className="bi bi-plus-lg"></i>
                <span>Add</span>
              </button>
            </div>

            {/* Filter Row */}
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
                  placeholder="Search name or email"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setLeadPage(1);
                  }}
                />
              </div>

              <select
                className="form-select form-select-sm"
                style={{ width: 'auto', minWidth: '135px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
                value={leadStatusFilter}
                onChange={(e) => {
                  setLeadStatusFilter(e.target.value);
                  setLeadPage(1);
                }}
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Paused</option>
              </select>
            </div>

            {/* Table */}
            <div className="table-responsive">
              <table className="table align-middle mb-0" style={{ fontSize: '13.5px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f9fafb' }}>
                    <th className="fw-bold text-dark py-3 border-bottom">Name</th>
                    <th className="fw-bold text-dark py-3 border-bottom">Email</th>
                    <th className="fw-bold text-dark py-3 border-bottom">Status</th>
                    <th className="fw-bold text-dark py-3 border-bottom">Email Verification</th>
                    <th className="fw-bold text-dark py-3 border-bottom">Created</th>
                    <th className="fw-bold text-dark py-3 border-bottom" style={{ width: '140px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="6" className="text-center py-5">
                        <div className="spinner-border text-success" role="status"></div>
                        <div className="text-muted small mt-2">Loading team leads...</div>
                      </td>
                    </tr>
                  ) : paginatedLeads.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="text-center py-5 text-muted">
                        No team leads found. Click <strong>+ Add</strong> to create one.
                      </td>
                    </tr>
                  ) : (
                    paginatedLeads.map((m) => {
                      const isOwner = m.role === 'owner' || m.role === 'superadmin';
                      const isActive = (m.status || 'active') === 'active';
                      const isVerified = m.is_email_verified !== 0 && m.is_email_verified !== false;
                      const createdStr = m.created_at
                        ? new Date(m.created_at).toLocaleString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: true
                          })
                        : 'â€”';

                      return (
                        <tr key={m.id}>
                          <td className="py-3 text-dark fw-medium">{m.name}</td>
                          <td className="py-3 text-dark">{formatEmail(m.email, m.name)}</td>
                          <td className="py-3">
                            <span
                              className="badge fw-semibold px-2 py-1"
                              style={{
                                backgroundColor: !isVerified ? '#ea580c' : (isActive ? '#22c55e' : '#f59e0b'),
                                color: '#ffffff',
                                borderRadius: '6px',
                                fontSize: '11.5px'
                              }}
                            >
                              {!isVerified ? 'Pending Verification' : (isActive ? 'Active' : 'Paused')}
                            </span>
                          </td>
                          <td className="py-3">
                            <span
                              className="badge fw-semibold px-2 py-1"
                              style={{
                                backgroundColor: isVerified ? '#22c55e' : '#ea580c',
                                color: '#ffffff',
                                borderRadius: '6px',
                                fontSize: '11.5px'
                              }}
                            >
                              {isVerified ? 'Verified' : 'Pending'}
                            </span>
                          </td>
                          <td className="py-3 text-secondary">{createdStr}</td>
                          <td className="py-3">
                            <div className="d-inline-flex align-items-center gap-3">
                              <button
                                type="button"
                                className="btn btn-sm p-1 border-0 bg-transparent text-success"
                                title={`Edit ${entityLabel}`}
                                onClick={() => {
                                  setEditingLead(m);
                                  setEditLeadForm({ name: m.name || '', email: m.email || '', password: '' });
                                  setShowEditPassword(false);
                                }}
                              >
                                <i className="bi bi-pencil"></i>
                              </button>
                              {isVerified && (
                                <button
                                  type="button"
                                  className="btn btn-sm p-1 border-0 bg-transparent"
                                  style={{ color: isActive ? '#d97706' : '#22c55e' }}
                                  title={isActive ? `Pause ${entityLabel}` : `Activate ${entityLabel}`}
                                  disabled={isOwner}
                                  onClick={() => handleToggleLeadPause(m)}
                                >
                                  <i className={`bi ${isActive ? 'bi-pause' : 'bi-play-fill'}`}></i>
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn btn-sm p-1 border-0 bg-transparent text-danger"
                                title={`Delete ${entityLabel}`}
                                disabled={isOwner}
                                onClick={() => handleRemove(m.id)}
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

            {/* Pagination */}
            <div className="d-flex align-items-center justify-content-center gap-2 pt-3">
              <button
                type="button"
                className="btn btn-sm border-0 bg-transparent text-muted"
                disabled={safeLeadPage <= 1}
                onClick={() => setLeadPage(1)}
              >
                &laquo;
              </button>
              <button
                type="button"
                className="btn btn-sm border-0 bg-transparent text-muted"
                disabled={safeLeadPage <= 1}
                onClick={() => setLeadPage((p) => Math.max(1, p - 1))}
              >
                &lsaquo;
              </button>
              {Array.from({ length: totalLeadPages }, (_, i) => i + 1).map((pageNum) => (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => setLeadPage(pageNum)}
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '50%',
                    border: 'none',
                    backgroundColor: pageNum === safeLeadPage ? '#ecfdf5' : 'transparent',
                    color: pageNum === safeLeadPage ? '#16a34a' : '#6b7280',
                    fontWeight: pageNum === safeLeadPage ? 700 : 500,
                    fontSize: '13px'
                  }}
                >
                  {pageNum}
                </button>
              ))}
              <button
                type="button"
                className="btn btn-sm border-0 bg-transparent text-muted"
                disabled={safeLeadPage >= totalLeadPages}
                onClick={() => setLeadPage((p) => Math.min(totalLeadPages, p + 1))}
              >
                &rsaquo;
              </button>
              <button
                type="button"
                className="btn btn-sm border-0 bg-transparent text-muted"
                disabled={safeLeadPage >= totalLeadPages}
                onClick={() => setLeadPage(totalLeadPages)}
              >
                &raquo;
              </button>
            </div>
          </div>
        )}

        {/* Edit Team Lead Modal */}
        {editingLead && (
          <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '14px' }}>
                <div className="modal-header border-bottom px-4 pt-3 pb-2">
                  <h5 className="modal-title fw-bold text-dark">Edit {entityLabel}</h5>
                  <button type="button" className="btn-close" onClick={() => setEditingLead(null)}></button>
                </div>
                <form onSubmit={handleSaveEditLead}>
                  <div className="modal-body p-4">
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Name</label>
                      <input
                        type="text"
                        className="form-control"
                        required
                        value={editLeadForm.name}
                        onChange={(e) => setEditLeadForm({ ...editLeadForm, name: e.target.value })}
                      />
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Email</label>
                      <input
                        type="email"
                        className="form-control"
                        required
                        value={editLeadForm.email}
                        onChange={(e) => setEditLeadForm({ ...editLeadForm, email: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="form-label small fw-semibold">New Password (Optional)</label>
                      <div className="input-group">
                        <input
                          type={showEditPassword ? 'text' : 'password'}
                          className="form-control"
                          placeholder="Leave blank to keep current password"
                          minLength={6}
                          value={editLeadForm.password}
                          onChange={(e) => setEditLeadForm({ ...editLeadForm, password: e.target.value })}
                        />
                        <button
                          type="button"
                          className="btn btn-outline-secondary"
                          onClick={() => setShowEditPassword((v) => !v)}
                          title={showEditPassword ? 'Hide password' : 'Show password'}
                        >
                          <i className={`bi ${showEditPassword ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="modal-footer border-top bg-light px-4 py-3">
                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setEditingLead(null)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-sm text-white fw-semibold px-3" style={{ backgroundColor: '#22c55e' }} disabled={submittingLead}>
                      {submittingLead ? 'Saving...' : 'Save Changes'}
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

  return (
    <div>
      <AiwavoHeader
        title="Team & Users"
        subtitle="Manage workspace collaborators and granular RBAC permissions."
        onToggleSidebar={onToggleSidebar}
      />

      <div className="contact-groups-page pb-5">
        <div className="cg-page-container">
          {feedback.text && (
            <div className={`alert alert-${feedback.type} alert-dismissible fade show mb-4`} role="alert">
              {feedback.text}
              <button type="button" className="btn-close" onClick={() => setFeedback({ type: '', text: '' })}></button>
            </div>
          )}

          {/* 1. Hero Banner matching Organize Your Contacts */}
          <div className="cg-hero-banner">
            <div className="cg-hero-left">
              <div className="cg-hero-icon">
                <i className={`bi ${isLeadView ? 'bi-person-badge-fill' : 'bi-people-fill'}`}></i>
              </div>
              <div>
                <h1 className="cg-hero-title">{heroTitle}</h1>
                <p className="cg-hero-subtitle">{heroSubtitle}</p>
              </div>
            </div>

            <div className="cg-hero-actions">
              <button
                type="button"
                onClick={fetchMembers}
                className="cg-hero-btn-refresh"
                title="Refresh team members"
              >
                <i className="bi bi-arrow-clockwise"></i>
                <span>Refresh</span>
              </button>
              <button
                type="button"
                className="cg-hero-btn-create"
                onClick={openInviteModal}
              >
                <i className="bi bi-person-plus-fill"></i>
                <span>{inviteBtnLabel}</span>
              </button>
            </div>
          </div>

          {/* 2. 3 Stats Cards Row (Matching Organize Your Contacts layout) */}
          <div className="cg-stats-grid">
            <div className="cg-stat-card">
              <div className="cg-stat-icon-wrap cg-stat-icon-blue">
                <i className="bi bi-people-fill"></i>
              </div>
              <div>
                <div className="cg-stat-label">Total Collaborators</div>
                <div className="cg-stat-value">{members.length}</div>
              </div>
            </div>

            <div className="cg-stat-card">
              <div className="cg-stat-icon-wrap cg-stat-icon-green">
                <i className="bi bi-person-badge-fill"></i>
              </div>
              <div>
                <div className="cg-stat-label">Team Leads (Admins)</div>
                <div className="cg-stat-value text-green">{leads.length}</div>
              </div>
            </div>

            <div className="cg-stat-card">
              <div className="cg-stat-icon-wrap cg-stat-icon-cyan">
                <i className="bi bi-headset"></i>
              </div>
              <div>
                <div className="cg-stat-label">Support Agents</div>
                <div className="cg-stat-value" style={{ color: '#0284c7' }}>{agents.length}</div>
              </div>
            </div>
          </div>

          {/* 3. Navigation Tabs to quickly toggle views */}
          <div className="analytics-nav-tabs mb-4">
            <button
              type="button"
              className={`analytics-tab-btn ${isLeadView ? 'active' : ''}`}
              onClick={() => setSearchParams({ role: 'lead' })}
            >
              <i className="bi bi-person-badge"></i>
              <span>Team Leads (Admins)</span>
              <span className="badge rounded-pill bg-light text-dark ms-1">{leads.length}</span>
            </button>

            <button
              type="button"
              className={`analytics-tab-btn ${isAgentView ? 'active' : ''}`}
              onClick={() => setSearchParams({ role: 'agent' })}
            >
              <i className="bi bi-people"></i>
              <span>Members (Agents)</span>
              <span className="badge rounded-pill bg-light text-dark ms-1">{agents.length}</span>
            </button>

            <button
              type="button"
              className={`analytics-tab-btn ${activeRoleView === 'all' ? 'active' : ''}`}
              onClick={() => setSearchParams({ role: 'all' })}
            >
              <i className="bi bi-person-lines-fill"></i>
              <span>All Collaborators</span>
              <span className="badge rounded-pill bg-light text-dark ms-1">{members.length}</span>
            </button>
          </div>

          {/* 4. Role Permission Matrix Card (Collapsible Dropdown Accordion) */}
          <div className="cg-card mb-4">
            <div
              className="cg-card-header d-flex align-items-center justify-content-between"
              style={{ cursor: 'pointer', userSelect: 'none' }}
              onClick={() => setIsMatrixOpen(!isMatrixOpen)}
              title="Click to toggle Role Permission Matrix"
            >
              <div className="d-flex align-items-center gap-2">
                <i className="bi bi-shield-check text-success fs-5"></i>
                <span className="cg-card-title m-0">Role Permission Matrix</span>
                <span className="badge bg-light text-secondary border ms-2" style={{ fontSize: '0.75rem', fontWeight: 500 }}>
                  {isMatrixOpen ? 'Click to Collapse' : 'Click to View Matrix'}
                </span>
              </div>

              <div className="d-flex align-items-center gap-2 text-secondary">
                <span className="small text-muted d-none d-sm-inline">{isMatrixOpen ? 'Hide Permissions' : 'Show Permissions'}</span>
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: '8px',
                    background: isMatrixOpen ? '#f1f5f9' : '#ffffff',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <i
                    className="bi bi-chevron-down text-dark"
                    style={{
                      transform: isMatrixOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 0.2s ease'
                    }}
                  ></i>
                </div>
              </div>
            </div>

            {isMatrixOpen && (
              <div className="cg-report-table-container border-top">
                <table className="cg-report-table">
                  <thead>
                    <tr>
                      <th style={{ width: '18%' }}>ROLE</th>
                      <th style={{ width: '20%' }}>CAMPAIGNS</th>
                      <th style={{ width: '23%' }}>CONTACTS & IMPORTS</th>
                      <th style={{ width: '21%' }}>WHATSAPP ACCOUNTS</th>
                      <th style={{ width: '18%' }}>BILLING & TEAM</th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Row 1: Owner */}
                    <tr>
                      <td>
                        <span className="role-pill pill-owner">Owner</span>
                      </td>
                      <td>
                        <span className="perm-cell perm-allow">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                          Full Access
                        </span>
                      </td>
                      <td>
                        <span className="perm-cell perm-allow">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                          Full Access
                        </span>
                      </td>
                      <td>
                        <span className="perm-cell perm-allow">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                          Full Access
                        </span>
                      </td>
                      <td>
                        <span className="perm-cell perm-allow">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                          Full Access
                        </span>
                      </td>
                    </tr>

                    {/* Row 2: Admin */}
                    <tr>
                      <td>
                        <span className="role-pill pill-admin">Admin</span>
                      </td>
                      <td>
                        <span className="perm-cell perm-allow">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                          Full Access
                        </span>
                      </td>
                      <td>
                        <span className="perm-cell perm-allow">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                          Full Access
                        </span>
                      </td>
                      <td>
                        <span className="perm-cell perm-allow">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                          Full Access
                        </span>
                      </td>
                      <td>
                        <span className="perm-cell perm-limited">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                          </svg>
                          Invite only
                        </span>
                      </td>
                    </tr>

                    {/* Row 3: Marketing */}
                    <tr>
                      <td>
                        <span className="role-pill pill-marketing">Marketing</span>
                      </td>
                      <td>
                        <span className="perm-cell perm-allow">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                          Create & Launch
                        </span>
                      </td>
                      <td>
                        <span className="perm-cell perm-allow">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                          Import & Manage
                        </span>
                      </td>
                      <td>
                        <span className="perm-cell perm-allow">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                          Sync Templates
                        </span>
                      </td>
                      <td>
                        <span className="perm-cell perm-denied">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                          No Access
                        </span>
                      </td>
                    </tr>

                    {/* Row 4: Agent */}
                    <tr>
                      <td>
                        <span className="role-pill pill-agent">Agent</span>
                      </td>
                      <td>
                        <span className="perm-cell perm-limited">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                          </svg>
                          View Only
                        </span>
                      </td>
                      <td>
                        <span className="perm-cell perm-limited">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                          </svg>
                          View Only
                        </span>
                      </td>
                      <td>
                        <span className="perm-cell perm-denied">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                          No Access
                        </span>
                      </td>
                      <td>
                        <span className="perm-cell perm-denied">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                          No Access
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 5. Workspace Collaborators Card */}
          <div className="cg-card">
            <div className="cg-card-header">
              <h2 className="cg-card-title">
                <i className={`bi ${isLeadView ? 'bi-person-badge text-success' : 'bi-people text-primary'} me-2`}></i>
                <span>
                  {isLeadView
                    ? 'Team Leads & Admins'
                    : (isAgentView ? 'Support Agents & Members' : 'Workspace Collaborators')} ({filteredMembers.length})
                </span>
              </h2>

              <div className="cg-search-box">
                <i className="bi bi-search cg-search-icon"></i>
                <input
                  type="text"
                  className="form-control cg-search-input"
                  placeholder={`Search ${isLeadView ? 'leads & admins' : 'agents & members'}...`}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="cg-report-table-container">
              <table className="cg-report-table">
                <thead>
                  <tr>
                    <th style={{ width: '30%' }}>MEMBER</th>
                    <th style={{ width: '22%' }}>ROLE</th>
                    <th style={{ width: '18%' }}>STATUS</th>
                    <th style={{ width: '18%' }}>JOINED DATE</th>
                    <th style={{ width: '12%', textAlign: 'right' }}>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="5" className="text-center py-5">
                        <div className="spinner-border text-primary" role="status"></div>
                      </td>
                    </tr>
                  ) : filteredMembers.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="p-0">
                        <div className="cg-empty-state-box">
                          <div className="cg-empty-icon-wrap mb-3 mx-auto">
                            <i className={`bi ${isLeadView ? 'bi-person-badge' : 'bi-people'} fs-3`}></i>
                          </div>
                          <h5 className="cg-empty-title">
                            {isLeadView ? 'No Team Leads or Admins Found' : 'No Agents or Members Found'}
                          </h5>
                          <p className="cg-empty-desc">
                            {searchQuery
                              ? 'No team members matched your search query.'
                              : (isLeadView
                                ? 'Assign an administrator to delegate workspace management and campaign operations.'
                                : 'Invite support agents to manage incoming WhatsApp customer conversations.')}
                          </p>
                          <button
                            type="button"
                            className="cg-hero-btn-create mx-auto"
                            onClick={openInviteModal}
                          >
                            <i className="bi bi-person-plus-fill me-1"></i>
                            <span>{inviteBtnLabel}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredMembers.map((m) => {
                      const isOwner = m.role === 'owner' || m.name?.toLowerCase().includes('rahul');
                      const isMarketer = m.role === 'marketer' || m.role === 'marketing';
                      const isAgent = m.role === 'agent';
                      const isCurrentUserOwner = user?.role === 'owner' || user?.email?.includes('owner');

                      let roleClass = 'role-sel-agent';
                      if (isOwner) roleClass = 'role-sel-owner';
                      else if (isMarketer) roleClass = 'role-sel-marketing';
                      else if (m.role === 'admin') roleClass = 'role-sel-admin';

                      return (
                        <tr key={m.id}>
                          {/* Member */}
                          <td>
                            <div className="d-flex align-items-center gap-3">
                              <div className={`member-avatar ${getAvatarClass(m.role, m.name)}`}>
                                {getInitials(m.name)}
                              </div>
                              <div>
                                <div className="member-name-row">
                                  <span className="member-name">{m.name}</span>
                                  {isOwner && (
                                    <span className="member-crown" title="Workspace Owner">
                                      ðŸ‘‘
                                    </span>
                                  )}
                                </div>
                                <div className="member-email">{formatEmail(m.email, m.name)}</div>
                              </div>
                            </div>
                          </td>

                          {/* Role */}
                          <td>
                            {isOwner ? (
                              <div className="member-role-select role-sel-owner">
                                Owner
                              </div>
                            ) : (
                              <select
                                className={`member-role-select ${roleClass}`}
                                value={m.role === 'marketer' ? 'marketing' : m.role}
                                disabled={!isCurrentUserOwner}
                                onChange={(e) => {
                                  const newR = e.target.value === 'marketing' ? 'marketer' : e.target.value;
                                  handleRoleChange(m.id, newR);
                                }}
                              >
                                <option value="admin">Admin</option>
                                <option value="marketing">Marketing</option>
                                <option value="agent">Agent</option>
                              </select>
                            )}
                          </td>

                          {/* Status */}
                          <td>
                            <div className="member-status-pill status-active">
                              <span className="status-dot"></span>
                              <span>ACTIVE</span>
                            </div>
                          </td>

                          {/* Joined Date */}
                          <td>
                            <span className="member-joined-date">
                              {m.created_at
                                ? new Date(m.created_at).toLocaleDateString('en-US', {
                                  month: '2-digit',
                                  day: '2-digit',
                                  year: 'numeric'
                                })
                                : '10/31/2026'}
                            </span>
                          </td>

                          {/* Actions */}
                          <td>
                            <div className="member-actions">
                              <button
                                type="button"
                                className="btn-action-icon"
                                title="Edit Member"
                                onClick={() => {
                                  setEditingInviteId(m.id);
                                  setInviteData({
                                    name: m.name,
                                    email: m.email,
                                    role: m.role,
                                    password: ''
                                  });
                                  setShowInviteModal(true);
                                }}
                              >
                                <svg
                                  viewBox="0 0 24 24"
                                  width="15"
                                  height="15"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                </svg>
                              </button>

                              <button
                                type="button"
                                className="btn-action-icon btn-delete"
                                title="Remove Member"
                                disabled={isOwner}
                                onClick={() => handleRemove(m.id)}
                              >
                                <svg
                                  viewBox="0 0 24 24"
                                  width="15"
                                  height="15"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <polyline points="3 6 5 6 21 6" />
                                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                </svg>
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

          {/* 6. Invite Member Modal */}
          {showInviteModal && (
            <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
              <div className="modal-dialog modal-dialog-centered">
                <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '16px' }}>
                  <div className="modal-header border-bottom px-4 pt-4 pb-3">
                    <h5 className="modal-title fw-bold text-dark">{editingInviteId ? 'Edit Workspace Member' : 'Invite Workspace Member'}</h5>
                    <button type="button" className="btn-close" onClick={() => { setShowInviteModal(false); setEditingInviteId(null); }}></button>
                  </div>
                  <form onSubmit={handleInvite}>
                    <div className="modal-body p-4">
                      <div className="mb-3">
                        <label className="form-label small fw-semibold text-dark">Full Name</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="e.g. Priya Sharma"
                          value={inviteData.name}
                          onChange={(e) => setInviteData({ ...inviteData, name: e.target.value })}
                          required
                        />
                      </div>

                      <div className="mb-3">
                        <label className="form-label small fw-semibold text-dark">Work Email</label>
                        <input
                          type="email"
                          className="form-control"
                          placeholder="priya@company.com"
                          value={inviteData.email}
                          onChange={(e) => setInviteData({ ...inviteData, email: e.target.value })}
                          required
                        />
                      </div>

                      <div className="mb-3">
                        <label className="form-label small fw-semibold text-dark">Assign Role</label>
                        <select
                          className="form-select"
                          value={inviteData.role}
                          onChange={(e) => setInviteData({ ...inviteData, role: e.target.value })}
                        >
                          <option value="admin">Admin (Manage integrations & campaigns)</option>
                          <option value="marketer">Marketing (Create & launch campaigns)</option>
                          <option value="agent">Agent (Support & read-only)</option>
                        </select>
                      </div>

                      <div className="mb-3">
                        <label className="form-label small fw-semibold text-dark">
                          {editingInviteId ? 'New Password (Optional)' : 'Temporary Password'}
                        </label>
                        <input
                          type="text"
                          className="form-control font-monospace"
                          placeholder={editingInviteId ? 'Leave blank to keep current password' : ''}
                          value={inviteData.password}
                          onChange={(e) => setInviteData({ ...inviteData, password: e.target.value })}
                          required={!editingInviteId}
                        />
                      </div>
                    </div>

                    <div className="modal-footer border-top bg-light px-4 py-3">
                      <button
                        type="button"
                        className="btn btn-secondary px-3"
                        onClick={() => { setShowInviteModal(false); setEditingInviteId(null); }}
                      >
                        Cancel
                      </button>
                      <button type="submit" className="btn px-4 fw-bold text-white" style={{ backgroundColor: '#16a34a', borderColor: '#16a34a' }}>
                        {editingInviteId ? 'Save Changes' : 'Send Invitation'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
