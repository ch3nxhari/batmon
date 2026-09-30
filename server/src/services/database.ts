import { resolve } from 'path';
import { existsSync, mkdirSync } from 'fs';
import { BatteryReading, Device } from '../types';

interface DatabaseAdapter {
  initialize(): void | Promise<void>;
  // Device operations
  createDevice(device: Device): void | Promise<void>;
  getDeviceById(id: string): Device | null | Promise<Device | null>;
  getDeviceByApiKey(apiKey: string): Device | null | Promise<Device | null>;
  getAllDevices(): Device[] | Promise<Device[]>;
  updateDeviceLastSeen(id: string): void | Promise<void>;
  updateDeviceSettings(id: string, settings: Device['settings']): void | Promise<void>;
  deleteDevice(id: string): void | Promise<void>;
  // Pairing operations
  createPairingCode(code: string, deviceId: string, expiresAt: number): void | Promise<void>;
  consumePairingCode(code: string): string | null | Promise<string | null>;
  deletePairingCodesForDevice(deviceId: string): void | Promise<void>;
  deleteExpiredPairingCodes(now: number): void | Promise<void>;
  // Battery reading operations
  insertReading(reading: BatteryReading): number | Promise<number>;
  insertReadings(readings: BatteryReading[]): number[] | Promise<number[]>;
  getUnsyncedReadings(deviceId: string, limit: number): BatteryReading[] | Promise<BatteryReading[]>;
  getRecentReadings(deviceId: string, limit: number): BatteryReading[] | Promise<BatteryReading[]>;
  getBatteryHistory(deviceId: string, limit: number, offset: number, startTime?: number, endTime?: number): BatteryReading[] | Promise<BatteryReading[]>;
  markAsSynced(ids: number[]): void | Promise<void>;
  deleteOldReadings(cutoff: number): number | Promise<number>;
  close(): void | Promise<void>;
}

let adapter: DatabaseAdapter | null = null;
let initPromise: Promise<void> | null = null;

function createAdapter(): DatabaseAdapter {
  const dbUrl = process.env.DATABASE_URL;

  if (dbUrl && dbUrl.startsWith('postgres')) {
    return new PostgresAdapter(dbUrl);
  }

  // Serverless runtimes cannot load the better-sqlite3 native module and have
  // no persistent disk, so PostgreSQL is required there. Detect this early and
  // fail with an actionable message instead of crashing the whole function.
  if (process.env.VERCEL) {
    throw new Error(
      'DATABASE_URL is not set. On Vercel you must provide a PostgreSQL connection string (e.g. from Neon or Supabase).'
    );
  }

  try {
    return new SqliteAdapter();
  } catch {
    throw new Error('Database not configured. Set DATABASE_URL for PostgreSQL or install better-sqlite3 for SQLite.');
  }
}

/**
 * Returns the shared adapter, creating and initializing it exactly once.
 * Initialization is awaited by callers so a cold start cannot serve requests
 * against a half-ready database (which surfaced as FUNCTION_INVOCATION_FAILED).
 */
