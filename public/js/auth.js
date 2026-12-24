/**
 * Authentication page logic for login.html & register.html
 */
(async function initAuthPage() {
  const alertEl = document.getElementById('authAlert');

  function setAlert(message, type = 'error') {
    if (!alertEl) return;
    alertEl.className = `alert-banner ${type}`;
    alertEl.textContent = message;
  }

  // If already logged in with a valid token, go directly to dashboard
  if (Storage.getToken()) {
    try {
      const me = await apiRequest('/api/auth/me');
      if (me && me.success) {
        window.location.replace('/');
        return;
      }
    } catch {
      Storage.clearSession();
    }
  }

  // Password show/hide buttons
  document.querySelectorAll('.pw-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      if (!input) return;
      const isPw = input.type === 'password';
      input.type = isPw ? 'text' : 'password';
      btn.textContent = isPw ? 'Hide' : 'Show';
    });
  });

  // Role selector cards on register page
  const roleCards = document.querySelectorAll('.role-option');
  roleCards.forEach((card) => {
    card.addEventListener('click', () => {
      roleCards.forEach((c) => c.classList.remove('active'));
      card.classList.add('active');
      const radio = card.querySelector('input[type="radio"]');
      if (radio) radio.checked = true;
    });
  });

  // Pre-fill email & show banner after registration redirect
  const params = new URLSearchParams(window.location.search);
  if (params.get('registered') === '1') {
    const emailParam = params.get('email') || '';
    const loginEmail = document.getElementById('loginEmail');
    if (loginEmail && emailParam) loginEmail.value = emailParam;
    setAlert('Account registered successfully! Sign in with your password below.', 'success');
  }

  // Login Form Handler (Role 2: POST /api/auth/login)
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('loginEmail').value.trim();
      const password = document.getElementById('loginPassword').value;
      const btn = document.getElementById('loginBtn');

      if (!email || !password) {
        return setAlert('Please enter both your email address and password.');
      }

      btn.disabled = true;
      btn.textContent = 'Signing in...';
      try {
        const res = await apiRequest('/api/auth/login', {
          method: 'POST',
          auth: false,
          body: { email, password },
        });
        Storage.setSession(res.token, res.data);
        window.location.replace('/');
      } catch (err) {
        setAlert(err.message || 'Sign in failed.');
        btn.disabled = false;
        btn.textContent = 'Sign In';
      }
    });
  }

  // Register Form Handler (Role 1: POST /api/auth/register)
  const registerForm = document.getElementById('registerForm');
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('regName').value.trim();
      const email = document.getElementById('regEmail').value.trim();
      const password = document.getElementById('regPassword').value;
      const confirm = document.getElementById('regConfirmPassword').value;
      const selectedRole =
        document.querySelector('input[name="role"]:checked')?.value || 'staff';
      const btn = document.getElementById('registerBtn');

      if (!name || !email || !password) {
        return setAlert('All fields are required.');
      }
      if (password.length < 6) {
        return setAlert('Password must be at least 6 characters long.');
      }
      if (password !== confirm) {
        return setAlert('Passwords do not match.');
      }

      btn.disabled = true;
      btn.textContent = 'Creating account...';
      try {
        await apiRequest('/api/auth/register', {
          method: 'POST',
          auth: false,
          body: { name, email, password, role: selectedRole },
        });
        window.location.href = `/login?registered=1&email=${encodeURIComponent(email)}`;
      } catch (err) {
        setAlert(err.message || 'Registration failed.');
        btn.disabled = false;
        btn.textContent = 'Create Account';
      }
    });
  }
})();
