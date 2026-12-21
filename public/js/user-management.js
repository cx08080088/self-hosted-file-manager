/**
 * 用户管理页面JavaScript
 * 处理用户的增删改查功能
 */

// 全局变量
let users = [];
let roles = [];
let currentEditingUser = null;
let pagination = {
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
    hasNext: false,
    hasPrev: false
};

// 筛选条件
let currentFilters = {
    search: '',           // 全文搜索
    username: '',         // 用户名
    realName: '',         // 真实姓名
    department: '',       // 部门
    role: '',             // 角色
    status: '',           // 状态
    phone: ''             // 手机号
};

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', function() {
    loadUsers();
    loadRoles();
    initializeEventListeners();
});

/**
 * 初始化事件监听器
 */
function initializeEventListeners() {
    // 逐个绑定并容错：单个元素缺失/异常不阻断后续绑定
    const bind = (id, fn) => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('click', fn);
        } else {
            console.warn('[init] 元素不存在，跳过绑定:', id);
        }
    };

    // 保存用户按钮
    bind('saveUserBtn', saveUser);

    // 更新用户按钮
    bind('updateUserBtn', updateUser);

    // 重置密码按钮：模板内已用 onclick 内联直调（不依赖此绑定链），此处不再重复绑定

    // 保存用户权限按钮
    bind('savePermissionBtn', saveUserPermissions);

    // 确认密码验证
    const confirmEl = document.getElementById('confirmPassword');
    if (confirmEl) {
        confirmEl.addEventListener('input', function() {
            const newPassword = document.getElementById('newPassword').value;
            const confirmPassword = this.value;

            if (newPassword !== confirmPassword) {
                this.setCustomValidity('密码不一致');
            } else {
                this.setCustomValidity('');
            }
        });
    } else {
        console.warn('[init] 元素不存在，跳过绑定: confirmPassword');
    }
}

/**
 * 加载角色列表
 */
async function loadRoles() {
    try {
        const response = await fetch('/api/roles?pageSize=100');
        const result = await response.json();
        
        if (result.success) {
            // API 返回数组格式 [{key, name, displayName, ...}, ...]
            // 转换为对象格式便于查找：{admin: {...}, user: {...}}
            roles = {};
            (result.data || []).forEach(role => {
                roles[role.key] = role;
            });
            updateRoleSelects();
        } else {
            showAlert('加载角色列表失败: ' + result.message, 'danger');
        }
    } catch (error) {
        console.error('加载角色列表失败:', error);
        showAlert('加载角色列表失败: ' + error.message, 'danger');
    }
}

/**
 * 更新角色选择框
 */
function updateRoleSelects() {
    const addRoleSelect = document.getElementById('role');
    const editRoleSelect = document.getElementById('editRole');
    const filterRoleSelect = document.getElementById('filterRole');
    
    // 清空现有选项
    addRoleSelect.innerHTML = '<option value="">请选择角色</option>';
    editRoleSelect.innerHTML = '<option value="">请选择角色</option>';
    if (filterRoleSelect) {
        filterRoleSelect.innerHTML = '<option value="">全部角色</option>';
    }
    
    // 添加角色选项 - roles 现在是对象格式 {key: roleObj}
    Object.entries(roles).forEach(([roleKey, role]) => {
        const displayName = role.displayName || role.name || roleKey;
        
        const option1 = document.createElement('option');
        option1.value = roleKey;
        option1.textContent = displayName;
        addRoleSelect.appendChild(option1);
        
        const option2 = document.createElement('option');
        option2.value = roleKey;
        option2.textContent = displayName;
        editRoleSelect.appendChild(option2);
        
        if (filterRoleSelect) {
            const option3 = document.createElement('option');
            option3.value = roleKey;
            option3.textContent = displayName;
            filterRoleSelect.appendChild(option3);
        }
    });
}

/**
 * 加载用户列表（支持筛选和搜索）
 */
async function loadUsers(page = 1) {
    try {
        // 构建查询参数
        const params = new URLSearchParams();
        params.append('page', page);
        params.append('pageSize', pagination.pageSize);
        
        // 添加筛选条件（只添加非空值）
        if (currentFilters.search) {
            params.append('search', currentFilters.search);
        } else {
            // 如果没有全文搜索，添加精确筛选
            if (currentFilters.username) params.append('username', currentFilters.username);
            if (currentFilters.realName) params.append('realName', currentFilters.realName);
            if (currentFilters.department) params.append('department', currentFilters.department);
            if (currentFilters.role) params.append('role', currentFilters.role);
            if (currentFilters.status) params.append('status', currentFilters.status);
            if (currentFilters.phone) params.append('phone', currentFilters.phone);
        }

        const response = await fetch(`/api/users?${params.toString()}`);
        const result = await response.json();

        if (result.success) {
            users = result.data;
            // 更新分页状态
            if (result.pagination) {
                pagination = {
                    page: result.pagination.page,
                    pageSize: result.pagination.pageSize,
                    total: result.pagination.total,
                    totalPages: result.pagination.totalPages,
                    hasNext: result.pagination.hasNext,
                    hasPrev: result.pagination.hasPrev
                };
            }
            renderUsers();
            await updateUserStats();
            updatePaginationControls();
            updateFilterSummary();
            updateResultCount();
        } else {
            showAlert('加载用户列表失败: ' + result.message, 'danger');
        }
    } catch (error) {
        console.error('加载用户列表失败:', error);
        showAlert('加载用户列表失败: ' + error.message, 'danger');
    }
}

