import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';
import iconImg from '../assets/icon.png';
import logoImg from '../utils/brandLogo';
import '../styles/newNavbar.css';

function formatNotifTime(dateInput) {
  if (!dateInput) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(dateInput).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(dateInput).toLocaleDateString();
}

export default function Navbar({ onToggleSidebar, sidebarOpen }) {
  const { user, logout, isSuperAdmin } = useAuth();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const notifRef = useRef(null);
  const profileRef = useRef(null);

  const fetchNotifications = useCallback(async (showSpinner = false) => {
    try {
      if (showSpinner) setLoadingNotifs(true);
      const res = await api.get('/notifications');
      if (res.data?.success && res.data?.data) {
        const list = Array.isArray(res.data.data.notifications) ? res.data.data.notifications : [];
        const count = typeof res.data.data.unreadCount === 'number'
          ? res.data.data.unreadCount
          : list.filter((n) => !n.is_read).length;
        setNotifications(list);
        setUnreadNotifs(count);
      }
    } catch (_) {
      // Keep previous notifications on transient network error
    } finally {
      if (showSpinner) setLoadingNotifs(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications(false);
    const interval = setInterval(() => fetchNotifications(false), 30000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setShowProfileMenu(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleToggleNotifMenu = () => {
    const nextState = !showNotifMenu;
    setShowNotifMenu(nextState);
    if (nextState) {
      setShowProfileMenu(false);
      fetchNotifications(notifications.length === 0);
    }
  };

  const handleNotificationClick = async (notif) => {
    if (!notif.is_read) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n))
      );
      setUnreadNotifs((prev) => Math.max(0, prev - 1));
      api.patch(`/notifications/${notif.id}/read`).catch(() => {});
    }
    setShowNotifMenu(false);
    if (notif.link) {
      navigate(notif.link);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadNotifs === 0) return;
    try {
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadNotifs(0);
      await api.post('/notifications/read-all');
    } catch (_) {
      fetchNotifications(false);
    }
  };

  const handleClearAll = async () => {
    if (notifications.length === 0) return;
    try {
      setNotifications([]);
      setUnreadNotifs(0);
      await api.delete('/notifications');
    } catch (_) {
      fetchNotifications(false);
    }
  };

  const handleDeleteNotification = async (e, notif) => {
    e.stopPropagation();
    try {
      setNotifications((prev) => prev.filter((n) => n.id !== notif.id));
      if (!notif.is_read) {
        setUnreadNotifs((prev) => Math.max(0, prev - 1));
      }
      await api.delete(`/notifications/${notif.id}`);
    } catch (_) {
      fetchNotifications(false);
    }
  };

  const getNotifIconClass = (type) => {
    switch ((type || '').toLowerCase()) {
      case 'success':
        return { cls: 'success', icon: 'bi-check-circle-fill' };
      case 'warning':
        return { cls: 'warning', icon: 'bi-exclamation-triangle-fill' };
      case 'error':
      case 'danger':
        return { cls: 'error', icon: 'bi-x-circle-fill' };
      default:
        return { cls: 'info', icon: 'bi-info-circle-fill' };
    }
  };

  const userInitial = user?.name
    ? user.name.trim().charAt(0).toUpperCase()
    : (user?.email ? user.email.charAt(0).toUpperCase() : 'T');

  return (
    <header className="aiveexa-top-navbar">
      {/* Left side: Logo & Hamburger */}
      <div className="aiveexa-top-left">
        <Link to="/dashboard" className="aiveexa-brand-link">
          <img
            src={iconImg}
            alt="Aiveexa"
            className="aiveexa-brand-icon"
          />
          <img
            src={logoImg}
            alt="Aiveexa — Automate • Engage • Grow"
            className="aiveexa-brand-logo-text"
          />
        </Link>

        <button
          type="button"
          className="aiveexa-hamburger-btn"
          onClick={onToggleSidebar}
          aria-label="Toggle Sidebar"
          title={sidebarOpen ? 'Collapse menu' : 'Expand menu'}
        >
          <i className="bi bi-list"></i>
        </button>
      </div>

      {/* Right side: Notifications & User Avatar */}
      <div className="aiveexa-top-right">
        {/* Notification Bell + Dropdown */}
        <div ref={notifRef} className="aiwavo-notif-container">
          <button
            type="button"
            className="aiveexa-icon-btn aiveexa-notif-btn"
            title="Notifications"
            aria-label="Notifications"
            onClick={handleToggleNotifMenu}
          >
            <i className="bi bi-bell"></i>
            {unreadNotifs > 0 && (
              <span className="aiveexa-notif-badge">
                {unreadNotifs > 99 ? '99+' : unreadNotifs}
              </span>
            )}
          </button>

          {showNotifMenu && (
            <div className="aiwavo-notif-dropdown">
              <div className="aiwavo-notif-header">
                <div className="aiwavo-notif-title-wrap">
                  <h6 className="aiwavo-notif-title">Notifications</h6>
                  <span className={`aiwavo-notif-badge ${unreadNotifs > 0 ? 'unread' : 'caught-up'}`}>
                    {unreadNotifs > 0 ? `${unreadNotifs} unread` : 'Caught up'}
                  </span>
                </div>
                <div className="aiwavo-notif-header-actions">
                  {unreadNotifs > 0 && (
                    <button
                      type="button"
                      className="aiwavo-notif-action-btn"
                      onClick={handleMarkAllRead}
                    >
                      <i className="bi bi-check2-all"></i>
                      <span>Mark all read</span>
                    </button>
                  )}
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      className="aiwavo-notif-action-btn btn-clear"
                      onClick={handleClearAll}
                      title="Clear all notifications"
                    >
                      <i className="bi bi-trash3"></i>
                    </button>
                  )}
                </div>
              </div>

              <div className="aiwavo-notif-list">
                {loadingNotifs ? (
                  <div className="text-center py-4 text-muted small">
                    <div className="spinner-border spinner-border-sm text-success mb-2" role="status"></div>
                    <div>Loading notifications...</div>
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="aiwavo-notif-empty">
                    <div className="aiwavo-notif-empty-icon">
                      <i className="bi bi-bell-slash"></i>
                    </div>
                    <div className="aiwavo-notif-empty-title">No notifications yet</div>
                    <p className="aiwavo-notif-empty-desc">
                      You&apos;re all caught up! Campaign and account updates will appear here.
                    </p>
                  </div>
                ) : (
                  notifications.map((notif) => {
                    const iconMeta = getNotifIconClass(notif.type);
                    return (
                      <div
                        key={notif.id}
                        className={`aiwavo-notif-item ${!notif.is_read ? 'is-unread' : ''}`}
                        onClick={() => handleNotificationClick(notif)}
                      >
                        <div className={`aiwavo-notif-icon-circle ${iconMeta.cls}`}>
                          <i className={`bi ${iconMeta.icon}`}></i>
                        </div>
                        <div className="aiwavo-notif-body">
                          <div className="aiwavo-notif-item-title">
                            <span className="text-truncate pe-2">{notif.title || 'Notification'}</span>
                            {!notif.is_read && <span className="aiwavo-notif-dot-unread"></span>}
                          </div>
                          {notif.message && (
                            <p className="aiwavo-notif-item-msg">{notif.message}</p>
                          )}
                          <div className="aiwavo-notif-meta">
                            <span className="aiwavo-notif-time">
                              <i className="bi bi-clock"></i>
                              <span>{formatNotifTime(notif.created_at)}</span>
                            </span>
                            <button
                              type="button"
                              className="aiwavo-notif-delete-btn"
                              title="Remove notification"
                              onClick={(e) => handleDeleteNotification(e, notif)}
                            >
                              <i className="bi bi-x-lg"></i>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="aiwavo-notif-footer">
                <Link
                  to="/activity-logs"
                  className="aiwavo-notif-footer-link"
                  onClick={() => setShowNotifMenu(false)}
                >
                  <i className="bi bi-clock-history"></i>
                  <span>View Activity Logs</span>
                </Link>
                <button
                  type="button"
                  className="aiwavo-notif-footer-link secondary border-0 bg-transparent"
                  onClick={() => setShowNotifMenu(false)}
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </div>

        {/* User Profile Avatar with dropdown */}
        <div ref={profileRef} className="aiveexa-profile-container">
          <button
            type="button"
            className="aiveexa-avatar-btn"
            onClick={() => {
              setShowProfileMenu((prev) => !prev);
              setShowNotifMenu(false);
            }}
            aria-label="User Profile"
          >
            <span>{userInitial}</span>
          </button>

          {showProfileMenu && (
            <div className="aiveexa-profile-dropdown shadow">
              <div className="aiveexa-profile-dropdown-header">
                <div className="fw-bold text-dark">{user?.name || 'Workspace User'}</div>
                <div className="small text-muted text-truncate">{user?.email}</div>
                <span className="badge bg-primary-subtle text-primary mt-1 text-uppercase" style={{ fontSize: '0.68rem' }}>
                  {user?.role || 'owner'}
                </span>
              </div>
              <div className="dropdown-divider my-1"></div>
              {isSuperAdmin && isSuperAdmin() && (
                <Link
                  to="/admin"
                  className="dropdown-item py-2 px-3 small d-flex align-items-center gap-2"
                  onClick={() => setShowProfileMenu(false)}
                >
                  <i className="bi bi-speedometer2 text-primary"></i>
                  <span>Super Admin Console</span>
                </Link>
              )}
              <Link
                to="/settings"
                className="dropdown-item py-2 px-3 small d-flex align-items-center gap-2"
                onClick={() => setShowProfileMenu(false)}
              >
                <i className="bi bi-gear text-secondary"></i>
                <span>Settings</span>
              </Link>
              <button
                type="button"
                className="dropdown-item py-2 px-3 small d-flex align-items-center gap-2 text-danger"
                onClick={() => {
                  setShowProfileMenu(false);
                  logout();
                }}
              >
                <i className="bi bi-box-arrow-right"></i>
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
