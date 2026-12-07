import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import tagsService from '../services/tags.service';
import { useAuth } from '../hooks/useAuth';
import { encodeHashId } from '../utils/hashId';
import '../styles/dashboard.css';

const PRESET_COLORS = [
  '#7c3aed', // Purple
  '#0d6efd', // Blue
  '#198754', // Green
  '#fd7e14', // Orange
  '#d63384', // Pink
  '#20c997', // Teal
  '#ffc107', // Yellow
  '#0dcaf0'  // Cyan
];

export default function Tags() {
  const { user, isSuperAdmin } = useAuth();
  const canDelete = Boolean((isSuperAdmin && isSuperAdmin()) || user?.role === 'superadmin' || user?.role === 'owner');

  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [quickTagName, setQuickTagName] = useState('');
  const [creatingQuick, setCreatingQuick] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  const [toastMsg, setToastMsg] = useState(null);

  // Create / Edit Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingTag, setEditingTag] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    color: '#7c3aed'
  });
  const [saving, setSaving] = useState(false);

  // Delete Confirm Modal State
  const [deletingTag, setDeletingTag] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetchTags();
  }, []);

  const showToast = (type, text) => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const fetchTags = async () => {
    try {
      setLoading(true);
      const res = await tagsService.getTags();
      if (res.success) {
        setTags(res.data || []);
      }
    } catch (err) {
      console.error('Failed to load contact tags:', err);
      showToast('danger', err.response?.data?.message || 'Failed to load contact tags');
    } finally {
      setLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditingTag(null);
    setFormData({ name: '', color: '#7c3aed' });
    setShowModal(true);
  };

  const openEditModal = (tag) => {
    setEditingTag(tag);
    setFormData({
      name: tag.name,
      color: tag.color || '#7c3aed'
    });
    setShowModal(true);
  };

  const handleQuickCreateTag = async (e) => {
    e.preventDefault();
    const trimmed = quickTagName.trim();
    if (!trimmed) return;
    try {
      setCreatingQuick(true);
      const res = await tagsService.createTag({ name: trimmed, color: '#22c55e' });
      if (res.success) {
        setQuickTagName('');
        showToast('success', `Tag "${trimmed}" created!`);
        fetchTags();
      }
    } catch (err) {
      showToast('danger', err.response?.data?.message || 'Failed to create tag');
    } finally {
      setCreatingQuick(false);
    }
  };

  const handleSaveTag = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    try {
      setSaving(true);
      if (editingTag) {
        const res = await tagsService.updateTag(editingTag.id, formData);
        if (res.success) {
          showToast('success', 'Contact tag updated successfully!');
          setShowModal(false);
          fetchTags();
        }
      } else {
        const res = await tagsService.createTag(formData);
        if (res.success) {
          showToast('success', 'New contact tag created!');
          setShowModal(false);
          fetchTags();
        }
      }
    } catch (err) {
      showToast('danger', err.response?.data?.message || 'Failed to save tag');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTag = async () => {
    if (!deletingTag) return;
    try {
      setDeleting(true);
      const res = await tagsService.deleteTag(deletingTag.id);
      if (res.success) {
        showToast('success', 'Contact tag deleted.');
        setDeletingTag(null);
        fetchTags();
      }
    } catch (err) {
      showToast('danger', err.response?.data?.message || 'Failed to delete tag');
    } finally {
      setDeleting(false);
    }
  };

  const filteredTags = tags.filter(t =>
    t.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPages = Math.max(1, Math.ceil(filteredTags.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTags = filteredTags.slice((safePage - 1) * pageSize, safePage * pageSize);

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
        {/* Left Column: Tags Card */}
        <div className="col-12 col-lg-8">
          <div className="bg-white rounded-4 border p-4 shadow-sm">
            <h2 className="fw-bold text-dark mb-3" style={{ fontSize: '18.5px' }}>
              Tags
            </h2>

            {/* Inline Quick-Add Tag Bar */}
            <form onSubmit={handleQuickCreateTag} className="d-flex gap-2 mb-4">
              <input
                type="text"
                className="form-control"
                style={{ borderRadius: '8px', fontSize: '13.5px', height: '40px' }}
                placeholder="New tag name"
                maxLength={100}
                value={quickTagName}
                onChange={(e) => setQuickTagName(e.target.value)}
              />
              <button
                type="submit"
                disabled={creatingQuick || !quickTagName.trim()}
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
                <div className="text-muted small mt-2">Loading contact tags...</div>
              </div>
            ) : filteredTags.length === 0 ? (
              <div className="text-center py-5 text-muted">
                <i className="bi bi-tag fs-1 text-secondary d-block mb-2"></i>
                <div className="fw-semibold text-dark mb-1">No Contact Tags Found</div>
                <p className="small mb-0">Add your first tag above to label and filter contacts.</p>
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
                      {paginatedTags.map((tag) => (
                        <tr key={tag.id}>
                          <td className="py-3 text-dark fw-medium">{tag.name}</td>
                          <td className="py-3 text-dark">{tag.contact_count || 0}</td>
                          <td className="py-3">
                            <div className="d-inline-flex align-items-center gap-3">
                              <Link
                                to={`/tags/${tag.hash_id || encodeHashId(tag.id)}`}
                                className="btn btn-sm p-1 border-0 bg-transparent text-success"
                                title={`Manage Contacts (${tag.contact_count || 0})`}
                              >
                                <i className="bi bi-people"></i>
                              </Link>
                              <button
                                type="button"
                                className="btn btn-sm p-1 border-0 bg-transparent text-success"
                                onClick={() => openEditModal(tag)}
                                title="Edit Tag"
                              >
                                <i className="bi bi-pencil"></i>
                              </button>
                              {canDelete && (
                                <button
                                  type="button"
                                  className="btn btn-sm p-1 border-0 bg-transparent text-danger"
                                  onClick={() => setDeletingTag(tag)}
                                  title="Delete Tag"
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
        </div>

        {/* Right Column: What are tags for? */}
        <div className="col-12 col-lg-4">
          <div className="bg-white rounded-4 border p-4 shadow-sm">
            <h3 className="fw-bold text-dark d-flex align-items-center gap-2 mb-3" style={{ fontSize: '16px' }}>
              <i className="bi bi-info-circle text-success"></i>
              <span>What are tags for?</span>
            </h3>

            <p className="text-muted mb-3" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
              A tag is a label you can stick on a contact, and one contact can carry as many as you like. That is the difference from a group, where each contact gets exactly one.
            </p>

            <div className="mb-3">
              <div className="fw-bold text-dark mb-1" style={{ fontSize: '13.5px' }}>
                Many tags per contact
              </div>
              <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                Because tags stack, they describe things a single folder cannot: where a contact came from, what they are interested in, whether they replied to a past campaign.
              </p>
            </div>

            <div className="mb-3">
              <div className="fw-bold text-dark mb-1" style={{ fontSize: '13.5px' }}>
                Where tags are used
              </div>
              <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                Filter the contact list by tag to find a slice of your audience, and narrow the CSV export to a single tag when you only need part of your list.
              </p>
            </div>

            <div className="mb-3">
              <div className="fw-bold text-dark mb-1" style={{ fontSize: '13.5px' }}>
                Deleting is safe
              </div>
              <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                Deleting a tag removes that label from every contact carrying it. No contacts are deleted &mdash; only the label disappears.
              </p>
            </div>

            <div className="mb-3">
              <div className="fw-bold text-dark mb-1" style={{ fontSize: '13.5px' }}>
                Renaming
              </div>
              <p className="text-muted mb-0" style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                A rename updates the tag on every contact at once. Names must be unique within your company and can be up to 100 characters.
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
              A good rule of thumb: if a contact could ever need two of them at the same time, it should be a tag rather than a group.
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* CREATE / EDIT TAG MODAL (Matching Contact Groups Modal) */}
      {/* ========================================================= */}
      {showModal && (
        <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <form onSubmit={handleSaveTag}>
                <div className="modal-header">
                  <h5 className="modal-title fw-bold">
                    {editingTag ? 'Edit Contact Tag' : 'Create New Contact Tag'}
                  </h5>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setShowModal(false)}
                  ></button>
                </div>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Tag Name *</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. VIP Customer, Lead, Warm Prospect"
                      value={formData.name}
                      onChange={e => setFormData({ ...formData, name: e.target.value })}
                      required
                      autoFocus
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Tag Color</label>
                    <div className="d-flex align-items-center gap-2 flex-wrap mb-2">
                      {PRESET_COLORS.map(c => (
                        <button
                          key={c}
                          type="button"
                          className="rounded-circle border-0 d-inline-block"
                          style={{
                            width: '28px',
                            height: '28px',
                            backgroundColor: c,
                            outline: formData.color.toLowerCase() === c.toLowerCase() ? '3px solid #000' : 'none',
                            outlineOffset: '2px',
                            cursor: 'pointer'
                          }}
                          onClick={() => setFormData({ ...formData, color: c })}
                        ></button>
                      ))}
                    </div>

                    <div className="d-flex align-items-center gap-2 mt-2">
                      <input
                        type="color"
                        className="form-control form-control-color"
                        value={formData.color}
                        onChange={e => setFormData({ ...formData, color: e.target.value })}
                        title="Pick custom hex color"
                      />
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        style={{ maxWidth: '110px' }}
                        value={formData.color}
                        onChange={e => setFormData({ ...formData, color: e.target.value })}
                      />
                    </div>
                  </div>

                  {/* Live Preview */}
                  <div className="p-3 bg-light rounded-3 text-center border">
                    <div className="small text-muted mb-2">Tag Preview:</div>
                    <span
                      className="cg-group-badge"
                      style={{
                        backgroundColor: `${formData.color}15`,
                        color: formData.color,
                        borderColor: `${formData.color}40`,
                        fontSize: '0.9rem',
                        padding: '0.35rem 0.85rem'
                      }}
                    >
                      <i className="bi bi-tag-fill me-1"></i>
                      <span>{formData.name.trim() || 'Sample Tag'}</span>
                    </span>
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
                    className="btn btn-cf-primary d-flex align-items-center gap-1 text-white"
                    style={{ backgroundColor: '#7c3aed', borderColor: '#7c3aed' }}
                  >
                    <i className="bi bi-save"></i>
                    <span>{saving ? 'Saving...' : (editingTag ? 'Update Tag' : 'Create Tag')}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* DELETE TAG CONFIRM MODAL (Matching Contact Groups Modal) */}
      {/* ========================================================= */}
      {deletingTag && (
        <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header">
                <h5 className="modal-title fw-bold text-danger">Delete Contact Tag</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setDeletingTag(null)}
                ></button>
              </div>
              <div className="modal-body">
                <p className="text-muted mb-2">
                  Are you sure you want to delete the tag <strong>"{deletingTag.name}"</strong>?
                </p>
                <div className="small text-danger">
                  <i className="bi bi-exclamation-triangle-fill me-1"></i>
                  The tag will be removed from all assigned contacts. Contacts belonging to this tag will <strong>not</strong> be deleted from your database.
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setDeletingTag(null)}
                  disabled={deleting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={handleDeleteTag}
                  disabled={deleting}
                >
                  {deleting ? 'Deleting...' : 'Delete Tag'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
