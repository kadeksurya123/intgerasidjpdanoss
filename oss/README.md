# 🏛️ OSS System - Online Single Submission

Sistem pendaftaran usaha berbasis Node.js yang terintegrasi dengan API Gateway untuk interoperabilitas (DJP Online).

---

## 📁 Struktur Proyek

```
oss-system/
├── src/
│   ├── app.js                  # Entry point server OSS (port 3000)
│   ├── gateway.js              # Simulasi API Gateway (port 4000)
│   ├── routes/
│   │   └── oss.js              # Endpoint pendaftaran & monitoring
│   ├── middleware/
│   │   └── validation.js       # Validasi input & audit logging middleware
│   ├── services/
│   │   └── gatewayService.js   # Logika pengiriman ke API Gateway
│   ├── database/
│   │   └── db.js               # Operasi SQLite (simpan, cek duplikat, dll)
│   └── utils/
│       ├── logger.js           # Winston logger dengan audit logs
│       └── nibGenerator.js     # Generator NIB 13 digit
├── logs/                       # File log (dibuat otomatis)
│   ├── oss-system.log
│   ├── gateway-audit.log       # Audit log terstruktur untuk Gateway
│   └── error.log
├── data/                       # Database SQLite (dibuat otomatis)
│   └── oss_database.sqlite
├── package.json
├── .env.example
└── README.md
```

---

## 🚀 Cara Menjalankan

### 1. Install Dependencies
```bash
npm install
```

### 2. Jalankan API Gateway (terminal 1)
```bash
node src/gateway.js
# Berjalan di http://localhost:4000
```

### 3. Jalankan OSS System (terminal 2)
```bash
node src/app.js
# Berjalan di http://localhost:3000
```

---

## 📡 API Endpoints

### `POST /api/oss/register`
Mendaftarkan usaha baru dan menerbitkan NIB.

**Request Body:**
```json
{
  "nama_pemilik": "Budi Santoso",
  "nik": "3201234567890001",
  "nama_usaha": "Toko Elektronik Maju Jaya",
  "jenis_usaha": "Perdagangan",
  "alamat": "Jl. Raya Bogor No. 123, Jakarta Timur"
}
```

**Response Sukses (201):**
```json
{
  "success": true,
  "code": "REGISTRATION_SUCCESS",
  "message": "Pendaftaran usaha berhasil! NIB Anda telah diterbitkan.",
  "data": {
    "nib": "2024011512345",
    "nama_pemilik": "Budi Santoso",
    "nama_usaha": "Toko Elektronik Maju Jaya",
    "jenis_usaha": "Perdagangan",
    "alamat": "Jl. Raya Bogor No. 123, Jakarta Timur",
    "status": "AKTIF",
    "tanggal_terbit": "2024-01-15T08:30:00.000Z"
  },
  "interoperabilitas": {
    "gateway_status": "TERSINKRONISASI",
    "gateway_detail": "Data berhasil dikirim ke API Gateway (percobaan ke-1)",
    "tujuan_sistem": ["DJP Online"]
  }
}
```

**Contoh cURL:**
```bash
curl -X POST http://localhost:3000/api/oss/register \
  -H "Content-Type: application/json" \
  -d '{
    "nama_pemilik": "Budi Santoso",
    "nik": "3201234567890001",
    "nama_usaha": "Toko Elektronik Maju Jaya",
    "jenis_usaha": "Perdagangan",
    "alamat": "Jl. Raya Bogor No. 123, Jakarta Timur"
  }'
```

---

### `GET /api/oss/registrations`
Melihat daftar pendaftaran (monitoring/audit).

```bash
curl http://localhost:3000/api/oss/registrations?limit=10&offset=0
```

---

### `GET /api/oss/health`
Health check sistem.

```bash
curl http://localhost:3000/api/oss/health
```

---

## 🔐 Fitur Keamanan & Audit

| Fitur | Detail |
|-------|--------|
| **NIK Masking** | NIK disamarkan di log (`320123****0001`) |
| **Audit Log** | Setiap pendaftaran dicatat di `gateway-audit.log` (JSON terstruktur) |
| **Duplikasi NIK** | Sistem menolak NIK yang sudah terdaftar |
| **Retry Mechanism** | Gateway sync dicoba 3x dengan exponential backoff |
| **Request Logging** | Semua request masuk dicatat beserta IP & User-Agent |

---

## 🔄 Alur Interoperabilitas

```
Client → POST /api/oss/register
          ↓
    [Validasi Input]
          ↓
    [Generate NIB]
          ↓
    [Simpan ke SQLite]
          ↓
    [Log ke Gateway Audit]
          ↓
    [Kirim ke API Gateway :4000]
          ↓
    [Gateway distribusi]
     ├── DJP Online
```

---

## 📊 Format Data Gateway (untuk DJP Online)

Payload yang dikirim ke `http://localhost:4000/api/gateway/trigger`:

```json
{
  "event": "NEW_BUSINESS_REGISTRATION",
  "source": "OSS_SYSTEM",
  "version": "1.0",
  "timestamp": "2024-01-15T08:30:00.000Z",
  "data": {
    "nib": "2024011512345",
    "nama_usaha": "Toko Elektronik Maju Jaya",
    "nik_pemilik": "3201234567890001",
    "jenis_usaha": "Perdagangan",
    "nama_pemilik": "Budi Santoso",
    "alamat": "Jl. Raya Bogor No. 123, Jakarta Timur",
    "tanggal_daftar": "2024-01-15T08:30:00.000Z"
  },
  "metadata": {
    "sistem_asal": "OSS-BKPM",
    "tujuan": ["DJP_ONLINE"],
    "klasifikasi": "INTERNAL"
  }
}
```
