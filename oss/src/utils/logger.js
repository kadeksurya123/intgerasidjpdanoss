/**
 * Logger Utility - Sistem Logging untuk Audit
 * Mencatat semua aktivitas pendaftaran OSS untuk keperluan audit trail
 */

const { createLogger, format, transports } = require('winston');
const path = require('path');
const fs = require('fs');

// Pastikan direktori log tersedia
const logDir = path.join(__dirname, '../../logs');
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

// Format custom untuk log audit
const auditLogFormat = format.combine(
  format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  format.errors({ stack: true }),
  format.printf(({ timestamp, level, message, ...meta }) => {
    const metaStr = Object.keys(meta).length ? JSON.stringify(meta, null, 2) : '';
    return `[${timestamp}] [${level.toUpperCase()}] ${message}${metaStr ? '\n' + metaStr : ''}`;
  })
);

// Format JSON untuk log terstruktur (mesin-readable)
const jsonLogFormat = format.combine(
  format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  format.errors({ stack: true }),
  format.json()
);

const logger = createLogger({
  level: process.env.LOG_LEVEL || 'info',
  transports: [
    // Console output (human-readable)
    new transports.Console({
      format: format.combine(
        format.colorize(),
        auditLogFormat
      )
    }),

    // File log utama - semua level
    new transports.File({
      filename: path.join(logDir, 'oss-system.log'),
      format: auditLogFormat,
      maxsize: 10 * 1024 * 1024, // 10MB
      maxFiles: 30,
      tailable: true
    }),

    // File log khusus audit gateway (JSON terstruktur)
    new transports.File({
      filename: path.join(logDir, 'gateway-audit.log'),
      level: 'info',
      format: jsonLogFormat,
      maxsize: 50 * 1024 * 1024, // 50MB
      maxFiles: 90, // 90 hari retensi
      tailable: true
    }),

    // File log error terpisah
    new transports.File({
      filename: path.join(logDir, 'error.log'),
      level: 'error',
      format: jsonLogFormat,
      maxsize: 10 * 1024 * 1024,
      maxFiles: 30
    })
  ]
});

/**
 * Log khusus untuk event pendaftaran usaha baru
 */
logger.auditRegistration = (data) => {
  logger.info('🏢 PENDAFTARAN USAHA BARU MASUK', {
    audit_type: 'BUSINESS_REGISTRATION',
    audit_source: 'OSS_SYSTEM',
    event_code: 'OSS-REG-001',
    timestamp_epoch: Date.now(),
    data: {
      nib: data.nib,
      nama_usaha: data.nama_usaha,
      jenis_usaha: data.jenis_usaha,
      nik_pemilik: data.nik_pemilik ? `${data.nik_pemilik.substring(0, 6)}****${data.nik_pemilik.substring(12)}` : 'N/A', // Masking NIK
      nama_pemilik: data.nama_pemilik,
      alamat: data.alamat,
      status_pendaftaran: 'BERHASIL'
    }
  });
};

/**
 * Log untuk event interoperabilitas ke API Gateway
 */
logger.auditGatewaySync = (nib, status, detail = '') => {
  logger.info(`🔗 SINKRONISASI API GATEWAY`, {
    audit_type: 'GATEWAY_SYNC',
    event_code: 'OSS-GW-001',
    nib,
    status,
    detail,
    timestamp_epoch: Date.now()
  });
};

/**
 * Log untuk error sistem
 */
logger.auditError = (context, error) => {
  logger.error(`❌ SYSTEM ERROR`, {
    audit_type: 'SYSTEM_ERROR',
    event_code: 'OSS-ERR-001',
    context,
    error_message: error.message,
    timestamp_epoch: Date.now()
  });
};

/**
 * Log khusus format file text untuk audit gateway
 */
logger.writeGatewayAuditLog = (nib, status) => {
  try {
    const logFile = path.join(logDir, 'audit_gateway.log');
    const timestamp = new Date().toISOString();
    const logEntry = `[${timestamp}] - NIB: ${nib} - STATUS: ${status}\n`;
    fs.appendFileSync(logFile, logEntry);
  } catch (err) {
    console.error('Gagal menulis log audit', err);
  }
};

module.exports = logger;
