/**
 * User Management Frontend Logic
 */

let currentUsers = [];
let currentRoles = {}; // 实际角色数据

// 分页状态
let currentPage = 1;
let currentPageSize = 10;
let totalUsers = 0;
let totalPages = 0;

// 权限类型配置
const permissionTypeConfig = {
    browse: { label: '浏览', icon: 'bi-eye', color: '#0d6efd' },
    upload: { label: '上传', icon: 'bi-upload', color: '#198754' },
    download: { label: '下载', icon: 'bi-download', color: '#0dcaf0' },
    delete: { label: '删除', icon: 'bi-trash', color: '#dc3545' },
    createFolder: { label: '新建', icon: 'bi-folder-plus', color: '#6f42c1' },
    rename: { label: '重命名', icon: 'bi-pencil', color: '#fd7e14' },
    modify: { label: '移动', icon: 'bi-arrow-left-right', color: '#20c997' },
    archive: { label: '归档', icon: 'bi-archive', color: '#795548' },
    archiveTarget: { label: '归档目标', icon: 'bi-box-arrow-in-right', color: '#6c757d' }
};

// 加载角色数据
async function loadRoles() {
    try {
        const response = await fetch('/api/roles?pageSize=100');
        const result = await response.json();
        if (result.success && result.data) {
            // result.data 是数组 [{key, name, displayName, description, permissions, isSystem}, ...]
            currentRoles = {};
            result.data.forEach(role => {
                currentRoles[role.key] = role;
            });
            populateRoleSelects();
        }
    } catch (error) {
        console.error('加载角色列表失败:', error);
    }
}

// 动态填充角色选择器
function populateRoleSelects() {
    const selects = [
        document.getElementById('add_role'),
        document.getElementById('edit_role')
    ];
    selects.forEach(select => {
        if (!select) return;
        const currentValue = select.value;
        select.innerHTML = '';
        Object.values(currentRoles).forEach(role => {
            const option = document.createElement('option');
            option.value = role.key;
            option.textContent = role.displayName || role.name || role.key;
            select.appendChild(option);
        });
        if (currentValue) select.value = currentValue;
    });
}

// Load users on init
function loadUsers(page = 1, pageSize = currentPageSize) {
    // 先加载角色，再加载用户
    Promise.all([
        fetch(`/api/users?page=${page}&pageSize=${pageSize}`).then(r => r.json()),
        loadRoles()
    ])
    .then(([result]) => {
        if (result.success) {
            currentUsers = result.data;
            displayUsers(result.data);
            
            // 更新分页信息
            if (result.pagination) {
                currentPage = result.pagination.page;
                currentPageSize = result.pagination.pageSize;
                totalUsers = result.pagination.total;
                totalPages = result.pagination.totalPages;
                renderPagination();
                updatePaginationInfo();
            }
        } else {
            throw new Error(result.message || '加载用户列表失败');
        }
    })
    .catch(error => {
        console.error('加载用户列表失败:', error);
        if (typeof showToast === 'function') {
            showToast('加载用户列表失败: ' + error.message, 'error');
        }
    });
}

// Display users in the table
function displayUsers(users) {
    const tbody = document.getElementById('userTable');
    if (!tbody) return;
    tbody.innerHTML = '';

    users.forEach(user => {
        const row = document.createElement('tr');

        // Calculate user status
        const userStatus = getUserStatus(user);
        const statusBadge = getStatusBadge(userStatus);
        const expiryInfo = getExpiryInfo(user);

        // 获取角色显示名称
        const roleInfo = currentRoles[user.role];
        const roleDisplayName = roleInfo ? (roleInfo.displayName || roleInfo.name || user.role) : user.role;
        const roleBadgeColor = getRoleBadgeColor(user.role);

        // 生成权限概览
        const permissionSummary = renderPermissionSummary(user.permissions);

        row.innerHTML = `
            <td><strong>${user.username}</strong></td>
            <td><span class="badge bg-${roleBadgeColor}">${roleDisplayName}</span></td>
            <td>${statusBadge}</td>
            <td><small>${expiryInfo}</small></td>
            <td>${permissionSummary}</td>
            <td><small>${user.description || '-'}</small></td>
            <td class="action-buttons">
                <div class="btn-group">
                    <button class="btn btn-sm btn-outline-primary" onclick="editUser('${user.username}')">
                        <i class="bi bi-pencil me-1"></i>编辑权限
                    </button>
                    <button class="btn btn-sm btn-outline-success" onclick="editUserBasic('${user.username}')" title="编辑用户基本信息">
                        <i class="bi bi-person-lines-fill me-1"></i>基本信息
                    </button>
                    <button class="btn btn-sm btn-outline-info" onclick="manageUserStatus('${user.username}')">
                        <i class="bi bi-gear me-1"></i>状态
                    </button>
                    ${user.username !== 'admin' ? 
                        `<button class="btn btn-sm btn-outline-danger" onclick="deleteUser('${user.username}')"><i class="bi bi-trash me-1"></i>删除</button>` : 
                        '<span class="text-muted small p-1">系统管理员</span>'
                    }
                </div>
            </td>
        `;

        tbody.appendChild(row);
    });
}

