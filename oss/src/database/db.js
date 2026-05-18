/**
 * Database Layer - SQLite sebagai penyimpanan lokal
 * Simulasi database OSS untuk menyimpan data pendaftaran usaha
 */

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const logger = require('../utils/logger');

const dbDir = path.join(__dirname, '../../data');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const DB_PATH = path.join(dbDir, 'oss_database.sqlite');

let db;

/**
 * Inisialisasi koneksi dan skema database
 */
const initDatabase = () => {
  try {
    db = new Database(DB_PATH);

    // Aktifkan WAL mode untuk performa lebih baik
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');

    // Buat tabel pendaftaran usaha
    db.exec(`
      CREATE TABLE IF NOT EXISTS pendaftaran_usaha (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nib TEXT UNIQUE NOT NULL,
        nama_pemilik TEXT NOT NULL,
        nik_pemilik TEXT NOT NULL,
        npwp TEXT DEFAULT '',
        nama_usaha TEXT NOT NULL,
        jenis_usaha TEXT NOT NULL,
        alamat TEXT NOT NULL,
        status TEXT DEFAULT 'PENDING',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        gateway_synced INTEGER DEFAULT 0,
        gateway_synced_at DATETIME
      );

      CREATE INDEX IF NOT EXISTS idx_nib ON pendaftaran_usaha(nib);
      CREATE INDEX IF NOT EXISTS idx_nik ON pendaftaran_usaha(nik_pemilik);
      CREATE INDEX IF NOT EXISTS idx_created_at ON pendaftaran_usaha(created_at);
    `);

    // Migration for email_pemilik
    const tableInfo = db.prepare("PRAGMA table_info(pendaftaran_usaha)").all();
    const hasEmailCol = tableInfo.some(col => col.name === 'email_pemilik');
    if (!hasEmailCol) {
      db.exec("ALTER TABLE pendaftaran_usaha ADD COLUMN email_pemilik TEXT DEFAULT ''");
    }

    // Migration for npwp
    const hasNpwpCol = tableInfo.some(col => col.name === 'npwp');
    if (!hasNpwpCol) {
      db.exec("ALTER TABLE pendaftaran_usaha ADD COLUMN npwp TEXT DEFAULT ''");
    }

    // Buat tabel audit log untuk PDN
    db.exec(`
      CREATE TABLE IF NOT EXISTS audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_type TEXT NOT NULL,
        event_code TEXT NOT NULL,
        nib TEXT,
        description TEXT,
        ip_address TEXT,
        user_agent TEXT,
        payload TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_audit_nib ON audit_log(nib);
      CREATE INDEX IF NOT EXISTS idx_audit_event ON audit_log(event_type);
    `);

    logger.info('✅ Database SQLite berhasil diinisialisasi', { db_path: DB_PATH });
    return db;
  } catch (error) {
    logger.auditError('Database Initialization', error);
    throw error;
  }
};

/**
 * Simpan data pendaftaran usaha baru
 */
const saveRegistration = (data) => {
  const stmt = db.prepare(`
    INSERT INTO pendaftaran_usaha 
      (nib, nama_pemilik, nik_pemilik, npwp, nama_usaha, jenis_usaha, alamat, status, email_pemilik)
    VALUES 
      (@nib, @nama_pemilik, @nik_pemilik, @npwp, @nama_usaha, @jenis_usaha, @alamat, 'PENDING', @email_pemilik)
  `);

  const result = stmt.run({ email_pemilik: '', ...data });
  return { id: result.lastInsertRowid, ...data };
};

/**
 * Cek apakah NIK sudah terdaftar sebelumnya
 */
const checkNIKExists = (nik) => {
  const stmt = db.prepare('SELECT nib, nama_usaha FROM pendaftaran_usaha WHERE nik_pemilik = ?');
  return stmt.get(nik);
};

/**
 * Cek apakah NIB sudah ada (untuk menghindari duplikat)
 */
const checkNIBExists = (nib) => {
  const stmt = db.prepare('SELECT id FROM pendaftaran_usaha WHERE nib = ?');
  return stmt.get(nib);
};

/**
 * Update status sinkronisasi gateway
 */
const updateGatewaySync = (nib, synced) => {
  const stmt = db.prepare(`
    UPDATE pendaftaran_usaha 
    SET gateway_synced = ?, gateway_synced_at = CURRENT_TIMESTAMP
    WHERE nib = ?
  `);
  stmt.run(synced ? 1 : 0, nib);
};

/**
 * Simpan audit log ke database
 */
const saveAuditLog = (logData) => {
  const stmt = db.prepare(`
    INSERT INTO audit_log (event_type, event_code, nib, description, ip_address, user_agent, payload)
    VALUES (@event_type, @event_code, @nib, @description, @ip_address, @user_agent, @payload)
  `);
  stmt.run(logData);
};

/**
 * Ambil semua data pendaftaran (untuk keperluan monitoring)
 */
const getAllRegistrations = (limit = 50, offset = 0, email = null) => {
  let query = `
    SELECT 
      id, nib, nama_pemilik, npwp,
      substr(nik_pemilik, 1, 6) || '****' || substr(nik_pemilik, 13) as nik_masked,
      nama_usaha, jenis_usaha, alamat, status,
      gateway_synced, created_at
    FROM pendaftaran_usaha 
  `;
  
  const params = [];
  
  if (email) {
    query += ` WHERE email_pemilik = ? `;
    params.push(email);
  }
  
  query += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`;
  params.push(limit, offset);

  const stmt = db.prepare(query);
  return stmt.all(...params);
};

/**
 * Dapatkan koneksi database yang aktif
 */
const getDB = () => db;

/**
 * Update status pendaftaran dari webhook
 */
const updateRegistrationStatus = (nib, status) => {
  const stmt = db.prepare(`
    UPDATE pendaftaran_usaha 
    SET status = ?, updated_at = CURRENT_TIMESTAMP
    WHERE nib = ?
  `);
  stmt.run(status, nib);
};

module.exports = {
  initDatabase,
  saveRegistration,
  checkNIKExists,
  checkNIBExists,
  updateGatewaySync,
  saveAuditLog,
  getAllRegistrations,
  getDB,
  updateRegistrationStatus
};
