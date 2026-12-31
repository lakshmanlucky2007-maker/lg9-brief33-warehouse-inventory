// Handles login and storekeeper registration on index.html (stores JWT in sessionStorage)
(function () {
  if (sessionStorage.getItem('token')) {
    window.location.replace('/dashboard.html');
    return;
  }

  const tabLogin = document.getElementById('tabLogin');
  const tabRegister = document.getElementById('tabRegister');
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');
  const authMessage = document.getElementById('authMessage');

  const showMessage = (text, type) => {
    authMessage.textContent = text;
    authMessage.className = `alert ${type}`;
  };

  const clearMessage = () => {
    authMessage.textContent = '';
    authMessage.className = 'alert hidden';
  };

  tabLogin.addEventListener('click', () => {
    tabLogin.classList.add('active');
    tabRegister.classList.remove('active');
    loginForm.classList.remove('hidden');
    registerForm.classList.add('hidden');
    clearMessage();
  });

  tabRegister.addEventListener('click', () => {
    tabRegister.classList.add('active');
    tabLogin.classList.remove('active');
    registerForm.classList.remove('hidden');
    loginForm.classList.add('hidden');
    clearMessage();
  });

  // Login submit
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearMessage();

    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    if (!email || !password) {
      showMessage('Please enter both email and password.', 'error');
      return;
    }

    const submitBtn = document.getElementById('loginSubmitBtn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing in...';

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const payload = await response.json();
      if (!response.ok || !payload.success) {
        showMessage(payload.error || 'Login failed.', 'error');
        return;
      }

      sessionStorage.setItem('token', payload.data.token);
      sessionStorage.setItem('user', JSON.stringify(payload.data.user));
      window.location.replace('/dashboard.html');
    } catch (err) {
      showMessage('Network error while connecting to server.', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign In';
    }
  });

  // Register submit
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearMessage();

    const name = document.getElementById('regName').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const password = document.getElementById('regPassword').value;

    if (!name || !email || password.length < 6) {
      showMessage('Enter name, valid email, and a password of at least 6 characters.', 'error');
      return;
    }

    const submitBtn = document.getElementById('registerSubmitBtn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Creating account...';

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });

      const payload = await response.json();
      if (!response.ok || !payload.success) {
        showMessage(payload.error || 'Registration failed.', 'error');
        return;
      }

      registerForm.reset();
      tabLogin.click();
      document.getElementById('loginEmail').value = email;
      showMessage('Account registered as storekeeper. Please sign in.', 'success');
    } catch (err) {
      showMessage('Network error while connecting to server.', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Create Storekeeper Account';
    }
  });
})();
