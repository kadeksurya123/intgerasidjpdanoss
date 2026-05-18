/**
 * OSS System - Online Single Submission
 * Entry point aplikasi Express.js
 * 
 * Sistem pendaftaran usaha terintegrasi dengan:
 * - Database SQLite lokal
 * - API Gateway untuk interoperabilitas (DJP Online)
 * - Audit logging
 */

const express = require('express');
const path = require('path');
const { initDatabase } = require('./database/db');
const logger = require('./utils/logger');
const ossRoutes = require('./routes/oss');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware Global ────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../public')));

// Trust proxy (jika di belakang nginx/load balancer)
app.set('trust proxy', 1);

// ── Security Headers sederhana ───────────────────────────────────────────────
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Powered-By', 'OSS-System/1.0');
  next();
});

// ── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/oss', ossRoutes);

// Root info
app.get('/', (req, res) => {
  res.json({
    nama_sistem: 'Online Single Submission (OSS)',
    versi: '1.0.0',
    deskripsi: 'Sistem pendaftaran usaha terintegrasi untuk Perizinan Berusaha',
    endpoints: {
      pendaftaran: 'POST /api/oss/register',
      monitoring: 'GET  /api/oss/registrations',
      health: 'GET  /api/oss/health'
    },
    penyelenggara: 'Badan Koordinasi Penanaman Modal (BKPM)',
    timestamp: new Date().toISOString()
  });
});

// 404 handler
app.use((req, res) => {
  logger.warn(`404 - Route tidak ditemukan: ${req.method} ${req.path}`);
  res.status(404).json({
    success: false,
    code: 'NOT_FOUND',
    message: `Endpoint ${req.method} ${req.path} tidak ditemukan`
  });
});

// Global error handler
app.use((err, req, res, next) => {
  logger.auditError('Unhandled Express Error', err);
  res.status(500).json({
    success: false,
    code: 'INTERNAL_ERROR',
    message: 'Terjadi kesalahan pada server'
  });
});

// ── Boot ─────────────────────────────────────────────────────────────────────
const startServer = () => {
  try {
    // Inisialisasi database
    initDatabase();

    app.listen(PORT, () => {
      logger.info(`\n${'='.repeat(60)}`);
      logger.info(`🚀 OSS System berjalan di port ${PORT}`);
      logger.info(`📋 Endpoint pendaftaran: POST http://localhost:${PORT}/api/oss/register`);
      logger.info(`📊 Monitoring: GET http://localhost:${PORT}/api/oss/registrations`);
      logger.info(`🔗 API Gateway target: ${process.env.GATEWAY_URL || 'http://localhost:4000/api/gateway/trigger'}`);
      logger.info(`${'='.repeat(60)}\n`);
    });

  } catch (error) {
    logger.error('❌ Gagal menjalankan server OSS', { error: error.message });
    process.exit(1);
  }
};

startServer();

module.exports = app;
