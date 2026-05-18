/**
 * NIB Generator - Generate Nomor Induk Berusaha
 * Format: 13 digit angka
 * Struktur: YYYYMMDD (8) + RANDOM (5) = 13 digit
 * Contoh: 2024011512345
 */

const generateNIB = () => {
  // Ambil tanggal sekarang sebagai prefix (8 digit: YYYYMMDD)
  const now = new Date();
  const year = now.getFullYear().toString();
  const month = (now.getMonth() + 1).toString().padStart(2, '0');
  const day = now.getDate().toString().padStart(2, '0');
  const datePrefix = `${year}${month}${day}`;

  // Generate 5 digit angka acak sebagai suffix unik
  const randomSuffix = Math.floor(10000 + Math.random() * 90000).toString();

  return `${datePrefix}${randomSuffix}`;
};

/**
 * Validasi format NIK (16 digit)
 */
const validateNIK = (nik) => {
  if (!nik) return { valid: false, message: 'NIK tidak boleh kosong' };
  const nikStr = nik.toString().trim();
  if (!/^\d{16}$/.test(nikStr)) {
    return { valid: false, message: 'NIK harus terdiri dari 16 digit angka' };
  }
  return { valid: true };
};

/**
 * Validasi jenis usaha yang diizinkan
 */
const JENIS_USAHA_VALID = [
  'Perdagangan',
  'Industri',
  'Jasa',
  'Pertanian',
  'Perikanan',
  'Konstruksi',
  'Transportasi',
  'Pariwisata',
  'Teknologi',
  'Kesehatan',
  'Pendidikan',
  'Kuliner',
  'Lainnya'
];

const validateJenisUsaha = (jenisUsaha) => {
  if (!jenisUsaha) return { valid: false, message: 'Jenis usaha tidak boleh kosong' };
  return { valid: true }; // Terima semua jenis usaha
};

module.exports = {
  generateNIB,
  validateNIK,
  validateJenisUsaha,
  JENIS_USAHA_VALID
};
