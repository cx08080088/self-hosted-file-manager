/**
 * 个人资料页面脚本
 */

// 保存个人资料
function saveProfile() {
    const formData = {
        realName: document.getElementById('realName').value,
        department: document.getElementById('department').value,
        phone: document.getElementById('phone').value,
        email: document.getElementById('email').value,
        description: document.getElementById('description').value
    };
    
    fetch('/api/user/profile', {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(formData)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            showToast('个人资料已更新', 'success');
            // 更新页面上的显示信息
            const username = formData.realName || document.querySelector('.card-title').getAttribute('data-username');
            document.querySelector('.card-title').textContent = formData.realName || username;
        } else {
            showToast('更新失败: ' + data.message, 'error');
        }
    })
    .catch(error => {
        console.error('更新个人资料失败:', error);
        showToast('更新失败，请稍后重试', 'error');
    });
}

// 修改密码
function changePassword() {
    const currentPassword = document.getElementById('currentPassword').value;
    const newPassword = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;
    
    // 表单验证
    if (!currentPassword || !newPassword || !confirmPassword) {
        showToast('请填写所有必填项', 'error');
        return;
    }
    
    if (newPassword !== confirmPassword) {
        showToast('新密码和确认密码不匹配', 'error');
        return;
    }
    
    if (newPassword.length < 8) {
        showToast('新密码长度至少为8位', 'error');
        return;
    }
    
    fetch('/api/user/change-password', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            currentPassword,
            newPassword
        })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            showToast('密码已修改，请重新登录', 'success');
            // 清空表单
            document.getElementById('passwordForm').reset();
            // 重置密码强度指示器
            document.getElementById('passwordStrength').className = 'password-strength';
            // 3秒后跳转到登录页面
            setTimeout(() => {
                window.location.href = '/login';
            }, 3000);
        } else {
            showToast('密码修改失败: ' + data.message, 'error');
        }
    })
    .catch(error => {
        console.error('修改密码失败:', error);
        showToast('修改密码失败，请稍后重试', 'error');
    });
}

// 切换密码可见性
function togglePasswordVisibility(fieldId) {
    const field = document.getElementById(fieldId);
    const icon = document.getElementById(fieldId + 'Icon');
    
    if (field.type === 'password') {
        field.type = 'text';
        icon.classList.remove('bi-eye');
        icon.classList.add('bi-eye-slash');
    } else {
        field.type = 'password';
        icon.classList.remove('bi-eye-slash');
        icon.classList.add('bi-eye');
    }
}

// 检查密码强度
function checkPasswordStrength() {
    const password = document.getElementById('newPassword').value;
    const strengthBar = document.getElementById('passwordStrength');
    
    let strength = 0;
    
    // 检查长度
    if (password.length >= 8) strength++;
    if (password.length >= 12) strength++;
    
    // 检查是否包含数字
    if (/\d/.test(password)) strength++;
    
    // 检查是否包含小写字母
    if (/[a-z]/.test(password)) strength++;
    
    // 检查是否包含大写字母
    if (/[A-Z]/.test(password)) strength++;
    
    // 检查是否包含特殊字符
    if (/[^a-zA-Z0-9]/.test(password)) strength++;
    
    // 更新强度指示器
    strengthBar.className = 'password-strength';
    if (strength <= 2) {
        strengthBar.classList.add('weak');
    } else if (strength <= 4) {
        strengthBar.classList.add('medium');
    } else {
        strengthBar.classList.add('strong');
    }
    
    // 检查密码匹配
    checkPasswordMatch();
}

// 检查密码匹配
function checkPasswordMatch() {
    const newPassword = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;
    const matchMessage = document.getElementById('passwordMatch');
    
    if (!confirmPassword) {
        matchMessage.textContent = '';
        return;
    }
    
    if (newPassword === confirmPassword) {
        matchMessage.textContent = '✓ 密码匹配';
        matchMessage.style.color = '#28a745';
    } else {
        matchMessage.textContent = '✗ 密码不匹配';
        matchMessage.style.color = '#dc3545';
    }
}

// 页面初始化
document.addEventListener('DOMContentLoaded', function() {
    // 确认密码输入时检查匹配
    document.getElementById('confirmPassword').addEventListener('input', checkPasswordMatch);
});
