/**
 * User Management Frontend Logic
 */

let currentRoles = [];

// Load users on init
function loadRoles() {
    fetch('/admin/api/users')
        .then(response => response.json())
        .then(data => {
            currentRoles = data;
            displayRoles(data);
        })
        .catch(error => {
            console.error('加载角色列表失败:', error);
            if (typeof showToast === 'function') {
                showToast('加载角色列表失败', 'error');
            }
        });
}

// Display users in the table
function displayRoles(users) {
    const tbody = document.getElementById('roleTable');
    if (!tbody) return;
    tbody.innerHTML = '';

    users.forEach(user => {
        const row = document.createElement('tr');
        
        const browseDirs = user.permissions.browse.join(', ') || '无';
        const uploadDirs = user.permissions.upload.join(', ') || '无';
        const downloadDirs = user.permissions.download.join(', ') || '无';
        const deleteDirs = user.permissions.delete.join(', ') || '无';
        const createFolderDirs = user.permissions.createFolder.join(', ') || '无';
        const renameDirs = user.permissions.rename.join(', ') || '无';
        const modifyDirs = user.permissions.modify.join(', ') || '无';
        const archiveDirs = (user.permissions.archive || []).join(', ') || '无';
        const archiveTargetDirs = (user.permissions.archiveTarget || []).join(', ') || '无';

        // Calculate user status
        const userStatus = getRoleStatus(user);
        const statusBadge = getStatusBadge(userStatus);
        const expiryInfo = getExpiryInfo(user);

        row.innerHTML = `
            <td><strong>${user.username}</strong></td>
            <td><span class="badge bg-${getRoleBadgeColor(user.role)}">${user.role}</span></td>
            <td>${statusBadge}</td>
            <td><small>${expiryInfo}</small></td>
            <td><small title="${browseDirs}">${truncateText(browseDirs, 30)}</small></td>
            <td><small title="${uploadDirs}">${truncateText(uploadDirs, 30)}</small></td>
            <td><small title="${downloadDirs}">${truncateText(downloadDirs, 30)}</small></td>
            <td><small title="${deleteDirs}">${truncateText(deleteDirs, 30)}</small></td>
            <td><small title="${createFolderDirs}">${truncateText(createFolderDirs, 30)}</small></td>
            <td><small title="${renameDirs}">${truncateText(renameDirs, 30)}</small></td>
            <td><small title="${modifyDirs}">${truncateText(modifyDirs, 30)}</small></td>
            <td><small title="${archiveDirs}">${truncateText(archiveDirs, 30)}</small></td>
            <td><small title="${archiveTargetDirs}">${truncateText(archiveTargetDirs, 30)}</small></td>
            <td><small>${user.description || '-'}</small></td>
            <td class="action-buttons">
                <div class="btn-group">
                    <button class="btn btn-sm btn-outline-primary" onclick="editRole('${user.username}')">
                        <i class="bi bi-pencil me-1"></i>编辑
                    </button>
                    <button class="btn btn-sm btn-outline-info" onclick="manageRoleStatus('${user.username}')">
                        <i class="bi bi-gear me-1"></i>状态
                    </button>
                    ${user.username !== 'admin' ? 
                        `<button class="btn btn-sm btn-outline-danger" onclick="deleteRole('${user.username}')"><i class="bi bi-trash me-1"></i>删除</button>` : 
                        '<span class="text-muted small p-1">系统管理员</span>'
                    }
                </div>
            </td>
        `;

        tbody.appendChild(row);
    });
}

/**
 * Truncate long text
 */
function truncateText(text, length) {
    if (!text || text.length <= length) return text;
    return text.substring(0, length) + '...';
}

// Get user status string
function getRoleStatus(user) {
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
    switch(role) {
        case 'admin': return 'danger';
        case 'user': return 'primary';
        case 'guest': return 'secondary';
        default: return 'secondary';
    }
}

// Add user
function addRole() {
    const form = document.getElementById('addRoleForm');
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

    fetch('/admin/users', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(userData)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            showToast('角色添加成功', 'success');
            form.reset();
            const modal = bootstrap.Modal.getInstance(document.getElementById('addRoleModal'));
            modal.hide();
            loadRoles();
        } else {
            showToast('添加失败: ' + data.error, 'error');
        }
    })
    .catch(error => {
        console.error('添加角色失败:', error);
        showToast('添加角色失败', 'error');
    });
}

// Edit user
function editRole(username) {
    const user = currentRoles.find(u => u.username === username);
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

    const modal = new bootstrap.Modal(document.getElementById('editRoleModal'));
    modal.show();
}

// Update user
function updateRole() {
    const form = document.getElementById('editUserForm');
    const formData = new FormData(form);
    const username = formData.get('username');
    
    if (!username) {
        showToast('角色名不能为空', 'warning');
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
    
    fetch(`/admin/users/${username}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    })
    .then(response => response.json())
    .then(data => {
        if (!data.success) throw new Error(data.error || '更新角色信息失败');

        const newPassword = formData.get('newPassword');
        if (newPassword) {
            return fetch(`/admin/users/${username}/password`, {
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
            const modalElement = document.getElementById('editRoleModal');
            const modal = bootstrap.Modal.getInstance(modalElement);
            if (modal) modal.hide();
            loadRoles();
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
function manageRoleStatus(username) {
    const user = currentRoles.find(u => u.username === username);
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

    fetch(`/admin/users/${username}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(statusData)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            showToast('角色状态更新成功', 'success');
            const modal = bootstrap.Modal.getInstance(document.getElementById('statusModal'));
            if (modal) modal.hide();
            loadRoles();
        } else {
            showToast('状态更新失败: ' + data.error, 'error');
        }
    })
    .catch(error => {
        console.error('更新角色状态失败:', error);
        showToast('更新角色状态失败', 'error');
    });
}

// Delete user
function deleteRole(username) {
    if (!confirm(`确定要删除角色 "${username}" 吗？`)) {
        return;
    }

    fetch(`/admin/users/${username}`, {
        method: 'DELETE'
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            showToast('角色删除成功', 'success');
            loadRoles();
        } else {
            showToast('删除失败: ' + data.error, 'error');
        }
    })
    .catch(error => {
        console.error('删除角色失败:', error);
        showToast('删除角色失败', 'error');
    });
}
