import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';

const ManageFingerprints = () => {
  const [fingerprints, setFingerprints] = useState([]);
  const [logs, setLogs] = useState([]);
  const [device, setDevice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fetchFingerprints = async () => {
    const { data, error } = await supabase
      .from('fingerprints')
      .select('*')
      .order('fingerprint_id', { ascending: true });
    if (error) setError(error.message);
    else setFingerprints(data || []);
  };

  const fetchLogs = async () => {
    const { data } = await supabase
      .from('lock_events')
      .select('*')
      .in('event_type', ['LOCK_OPENED', 'FP_REGISTERED', 'FP_NO_MATCH'])
      .order('created_at', { ascending: false })
      .limit(100);
    setLogs(data || []);
  };

  const fetchDevice = async () => {
    const { data } = await supabase
      .from('lock_status')
      .select('device_online, last_heartbeat')
      .eq('id', 1)
      .single();
    setDevice(data);
  };

  useEffect(() => {
    const loadAll = async () => {
      await Promise.all([fetchFingerprints(), fetchLogs(), fetchDevice()]);
      setLoading(false);
    };
    loadAll();

    const fpCh = supabase
      .channel('fingerprints-changes')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'fingerprints' },
        () => fetchFingerprints())
      .subscribe();

    const logCh = supabase
      .channel('lock-events-fp')
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'lock_events' },
        () => fetchLogs())
      .subscribe();

    const devCh = supabase
      .channel('lock-status-fp')
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'lock_status' },
        () => fetchDevice())
      .subscribe();

    return () => {
      supabase.removeChannel(fpCh);
      supabase.removeChannel(logCh);
      supabase.removeChannel(devCh);
    };
  }, []);

  const handleSaveName = async (fp) => {
    if (!editName.trim()) {
      setError('Name cannot be empty');
      return;
    }
    setError('');
    const { error } = await supabase
      .from('fingerprints')
      .update({ display_name: editName.trim() })
      .eq('id', fp.id);
    if (error) { setError(error.message); return; }
    setSuccess('✅ Name updated!');
    setEditingId(null);
    setEditName('');
    fetchFingerprints();
    setTimeout(() => setSuccess(''), 2000);
  };

  const handleToggleActive = async (fp) => {
    const { error } = await supabase
      .from('fingerprints')
      .update({ is_active: !fp.is_active })
      .eq('id', fp.id);
    if (error) setError(error.message);
    else fetchFingerprints();
  };

  const handleDelete = async (fp) => {
    if (!window.confirm(
      `Delete fingerprint #${fp.fingerprint_id} (${fp.display_name})?\n\n` +
      `This removes the record from the database. The template stays on the ESP32 until you re-enroll that slot.`
    )) return;

    const { error } = await supabase.from('fingerprints').delete().eq('id', fp.id);
    if (error) { setError(error.message); return; }
    setSuccess('✅ Fingerprint removed');
    fetchFingerprints();
    setTimeout(() => setSuccess(''), 2000);
  };

  const isOnline =
    device?.device_online &&
    new Date() - new Date(device.last_heartbeat) < 60000;

  const getEventBadge = (type) => {
    const map = {
      LOCK_OPENED: 'event-access_granted',
      FP_REGISTERED: 'event-gate_opened',
      FP_NO_MATCH: 'event-access_denied',
    };
    return `event-badge ${map[type] || 'event-system_online'}`;
  };

  const filteredLogs = filter === 'all'
    ? logs
    : logs.filter((l) => l.event_type === filter);

  if (loading) return (
    <div className="loading-container">
      <div className="loading-spinner" />
      <p>Loading fingerprint data...</p>
    </div>
  );

  return (
    <div className="admin-fingerprints">
      <div className="admin-header">
        <h2>🔐 Fingerprint Management</h2>
        <span className="product-count">{fingerprints.length} registered</span>
      </div>

      {error && <div className="error-message">❌ {error}</div>}
      {success && <div className="success-message">{success}</div>}

      <div className="stats-grid admin-stats-grid" style={{ marginBottom: 28 }}>
        <div className={`stat-card admin-stat-card ${isOnline ? '' : 'restricted'}`}>
          <div className="stat-icon">{isOnline ? '🟢' : '🔴'}</div>
          <div className="stat-info">
            <h3>{isOnline ? 'Online' : 'Offline'}</h3>
            <p>Device Status</p>
          </div>
        </div>

        <div className="stat-card admin-stat-card">
          <div className="stat-icon">👆</div>
          <div className="stat-info">
            <h3>{fingerprints.length}</h3>
            <p>Total Registered</p>
          </div>
        </div>

        <div className="stat-card admin-stat-card">
          <div className="stat-icon">📋</div>
          <div className="stat-info">
            <h3>{logs.length}</h3>
            <p>Recent Events</p>
          </div>
        </div>

        <div className="stat-card admin-stat-card pending">
          <div className="stat-icon">⏰</div>
          <div className="stat-info">
            <h3>
              {device?.last_heartbeat
                ? new Date(device.last_heartbeat).toLocaleTimeString()
                : '--:--'}
            </h3>
            <p>Last Heartbeat</p>
          </div>
        </div>
      </div>

      <div className="fingerprint-users-section">
        <h3>👆 Registered Fingerprints</h3>
        {fingerprints.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon">👆</span>
            <h3>No fingerprints registered yet</h3>
            <p>Press the REGISTER key (1) on the ESP32 to add fingerprints.</p>
          </div>
        ) : (
          <div className="fingerprint-grid">
            {fingerprints.map((fp) => (
              <div key={fp.id} className="fingerprint-card"
                style={{ opacity: fp.is_active ? 1 : 0.5 }}>
                <div className="fp-id">#{fp.fingerprint_id}</div>
                <div className="fp-info">
                  {editingId === fp.id ? (
                    <div style={{ display: 'flex', gap: 4, width: '100%' }}>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSaveName(fp)}
                        autoFocus
                        style={{ flex: 1, padding: '4px 8px', fontSize: 12, borderRadius: 4, border: '1px solid var(--primary)' }}
                      />
                      <button onClick={() => handleSaveName(fp)} style={{ padding: '4px 8px', fontSize: 11 }}>✓</button>
                    </div>
                  ) : (
                    <>
                      <strong>{fp.display_name}</strong>
                      <span className={`role-badge badge-${fp.role === 'admin' ? 'admin' : 'user'}`}>
                        {fp.role}
                      </span>
                      {fp.last_used_at && (
                        <span style={{ fontSize: 11, color: 'var(--medium-gray)' }}>
                          Last used: {new Date(fp.last_used_at).toLocaleString()}
                        </span>
                      )}
                    </>
                  )}
                </div>
                <div className="fp-actions">
                  <button title="Rename" onClick={() => {
                    setEditingId(fp.id);
                    setEditName(fp.display_name);
                  }}>✏️</button>
                  <button title={fp.is_active ? 'Disable' : 'Enable'}
                    onClick={() => handleToggleActive(fp)}>
                    {fp.is_active ? '🚫' : '✅'}
                  </button>
                  <button title="Delete" onClick={() => handleDelete(fp)}
                    style={{ color: 'var(--error)' }}>🗑️</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="log-filter" style={{ marginTop: 28 }}>
        <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>
          All ({logs.length})
        </button>
        <button className={filter === 'FP_REGISTERED' ? 'active' : ''} onClick={() => setFilter('FP_REGISTERED')}>
          ✅ Registered
        </button>
        <button className={filter === 'LOCK_OPENED' ? 'active' : ''} onClick={() => setFilter('LOCK_OPENED')}>
          🔓 Unlocks
        </button>
        <button className={filter === 'FP_NO_MATCH' ? 'active' : ''} onClick={() => setFilter('FP_NO_MATCH')}>
          ❌ Failed
        </button>
      </div>

      <div className="requests-table-container">
        <table className="requests-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Event</th>
              <th>Fingerprint</th>
              <th>Device</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {filteredLogs.length === 0 ? (
              <tr><td colSpan={5} style={{ textAlign: 'center', padding: 32 }}>No events yet</td></tr>
            ) : filteredLogs.map((log) => (
              <tr key={log.id}>
                <td>
                  <div className="date-info">
                    <div className="date-main">{new Date(log.created_at).toLocaleDateString()}</div>
                    <div className="date-time">{new Date(log.created_at).toLocaleTimeString()}</div>
                  </div>
                </td>
                <td><span className={getEventBadge(log.event_type)}>{log.event_type.replace(/_/g, ' ')}</span></td>
                <td>
                  <strong>{log.display_name || '—'}</strong>
                  {log.fingerprint_id > 0 && <span className="fp-id-badge"> #{log.fingerprint_id}</span>}
                </td>
                <td><small style={{ color: 'var(--medium-gray)' }}>{log.device_id || '—'}</small></td>
                <td>{log.details || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ManageFingerprints;