import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';

const ManageAlarms = () => {
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');

  const fetchEvents = async () => {
    const { data, error } = await supabase
      .from('lock_events')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) setError(error.message);
    else setEvents(data || []);
  };

  const fetchStatus = async () => {
    const { data } = await supabase
      .from('lock_status')
      .select('*')
      .eq('id', 1)
      .single();
    setStatus(data);
  };

  useEffect(() => {
    const load = async () => {
      await Promise.all([fetchEvents(), fetchStatus()]);
      setLoading(false);
    };
    load();

    const evCh = supabase
      .channel('lock-events')
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'lock_events' },
        (p) => setEvents((prev) => [p.new, ...prev].slice(0, 100)))
      .subscribe();

    const stCh = supabase
      .channel('lock-status')
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'lock_status' },
        (p) => setStatus(p.new))
      .subscribe();

    return () => {
      supabase.removeChannel(evCh);
      supabase.removeChannel(stCh);
    };
  }, []);

  const filtered = filter === 'all'
    ? events
    : events.filter((e) => e.event_type === filter);

  if (loading) return (
    <div className="loading-container">
      <div className="loading-spinner" />
      <p>Loading lock events...</p>
    </div>
  );

  const anyOpen = status?.lock1_open || status?.lock2_open || status?.lock3_open;

  return (
    <div className="admin-alarms">
      <div className="admin-header">
        <h2>🔓 Lock Events & Status</h2>
        <span className="product-count">{events.length} events</span>
      </div>

      {error && <div className="error-message">❌ {error}</div>}

      <div className="stats-grid admin-stats-grid" style={{ marginBottom: 28 }}>
        <div className={`stat-card admin-stat-card ${status?.lock1_open ? 'restricted' : ''}`}>
          <div className="stat-icon">{status?.lock1_open ? '🔓' : '🔒'}</div>
          <div className="stat-info">
            <h3>{status?.lock1_open ? 'Open' : 'Closed'}</h3>
            <p>Lock 1</p>
          </div>
        </div>
        <div className={`stat-card admin-stat-card ${status?.lock2_open ? 'restricted' : ''}`}>
          <div className="stat-icon">{status?.lock2_open ? '🔓' : '🔒'}</div>
          <div className="stat-info">
            <h3>{status?.lock2_open ? 'Open' : 'Closed'}</h3>
            <p>Lock 2</p>
          </div>
        </div>
        <div className={`stat-card admin-stat-card ${status?.lock3_open ? 'restricted' : ''}`}>
          <div className="stat-icon">{status?.lock3_open ? '🔓' : '🔒'}</div>
          <div className="stat-info">
            <h3>{status?.lock3_open ? 'Open' : 'Closed'}</h3>
            <p>Lock 3</p>
          </div>
        </div>
        <div className={`stat-card admin-stat-card ${status?.device_online ? '' : 'restricted'}`}>
          <div className="stat-icon">{status?.device_online ? '🟢' : '🔴'}</div>
          <div className="stat-info">
            <h3>{status?.device_online ? 'Online' : 'Offline'}</h3>
            <p>ESP32</p>
          </div>
        </div>
      </div>

      {anyOpen && (
        <div
          className="alarm-banner"
          style={{ backgroundColor: '#c62828', marginBottom: 20 }}
        >
          <span className="alarm-icon" style={{ fontSize: 40 }}>🔓</span>
          <div className="alarm-text">
            <strong style={{ color: 'white', fontSize: 20 }}>LOCKS ARE OPEN</strong>
            <span style={{ color: 'white' }}>
              Last opened by {status?.last_opened_by_name || 'unknown'}
              {status?.last_opened_by_fp_id ? ` (ID #${status.last_opened_by_fp_id})` : ''}
            </span>
          </div>
        </div>
      )}

      <div className="log-filter" style={{ marginBottom: 20 }}>
        {['all', 'LOCK_OPENED', 'FP_REGISTERED', 'FP_NO_MATCH', 'DEVICE_ONLINE'].map((f) => (
          <button
            key={f}
            className={filter === f ? 'active' : ''}
            onClick={() => setFilter(f)}
          >
            {f.replace(/_/g, ' ')}
          </button>
        ))}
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
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', padding: 32 }}>
                  No events yet
                </td>
              </tr>
            ) : (
              filtered.map((e) => (
                <tr key={e.id}>
                  <td>
                    <div className="date-info">
                      <div className="date-main">
                        {new Date(e.created_at).toLocaleDateString()}
                      </div>
                      <div className="date-time">
                        {new Date(e.created_at).toLocaleTimeString()}
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="event-badge">
                      {e.event_type.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td>
                    {e.display_name ? <strong>{e.display_name}</strong> : '—'}
                    {e.fingerprint_id ? (
                      <span className="fp-id-badge"> #{e.fingerprint_id}</span>
                    ) : null}
                  </td>
                  <td><small>{e.device_id || '—'}</small></td>
                  <td>{e.details || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ManageAlarms;