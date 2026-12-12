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

  // Group Details Modal / Manage Members Modal
  const [activeGroupDetail, setActiveGroupDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [manageExpanded, setManageExpanded] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [memberPage, setMemberPage] = useState(1);
  const [memberPageSize, setMemberPageSize] = useState(25);
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [bulkActionLoading, setBulkActionLoading] = useState(false);

  // Move / Merge Target Group Modal
  const [targetGroupAction, setTargetGroupAction] = useState(null); // { mode: 'move' | 'merge' }
  const [targetGroupId, setTargetGroupId] = useState('');

  // Add Contacts to Group Modal
  const [showAddMembersModal, setShowAddMembersModal] = useState(false);
  const [availableContacts, setAvailableContacts] = useState([]);
  const [addContactSearch, setAddContactSearch] = useState('');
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
      setMemberSearch('');
      setMemberPage(1);
      setSelectedMemberIds([]);
      setManageExpanded(false);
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

  const handleBulkRemoveMembers = async () => {
    if (!activeGroupDetail?.group || selectedMemberIds.length === 0) return;
    try {
      setBulkActionLoading(true);
      const res = await api.post(`/contact-groups/${activeGroupDetail.group.id}/members/remove`, {
        contactIds: selectedMemberIds
      });
      if (res.data?.success) {
        showToast('success', `${selectedMemberIds.length} contact(s) removed from group.`);
        setSelectedMemberIds([]);
        setActiveGroupDetail(res.data.data);
        fetchGroups();
      }
    } catch (err) {
      showToast('danger', err.response?.data?.message || 'Failed to remove members');
    } finally {
      setBulkActionLoading(false);
    }
  };

  const openTargetGroupPicker = (mode) => {
    const otherGroups = groups.filter(g => g.id !== activeGroupDetail?.group?.id);
    if (otherGroups.length === 0) {
      showToast('warning', 'Create another group first to move or merge contacts.');
      return;
    }
    setTargetGroupId(String(otherGroups[0].id));
    setTargetGroupAction({ mode });
  };

  const handleTargetGroupSubmit = async () => {
    if (!activeGroupDetail?.group || !targetGroupAction || !targetGroupId || selectedMemberIds.length === 0) return;
    const endpoint = targetGroupAction.mode === 'move' ? 'move' : 'merge';
    try {
      setBulkActionLoading(true);
      const res = await api.post(`/contact-groups/${activeGroupDetail.group.id}/members/${endpoint}`, {
        contactIds: selectedMemberIds,
        targetGroupId: Number(targetGroupId)
      });
      if (res.data?.success) {
        const verb = targetGroupAction.mode === 'move' ? 'moved' : 'merged';
        showToast('success', `${selectedMemberIds.length} contact(s) ${verb} successfully!`);
        setTargetGroupAction(null);
        setSelectedMemberIds([]);
        setActiveGroupDetail(res.data.data);
        fetchGroups();
      }
    } catch (err) {
      showToast('danger', err.response?.data?.message || `Failed to ${targetGroupAction.mode} members`);
    } finally {
      setBulkActionLoading(false);
    }
  };

  const openAddMembersModal = async () => {
    if (!activeGroupDetail?.group) return;
    try {
      setLoadingContacts(true);
      setSelectedContactIds([]);
      setAddContactSearch('');
      setShowAddMembersModal(true);
      const res = await api.get('/contacts?limit=500');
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
          className={`alert alert-${toastMsg.type} alert-dismissible fade show shadow-sm position-fixed top-0 end-0 m-3`}
          role="alert"
          style={{ maxWidth: '420px', zIndex: 9999 }}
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

      {/* Manage Group Modal (replaces inline card) */}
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

      {/* Manage Group Modal */}
      {activeGroupDetail && (() => {
        const allMembers = activeGroupDetail.members || [];
        const q = memberSearch.trim().toLowerCase();
        const filteredMembers = q
          ? allMembers.filter(m =>
              (m.name || '').toLowerCase().includes(q) ||
              (m.phone || '').toLowerCase().includes(q) ||
              (m.other_groups || '').toLowerCase().includes(q)
            )
          : allMembers;
        const mTotalPages = Math.max(1, Math.ceil(filteredMembers.length / memberPageSize));
        const mSafePage = Math.min(memberPage, mTotalPages);
        const pagedMembers = filteredMembers.slice((mSafePage - 1) * memberPageSize, mSafePage * memberPageSize);
        const allPagedSelected = pagedMembers.length > 0 && pagedMembers.every(m => selectedMemberIds.includes(m.id));

        return (
          <div
            className="modal fade show d-block"
            tabIndex="-1"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.5)', zIndex: 1050 }}
          >
            <div
              className={`modal-dialog modal-dialog-centered ${manageExpanded ? 'modal-xl' : 'modal-lg'}`}
              style={manageExpanded ? { maxWidth: '94vw' } : undefined}
            >
              <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '14px' }}>
                {/* Header */}
                <div className="modal-header border-bottom-0 pb-2 pt-4 px-4">
                  <h5 className="modal-title fw-bold text-dark" style={{ fontSize: '1.1rem' }}>
                    Manage &quot;{activeGroupDetail.group.name}&quot;
                  </h5>
                  <div className="d-flex align-items-center gap-2">
                    <button
                      type="button"
                      className="btn btn-link text-secondary p-1"
                      onClick={() => setManageExpanded(v => !v)}
                      title={manageExpanded ? 'Restore size' : 'Expand'}
                    >
                      <i className={`bi ${manageExpanded ? 'bi-arrows-angle-contract' : 'bi-arrows-angle-expand'}`}></i>
                    </button>
                    <button
                      type="button"
                      className="btn-close"
                      onClick={() => {
                        setActiveGroupDetail(null);
                        setSelectedMemberIds([]);
                      }}
                      aria-label="Close"
                    ></button>
                  </div>
                </div>

                {/* Body */}
                <div className="modal-body px-4 pt-2 pb-4">
                  {/* Search + Member Count + Add Contacts Button */}
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                    <div className="position-relative" style={{ minWidth: '230px', maxWidth: '280px', flex: '1 1 230px' }}>
                      <i
                        className="bi bi-search position-absolute top-50 translate-middle-y text-muted"
                        style={{ left: '12px', fontSize: '0.85rem' }}
                      ></i>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Search in this group"
                        value={memberSearch}
                        onChange={(e) => {
                          setMemberSearch(e.target.value);
                          setMemberPage(1);
                        }}
                        style={{
                          paddingLeft: '34px',
                          height: '38px',
                          borderRadius: '8px',
                          borderColor: '#cbd5e1'
                        }}
                      />
                    </div>

                    <div className="d-flex align-items-center gap-3">
                      <span className="text-muted small">
                        {allMembers.length} member{allMembers.length === 1 ? '' : 's'}
                      </span>
                      <button
                        type="button"
                        onClick={openAddMembersModal}
                        className="btn btn-sm text-white fw-semibold px-3 d-inline-flex align-items-center gap-1"
                        style={{
                          backgroundColor: '#22c55e',
                          borderColor: '#22c55e',
                          height: '36px',
                          borderRadius: '8px'
                        }}
                      >
                        <i className="bi bi-plus-lg"></i>
                        <span>Add contacts</span>
                      </button>
                    </div>
                  </div>

                  {/* Bulk Selection Action Bar */}
                  {selectedMemberIds.length > 0 && (
                    <div
                      className="d-flex flex-wrap align-items-center gap-2 p-3 mb-3 rounded-3"
                      style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0' }}
                    >
                      <span className="small text-secondary fw-medium me-1">
                        {selectedMemberIds.length} selected
                      </span>
                      <button
                        type="button"
                        disabled={bulkActionLoading}
                        onClick={handleBulkRemoveMembers}
                        className="btn btn-sm d-inline-flex align-items-center gap-1 fw-medium"
                        style={{
                          color: '#ef4444',
                          border: '1px solid #fca5a5',
                          backgroundColor: '#ffffff',
                          borderRadius: '8px'
                        }}
                      >
                        <i className="bi bi-x"></i>
                        <span>Remove from group</span>
                      </button>
                      <button
                        type="button"
                        disabled={bulkActionLoading}
                        onClick={() => openTargetGroupPicker('move')}
                        className="btn btn-sm d-inline-flex align-items-center gap-1 fw-medium"
                        style={{
                          color: '#16a34a',
                          border: '1px solid #86efac',
                          backgroundColor: '#ffffff',
                          borderRadius: '8px'
                        }}
                      >
                        <i className="bi bi-arrow-right"></i>
                        <span>Move to another group</span>
                      </button>
                      <button
                        type="button"
                        disabled={bulkActionLoading}
                        onClick={() => openTargetGroupPicker('merge')}
                        className="btn btn-sm d-inline-flex align-items-center gap-1 fw-medium"
                        style={{
                          color: '#16a34a',
                          border: '1px solid #86efac',
                          backgroundColor: '#ffffff',
                          borderRadius: '8px'
                        }}
                      >
                        <i className="bi bi-copy"></i>
                        <span>Merge into another group</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedMemberIds([])}
                        className="btn btn-link btn-sm text-decoration-none fw-medium d-inline-flex align-items-center gap-1"
                        style={{ color: '#16a34a' }}
                      >
                        <i className="bi bi-x"></i>
                        <span>Clear</span>
                      </button>
                    </div>
                  )}

                  {/* Members Table */}
                  <div className="table-responsive border-top">
                    <table className="table mb-0 align-middle">
                      <thead>
                        <tr style={{ backgroundColor: '#f8fafc', fontSize: '0.82rem', color: '#334155' }}>
                          <th style={{ width: '44px' }} className="ps-3 py-2">
                            <input
                              type="checkbox"
                              className="form-check-input"
                              checked={allPagedSelected}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  const merged = Array.from(new Set([...selectedMemberIds, ...pagedMembers.map(m => m.id)]));
                                  setSelectedMemberIds(merged);
                                } else {
                                  const pagedIds = new Set(pagedMembers.map(m => m.id));
                                  setSelectedMemberIds(prev => prev.filter(id => !pagedIds.has(id)));
                                }
                              }}
                            />
                          </th>
                          <th className="py-2 fw-semibold">Name</th>
                          <th className="py-2 fw-semibold">Phone</th>
                          <th className="py-2 fw-semibold">Other groups</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedMembers.length === 0 ? (
                          <tr>
                            <td colSpan="4" className="text-center py-4 text-muted small">
                              {memberSearch.trim()
                                ? 'No matching contacts in this group.'
                                : 'No contacts in this group yet. Click "+ Add contacts" above to add members.'}
                            </td>
                          </tr>
                        ) : (
                          pagedMembers.map(member => {
                            const isSelected = selectedMemberIds.includes(member.id);
                            return (
                              <tr
                                key={member.id}
                                onClick={() => {
                                  setSelectedMemberIds(prev =>
                                    prev.includes(member.id)
                                      ? prev.filter(id => id !== member.id)
                                      : [...prev, member.id]
                                  );
                                }}
                                style={{
                                  cursor: 'pointer',
                                  backgroundColor: isSelected ? '#f0fdf4' : '#ffffff',
                                  color: isSelected ? '#16a34a' : '#334155',
                                  fontSize: '0.88rem'
                                }}
                              >
                                <td className="ps-3 py-2" onClick={(e) => e.stopPropagation()}>
                                  <input
                                    type="checkbox"
                                    className="form-check-input"
                                    checked={isSelected}
                                    style={isSelected ? { backgroundColor: '#22c55e', borderColor: '#22c55e' } : undefined}
                                    onChange={() => {
                                      setSelectedMemberIds(prev =>
                                        prev.includes(member.id)
                                          ? prev.filter(id => id !== member.id)
                                          : [...prev, member.id]
                                      );
                                    }}
                                  />
                                </td>
                                <td className="py-2 fw-medium" style={{ color: isSelected ? '#16a34a' : '#0f172a' }}>
                                  {member.name || 'Anonymous Customer'}
                                </td>
                                <td className="py-2" style={{ color: isSelected ? '#16a34a' : '#334155' }}>
                                  {member.phone}
                                </td>
                                <td className="py-2" style={{ color: '#64748b' }}>
                                  {member.other_groups ? member.other_groups : '—'}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination Footer */}
                  <div className="d-flex align-items-center justify-content-center gap-2 pt-3 mt-2 border-top">
                    <button
                      type="button"
                      className="btn btn-link btn-sm text-secondary text-decoration-none px-2"
                      disabled={mSafePage <= 1}
                      onClick={() => setMemberPage(1)}
                    >
                      &laquo;
                    </button>
                    <button
                      type="button"
                      className="btn btn-link btn-sm text-secondary text-decoration-none px-2"
                      disabled={mSafePage <= 1}
                      onClick={() => setMemberPage(p => Math.max(1, p - 1))}
                    >
                      &lsaquo;
                    </button>
                    <span
                      className="d-inline-flex align-items-center justify-content-center rounded-circle fw-semibold small"
                      style={{
                        width: '32px',
                        height: '32px',
                        backgroundColor: '#dcfce7',
                        color: '#15803d'
                      }}
                    >
                      {mSafePage}
                    </span>
                    <button
                      type="button"
                      className="btn btn-link btn-sm text-secondary text-decoration-none px-2"
                      disabled={mSafePage >= mTotalPages}
                      onClick={() => setMemberPage(p => Math.min(mTotalPages, p + 1))}
                    >
                      &rsaquo;
                    </button>
                    <button
                      type="button"
                      className="btn btn-link btn-sm text-secondary text-decoration-none px-2"
                      disabled={mSafePage >= mTotalPages}
                      onClick={() => setMemberPage(mTotalPages)}
                    >
                      &raquo;
                    </button>
                    <select
                      className="form-select form-select-sm ms-2"
                      style={{ width: '74px', borderRadius: '8px' }}
                      value={memberPageSize}
                      onChange={(e) => {
                        setMemberPageSize(Number(e.target.value));
                        setMemberPage(1);
                      }}
                    >
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Move / Merge Target Group Picker Modal */}
      {targetGroupAction && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)', zIndex: 1065 }}
        >
          <div className="modal-dialog modal-dialog-centered modal-sm">
            <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '14px' }}>
              <div className="modal-header border-bottom-0 pb-1">
                <h6 className="modal-title fw-bold">
                  {targetGroupAction.mode === 'move' ? 'Move to another group' : 'Merge into another group'}
                </h6>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setTargetGroupAction(null)}
                ></button>
              </div>
              <div className="modal-body pt-2">
                <p className="small text-muted mb-2">
                  {targetGroupAction.mode === 'move'
                    ? `Move ${selectedMemberIds.length} selected contact(s) out of "${activeGroupDetail?.group?.name}" into:`
                    : `Also add ${selectedMemberIds.length} selected contact(s) to:`}
                </p>
                <select
                  className="form-select form-select-sm"
                  value={targetGroupId}
                  onChange={(e) => setTargetGroupId(e.target.value)}
                >
                  {groups
                    .filter(g => g.id !== activeGroupDetail?.group?.id)
                    .map(g => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="modal-footer border-top-0 pt-1">
                <button
                  type="button"
                  className="btn btn-light btn-sm"
                  onClick={() => setTargetGroupAction(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={bulkActionLoading || !targetGroupId}
                  onClick={handleTargetGroupSubmit}
                  className="btn btn-sm text-white fw-semibold"
                  style={{ backgroundColor: '#22c55e', borderColor: '#22c55e' }}
                >
                  {bulkActionLoading ? 'Processing...' : targetGroupAction.mode === 'move' ? 'Move' : 'Merge'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Contacts Modal */}
      {showAddMembersModal && (() => {
        const q = addContactSearch.trim().toLowerCase();
        const filteredAvailable = q
          ? availableContacts.filter(c =>
              (c.name || '').toLowerCase().includes(q) ||
              (c.phone || '').toLowerCase().includes(q)
            )
          : availableContacts;
        const allFilteredSelected =
          filteredAvailable.length > 0 && filteredAvailable.every(c => selectedContactIds.includes(c.id));

        return (
          <div
            className="modal fade show d-block"
            tabIndex="-1"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)', zIndex: 1060 }}
          >
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '14px' }}>
                <div className="modal-header border-bottom-0 pt-4 px-4 pb-2">
                  <h5 className="modal-title fw-bold text-dark" style={{ fontSize: '1.05rem' }}>
                    Add contacts
                  </h5>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setShowAddMembersModal(false)}
                    aria-label="Close"
                  ></button>
                </div>
                <div className="modal-body px-4 pt-2 pb-4">
                  {/* Search contacts */}
                  <div className="position-relative mb-3">
                    <i
                      className="bi bi-search position-absolute top-50 translate-middle-y text-muted"
                      style={{ left: '12px', fontSize: '0.85rem' }}
                    ></i>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Search contacts"
                      value={addContactSearch}
                      onChange={(e) => setAddContactSearch(e.target.value)}
                      style={{ paddingLeft: '36px', height: '40px', borderRadius: '8px', borderColor: '#cbd5e1' }}
                    />
                  </div>

                  {loadingContacts ? (
                    <div className="text-center py-4">
                      <div className="spinner-border text-success" role="status"></div>
                      <div className="text-muted small mt-2">Loading contacts...</div>
                    </div>
                  ) : filteredAvailable.length === 0 ? (
                    <div className="text-center py-4 text-muted small border rounded-3">
                      {addContactSearch.trim()
                        ? 'No matching contacts found.'
                        : 'All contacts in your workspace are already in this group.'}
                    </div>
                  ) : (
                    <div className="border rounded-3 overflow-hidden">
                      <div style={{ maxHeight: '290px', overflowY: 'auto' }}>
                        <table className="table table-hover mb-0 align-middle">
                          <thead className="sticky-top bg-light" style={{ fontSize: '0.82rem' }}>
                            <tr>
                              <th style={{ width: '42px' }} className="ps-3 py-2">
                                <input
                                  type="checkbox"
                                  className="form-check-input"
                                  checked={allFilteredSelected}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedContactIds(
                                        Array.from(new Set([...selectedContactIds, ...filteredAvailable.map(c => c.id)]))
                                      );
                                    } else {
                                      const fIds = new Set(filteredAvailable.map(c => c.id));
                                      setSelectedContactIds(prev => prev.filter(id => !fIds.has(id)));
                                    }
                                  }}
                                />
                              </th>
                              <th className="py-2 fw-semibold">Name</th>
                              <th className="py-2 fw-semibold">Phone</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredAvailable.map(c => {
                              const checked = selectedContactIds.includes(c.id);
                              return (
                                <tr
                                  key={c.id}
                                  style={{ cursor: 'pointer', fontSize: '0.88rem' }}
                                  onClick={() => {
                                    setSelectedContactIds(prev =>
                                      prev.includes(c.id) ? prev.filter(x => x !== c.id) : [...prev, c.id]
                                    );
                                  }}
                                >
                                  <td className="ps-3 py-2" onClick={(e) => e.stopPropagation()}>
                                    <input
                                      type="checkbox"
                                      className="form-check-input"
                                      checked={checked}
                                      onChange={() => {
                                        setSelectedContactIds(prev =>
                                          prev.includes(c.id) ? prev.filter(x => x !== c.id) : [...prev, c.id]
                                        );
                                      }}
                                    />
                                  </td>
                                  <td className="py-2 text-dark">{c.name || 'Anonymous Customer'}</td>
                                  <td className="py-2 text-secondary">{c.phone}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div className="text-secondary mt-3 mb-2" style={{ fontSize: '0.78rem' }}>
                    {selectedContactIds.length} selected. Contacts keep every group they are already in.
                  </div>

                  <button
                    type="button"
                    disabled={addingMembers || selectedContactIds.length === 0}
                    onClick={handleAddMembersSubmit}
                    className="btn w-100 text-white fw-semibold py-2 d-flex align-items-center justify-content-center gap-2"
                    style={{
                      backgroundColor: selectedContactIds.length > 0 ? '#22c55e' : '#86efac',
                      borderColor: selectedContactIds.length > 0 ? '#22c55e' : '#86efac',
                      borderRadius: '8px'
                    }}
                  >
                    <i className="bi bi-check2"></i>
                    <span>{addingMembers ? 'Applying...' : 'Apply'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

