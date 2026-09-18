import { Device, BatteryReading } from '../../types';
import { formatDistanceToNow } from 'date-fns';

interface DeviceListProps {
  devices: Device[];
  selectedDeviceId: string | null;
  onSelect: (deviceId: string) => void;
  onDelete: (deviceId: string) => void;
}

export function DeviceList({ devices, selectedDeviceId, onSelect, onDelete }: DeviceListProps) {
  if (devices.length === 0) {
    return (
      <div className="device-list-empty">
        <p>No devices registered yet</p>
        <p className="hint">Click "Register Device" to add your first device</p>
      </div>
    );
  }

  return (
    <div className="device-list">
      {devices.map(device => (
        <DeviceCard
          key={device.id}
          device={device}
          isSelected={selectedDeviceId === device.id}
          onSelect={() => onSelect(device.id)}
          onDelete={() => onDelete(device.id)}
        />
      ))}
    </div>
  );
}

interface DeviceCardProps {
  device: Device;
  isSelected: boolean;
  onSelect: () => void;
  onDelete: () => void;
}

function DeviceCard({ device, isSelected, onSelect, onDelete }: DeviceCardProps) {
  const lastSeen = device.lastSeen ? formatDistanceToNow(new Date(device.lastSeen), { addSuffix: true }) : 'Never';
  const batteryLevel = device.lastReading?.level ?? 0;
  const isCharging = device.lastReading?.isCharging ?? false;
  const isOnline = device.isOnline ?? false;

  return (
    <div 
      className={`device-card ${isSelected ? 'selected' : ''} ${isOnline ? 'online' : 'offline'}`}
      onClick={onSelect}
    >
      <div className="device-header">
        <div className="device-info">
          <h3>{device.name}</h3>
          <span className="device-model">{device.model} • Android {device.androidVersion}</span>
        </div>
        <div className="device-status">
          <span className={`status-indicator ${isOnline ? 'online' : 'offline'}`} />
          <span className={isOnline ? 'online-text' : 'offline-text'}>
            {isOnline ? 'Online' : 'Offline'}
          </span>
        </div>
      </div>

      {device.lastReading && (
        <div className="battery-preview">
          <BatteryIndicator level={batteryLevel} isCharging={isCharging} />
          <div className="battery-details">
            <span>{batteryLevel}%</span>
            <span>{isCharging ? '⚡ Charging' : '🔋 Discharging'}</span>
          </div>
        </div>
      )}

      <div className="device-meta">
        <span>Last seen: {lastSeen}</span>
        <button className="delete-btn" onClick={(e) => { e.stopPropagation(); onDelete(); }}>
          Delete
        </button>
      </div>
    </div>
  );
}

interface BatteryIndicatorProps {
  level: number;
  isCharging: boolean;
}

function BatteryIndicator({ level, isCharging }: BatteryIndicatorProps) {
  const color = level <= 10 ? '#ef4444' : level <= 20 ? '#f59e0b' : '#22c55e';
  
  return (
    <div className="battery-indicator" style={{ '--battery-color': color }}>
      <div 
        className="battery-fill" 
        style={{ width: `${level}%`, backgroundColor: color }}
      >
        {isCharging && <span className="charging-icon">⚡</span>}
      </div>
    </div>
  );
}