/**
 * 渲染权限概览
 */
function renderPermissionSummary(permissions) {
    if (!permissions) return '<span class="text-muted">无权限</span>';

    const items = [];
    const detailItems = [];

    Object.keys(permissionTypeConfig).forEach(key => {
        const dirs = permissions[key] || [];
        if (dirs.length > 0) {
            const cfg = permissionTypeConfig[key];
            items.push(`<span class="badge me-1 mb-1" style="background:${cfg.color};font-size:0.7rem;">
                <i class="bi ${cfg.icon}"></i> ${cfg.label} ${dirs.length}
            </span>`);
            detailItems.push(`<div class="small mb-1"><strong style="color:${cfg.color}">${cfg.label}</strong>: ${dirs.join(', ')}</div>`);
        }
    });

    if (items.length === 0) {
        return '<span class="text-muted">无权限</span>';
    }

    // 生成唯一 ID
    const summaryId = 'perm-' + Math.random().toString(36).substr(2, 9);

    return `
        <div>
            <div class="d-flex flex-wrap">${items.join('')}</div>
            <button class="btn btn-link btn-sm p-0 text-decoration-none" type="button" data-bs-toggle="collapse" data-bs-target="#${summaryId}">
                <i class="bi bi-chevron-down small"></i> 查看目录
            </button>
            <div class="collapse mt-1" id="${summaryId}">
                <div class="bg-light p-2 rounded small" style="max-width:300px;">
                    ${detailItems.join('')}
                </div>
            </div>
        </div>
    `;
}

/**
 * Truncate long text (保留但不用于表格主视图)
 */
function truncateText(text, length) {
    if (!text || text.length <= length) return text;
    return text.substring(0, length) + '...';
}

// Get user status string
function getUserStatus(user) {
    const now = new Date();
    
    if (user.disabled === true) {
        return 'disabled';
    }
    if (user.locked === true) {
        return 'locked';
    }
    if (user.expiresAt && new Date(user.expiresAt) < now) {
        return 'expired';
    }
    
    return 'active';
}

// Get status badge HTML
function getStatusBadge(status) {
    const statusConfig = {
        'active': { color: 'success', icon: 'bi-check-circle', text: '正常' },
        'disabled': { color: 'warning', icon: 'bi-slash-circle', text: '禁用' },
        'locked': { color: 'danger', icon: 'bi-lock', text: '锁定' },
        'expired': { color: 'secondary', icon: 'bi-clock', text: '过期' }
    };
    
    const config = statusConfig[status] || statusConfig['active'];
    return `<span class="badge bg-${config.color}">
        <i class="bi ${config.icon} me-1"></i>${config.text}
    </span>`;
}

// Get expiry info HTML
function getExpiryInfo(user) {
    if (!user.expiresAt) {
        return '<span class="text-muted">永久</span>';
    }
    
    const expiryDate = new Date(user.expiresAt);
    const now = new Date();
    const isExpired = expiryDate < now;
    const daysLeft = Math.ceil((expiryDate - now) / (1000 * 60 * 60 * 24));
    
    if (isExpired) {
        return `<span class="text-danger">已过期</span>`;
    } else if (daysLeft <= 7) {
        return `<span class="text-warning">${daysLeft}天后过期</span>`;
    } else {
        return `<span class="text-success">${expiryDate.toLocaleDateString()}</span>`;
    }
}

