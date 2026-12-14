import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';
import { getSocket, initSocket } from '../services/socket';
import iconImg from '../assets/icon.png';
import logoImg from '../utils/brandLogo';
import { NAV_FEATURE_SECTIONS } from '../utils/navFeatures';
import '../styles/newSidebar.css';

export default function Sidebar({ isOpen, onClose, onToggle }) {
  const { user, isSuperAdmin } = useAuth();
  const location = useLocation();

  const userRole = (user?.role || 'owner').toLowerCase();
  const isAgent = userRole === 'agent';
  const isSuper = isSuperAdmin ? (typeof isSuperAdmin === 'function' ? isSuperAdmin() : isSuperAdmin) : (userRole === 'superadmin' || userRole === 'super_admin');
  const canManageButtons = isSuper || ['superadmin', 'super_admin', 'owner', 'admin'].includes(userRole);

  const [unreadCount, setUnreadCount] = useState(0);

  const fetchUnreadCount = async () => {
    try {
      const res = await api.get('/whatsapp/inbox/stats?accountId=all');
      if (res.data?.success && res.data?.data) {
        const stats = res.data.data;
        const count = Number(stats.unreadMessages ?? stats.unread ?? 0);
        setUnreadCount(count);
      }
    } catch (_) {}
  };

  useEffect(() => {
    fetchUnreadCount();
  }, [location.pathname, location.search]);

  useEffect(() => {
    const handleUnreadChange = () => fetchUnreadCount();
    window.addEventListener('inbox:unread_count_changed', handleUnreadChange);

    let socket = getSocket() || initSocket();
    if (socket) {
      socket.on('inbox:new_message', handleUnreadChange);
      socket.on('inbox:conversation_updated', handleUnreadChange);
    }

    return () => {
      window.removeEventListener('inbox:unread_count_changed', handleUnreadChange);
      if (socket) {
        socket.off('inbox:new_message', handleUnreadChange);
        socket.off('inbox:conversation_updated', handleUnreadChange);
      }
    };
  }, []);

  const handleLinkClick = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 992 && onClose) {
      onClose();
    }
  };

  const hiddenNavSet = new Set(Array.isArray(user?.hidden_nav_items) ? user.hidden_nav_items : []);

  const navSections = NAV_FEATURE_SECTIONS.map((sec) => ({
    heading: sec.heading,
    items: sec.items
      .filter((item) => (!item.adminOnly || canManageButtons) && !hiddenNavSet.has(item.key))
      .map((item) =>
        item.key === 'inbox'
          ? { ...item, badge: unreadCount > 0 ? (unreadCount > 99 ? '99+' : unreadCount) : null }
          : item
      )
  })).filter((sec) => sec.items.length > 0);

  const currentFullPath = location.pathname + location.search;

  const isItemActive = (targetTo) => {
    if (targetTo === '/dashboard') {
      return location.pathname === '/' || (location.pathname === '/dashboard' && !location.search);
    }
    if (targetTo === '/team?role=lead') {
      return location.pathname === '/team' && location.search.includes('role=lead');
    }
    if (targetTo === '/team?role=agent' || targetTo === '/team') {
      return location.pathname === '/team' && (!location.search || location.search.includes('role=agent') || location.search.includes('role=member'));
    }
    if (targetTo.includes('?')) {
      return currentFullPath === targetTo;
    }
    if (location.pathname === targetTo) {
      return !location.search;
    }
    return false;
  };

  return (
    <aside className={`aiveexa-sidebar ${isOpen ? 'open' : 'collapsed'}`}>
      <div className="aiveexa-sidebar-scroll">
        {navSections.map((sec, secIdx) => (
          <div key={sec.heading || secIdx} className="aiveexa-nav-section">
            {sec.heading && (
              <div className="aiveexa-nav-heading">{sec.heading}</div>
            )}
            <div className="aiveexa-nav-list">
              {sec.items.map((item, itemIdx) => {
                const active = isItemActive(item.to);

                return (
                  <Link
                    key={`${sec.heading}_${item.label}_${itemIdx}`}
                    to={item.to}
                    onClick={handleLinkClick}
                    className={`aiveexa-nav-item ${active ? 'active' : ''}`}
                    title={item.label}
                  >
                    {item.icon ? (
                      <i className={`bi ${item.icon} aiveexa-nav-icon`}></i>
                    ) : (
                      <span className="aiveexa-nav-bullet"></span>
                    )}
                    <span className="aiveexa-nav-label">{item.label}</span>
                    {item.badge && (
                      <span className="aiveexa-nav-badge">{item.badge}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Bottom Legal Links Footer */}
      <div
        className="px-3 py-2 border-top"
        style={{
          borderColor: '#f1f5f9',
          backgroundColor: '#fafbfc',
          borderBottomLeftRadius: '14px',
          borderBottomRightRadius: '14px',
          fontSize: '11.5px',
          flexShrink: 0
        }}
      >
        <div className="d-flex align-items-center justify-content-center gap-2 flex-wrap">
          <Link
            to="/privacy-policy"
            onClick={handleLinkClick}
            className="text-decoration-none text-secondary fw-medium"
            style={{ fontSize: '11.5px' }}
          >
            Privacy Policy
          </Link>
          <span className="text-muted">•</span>
          <Link
            to="/terms"
            onClick={handleLinkClick}
            className="text-decoration-none text-secondary fw-medium"
            style={{ fontSize: '11.5px' }}
          >
            Terms &amp; Conditions
          </Link>
        </div>
        <div className="text-center text-muted mt-1" style={{ fontSize: '10.5px' }}>
          &copy; {new Date().getFullYear()} Aiveexa
        </div>
      </div>
    </aside>
  );
}