/**
 * 渲染用户表格
 */
function renderUsers() {
    const tbody = document.getElementById('usersTableBody');
    tbody.innerHTML = '';
    
    if (users.length === 0) {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td colspan="8" class="text-center py-5 text-muted">
                <i class="bi bi-inbox" style="font-size: 2.5rem; opacity: 0.4;"></i>
                <div class="mt-2">暂无用户数据</div>
                ${Object.values(currentFilters).some(v => v) ? '<div class="small mt-1">请尝试调整筛选条件</div>' : ''}
            </td>
        `;
        tbody.appendChild(tr);
        return;
    }
    
    users.forEach(user => {
        const row = createUserTableRow(user);
        tbody.appendChild(row);
    });
}

/**
 * 创建用户表格行
 */
function createUserTableRow(user) {
    const tr = document.createElement('tr');
    
    // 用户头像和用户名
    const userCell = document.createElement('td');
    const userDiv = document.createElement('div');
    userDiv.className = 'd-flex align-items-center';
    
    const avatar = document.createElement('div');
    avatar.className = 'user-avatar me-2';
    avatar.textContent = user.realName ? user.realName.charAt(0).toUpperCase() : user.username.charAt(0).toUpperCase();
    
    const userInfo = document.createElement('div');
    userInfo.innerHTML = `
        <div class="fw-bold">${user.username}</div>
        <small class="text-muted">${user.phone || '无手机号'}</small>
    `;
    
    userDiv.appendChild(avatar);
    userDiv.appendChild(userInfo);
    userCell.appendChild(userDiv);
    
    // 真实姓名
    const realNameCell = document.createElement('td');
    realNameCell.textContent = user.realName || '-';
    
    // 部门
    const departmentCell = document.createElement('td');
    departmentCell.textContent = user.department || '-';
    
    // 角色 - 使用 displayName 优先
    const roleCell = document.createElement('td');
    const roleBadge = document.createElement('span');
    roleBadge.className = 'role-badge';
    const roleInfo = roles[user.role];
    roleBadge.textContent = roleInfo ? (roleInfo.displayName || roleInfo.name || user.role) : user.role;
    roleCell.appendChild(roleBadge);
    
    // 状态
    const statusCell = document.createElement('td');
    const statusBadge = document.createElement('span');
    statusBadge.className = 'user-status';
    
    if (user.disabled) {
        statusBadge.classList.add('disabled');
        statusBadge.textContent = '禁用';
    } else if (user.locked) {
        statusBadge.classList.add('locked');
        statusBadge.textContent = '锁定';
    } else {
        statusBadge.classList.add('active');
        statusBadge.textContent = '启用';
    }
    
    statusCell.appendChild(statusBadge);
    
    // 有效期
    const expiryCell = document.createElement('td');
    if (user.expiresAt) {
        const expiryDate = new Date(user.expiresAt);
        const now = new Date();
        const isExpired = expiryDate < now;
        expiryCell.innerHTML = `<span class="badge ${isExpired ? 'bg-danger' : 'bg-info'}">${isExpired ? '已过期' : expiryDate.toLocaleDateString()}</span>`;
    } else {
        expiryCell.innerHTML = '<span class="text-muted">永久有效</span>';
    }
    
    // 创建时间
    const createdCell = document.createElement('td');
    createdCell.textContent = user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '-';
    
    // 操作按钮
    const actionsCell = document.createElement('td');
    actionsCell.className = 'action-buttons';
    
    let actionButtons = `
        <button type="button" class="btn btn-sm btn-outline-info" title="查看" onclick="viewUserDetails('${user.username}')">
            <i class="bi bi-eye"></i> 查看
        </button>
        <button type="button" class="btn btn-sm btn-outline-warning" title="编辑" onclick="editUser('${user.username}')">
            <i class="bi bi-pencil"></i> 编辑
        </button>
        <button type="button" class="btn btn-sm btn-outline-primary" title="编辑用户权限" onclick="editUserPermissions('${user.username}')">
            <i class="bi bi-shield-lock"></i> 编辑权限
        </button>
        <button type="button" class="btn btn-sm btn-outline-secondary" title="重置密码" onclick="resetPasswordModal('${user.username}')">
            <i class="bi bi-key"></i> 重置密码
        </button>
    `;
    
    // 不允许删除admin用户
    if (user.username !== 'admin') {
        actionButtons += `
            <button type="button" class="btn btn-sm btn-outline-danger" title="删除" onclick="deleteUser('${user.username}')">
                <i class="bi bi-trash"></i> 删除
            </button>
        `;
    }
    
    // 状态切换按钮 - 修复：已禁用的用户也应该显示启用按钮，但禁用状态按钮需要视觉区分
    if (user.username !== 'admin') {
        const toggleClass = user.disabled ? 'btn-success' : 'btn-secondary';
        const toggleIcon = user.disabled ? 'bi-check-circle' : 'bi-x-circle';
        const toggleText = user.disabled ? '启用' : '禁用';
        const disabledAttr = user.disabled && user.username === 'admin' ? 'disabled' : '';  // admin 用户不允许禁用，但允许启用（如果已被禁用）
        
        actionButtons += `
            <button type="button" class="btn btn-sm ${toggleClass}" onclick="toggleUserStatus('${user.username}')" ${disabledAttr}>
                <i class="bi ${toggleIcon}"></i> ${toggleText}
            </button>
        `;
    }
    
    actionsCell.innerHTML = actionButtons;
    
    // 添加所有单元格到行
    tr.appendChild(userCell);
    tr.appendChild(realNameCell);
    tr.appendChild(departmentCell);
    tr.appendChild(roleCell);
    tr.appendChild(statusCell);
    tr.appendChild(expiryCell);
    tr.appendChild(createdCell);
    tr.appendChild(actionsCell);
    
    return tr;
}

/**
 * 更新用户统计信息
 */
async function updateUserStats() {
    try {
        const response = await fetch('/api/users/stats');
        const result = await response.json();
        if (result.success && result.data) {
            const stats = result.data;
            document.getElementById('totalUsers').textContent = stats.total || 0;
            document.getElementById('enabledUsers').textContent = stats.enabled || 0;
            document.getElementById('disabledUsers').textContent = stats.disabled || 0;
            document.getElementById('lockedUsers').textContent = (stats.total - stats.active) || 0;
        }
    } catch (error) {
        console.error('获取用户统计失败:', error);
        // fallback: 使用当前页数据
        const totalUsers = users.length;
        const enabledUsers = users.filter(u => !u.disabled).length;
        const disabledUsers = users.filter(u => u.disabled).length;
        document.getElementById('totalUsers').textContent = totalUsers;
        document.getElementById('enabledUsers').textContent = enabledUsers;
        document.getElementById('disabledUsers').textContent = disabledUsers;
        document.getElementById('lockedUsers').textContent = '-';
    }
}

/**
 * 保存用户
 */
async function saveUser() {
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const realName = document.getElementById('realName').value.trim();
    const department = document.getElementById('department').value.trim();
    const phone = document.getElementById('phone').value.trim();
    const role = document.getElementById('role').value;
    const description = document.getElementById('description').value.trim();
    const enabled = document.getElementById('enabled').checked;
    
    // 验证必填字段
    if (!username || !password || !realName || !department || !role) {
        showAlert('请填写所有必填字段', 'warning');
        return;
    }
    
    if (password.length < 6) {
        showAlert('密码至少需要6位字符', 'warning');
        return;
    }
    
    try {
        const response = await fetch('/api/users', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                username,
                password,
                realName,
                department,
                phone,
                role,
                description,
                enabled
            })
        });
        
        const result = await response.json();
        
        if (result.success) {
            showAlert('用户创建成功', 'success');

            // 【可访问性修复】先移除按钮焦点
            const saveBtn = document.getElementById('saveUserBtn');
            if (saveBtn) saveBtn.blur();

            bootstrap.Modal.getInstance(document.getElementById('addUserModal')).hide();
            document.getElementById('addUserForm').reset();
            loadUsers();
        } else {
            showAlert('用户创建失败: ' + result.message, 'danger');
        }
    } catch (error) {
        console.error('创建用户失败:', error);
        showAlert('创建用户失败: ' + error.message, 'danger');
    }
}

/**
 * 查看用户详情
 */
async function viewUserDetails(username) {
    try {
        const response = await fetch(`/api/users/${username}`);
        const result = await response.json();
        
        if (result.success) {
            const user = result.data;
            const role = roles[user.role];
            const roleInfo = role || null;
            
            let detailsHtml = `
                <div class="row">
                    <div class="col-md-6">
                        <p><strong>用户名:</strong> ${user.username}</p>
                        <p><strong>真实姓名:</strong> ${user.realName}</p>
                        <p><strong>部门:</strong> ${user.department}</p>
                        <p><strong>手机号:</strong> ${user.phone || '无'}</p>
                    </div>
                    <div class="col-md-6">
                        <p><strong>角色:</strong> ${roleInfo ? (roleInfo.displayName || roleInfo.name || user.role) : user.role}</p>
                        <p><strong>状态:</strong> ${getStatusText(user)}</p>
                        <p><strong>有效期:</strong> ${user.expiresAt ? new Date(user.expiresAt).toLocaleDateString() + (new Date(user.expiresAt) < new Date() ? ' <span class="badge bg-danger">已过期</span>' : '') : '<span class="text-muted">永久有效</span>'}</p>
                        <p><strong>创建时间:</strong> ${user.createdAt ? new Date(user.createdAt).toLocaleString() : '-'}</p>
                    </div>
                </div>
                <p><strong>描述:</strong> ${user.description || '无'}</p>
            `;
            
            // 如果有目录信息，显示目录信息
            if (result.data.directory) {
                detailsHtml += `
                    <p><strong>用户目录:</strong> ${result.data.directory}</p>
                `;
            }
            
            showModal('用户详情', detailsHtml);
        } else {
            showAlert('获取用户详情失败: ' + result.message, 'danger');
        }
    } catch (error) {
        console.error('获取用户详情失败:', error);
        showAlert('获取用户详情失败: ' + error.message, 'danger');
    }
}

/**
 * 编辑用户
 */
/**
 * 用户权限目录字段（与 config/users.json 及 /admin 权限编辑表单保持一致）
 */
const PERMISSION_KEYS = ['browse', 'upload', 'download', 'delete', 'createFolder', 'rename', 'modify', 'archive', 'archiveTarget'];

/**
 * 打开「编辑用户权限」模态框
 */
function editUserPermissions(username) {
    const user = users.find(u => u.username === username);
    if (!user) {
        showAlert('未找到该用户，请刷新后重试', 'warning');
        return;
    }

    const perms = user.permissions || {};
    PERMISSION_KEYS.forEach(key => {
        const el = document.querySelector(`#editPermissionForm [name="${key}"]`);
        if (el) el.value = Array.isArray(perms[key]) ? perms[key].join('\n') : (perms[key] || '');
    });

    document.getElementById('editPermissionUsername').value = username;
    document.getElementById('editPermissionTitle').textContent = `编辑用户权限 - ${username}`;
    bootstrap.Modal.getOrCreateInstance(document.getElementById('editPermissionModal')).show();
}

