import { useState } from 'react';
import { useDeviceStore } from '../hooks/useDevices';
import { api } from '../services/api';

export function Settings() {
  const { devices, fetchDevices, registerDevice, deleteDevice } = useDeviceStore();
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [newDeviceName, setNewDeviceName] = useState('');
  const [newDeviceModel, setNewDeviceModel] = useState('');
  const [registerLoading, setRegisterLoading] = useState(false);
  const [serverUrl, setServerUrl] = useState(import.meta.env.VITE_API_URL || 'http://localhost:3000/api');
  const [wsUrl, setWsUrl] = useState(import.meta.env.VITE_WS_URL || 'http://localhost:3000');

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeviceName || !newDeviceModel) return;
    
    setRegisterLoading(true);
    await registerDevice({
      name: newDeviceName,
      model: newDeviceModel,
      androidVersion: 'Unknown'
    });
    setNewDeviceName('');
    setNewDeviceModel('');
    setShowRegisterModal(false);
    setRegisterLoading(false);
  };

  const handleDelete = async (deviceId: string) => {
    if (window.confirm('Are you sure you want to delete this device?')) {
      await deleteDevice(deviceId);
    }
  };

  return (
    <div className="settings-page">
      <h2>Settings</h2>
      
      <section className="settings-section">
        <h3>Server Configuration</h3>
        <div className="setting-row">
          <label>API URL</label>
          <input
            type="url"
            value={serverUrl}
            onChange={(e) => setServerUrl(e.target.value)}
            placeholder="http://localhost:3000/api"
            readOnly
          />
          <span className="hint">Set via VITE_API_URL env variable</span>
        </div>
        <div className="setting-row">
          <label>WebSocket URL</label>
          <input
            type="url"
            value={wsUrl}
            onChange={(e) => setWsUrl(e.target.value)}
            placeholder="http://localhost:3000"
            readOnly
          />
          <span className="hint">Set via VITE_WS_URL env variable</span>
        </div>
      </section>

      <section className="settings-section">
        <h3>Devices</h3>
        <div className="section-header">
          <button className="btn-primary" onClick={() => setShowRegisterModal(true)}>
            Register Device
          </button>
          <button className="btn-secondary" onClick={fetchDevices} disabled={useDeviceStore.getState().isLoading}>
            Refresh
          </button>
        </div>

        {devices.length === 0 ? (
          <p className="empty-state">No devices registered. Click "Register Device" to add one.</p>
        ) : (
          <table className="devices-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Model</th>
                <th>Android</th>
                <th>Status</th>
                <th>Last Seen</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {devices.map(device => (
                <tr key={device.id}>
                  <td>{device.name}</td>
                  <td>{device.model}</td>
                  <td>{device.androidVersion}</td>
                  <td>
                    <span className={`status-badge ${device.isOnline ? 'online' : 'offline'}`}>
                      {device.isOnline ? 'Online' : 'Offline'}
                    </span>
                  </td>
                  <td>{device.lastSeen ? new Date(device.lastSeen).toLocaleString() : 'Never'}</td>
                  <td>
                    <button 
                      className="btn-danger" 
                      onClick={() => handleDelete(device.id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="settings-section">
        <h3>PWA Installation</h3>
        <p>This app can be installed on your device for offline access and notifications.</p>
        <button className="btn-primary" id="install-btn" style={{ display: 'none' }}>
          Install App
        </button>
      </section>

      {showRegisterModal && (
        <div className="modal-overlay" onClick={() => setShowRegisterModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Register New Device</h3>
            <form onSubmit={handleRegister}>
              <div className="form-group">
                <label>Device Name</label>
                <input
                  type="text"
                  value={newDeviceName}
                  onChange={(e) => setNewDeviceName(e.target.value)}
                  placeholder="My Phone"
                  required
                />
              </div>
              <div className="form-group">
                <label>Device Model</label>
                <input
                  type="text"
                  value={newDeviceModel}
                  onChange={(e) => setNewDeviceModel(e.target.value)}
                  placeholder="Pixel 8, Samsung Galaxy S24, etc."
                  required
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={() => setShowRegisterModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={registerLoading}>
                  {registerLoading ? 'Registering...' : 'Register'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}