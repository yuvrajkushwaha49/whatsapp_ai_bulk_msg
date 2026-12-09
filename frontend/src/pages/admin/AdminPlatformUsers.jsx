import React, { useState, useEffect, useMemo } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import AiwavoHeader from '../../components/AiwavoHeader';
import '../../styles/adminDashboard.css';

function formatRoleLabel(role) {
  if (role === 'owner' || role === 'admin') return 'Company Admin';
  if (role === 'superadmin') return 'SuperAdmin';
  return 'Member';
}

function getRoleFilterBucket(role) {
  if (role === 'owner' || role === 'admin') return 'company_admin';
  if (role === 'superadmin') return 'superadmin';
  return 'member';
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

export default function AdminPlatformUsers() {
  const { onToggleSidebar } = useOutletContext() || {};
  const navigate = useNavigate();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [verificationFilter, setVerificationFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const res = await api.get('/admin/platform-users');
      if (res.data?.success) {
        setUsers(res.data.data || []);
      }
    } catch (err) {
      setFeedback({ type: 'danger', text: 'Failed to load platform users' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, companyFilter, roleFilter, statusFilter, verificationFilter, pageSize]);

  const companyOptions = useMemo(() => {
    const names = new Set();
    users.forEach(u => {
      if (u.company_name) names.add(u.company_name);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [users]);

  const handleToggleUserStatus = async (userItem) => {
    const isCurrentlyActive = userItem.status === 'active';
    const next = isCurrentlyActive ? 'suspended' : 'active';
    const label = isCurrentlyActive ? 'Paused' : 'Active';
    if (!window.confirm(`Change status of ${userItem.email} to "${label}"?`)) return;

    try {
      await api.patch(`/admin/platform-users/${userItem.id}/status`, { status: next });
      setFeedback({ type: 'success', text: `User ${userItem.email} updated to ${label}.` });
      fetchUsers();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to update user status' });
    }
  };

  const handleDeleteUser = async (userItem) => {
    if (!window.confirm(`Are you sure you want to permanently delete "${userItem.name}" (${userItem.email})?`)) {
      return;
    }

    try {
      await api.delete(`/admin/platform-users/${userItem.id}`);
      setFeedback({ type: 'success', text: `User "${userItem.email}" deleted.` });
      fetchUsers();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to delete user' });
    }
  };

  const filtered = users.filter(u => {
    const q = search.toLowerCase().trim();
    const matchesSearch = !q || (
      (u.name && u.name.toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q)) ||
      (u.company_name && u.company_name.toLowerCase().includes(q))
    );

    const matchesCompany = companyFilter === 'ALL' || u.company_name === companyFilter;
    const matchesRole = roleFilter === 'ALL' || getRoleFilterBucket(u.role) === roleFilter;

    const uStatus = (u.status || 'active').toLowerCase();
    const matchesStatus =
      statusFilter === 'ALL' ||
      (statusFilter === 'active' && uStatus === 'active') ||
      (statusFilter === 'paused' && uStatus !== 'active');

    const isVerified = Boolean(u.is_email_verified);
    const matchesVerification =
      verificationFilter === 'ALL' ||
      (verificationFilter === 'verified' && isVerified) ||
      (verificationFilter === 'pending' && !isVerified);

    return matchesSearch && matchesCompany && matchesRole && matchesStatus && matchesVerification;
  });

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const paginatedUsers = filtered.slice(startIndex, endIndex);

  const visiblePageNumbers = () => {
    const pages = [];
    const maxButtons = 5;
    let start = Math.max(1, safePage - 2);
    let end = Math.min(totalPages, start + maxButtons - 1);
    if (end - start < maxButtons - 1) start = Math.max(1, end - maxButtons + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  };

  return (
    <div>
      <AiwavoHeader
        title="Platform Users"
        subtitle="Manage all Company Admins, Members, Verification & Access across Companies"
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
          <div className="company-dir-top">
            <h5 className="company-dir-heading">Platform Users</h5>
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={fetchUsers} title="Refresh">
              <i className="bi bi-arrow-clockwise"></i>
            </button>
          </div>

          {/* 5 Inline Filters Row matching screenshot */}
          <div className="company-filter-row" style={{ gap: '8px' }}>
            <div className="company-search-wrap" style={{ width: '215px', flex: '0 1 215px' }}>
              <i className="bi bi-search"></i>
              <input
                id="platform-user-search"
                name="platformUserSearch"
                type="text"
                aria-label="Search name or email"
                className="company-search-input"
                placeholder="Search name or email"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              id="platform-user-company-filter"
              name="companyFilter"
              aria-label="Filter by company"
              className="form-select company-filter-select"
              style={{ minWidth: '140px', maxWidth: '170px', padding: '6px 28px 6px 10px' }}
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
            >
              <option value="ALL">All Companies</option>
              {companyOptions.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <select
              id="platform-user-role-filter"
              name="roleFilter"
              aria-label="Filter by role"
              className="form-select company-filter-select"
              style={{ minWidth: '115px', padding: '6px 28px 6px 10px' }}
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="ALL">All Roles</option>
              <option value="company_admin">Company Admin</option>
              <option value="member">Member</option>
              <option value="superadmin">SuperAdmin</option>
            </select>

            <select
              id="platform-user-status-filter"
              name="statusFilter"
              aria-label="Filter by status"
              className="form-select company-filter-select"
              style={{ minWidth: '125px', padding: '6px 28px 6px 10px' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
            </select>

            <select
              id="platform-user-verification-filter"
              name="verificationFilter"
              aria-label="Filter by verification"
              className="form-select company-filter-select"
              style={{ minWidth: '138px', padding: '6px 28px 6px 10px' }}
              value={verificationFilter}
              onChange={(e) => setVerificationFilter(e.target.value)}
            >
              <option value="ALL">All Verification</option>
              <option value="verified">Verified</option>
              <option value="pending">Pending</option>
            </select>
          </div>

          <div className="table-responsive">
            <table className="table company-table align-middle" style={{ minWidth: '860px' }}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Company</th>
                  <th>Verification</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th className="text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="8" className="text-center py-5">
                      <div className="spinner-border text-success" role="status"></div>
                    </td>
                  </tr>
                ) : paginatedUsers.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="text-center py-5 text-muted">
                      No users found matching your filters.
                    </td>
                  </tr>
                ) : (
                  paginatedUsers.map(u => {
                    const isVerified = Boolean(u.is_email_verified);
                    const isActive = (u.status || 'active') === 'active';
                    const isSuper = u.role === 'superadmin';

                    return (
                      <tr key={u.id}>
                        <td className="text-dark fw-medium">
                          <span
                            style={{ cursor: 'pointer', color: '#0c4a3e' }}
                            className="text-decoration-underline"
                            onClick={() => navigate(`/admin/platform-users/${u.id}`)}
                            title="Open User Detail & Navbar Access"
                          >
                            {u.name}
                          </span>
                        </td>
                        <td className="text-dark">{u.email}</td>
                        <td className="text-dark">{formatRoleLabel(u.role)}</td>
                        <td>
                          {u.business_id ? (
                            <span
                              className="text-dark"
                              style={{ cursor: 'pointer' }}
                              onClick={() => navigate(`/admin/businesses/${u.business_id}`)}
                              title="View Company"
                            >
                              {u.company_name}
                            </span>
                          ) : (
                            <span className="text-muted">{u.company_name}</span>
                          )}
                        </td>
                        <td>
                          <span className={`company-pill ${isVerified ? 'green' : 'amber'}`}>
                            {isVerified ? 'Verified' : 'Pending'}
                          </span>
                        </td>
                        <td>
                          <span className={`company-pill ${isActive ? 'green' : 'red'}`}>
                            {isActive ? 'Active' : 'Paused'}
                          </span>
                        </td>
                        <td>
                          <div className="company-created-cell">
                            {formatCreatedDate(u.created_at)}
                          </div>
                        </td>
                        <td className="text-center">
                          {isSuper ? (
                            <span className="text-muted small">—</span>
                          ) : (
                            <div className="company-actions-wrap">
                              <button
                                type="button"
                                className="company-action-icon-btn"
                                onClick={() => navigate(`/admin/platform-users/${u.id}`)}
                                title="User Detail & Navbar Feature Access"
                              >
                                <i className="bi bi-sliders"></i>
                              </button>
                              <button
                                type="button"
                                className={`company-action-icon-btn ${isActive ? 'pause' : 'play'}`}
                                onClick={() => handleToggleUserStatus(u)}
                                title={isActive ? 'Pause User' : 'Activate User'}
                              >
                                <i className={`bi ${isActive ? 'bi-pause' : 'bi-play'}`}></i>
                              </button>
                              <button
                                type="button"
                                className="company-action-icon-btn delete"
                                onClick={() => handleDeleteUser(u)}
                                title="Delete User"
                              >
                                <i className="bi bi-trash"></i>
                              </button>
                            </div>
                          )}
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
                  ? 'Showing 0 users'
                  : `Showing ${startIndex + 1} to ${endIndex} of ${totalItems} users`}
              </span>
              <div className="d-flex align-items-center gap-2">
                <label htmlFor="platform-users-rows-select" className="mb-0">Rows:</label>
                <select
                  id="platform-users-rows-select"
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
    </div>
  );
}