// Get role badge color
function getRoleBadgeColor(role) {
    // 优先从动态角色数据获取颜色映射
    const colorMap = {
        'admin': 'danger',
        'user': 'primary',
        'guest': 'secondary'
    };
    return colorMap[role] || 'secondary';
}

// Add user
function addUser() {
    const form = document.getElementById('addUserForm');
    const formData = new FormData(form);
    
    const userData = {
        username: formData.get('username'),
        password: formData.get('password'),
        role: formData.get('role'),
        description: formData.get('description'),
        status: 'active',
        enabled: true,
        disabled: false,
        locked: false,
        permissions: {
            browse: formData.get('browse').split('\n').filter(d => d.trim()),
            upload: formData.get('upload').split('\n').filter(d => d.trim()),
            download: formData.get('download').split('\n').filter(d => d.trim()),
            delete: formData.get('delete').split('\n').filter(d => d.trim()),
            createFolder: formData.get('createFolder').split('\n').filter(d => d.trim()),
            rename: formData.get('rename').split('\n').filter(d => d.trim()),
            modify: formData.get('modify').split('\n').filter(d => d.trim()),
            archive: formData.get('archive').split('\n').filter(d => d.trim()),
            archiveTarget: formData.get('archiveTarget').split('\n').filter(d => d.trim())
        }
    };

    const expiresAt = formData.get('expiresAt');
    if (expiresAt) {
        userData.expiresAt = new Date(expiresAt).toISOString();
    }

    fetch('/api/users', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(userData)
    })
    .then(response => response.json())
    .then(result => {
        if (result.success) {
            showToast('用户添加成功', 'success');
            form.reset();
            const modal = bootstrap.Modal.getInstance(document.getElementById('addUserModal'));
            modal.hide();
            loadUsers(currentPage, currentPageSize);
        } else {
            showToast('添加失败: ' + (result.error || result.message), 'error');
        }
    })
    .catch(error => {
        console.error('添加用户失败:', error);
        showToast('添加用户失败', 'error');
    });
}

// Edit user
/**
 * 打开「编辑用户基本信息」模态框
 * 复用 /user-management 的字段与已有接口 PUT /api/users/:username
 */
function editUserBasic(username) {
    const user = currentUsers.find(u => u.username === username);
    if (!user) {
        if (typeof showToast === 'function') showToast('未找到该用户，请刷新后重试', 'warning');
        return;
    }

    document.getElementById('editBasicUsername').value = username;
    document.getElementById('editBasicRealName').value = user.realName || '';
    document.getElementById('editBasicDepartment').value = user.department || '';
    document.getElementById('editBasicPhone').value = user.phone || '';
    document.getElementById('editBasicDescription').value = user.description || '';
    document.getElementById('editBasicEnabled').checked = !user.disabled;

    // 复用 loadRoles() 已加载的 currentRoles，与「添加用户」「编辑权限」的角色选项保持一致
    const roleSelect = document.getElementById('editBasicRole');
    const roleKeys = Object.keys(currentRoles);
    roleSelect.innerHTML = '';
    if (roleKeys.length > 0) {
        roleKeys.forEach(key => {
            const r = currentRoles[key];
            const option = document.createElement('option');
            option.value = key;
            option.textContent = r.displayName || r.name || key;
            roleSelect.appendChild(option);
        });
    } else if (user.role) {
        const option = document.createElement('option');
        option.value = user.role;
        option.textContent = user.role;
        roleSelect.appendChild(option);
    }
    roleSelect.value = user.role || '';

    document.getElementById('editBasicTitle').textContent = `编辑用户基本信息 - ${username}`;
    bootstrap.Modal.getOrCreateInstance(document.getElementById('editBasicModal')).show();
}

/**
 * 保存用户基本信息：复用已有 PUT /api/users/:username 的基本信息字段
 */