async function getAdapter(): Promise<DatabaseAdapter> {
  if (adapter) return adapter;
  if (!initPromise) {
    initPromise = (async () => {
      const created = createAdapter();
      await created.initialize();
      adapter = created;
    })().catch((err) => {
      // Allow a later request to retry instead of caching a broken promise.
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return adapter as unknown as DatabaseAdapter;
}

class SqliteAdapter implements DatabaseAdapter {
  private Database: any;
  private db: any;
  private DB_PATH = process.env.DB_PATH || resolve(process.cwd(), 'database.sqlite');

  constructor() {
    try {
      this.Database = require('better-sqlite3');
    } catch (e) {
      throw new Error('better-sqlite3 not installed. Run "npm install better-sqlite3" or set DATABASE_URL for PostgreSQL.');
    }
  }

  initialize(): void {
    if (!this.Database) {
      throw new Error('better-sqlite3 not available');
    }
    const dbDir = resolve(this.DB_PATH, '..');
    if (!existsSync(dbDir)) {
      mkdirSync(dbDir, { recursive: true });
    }
    this.db = new this.Database(this.DB_PATH);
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

      CREATE TABLE IF NOT EXISTS pairing_codes (
        code TEXT PRIMARY KEY,
        device_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at INTEGER DEFAULT (strftime('%s', 'now')),
        FOREIGN KEY (device_id) REFERENCES devices (id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_pairing_device ON pairing_codes(device_id);

      CREATE INDEX IF NOT EXISTS idx_battery_device_time ON battery_readings(device_id, timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_battery_synced ON battery_readings(synced) WHERE synced = 0;
    `);
  }

  createDevice(device: Device): void {
    const stmt = this.db.prepare(`
      INSERT INTO devices (id, name, model, android_version, api_key, created_at, last_seen, alert_threshold, critical_threshold, send_interval)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      device.id, device.name, device.model, device.androidVersion,
      device.apiKey, device.createdAt, device.lastSeen,
      device.settings.alertThreshold, device.settings.criticalThreshold, device.settings.sendInterval
    );
  }

  getDeviceById(id: string): Device | null {
    const row = this.db.prepare('SELECT * FROM devices WHERE id = ?').get(id);
    return row ? this.mapRowToDevice(row) : null;
  }

  getDeviceByApiKey(apiKey: string): Device | null {
    const row = this.db.prepare('SELECT * FROM devices WHERE api_key = ?').get(apiKey);
    return row ? this.mapRowToDevice(row) : null;
  }

  getAllDevices(): Device[] {
    const rows = this.db.prepare('SELECT * FROM devices ORDER BY last_seen DESC').all();
    return rows.map((row: any) => this.mapRowToDevice(row));
  }

  updateDeviceLastSeen(id: string): void {
    this.db.prepare('UPDATE devices SET last_seen = ? WHERE id = ?').run(Date.now(), id);
  }

  updateDeviceSettings(id: string, settings: Device['settings']): void {
    this.db.prepare(`
      UPDATE devices SET alert_threshold = ?, critical_threshold = ?, send_interval = ? WHERE id = ?
    `).run(settings.alertThreshold, settings.criticalThreshold, settings.sendInterval, id);
  }

  deleteDevice(id: string): void {
    this.db.prepare('DELETE FROM devices WHERE id = ?').run(id);
  }

  createPairingCode(code: string, deviceId: string, expiresAt: number): void {
    this.db.prepare('INSERT OR REPLACE INTO pairing_codes (code, device_id, expires_at) VALUES (?, ?, ?)')
      .run(code, deviceId, expiresAt);
  }

  consumePairingCode(code: string): string | null {
    const row = this.db.prepare('SELECT device_id, expires_at FROM pairing_codes WHERE code = ?').get(code) as
      | { device_id: string; expires_at: number }
      | undefined;
    if (!row) return null;

    // Single-use: remove it before returning so a code cannot be replayed.
    this.db.prepare('DELETE FROM pairing_codes WHERE code = ?').run(code);
    if (row.expires_at < Date.now()) return null;
    return row.device_id;
  }

  deletePairingCodesForDevice(deviceId: string): void {
    this.db.prepare('DELETE FROM pairing_codes WHERE device_id = ?').run(deviceId);
  }

  deleteExpiredPairingCodes(now: number): void {
    this.db.prepare('DELETE FROM pairing_codes WHERE expires_at < ?').run(now);
  }

  insertReading(reading: BatteryReading): number {
    const stmt = this.db.prepare(`
      INSERT INTO battery_readings (device_id, timestamp, level, is_charging, charge_type, temperature, health, voltage, technology)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(
      reading.deviceId, reading.timestamp, reading.level,
      reading.isCharging ? 1 : 0, reading.chargeType || null,
      reading.temperature || null, reading.health || null,
      reading.voltage || null, reading.technology || null
    );
    return result.lastInsertRowid;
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
          reading.deviceId, reading.timestamp, reading.level,
          reading.isCharging ? 1 : 0, reading.chargeType || null,
          reading.temperature || null, reading.health || null,
          reading.voltage || null, reading.technology || null
        );
        ids.push(result.lastInsertRowid);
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
    `).all(deviceId, limit);
    return rows.map((row: any) => this.mapRowToReading(row));
  }

  getRecentReadings(deviceId: string, limit: number): BatteryReading[] {
    const rows = this.db.prepare(`
      SELECT * FROM battery_readings 
      WHERE device_id = ? 
      ORDER BY timestamp DESC 
      LIMIT ?
    `).all(deviceId, limit);
    return rows.map((row: any) => this.mapRowToReading(row));
  }

  getBatteryHistory(deviceId: string, limit: number, offset: number, startTime?: number, endTime?: number): BatteryReading[] {
    let query = 'SELECT * FROM battery_readings WHERE device_id = ?';
    const params: any[] = [deviceId];

    if (startTime) { query += ' AND timestamp >= ?'; params.push(startTime); }
    if (endTime) { query += ' AND timestamp <= ?'; params.push(endTime); }

    query += ' ORDER BY timestamp DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const rows = this.db.prepare(query).all(...params);
    return rows.map((row: any) => this.mapRowToReading(row));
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
      id: row.id, name: row.name, model: row.model,
      androidVersion: row.android_version, apiKey: row.api_key,
      createdAt: row.created_at, lastSeen: row.last_seen,
      settings: { alertThreshold: row.alert_threshold, criticalThreshold: row.critical_threshold, sendInterval: row.send_interval }
    };
  }

  private mapRowToReading(row: any): BatteryReading {
    return {
      deviceId: row.device_id, timestamp: row.timestamp, level: row.level,
      isCharging: row.is_charging === 1, chargeType: row.charge_type,
      temperature: row.temperature, health: row.health, voltage: row.voltage, technology: row.technology
    };
  }

  close(): void {
    this.db.close();
  }
}

class PostgresAdapter implements DatabaseAdapter {
  private pool: any;
  private connectionString: string;

  constructor(connectionString: string) {
    this.connectionString = connectionString;
    const { Pool } = require('pg');
    this.pool = new Pool({ connectionString, ssl: { rejectUnauthorized: false } });
  }

  async initialize(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS devices (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        model TEXT NOT NULL,
        android_version TEXT NOT NULL,
        api_key TEXT NOT NULL UNIQUE,
        created_at BIGINT NOT NULL,
        last_seen BIGINT NOT NULL,
        alert_threshold INTEGER DEFAULT 20,
        critical_threshold INTEGER DEFAULT 10,
        send_interval INTEGER DEFAULT 300
      );

      CREATE TABLE IF NOT EXISTS battery_readings (
        id SERIAL PRIMARY KEY,
        device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
        timestamp BIGINT NOT NULL,
        level INTEGER NOT NULL,
        is_charging BOOLEAN NOT NULL,
        charge_type TEXT,
        temperature INTEGER,
        health TEXT,
        voltage INTEGER,
        technology TEXT,
        synced BOOLEAN DEFAULT FALSE,
        created_at BIGINT DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT
      );

      CREATE TABLE IF NOT EXISTS pairing_codes (
        code TEXT PRIMARY KEY,
        device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
        expires_at BIGINT NOT NULL,
        created_at BIGINT DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT
      );

      CREATE INDEX IF NOT EXISTS idx_pairing_device ON pairing_codes(device_id);

      CREATE INDEX IF NOT EXISTS idx_battery_device_time ON battery_readings(device_id, timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_battery_synced ON battery_readings(synced) WHERE synced = FALSE;
    `);
  }

  async createDevice(device: Device): Promise<void> {
    await this.pool.query(`
      INSERT INTO devices (id, name, model, android_version, api_key, created_at, last_seen, alert_threshold, critical_threshold, send_interval)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    `, [device.id, device.name, device.model, device.androidVersion, device.apiKey, device.createdAt, device.lastSeen, device.settings.alertThreshold, device.settings.criticalThreshold, device.settings.sendInterval]);
  }

  async getDeviceById(id: string): Promise<Device | null> {
    const { rows } = await this.pool.query('SELECT * FROM devices WHERE id = $1', [id]);
    return rows[0] ? this.mapRowToDevice(rows[0]) : null;
  }

  async getDeviceByApiKey(apiKey: string): Promise<Device | null> {
    const { rows } = await this.pool.query('SELECT * FROM devices WHERE api_key = $1', [apiKey]);
    return rows[0] ? this.mapRowToDevice(rows[0]) : null;
  }

  async getAllDevices(): Promise<Device[]> {
    const { rows } = await this.pool.query('SELECT * FROM devices ORDER BY last_seen DESC');
    return rows.map((row: any) => this.mapRowToDevice(row));
  }

  async updateDeviceLastSeen(id: string): Promise<void> {
    await this.pool.query('UPDATE devices SET last_seen = $1 WHERE id = $2', [Date.now(), id]);
  }

  async updateDeviceSettings(id: string, settings: Device['settings']): Promise<void> {
    await this.pool.query(
      'UPDATE devices SET alert_threshold = $1, critical_threshold = $2, send_interval = $3 WHERE id = $4',
      [settings.alertThreshold, settings.criticalThreshold, settings.sendInterval, id]
    );
  }

  async deleteDevice(id: string): Promise<void> {
    await this.pool.query('DELETE FROM devices WHERE id = $1', [id]);
  }

  async createPairingCode(code: string, deviceId: string, expiresAt: number): Promise<void> {
    await this.pool.query(`
      INSERT INTO pairing_codes (code, device_id, expires_at) VALUES ($1, $2, $3)
      ON CONFLICT (code) DO UPDATE SET device_id = EXCLUDED.device_id, expires_at = EXCLUDED.expires_at
    `, [code, deviceId, expiresAt]);
  }

  async consumePairingCode(code: string): Promise<string | null> {
    // DELETE ... RETURNING makes the lookup and the single-use removal atomic,
    // so two dashboards racing on the same code cannot both win.
    const { rows } = await this.pool.query(
      'DELETE FROM pairing_codes WHERE code = $1 RETURNING device_id, expires_at',
      [code]
    );
    const row = rows[0];
    if (!row) return null;
    if (Number(row.expires_at) < Date.now()) return null;
    return row.device_id;
  }

  async deletePairingCodesForDevice(deviceId: string): Promise<void> {
    await this.pool.query('DELETE FROM pairing_codes WHERE device_id = $1', [deviceId]);
  }

  async deleteExpiredPairingCodes(now: number): Promise<void> {
    await this.pool.query('DELETE FROM pairing_codes WHERE expires_at < $1', [now]);
  }

  async insertReading(reading: BatteryReading): Promise<number> {
    const { rows } = await this.pool.query(`
      INSERT INTO battery_readings (device_id, timestamp, level, is_charging, charge_type, temperature, health, voltage, technology)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id
    `, [reading.deviceId, reading.timestamp, reading.level, reading.isCharging, reading.chargeType, reading.temperature, reading.health, reading.voltage, reading.technology]);
    return rows[0].id;
  }

  async insertReadings(readings: BatteryReading[]): Promise<number[]> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const ids: number[] = [];
      for (const reading of readings) {
        const { rows } = await client.query(`
          INSERT INTO battery_readings (device_id, timestamp, level, is_charging, charge_type, temperature, health, voltage, technology)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id
        `, [reading.deviceId, reading.timestamp, reading.level, reading.isCharging, reading.chargeType, reading.temperature, reading.health, reading.voltage, reading.technology]);
        ids.push(rows[0].id);
      }
      await client.query('COMMIT');
      return ids;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async getUnsyncedReadings(deviceId: string, limit: number): Promise<BatteryReading[]> {
    const { rows } = await this.pool.query(`
      SELECT * FROM battery_readings 
      WHERE device_id = $1 AND synced = FALSE 
      ORDER BY timestamp ASC 
      LIMIT $2
    `, [deviceId, limit]);
    return rows.map((row: any) => this.mapRowToReading(row));
  }

  async getRecentReadings(deviceId: string, limit: number): Promise<BatteryReading[]> {
    const { rows } = await this.pool.query(`
      SELECT * FROM battery_readings 
      WHERE device_id = $1 
      ORDER BY timestamp DESC 
      LIMIT $2
    `, [deviceId, limit]);
    return rows.map((row: any) => this.mapRowToReading(row));
  }

  async getBatteryHistory(deviceId: string, limit: number, offset: number, startTime?: number, endTime?: number): Promise<BatteryReading[]> {
    let query = 'SELECT * FROM battery_readings WHERE device_id = $1';
    const params: any[] = [deviceId];
    let paramIndex = 2;

    if (startTime) { query += ` AND timestamp >= $${paramIndex++}`; params.push(startTime); }
    if (endTime) { query += ` AND timestamp <= $${paramIndex++}`; params.push(endTime); }

    query += ` ORDER BY timestamp DESC LIMIT $${paramIndex++} OFFSET $${paramIndex}`;
    params.push(limit, offset);

    const { rows } = await this.pool.query(query, params);
    return rows.map((row: any) => this.mapRowToReading(row));
  }

  async markAsSynced(ids: number[]): Promise<void> {
    if (ids.length === 0) return;
    const placeholders = ids.map((_, i) => `$${i + 1}`).join(',');
    await this.pool.query(`UPDATE battery_readings SET synced = TRUE WHERE id IN (${placeholders})`, ids);
  }

  async deleteOldReadings(cutoff: number): Promise<number> {
    const { rowCount } = await this.pool.query('DELETE FROM battery_readings WHERE timestamp < $1', [cutoff]);
    return rowCount || 0;
  }

  private mapRowToDevice(row: any): Device {
    return {
      id: row.id, name: row.name, model: row.model,
      androidVersion: row.android_version, apiKey: row.api_key,
      createdAt: row.created_at, lastSeen: row.last_seen,
      settings: { alertThreshold: row.alert_threshold, criticalThreshold: row.critical_threshold, sendInterval: row.send_interval }
    };
  }

  private mapRowToReading(row: any): BatteryReading {
    return {
      deviceId: row.device_id, timestamp: row.timestamp, level: row.level,
      isCharging: row.is_charging, chargeType: row.charge_type,
      temperature: row.temperature, health: row.health, voltage: row.voltage, technology: row.technology
    };
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

/**
 * Lazy proxy: the real adapter is created on first use and every method call
 * awaits initialization first. Importing this module never throws, so a
 * misconfigured or briefly unreachable database surfaces as a request error
 * rather than a serverless invocation failure.
 */
export const database = new Proxy({} as DatabaseAdapter, {
  get(_target, prop: string | symbol) {
    // Keep the object from looking like a thenable to `await`/Promise chaining.
    if (prop === 'then' || prop === 'constructor' || typeof prop === 'symbol') {
      return undefined;
    }
    return async (...args: unknown[]) => {
      const instance = await getAdapter();
      const method = (instance as unknown as Record<string, (...a: unknown[]) => unknown>)[prop];
      return method.apply(instance, args);
    };
  }
});