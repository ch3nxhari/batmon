import { useEffect, useState } from 'react';
import { useDeviceStore } from './hooks/useDevices';
import { useWebSocket } from './hooks/useWebSocket';
import { DeviceList } from './components/DeviceList';
import { BatteryChart } from './components/BatteryChart';
import { Settings } from './components/Settings';
import { BatteryReading, Device } from './types';
import { api } from './services/api';
import './App.css';

function App() {
  const { devices, selectedDeviceId, fetchDevices, selectDevice, updateDeviceReading, setDeviceOnline } = useDeviceStore();
  const [activeTab, setActiveTab] = useState<'dashboard' | 'settings'>('dashboard');
  const [history, setHistory] = useState<BatteryReading[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const selectedDevice = devices.find(d => d.id === selectedDeviceId);

  const handleBatteryReading = (reading: BatteryReading) => {
    updateDeviceReading(reading.deviceId, reading);
    
    if (selectedDeviceId === reading.deviceId) {
      setHistory(prev => {
        const exists = prev.some(r => r.timestamp === reading.timestamp);
        if (exists) return prev;
        const updated = [...prev, reading].sort((a, b) => a.timestamp - b.timestamp);
        return updated.slice(-200);
      });
    }
  };

  const handleDeviceOnline = (deviceId: string) => {
    setDeviceOnline(deviceId, true);
  };

  const handleDeviceOffline = (deviceId: string) => {
    setDeviceOnline(deviceId, false);
  };

  const { isConnected, connect, disconnect, subscribeToDevice } = useWebSocket({
    apiKey: selectedDevice?.apiKey,
    onBatteryReading: handleBatteryReading,
    onDeviceOnline: handleDeviceOnline,
    onDeviceOffline: handleDeviceOffline
  });

  useEffect(() => {
    fetchDevices();
  }, [fetchDevices]);

  useEffect(() => {
    if (selectedDevice?.apiKey) {
      connect(selectedDevice.apiKey);
    } else {
      disconnect();
    }
    return () => disconnect();
  }, [selectedDevice?.apiKey, connect, disconnect]);

  useEffect(() => {
    if (selectedDeviceId && isConnected) {
      subscribeToDevice(selectedDeviceId);
    }
  }, [selectedDeviceId, isConnected, subscribeToDevice]);

  useEffect(() => {
    if (selectedDeviceId) {
      loadHistory();
    } else {
      setHistory([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDeviceId]);

  const loadHistory = async () => {
    if (!selectedDevice?.apiKey) return;
    setHistoryLoading(true);
    try {
      const response = await api.getBatteryHistory(selectedDevice.id, { limit: 200 });
      if (response.success && response.data) {
        // Server returns newest first; chart expects oldest first.
        setHistory([...response.data].reverse());
      }
    } catch (error) {
      console.error('Failed to load history:', error);
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1>Battery Notification</h1>
        <div className="header-actions">
          <span className={`connection-status ${isConnected ? 'connected' : 'disconnected'}`}>
            {isConnected ? '🟢 Connected' : '🔴 Disconnected'}
          </span>
          <button 
            className={`tab-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            Dashboard
          </button>
          <button 
            className={`tab-btn ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            Settings
          </button>
        </div>
      </header>

      <main className="app-main">
        {activeTab === 'dashboard' ? (
          <div className="dashboard">
            <aside className="sidebar">
              <DeviceList
                devices={devices}
                selectedDeviceId={selectedDeviceId}
                onSelect={selectDevice}
                onDelete={() => {}}
              />
            </aside>
            
            <section className="content">
              {selectedDevice ? (
                <DeviceDetail device={selectedDevice} history={history} loading={historyLoading} />
              ) : (
                <div className="empty-dashboard">
                  <h2>Select a device</h2>
                  <p>Choose a device from the sidebar to view battery details</p>
                </div>
              )}
            </section>
          </div>
        ) : (
          <Settings />
        )}
      </main>
    </div>
  );
}

interface DeviceDetailProps {
  device: Device;
  history: BatteryReading[];
  loading: boolean;
}

function DeviceDetail({ device, history, loading }: DeviceDetailProps) {
  const lastReading = device.lastReading;
  const batteryLevel = lastReading?.level ?? 0;
  const isCharging = lastReading?.isCharging ?? false;

  return (
    <div className="device-detail">
      <div className="device-header">
        <div className="device-title">
          <h2>{device.name}</h2>
          <span className="device-model">{device.model}</span>
        </div>
        <div className="device-status-large">
          <span className={`status-indicator ${device.isOnline ? 'online' : 'offline'}`} />
          <span>{device.isOnline ? 'Online' : 'Offline'}</span>
        </div>
      </div>

      <div className="battery-summary">
        <div className="battery-large">
          <div className="battery-body">
            <div 
              className="battery-level-fill" 
              style={{ 
                width: `${batteryLevel}%`,
                backgroundColor: batteryLevel <= 10 ? '#ef4444' : batteryLevel <= 20 ? '#f59e0b' : '#22c55e'
              }}
            >
              {isCharging && <span className="charging-bolt">⚡</span>}
            </div>
          </div>
          <div className="battery-cap">{batteryLevel}%</div>
        </div>
        <div className="battery-info">
          <p>{isCharging ? '⚡ Charging' : '🔋 Discharging'}</p>
          {lastReading?.temperature && (
            <p>Temperature: {(lastReading.temperature / 10).toFixed(1)}°C</p>
          )}
          {lastReading?.voltage && (
            <p>Voltage: {(lastReading.voltage / 1000).toFixed(2)}V</p>
          )}
          {lastReading?.health && (
            <p>Health: {lastReading.health}</p>
          )}
          {lastReading?.technology && (
            <p>Technology: {lastReading.technology}</p>
          )}
          <p className="last-update">
            Last update: {lastReading ? new Date(lastReading.timestamp).toLocaleString() : 'Never'}
          </p>
        </div>
      </div>

      <div className="chart-section">
        <h3>Battery History (Last 200 readings)</h3>
        {loading ? (
          <div className="loading">Loading history...</div>
        ) : history.length > 0 ? (
          <BatteryChart readings={history} deviceName={device.name} />
        ) : (
          <div className="no-data">No history data available</div>
        )}
      </div>
    </div>
  );
}

export default App;