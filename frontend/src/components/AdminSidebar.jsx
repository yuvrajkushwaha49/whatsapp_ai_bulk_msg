import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import iconImg from '../assets/icon.png';
import logoImg from '../utils/brandLogo';
import SwitchClientModal from './SwitchClientModal';
import '../styles/adminDashboard.css';

const ADMIN_NAV_SECTIONS = [
  {
    title: 'HOME',
    items: [
      { to: '/admin', icon: 'bi-house', name: 'Dashboard', key: 'dashboard' }
    ]
  },
  {
    title: 'COMPANIES',
    items: [
      { to: '/admin/tenants', icon: 'bi-building', name: 'All Companies', key: 'all-companies' },
      { to: '/admin/companies/add', icon: 'bi-plus-lg', name: 'Add Company', key: 'add-company' }
    ]
  },
  {
    title: 'PAYMENTS',
    items: [
      { to: '/admin/billing', icon: 'bi-wallet2', name: 'Payment List', key: 'payment-list' },
      { to: '/admin/billing?action=add', icon: 'bi-plus-lg', name: 'Add Payment', key: 'add-payment' }
    ]
  },
  {
    title: 'PLATFORM',
    items: [
      { to: '/admin/platform-users', icon: 'bi-people', name: 'Platform Users', key: 'platform-users' },
      { to: '/admin/contact-requests', icon: 'bi-inbox', name: 'Contact Requests', key: 'contact-requests' },
      { to: '/admin/numbers', icon: 'bi-diagram-3', name: 'Number Allocation', key: 'numbers' },
      // { to: '/admin/accounts', icon: 'bi-whatsapp', name: 'Raw Accounts', key: 'accounts' },
      { to: '/admin/ai-support', icon: 'bi-robot', name: 'AI Support Assistant', key: 'ai-support' }
    ]
  },
  {
    title: 'CONFIGURATIONS',
    items: [
      { to: '/admin/settings', icon: 'bi-grid', name: 'Overview', key: 'config-overview' },
      { to: '/admin/settings/ai', icon: 'bi-cpu', name: 'AI Models & Keys', key: 'config-ai' },
      { to: '/admin/settings/general', icon: 'bi-sliders', name: 'General', key: 'config-general' },
      { to: '/admin/meta', icon: 'bi-facebook', name: 'Meta Platform', key: 'meta-platform' },
      { to: '/admin/meta-monitoring', icon: 'bi-activity', name: 'Meta Monitoring', key: 'meta-monitoring' },
      { to: '/admin/settings/webhooks', icon: 'bi-lightning-charge', name: 'Webhooks', key: 'config-webhooks' },
      { to: '/admin/settings/email', icon: 'bi-envelope', name: 'Email Service', key: 'config-email' },
      { to: '/admin/settings/leads', icon: 'bi-funnel', name: 'Lead Management', key: 'config-leads' },
      { to: '/admin/settings/security', icon: 'bi-shield', name: 'Security', key: 'config-security' },
      { to: '/admin/settings/maintenance', icon: 'bi-wrench', name: 'Maintenance', key: 'config-maintenance' }
    ]
  },
  {
    title: 'ENGAGEMENT',
    items: [
      { to: '/admin/logs', icon: 'bi-clock-history', name: 'Audit Logs', key: 'audit-logs' }
    ]
  }
];

function isNavItemActive(item, location) {
  const path = location.pathname;
  const isAddAction = new URLSearchParams(location.search).get('action') === 'add';

  if (item.key === 'dashboard') {
    return path === '/admin' || path === '/admin/dashboard';
  }
  if (item.key === 'all-companies') {
    return (
      (path === '/admin/tenants' ||
        path === '/admin/businesses' ||
        path.startsWith('/admin/businesses/') ||
        path.startsWith('/admin/tenants/')) &&
      !isAddAction
    );
  }
  if (item.key === 'add-company') {
    return path === '/admin/companies/add' || ((path === '/admin/tenants' || path === '/admin/businesses') && isAddAction);
  }
  if (item.key === 'payment-list') {
    return path === '/admin/billing' && !isAddAction;
  }
  if (item.key === 'add-payment') {
    return path === '/admin/billing' && isAddAction;
  }
  if (item.key === 'config-overview') {
    return path === '/admin/settings' || path === '/admin/settings/overview';
  }
  return path === item.to;
}

