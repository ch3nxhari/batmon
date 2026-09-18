import Database from 'better-sqlite3';
import { resolve } from 'path';
import { existsSync, mkdirSync } from 'fs';
import { BatteryReading, Device, DeviceSettings } from './types';

const DB_PATH = process.env.DB_PATH || resolve(process.cwd(), 'database.sqlite');

export class DatabaseService {
  private db: Database.Database;

  constructor() {
    const dbDir = resolve(DB_PATH, '..');
    if (!existsSync(dbDir)) {
      mkdirSync(dbDir, { recursive: true });
    }
    this.db = new Database(DB_PATH);
    this.initialize();
  }

  private initialize(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS devices (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        model TEXT NOT NULL,
        android_version TEXT NOT NULL,
        api_key TEXT NOT NULL UNIQUE,
        created_at INTEGER NOT NULL,
        last_seen INTEGER NOT NULL,
        alert_threshold INTEGER DEFAULT 20,
        critical_threshold INTEGER DEFAULT 10,
        send_interval INTEGER DEFAULT 300
      );

      CREATE TABLE IF NOT EXISTS battery_readings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        device_id TEXT NOT NULL,
        timestamp INTEGER NOT NULL,
        level INTEGER NOT NULL,
        is_charging INTEGER NOT NULL,
        charge_type TEXT,
        temperature INTEGER,
        health TEXT,
        voltage INTEGER,
        technology TEXT,
        synced INTEGER DEFAULT 0,
        created_at INTEGER DEFAULT (strftime('%s', 'now')),
        FOREIGN KEY (device_id) REFERENCES devices (id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_battery_device_time ON battery_readings(device_id, timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_battery_synced ON battery_readings(synced) WHERE synced = 0;
    `);
  }

  // Device operations
  createDevice(device: Device): void {
    const stmt = this.db.prepare(`
      INSERT INTO devices (id, name, model, android_version, api_key, created_at, last_seen, alert_threshold, critical_threshold, send_interval)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      device.id,
      device.name,
      device.model,
      device.androidVersion,
      device.apiKey,
      device.createdAt,
      device.lastSeen,
      device.settings.alertThreshold,
      device.settings.criticalThreshold,
      device.settings.sendInterval
    );
  }

  getDeviceById(id: string): Device | null {
    const row = this.db.prepare('SELECT * FROM devices WHERE id = ?').get(id) as any;
    return row ? this.mapRowToDevice(row) : null;
  }

  getDeviceByApiKey(apiKey: string): Device | null {
    const row = this.db.prepare('SELECT * FROM devices WHERE api_key = ?').get(apiKey) as any;
    return row ? this.mapRowToDevice(row) : null;
  }

  getAllDevices(): Device[] {
    const rows = this.db.prepare('SELECT * FROM devices ORDER BY last_seen DESC').all() as any[];
    return rows.map(this.mapRowToDevice);
  }

  updateDeviceLastSeen(id: string): void {
    this.db.prepare('UPDATE devices SET last_seen = ? WHERE id = ?').run(Date.now(), id);
  }

  deleteDevice(id: string): void {
    this.db.prepare('DELETE FROM devices WHERE id = ?').run(id);
  }

  // Battery reading operations
  insertReading(reading: BatteryReading): number {
    const stmt = this.db.prepare(`
      INSERT INTO battery_readings (device_id, timestamp, level, is_charging, charge_type, temperature, health, voltage, technology)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(
      reading.deviceId,
      reading.timestamp,
      reading.level,
      reading.isCharging ? 1 : 0,
      reading.chargeType || null,
      reading.temperature || null,
      reading.health || null,
      reading.voltage || null,
      reading.technology || null
    );
    return result.lastInsertRowid as number;
  }

  insertReadings(readings: BatteryReading[]): number[] {
    const stmt = this.db.prepare(`
      INSERT INTO battery_readings (device_id, timestamp, level, is_charging, charge_type, temperature, health, voltage, technology)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const transaction = this.db.transaction((readings: BatteryReading[]) => {
      const ids: number[] = [];
      for (const reading of readings) {
        const result = stmt.run(
          reading.deviceId,
          reading.timestamp,
          reading.level,
          reading.isCharging ? 1 : 0,
          reading.chargeType || null,
          reading.temperature || null,
          reading.health || null,
          reading.voltage || null,
          reading.technology || null
        );
        ids.push(result.lastInsertRowid as number);
      }
      return ids;
    });
    return transaction(readings);
  }

  getUnsyncedReadings(deviceId: string, limit: number): BatteryReading[] {
    const rows = this.db.prepare(`
      SELECT * FROM battery_readings 
      WHERE device_id = ? AND synced = 0 
      ORDER BY timestamp ASC 
      LIMIT ?
    `).all(deviceId, limit) as any[];
    return rows.map(this.mapRowToReading);
  }

  getRecentReadings(deviceId: string, limit: number): BatteryReading[] {
    const rows = this.db.prepare(`
      SELECT * FROM battery_readings 
      WHERE device_id = ? 
      ORDER BY timestamp DESC 
      LIMIT ?
    `).all(deviceId, limit) as any[];
    return rows.map(this.mapRowToReading);
  }

  getBatteryHistory(deviceId: string, limit: number, offset: number, startTime?: number, endTime?: number): BatteryReading[] {
    let query = 'SELECT * FROM battery_readings WHERE device_id = ?';
    const params: any[] = [deviceId];

    if (startTime) {
      query += ' AND timestamp >= ?';
      params.push(startTime);
    }
    if (endTime) {
      query += ' AND timestamp <= ?';
      params.push(endTime);
    }

    query += ' ORDER BY timestamp DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const rows = this.db.prepare(query).all(...params) as any[];
    return rows.map(this.mapRowToReading);
  }

  markAsSynced(ids: number[]): void {
    if (ids.length === 0) return;
    const placeholders = ids.map(() => '?').join(',');
    this.db.prepare(`UPDATE battery_readings SET synced = 1 WHERE id IN (${placeholders})`).run(...ids);
  }

  deleteOldReadings(cutoff: number): number {
    const result = this.db.prepare('DELETE FROM battery_readings WHERE timestamp < ?').run(cutoff);
    return result.changes;
  }

  private mapRowToDevice(row: any): Device {
    return {
      id: row.id,
      name: row.name,
      model: row.model,
      androidVersion: row.android_version,
      apiKey: row.api_key,
      createdAt: row.created_at,
      lastSeen: row.last_seen,
      settings: {
        alertThreshold: row.alert_threshold,
        criticalThreshold: row.critical_threshold,
        sendInterval: row.send_interval
      }
    };
  }

  private mapRowToReading(row: any): BatteryReading {
    return {
      deviceId: row.device_id,
      timestamp: row.timestamp,
      level: row.level,
      isCharging: row.is_charging === 1,
      chargeType: row.charge_type as BatteryReading['chargeType'],
      temperature: row.temperature,
      health: row.health as BatteryReading['health'],
      voltage: row.voltage,
      technology: row.technology
    };
  }

  close(): void {
    this.db.close();
  }
}

export const database = new DatabaseService();