/**
 * 保存用户权限：复用已有 PUT /api/users/:username 的 permissions 字段
 */
async function saveUserPermissions() {
    const username = document.getElementById('editPermissionUsername').value;
    const user = users.find(u => u.username === username);
    if (!user) {
        showAlert('未找到该用户，请刷新后重试', 'warning');
        return;
    }

    // 以原有权限对象为基底，只覆盖表单中的 9 类目录权限，避免丢失其他字段
    const permissions = Object.assign({}, user.permissions || {});
    PERMISSION_KEYS.forEach(key => {
        const el = document.querySelector(`#editPermissionForm [name="${key}"]`);
        permissions[key] = el ? el.value.split('\n').map(s => s.trim()).filter(Boolean) : [];
    });

    const btn = document.getElementById('savePermissionBtn');
    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '保存中...';

    try {
        const response = await fetch(`/api/users/${encodeURIComponent(username)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ permissions })
        });
        const result = await response.json();

        if (response.ok && result.success) {
            showAlert('用户权限更新成功', 'success');
            btn.blur();
            const modal = bootstrap.Modal.getInstance(document.getElementById('editPermissionModal'));
            if (modal) modal.hide();
            await loadUsers(pagination.page);
        } else {
            showAlert('权限更新失败: ' + (result.message || '未知错误'), 'danger');
        }
    } catch (error) {
        console.error('保存用户权限失败:', error);
        showAlert('权限更新失败: ' + error.message, 'danger');
    } finally {
        btn.disabled = false;
        btn.textContent = originalText;
    }
}

function editUser(username) {
    const user = users.find(u => u.username === username);
    if (!user) return;
    
    currentEditingUser = username;
    
    document.getElementById('editUsername').value = username;
    document.getElementById('editRealName').value = user.realName || '';
    document.getElementById('editDepartment').value = user.department || '';
    document.getElementById('editPhone').value = user.phone || '';
    document.getElementById('editRole').value = user.role || '';
    document.getElementById('editDescription').value = user.description || '';
    document.getElementById('editEnabled').checked = !user.disabled;
    
    bootstrap.Modal.getOrCreateInstance(document.getElementById('editUserModal')).show();
}

/**
 * 更新用户
 */
async function updateUser() {
    const username = document.getElementById('editUsername').value;
    const realName = document.getElementById('editRealName').value.trim();
    const department = document.getElementById('editDepartment').value.trim();
    const phone = document.getElementById('editPhone').value.trim();
    const role = document.getElementById('editRole').value;
    const description = document.getElementById('editDescription').value.trim();
    const enabled = document.getElementById('editEnabled').checked;

    // 验证必填字段
    if (!realName || !department || !role) {
        showAlert('请填写所有必填字段', 'warning');
        return;
    }

    // 增强验证
    if (realName.length < 2 || realName.length > 50) {
        showAlert('真实姓名长度应在2-50个字符之间', 'warning');
        return;
    }

    if (department.length < 1 || department.length > 50) {
        showAlert('部门名称长度应在1-50个字符之间', 'warning');
        return;
    }

    if (phone && !/^1[3-9]\d{9}$/.test(phone)) {
        showAlert('请输入有效的11位手机号码', 'warning');
        return;
    }

    // 禁用按钮防止重复提交
    const updateBtn = document.getElementById('updateUserBtn');
    const originalBtnText = updateBtn.textContent;
    updateBtn.disabled = true;
    updateBtn.textContent = '保存中...';

    try {
        const response = await fetch(`/api/users/${username}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                realName,
                department,
                phone,
                role,
                description,
                enabled
            })
        });

        const result = await response.json();

        if (response.ok && result.success) {
            showAlert('用户更新成功', 'success');

            // 【可访问性修复】先移除按钮焦点，避免 aria-hidden 警告
            updateBtn.blur();

            // 【关键修复】等待服务器处理完成后再关闭
            const modalElement = document.getElementById('editUserModal');
            const modalInstance = bootstrap.Modal.getInstance(modalElement);

            if (modalInstance) {
                modalInstance.hide();

                // 【关键修复】增加延迟确保数据已保存到磁盘
                // 服务器端有fs.sync()操作，需要等待
                setTimeout(() => {
                    loadUsers().then(() => {
                    });
                }, 1000); // 增加到1秒
            }
        } else {
            // 增强错误信息
            const errorMsg = result.message || '未知错误';
            console.error('用户更新失败:', {
                status: response.status,
                success: result.success,
                message: errorMsg,
                error: result.error
            });
            showAlert(`用户更新失败: ${errorMsg}`, 'danger');

            // 错误时也要移除焦点
            updateBtn.blur();
        }
    } catch (error) {
        console.error('更新用户失败:', error);
        let errorMessage = '更新用户失败';

        if (error.message.includes('Failed to fetch')) {
            errorMessage = '网络请求失败，请检查网络连接';
        } else if (error.message.includes('timeout')) {
            errorMessage = '请求超时，请重试';
        } else {
            errorMessage = `更新用户失败: ${error.message}`;
        }

        showAlert(errorMessage, 'danger');

        // 错误时也要移除焦点
        updateBtn.blur();
    } finally {
        // 恢复按钮状态
        updateBtn.disabled = false;
        updateBtn.textContent = originalBtnText;
    }
}

