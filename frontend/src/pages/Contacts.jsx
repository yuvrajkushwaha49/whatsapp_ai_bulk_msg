import React, { useState, useEffect, useRef } from 'react';
import { Link, useOutletContext, useNavigate, useLocation } from 'react-router-dom';
import api from '../services/api';
import AiwavoHeader from '../components/AiwavoHeader';
import LeadManagerView from '../components/LeadManagerView';
import { useAuth } from '../hooks/useAuth';
import { encodeHashId } from '../utils/hashId';

export default function Contacts() {
  const { user, isSuperAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isLeadsView = new URLSearchParams(location.search).get('view') === 'leads';

  // Tag & Group Dropdowns in Add Single Contact modal
  const [isTagDropdownOpen, setIsTagDropdownOpen] = useState(false);
  const tagDropdownRef = useRef(null);
  const [isGroupDropdownOpen, setIsGroupDropdownOpen] = useState(false);
  const groupDropdownRef = useRef(null);

  // Close tag/group dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (tagDropdownRef.current && !tagDropdownRef.current.contains(event.target)) {
        setIsTagDropdownOpen(false);
      }
      if (groupDropdownRef.current && !groupDropdownRef.current.contains(event.target)) {
        setIsGroupDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('action') === 'export') {
      navigate('/export', { replace: true });
    } else if (params.get('view') === 'tags') {
      navigate('/tags', { replace: true });
    } else if (params.get('view') === 'reports') {
      navigate('/contact-reports', { replace: true });
    }
  }, [location.search, navigate]);
  const isAgent = user?.role === 'agent';
  const canDelete = Boolean((isSuperAdmin && isSuperAdmin()) || user?.role === 'superadmin' || user?.role === 'owner');
  const outletContext = useOutletContext();
  const onToggleSidebar = outletContext?.onToggleSidebar;
  const [contacts, setContacts] = useState([]);
  const [tags, setTags] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('');
  const [optedInFilter, setOptedInFilter] = useState('');
  const [selectedContactIds, setSelectedContactIds] = useState([]);

  // Contacts Pagination State
  const [contactsPage, setContactsPage] = useState(1);
  const [contactsLimit, setContactsLimit] = useState(20);
  const [contactsPagination, setContactsPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [contactStats, setContactStats] = useState({ total: 0, optedIn: 0, unsubscribed: 0, suppressed: 0 });

  // Imported Excel & CSV Jobs State
  const [importJobs, setImportJobs] = useState([]);
  const [importLoading, setImportLoading] = useState(false);
  const [importPage, setImportPage] = useState(1);
  const [importLimit, setImportLimit] = useState(10);
  const [importPagination, setImportPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });

  // Add / Edit Contact Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingContact, setEditingContact] = useState(null);
  const [tagSearch, setTagSearch] = useState('');
  const [groupSearch, setGroupSearch] = useState('');
  const [newContact, setNewContact] = useState({
    name: '',
    phone: '',
    email: '',
    tag: '',
    tags: [],
    groupIds: [],
    consentProof: 'Explicit opt-in received from customer'
  });
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState({ type: '', text: '' });

  // Edit Tag Modal for Import Jobs
  const [editTagTargetJob, setEditTagTargetJob] = useState(null);
  const [newTagInput, setNewTagInput] = useState('');
  const [replaceOldTagOnContacts, setReplaceOldTagOnContacts] = useState(false);
  const [updatingTag, setUpdatingTag] = useState(false);

  // Delete Import Job Modal
  const [deleteTargetJob, setDeleteTargetJob] = useState(null);
  const [alsoDeleteContacts, setAlsoDeleteContacts] = useState(false);
  const [deletingJob, setDeletingJob] = useState(false);

  // Reset contacts page when filters change
  useEffect(() => {
    setContactsPage(1);
  }, [selectedTag, selectedGroup, optedInFilter]);

  // Fetch contacts whenever page, limit, or filters change
  useEffect(() => {
    fetchContacts();
  }, [contactsPage, contactsLimit, selectedTag, selectedGroup, optedInFilter]);

  // Fetch imported files whenever page or limit changes
  useEffect(() => {
    fetchImportJobs();
  }, [importPage, importLimit]);

  // Fetch available tags & groups once on mount
  useEffect(() => {
    fetchTags();
    fetchGroups();
  }, []);

  const fetchContacts = async () => {
    try {
      setLoading(true);
      const params = {
        page: contactsPage,
        limit: contactsLimit,
        search,
        tag: selectedTag,
        groupId: selectedGroup,
        optedIn: optedInFilter
      };
      const res = await api.get('/contacts', { params });
      if (res.data?.success) {
        setContacts(res.data.contacts || []);
        if (res.data.pagination) {
          setContactsPagination(res.data.pagination);
        }
        if (res.data.stats) {
          setContactStats(res.data.stats);
        }
      }
    } catch (err) {
      console.error('Failed to load contacts', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchImportJobs = async () => {
    try {
      setImportLoading(true);
      const res = await api.get('/imports', {
        params: { page: importPage, limit: importLimit }
      });
      if (res.data?.success) {
        const jobs = Array.isArray(res.data.data) ? res.data.data : res.data.jobs || [];
        setImportJobs(jobs);
        if (res.data.pagination) {
          setImportPagination(res.data.pagination);
        }
      }
    } catch (err) {
      console.error('Failed to load import jobs', err);
    } finally {
      setImportLoading(false);
    }
  };

  const fetchTags = async () => {
    try {
      const res = await api.get('/contacts/tags');
      if (res.data?.success) setTags(res.data.data || []);
    } catch (err) {
      console.error('Failed to load tags', err);
    }
  };

  const fetchGroups = async () => {
    try {
      const res = await api.get('/contact-groups');
      if (res.data?.success) setGroups(res.data.data || []);
    } catch (err) {
      console.error('Failed to load groups', err);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (contactsPage !== 1) {
      setContactsPage(1);
    } else {
      fetchContacts();
    }
  };

  const handleAddTagToNewContact = (tagName) => {
    const clean = String(tagName || '').trim();
    if (!clean) return;
    const current = newContact.tags || [];
    if (!current.includes(clean)) {
      const updated = [...current, clean];
      setNewContact({ ...newContact, tags: updated, tag: updated.join(', ') });
    }
  };

  const handleRemoveTagFromNewContact = (tagName) => {
    const current = newContact.tags || [];
    const updated = current.filter(t => t !== tagName);
    setNewContact({ ...newContact, tags: updated, tag: updated.join(', ') });
  };

  const handleToggleGroupForNewContact = (groupId) => {
    const numId = Number(groupId);
    const current = newContact.groupIds || [];
    const updated = current.includes(numId)
      ? current.filter(id => id !== numId)
      : [...current, numId];
    setNewContact({ ...newContact, groupIds: updated });
  };

  const openAddContactModal = () => {
    setEditingContact(null);
    setTagSearch('');
    setGroupSearch('');
    setIsTagDropdownOpen(false);
    setIsGroupDropdownOpen(false);
    setNewContact({
      name: '',
      phone: '',
      email: '',
      tag: '',
      tags: [],
      groupIds: [],
      consentProof: 'Explicit opt-in received from customer'
    });
    setShowAddModal(true);
  };

  const openEditContactModal = (contact) => {
    let parsedTags = [];
    if (Array.isArray(contact.tags)) {
      parsedTags = contact.tags.map(t => (typeof t === 'string' ? t : t?.name)).filter(Boolean);
    } else if (typeof contact.tags === 'string') {
      try {
        const arr = JSON.parse(contact.tags);
        if (Array.isArray(arr)) parsedTags = arr.map(t => (typeof t === 'string' ? t : t?.name)).filter(Boolean);
      } catch (_) {}
    }

    let parsedGroupIds = [];
    if (Array.isArray(contact.groups)) {
      parsedGroupIds = contact.groups.map(g => Number(g.id)).filter(Boolean);
    } else if (typeof contact.groups === 'string') {
      try {
        const arr = JSON.parse(contact.groups);
        if (Array.isArray(arr)) parsedGroupIds = arr.map(g => Number(g.id)).filter(Boolean);
      } catch (_) {}
    }

    setEditingContact(contact);
    setTagSearch('');
    setGroupSearch('');
    setIsTagDropdownOpen(false);
    setIsGroupDropdownOpen(false);
    setNewContact({
      name: contact.name || '',
      phone: contact.phone || '',
      email: contact.email || '',
      tag: parsedTags.join(', '),
      tags: parsedTags,
      groupIds: parsedGroupIds,
      consentProof: 'Explicit opt-in received from customer'
    });
    setShowAddModal(true);
  };

  const handleCreateContact = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedbackMsg({ type: '', text: '' });

    try {
      if (editingContact) {
        await api.put(`/contacts/${editingContact.hash_id || encodeHashId(editingContact.id)}`, {
          name: newContact.name,
          phone: newContact.phone,
          email: newContact.email,
          tags: newContact.tags,
          groupIds: newContact.groupIds
        });
        setFeedbackMsg({ type: 'success', text: 'Contact updated successfully!' });
      } else {
        await api.post('/contacts', newContact);
        setFeedbackMsg({ type: 'success', text: 'Contact created successfully!' });
      }
      setShowAddModal(false);
      setEditingContact(null);
      setTagSearch('');
      setGroupSearch('');
      setIsTagDropdownOpen(false);
      setIsGroupDropdownOpen(false);
      setNewContact({ name: '', phone: '', email: '', tag: '', tags: [], groupIds: [], consentProof: 'Explicit opt-in received from customer' });
      fetchContacts();
      fetchTags();
      fetchGroups();
    } catch (err) {
      setFeedbackMsg({
        type: 'danger',
        text: err.response?.data?.error?.message || err.response?.data?.message || (editingContact ? 'Failed to update contact' : 'Failed to create contact')
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleConsent = async (contactId, currentStatus) => {
    const newStatus = !currentStatus;
    const confirmMsg = newStatus 
      ? 'Are you sure you want to re-subscribe this contact with fresh verified consent?' 
      : 'Are you sure you want to mark this contact as Opted Out? They will immediately be suppressed from all marketing broadcasts.';

    if (!window.confirm(confirmMsg)) return;

    try {
      await api.patch(`/contacts/${contactId}/consent`, {
        optedIn: newStatus,
        reason: newStatus ? 'Verified consent re-acquired' : 'User requested unsubscribe via dashboard'
      });
      setFeedbackMsg({ type: 'success', text: 'Consent status updated in compliance records.' });
      fetchContacts();
    } catch (err) {
      setFeedbackMsg({ type: 'danger', text: 'Failed to update consent.' });
    }
  };

  const handleDelete = async (contactId) => {
    if (!window.confirm('Delete this contact record?')) return;
    try {
      await api.delete(`/contacts/${contactId}`);
      setFeedbackMsg({ type: 'success', text: 'Contact deleted.' });
      fetchContacts();
    } catch (err) {
      setFeedbackMsg({ type: 'danger', text: 'Failed to delete contact.' });
    }
  };

  // Change Tag Handlers
  const handleOpenEditTag = (job) => {
    setEditTagTargetJob(job);
    setNewTagInput(job.options?.batchTag || '');
    setReplaceOldTagOnContacts(false);
  };

  const handleSaveEditTag = async (e) => {
    e.preventDefault();
    if (!editTagTargetJob || !newTagInput.trim()) return;

    try {
      setUpdatingTag(true);
      const res = await api.patch(`/imports/${editTagTargetJob.id}/tag`, {
        newTag: newTagInput.trim(),
        replaceOldTag: replaceOldTagOnContacts
      });
      if (res.data?.success) {
        setFeedbackMsg({ type: 'success', text: res.data.message || 'Tag updated successfully!' });
        setEditTagTargetJob(null);
        fetchImportJobs();
        fetchContacts();
        fetchTags();
      }
    } catch (err) {
      setFeedbackMsg({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to update import tag' });
    } finally {
      setUpdatingTag(false);
    }
  };

  // Delete Import Job Handlers
  const handleConfirmDeleteJob = async () => {
    if (!deleteTargetJob) return;
    try {
      setDeletingJob(true);
      const res = await api.delete(`/imports/${deleteTargetJob.id}?deleteContacts=${alsoDeleteContacts}`);
      if (res.data?.success) {
        setFeedbackMsg({
          type: 'success',
          text: `Import "${deleteTargetJob.file_name}" deleted.${alsoDeleteContacts ? ` Removed ${res.data.deletedContactsCount || 0} associated contact(s).` : ''}`
        });
        setDeleteTargetJob(null);
        fetchImportJobs();
        fetchContacts();
      }
    } catch (err) {
      setFeedbackMsg({ type: 'danger', text: err.response?.data?.error?.message || 'Failed to delete import job' });
    } finally {
      setDeletingJob(false);
    }
  };

  const handleDownloadErrorReport = (jobId) => {
    window.open(`/api/imports/${jobId}/export-errors`, '_blank');
  };

  // KPI Metrics Calculation
  const totalContacts = contactStats.total || contactsPagination.total || contacts.length;
  const optedInCount = contactStats.optedIn ?? contacts.filter((c) => Boolean(c.is_opted_in)).length;
  const unsubscribedCount = contactStats.unsubscribed ?? contacts.filter((c) => !Boolean(c.is_opted_in)).length;
  const suppressedCount = contactStats.suppressed ?? contacts.filter((c) => !Boolean(c.is_opted_in) || c.status !== 'active').length;

  // Pagination helper calculations
  const contactsStart = contactsPagination.total === 0 ? 0 : (contactsPagination.page - 1) * contactsPagination.limit + 1;
  const contactsEnd = Math.min(contactsPagination.page * contactsPagination.limit, contactsPagination.total);

  const importsStart = importPagination.total === 0 ? 0 : (importPagination.page - 1) * importPagination.limit + 1;
  const importsEnd = Math.min(importPagination.page * importPagination.limit, importPagination.total);

  const getPageNumbers = (current, total) => {
    const pages = [];
    const maxVisible = 5;
    let start = Math.max(1, current - 2);
    let end = Math.min(total, start + maxVisible - 1);
    if (end - start < maxVisible - 1) {
      start = Math.max(1, end - maxVisible + 1);
    }
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  };

  const getAvatarStyle = (name) => {
    const firstLetter = (name || 'A').trim()[0]?.toUpperCase() || 'A';
    const palette = [
      { bg: '#dcfce7', text: '#16a34a' }, // green
      { bg: '#dcfce7', text: '#16a34a' }, // purple
      { bg: '#e0f2fe', text: '#0284c7' }, // blue
      { bg: '#ffedd5', text: '#ea580c' }, // orange
      { bg: '#fce7f3', text: '#db2777' }, // pink
      { bg: '#fef3c7', text: '#d97706' }  // amber
    ];
    const charCode = firstLetter.charCodeAt(0);
    return {
      letter: firstLetter,
      style: palette[charCode % palette.length]
    };
  };

  if (isLeadsView) {
    return <LeadManagerView canDelete={canDelete} />;
  }

  return (
    <div className="container-fluid py-2">
      {/* Feedback Alert */}
      {feedbackMsg.text && (
        <div className={`alert alert-${feedbackMsg.type} alert-dismissible fade show mb-3 shadow-sm`} role="alert">
          <div className="d-flex align-items-center gap-2">
            <i className={`bi ${feedbackMsg.type === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'} fs-5`}></i>
            <div>{feedbackMsg.text}</div>
          </div>
          <button type="button" className="btn-close" onClick={() => setFeedbackMsg({ type: '', text: '' })}></button>
        </div>
      )}

      <div className="bg-white rounded-4 border p-4 shadow-sm mb-4">
        {/* Header */}
        <div className="d-flex align-items-center justify-content-between gap-3 flex-wrap mb-3">
          <div className="d-flex align-items-baseline gap-2">
            <h2 className="fw-bold text-dark mb-0" style={{ fontSize: '18.5px' }}>
              All Contacts
            </h2>
            <span className="text-muted" style={{ fontSize: '13px' }}>
              {contactsPagination.total.toLocaleString()} contacts
            </span>
          </div>

          <button
            type="button"
            onClick={openAddContactModal}
            className="btn fw-semibold d-inline-flex align-items-center gap-1 px-3 py-2"
            style={{
              backgroundColor: '#22c55e',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              fontSize: '13.5px'
            }}
          >
            <i className="bi bi-plus-lg"></i>
            <span>Add Contact</span>
          </button>
        </div>

        {/* Filter Row */}
        <form onSubmit={handleSearchSubmit} className="d-flex flex-wrap gap-2 mb-4 align-items-center">
          <div className="position-relative" style={{ minWidth: '210px', flex: '1 1 210px', maxWidth: '240px' }}>
            <i
              className="bi bi-search text-muted position-absolute"
              style={{ left: '11px', top: '50%', transform: 'translateY(-50%)', fontSize: '13px' }}
            ></i>
            <input
              type="text"
              className="form-control form-control-sm"
              style={{ paddingLeft: '32px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
              placeholder="Search name or phone"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="form-select form-select-sm"
            style={{ width: 'auto', minWidth: '130px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
            value={selectedGroup}
            onChange={(e) => setSelectedGroup(e.target.value)}
          >
            <option value="">All Groups</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>

          <select
            className="form-select form-select-sm"
            style={{ width: 'auto', minWidth: '125px', borderRadius: '8px', height: '36px', fontSize: '13px' }}
            value={selectedTag}
            onChange={(e) => setSelectedTag(e.target.value)}
          >
            <option value="">All Tags</option>
            {tags.map((t) => (
              <option key={t.id || t.name} value={t.name}>
                {t.name}
              </option>
            ))}
          </select>
        </form>

        {/* Table */}
        <div className="table-responsive">
          <table className="table align-middle mb-0" style={{ fontSize: '13.5px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f9fafb' }}>
                <th className="py-3 border-bottom" style={{ width: '40px' }}>
                  <input
                    type="checkbox"
                    className="form-check-input"
                    checked={contacts.length > 0 && selectedContactIds.length === contacts.length}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedContactIds(contacts.map((c) => c.id));
                      } else {
                        setSelectedContactIds([]);
                      }
                    }}
                  />
                </th>
                <th className="fw-bold text-dark py-3 border-bottom">Name</th>
                <th className="fw-bold text-dark py-3 border-bottom">Phone</th>
                <th className="fw-bold text-dark py-3 border-bottom">Groups</th>
                <th className="fw-bold text-dark py-3 border-bottom">Tags</th>
                <th className="fw-bold text-dark py-3 border-bottom">Subscription</th>
                <th className="fw-bold text-dark py-3 border-bottom">Created</th>
                <th className="fw-bold text-dark py-3 border-bottom text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" className="text-center py-5">
                    <div className="spinner-border text-success" role="status"></div>
                    <div className="text-muted small mt-2">Loading contacts...</div>
                  </td>
                </tr>
              ) : contacts.length === 0 ? (
                <tr>
                  <td colSpan="8" className="text-center py-5 text-muted">
                    No contacts found matching your search. Add contacts manually or upload a CSV / Excel file!
                  </td>
                </tr>
              ) : (
                contacts.map((c) => {
                  const isOptedIn = Boolean(c.is_opted_in);
                  const isSubscribed = isOptedIn && c.status === 'active';
                  const isChecked = selectedContactIds.includes(c.id);
                  const createdStr = c.created_at
                    ? new Date(c.created_at).toLocaleString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true
                      })
                    : 'Ã¢â‚¬â€';

                  return (
                    <tr key={c.id}>
                      <td className="py-3">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedContactIds((prev) => [...prev, c.id]);
                            } else {
                              setSelectedContactIds((prev) => prev.filter((id) => id !== c.id));
                            }
                          }}
                        />
                      </td>
                      <td className="py-3 text-dark fw-medium">
                        {c.name || 'Anonymous Customer'}
                      </td>
                      <td className="py-3 text-dark">
                        {String(c.phone || '').replace(/^\+/, '')}
                      </td>
                      <td className="py-3">
                        <div className="d-flex flex-wrap gap-1">
                          {c.groups && c.groups.length > 0 ? (
                            c.groups.map((g) => (
                              <span
                                key={g.id || g.name}
                                className="badge fw-semibold px-2 py-1"
                                style={{
                                  backgroundColor: '#22c55e',
                                  color: '#ffffff',
                                  borderRadius: '6px',
                                  fontSize: '11.5px'
                                }}
                              >
                                {g.name}
                              </span>
                            ))
                          ) : (
                            <span className="text-muted">Ã¢â‚¬â€</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3">
                        <div className="d-flex flex-wrap gap-1">
                          {c.tags && c.tags.length > 0 ? (
                            c.tags.map((t) => (
                              <span
                                key={t.id || t.name}
                                className="badge fw-semibold px-2 py-1"
                                style={{
                                  backgroundColor: `${t.color || '#0d6efd'}20`,
                                  color: t.color || '#0d6efd',
                                  borderRadius: '6px',
                                  fontSize: '11.5px'
                                }}
                              >
                                {t.name}
                              </span>
                            ))
                          ) : (
                            <span className="text-muted">Ã¢â‚¬â€</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3">
                        <span
                          className="badge fw-semibold px-2 py-1"
                          style={{
                            backgroundColor: isSubscribed ? '#22c55e' : '#9ca3af',
                            color: '#ffffff',
                            borderRadius: '6px',
                            fontSize: '11.5px'
                          }}
                        >
                          {isSubscribed ? 'Subscribed' : 'Unsubscribed'}
                        </span>
                      </td>
                      <td className="py-3 text-secondary" style={{ whiteSpace: 'nowrap' }}>
                        {createdStr}
                      </td>
                      <td className="py-3 text-end">
                        <div className="d-inline-flex align-items-center justify-content-end gap-3">
                          <button
                            type="button"
                            onClick={() => openEditContactModal(c)}
                            className="btn btn-link p-0 border-0 text-decoration-none"
                            style={{ color: '#22c55e', fontSize: '1.05rem', lineHeight: 1 }}
                            title="Edit Contact"
                          >
                            <i className="bi bi-pencil"></i>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleConsent(c.id, isOptedIn)}
                            className="btn btn-link p-0 border-0 text-decoration-none"
                            style={{ color: isOptedIn ? '#f97316' : '#22c55e', fontSize: '1.05rem', lineHeight: 1 }}
                            title={isOptedIn ? 'Opt-Out (Mark as Unsubscribed)' : 'Opt-In (Restore Consent)'}
                          >
                            <i className={`bi ${isOptedIn ? 'bi-slash-circle' : 'bi-check-circle'}`}></i>
                          </button>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(c.id)}
                              className="btn btn-link p-0 border-0 text-decoration-none"
                              style={{ color: '#ef4444', fontSize: '1.05rem', lineHeight: 1 }}
                              title="Delete Contact"
                            >
                              <i className="bi bi-trash3"></i>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Contacts Pagination Footer */}
        <div className="cnt-pagination-footer">
          <div className="cnt-pagination-left">
            <span>
              Showing <strong>{contactsStart}</strong> to <strong>{contactsEnd}</strong> of <strong>{contactsPagination.total.toLocaleString()}</strong> contacts
            </span>
            <div className="d-flex align-items-center gap-1 ms-2">
              <label className="small text-muted mb-0">Rows:</label>
              <select
                className="cnt-pagination-select"
                value={contactsLimit}
                onChange={(e) => {
                  setContactsLimit(Number(e.target.value));
                  setContactsPage(1);
                }}
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>
          </div>

          <div className="cnt-pagination-buttons">
            <button
              type="button"
              className="cnt-btn-page"
              disabled={contactsPage <= 1}
              onClick={() => setContactsPage(p => Math.max(1, p - 1))}
              title="Previous Page"
            >
              <i className="bi bi-chevron-left me-1"></i> Prev
            </button>

            {getPageNumbers(contactsPagination.page, contactsPagination.totalPages).map(p => (
              <button
                key={p}
                type="button"
                className={`cnt-btn-page ${p === contactsPagination.page ? 'active' : ''}`}
                onClick={() => setContactsPage(p)}
              >
                {p}
              </button>
            ))}

            <button
              type="button"
              className="cnt-btn-page"
              disabled={contactsPage >= contactsPagination.totalPages}
              onClick={() => setContactsPage(p => Math.min(contactsPagination.totalPages, p + 1))}
              title="Next Page"
            >
              Next <i className="bi bi-chevron-right ms-1"></i>
            </button>
          </div>
        </div>
      </div>

      <div>

        {/* 5. Imported Excel & CSV Files Section with Pagination (Hidden for Support Agents) */}
        {!isAgent && (
          <div className="cnt-table-card mb-4">
            <div className="cnt-table-header-row">
            <div className="d-flex align-items-center gap-3">
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  background: '#ecfdf5',
                  color: '#059669',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.25rem'
                }}
              >
                <i className="bi bi-file-earmark-spreadsheet-fill"></i>
              </div>
              <div>
                <h5 className="cnt-table-title">Imported Excel & CSV Files ({importPagination.total.toLocaleString()})</h5>
                <span className="cnt-table-subtext">Background ingestion history, batch tags, audit logs, and rollback controls</span>
              </div>
            </div>

            <div className="d-flex align-items-center gap-2">
              <button
                type="button"
                onClick={fetchImportJobs}
                className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
                title="Refresh Imports History"
              >
                <i className="bi bi-arrow-clockwise"></i>
                <span className="d-none d-sm-inline">Refresh</span>
              </button>

              <Link
                to="/imports"
                className="btn btn-sm btn-success d-inline-flex align-items-center gap-1 fw-semibold px-3"
                title="Upload New Excel or CSV File"
              >
                <i className="bi bi-cloud-arrow-up-fill"></i>
                <span>Upload Excel / CSV</span>
              </Link>
            </div>
          </div>

          <div className="table-responsive">
            <table className="cnt-table align-middle">
              <thead>
                <tr>
                  <th>File Name</th>
                  <th>Format</th>
                  <th>Batch Tag</th>
                  <th>Total Rows</th>
                  <th>Imported / Updated</th>
                  <th>Failed / Ineligible</th>
                  <th>Status</th>
                  <th>Upload Date</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {importLoading ? (
                  <tr>
                    <td colSpan="9" className="text-center py-5">
                      <div className="spinner-border text-success" role="status"></div>
                      <div className="text-muted small mt-2">Loading import history...</div>
                    </td>
                  </tr>
                ) : importJobs.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="text-center py-5 text-muted">
                      No Excel or CSV files imported yet. Click <strong>"Upload Excel / CSV"</strong> above to ingest up to 100,000 contacts.
                    </td>
                  </tr>
                ) : (
                  importJobs.map((job) => {
                    const isXlsx = job.file_type === 'xlsx' || (job.file_name && job.file_name.endsWith('.xlsx'));
                    return (
                      <tr key={job.id}>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            <i className={`bi ${isXlsx ? 'bi-file-earmark-excel-fill text-success' : 'bi-file-earmark-text-fill text-primary'} fs-5`}></i>
                            <div>
                              <div className="fw-bold text-dark">{job.file_name}</div>
                              <div className="text-muted small">Job #{job.id}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className={`badge ${isXlsx ? 'bg-success-subtle text-success border border-success-subtle' : 'bg-primary-subtle text-primary border border-primary-subtle'} uppercase`}>
                            {job.file_type ? job.file_type.toUpperCase() : (isXlsx ? 'XLSX' : 'CSV')}
                          </span>
                        </td>
                        <td>
                          {job.options?.batchTag ? (
                            <span className="badge bg-primary-subtle text-primary border border-primary-subtle d-inline-flex align-items-center gap-1">
                              <i className="bi bi-tag-fill" style={{ fontSize: '10px' }}></i>
                              <span>{job.options.batchTag}</span>
                            </span>
                          ) : (
                            <span className="text-muted small fst-italic">No tag</span>
                          )}
                        </td>
                        <td>
                          <strong>{Number(job.total_rows || 0).toLocaleString()}</strong>
                        </td>
                        <td>
                          <span className="text-success fw-bold">
                            {Number(job.successful_rows || 0).toLocaleString()}
                          </span>
                        </td>
                        <td>
                          {Number(job.failed_rows || 0) > 0 ? (
                            <span className="text-danger fw-bold">
                              {Number(job.failed_rows).toLocaleString()}
                            </span>
                          ) : (
                            <span className="text-muted small">0</span>
                          )}
                        </td>
                        <td>
                          {job.status === 'processing' ? (
                            <span className="badge bg-primary d-inline-flex align-items-center gap-1">
                              <span className="spinner-border spinner-border-sm" style={{ width: '10px', height: '10px' }} role="status"></span>
                              Processing ({job.processed_rows || 0}/{job.total_rows || 0})
                            </span>
                          ) : job.status === 'pending' ? (
                            <span className="badge bg-secondary d-inline-flex align-items-center gap-1">
                              <i className="bi bi-clock"></i> Queued
                            </span>
                          ) : job.status === 'completed' ? (
                            <span className="badge bg-success">
                              <i className="bi bi-check-circle me-1"></i> Completed
                            </span>
                          ) : job.status === 'cancelled' ? (
                            <span className="badge bg-secondary">Cancelled</span>
                          ) : (
                            <span className="badge bg-danger">
                              <i className="bi bi-x-circle me-1"></i> Failed
                            </span>
                          )}
                        </td>
                        <td className="text-muted small">
                          {job.created_at ? new Date(job.created_at).toLocaleString() : 'N/A'}
                        </td>
                        <td className="text-end">
                          <div className="d-flex align-items-center justify-content-end gap-1">
                            {/* Change Tag button */}
                            <button
                              type="button"
                              onClick={() => handleOpenEditTag(job)}
                              className="btn btn-sm btn-outline-secondary p-1 px-2"
                              title="Change / Assign Tag to this Import"
                            >
                              <i className="bi bi-tag-fill me-1"></i>
                              <span className="small">Tag</span>
                            </button>

                            {/* Error report button if failures exist */}
                            {Number(job.failed_rows || 0) > 0 && (
                              <button
                                type="button"
                                onClick={() => handleDownloadErrorReport(job.id)}
                                className="btn btn-sm btn-outline-danger p-1 px-2"
                                title="Download Ineligible / Error Rows CSV"
                              >
                                <i className="bi bi-download me-1"></i>
                                <span className="small">Errors</span>
                              </button>
                            )}

                            {/* Delete import button (Only Owner / Super Admin) */}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteTargetJob(job);
                                  setAlsoDeleteContacts(false);
                                }}
                                className="btn btn-sm btn-outline-danger p-1 px-2"
                                title="Delete Import Job & Rollback Contacts"
                              >
                                <i className="bi bi-trash3"></i>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Imported Files Pagination Footer */}
          <div className="cnt-pagination-footer">
            <div className="cnt-pagination-left">
              <span>
                Showing <strong>{importsStart}</strong> to <strong>{importsEnd}</strong> of <strong>{importPagination.total.toLocaleString()}</strong> files
              </span>
              <div className="d-flex align-items-center gap-1 ms-2">
                <label className="small text-muted mb-0">Rows:</label>
                <select
                  className="cnt-pagination-select"
                  value={importLimit}
                  onChange={(e) => {
                    setImportLimit(Number(e.target.value));
                    setImportPage(1);
                  }}
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                </select>
              </div>
            </div>

            <div className="cnt-pagination-buttons">
              <button
                type="button"
                className="cnt-btn-page"
                disabled={importPage <= 1}
                onClick={() => setImportPage(p => Math.max(1, p - 1))}
                title="Previous Page"
              >
                <i className="bi bi-chevron-left me-1"></i> Prev
              </button>

              {getPageNumbers(importPagination.page, importPagination.totalPages).map(p => (
                <button
                  key={p}
                  type="button"
                  className={`cnt-btn-page ${p === importPagination.page ? 'active' : ''}`}
                  onClick={() => setImportPage(p)}
                >
                  {p}
                </button>
              ))}

              <button
                type="button"
                className="cnt-btn-page"
                disabled={importPage >= importPagination.totalPages}
                onClick={() => setImportPage(p => Math.min(importPagination.totalPages, p + 1))}
                title="Next Page"
              >
                Next <i className="bi bi-chevron-right ms-1"></i>
              </button>
            </div>
          </div>
        </div>
        )}

        {/* Change Past Import Tag Modal */}
        {editTagTargetJob && (
          <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1050 }}>
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '16px' }}>
                <div className="modal-header border-bottom">
                  <h5 className="modal-title fw-bold text-dark d-flex align-items-center gap-2">
                    <i className="bi bi-tag-fill text-primary"></i>
                    <span>Change Past Import Tag</span>
                  </h5>
                  <button
                    type="button"
                    className="btn-close"
                    disabled={updatingTag}
                    onClick={() => setEditTagTargetJob(null)}
                  ></button>
                </div>
                <form onSubmit={handleSaveEditTag}>
                  <div className="modal-body p-4">
                    <div className="p-3 bg-light rounded-3 mb-3 small border">
                      <div><strong>File Name:</strong> {editTagTargetJob.file_name}</div>
                      <div><strong>Current Tag:</strong> <span className="badge bg-secondary ms-1">{editTagTargetJob.options?.batchTag || 'None'}</span></div>
                      <div><strong>Total Contacts:</strong> {Number(editTagTargetJob.successful_rows || editTagTargetJob.total_rows || 0).toLocaleString()}</div>
                    </div>

                    <div className="mb-3">
                      <label className="form-label small fw-semibold text-dark">Naya Tag Select Karein ya Type Karein</label>
                      <input
                        type="text"
                        className="form-control mb-2"
                        placeholder="e.g. Festive_Offer, High_Value, November_Leads"
                        value={newTagInput}
                        onChange={(e) => setNewTagInput(e.target.value)}
                        autoFocus
                        required
                      />

                      {tags && tags.length > 0 && (
                        <div>
                          <div className="text-muted small mb-1">Existing Tags (Click to select):</div>
                          <div className="d-flex flex-wrap gap-1">
                            {tags.slice(0, 15).map(t => (
                              <button
                                key={t.id || t.name}
                                type="button"
                                onClick={() => setNewTagInput(t.name)}
                                className={`badge border text-decoration-none ${newTagInput.toLowerCase() === t.name.toLowerCase() ? 'bg-primary text-white border-primary' : 'bg-light text-dark border-secondary-subtle'}`}
                                style={{ cursor: 'pointer' }}
                              >
                                {t.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {editTagTargetJob.options?.batchTag && (
                      <div className="form-check p-3 bg-light rounded-2 border">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          id="replaceOldTagCheck"
                          checked={replaceOldTagOnContacts}
                          onChange={(e) => setReplaceOldTagOnContacts(e.target.checked)}
                        />
                        <label className="form-check-label small text-dark" htmlFor="replaceOldTagCheck">
                          Purana Tag (<code>{editTagTargetJob.options.batchTag}</code>) contacts se hata kar naya tag lagayein (Replace Tag)
                        </label>
                      </div>
                    )}
                  </div>

                  <div className="modal-footer border-top bg-light">
                    <button
                      type="button"
                      className="btn btn-secondary rounded-3"
                      disabled={updatingTag}
                      onClick={() => setEditTagTargetJob(null)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={updatingTag || !newTagInput.trim()}
                      className="btn btn-primary rounded-3 d-inline-flex align-items-center gap-1"
                    >
                      {updatingTag ? (
                        <>
                          <span className="spinner-border spinner-border-sm" role="status"></span>
                          <span>Updating Contacts...</span>
                        </>
                      ) : (
                        <>
                          <i className="bi bi-check2"></i>
                          <span>Save & Update Tag</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Delete Import Job Modal */}
        {deleteTargetJob && (
          <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1050 }}>
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '16px' }}>
                <div className="modal-header border-bottom">
                  <h5 className="modal-title fw-bold text-danger d-flex align-items-center gap-2">
                    <i className="bi bi-exclamation-triangle-fill"></i>
                    <span>Delete Import File Record</span>
                  </h5>
                  <button
                    type="button"
                    className="btn-close"
                    disabled={deletingJob}
                    onClick={() => setDeleteTargetJob(null)}
                  ></button>
                </div>
                <div className="modal-body p-4">
                  <p className="text-dark mb-3">
                    Kya aap <strong>"{deleteTargetJob.file_name}"</strong> (Job #{deleteTargetJob.id}) ko import history se delete karna chahte hain?
                  </p>

                  <div className="form-check p-3 bg-danger-subtle rounded-3 border border-danger-subtle mb-3">
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id="alsoDeleteContactsCheck"
                      checked={alsoDeleteContacts}
                      onChange={(e) => setAlsoDeleteContacts(e.target.checked)}
                    />
                    <label className="form-check-label text-dark small fw-semibold" htmlFor="alsoDeleteContactsCheck">
                      Is file se import hue saare contacts bhi Contacts list se delete karein (Rollback Contacts)
                    </label>
                    <div className="text-muted small mt-1" style={{ fontSize: '0.78rem' }}>
                      Agarka box uncheck rahega to sirf import queue ka record delete hoga, contacts database me surakshit rahenge.
                    </div>
                  </div>
                </div>
                <div className="modal-footer border-top bg-light">
                  <button
                    type="button"
                    className="btn btn-secondary rounded-3"
                    disabled={deletingJob}
                    onClick={() => setDeleteTargetJob(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deletingJob}
                    onClick={handleConfirmDeleteJob}
                    className="btn btn-danger rounded-3 d-inline-flex align-items-center gap-1"
                  >
                    {deletingJob ? (
                      <>
                        <span className="spinner-border spinner-border-sm" role="status"></span>
                        <span>Deleting...</span>
                      </>
                    ) : (
                      <>
                        <i className="bi bi-trash3-fill"></i>
                        <span>Confirm Delete</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Add Single Contact Modal */}
        {showAddModal && (
          <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '16px' }}>
                <div className="modal-header border-bottom">
                  <h5 className="modal-title fw-bold">{editingContact ? 'Edit Contact' : 'Add Single Contact'}</h5>
                  <button type="button" className="btn-close" onClick={() => { setShowAddModal(false); setEditingContact(null); }}></button>
                </div>
                <form onSubmit={handleCreateContact}>
                  <div className="modal-body p-4">
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">
                        Recipient WhatsApp Phone Number <span className="text-danger">*</span>
                      </label>
                      <div className="input-group">
                        <span className="input-group-text bg-white border-end-0 text-success">
                          <i className="bi bi-whatsapp"></i>
                        </span>
                        <span className="input-group-text bg-white text-dark fw-medium" style={{ fontSize: '0.88rem' }}>
                          India (+91)
                        </span>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="9876543210"
                          value={newContact.phone}
                          onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
                          required
                        />
                      </div>
                      <div className="form-text small text-muted">
                        Only Indian numbers (India +91). Automatically normalized to standard E.164 format.
                      </div>
                    </div>

                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Customer Full Name</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. Vikram Malhotra"
                        value={newContact.name}
                        onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
                      />
                    </div>

                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Email Address (Optional)</label>
                      <input
                        type="email"
                        className="form-control"
                        placeholder="vikram@example.com"
                        value={newContact.email}
                        onChange={(e) => setNewContact({ ...newContact, email: e.target.value })}
                      />
                    </div>

                    {/* Contact Tag (Optional) Dropdown with Search & Selection */}
                    <div className="mb-3" ref={tagDropdownRef} style={{ position: 'relative' }}>
                      <div className="d-flex align-items-center justify-content-between mb-1">
                        <label className="form-label small fw-semibold mb-0">Contact Tag (Optional)</label>
                        <span className="badge bg-light text-secondary border" style={{ fontSize: '0.72rem', fontWeight: 500 }}>Optional</span>
                      </div>

                      {/* Dropdown Trigger Box */}
                      <div
                        className="form-control d-flex align-items-center justify-content-between flex-wrap gap-1"
                        style={{
                          minHeight: '40px',
                          cursor: 'pointer',
                          background: '#ffffff',
                          borderColor: isTagDropdownOpen ? '#16a34a' : '#dee2e6',
                          boxShadow: isTagDropdownOpen ? '0 0 0 3px rgba(22, 163, 74, 0.15)' : 'none'
                        }}
                        onClick={() => setIsTagDropdownOpen(prev => !prev)}
                      >
                        <div className="d-flex align-items-center flex-wrap gap-1 flex-grow-1">
                          {newContact.tags && newContact.tags.length > 0 ? (
                            newContact.tags.map((tName, idx) => (
                              <span
                                key={idx}
                                className="badge d-inline-flex align-items-center gap-1 text-white shadow-xs"
                                style={{ backgroundColor: '#16a34a', fontSize: '0.76rem', borderRadius: '4px', padding: '0.24rem 0.5rem' }}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <i className="bi bi-tag-fill" style={{ fontSize: '0.65rem' }}></i>
                                <span>{tName}</span>
                                <span
                                  role="button"
                                  className="ms-1 fw-bold text-white opacity-75"
                                  style={{ cursor: 'pointer', fontSize: '0.85rem', lineHeight: 1 }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveTagFromNewContact(tName);
                                  }}
                                  title={`Remove ${tName}`}
                                >
                                  &times;
                                </span>
                              </span>
                            ))
                          ) : (
                            <span className="text-muted small">Select or search tags (Optional)...</span>
                          )}
                        </div>
                        <i className={`bi bi-chevron-${isTagDropdownOpen ? 'up' : 'down'} text-secondary ms-2 small`}></i>
                      </div>

                      {/* Dropdown Menu */}
                      {isTagDropdownOpen && (
                        <div
                          className="dropdown-menu show shadow-lg border w-100 p-0 mt-1"
                          style={{
                            position: 'absolute',
                            top: '100%',
                            left: 0,
                            zIndex: 1060,
                            borderRadius: '10px',
                            overflow: 'hidden'
                          }}
                        >
                          {/* Search Input inside Dropdown */}
                          <div className="p-2 border-bottom bg-light">
                            <div className="input-group input-group-sm">
                              <span className="input-group-text bg-white border-end-0">
                                <i className="bi bi-search text-muted"></i>
                              </span>
                              <input
                                type="text"
                                className="form-control border-start-0"
                                placeholder="Search tags or type new tag..."
                                value={tagSearch}
                                autoFocus
                                onChange={(e) => setTagSearch(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    if (tagSearch.trim()) {
                                      handleAddTagToNewContact(tagSearch.trim());
                                      setTagSearch('');
                                    }
                                  }
                                }}
                              />
                              {tagSearch.trim() && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm px-2 fw-semibold text-white"
                                  style={{ backgroundColor: '#16a34a', borderColor: '#16a34a' }}
                                  onClick={() => {
                                    handleAddTagToNewContact(tagSearch.trim());
                                    setTagSearch('');
                                  }}
                                >
                                  <i className="bi bi-plus-lg me-1"></i> Add
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Existing Tags Options List */}
                          <div style={{ maxHeight: '180px', overflowY: 'auto' }}>
                            {tags
                              .filter(t => {
                                const name = typeof t === 'string' ? t : (t?.name || '');
                                if (!tagSearch.trim()) return true;
                                return name.toLowerCase().includes(tagSearch.trim().toLowerCase());
                              })
                              .map((t, idx) => {
                                const tName = typeof t === 'string' ? t : (t?.name || '');
                                const isSelected = newContact.tags?.includes(tName);
                                return (
                                  <div
                                    key={t.id || idx}
                                    className={`dropdown-item d-flex align-items-center justify-content-between py-2 px-3 ${isSelected ? 'bg-light fw-bold text-primary' : 'text-dark'}`}
                                    style={{ cursor: 'pointer', fontSize: '0.82rem' }}
                                    onClick={() => {
                                      if (isSelected) {
                                        handleRemoveTagFromNewContact(tName);
                                      } else {
                                        handleAddTagToNewContact(tName);
                                      }
                                    }}
                                  >
                                    <div className="d-flex align-items-center gap-2">
                                      <i className={`bi bi-tag-fill ${isSelected ? 'text-primary' : 'text-secondary'}`}></i>
                                      <span>{tName}</span>
                                    </div>
                                    {isSelected && (
                                      <i className="bi bi-check-lg text-primary fw-bold fs-6"></i>
                                    )}
                                  </div>
                                );
                              })}

                            {/* If search query doesn't match any tag */}
                            {tagSearch.trim() &&
                              !tags.some(t => {
                                const name = typeof t === 'string' ? t : (t?.name || '');
                                return name.toLowerCase() === tagSearch.trim().toLowerCase();
                              }) && (
                                <div
                                  className="dropdown-item py-2 px-3 text-primary d-flex align-items-center gap-2 border-top"
                                  style={{ cursor: 'pointer', fontSize: '0.82rem', backgroundColor: '#f0fdf4' }}
                                  onClick={() => {
                                    handleAddTagToNewContact(tagSearch.trim());
                                    setTagSearch('');
                                  }}
                                >
                                  <i className="bi bi-plus-circle-fill"></i>
                                  <span>Create new tag: "<strong>{tagSearch.trim()}</strong>"</span>
                                </div>
                              )}

                            {tags.length === 0 && !tagSearch.trim() && (
                              <div className="text-center py-3 text-muted small">
                                No existing tags found. Type above to create a tag.
                              </div>
                            )}
                          </div>

                          {/* Footer Info */}
                          <div className="px-3 py-1 bg-light border-top d-flex align-items-center justify-content-between text-muted" style={{ fontSize: '0.72rem' }}>
                            <span>{newContact.tags?.length || 0} tag(s) selected</span>
                            <button
                              type="button"
                              className="btn btn-link p-0 text-decoration-none text-primary fw-semibold"
                              style={{ fontSize: '0.72rem' }}
                              onClick={() => setIsTagDropdownOpen(false)}
                            >
                              Done
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                  </div>

                  {/* Add to Groups (Optional) Dropdown */}
                  <div className="px-4 pb-4" style={{ marginTop: '-0.75rem' }}>
                    <div ref={groupDropdownRef} style={{ position: 'relative' }}>
                      <div className="d-flex align-items-center justify-content-between mb-1">
                        <label className="form-label small fw-semibold mb-0">Add to Groups (Optional)</label>
                        <span className="badge bg-light text-secondary border" style={{ fontSize: '0.72rem', fontWeight: 500 }}>Optional</span>
                      </div>

                      <div
                        className="form-control d-flex align-items-center justify-content-between flex-wrap gap-1"
                        style={{
                          minHeight: '40px',
                          cursor: 'pointer',
                          background: '#ffffff',
                          borderColor: isGroupDropdownOpen ? '#16a34a' : '#dee2e6',
                          boxShadow: isGroupDropdownOpen ? '0 0 0 3px rgba(22, 163, 74, 0.15)' : 'none'
                        }}
                        onClick={() => setIsGroupDropdownOpen(prev => !prev)}
                      >
                        <div className="d-flex align-items-center flex-wrap gap-1 flex-grow-1">
                          {newContact.groupIds && newContact.groupIds.length > 0 ? (
                            newContact.groupIds.map((gId) => {
                              const grp = groups.find(g => Number(g.id) === Number(gId));
                              const gName = grp?.name || `Group #${gId}`;
                              return (
                                <span
                                  key={gId}
                                  className="badge d-inline-flex align-items-center gap-1 text-white"
                                  style={{ backgroundColor: '#0f766e', fontSize: '0.76rem', borderRadius: '4px', padding: '0.24rem 0.5rem' }}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <i className="bi bi-collection-fill" style={{ fontSize: '0.65rem' }}></i>
                                  <span>{gName}</span>
                                  <span
                                    role="button"
                                    className="ms-1 fw-bold text-white opacity-75"
                                    style={{ cursor: 'pointer', fontSize: '0.85rem', lineHeight: 1 }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleGroupForNewContact(gId);
                                    }}
                                    title={`Remove ${gName}`}
                                  >
                                    &times;
                                  </span>
                                </span>
                              );
                            })
                          ) : (
                            <span className="text-muted small">Select contact groups (Optional)...</span>
                          )}
                        </div>
                        <i className={`bi bi-chevron-${isGroupDropdownOpen ? 'up' : 'down'} text-secondary ms-2 small`}></i>
                      </div>

                      {isGroupDropdownOpen && (
                        <div
                          className="dropdown-menu show shadow-lg border w-100 p-0 mt-1"
                          style={{
                            position: 'absolute',
                            top: '100%',
                            left: 0,
                            zIndex: 1060,
                            borderRadius: '10px',
                            overflow: 'hidden'
                          }}
                        >
                          <div className="p-2 border-bottom bg-light">
                            <div className="input-group input-group-sm">
                              <span className="input-group-text bg-white border-end-0">
                                <i className="bi bi-search text-muted"></i>
                              </span>
                              <input
                                type="text"
                                className="form-control border-start-0"
                                placeholder="Search contact groups..."
                                value={groupSearch}
                                onChange={(e) => setGroupSearch(e.target.value)}
                              />
                            </div>
                          </div>

                          <div style={{ maxHeight: '180px', overflowY: 'auto' }}>
                            {groups
                              .filter(g => !groupSearch.trim() || (g.name || '').toLowerCase().includes(groupSearch.trim().toLowerCase()))
                              .map((g) => {
                                const isSelected = newContact.groupIds?.includes(Number(g.id));
                                return (
                                  <div
                                    key={g.id}
                                    className={`dropdown-item d-flex align-items-center justify-content-between py-2 px-3 ${isSelected ? 'bg-light fw-bold text-success' : 'text-dark'}`}
                                    style={{ cursor: 'pointer', fontSize: '0.82rem' }}
                                    onClick={() => handleToggleGroupForNewContact(g.id)}
                                  >
                                    <div className="d-flex align-items-center gap-2">
                                      <i className={`bi bi-collection-fill ${isSelected ? 'text-success' : 'text-secondary'}`}></i>
                                      <span>{g.name}</span>
                                    </div>
                                    {isSelected && <i className="bi bi-check-lg text-success fw-bold fs-6"></i>}
                                  </div>
                                );
                              })}
                            {groups.length === 0 && (
                              <div className="text-center py-3 text-muted small">
                                No contact groups found.
                              </div>
                            )}
                          </div>

                          <div className="px-3 py-1 bg-light border-top d-flex align-items-center justify-content-between text-muted" style={{ fontSize: '0.72rem' }}>
                            <span>{newContact.groupIds?.length || 0} group(s) selected</span>
                            <button
                              type="button"
                              className="btn btn-link p-0 text-decoration-none text-success fw-semibold"
                              style={{ fontSize: '0.72rem' }}
                              onClick={() => setIsGroupDropdownOpen(false)}
                            >
                              Done
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="modal-footer border-top bg-light">
                    <button type="button" className="btn btn-secondary" onClick={() => { setShowAddModal(false); setEditingContact(null); }}>
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="btn text-white fw-semibold px-3"
                      style={{ backgroundColor: '#0f766e', borderColor: '#0f766e' }}
                    >
                      {submitting ? 'Saving...' : (editingContact ? 'Save Changes' : 'Add Contact')}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
