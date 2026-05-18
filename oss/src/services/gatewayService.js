/**
 * Gateway Service - Interoperabilitas dengan API Gateway
 * Mengirimkan data pendaftaran ke API Gateway untuk diteruskan ke DJP Online
 */

const axios = require('axios');
const logger = require('../utils/logger');
const { updateGatewaySync } = require('../database/db');

const GATEWAY_URL = process.env.GATEWAY_URL || 'http://localhost:4000/api/gateway/trigger';
const GATEWAY_TIMEOUT = parseInt(process.env.GATEWAY_TIMEOUT) || 5000;
const GATEWAY_RETRY_ATTEMPTS = 3;

/**
 * Kirim data ke API Gateway dengan retry mechanism
 * @param {Object} registrationData - Data pendaftaran usaha
 * @returns {Object} Hasil pengiriman
 */
const sendToGateway = async (registrationData) => {
  // Struktur payload sesuai spesifikasi untuk DJP Online
  const gatewayPayload = {
    event: 'NEW_BUSINESS_REGISTRATION',
    source: 'OSS_SYSTEM',
    version: '1.0',
    timestamp: new Date().toISOString(),
    data: {
      nib: registrationData.nib,
      nama_usaha: registrationData.nama_usaha,
      nik_pemilik: registrationData.nik_pemilik,
      jenis_usaha: registrationData.jenis_usaha,
      nama_pemilik: registrationData.nama_pemilik,
      alamat: registrationData.alamat,
      tanggal_daftar: registrationData.created_at || new Date().toISOString()
    },
    metadata: {
      sistem_asal: 'OSS-BKPM',
      tujuan: ['DJP_ONLINE'],
      klasifikasi: 'INTERNAL'
    }
  };

  let lastError = null;

  // Retry loop dengan exponential backoff
  for (let attempt = 1; attempt <= GATEWAY_RETRY_ATTEMPTS; attempt++) {
    try {
      logger.info(`📡 Mengirim data ke API Gateway (percobaan ${attempt}/${GATEWAY_RETRY_ATTEMPTS})`, {
        nib: registrationData.nib,
        gateway_url: GATEWAY_URL
      });

      const response = await axios.post(GATEWAY_URL, gatewayPayload, {
        timeout: GATEWAY_TIMEOUT,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer mock-oauth2-token-oss-123',
          'X-OSS-Source': 'OSS-SYSTEM',
          'X-OSS-Version': '1.0',
          'X-Request-ID': `OSS-${registrationData.nib}-${Date.now()}`
        }
      });

      // Berhasil - update status di database
      await updateGatewaySync(registrationData.nib, true);

      logger.auditGatewaySync(
        registrationData.nib,
        'SUCCESS',
        `HTTP ${response.status} - ${JSON.stringify(response.data)}`
      );

      return {
        success: true,
        status_code: response.status,
        gateway_response: response.data,
        attempt
      };

    } catch (error) {
      lastError = error;
      const isLastAttempt = attempt === GATEWAY_RETRY_ATTEMPTS;

      if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
        logger.warn(`⚠️  API Gateway tidak dapat dijangkau (percobaan ${attempt})`, {
          nib: registrationData.nib,
          error_code: error.code,
          gateway_url: GATEWAY_URL
        });
      } else if (error.response) {
        logger.warn(`⚠️  API Gateway mengembalikan error HTTP ${error.response.status}`, {
          nib: registrationData.nib,
          status: error.response.status,
          data: error.response.data
        });
      }

      if (!isLastAttempt) {
        // Tunggu sebelum retry (exponential backoff: 1s, 2s, 4s)
        const waitMs = Math.pow(2, attempt - 1) * 1000;
        logger.info(`⏳ Menunggu ${waitMs}ms sebelum retry...`);
        await new Promise(resolve => setTimeout(resolve, waitMs));
      }
    }
  }

  // Semua percobaan gagal
  logger.auditGatewaySync(
    registrationData.nib,
    'FAILED',
    `Gagal setelah ${GATEWAY_RETRY_ATTEMPTS} percobaan: ${lastError.message}`
  );

  logger.auditError('Gateway Sync', lastError);

  return {
    success: false,
    error: lastError.message,
    error_code: lastError.code || 'UNKNOWN',
    note: 'Data tersimpan di OSS. Sinkronisasi akan dicoba ulang secara berkala.'
  };
};

module.exports = { sendToGateway };