/**
 * 删除用户
 */
async function deleteUser(username) {
    const user = users.find(u => u.username === username);
    if (!user) return;
    
    if (!confirm(`确定要删除用户 "${user.realName || user.username}" 吗？此操作将同时删除用户目录和所有相关数据，且不可恢复。`)) {
        return;
    }
    
    try {
        const response = await fetch(`/api/users/${username}`, {
            method: 'DELETE'
        });
        
        const result = await response.json();
        
        if (result.success) {
            showAlert('用户删除成功', 'success');
            
            // 【可访问性修复】移除焦点（删除按钮可能在焦点上）
            const confirmBtn = document.querySelector('.btn-primary:focus');
            if (confirmBtn) confirmBtn.blur();
            
            loadUsers();
        } else {
            showAlert('用户删除失败: ' + result.message, 'danger');
        }
    } catch (error) {
        console.error('删除用户失败:', error);
        showAlert('删除用户失败: ' + error.message, 'danger');
    }
}

/**
 * 切换用户状态
 */
async function toggleUserStatus(username) {
    const user = users.find(u => u.username === username);
    if (!user) return;

    // 【语义修复】按钮显示的是"本次要执行的操作"：
    // 当前启用(disabled=false) → 按钮显示"禁用" → 本次应发送 enabled=false
    // 当前禁用(disabled=true)  → 按钮显示"启用" → 本次应发送 enabled=true
    // 旧代码写成 !user.disabled，语义反转导致点"禁用"实际执行"启用"
    const newStatus = !!user.disabled;
    const statusText = newStatus ? '启用' : '禁用';

    if (!confirm(`确定要${statusText}用户 "${user.realName || user.username}" 吗？`)) {
        return;
    }

    // 【防重复提交】请求进行期间禁用本次点击的按钮
    const toggleBtn = document.querySelector(`button[onclick="toggleUserStatus('${username}')"]`);
    if (toggleBtn) toggleBtn.disabled = true;

    try {
        const response = await fetch(`/api/users/${username}/toggle-status`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                enabled: newStatus
            })
        });

        let result = null;
        try { result = await response.json(); } catch (e) { result = null; }

        if (response.ok && result && result.success) {
            showAlert(`用户${statusText}成功`, 'success');

            // 【可访问性修复】移除焦点（状态按钮可能在焦点上）
            if (toggleBtn) toggleBtn.blur();

            // 【保持分页位置】刷新当前页，避免从第 N 页跳回第 1 页
            loadUsers(pagination.page);
        } else {
            showAlert(`用户${statusText}失败: ` + ((result && result.message) || `HTTP ${response.status}`), 'danger');
        }
    } catch (error) {
        console.error(`${statusText}用户失败:`, error);
        showAlert(`${statusText}用户失败: ` + error.message, 'danger');
    } finally {
        if (toggleBtn) toggleBtn.disabled = false;
    }
}

