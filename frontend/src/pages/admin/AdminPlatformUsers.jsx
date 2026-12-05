import React, { useState, useEffect } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import AiwavoHeader from '../../components/AiwavoHeader';
import '../../styles/adminDashboard.css';

export default function AdminPlatformUsers() {
  const { onToggleSidebar } = useOutletContext() || {};
  const navigate = useNavigate();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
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

  const handleToggleUserStatus = async (userItem) => {
    const next = userItem.status === 'active' ? 'suspended' : 'active';
    if (!window.confirm(`Change status of ${userItem.email} to "${next}"?`)) return;
    try {
      await api.patch(`/admin/platform-users/${userItem.id}/status`, { status: next });
      setFeedback({ type: 'success', text: `User ${userItem.email} marked as ${next}` });
      fetchUsers();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.response?.data?.message || 'Failed to update user status' });
    }
  };

  const filtered = users.filter(u => {
    const q = search.toLowerCase().trim();
    const matchesSearch = !q || (
      (u.name && u.name.toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q)) ||
      (u.company_name && u.company_name.toLowerCase().includes(q))
    );
    const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  return (
    <div>
      <AiwavoHeader
        title="Platform Users"
        subtitle="Directory of all SuperAdmins, Company Owners, Admins, Marketers & Agents"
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
            <h5 className="company-dir-heading">Platform Users ({filtered.length})</h5>
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={fetchUsers} title="Refresh">
              <i className="bi bi-arrow-clockwise"></i>
            </button>
          </div>

          <div className="company-filter-row">
            <div className="company-search-wrap">
              <i className="bi bi-search"></i>
              <input
                id="platform-user-search"
                name="platformUserSearch"
                type="text"
                className="company-search-input"
                placeholder="Search by name, email or company"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              id="platform-user-role-filter"
              name="roleFilter"
              className="form-select company-filter-select"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="ALL">All Roles</option>
              <option value="superadmin">SuperAdmin</option>
              <option value="owner">Owner</option>
              <option value="admin">Admin</option>
              <option value="marketer">Marketer</option>
              <option value="agent">Agent</option>
            </select>
          </div>

          <div className="table-responsive">
            <table className="table company-table align-middle" style={{ minWidth: '820px' }}>
              <thead>
                <tr>
                  <th>User Name</th>
                  <th>Email</th>
                  <th>Company</th>
                  <th>Role</th>
                  <th>Verified</th>
                  <th>Status</th>
                  <th>Joined</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="8" className="text-center py-5">
                      <div className="spinner-border text-success" role="status"></div>
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="text-center py-5 text-muted">No users found.</td>
                  </tr>
                ) : (
                  filtered.map(u => (
                    <tr key={u.id}>
                      <td className="fw-semibold text-dark">{u.name}</td>
                      <td>{u.email}</td>
                      <td>
                        {u.business_id ? (
                          <span
                            className="company-name-link"
                            role="button"
                            onClick={() => navigate(`/admin/businesses/${u.business_id}`)}
                          >
                            {u.company_name}
                          </span>
                        ) : (
                          <span className="text-muted">{u.company_name}</span>
                        )}
                      </td>
                      <td>
                        <span className="badge bg-info-subtle text-info-emphasis border text-uppercase" style={{ fontSize: '11px' }}>
                          {u.role}
                        </span>
                      </td>
                      <td>
                        <span className={`company-pill ${u.is_email_verified ? 'green' : 'amber'}`}>
                          {u.is_email_verified ? 'Verified' : 'Pending'}
                        </span>
                      </td>
                      <td>
                        <span className={`company-pill ${u.status === 'active' ? 'green' : 'red'}`}>
                          {u.status === 'active' ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="small text-muted">
                        {u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}
                      </td>
                      <td className="text-end">
                        {u.role !== 'superadmin' && (
                          <button
                            type="button"
                            className={`btn btn-sm ${u.status === 'active' ? 'btn-outline-danger' : 'btn-outline-success'}`}
                            onClick={() => handleToggleUserStatus(u)}
                          >
                            {u.status === 'active' ? 'Suspend' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