export default function AdminSidebar({ isOpen, onClose, onToggle }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [showSwitchModal, setShowSwitchModal] = useState(false);

  const handleLinkClick = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 992 && onClose) {
      onClose();
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (_) {
      navigate('/login');
    }
  };

  return (
    <aside
      className={`sidebar admin-modern-sidebar ${isOpen ? 'show' : 'collapsed'}`}
      aria-label="Super Admin Navigation Sidebar"
    >
      {/* Brand Header */}
      <div className="sidebar-brand">
        <div
          className={`sidebar-brand-inner d-flex align-items-center ${!isOpen ? 'admin-sidebar-cursor-expand' : 'admin-sidebar-cursor-default'}`}
          onClick={!isOpen ? onToggle : undefined}
          title={!isOpen ? 'Click to expand sidebar' : undefined}
        >
          {isOpen ? (
            <div className="d-flex align-items-center gap-2">
              <img
                src={iconImg}
                alt="Aiveexa"
                className="sidebar-brand-icon-img"
                style={{ width: '32px', height: '32px', objectFit: 'contain', flexShrink: 0 }}
              />
              <img
                src={logoImg}
                alt="Aiveexa"
                className="sidebar-brand-logo-full"
                style={{ height: '30px', width: 'auto', maxWidth: '120px', objectFit: 'contain' }}
              />
              <span className="badge bg-success text-white fw-bold px-2 py-1" style={{ fontSize: '0.62rem' }}>
                ADMIN
              </span>
            </div>
          ) : (
            <img
              src={iconImg}
              alt="Aiveexa"
              className="sidebar-brand-icon-img"
            />
          )}
        </div>

        {/* Collapse / Expand Toggle Button */}
        <button
          type="button"
          className="sidebar-close-btn"
          onClick={onToggle || onClose}
          aria-label={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          title={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
        >
          <i className={`bi ${isOpen ? 'bi-chevron-left' : 'bi-chevron-right'}`}></i>
        </button>
      </div>

      {/* Scrollable Navigation Sections */}
      <div className="admin-sidebar-body-flex">
        <nav className="admin-nav-scroll" aria-label="Super Admin Sections">
          {ADMIN_NAV_SECTIONS.map((section) => (
            <div key={section.title} className="admin-nav-section">
              {isOpen && (
                <div className="admin-nav-group-title">{section.title}</div>
              )}
              <div className="admin-nav-list">
                {section.items.map((item) => {
                  const active = isNavItemActive(item, location);
                  return (
                    <Link
                      key={item.key}
                      to={item.to}
                      className={`admin-nav-link ${active ? 'active' : ''} ${!isOpen ? 'collapsed-link' : ''}`}
                      onClick={handleLinkClick}
                      title={!isOpen ? item.name : undefined}
                    >
                      <i className={`bi ${item.icon} admin-nav-icon`}></i>
                      {isOpen && <span className="admin-nav-label">{item.name}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Pinned Bottom Footer: Client Switcher + Admin Identity */}
        <div className="admin-sidebar-footer">
          {isOpen ? (
            <button
              type="button"
              onClick={() => setShowSwitchModal(true)}
              className="btn btn-sm w-100 d-flex align-items-center justify-content-center gap-2 admin-sidebar-workspace-btn mb-2"
              title="Switch to Client Workspace (Owner View)"
            >
              <i className="bi bi-box-arrow-up-right"></i>
              <span>Client Workspace</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowSwitchModal(true)}
              className="btn btn-sm w-100 d-flex align-items-center justify-content-center admin-sidebar-workspace-btn mb-2"
              title="Switch to Client Workspace"
            >
              <i className="bi bi-box-arrow-up-right"></i>
            </button>
          )}

          <div className="d-flex align-items-center justify-content-between pt-2 admin-sidebar-user-card">
            <div className="d-flex align-items-center gap-2 overflow-hidden">
              <div className="rounded-circle bg-success text-white fw-bold d-flex align-items-center justify-content-center flex-shrink-0 admin-sidebar-user-avatar">
                SA
              </div>
              {isOpen && (
                <div className="overflow-hidden">
                  <div className="small text-truncate admin-sidebar-user-name">SuperAdmin</div>
                  <div className="text-truncate admin-sidebar-user-email">{user?.email}</div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="btn btn-link p-1 admin-sidebar-logout-btn"
              title="Logout"
              aria-label="Logout"
            >
              <i className="bi bi-box-arrow-right fs-5"></i>
            </button>
          </div>
        </div>
      </div>

      {/* Switch Client Impersonation Modal */}
      <SwitchClientModal
        isOpen={showSwitchModal}
        onClose={() => setShowSwitchModal(false)}
      />
    </aside>
  );
}