/**
 * 显示重置密码模态框
 */
function resetPasswordModal(username) {
    const user = users.find(u => u.username === username);
    if (!user) return;
    
    currentEditingUser = username;
    document.getElementById('resetUsername').value = username;
    document.getElementById('newPassword').value = '';
    document.getElementById('confirmPassword').value = '';
    
    bootstrap.Modal.getOrCreateInstance(document.getElementById('resetPasswordModal')).show();
}

/**
 * 重置密码
 */
async function resetPassword() {
    const username = document.getElementById('resetUsername').value;
    const newPassword = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;

    if (!newPassword || !confirmPassword) {
        showAlert('请输入新密码和确认密码', 'warning');
        return;
    }

    if (newPassword.length < 6) {
        showAlert('密码至少需要6位字符', 'warning');
        return;
    }

    if (newPassword !== confirmPassword) {
        showAlert('两次输入的密码不一致', 'warning');
        return;
    }

    try {
        const response = await fetch(`/api/users/${username}/reset-password`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                newPassword
            })
        });

        const result = await response.json();

        if (result.success) {
            showAlert('密码重置成功', 'success');

            // 【可访问性修复】先移除按钮焦点
            const resetBtn = document.getElementById('resetPasswordBtn');
            if (resetBtn) resetBtn.blur();

            bootstrap.Modal.getInstance(document.getElementById('resetPasswordModal')).hide();
        } else {
            showAlert('密码重置失败: ' + result.message, 'danger');
        }
    } catch (error) {
        console.error('重置密码失败:', error);
        showAlert('重置密码失败: ' + error.message, 'danger');
    }
}

