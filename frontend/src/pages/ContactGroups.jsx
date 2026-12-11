import React, { useState, useEffect } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import api from '../services/api';
import AiwavoHeader from '../components/AiwavoHeader';
import { useAuth } from '../hooks/useAuth';
import { encodeHashId } from '../utils/hashId';
import '../styles/dashboard.css';

const PRESET_COLORS = [
  '#0d6efd', // Blue
  '#198754', // Green
  '#16a34a', // Purple
  '#fd7e14', // Orange
  '#d63384', // Pink
  '#20c997', // Teal
  '#ffc107', // Yellow
  '#0dcaf0'  // Cyan
];

export default function ContactGroups() {
  const { user, isSuperAdmin } = useAuth();
  const canDelete = Boolean((isSuperAdmin && isSuperAdmin()) || user?.role === 'superadmin' || user?.role === 'owner');
  const outletContext = useOutletContext();
  const onToggleSidebar = outletContext?.onToggleSidebar;
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [quickGroupName, setQuickGroupName] = useState('');
  const [creatingQuick, setCreatingQuick] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  const [toastMsg, setToastMsg] = useState(null);

  // Create / Edit Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingGroup, setEditingGroup] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    color: '#0d6efd'
  });
  const [saving, setSaving] = useState(false);

  // Delete Confirm Modal State
  const [deletingGroup, setDeletingGroup] = useState(null);

  // Group Details Modal / View Members Modal
  const [activeGroupDetail, setActiveGroupDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Add Contacts to Group Modal
  const [showAddMembersModal, setShowAddMembersModal] = useState(false);
  const [availableContacts, setAvailableContacts] = useState([]);
  const [selectedContactIds, setSelectedContactIds] = useState([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [addingMembers, setAddingMembers] = useState(false);

  useEffect(() => {
    fetchGroups();
  }, []);

  const showToast = (type, text) => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const fetchGroups = async () => {
    try {
      setLoading(true);
      const res = await api.get('/contact-groups');
      if (res.data?.success) {
        setGroups(res.data.data || []);
      }
    } catch (err) {
      console.error('Failed to load contact groups:', err);
      showToast('danger', err.response?.data?.message || 'Failed to load contact groups');
    } finally {
      setLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditingGroup(null);
    setFormData({ name: '', description: '', color: '#0d6efd' });
    setShowModal(true);
  };

  const openEditModal = (group) => {
    setEditingGroup(group);
    setFormData({
      name: group.name,
      description: group.description || '',
      color: group.color || '#0d6efd'
    });
    setShowModal(true);
  };

  const handleQuickCreateGroup = async (e) => {
    e.preventDefault();
    const trimmed = quickGroupName.trim();
    if (!trimmed) return;
    try {
      setCreatingQuick(true);
      const res = await api.post('/contact-groups', {
        name: trimmed,
        description: '',
        color: '#22c55e'
      });
      if (res.data?.success) {
        setQuickGroupName('');
        showToast('success', `Group "${trimmed}" created!`);
        fetchGroups();
      }
    } catch (err) {
      showToast('danger', err.response?.data?.message || 'Failed to create group');
    } finally {
      setCreatingQuick(false);
    }
  };

  const handleSaveGroup = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    try {
      setSaving(true);
      if (editingGroup) {
        const res = await api.put(`/contact-groups/${editingGroup.id}`, formData);
        if (res.data?.success) {
          showToast('success', 'Contact group updated successfully!');
          setShowModal(false);
          fetchGroups();
        }
      } else {
        const res = await api.post('/contact-groups', formData);
        if (res.data?.success) {
          showToast('success', 'Contact group created successfully!');
          setShowModal(false);
          fetchGroups();
        }
      }
    } catch (err) {
      showToast('danger', err.response?.data?.message || 'Failed to save group');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!deletingGroup) return;
    try {
      setSaving(true);
      const res = await api.delete(`/contact-groups/${deletingGroup.id}`);
      if (res.data?.success) {
        showToast('success', `Group "${deletingGroup.name}" deleted successfully.`);
        setDeletingGroup(null);
        fetchGroups();
        if (activeGroupDetail?.group?.id === deletingGroup.id) {
          setActiveGroupDetail(null);
        }
      }
    } catch (err) {
      showToast('danger', err.response?.data?.message || 'Failed to delete group');
    } finally {
      setSaving(false);
    }
  };

  const openGroupDetail = async (groupId) => {
    try {
      setLoadingDetail(true);
      const res = await api.get(`/contact-groups/${groupId}`);
      if (res.data?.success) {
        setActiveGroupDetail(res.data.data);
      }
    } catch (err) {
      showToast('danger', 'Failed to load group members');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleRemoveMember = async (groupId, contactId, contactName) => {
    if (!window.confirm(`Remove ${contactName || 'this contact'} from the group?`)) return;
    try {
      const res = await api.delete(`/contact-groups/${groupId}/members/${contactId}`);
      if (res.data?.success) {
        showToast('success', 'Contact removed from group.');
        setActiveGroupDetail(res.data.data);
        fetchGroups();
      }
    } catch (err) {
      showToast('danger', err.response?.data?.message || 'Failed to remove member');
    }
  };

  const openAddMembersModal = async () => {
    if (!activeGroupDetail?.group) return;
    try {
      setLoadingContacts(true);
      setSelectedContactIds([]);
      setShowAddMembersModal(true);
      const res = await api.get('/contacts?limit=100');
      if (res.data?.success) {
        const currentMemberIds = (activeGroupDetail.members || []).map(m => m.id);
        const unassigned = (res.data.contacts || []).filter(c => !currentMemberIds.includes(c.id));
        setAvailableContacts(unassigned);
      }
    } catch (err) {
      showToast('danger', 'Failed to load contacts list');
    } finally {
      setLoadingContacts(false);
    }
  };

  const handleAddMembersSubmit = async () => {
    if (!selectedContactIds.length || !activeGroupDetail?.group) return;
    try {
      setAddingMembers(true);
      const res = await api.post(`/contact-groups/${activeGroupDetail.group.id}/members`, {
        contactIds: selectedContactIds
      });
      if (res.data?.success) {
        showToast('success', `${selectedContactIds.length} contact(s) added to group!`);
        setShowAddMembersModal(false);
        setActiveGroupDetail(res.data.data);
        fetchGroups();
      }
    } catch (err) {
      showToast('danger', err.response?.data?.message || 'Failed to add contacts');
    } finally {
      setAddingMembers(false);
    }
  };

  const filteredGroups = groups.filter(g =>
    g.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (g.description && g.description.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const totalPages = Math.max(1, Math.ceil(filteredGroups.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedGroups = filteredGroups.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="container-fluid py-2 pb-5">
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
        {/* Left Column: Contact Groups Card */}
        <div className="col-12 col-lg-8">
          <div className="bg-white rounded-4 border p-4 shadow-sm mb-4">
            <h2 className="fw-bold text-dark mb-3" style={{ fontSize: '18.5px' }}>
              Contact Groups
            </h2>

            {/* Inline Quick-Add Group Bar */}
            <form onSubmit={handleQuickCreateGroup} className="d-flex gap-2 mb-4">
              <input
                type="text"
                className="form-control"
                style={{ borderRadius: '8px', fontSize: '13.5px', height: '40px' }}
                placeholder="New group name"
                maxLength={100}
                value={quickGroupName}
                onChange={(e) => setQuickGroupName(e.target.value)}
              />
              <button
                type="submit"
                disabled={creatingQuick || !quickGroupName.trim()}
                className="btn fw-semibold d-inline-flex align-items-center gap-1 px-3"
                style={{
                  backgroundColor: '#22c55e',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '13.5px',
                  height: '40px',
                  whiteSpace: 'nowrap'
                }}
              >
                {creatingQuick ? (
                  <span className="spinner-border spinner-border-sm" role="status"></span>
                ) : (
                  <i className="bi bi-plus-lg"></i>
                )}
                <span>Add</span>
              </button>
            </form>

            {/* Table */}
            {loading ? (
              <div className="text-center py-5">
                <div className="spinner-border text-success" role="status"></div>
                <div className="text-muted small mt-2">Loading contact groups...</div>
              </div>
            ) : filteredGroups.length === 0 ? (
              <div className="text-center py-5 text-muted">
                <i className="bi bi-folder2-open fs-1 text-secondary d-block mb-2"></i>
                <div className="fw-semibold text-dark mb-1">No Contact Groups Found</div>
                <p className="small mb-0">Add your first group above to organize contacts for broadcasts.</p>
              </div>
            ) : (
              <>
                <div className="table-responsive">
                  <table className="table align-middle mb-0" style={{ fontSize: '13.5px' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f9fafb' }}>
                        <th className="fw-bold text-dark py-3 border-bottom">Name</th>
                        <th className="fw-bold text-dark py-3 border-bottom" style={{ width: '130px' }}>Contacts</th>
                        <th className="fw-bold text-dark py-3 border-bottom" style={{ width: '140px' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedGroups.map((group) => (
                        <tr key={group.id}>
                          <td className="py-3 text-dark fw-medium">{group.name}</td>
                          <td className="py-3 text-dark">{group.member_count || 0}</td>
                          <td className="py-3">
                            <div className="d-inline-flex align-items-center gap-3">
                              <button
                                type="button"
                                className="btn btn-sm p-1 border-0 bg-transparent text-success"
                                onClick={() => openGroupDetail(group.id)}
                                title={`Manage Members (${group.member_count || 0})`}
                              >
                                <i className="bi bi-people"></i>
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm p-1 border-0 bg-transparent text-success"
                                onClick={() => openEditModal(group)}
                                title="Edit Group"
                              >
                                <i className="bi bi-pencil"></i>
                              </button>
                              {canDelete && (
                                <button
                                  type="button"
                                  className="btn btn-sm p-1 border-0 bg-transparent text-danger"
                                  onClick={() => setDeletingGroup(group)}
                                  title="Delete Group"
                                >
                                  <i className="bi bi-trash"></i>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar */}
                <div className="d-flex align-items-center justify-content-center gap-2 pt-3">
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
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => setCurrentPage(pageNum)}
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '50%',
                        border: 'none',
                        backgroundColor: pageNum === safePage ? '#ecfdf5' : 'transparent',
                        color: pageNum === safePage ? '#16a34a' : '#6b7280',
                        fontWeight: pageNum === safePage ? 700 : 500,
                        fontSize: '13px'
                      }}
                    >
                      {pageNum}
                    </button>
                  ))}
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
              </>
            )}
          </div>

      {/* Selected Group Drawer / Detail Section */}
      {activeGroupDetail && (
        <div className="cg-card">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div className="d-flex align-items-center gap-2">
              <span
                className="rounded-circle d-inline-block"
                style={{ width: '14px', height: '14px', backgroundColor: activeGroupDetail.group.color || '#00a859' }}
              ></span>
              <h3 className="cg-card-title mb-0">
                {activeGroupDetail.group.name} ({activeGroupDetail.members.length} Members)
              </h3>
            </div>
            <div className="d-flex align-items-center gap-2">
              <button
                type="button"
                onClick={openAddMembersModal}
                className="cg-hero-btn-create py-2 px-3"
              >
                <i className="bi bi-person-plus-fill"></i>
                <span>Add Contacts to Group</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveGroupDetail(null)}
                className="btn-close"
                title="Close member view"
              ></button>
            </div>
          </div>

          <div className="table-responsive">
            <table className="table cf-table mb-0 align-middle">
              <thead>
                <tr>
                  <th>Contact Name</th>
                  <th>Phone Number</th>
                  <th>Email</th>
                  <th>Consent Status</th>
                  <th>Joined Group At</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {activeGroupDetail.members.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="text-center py-4 text-muted">
                      No contacts in this group yet. Click <strong>"Add Contacts to Group"</strong> above to assign contacts!
                    </td>
                  </tr>
                ) : (
                  activeGroupDetail.members.map(member => (
                    <tr key={member.id}>
                      <td>
                        <Link to={`/contacts/${member.hash_id || encodeHashId(member.id)}`} className="fw-semibold text-dark text-decoration-none">
                          {member.name || 'Anonymous Customer'}
                        </Link>
                      </td>
                      <td>
                        <code className="text-dark fw-bold">{member.phone}</code>
                      </td>
                      <td className="small text-muted">{member.email || '-'}</td>
                      <td>
                        {member.is_opted_in ? (
                          <span className="badge bg-success-subtle text-success border border-success-subtle">
                            Opted In
                          </span>
                        ) : (
                          <span className="badge bg-secondary-subtle text-secondary border">
                            Opted Out
                          </span>
                        )}
                      </td>
                      <td className="small text-muted">
                        {member.joined_at ? new Date(member.joined_at).toLocaleDateString() : 'N/A'}
                      </td>
                      <td className="text-end">
                        <button
                          onClick={() => handleRemoveMember(activeGroupDetail.group.id, member.id, member.name)}
                          className="btn btn-sm btn-outline-danger py-0 px-2"
                          title="Remove from group"
                        >
                          <i className="bi bi-x-lg"></i>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
        </div>

        {/* Right Column: What are groups for? */}
        <div className="col-12 col-lg-4">
          <div className="bg-white rounded-4 border p-4 shadow-sm">
            <h3 className="fw-bold text-dark d-flex align-items-center gap-2 mb-3" style={{ fontSize: '16px' }}>
              <i className="bi bi-info-circle text-success"></i>
              <span>What are groups for?</span>
            </h3>

            <p className="text-muted mb-3" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
              A group is the single folder a contact lives in. Each contact belongs to at most one group, which makes groups the natural way to split your audience into segments you send to separately.
            </p>

            <div className="mb-3">
              <div className="fw-bold text-dark mb-1" style={{ fontSize: '13.5px' }}>
                One group per contact
              </div>
              <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                Assigning a contact to a group replaces whatever group it was in before. If you need a contact to belong to several overlapping sets at once, use tags instead.
              </p>
            </div>

            <div className="mb-3">
              <div className="fw-bold text-dark mb-1" style={{ fontSize: '13.5px' }}>
                Where groups are used
              </div>
              <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                Pick a group when building a campaign to send only to that audience. Groups also filter the contact list, the CSV export and your contact reports.
              </p>
            </div>

            <div className="mb-3">
              <div className="fw-bold text-dark mb-1" style={{ fontSize: '13.5px' }}>
                Deleting is safe
              </div>
              <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                Deleting a group never deletes contacts. Everyone in it simply becomes ungrouped and stays in your contact list, so you can reassign them later.
              </p>
            </div>

            <div className="mb-3">
              <div className="fw-bold text-dark mb-1" style={{ fontSize: '13.5px' }}>
                Renaming
              </div>
              <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                A rename applies everywhere the group is used, immediately. Names must be unique within your company and can be up to 100 characters.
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
              Groups answer &ldquo;who is this contact?&rdquo; &mdash; one bucket each. Tags answer &ldquo;what else do we know about them?&rdquo; &mdash; as many as you like.
            </div>
          </div>
        </div>
      </div>

      {/* Create / Edit Group Modal */}
      {showModal && (
        <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <form onSubmit={handleSaveGroup}>
                <div className="modal-header">
                  <h5 className="modal-title fw-bold">
                    {editingGroup ? 'Edit Contact Group' : 'Create New Contact Group'}
                  </h5>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setShowModal(false)}
                  ></button>
                </div>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Group Name *</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. VIP Customers, Diwali Sale Leads, Wholesale"
                      value={formData.name}
                      onChange={e => setFormData({ ...formData, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Description</label>
                    <textarea
                      className="form-control"
                      rows="2"
                      placeholder="Brief note about the purpose of this group"
                      value={formData.description}
                      onChange={e => setFormData({ ...formData, description: e.target.value })}
                    ></textarea>
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Group Color Tag</label>
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      {PRESET_COLORS.map(c => (
                        <button
                          key={c}
                          type="button"
                          className="rounded-circle border-0 d-inline-block"
                          style={{
                            width: '28px',
                            height: '28px',
                            backgroundColor: c,
                            outline: formData.color === c ? '3px solid #000' : 'none',
                            outlineOffset: '2px',
                            cursor: 'pointer'
                          }}
                          onClick={() => setFormData({ ...formData, color: c })}
                        ></button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setShowModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn btn-cf-primary d-flex align-items-center gap-1"
                  >
                    <i className="bi bi-save"></i>
                    <span>{saving ? 'Saving...' : (editingGroup ? 'Update Group' : 'Create Group')}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingGroup && (
        <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header">
                <h5 className="modal-title fw-bold text-danger">Delete Contact Group</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setDeletingGroup(null)}
                ></button>
              </div>
              <div className="modal-body">
                <p className="text-muted mb-2">
                  Are you sure you want to delete the group <strong>"{deletingGroup.name}"</strong>?
                </p>
                <div className="small text-danger">
                  <i className="bi bi-exclamation-triangle-fill me-1"></i>
                  The group itself will be removed. Contacts belonging to this group will <strong>not</strong> be deleted from your database.
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setDeletingGroup(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDeleteGroup}
                  className="btn btn-danger"
                >
                  {saving ? 'Deleting...' : 'Confirm Delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Contacts Modal */}
      {showAddMembersModal && (
        <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content border-0 shadow">
              <div className="modal-header">
                <h5 className="modal-title fw-bold">
                  Add Contacts to "{activeGroupDetail?.group?.name}"
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowAddMembersModal(false)}
                ></button>
              </div>
              <div className="modal-body">
                {loadingContacts ? (
                  <div className="text-center py-4">
                    <div className="spinner-border text-success" role="status"></div>
                    <div className="text-muted small mt-2">Loading available contacts...</div>
                  </div>
                ) : availableContacts.length === 0 ? (
                  <div className="text-center py-4 text-muted">
                    All contacts in your workspace are already in this group or no contacts exist.
                  </div>
                ) : (
                  <div>
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <span className="small text-muted">Select contacts to assign:</span>
                      <button
                        type="button"
                        className="btn btn-xs btn-link text-decoration-none"
                        onClick={() => {
                          if (selectedContactIds.length === availableContacts.length) {
                            setSelectedContactIds([]);
                          } else {
                            setSelectedContactIds(availableContacts.map(c => c.id));
                          }
                        }}
                      >
                        {selectedContactIds.length === availableContacts.length ? 'Deselect All' : 'Select All'}
                      </button>
                    </div>

                    <div style={{ maxHeight: '320px', overflowY: 'auto' }} className="border rounded p-2">
                      {availableContacts.map(c => (
                        <div
                          key={c.id}
                          className="d-flex align-items-center justify-content-between p-2 border-bottom cursor-pointer hover-bg-light"
                          onClick={() => {
                            setSelectedContactIds(prev =>
                              prev.includes(c.id) ? prev.filter(x => x !== c.id) : [...prev, c.id]
                            );
                          }}
                        >
                          <div className="d-flex align-items-center gap-2">
                            <input
                              type="checkbox"
                              className="form-check-input mt-0"
                              checked={selectedContactIds.includes(c.id)}
                              onChange={() => {}}
                            />
                            <div>
                              <div className="fw-semibold text-dark">{c.name || 'Anonymous Customer'}</div>
                              <div className="small text-muted">{c.phone}</div>
                            </div>
                          </div>
                          <span className={`badge ${c.is_opted_in ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary'}`}>
                            {c.is_opted_in ? 'Opted In' : 'Opted Out'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setShowAddMembersModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={addingMembers || selectedContactIds.length === 0}
                  onClick={handleAddMembersSubmit}
                  className="btn btn-success d-flex align-items-center gap-1"
                >
                  <i className="bi bi-check-lg"></i>
                  <span>{addingMembers ? 'Adding...' : `Add Selected (${selectedContactIds.length})`}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

