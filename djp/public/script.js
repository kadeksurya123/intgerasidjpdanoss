document.addEventListener('DOMContentLoaded', () => {
    
    // --- ADMIN LOGIN PAGE LOGIC ---
    const adminLoginForm = document.getElementById('adminLoginForm');
    if (adminLoginForm) {
        adminLoginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const username = document.getElementById('username').value;
            const password = document.getElementById('password').value;
            const errorMsg = document.getElementById('errorMessage');
            const submitBtn = adminLoginForm.querySelector('button');
            
            errorMsg.textContent = '';
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<div class="btn-loader"></div>';

            try {
                const response = await fetch('/api/admin/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, password })
                });
                
                const data = await response.json();
                
                if (data.status === 'success') {
                    localStorage.setItem('djp_admin', JSON.stringify(data.data));
                    window.location.href = 'dashboard.html';
                } else {
                    errorMsg.textContent = data.message;
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = 'Masuk sebagai Admin';
                }
            } catch (err) {
                errorMsg.textContent = 'Terjadi kesalahan jaringan.';
                submitBtn.disabled = false;
                submitBtn.innerHTML = 'Masuk sebagai Admin';
            }
        });
    }

    // --- ADMIN DASHBOARD PAGE LOGIC ---
    const dashboardBody = document.querySelector('.admin-container');
    if (dashboardBody) {
        const adminStr = localStorage.getItem('djp_admin');
        if (!adminStr) return;
        
        let admin = JSON.parse(adminStr);
        document.getElementById('userNameDisplay').textContent = admin.name;

        // Logout
        document.getElementById('logoutBtn').addEventListener('click', () => {
            localStorage.removeItem('djp_admin');
            window.location.href = 'index.html';
        });

        // Load Taxpayers Data
        loadTaxpayers();

        // Refresh Data
        document.getElementById('refreshBtn').addEventListener('click', loadTaxpayers);
    }
});

async function loadTaxpayers() {
    const tbody = document.getElementById('taxpayersTableBody');
    tbody.innerHTML = '<tr><td colspan="5" class="text-center">Memuat data...</td></tr>';

    try {
        const response = await fetch('/api/admin/taxpayers');
        const data = await response.json();

        if (data.status === 'success') {
            renderTable(data.data);
        }
    } catch (err) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center" style="color:var(--danger)">Gagal memuat data</td></tr>';
    }
}

function renderTable(taxpayers) {
    const tbody = document.getElementById('taxpayersTableBody');
    tbody.innerHTML = '';

    if (taxpayers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center">Belum ada data wajib pajak.</td></tr>';
        return;
    }

    taxpayers.forEach(t => {
        const tr = document.createElement('tr');
        
        const statusBadge = t.kswpStatus === 'VALID' 
            ? '<span class="badge valid">VALID</span>' 
            : '<span class="badge invalid">TIDAK VALID</span>';

        const actionBtns = t.kswpStatus === 'VALID'
            ? `<button class="btn-action-invalid" onclick="updateStatus('${t.npwp}', 'INVALIDATE')">Cabut Status</button>`
            : `<button class="btn-action-valid" onclick="updateStatus('${t.npwp}', 'VALIDATE')">Validasi KSWP</button>`;

        const nibDisplay = t.nib ? `<span class="highlight-text font-weight-bold">${t.nib}</span><br><small>${t.nama_usaha_oss}</small>` : '<span style="color:var(--text-muted)">Belum ada NIB</span>';

        tr.innerHTML = `
            <td>${formatNPWP(t.npwp)}</td>
            <td>${nibDisplay}</td>
            <td><strong>${t.name}</strong></td>
            <td>${t.nik}</td>
            <td>${statusBadge}</td>
            <td>${actionBtns}</td>
        `;
        tbody.appendChild(tr);
    });
}

window.updateStatus = async function(npwp, action) {
    if(!confirm(`Anda yakin ingin mengubah status Wajib Pajak ini?`)) return;

    try {
        const response = await fetch('/api/admin/validate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ npwp, action })
        });
        
        const data = await response.json();
        
        if(data.status === 'success') {
            loadTaxpayers(); // Reload table
        } else {
            alert(data.message);
        }
    } catch (err) {
        alert("Gagal menghubungi server.");
    }
};

function formatNPWP(npwp) {
    if (!npwp || npwp.length !== 15) return npwp;
    return `${npwp.slice(0,2)}.${npwp.slice(2,5)}.${npwp.slice(5,8)}.${npwp.slice(8,9)}-${npwp.slice(9,12)}.${npwp.slice(12,15)}`;
}