/**
 * 刷新用户列表
 */
function refreshUsers() {
    loadUsers();
}

/**
 * 应用筛选条件
 */
function applyFilters() {
    const searchValue = document.getElementById('searchInput')?.value?.trim() || '';
    
    // 如果有全文搜索，清空精确筛选条件（互斥逻辑）
    if (searchValue) {
        // 清空精确筛选表单
        const filterForm = document.getElementById('filterForm');
        if (filterForm) filterForm.reset();
        
        currentFilters = {
            search: searchValue,
            username: '',
            realName: '',
            department: '',
            role: '',
            status: '',
            phone: ''
        };
        
        // 禁用精确筛选输入，避免用户困惑
        toggleFilterInputs(true);
    } else {
        // 没有全文搜索，使用精确筛选
        currentFilters = {
            search: '',
            username: document.getElementById('filterUsername')?.value?.trim() || '',
            realName: document.getElementById('filterRealName')?.value?.trim() || '',
            department: document.getElementById('filterDepartment')?.value?.trim() || '',
            role: document.getElementById('filterRole')?.value || '',
            status: document.getElementById('filterStatus')?.value || '',
            phone: document.getElementById('filterPhone')?.value?.trim() || ''
        };
        
        // 恢复精确筛选输入可用
        toggleFilterInputs(false);
    }
    
    // 重置到第一页
    pagination.page = 1;
    loadUsers(1);
}

/**
 * 重置筛选条件
 */
function resetFilters() {
    // 清空筛选条件对象
    currentFilters = {
        search: '',
        username: '',
        realName: '',
        department: '',
        role: '',
        status: '',
        phone: ''
    };
    
    // 清空全文搜索框
    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.value = '';
    
    // 清空精确筛选表单
    const filterForm = document.getElementById('filterForm');
    if (filterForm) {
        filterForm.reset();
    }
    
    // 恢复精确筛选表单可用状态
    toggleFilterInputs(false);
    
    // 重置到第一页
    pagination.page = 1;
    loadUsers(1);
}

