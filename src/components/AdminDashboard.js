import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Routes, Route, Link, useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import ManageRequests from './admin/ManageRequests';
import ManageProducts from './admin/ManageProducts';
import ManageUsers from './admin/ManageUsers';

const AdminDashboard = () => {
  const { signOut, isAdmin, user, userData } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeTab, setActiveTab] = useState('requests');
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [greeting, setGreeting] = useState('');
  const [stats, setStats] = useState({
    totalRequests: 0,
    pendingRequests: 0,
    totalUsers: 0,
    restrictedUsers: 0,
    totalProducts: 0,
  });

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) setGreeting('Good Morning');
    else if (hour < 17) setGreeting('Good Afternoon');
    else setGreeting('Good Evening');
  }, []);

  useEffect(() => {
    if (user && !isAdmin) navigate('/dashboard', { replace: true });
  }, [isAdmin, user, navigate]);

  useEffect(() => {
    const path = location.pathname;
    if (path.includes('/admin/requests')) setActiveTab('requests');
    else if (path.includes('/admin/products')) setActiveTab('products');
    else if (path.includes('/admin/users')) setActiveTab('users');
    else setActiveTab('requests');
  }, [location]);

  useEffect(() => {
    if (!isAdmin) return;
    const fetchAdminNotifications = async () => {
      try {
        const { count } = await supabase
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('target_role', 'admin')
          .eq('is_read', false);
        setUnreadCount(count || 0);
      } catch (e) { /* ignore */ }
    };
    fetchAdminNotifications();
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    const fetchStats = async () => {
      try {
        const { data: requests } = await supabase.from('requests').select('status');
        const { data: users } = await supabase.from('users').select('is_restricted');
        const { data: products } = await supabase.from('products').select('is_active');

        setStats({
          totalRequests: requests?.length || 0,
          pendingRequests: requests?.filter(r => r.status === 'pending').length || 0,
          totalUsers: users?.length || 0,
          restrictedUsers: users?.filter(u => u.is_restricted).length || 0,
          totalProducts: products?.filter(p => p.is_active).length || 0,
        });
      } catch (e) {
        console.error('Stats error:', e);
      }
    };
    fetchStats();
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    const channel = supabase
      .channel('admin-notifications')
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications',
          filter: 'target_role=eq.admin' },
        () => setUnreadCount(prev => prev + 1))
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [isAdmin]);

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setShowMobileMenu(false);
  };

  if (!isAdmin) return null;

  return (
    <div className="admin-dashboard-container">
      <nav className="navbar admin-navbar professional-navbar">
        <div className="nav-brand">
          <span className="brand-icon">👑</span>
          <span>Admin Dashboard</span>
        </div>

        <div className="nav-desktop-links">
          <Link to="/admin/requests"
            className={`nav-link ${activeTab === 'requests' ? 'active' : ''}`}
            onClick={() => handleTabChange('requests')}>
            <span className="nav-icon">📋</span> Requests
            {stats.pendingRequests > 0 && <span className="badge">{stats.pendingRequests}</span>}
          </Link>

          <Link to="/admin/products"
            className={`nav-link ${activeTab === 'products' ? 'active' : ''}`}
            onClick={() => handleTabChange('products')}>
            <span className="nav-icon">🛍️</span> Products
          </Link>

          <Link to="/admin/users"
            className={`nav-link ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => handleTabChange('users')}>
            <span className="nav-icon">👤</span> Users
          </Link>

          {unreadCount > 0 && (
            <span className="badge notification-badge">{unreadCount}</span>
          )}

          <button className="nav-link logout" onClick={handleLogout}>
            <span className="nav-icon">🚪</span> Logout
          </button>
        </div>

        <button
          className="mobile-menu-toggle"
          onClick={() => setShowMobileMenu(!showMobileMenu)}
          aria-label="Toggle menu"
        >
          <span className={`hamburger ${showMobileMenu ? 'active' : ''}`}>
            <span className="line"></span>
            <span className="line"></span>
            <span className="line"></span>
          </span>
        </button>

        {showMobileMenu && (
          <div className="mobile-menu">
            <Link to="/admin/requests" className="mobile-nav-link"
              onClick={() => handleTabChange('requests')}>📋 Requests</Link>
            <Link to="/admin/products" className="mobile-nav-link"
              onClick={() => handleTabChange('products')}>🛍️ Products</Link>
            <Link to="/admin/users" className="mobile-nav-link"
              onClick={() => handleTabChange('users')}>👤 Users</Link>
            <button className="mobile-nav-link logout" onClick={handleLogout}>
              🚪 Logout
            </button>
          </div>
        )}
      </nav>

      <div className="admin-dashboard-content">
        <div className="welcome-section admin-welcome">
          <div className="welcome-content">
            <div className="welcome-text">
              <h1>
                <span className="greeting">{greeting}</span>
                <span className="user-name">{userData?.full_name || 'Administrator'}</span>
                <span className="wave-emoji">👋</span>
              </h1>
              <p className="welcome-subtitle">
                Manage your foundation lending system with ease
              </p>
            </div>
            <div className="welcome-stats">
              <div className="stat-item">
                <span className="stat-value">{stats.pendingRequests}</span>
                <span className="stat-label">Pending</span>
              </div>
              <div className="stat-divider"></div>
              <div className="stat-item">
                <span className="stat-value">{stats.totalUsers}</span>
                <span className="stat-label">Users</span>
              </div>
              <div className="stat-divider"></div>
              <div className="stat-item">
                <span className="stat-value">{stats.totalProducts}</span>
                <span className="stat-label">Products</span>
              </div>
            </div>
          </div>
        </div>

        <div className="stats-grid admin-stats-grid">
          <div className="stat-card admin-stat-card">
            <div className="stat-icon">📋</div>
            <div className="stat-info">
              <h3>{stats.totalRequests}</h3>
              <p>Total Requests</p>
              <span className="stat-change positive">All time</span>
            </div>
          </div>

          <div className="stat-card admin-stat-card pending">
            <div className="stat-icon">⏳</div>
            <div className="stat-info">
              <h3>{stats.pendingRequests}</h3>
              <p>Pending Requests</p>
              <span className="stat-change warning">Needs attention</span>
            </div>
          </div>

          <div className="stat-card admin-stat-card">
            <div className="stat-icon">👤</div>
            <div className="stat-info">
              <h3>{stats.totalUsers}</h3>
              <p>Total Users</p>
              <span className="stat-change positive">Registered</span>
            </div>
          </div>

          <div className="stat-card admin-stat-card restricted">
            <div className="stat-icon">🔒</div>
            <div className="stat-info">
              <h3>{stats.restrictedUsers}</h3>
              <p>Restricted Users</p>
              <span className="stat-change danger">Action required</span>
            </div>
          </div>

          <div className="stat-card admin-stat-card">
            <div className="stat-icon">🛍️</div>
            <div className="stat-info">
              <h3>{stats.totalProducts}</h3>
              <p>Active Products</p>
              <span className="stat-change positive">Available</span>
            </div>
          </div>
        </div>

        <div className="quick-actions admin-quick-actions">
          <h3>⚡ Quick Actions</h3>
          <div className="action-grid">
            <Link to="/admin/requests" className="quick-action-btn">
              <span className="action-icon">📋</span>
              <span className="action-text">Review Pending Requests</span>
              {stats.pendingRequests > 0 && <span className="badge">{stats.pendingRequests}</span>}
            </Link>
            <Link to="/admin/products" className="quick-action-btn">
              <span className="action-icon">✨</span>
              <span className="action-text">Add New Product</span>
            </Link>
            <Link to="/admin/users" className="quick-action-btn">
              <span className="action-icon">👤</span>
              <span className="action-text">Manage Users</span>
            </Link>
          </div>
        </div>

        <div className="admin-tab-content">
          <Routes>
            <Route path="/" element={<AdminHome stats={stats} />} />
            <Route path="/requests" element={<ManageRequests />} />
            <Route path="/products" element={<ManageProducts />} />
            <Route path="/users" element={<ManageUsers />} />
          </Routes>
        </div>
      </div>
    </div>
  );
};

const AdminHome = ({ stats }) => {
  return (
    <div className="admin-home-content">
      <div className="admin-home-grid">
        <div className="admin-welcome-card">
          <h3>📊 Dashboard Overview</h3>
          <p>Welcome to your admin dashboard. Here's what's happening with your lending system.</p>
          <div className="activity-list">
            <div className="activity-item">
              <span className="activity-icon">📋</span>
              <div className="activity-info">
                <strong>{stats.pendingRequests}</strong>
                <span>Pending requests waiting for review</span>
              </div>
            </div>
            <div className="activity-item">
              <span className="activity-icon">👤</span>
              <div className="activity-info">
                <strong>{stats.restrictedUsers}</strong>
                <span>Users with restricted accounts</span>
              </div>
            </div>
            <div className="activity-item">
              <span className="activity-icon">🛍️</span>
              <div className="activity-info">
                <strong>{stats.totalProducts}</strong>
                <span>Active products available</span>
              </div>
            </div>
            <div className="activity-item">
              <span className="activity-icon">📊</span>
              <div className="activity-info">
                <strong>{stats.totalUsers}</strong>
                <span>Total registered users</span>
              </div>
            </div>
          </div>
        </div>

        <div className="admin-tips-card">
          <h3>💡 Admin Tips</h3>
          <ul className="tips-list">
            <li><span className="tip-icon">✅</span><span>Regularly review pending requests to keep users happy</span></li>
            <li><span className="tip-icon">🔄</span><span>Update product inventory to reflect current stock</span></li>
            <li><span className="tip-icon">🔒</span><span>Manage restricted users and resolve issues promptly</span></li>
            <li><span className="tip-icon">📱</span><span>Check notifications for real-time updates</span></li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;