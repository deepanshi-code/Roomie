import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocketEvent } from '../context/SocketContext.jsx';
import { api } from '../api.js';
import Avatar from './Avatar.jsx';
import Icon from './Icon.jsx';
import SiteFooter, { ShellFooterProvider } from './SiteFooter.jsx';

const NAV = [
  { to: '/browse', label: 'Browse', icon: 'search' },
  { to: '/requests', label: 'Requests', icon: 'inbox' },
  { to: '/messages', label: 'Messages', icon: 'chat' },
  { to: '/listing', label: 'My listing', icon: 'home' },
];

export default function Layout({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (/^\/messages/.test(location.pathname)) setUnread(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  useSocketEvent('message:new', (m) => {
    if (m.senderId === user.id) return;
    if (location.pathname !== `/messages/${m.matchId}`) setUnread(true);
  });
  // Someone accepted your request: chat is open now.
  useSocketEvent('match:new', (m) => {
    setUnread(true);
    setToast({ text: `${m.user.name.split(' ')[0]} accepted your request`, to: `/messages/${m.matchId}`, cta: 'Open chat' });
  });
  // Pending requests waiting for your answer (badge on Requests).
  const [pending, setPending] = useState(0);
  const loadPending = () => api('/requests').then((r) => setPending(r.pendingReceived)).catch(() => {});
  useEffect(() => { loadPending(); }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useSocketEvent('request:new', (r) => {
    loadPending();
    if (location.pathname !== '/requests') setToast({ text: `New request from ${r.user.name.split(' ')[0]}`, to: '/requests', cta: 'Review' });
  });
  useSocketEvent('request:updated', loadPending);
  useEffect(() => {
    window.addEventListener('roomie:requests-changed', loadPending);
    return () => window.removeEventListener('roomie:requests-changed', loadPending);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="app-shell">
      <header className="topbar">
        <NavLink to="/browse" className="brand">
          <span className="brand-mark"><Icon name="home" size={20} /></span>
          <span className="grad-text">Roomie</span>
        </NavLink>
        <nav className="nav" aria-label="Main">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              <Icon name={n.icon} size={19} />
              <span className="nav-label">{n.label}</span>
              {n.to === '/messages' && unread && <span className="dot" aria-label="New messages" />}
              {n.to === '/requests' && pending > 0 && <span className="nav-count" aria-label={`${pending} requests waiting`}>{pending}</span>}
            </NavLink>
          ))}
        </nav>
        <Link to="/profile" className="topbar-user" aria-label="Your profile">
          <span className="avatar-ring"><Avatar name={user.name} photo={user.photos?.[0]?.url} size={34} /></span>
        </Link>
      </header>
      <main className="main"><ShellFooterProvider value>{children}</ShellFooterProvider></main>
      {/* Chat fills the screen, so the footer is left out there. */}
      {!/^\/messages\//.test(location.pathname) && <SiteFooter shell className="ts-footer-app" />}
      {toast && (
        <button type="button" className="toast" onClick={() => { navigate(toast.to); setToast(null); }}>
          {toast.text} <span className="toast-cta">{toast.cta ?? 'Open'}</span>
        </button>
      )}
    </div>
  );
}
