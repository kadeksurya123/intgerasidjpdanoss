/**
 * Simulasi API Gateway - Port 4000
 * Menerima data dari OSS System dan mendistribusikan ke sistem downstream:
 * - DJP Online (Direktorat Jenderal Pajak)
 */

const express = require('express');
const app = express();
const GATEWAY_PORT = 4000;

app.use(express.json());

// ── Middleware Simulasi OAuth 2.0 ─────────────────────────────────────────────
const oauthMiddleware = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    console.log(`[GATEWAY] ❌ Akses Ditolak: Token OAuth tidak ditemukan dari ${req.ip}`);
    return res.status(401).json({
      success: false,
      code: 'UNAUTHORIZED',
      message: 'Akses ditolak. Token otorisasi tidak valid atau tidak ditemukan.'
    });
  }

  const token = authHeader.split(' ')[1];
  
  // Simulasi validasi token
  const validTokens = ['mock-oauth2-token-oss-123', 'token-rahasia-djp-999'];
  if (!validTokens.includes(token)) {
    console.log(`[GATEWAY] ❌ Akses Ditolak: Token Invalid (${token})`);
    return res.status(401).json({
      success: false,
      code: 'INVALID_TOKEN',
      message: 'Token tidak valid atau sudah kedaluwarsa.'
    });
  }

  // Jika token valid, lanjutkan ke proses berikutnya
  console.log(`[GATEWAY] 🔐 Otorisasi Berhasil menggunakan token: ${token}`);
  next();
};

// Simulasi "database" downstream
const receivedData = [];

/**
 * POST /api/gateway/trigger
 * Endpoint utama yang menerima data dari OSS System
 */
app.post('/api/gateway/trigger', oauthMiddleware, (req, res) => {
  const { event, source, version, timestamp, data, metadata } = req.body;

  const receiveTime = new Date().toISOString();

  console.log('\n' + '═'.repeat(60));
  console.log(`[GATEWAY] 📨 DATA MASUK DARI: ${source}`);
  console.log(`[GATEWAY] Event : ${event}`);
  console.log(`[GATEWAY] NIB   : ${data?.nib}`);
  console.log(`[GATEWAY] Usaha : ${data?.nama_usaha}`);
  console.log(`[GATEWAY] Tujuan: ${metadata?.tujuan?.join(', ')}`);
  console.log('═'.repeat(60));

  // Simulasi distribusi ke sistem downstream
  const distributionResult = distributeToSystems(data, metadata);

  // Simpan data yang diterima
  receivedData.push({
    event,
    source,
    received_at: receiveTime,
    data,
    distribution: distributionResult
  });

  return res.status(200).json({
    success: true,
    message: 'Data berhasil diterima dan didistribusikan oleh API Gateway',
    gateway_id: `GW-${Date.now()}`,
    received_at: receiveTime,
    distribution_summary: distributionResult
  });
});

/**
 * Simulasi distribusi data ke sistem downstream
 */
const distributeToSystems = (data, metadata) => {
  const targets = metadata?.tujuan || [];
  const results = {};

  targets.forEach(target => {
    // Simulasi pengiriman (random success/delay)
    const isSuccess = Math.random() > 0.1; // 90% success rate
    results[target] = {
      status: isSuccess ? 'DELIVERED' : 'QUEUED',
      timestamp: new Date().toISOString(),
      detail: isSuccess
        ? `Data NIB ${data?.nib} berhasil diterima oleh ${target}`
        : `Pengiriman ke ${target} gagal, masuk antrian retry`
    };

    console.log(`[GATEWAY → ${target}] ${results[target].status}: NIB ${data?.nib}`);
  });

  return results;
};

/**
 * GET /api/gateway/received
 * Melihat data yang sudah diterima gateway
 */
app.get('/api/gateway/received', (req, res) => {
  res.json({
    total: receivedData.length,
    data: receivedData.slice(-20) // 20 data terakhir
  });
});

app.get('/', (req, res) => {
  res.json({
    nama_sistem: 'API Gateway - Interoperabilitas',
    status: 'AKTIF',
    versi: '1.0.0',
    endpoints: {
      trigger: 'POST /api/gateway/trigger',
      received: 'GET  /api/gateway/received'
    }
  });
});

app.listen(GATEWAY_PORT, () => {
  console.log('\n' + '═'.repeat(60));
  console.log(`🔌 API Gateway berjalan di port ${GATEWAY_PORT}`);
  console.log(`📥 Endpoint: POST http://localhost:${GATEWAY_PORT}/api/gateway/trigger`);
  console.log('═'.repeat(60) + '\n');
});

module.exports = app;