/**
 * 切换精确筛选输入框的禁用状态
 * @param {boolean} disabled - 是否禁用
 */
function toggleFilterInputs(disabled) {
    const inputs = ['filterUsername', 'filterRealName', 'filterDepartment', 'filterRole', 'filterStatus', 'filterPhone'];
    inputs.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.disabled = disabled;
            // 添加视觉提示
            if (disabled) {
                el.closest('.col-md-2')?.classList.add('opacity-50');
            } else {
                el.closest('.col-md-2')?.classList.remove('opacity-50');
            }
        }
    });
    
    // 同时禁用/启用精确筛选区域的按钮
    const filterForm = document.getElementById('filterForm');
    if (filterForm) {
        const buttons = filterForm.querySelectorAll('button');
        buttons.forEach(btn => {
            btn.disabled = disabled;
            if (disabled) {
                btn.classList.add('opacity-50');
            } else {
                btn.classList.remove('opacity-50');
            }
        });
    }
}

/**
 * 更新筛选摘要显示
 */
function updateFilterSummary() {
    const container = document.getElementById('filterSummary');
    if (!container) return;
    
    const filters = [];
    
    if (currentFilters.search) {
        filters.push({
            key: 'search',
            label: `全文搜索: "${currentFilters.search}"`,
            icon: 'bi-search'
        });
    }
    if (currentFilters.username) {
        filters.push({ key: 'username', label: `用户名: ${currentFilters.username}`, icon: 'bi-person' });
    }
    if (currentFilters.realName) {
        filters.push({ key: 'realName', label: `姓名: ${currentFilters.realName}`, icon: 'bi-person-badge' });
    }
    if (currentFilters.department) {
        filters.push({ key: 'department', label: `部门: ${currentFilters.department}`, icon: 'bi-building' });
    }
    if (currentFilters.role) {
        const roleInfo = roles[currentFilters.role];
        const roleName = roleInfo ? (roleInfo.displayName || roleInfo.name || currentFilters.role) : currentFilters.role;
        filters.push({ key: 'role', label: `角色: ${roleName}`, icon: 'bi-shield' });
    }
    if (currentFilters.status) {
        const statusMap = { active: '启用', disabled: '禁用', locked: '锁定' };
        filters.push({ key: 'status', label: `状态: ${statusMap[currentFilters.status] || currentFilters.status}`, icon: 'bi-circle-fill' });
    }
    if (currentFilters.phone) {
        filters.push({ key: 'phone', label: `手机号: ${currentFilters.phone}`, icon: 'bi-phone' });
    }
    
    if (filters.length === 0) {
        container.innerHTML = '';
        return;
    }
    
    // 生成分布式标签
    const tagsHtml = filters.map(f => `
        <span class="badge bg-light text-dark border me-2 mb-1" style="font-size: 0.8rem; font-weight: normal;">
            <i class="bi ${f.icon} me-1 text-muted"></i>${f.label}
            <button type="button" class="btn-close btn-close-sm ms-1" style="font-size: 0.5rem;" 
                    onclick="removeFilter('${f.key}')" aria-label="移除"></button>
        </span>
    `).join('');
    
    container.innerHTML = `
        <div class="d-flex align-items-center flex-wrap">
            <span class="text-muted me-2 mb-1"><i class="bi bi-funnel-fill me-1"></i>当前筛选:</span>
            ${tagsHtml}
            <button type="button" class="btn btn-sm btn-link text-decoration-none p-0 mb-1" onclick="resetFilters()">
                <i class="bi bi-x-circle"></i> 清除全部
            </button>
        </div>
    `;
}

/**
 * 更新结果数量显示
 */
function updateResultCount() {
    const el = document.getElementById('resultCount');
    if (!el) return;
    
    if (pagination.total > 0) {
        const start = (pagination.page - 1) * pagination.pageSize + 1;
        const end = Math.min(pagination.page * pagination.pageSize, pagination.total);
        el.textContent = `显示 ${start}-${end} 条，共 ${pagination.total} 条`;
    } else {
        el.textContent = '无匹配结果';
    }
}

/**
 * 移除单个筛选条件
 * @param {string} key - 筛选条件键名
 */
