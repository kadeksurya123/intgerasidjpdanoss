/**
 * Validation Middleware - Validasi input pendaftaran OSS
 */

const { validateNIK } = require('../utils/nibGenerator');
const logger = require('../utils/logger');

/**
 * Middleware validasi body pendaftaran usaha
 */
const validateRegistrationInput = (req, res, next) => {
  const { npwp, nama_pemilik, nik, nama_usaha, jenis_usaha, alamat, email_pemilik } = req.body;
  const errors = [];

  // Validasi NPWP
  if (!npwp || typeof npwp !== 'string' || npwp.trim().length !== 15) {
    errors.push({ field: 'npwp', message: 'NPWP wajib diisi (15 digit angka)' });
  }

  // Validasi nama pemilik
  if (!nama_pemilik || typeof nama_pemilik !== 'string' || nama_pemilik.trim().length < 3) {
    errors.push({ field: 'nama_pemilik', message: 'Nama pemilik wajib diisi (minimal 3 karakter)' });
  }

  // Validasi NIK
  const nikValidation = validateNIK(nik);
  if (!nikValidation.valid) {
    errors.push({ field: 'nik', message: nikValidation.message });
  }

  // Validasi nama usaha
  if (!nama_usaha || typeof nama_usaha !== 'string' || nama_usaha.trim().length < 3) {
    errors.push({ field: 'nama_usaha', message: 'Nama usaha wajib diisi (minimal 3 karakter)' });
  }

  // Validasi jenis usaha
  if (!jenis_usaha || typeof jenis_usaha !== 'string' || jenis_usaha.trim().length < 2) {
    errors.push({ field: 'jenis_usaha', message: 'Jenis usaha wajib diisi' });
  }

  // Validasi alamat
  if (!alamat || typeof alamat !== 'string' || alamat.trim().length < 10) {
    errors.push({ field: 'alamat', message: 'Alamat wajib diisi (minimal 10 karakter)' });
  }

  if (errors.length > 0) {
    logger.warn('❌ Validasi input gagal', {
      ip: req.ip,
      errors,
      body_keys: Object.keys(req.body)
    });

    return res.status(422).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: 'Data pendaftaran tidak valid',
      errors
    });
  }

  // Sanitasi input
  req.validatedBody = {
    npwp: npwp.trim(),
    nama_pemilik: nama_pemilik.trim(),
    nik: nik.toString().trim(),
    nama_usaha: nama_usaha.trim(),
    jenis_usaha: jenis_usaha.trim(),
    alamat: alamat.trim(),
    email_pemilik: email_pemilik ? email_pemilik.trim() : ''
  };

  next();
};

/**
 * Middleware logging request untuk audit PDN
 */
const requestAuditLogger = (req, res, next) => {
  const start = Date.now();

  logger.info(`📥 REQUEST MASUK`, {
    method: req.method,
    path: req.path,
    ip: req.ip || req.connection.remoteAddress,
    user_agent: req.get('User-Agent'),
    content_type: req.get('Content-Type'),
    timestamp: new Date().toISOString()
  });

  // Log response setelah selesai
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info(`📤 RESPONSE TERKIRIM`, {
      method: req.method,
      path: req.path,
      status_code: res.statusCode,
      duration_ms: duration,
      ip: req.ip
    });
  });

  next();
};

module.exports = { validateRegistrationInput, requestAuditLogger };