function saveUserBasic() {
    const username = document.getElementById('editBasicUsername').value;
    const realName = document.getElementById('editBasicRealName').value.trim();
    const department = document.getElementById('editBasicDepartment').value.trim();
    const phone = document.getElementById('editBasicPhone').value.trim();
    const role = document.getElementById('editBasicRole').value;
    const description = document.getElementById('editBasicDescription').value.trim();
    const enabled = document.getElementById('editBasicEnabled').checked;

    if (!realName || !department || !role) {
        showToast('请填写真实姓名、部门和角色', 'warning');
        return;
    }
    if (phone && !/^1[3-9]\d{9}$/.test(phone)) {
        showToast('请输入有效的11位手机号码', 'warning');
        return;
    }

    const btn = document.getElementById('saveBasicBtn');
    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '保存中...';

    fetch(`/api/users/${encodeURIComponent(username)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ realName, department, phone, role, description, enabled })
    })
    .then(response => response.json().then(data => ({ ok: response.ok, data })))
    .then(({ ok, data }) => {
        if (!ok || !data.success) throw new Error(data.message || data.error || '更新用户信息失败');
        showToast('用户基本信息更新成功', 'success');
        const modal = bootstrap.Modal.getInstance(document.getElementById('editBasicModal'));
        if (modal) modal.hide();
        loadUsers(currentPage, currentPageSize);
    })
    .catch(error => {
        console.error('更新用户基本信息失败:', error);
        showToast('更新用户基本信息失败: ' + error.message, 'error');
    })
    .finally(() => {
        btn.disabled = false;
        btn.textContent = originalText;
    });
}

function editUser(username) {
    const user = currentUsers.find(u => u.username === username);
    if (!user) return;

    const form = document.getElementById('editUserForm');
    form.username.value = user.username;
    form.role.value = user.role;
    form.description.value = user.description || '';
    form.browse.value = user.permissions.browse.join('\n');
    form.upload.value = user.permissions.upload.join('\n');
    form.download.value = user.permissions.download.join('\n');
    form.delete.value = user.permissions.delete.join('\n');
    form.createFolder.value = user.permissions.createFolder.join('\n') || '';
    form.rename.value = user.permissions.rename.join('\n') || '';
    form.modify.value = user.permissions.modify.join('\n') || '';
    form.archive.value = (user.permissions.archive || []).join('\n') || '';
    form.archiveTarget.value = (user.permissions.archiveTarget || []).join('\n') || '';

    // Set status
    document.getElementById('editEnabled').checked = user.enabled !== false;
    document.getElementById('editDisabled').checked = user.disabled === true;
    document.getElementById('editLocked').checked = user.locked === true;

    // Set expiry
    const expiresAtInput = form.querySelector('input[name="expiresAt"]');
    if (user.expiresAt) {
        const date = new Date(user.expiresAt);
        expiresAtInput.value = date.toISOString().slice(0, 16);
    } else {
        expiresAtInput.value = '';
    }

    const modal = new bootstrap.Modal(document.getElementById('editUserModal'));
    modal.show();
}

// Update user
function updateUser() {
    const form = document.getElementById('editUserForm');
    const formData = new FormData(form);
    const username = formData.get('username');
    
    if (!username) {
        showToast('用户名不能为空', 'warning');
        return;
    }
    
    const permissions = {
        browse: formData.get('browse').split('\n').filter(d => d.trim()),
        upload: formData.get('upload').split('\n').filter(d => d.trim()),
        download: formData.get('download').split('\n').filter(d => d.trim()),
        delete: formData.get('delete').split('\n').filter(d => d.trim()),
        createFolder: formData.get('createFolder').split('\n').filter(d => d.trim()),
        rename: formData.get('rename').split('\n').filter(d => d.trim()),
        modify: formData.get('modify').split('\n').filter(d => d.trim()),
        archive: formData.get('archive').split('\n').filter(d => d.trim()),
        archiveTarget: formData.get('archiveTarget').split('\n').filter(d => d.trim())
    };

    const payload = {};
    const role = formData.get('role');
    const description = formData.get('description');
    
    if (role) payload.role = role;
    if (description !== null) payload.description = description;
    payload.permissions = permissions;

    payload.enabled = document.getElementById('editEnabled').checked;
    payload.disabled = document.getElementById('editDisabled').checked;
    payload.locked = document.getElementById('editLocked').checked;

    const expiresAt = formData.get('expiresAt');
    if (expiresAt) {
        payload.expiresAt = new Date(expiresAt).toISOString();
    } else {
        payload.expiresAt = null;
    }
    
    fetch(`/api/users/${username}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    })
    .then(response => response.json())
    .then(data => {
        if (!data.success) throw new Error(data.error || '更新用户信息失败');

        const newPassword = formData.get('newPassword');
        if (newPassword) {
            return fetch(`/api/users/${username}/reset-password`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ newPassword })
            }).then(resp => resp.json());
        }

        return { success: true };
    })
    .then(data => {
        if (data.success) {
            showToast('用户更新成功', 'success');
            const modalElement = document.getElementById('editUserModal');
            const modal = bootstrap.Modal.getInstance(modalElement);
            if (modal) modal.hide();
            loadUsers(currentPage, currentPageSize);
        } else {
            showToast('更新失败: ' + (data.error || JSON.stringify(data)), 'error');
        }
    })
    .catch(error => {
        console.error('更新用户失败:', error);
        showToast('更新用户失败: ' + (error.message || error), 'error');
    });
}

