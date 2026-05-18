const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 4000;
const OSS_URL = process.env.OSS_URL || 'http://localhost:3000';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Path to mock database
const dataPath = path.join(__dirname, 'data', 'taxpayers.json');

// Helper function to read DB
const readDB = () => {
    try {
        const data = fs.readFileSync(dataPath, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        console.error("Error reading database:", error);
        return [];
    }
};

// Helper function to write DB
const writeDB = (data) => {
    try {
        fs.writeFileSync(dataPath, JSON.stringify(data, null, 4));
    } catch (error) {
        console.error("Error writing database:", error);
    }
};

// ==========================================
// API ENDPOINTS
// ==========================================

// 1. API for OSS to validate KSWP
app.post('/api/validate-kswp', (req, res) => {
    const { npwp } = req.body;

    if (!npwp) {
        return res.status(400).json({ status: 'error', message: 'NPWP is required' });
    }

    const db = readDB();
    let taxpayer = db.find(t => t.npwp === npwp);

    if (!taxpayer) {
        // Auto-register NPWP baru untuk keperluan testing
        taxpayer = {
            npwp: npwp,
            name: "Wajib Pajak Baru (Auto)",
            nik: "-",
            kswpStatus: "VALID",
            lastTaxReportYear: new Date().getFullYear(),
            password: "password123"
        };
        db.push(taxpayer);
        writeDB(db);
    }

    // Return the KSWP status to OSS
    if (taxpayer.kswpStatus === 'VALID') {
        return res.json({
            status: 'success',
            kswpStatus: 'VALID',
            message: 'KSWP Valid. Wajib Pajak patuh.',
            data: {
                npwp: taxpayer.npwp,
                name: taxpayer.name,
                nik: taxpayer.nik
            }
        });
    } else {
         return res.status(403).json({
            status: 'error',
            kswpStatus: 'INVALID',
            message: 'KSWP Tidak Valid. Wajib Pajak memiliki tunggakan atau belum divalidasi.',
             data: {
                npwp: taxpayer.npwp,
                name: taxpayer.name
            }
        });
    }
});

// 2. Admin API: Login
app.post('/api/admin/login', (req, res) => {
    const { username, password } = req.body;
    
    // Hardcoded admin for DJP system
    if (username === 'admin' && password === 'admin123') {
        res.json({ status: 'success', message: 'Admin login successful', data: { role: 'admin', name: 'Administrator DJP' } });
    } else {
        res.status(401).json({ status: 'error', message: 'Username atau Password salah!' });
    }
});

// 3. Admin API: Get all taxpayers
app.get('/api/admin/taxpayers', (req, res) => {
    const db = readDB();
    // Return all without passwords
    const safeData = db.map(({ password, ...rest }) => rest);
    res.json({ status: 'success', data: safeData });
});

// 4. Admin API: Update KSWP Status
app.post('/api/admin/validate', async (req, res) => {
    const { npwp, action } = req.body; // action: 'VALIDATE' or 'INVALIDATE'

    const db = readDB();
    const taxpayerIndex = db.findIndex(t => t.npwp === npwp);

    if (taxpayerIndex === -1) {
        return res.status(404).json({ status: 'error', message: 'Taxpayer not found' });
    }

    let webhookStatus = '';

    if (action === 'VALIDATE') {
        db[taxpayerIndex].kswpStatus = 'VALID';
        webhookStatus = 'AKTIF';
    } else if (action === 'INVALIDATE') {
        db[taxpayerIndex].kswpStatus = 'INVALID';
        webhookStatus = 'DIBLOKIR';
    } else {
        return res.status(400).json({ status: 'error', message: 'Invalid action' });
    }
    
    writeDB(db);

    // Kirim Webhook ke OSS
    const nib = db[taxpayerIndex].nib;
    if (nib) {
        try {
            await fetch(`${OSS_URL}/api/oss/webhook/status`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nib: nib, status: webhookStatus })
            });
            console.log(`[Webhook] Sent to OSS -> NIB: ${nib}, Status: ${webhookStatus}`);
        } catch (error) {
            console.error(`[Webhook] Failed to send to OSS for NIB ${nib}:`, error.message);
        }
    }

    res.json({ 
        status: 'success', 
        message: `Status Wajib Pajak ${npwp} berhasil diubah menjadi ${db[taxpayerIndex].kswpStatus}`,
    });
});

// 5. API for OSS to Sync NIB Data
app.post('/api/djp/sync-nib', (req, res) => {
    const { npwp, nib, nama_usaha, nik_pemilik } = req.body;
    
    if (!npwp) return res.status(400).json({ status: 'error', message: 'NPWP required' });

    const db = readDB();
    const taxpayer = db.find(t => t.npwp === npwp);

    if (taxpayer) {
        // Update existing record with OSS data
        taxpayer.nib = nib;
        taxpayer.nama_usaha_oss = nama_usaha;
        writeDB(db);
    } else {
        // If somehow NPWP wasn't in DB, add it
        db.push({
            npwp,
            name: nama_usaha,
            nik: nik_pemilik || '-',
            kswpStatus: 'PENDING',
            nib,
            nama_usaha_oss: nama_usaha,
            password: 'password123'
        });
        writeDB(db);
    }

    res.json({ status: 'success', message: 'Data tersinkronisasi dengan DJP' });
});

// Start Server
app.listen(PORT, () => {
    console.log(`DJP Admin Server is running on http://localhost:${PORT}`);
    console.log(`- OSS Validation API: POST http://localhost:${PORT}/api/validate-kswp`);
});
