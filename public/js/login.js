/**
 * Login Page Scripts
 * 记住登录状态功能实现
 */

const REMEMBER_KEY = 'rememberUsername';

document.addEventListener('DOMContentLoaded', function () {
    const loginForm = document.getElementById('loginForm');
    const togglePasswordBtn = document.getElementById('togglePassword');
    const passwordInput = document.getElementById('password');
    const passwordIcon = document.getElementById('passwordIcon');
    const usernameInput = document.getElementById('username');
    const rememberCheckbox = document.getElementById('rememberMe');

    // Auto focus username
    if (usernameInput) usernameInput.focus();

    // 【记住登录状态】自动填充保存的用户名
    const savedUsername = localStorage.getItem(REMEMBER_KEY);
    if (savedUsername && usernameInput) {
        usernameInput.value = savedUsername;
        if (rememberCheckbox) rememberCheckbox.checked = true;
    }

    // Toggle password visibility
    if (togglePasswordBtn && passwordInput && passwordIcon) {
        togglePasswordBtn.addEventListener('click', function () {
            if (passwordInput.type === 'password') {
                passwordInput.type = 'text';
                passwordIcon.className = 'bi bi-eye-slash';
            } else {
                passwordInput.type = 'password';
                passwordIcon.className = 'bi bi-eye';
            }
        });
    }

    // 【记住登录状态】保存用户名到 localStorage
    if (loginForm) {
        loginForm.addEventListener('submit', function (e) {
            const username = usernameInput.value.trim();
            const password = passwordInput.value;
            const rememberMe = rememberCheckbox ? rememberCheckbox.checked : false;

            if (!username || !password) {
                alert('请输入用户名和密码');
                e.preventDefault();
                return;
            }

            // 【记住登录状态】根据勾选状态保存或清除用户名
            if (rememberMe) {
                localStorage.setItem(REMEMBER_KEY, username);
                console.log('[记住登录] 保存用户名:', username);
            } else {
                localStorage.removeItem(REMEMBER_KEY);
                console.log('[记住登录] 清除保存的用户名');
            }

            const submitBtn = this.querySelector('button[type="submit"]');
            if (submitBtn) {
                submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" role="status"></span>登录中...';
                submitBtn.disabled = true;
            }
        });
    }

    // Remove loading state
    setTimeout(() => {
        const container = document.querySelector('.login-container');
        if (container) container.classList.remove('loading');
    }, 100);
});

// Handle BFCache
window.addEventListener('pageshow', function (event) {
    if (event.persisted) {
        const submitBtn = document.querySelector('button[type="submit"]');
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="bi bi-box-arrow-in-right me-2"></i>安全登录';
        }
    }
});