// Manage user status
function manageUserStatus(username) {
    const user = currentUsers.find(u => u.username === username);
    if (!user) return;

    document.getElementById('statusUsername').value = username;
    document.getElementById('statusUserInfo').textContent = `${username} (${user.role})`;
    
    document.getElementById('statusEnabled').checked = user.enabled !== false;
    document.getElementById('statusDisabled').checked = user.disabled === true;
    document.getElementById('statusLocked').checked = user.locked === true;
    
    const expiresAtInput = document.getElementById('statusExpiresAt');
    if (user.expiresAt) {
        const date = new Date(user.expiresAt);
        expiresAtInput.value = date.toISOString().slice(0, 16);
    } else {
        expiresAtInput.value = '';
    }

    const modal = new bootstrap.Modal(document.getElementById('statusModal'));
    modal.show();
}

// Quick status setter
function setQuickStatus(status) {
    const enabledCheck = document.getElementById('statusEnabled');
    const disabledCheck = document.getElementById('statusDisabled');
    const lockedCheck = document.getElementById('statusLocked');
    const expiresAtInput = document.getElementById('statusExpiresAt');

    switch(status) {
        case 'active':
            enabledCheck.checked = true;
            disabledCheck.checked = false;
            lockedCheck.checked = false;
            expiresAtInput.value = '';
            break;
        case 'disabled':
            enabledCheck.checked = false;
            disabledCheck.checked = true;
            lockedCheck.checked = false;
            break;
        case 'locked':
            enabledCheck.checked = true;
            disabledCheck.checked = false;
            lockedCheck.checked = true;
            break;
        case 'expired':
            enabledCheck.checked = true;
            disabledCheck.checked = false;
            lockedCheck.checked = false;
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            expiresAtInput.value = yesterday.toISOString().slice(0, 16);
            break;
    }
}

