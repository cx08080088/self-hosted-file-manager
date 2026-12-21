/**
 * 注册页面 JavaScript
 * 功能：表单验证、密码显示切换、提交处理
 */

document.addEventListener('DOMContentLoaded', function() {
    const registerForm = document.getElementById('registerForm');
    const passwordInput = document.getElementById('password');
    const confirmPasswordInput = document.getElementById('confirmPassword');
    const togglePassword1 = document.getElementById('togglePassword1');
    const togglePassword2 = document.getElementById('togglePassword2');
    const submitBtn = document.getElementById('submitBtn');

    // 密码显示/隐藏切换
    togglePassword1.addEventListener('click', function() {
        togglePasswordVisibility(passwordInput, togglePassword1);
    });

    togglePassword2.addEventListener('click', function() {
        togglePasswordVisibility(confirmPasswordInput, togglePassword2);
    });

    function togglePasswordVisibility(input, button) {
        const icon = button.querySelector('i');
        if (input.type === 'password') {
            input.type = 'text';
            icon.classList.remove('bi-eye');
            icon.classList.add('bi-eye-slash');
        } else {
            input.type = 'password';
            icon.classList.remove('bi-eye-slash');
            icon.classList.add('bi-eye');
        }
    }

    // 实时验证用户名格式和唯一性
    const usernameInput = document.getElementById('username');
    let usernameCheckTimeout;
    usernameInput.addEventListener('input', function() {
        const value = this.value;
        const regex = /^[a-zA-Z0-9_]+$/;
        
        // 清除之前的检查定时器（每次输入都清除）
        if (usernameCheckTimeout) {
            clearTimeout(usernameCheckTimeout);
            usernameCheckTimeout = null;
        }
        
        if (value.length > 0 && !regex.test(value)) {
            this.classList.add('is-invalid');
            setFeedback(this, '用户名只能包含字母、数字和下划线');
        } else if (value.length >= 3 && value.length <= 20) {
            this.classList.remove('is-invalid');
            this.classList.add('is-valid');
            
            // 延迟 500ms 后进行唯一性检查（避免频繁请求）
            usernameCheckTimeout = setTimeout(() => {
                checkUsernameUnique(value);
            }, 500);
        } else {
            // 内容被清空或长度不足，清除验证状态
            this.classList.remove('is-invalid', 'is-valid');
            clearFeedback(this);
        }
    });
    
    // 用户名唯一性检查函数
    async function checkUsernameUnique(username) {
        try {
            const response = await fetch(`/register/check-username?username=${encodeURIComponent(username)}`);
            const data = await response.json();
            
            if (!data.available) {
                usernameInput.classList.add('is-invalid');
                usernameInput.classList.remove('is-valid');
                setFeedback(usernameInput, data.message || '用户名已被占用');
            } else {
                usernameInput.classList.remove('is-invalid');
                usernameInput.classList.add('is-valid');
                clearFeedback(usernameInput);
            }
        } catch (error) {
            console.error('用户名检查失败:', error);
        }
    }

    // 实时验证手机号格式和唯一性
    const phoneInput = document.getElementById('phone');
    let phoneCheckTimeout;
    phoneInput.addEventListener('input', function() {
        const value = this.value;
        const regex = /^1[3-9]\d{9}$/;
        
        // 清除之前的检查定时器（每次输入都清除）
        if (phoneCheckTimeout) {
            clearTimeout(phoneCheckTimeout);
            phoneCheckTimeout = null;
        }
        
        if (value.length === 11 && !regex.test(value)) {
            this.classList.add('is-invalid');
            setFeedback(this, '请输入有效的手机号码');
        } else if (value.length === 11 && regex.test(value)) {
            this.classList.remove('is-invalid');
            this.classList.add('is-valid');
            
            // 延迟 500ms 后进行唯一性检查（避免频繁请求）
            phoneCheckTimeout = setTimeout(() => {
                checkPhoneUnique(value);
            }, 500);
        } else {
            // 内容被清空或长度不足，清除验证状态
            this.classList.remove('is-invalid', 'is-valid');
            clearFeedback(this);
        }
    });
    
    // 手机号唯一性检查函数
    async function checkPhoneUnique(phone) {
        try {
            const response = await fetch(`/register/check-phone?phone=${encodeURIComponent(phone)}`);
            const data = await response.json();
            
            if (!data.available) {
                phoneInput.classList.add('is-invalid');
                phoneInput.classList.remove('is-valid');
                setFeedback(phoneInput, data.message || '手机号已被占用');
            } else {
                phoneInput.classList.remove('is-invalid');
                phoneInput.classList.add('is-valid');
                clearFeedback(phoneInput);
            }
        } catch (error) {
            console.error('手机号检查失败:', error);
        }
    }

    // 实时验证密码一致性
    confirmPasswordInput.addEventListener('input', function() {
        const password = passwordInput.value;
        const confirm = this.value;
        
        if (confirm.length > 0 && password !== confirm) {
            this.classList.add('is-invalid');
            setFeedback(this, '两次输入的密码不一致');
        } else if (confirm.length > 0 && password === confirm) {
            this.classList.remove('is-invalid');
            this.classList.add('is-valid');
        } else {
            this.classList.remove('is-invalid', 'is-valid');
        }
    });

    passwordInput.addEventListener('input', function() {
        if (confirmPasswordInput.value.length > 0) {
            confirmPasswordInput.dispatchEvent(new Event('input'));
        }
    });

    // 实时验证真实姓名重复性（仅提示，不阻止注册）
    const realNameInput = document.getElementById('realName');
    let realNameCheckTimeout;
    realNameInput.addEventListener('input', function() {
        const value = this.value.trim();
        
        // 清除之前的检查定时器（每次输入都清除）
        if (realNameCheckTimeout) {
            clearTimeout(realNameCheckTimeout);
            realNameCheckTimeout = null;
        }
        
        // 清空反馈信息（不显示成功提示）
        clearFeedback(this);
        this.classList.remove('is-invalid', 'is-valid');
        
        // 延迟 500ms 后进行检查（避免频繁请求）
        if (value.length > 0) {
            realNameCheckTimeout = setTimeout(() => {
                        checkRealNameDuplicate(value);
            }, 500);
        }
    });
    
    // 真实姓名重复性检查函数（仅提示）
    async function checkRealNameDuplicate(realName) {
        try {
            const response = await fetch(`/register/check-realname?realName=${encodeURIComponent(realName)}`);
            const data = await response.json();
            
            if (data.duplicate) {
                // 显示警告信息（不添加 is-invalid 样式，不阻止注册）
                showWarning(realNameInput, data.message);
            } else {
                // 清空警告信息（不显示成功提示）
                clearWarning(realNameInput);
            }
        } catch (error) {
            console.error('真实姓名检查失败:', error);
        }
    }

    // 设置反馈信息
    function setFeedback(input, message) {
        let feedback = input.parentElement.querySelector('.invalid-feedback');
        if (!feedback) {
            feedback = document.createElement('div');
            feedback.className = 'invalid-feedback';
            input.parentElement.appendChild(feedback);
        }
        feedback.textContent = message;
    }
    
    // 清除反馈信息
    function clearFeedback(input) {
        let feedback = input.parentElement.querySelector('.invalid-feedback');
        if (feedback) {
            feedback.remove();
        }
    }
    
    // 设置警告信息（仅提示，不阻止注册）
    function showWarning(input, message) {
        let warning = input.parentElement.querySelector('.warning-feedback');
        if (!warning) {
            warning = document.createElement('div');
            warning.className = 'warning-feedback';
            warning.style.color = '#856404';
            warning.style.fontSize = '0.875em';
            warning.style.marginTop = '0.25rem';
            warning.style.backgroundColor = '#fff3cd';
            warning.style.border = '1px solid #ffc107';
            warning.style.borderRadius = '0.25rem';
            warning.style.padding = '0.375rem 0.75rem';
            input.parentElement.appendChild(warning);
        }
        warning.textContent = message;
    }
    
    // 清除警告信息（仅提示，不阻止注册）
    function clearWarning(input) {
        let warning = input.parentElement.querySelector('.warning-feedback');
        if (warning) {
            warning.remove();
        }
    }

    // 表单提交处理
    registerForm.addEventListener('submit', function(e) {
        e.preventDefault();
        
        // 移除所有验证状态
        const inputs = registerForm.querySelectorAll('.form-control, .form-select');
        inputs.forEach(input => {
            input.classList.remove('is-invalid', 'is-valid');
        });

        let isValid = true;

        // 验证用户名
        if (!usernameInput.value || usernameInput.value.length < 3 || usernameInput.value.length > 20) {
            showInputError(usernameInput, '用户名长度应在3-20个字符之间');
            isValid = false;
        } else if (!/^[a-zA-Z0-9_]+$/.test(usernameInput.value)) {
            showInputError(usernameInput, '用户名只能包含字母、数字和下划线');
            isValid = false;
        }

        // 验证真实姓名
        const realNameInput = document.getElementById('realName');
        if (!realNameInput.value.trim()) {
            showInputError(realNameInput, '请输入真实姓名');
            isValid = false;
        }

        // 验证部门
        const departmentInput = document.getElementById('department');
        if (!departmentInput.value) {
            showInputError(departmentInput, '请选择部门');
            isValid = false;
        }

        // 验证手机号
        if (!phoneInput.value) {
            showInputError(phoneInput, '请输入手机号');
            isValid = false;
        } else if (!/^1[3-9]\d{9}$/.test(phoneInput.value)) {
            showInputError(phoneInput, '请输入有效的11位手机号码');
            isValid = false;
        }

        // 验证密码
        if (!passwordInput.value || passwordInput.value.length < 6) {
            showInputError(passwordInput, '密码至少需要6个字符');
            isValid = false;
        }

        // 验证确认密码
        if (!confirmPasswordInput.value) {
            showInputError(confirmPasswordInput, '请确认密码');
            isValid = false;
        } else if (passwordInput.value !== confirmPasswordInput.value) {
            showInputError(confirmPasswordInput, '两次输入的密码不一致');
            isValid = false;
        }

        // 验证角色选择
        const roleInputs = document.querySelectorAll('input[name="role"]');
        let roleSelected = false;
        roleInputs.forEach(input => {
            if (input.checked) roleSelected = true;
        });
        if (!roleSelected) {
            alert('请选择用户角色');
            isValid = false;
        }

        if (isValid) {
            // 显示加载状态
            submitBtn.disabled = true;
            submitBtn.classList.add('loading');
            
            // 提交表单
            registerForm.submit();
        }
    });

    function showInputError(input, message) {
        input.classList.add('is-invalid');
        let feedback = input.parentElement.querySelector('.invalid-feedback');
        if (!feedback) {
            feedback = document.createElement('div');
            feedback.className = 'invalid-feedback';
            input.parentElement.appendChild(feedback);
        }
        feedback.textContent = message;
    }

    // 角色选择卡片点击效果
    const roleCards = document.querySelectorAll('.form-check-card');
    roleCards.forEach(card => {
        card.addEventListener('click', function(e) {
            if (e.target.tagName !== 'INPUT') {
                const radio = this.querySelector('input[type="radio"]');
                radio.checked = true;
            }
        });
    });

    // 表单重置处理
    registerForm.addEventListener('reset', function() {
        setTimeout(() => {
            const inputs = registerForm.querySelectorAll('.form-control, .form-select');
            inputs.forEach(input => {
                input.classList.remove('is-invalid', 'is-valid');
            });
        }, 0);
    });
});
