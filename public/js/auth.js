// Handles Login and Registration on index.html
if (sessionStorage.getItem('token')) {
  window.location.href = '/dashboard.html';
}

const tabLogin = document.getElementById('tabLogin');
const tabRegister = document.getElementById('tabRegister');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const authAlert = document.getElementById('authAlert');

function showAlert(text, type = 'error') {
  authAlert.textContent = text;
  authAlert.className = `alert ${type}`;
}

function switchTab(mode) {
  authAlert.className = 'alert hidden';
  if (mode === 'login') {
    tabLogin.classList.add('active');
    tabRegister.classList.remove('active');
    loginForm.classList.remove('hidden');
    registerForm.classList.add('hidden');
  } else {
    tabRegister.classList.add('active');
    tabLogin.classList.remove('active');
    registerForm.classList.remove('hidden');
    loginForm.classList.add('hidden');
  }
}

tabLogin.addEventListener('click', () => switchTab('login'));
tabRegister.addEventListener('click', () => switchTab('register'));

// Show the Admin Key box only when Admin role is selected
document.getElementById('regRole').addEventListener('change', (e) => {
  document.getElementById('adminKeyWrap').classList.toggle('hidden', e.target.value !== 'admin');
});

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();

    if (!res.ok) {
      return showAlert(data.message || 'Login failed.');
    }

    sessionStorage.setItem('token', data.token);
    sessionStorage.setItem('user', JSON.stringify(data.user));
    window.location.href = '/dashboard.html';
  } catch (err) {
    showAlert('Unable to reach server.');
  }
});

registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  const role = document.getElementById('regRole').value;
  const adminKey = document.getElementById('regAdminKey').value;

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, role, adminKey }),
    });
    const data = await res.json();

    if (!res.ok) {
      return showAlert(data.message || 'Registration failed.');
    }

    switchTab('login');
    document.getElementById('loginEmail').value = email;
    showAlert('Account created! Please sign in.', 'success');
    registerForm.reset();
    document.getElementById('adminKeyWrap').classList.add('hidden');
  } catch (err) {
    showAlert('Unable to reach server.');
  }
});
