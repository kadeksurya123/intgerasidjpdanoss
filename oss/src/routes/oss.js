/**
 * OSS Routes - Endpoint pendaftaran usaha
 * POST /api/oss/register
 */

const express = require('express');
const router = express.Router();
const axios = require('axios');

const { generateNIB } = require('../utils/nibGenerator');
const logger = require('../utils/logger');
const {
  saveRegistration,
  checkNIKExists,
  checkNIBExists,
  saveAuditLog,
  getAllRegistrations,
  updateRegistrationStatus
} = require('../database/db');
const { validateRegistrationInput, requestAuditLogger } = require('../middleware/validation');

// Terapkan audit logger pada semua route OSS
router.use(requestAuditLogger);

/**
 * POST /api/oss/register
 * Endpoint utama pendaftaran usaha baru
 */
router.post('/register', validateRegistrationInput, async (req, res) => {
  const { npwp, nama_pemilik, nik, nama_usaha, jenis_usaha, alamat, email_pemilik } = req.validatedBody || req.body;
  const requestIp = req.ip || req.connection.remoteAddress;
  const userAgent = req.get('User-Agent');

  try {
    // ── Validasi Sinkron Dicabut (Asynchronous Workflow) ──────────────
    // Pendaftaran akan langsung disimpan sebagai PENDING.
    
    // ── Cek duplikasi NIK ──────────────────────────────────────────────────
    const existingNIK = checkNIKExists(nik);
    if (existingNIK) {
      logger.warn(`⚠️  NIK sudah terdaftar`, { nik_masked: `${nik.substring(0, 6)}****` });
      return res.status(409).json({
        success: false,
        code: 'NIK_ALREADY_REGISTERED',
        message: `NIK sudah terdaftar dengan usaha "${existingNIK.nama_usaha}" (NIB: ${existingNIK.nib})`
      });
    }

    // ── Generate NIB unik ──────────────────────────────────────────────────
    let nib;
    let nibAttempts = 0;
    do {
      nib = generateNIB();
      nibAttempts++;
      if (nibAttempts > 10) throw new Error('Gagal generate NIB unik setelah 10 percobaan');
    } while (checkNIBExists(nib));

    const registrationData = {
      nib,
      npwp,
      nama_pemilik,
      nik_pemilik: nik,
      nama_usaha,
      jenis_usaha,
      alamat,
      email_pemilik,
      created_at: new Date().toISOString()
    };

    // ── Simpan ke database ─────────────────────────────────────────────────
    const saved = saveRegistration(registrationData);
    logger.auditRegistration(registrationData);

    // ── Simpan audit log ke DB ─────────────────────────────────────────────
    saveAuditLog({
      event_type: 'BUSINESS_REGISTRATION',
      event_code: 'OSS-REG-001',
      nib,
      description: `Pendaftaran usaha baru: ${nama_usaha} oleh ${nama_pemilik} dengan NPWP ${npwp}`,
      ip_address: requestIp,
      user_agent: userAgent,
      payload: JSON.stringify({ nib, npwp, nama_usaha, jenis_usaha })
    });

    // Tulis log ke file teks audit
    logger.writeGatewayAuditLog(nib, 'DJP_Validated');

    // ── Sinkronisasi NIB ke DJP ────────────────────────────────────────────
    let syncStatusText = 'Failed';
    try {
        await axios.post('http://localhost:4000/api/djp/sync-nib', {
            npwp,
            nib,
            nama_usaha,
            nik_pemilik: nik
        });
        syncStatusText = 'Synced';
        logger.info(`🔗 Berhasil mengirim data NIB ${nib} ke DJP Online untuk divalidasi.`);
    } catch(err) {
        logger.warn(`⚠️ Gagal sinkronisasi NIB ke DJP: ${err.message}`);
    }

    // ── Susun response ─────────────────────────────────────────────────────
    const responseData = {
      success: true,
      code: 'REGISTRATION_SUCCESS',
      message: 'Pendaftaran usaha berhasil! NIB Anda telah diterbitkan.',
      data: {
        nib,
        nama_pemilik,
        nama_usaha,
        jenis_usaha,
        alamat,
        status: 'PENDING',
        tanggal_terbit: registrationData.created_at
      },
      interoperabilitas: {
        gateway_status: 'MENUNGGU VALIDASI',
        gateway_detail: 'Data telah dikirim ke DJP Online dan menunggu validasi manual admin DJP.',
        tujuan_sistem: ['DJP Online']
      }
    };

    logger.info(`✅ Pendaftaran diterima (PENDING)`, {
      nib,
      nama_usaha,
      djp_validated: false,
      status: 'PENDING'
    });

    return res.status(201).json(responseData);

  } catch (error) {
    logger.auditError('Registration Endpoint', error);

    // Simpan audit error
    saveAuditLog({
      event_type: 'SYSTEM_ERROR',
      event_code: 'OSS-ERR-001',
      nib: null,
      description: `Error pada proses pendaftaran: ${error.message}`,
      ip_address: requestIp,
      user_agent: userAgent,
      payload: JSON.stringify({ nama_usaha, error: error.message })
    });

    return res.status(500).json({
      success: false,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Terjadi kesalahan sistem. Silakan coba lagi atau hubungi administrator.'
    });
  }
});

/**
 * GET /api/oss/registrations
 * Endpoint monitoring data pendaftaran (untuk admin/audit)
 */
router.get('/registrations', (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const offset = parseInt(req.query.offset) || 0;
    const email = req.query.email || null;

    const data = getAllRegistrations(limit, offset, email);

    logger.info(`📋 Data pendaftaran diakses`, {
      ip: req.ip,
      count: data.length,
      limit,
      offset
    });

    return res.json({
      success: true,
      total: data.length,
      limit,
      offset,
      data
    });
  } catch (error) {
    logger.auditError('Get Registrations', error);
    return res.status(500).json({ success: false, message: 'Gagal mengambil data' });
  }
});

/**
 * GET /api/oss/health
 * Health check endpoint
 */
router.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    service: 'OSS System',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    gateway_url: process.env.GATEWAY_URL || 'http://localhost:4000/api/gateway/trigger'
  });
});

/**
 * POST /api/oss/webhook/status
 * Endpoint Webhook untuk menerima update status dari sistem eksternal (DJP)
 */
router.post('/webhook/status', express.json(), (req, res) => {
  try {
    const { nib, status } = req.body;
    
    if (!nib || !status) {
      return res.status(400).json({ success: false, message: 'NIB dan status harus disertakan' });
    }

    // Update database
    updateRegistrationStatus(nib, status);

    logger.info(`🔔 Webhook: Status NIB ${nib} diperbarui menjadi ${status} oleh DJP`);
    
    return res.json({ success: true, message: 'Status berhasil diperbarui' });
  } catch (error) {
    logger.error(`❌ Webhook Error: ${error.message}`);
    return res.status(500).json({ success: false, message: 'Gagal memproses webhook' });
  }
});

module.exports = router;
