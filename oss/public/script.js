document.addEventListener('DOMContentLoaded', () => {
    checkLogin();

    const form = document.getElementById('registrationForm');
    if (form) {
        form.addEventListener('submit', handleRegistration);
    }

    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }
});

function checkLogin() {
    const userEmail = localStorage.getItem('userEmail');
    const userName = localStorage.getItem('userName');
    
    if (!userEmail || !userName) {
        document.getElementById('loginModal').classList.remove('hidden');
    } else {
        const userProfile = document.getElementById('userProfile');
        const userNameDisplay = document.getElementById('userNameDisplay');
        const navbarLogout = document.getElementById('navbarLogout');
        
        if (userProfile && userNameDisplay) {
            userNameDisplay.textContent = `Hi, ${userName.split(' ')[0]}`;
            userProfile.classList.remove('hidden');
        }
        if (navbarLogout) {
            navbarLogout.classList.remove('hidden');
        }
    }
}

function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const name = document.getElementById('loginName').value;
    
    localStorage.setItem('userEmail', email);
    localStorage.setItem('userName', name);
    
    document.getElementById('loginModal').classList.add('hidden');
    checkLogin();
    
    // Jika ada di halaman monitoring, panggil ulang data
    if (typeof fetchRegistrations === 'function' && document.getElementById('tableBody')) {
        fetchRegistrations();
    }
}

function logout() {
    localStorage.removeItem('userEmail');
    localStorage.removeItem('userName');
    window.location.reload();
}

async function handleRegistration(e) {
    e.preventDefault();
    
    const form = e.target;
    const submitBtn = document.getElementById('submitBtn');
    const btnText = submitBtn.querySelector('.btn-text');
    const loader = submitBtn.querySelector('.loader');
    
    // Disable button and show loading
    submitBtn.disabled = true;
    btnText.classList.add('hidden');
    loader.classList.remove('hidden');
    
    const formData = {
        npwp: form.npwp.value,
        nik: form.nik.value,
        nama_pemilik: form.nama_pemilik.value,
        nama_usaha: form.nama_usaha.value,
        jenis_usaha: form.jenis_usaha.value,
        alamat: form.alamat.value,
        email_pemilik: localStorage.getItem('userEmail')
    };

    try {
        const response = await fetch('/api/oss/register', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(formData)
        });

        const result = await response.json();

        if (response.ok && result.success) {
            showSuccessModal(result);
            form.reset();
        } else {
            alert(`Pendaftaran Gagal: ${result.message || 'Terjadi kesalahan sistem'}`);
        }
    } catch (error) {
        alert('Gagal terhubung ke server. Pastikan server sedang berjalan.');
        console.error('Error:', error);
    } finally {
        // Re-enable button
        submitBtn.disabled = false;
        btnText.classList.remove('hidden');
        loader.classList.add('hidden');
    }
}

function showSuccessModal(result) {
    const modal = document.getElementById('successModal');
    const resultNib = document.getElementById('resultNib');
    const integrationList = document.getElementById('integrationList');
    
    // Set NIB
    resultNib.textContent = result.data.nib;
    
    // Set Integration details
    integrationList.innerHTML = '';
    result.interoperabilitas.tujuan_sistem.forEach(system => {
        const li = document.createElement('li');
        li.textContent = `${system}: ${result.interoperabilitas.gateway_status}`;
        integrationList.appendChild(li);
    });
    
    // Show modal
    modal.classList.remove('hidden');
}

function closeModal() {
    const modal = document.getElementById('successModal');
    modal.classList.add('hidden');
}

// Fetch Registrations for Monitoring Page
async function fetchRegistrations() {
    const tableBody = document.getElementById('tableBody');
    if (!tableBody) return;
    
    tableBody.innerHTML = '<tr><td colspan="7" class="text-center loading-text"><div class="loader" style="margin: 0 auto; border-color: var(--text-muted); border-top-color: var(--primary);"></div></td></tr>';
    
    try {
        const email = localStorage.getItem('userEmail');
        if (!email) return; // tunggu login

        const response = await fetch(`/api/oss/registrations?email=${encodeURIComponent(email)}`);
        const result = await response.json();
        
        if (result.success && result.data.length > 0) {
            tableBody.innerHTML = '';
            
            result.data.forEach(item => {
                const tr = document.createElement('tr');
                
                const date = new Date(item.created_at).toLocaleDateString('id-ID', {
                    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute:'2-digit'
                });
                    
                const statusBadge = item.status === 'AKTIF'
                    ? '<span class="badge success">Aktif</span>'
                    : (item.status === 'PENDING' ? '<span class="badge warning" style="background: rgba(255,193,7,0.2); color: #ffc107; border: 1px solid rgba(255,193,7,0.3);">Pending</span>' : `<span class="badge pending">${item.status}</span>`);

                tr.innerHTML = `
                    <td><strong>${item.nib}</strong></td>
                    <td>${item.nama_usaha}</td>
                    <td>${item.nama_pemilik}</td>
                    <td>${item.nik_masked}</td>
                    <td>${item.jenis_usaha}</td>
                    <td>${date}</td>
                    <td>${statusBadge}</td>
                `;
                tableBody.appendChild(tr);
            });
        } else {
            tableBody.innerHTML = '<tr><td colspan="7" class="text-center loading-text">Belum ada data pendaftaran.</td></tr>';
        }
    } catch (error) {
        tableBody.innerHTML = '<tr><td colspan="7" class="text-center loading-text" style="color: var(--error);">Gagal memuat data. Server mungkin terhenti.</td></tr>';
        console.error('Error fetching registrations:', error);
    }
}