// Update user status
function updateUserStatus() {
    const form = document.getElementById('statusForm');
    const username = form.username.value;
    
    const statusData = {
        enabled: document.getElementById('statusEnabled').checked,
        disabled: document.getElementById('statusDisabled').checked,
        locked: document.getElementById('statusLocked').checked
    };

    const expiresAtInput = document.getElementById('statusExpiresAt').value;
    if (expiresAtInput) {
        statusData.expiresAt = new Date(expiresAtInput).toISOString();
    } else {
        statusData.expiresAt = null;
    }

    fetch(`/api/users/${username}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(statusData)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            showToast('用户状态更新成功', 'success');
            const modal = bootstrap.Modal.getInstance(document.getElementById('statusModal'));
            if (modal) modal.hide();
            loadUsers(currentPage, currentPageSize);
        } else {
            showToast('状态更新失败: ' + (data.error || data.message), 'error');
        }
    })
    .catch(error => {
        console.error('更新用户状态失败:', error);
        showToast('更新用户状态失败', 'error');
    });
}

// Delete user
function deleteUser(username) {
    if (!confirm(`确定要删除用户 "${username}" 吗？`)) {
        return;
    }

    fetch(`/api/users/${username}`, {
        method: 'DELETE'
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            showToast('用户删除成功', 'success');
            loadUsers(currentPage, currentPageSize);
        } else {
            showToast('删除失败: ' + (data.error || data.message), 'error');
        }
    })
    .catch(error => {
        console.error('删除用户失败:', error);
        showToast('删除用户失败', 'error');
    });
}

/**
 * 渲染分页控件
 */
function renderPagination() {
    const pagination = document.getElementById('pagination');
    if (!pagination) return;
    
    pagination.innerHTML = '';
    
    if (totalPages <= 1) {
        return; // 只有一页时不显示分页
    }
    
    // 首页按钮
    const firstItem = document.createElement('li');
    firstItem.className = `page-item ${currentPage === 1 ? 'disabled' : ''}`;
    firstItem.innerHTML = `<a class="page-link" href="#" onclick="changePage(1); return false;"><i class="bi bi-chevron-double-left"></i></a>`;
    pagination.appendChild(firstItem);
    
    // 上一页按钮
    const prevItem = document.createElement('li');
    prevItem.className = `page-item ${currentPage === 1 ? 'disabled' : ''}`;
    prevItem.innerHTML = `<a class="page-link" href="#" onclick="changePage(${currentPage - 1}); return false;"><i class="bi bi-chevron-left"></i></a>`;
    pagination.appendChild(prevItem);
    
    // 页码按钮
    let startPage = Math.max(1, currentPage - 2);
    let endPage = Math.min(totalPages, currentPage + 2);
    
    // 确保始终显示 5 个页码（如果总页数 >= 5）
    if (endPage - startPage < 4) {
        if (startPage === 1) {
            endPage = Math.min(5, totalPages);
        } else if (endPage === totalPages) {
            startPage = Math.max(1, totalPages - 4);
        }
    }
    
    for (let i = startPage; i <= endPage; i++) {
        const pageItem = document.createElement('li');
        pageItem.className = `page-item ${i === currentPage ? 'active' : ''}`;
        pageItem.innerHTML = `<a class="page-link" href="#" onclick="changePage(${i}); return false;">${i}</a>`;
        pagination.appendChild(pageItem);
    }
    
    // 下一页按钮
    const nextItem = document.createElement('li');
    nextItem.className = `page-item ${currentPage === totalPages ? 'disabled' : ''}`;
    nextItem.innerHTML = `<a class="page-link" href="#" onclick="changePage(${currentPage + 1}); return false;"><i class="bi bi-chevron-right"></i></a>`;
    pagination.appendChild(nextItem);
    
    // 末页按钮
    const lastItem = document.createElement('li');
    lastItem.className = `page-item ${currentPage === totalPages ? 'disabled' : ''}`;
    lastItem.innerHTML = `<a class="page-link" href="#" onclick="changePage(${totalPages}); return false;"><i class="bi bi-chevron-double-right"></i></a>`;
    pagination.appendChild(lastItem);
}

/**
 * 更新分页信息文本
 */
function updatePaginationInfo() {
    const info = document.getElementById('paginationInfo');
    if (!info) return;
    
    if (totalUsers === 0) {
        info.textContent = '共 0 条记录';
    } else {
        const start = (currentPage - 1) * currentPageSize + 1;
        const end = Math.min(currentPage * currentPageSize, totalUsers);
        info.textContent = `共 ${totalUsers} 条记录，显示 ${start}-${end}`;
    }
}

/**
 * 切换页码
 */
function changePage(page) {
    if (page < 1 || page > totalPages || page === currentPage) {
        return;
    }
    loadUsers(page, currentPageSize);
}

/**
 * 切换每页显示数量
 */
function changePageSize(pageSize) {
    currentPageSize = parseInt(pageSize);
    currentPage = 1; // 重置到第一页
    loadUsers(currentPage, currentPageSize);
}

// 页面加载完成后初始化分页控件
document.addEventListener('DOMContentLoaded', function() {
    // 绑定每页显示数量选择器
    const pageSizeSelect = document.getElementById('pageSizeSelect');
    if (pageSizeSelect) {
        pageSizeSelect.addEventListener('change', function() {
            changePageSize(this.value);
        });
    }
});
