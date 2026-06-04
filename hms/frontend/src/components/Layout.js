import React from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../App';

const navItems = [
  { to: '/', icon: '📊', label: 'Dashboard', exact: true },
  { to: '/patients', icon: '👥', label: 'Patients' },
  { to: '/appointments', icon: '📅', label: 'Appointments' },
  { to: '/records', icon: '📋', label: 'Medical Records' },
  { to: '/billing', icon: '💳', label: 'Billing' },
];

const pageTitles = {
  '/': 'Dashboard',
  '/patients': 'Patient Management',
  '/appointments': 'Appointments',
  '/records': 'Medical Records',
  '/billing': 'Billing & Payments',
};

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => { logout(); navigate('/login'); };

  const initials = user?.full_name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'U';
  const pageTitle = pageTitles[location.pathname] || 'HMS';

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="icon">🏥</div>
          <div>
            <h1>MediCore</h1>
            <span>Hospital Management</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.exact}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-badge">
            <div className="user-avatar">{initials}</div>
            <div className="user-info">
              <div className="name">{user?.full_name}</div>
              <div className="role">{user?.role}</div>
            </div>
            <button className="logout-btn" onClick={handleLogout} title="Logout">⎋</button>
          </div>
        </div>
      </aside>

      <div className="main-content">
        <header className="topbar">
          <h2>{pageTitle}</h2>
          <span className="topbar-meta">
            {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </span>
        </header>

        <main className="page-body">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