function removeFilter(key) {
    if (key === 'search') {
        document.getElementById('searchInput').value = '';
        toggleFilterInputs(false);
    } else {
        const el = document.getElementById('filter' + key.charAt(0).toUpperCase() + key.slice(1));
        if (el) {
            if (el.tagName === 'SELECT') {
                el.value = '';
            } else {
                el.value = '';
            }
        }
    }
    
    currentFilters[key] = '';
    
    // 检查是否还有全文搜索
    const searchValue = document.getElementById('searchInput')?.value?.trim();
    if (!searchValue && !currentFilters.search) {
        toggleFilterInputs(false);
    }
    
    pagination.page = 1;
    loadUsers(1);
}

/**
 * 获取状态文本
 */
function getStatusText(user) {
    if (user.disabled) return '禁用';
    if (user.locked) return '锁定';
    return '启用';
}

/**
 * 显示模态框
 */
function showModal(title, content) {
    const modalHtml = `
        <div class="modal fade" id="detailsModal" tabindex="-1">
            <div class="modal-dialog modal-lg">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">${title}</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body">
                        ${content}
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">关闭</button>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    // 移除已存在的模态框
    const existingModal = document.getElementById('detailsModal');
    if (existingModal) {
        existingModal.remove();
    }
    
    // 添加新模态框
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    
    // 显示模态框
    const modal = new bootstrap.Modal(document.getElementById('detailsModal'));
    modal.show();
    
    // 模态框关闭时移除
    document.getElementById('detailsModal').addEventListener('hidden.bs.modal', function() {
        this.remove();
    });
}

/**
 * 显示提示信息
 */
function showAlert(message, type = 'info') {
    const alertId = 'alert-' + Date.now();
    const alertHtml = `
        <div class="alert alert-${type} alert-dismissible fade show" role="alert" id="${alertId}">
            ${message}
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        </div>
    `;

    // 在页面顶部显示提示
    const container = document.querySelector('main');
    container.insertAdjacentHTML('afterbegin', alertHtml);

    // 自动隐藏提示
    setTimeout(() => {
        const alert = document.getElementById(alertId);
        if (alert) {
            const bsAlert = bootstrap.Alert.getOrCreateInstance(alert);
            bsAlert.close();
        }
    }, 5000);
}

/**
 * 更新分页控件
 */
function updatePaginationControls() {
    const paginationContainer = document.getElementById('userPagination');
    if (!paginationContainer) return;

    if (pagination.totalPages <= 1) {
        paginationContainer.innerHTML = '';
        return;
    }

    let html = '<nav><ul class="pagination justify-content-center mb-0">';

    // 上一页按钮
    html += `<li class="page-item ${!pagination.hasPrev ? 'disabled' : ''}">
        <a class="page-link" href="#" data-page="${pagination.page - 1}" ${!pagination.hasPrev ? 'tabindex="-1"' : ''}>
            <i class="bi bi-chevron-left"></i>
        </a>
    </li>`;

    // 页码按钮（最多显示5个页码）
    let startPage = Math.max(1, pagination.page - 2);
    let endPage = Math.min(pagination.totalPages, startPage + 4);

    if (endPage - startPage < 4) {
        startPage = Math.max(1, endPage - 4);
    }

    // 第一页和省略号
    if (startPage > 1) {
        html += `<li class="page-item"><a class="page-link" href="#" data-page="1">1</a></li>`;
        if (startPage > 2) {
            html += `<li class="page-item disabled"><span class="page-link">...</span></li>`;
        }
    }

    // 中间页码
    for (let i = startPage; i <= endPage; i++) {
        html += `<li class="page-item ${i === pagination.page ? 'active' : ''}">
            <a class="page-link" href="#" data-page="${i}">${i}</a>
        </li>`;
    }

    // 最后一页和省略号
    if (endPage < pagination.totalPages) {
        if (endPage < pagination.totalPages - 1) {
            html += `<li class="page-item disabled"><span class="page-link">...</span></li>`;
        }
        html += `<li class="page-item"><a class="page-link" href="#" data-page="${pagination.totalPages}">${pagination.totalPages}</a></li>`;
    }

    // 下一页按钮
    html += `<li class="page-item ${!pagination.hasNext ? 'disabled' : ''}">
        <a class="page-link" href="#" data-page="${pagination.page + 1}" ${!pagination.hasNext ? 'tabindex="-1"' : ''}>
            <i class="bi bi-chevron-right"></i>
        </a>
    </li>`;

    html += '</ul></nav>';

    // 分页信息
    html += `<div class="text-center text-muted small mt-2">
        第 ${pagination.page} / ${pagination.totalPages} 页，共 ${pagination.total} 个用户
    </div>`;

    paginationContainer.innerHTML = html;

    // 绑定分页点击事件
    document.querySelectorAll('#userPagination .page-link:not(.disabled)').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const page = parseInt(e.currentTarget.dataset.page);
            if (page && page !== pagination.page) {
                pagination.page = page;
                loadUsers(page);
            }
        });
    });
}
