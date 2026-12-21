/**
 * 角色管理页面JavaScript
 * 处理角色的增删改查功能
 */

// 全局变量
let roles = [];
let currentEditingRole = null;
let pagination = {
    page: 1,
    pageSize: 12,
    total: 0,
    totalPages: 1,
    hasNext: false,
    hasPrev: false
};

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', function() {
    loadRoles();
    initializeEventListeners();
});

/**
 * 初始化事件监听器
 */
function initializeEventListeners() {
    // 保存角色按钮
    document.getElementById('saveRoleBtn').addEventListener('click', saveRole);
    
    // 更新角色按钮
    document.getElementById('updateRoleBtn').addEventListener('click', updateRole);
    
    // 添加路径按钮事件委托（创建角色模态框）
    document.querySelectorAll('.add-path').forEach(button => {
        button.addEventListener('click', function() {
            const permission = this.dataset.permission;
            addPermissionInput(permission);
        });
    });
}

/**
 * 加载角色列表
 */
async function loadRoles(page = 1) {
    try {
        const response = await fetch(`/api/roles?page=${page}&pageSize=${pagination.pageSize}`);
        const result = await response.json();

        if (result.success) {
            // 将分页数组转换为以 role.key 为键的对象，确保 Object.entries 正确获取角色标识
            const rolesMap = {};
            result.data.forEach(role => {
                rolesMap[role.key] = role;
            });
            roles = rolesMap;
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
            renderRoles();
            updateRoleStats();
            updatePaginationControls();
        } else {
            showAlert('加载角色列表失败: ' + result.message, 'danger');
        }
    } catch (error) {
        console.error('加载角色列表失败:', error);
        showAlert('加载角色列表失败: ' + error.message, 'danger');
    }
}

/**
 * 渲染角色列表
 */
function renderRoles() {
    const rolesList = document.getElementById('rolesList');
    rolesList.innerHTML = '';
    
    Object.entries(roles).forEach(([roleKey, role]) => {
        const isSystemRole = ['guest', 'user', 'admin'].includes(roleKey);
        const roleCard = createRoleCard(roleKey, role, isSystemRole);
        rolesList.appendChild(roleCard);
    });
}

/**
 * 创建角色卡片
 */
function createRoleCard(roleKey, role, isSystemRole) {
    const col = document.createElement('div');
    col.className = 'col-md-6 col-lg-4 mb-4';
    
    const card = document.createElement('div');
    card.className = 'card role-card h-100';
    
    const cardBody = document.createElement('div');
    cardBody.className = 'card-body';
    
    // 角色标题
    const title = document.createElement('h5');
    title.className = 'card-title d-flex justify-content-between align-items-center';
    title.innerHTML = `
        <span>
            ${role.name}
            ${isSystemRole ? '<span class="badge bg-secondary ms-2">系统角色</span>' : ''}
        </span>
        <span class="role-id">${role.roleid}</span>
    `;
    
    // 角色描述
    const description = document.createElement('p');
    description.className = 'card-text text-muted';
    description.textContent = role.description || '无描述';
    
    // 权限预览
    const permissionsDiv = document.createElement('div');
    permissionsDiv.className = 'permission-section';
    permissionsDiv.innerHTML = '<h6>权限配置:</h6>';
    
    Object.entries(role.permissions).forEach(([permission, paths]) => {
        if (paths.length > 0) {
            const permissionDiv = document.createElement('div');
            permissionDiv.className = 'mb-2';
            
            const permissionName = getPermissionDisplayName(permission);
            const pathsHtml = paths.slice(0, 3).map(path => 
                `<span class="permission-path">${path}</span>`
            ).join('');
            
            const moreText = paths.length > 3 ? ` 等${paths.length}个路径` : '';
            
            permissionDiv.innerHTML = `
                <span class="permission-badge bg-primary">${permissionName}</span>
                <div class="permission-list mt-1">
                    ${pathsHtml}${moreText}
                </div>
            `;
            permissionsDiv.appendChild(permissionDiv);
        }
    });
    
    // 操作按钮 - 所有角色可编辑，只有自定义角色可删除
    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'card-footer bg-transparent border-top-0 mt-auto';
    
    let actionButtons = `
        <button type="button" class="btn btn-sm btn-outline-primary me-2" onclick="viewRoleDetails('${roleKey}')">
            <i class="bi bi-eye"></i> 详情
        </button>
        <button type="button" class="btn btn-sm btn-outline-warning me-2" onclick="editRole('${roleKey}')">
            <i class="bi bi-pencil"></i> 编辑
        </button>
    `;
    
    if (!isSystemRole) {
        actionButtons += `
            <button type="button" class="btn btn-sm btn-outline-danger" onclick="deleteRole('${roleKey}')">
                <i class="bi bi-trash"></i> 删除
            </button>
        `;
    } else {
        actionButtons += `
            <button type="button" class="btn btn-sm btn-outline-success" onclick="copyRole('${roleKey}')">
                <i class="bi bi-copy"></i> 复制
            </button>
        `;
    }
    
    actionsDiv.innerHTML = actionButtons;
    
    cardBody.appendChild(title);
    cardBody.appendChild(description);
    cardBody.appendChild(permissionsDiv);
    cardBody.appendChild(actionsDiv);
    
    card.appendChild(cardBody);
    col.appendChild(card);
    
    return col;
}

/**
 * 获取权限显示名称
 */
function getPermissionDisplayName(permission) {
    const names = {
        browse: '浏览',
        upload: '上传',
        download: '下载',
        delete: '删除',
        createFolder: '创建文件夹',
        rename: '重命名',
        modify: '修改',
        archive: '归档',
        archiveTarget: '归档目标'
    };
    return names[permission] || permission;
}

/**
 * 更新角色统计信息
 */
function updateRoleStats() {
    const roleArray = Object.values(roles);
    const systemRoles = ['guest', 'user', 'admin'];
    
    document.getElementById('totalRoles').textContent = roleArray.length;
    document.getElementById('systemRoles').textContent = roleArray.filter(r => systemRoles.includes(r.key)).length;
    document.getElementById('customRoles').textContent = roleArray.filter(r => !systemRoles.includes(r.key)).length;
}

/**
 * 添加权限输入框
 */
function addPermissionInput(permission) {
    const container = document.getElementById(permission + 'Paths');
    const inputGroup = document.createElement('div');
    inputGroup.className = 'input-group mb-2';
    
    inputGroup.innerHTML = `
        <input type="text" class="form-control" placeholder="路径，如 /mnt/usb-archive/Public">
        <button type="button" class="btn btn-outline-danger remove-path">
            <i class="bi bi-trash"></i>
        </button>
    `;
    
    container.appendChild(inputGroup);
    
    // 添加删除按钮事件
    inputGroup.querySelector('.remove-path').addEventListener('click', function() {
        inputGroup.remove();
    });
}

/**
 * 保存角色
 */
async function saveRole() {
    const roleName = document.getElementById('roleName').value.trim();
    const displayName = document.getElementById('displayName').value.trim();
    const description = document.getElementById('roleDescription').value.trim();
    
    if (!roleName || !displayName) {
        showAlert('角色名称和显示名称不能为空', 'warning');
        return;
    }
    
    if (!/^[a-zA-Z0-9_-]+$/.test(roleName)) {
        showAlert('角色名称只能包含字母、数字、下划线和连字符', 'warning');
        return;
    }
    
    // 收集权限配置
    const permissions = {};
    const permissionTypes = ['browse', 'upload', 'download', 'delete', 'createFolder', 'rename', 'modify', 'archive', 'archiveTarget'];
    
    permissionTypes.forEach(permission => {
        const inputs = document.querySelectorAll(`#${permission}Paths input[type="text"]`);
        permissions[permission] = Array.from(inputs)
            .map(input => input.value.trim())
            .filter(value => value);
    });
    
    try {
        const response = await fetch('/api/roles', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                roleName,
                displayName,
                description,
                permissions
            })
        });
        
        const result = await response.json();
        
        if (result.success) {
            showAlert('角色创建成功', 'success');
            bootstrap.Modal.getInstance(document.getElementById('addRoleModal')).hide();
            document.getElementById('addRoleForm').reset();
            loadRoles();
        } else {
            showAlert('角色创建失败: ' + result.message, 'danger');
        }
    } catch (error) {
        console.error('创建角色失败:', error);
        showAlert('创建角色失败: ' + error.message, 'danger');
    }
}

/**
 * 查看角色详情
 */
async function viewRoleDetails(roleKey) {
    try {
        const response = await fetch(`/api/roles/${roleKey}`);
        const result = await response.json();
        
        if (result.success) {
            const role = result.data;
            
            let detailsHtml = `
                <div class="row">
                    <div class="col-md-6">
                        <p><strong>角色名称:</strong> ${role.role}</p>
                        <p><strong>显示名称:</strong> ${role.name}</p>
                        <p><strong>角色ID:</strong> ${role.roleid}</p>
                    </div>
                    <div class="col-md-6">
                        <p><strong>创建时间:</strong> ${new Date(role.createdAt).toLocaleString()}</p>
                        <p><strong>更新时间:</strong> ${new Date(role.updatedAt).toLocaleString()}</p>
                    </div>
                </div>
                <p><strong>描述:</strong> ${role.description || '无'}</p>
                <h6>权限配置:</h6>
            `;
            
            Object.entries(role.permissions).forEach(([permission, paths]) => {
                detailsHtml += `
                    <div class="mb-3">
                        <strong>${getPermissionDisplayName(permission)}:</strong>
                        ${paths.length > 0 ? 
                            paths.map(path => `<span class="permission-path">${path}</span>`).join('') : 
                            '<span class="text-muted">无权限</span>'
                        }
                    </div>
                `;
            });
            
            showModal('角色详情', detailsHtml);
        } else {
            showAlert('获取角色详情失败: ' + result.message, 'danger');
        }
    } catch (error) {
        console.error('获取角色详情失败:', error);
        showAlert('获取角色详情失败: ' + error.message, 'danger');
    }
}

/**
 * 编辑角色 - 填充基本信息和权限配置
 */
function editRole(roleKey) {
    const role = roles[roleKey];
    if (!role) return;
    
    currentEditingRole = roleKey;
    
    document.getElementById('editRoleName').value = roleKey;
    document.getElementById('editRoleKey').value = roleKey;
    document.getElementById('editDisplayName').value = role.name;
    document.getElementById('editRoleDescription').value = role.description || '';
    
    // 填充权限配置
    populateEditPermissions(role.permissions || {});
    
    bootstrap.Modal.getOrCreateInstance(document.getElementById('editRoleModal')).show();
}

/**
 * 更新角色 - 提交基本信息和完整权限配置
 */
async function updateRole() {
    const roleName = document.getElementById('editRoleName').value;
    const displayName = document.getElementById('editDisplayName').value.trim();
    const description = document.getElementById('editRoleDescription').value.trim();
    
    if (!displayName) {
        showAlert('显示名称不能为空', 'warning');
        return;
    }
    
    // 收集权限配置
    const permissions = {};
    const permissionTypes = ['browse', 'upload', 'download', 'delete', 'createFolder', 'rename', 'modify', 'archive', 'archiveTarget'];
    
    permissionTypes.forEach(permission => {
        const container = document.getElementById(`edit_${permission}Paths`);
        if (container) {
            const inputs = container.querySelectorAll('input[type="text"]');
            permissions[permission] = Array.from(inputs)
                .map(input => input.value.trim())
                .filter(value => value);
        } else {
            permissions[permission] = [];
        }
    });
    
    try {
        const response = await fetch(`/api/roles/${roleName}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                displayName,
                description,
                permissions
            })
        });
        
        const result = await response.json();
        
        if (result.success) {
            showAlert('角色更新成功', 'success');
            bootstrap.Modal.getInstance(document.getElementById('editRoleModal')).hide();
            loadRoles();
        } else {
            showAlert('角色更新失败: ' + result.message, 'danger');
        }
    } catch (error) {
        console.error('更新角色失败:', error);
        showAlert('更新角色失败: ' + error.message, 'danger');
    }
}

/**
 * 删除角色
 */
async function deleteRole(roleKey) {
    const role = roles[roleKey];
    if (!role) return;
    
    if (!confirm(`确定要删除角色 "${role.name}" 吗？此操作不可恢复。`)) {
        return;
    }
    
    try {
        const response = await fetch(`/api/roles/${roleKey}`, {
            method: 'DELETE'
        });
        
        const result = await response.json();
        
        if (result.success) {
            showAlert('角色删除成功', 'success');
            loadRoles();
        } else {
            showAlert('角色删除失败: ' + result.message, 'danger');
        }
    } catch (error) {
        console.error('删除角色失败:', error);
        showAlert('删除角色失败: ' + error.message, 'danger');
    }
}

/**
 * 复制角色
 */
async function copyRole(roleKey) {
    const role = roles[roleKey];
    if (!role) return;
    
    const newRoleName = prompt('请输入新角色名称:', roleKey + '_copy');
    if (!newRoleName) return;
    
    const displayName = prompt('请输入显示名称:', role.name + ' 副本');
    if (!displayName) return;
    
    try {
        const response = await fetch(`/api/roles/${roleKey}/copy`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                newRoleName,
                displayName
            })
        });
        
        const result = await response.json();
        
        if (result.success) {
            showAlert('角色复制成功', 'success');
            loadRoles();
        } else {
            showAlert('角色复制失败: ' + result.message, 'danger');
        }
    } catch (error) {
        console.error('复制角色失败:', error);
        showAlert('复制角色失败: ' + error.message, 'danger');
    }
}

/**
 * 填充编辑模态框中的权限配置
 * @param {Object} permissions - 权限配置对象
 */
function populateEditPermissions(permissions) {
    const container = document.getElementById('editPermissionsContainer');
    const permissionTypes = [
        { key: 'browse', name: '浏览权限', icon: 'bi-eye' },
        { key: 'upload', name: '上传权限', icon: 'bi-upload' },
        { key: 'download', name: '下载权限', icon: 'bi-download' },
        { key: 'delete', name: '删除权限', icon: 'bi-trash' },
        { key: 'createFolder', name: '创建文件夹权限', icon: 'bi-folder-plus' },
        { key: 'rename', name: '重命名权限', icon: 'bi-pencil-square' },
        { key: 'modify', name: '修改权限', icon: 'bi-pencil' },
        { key: 'archive', name: '归档权限', icon: 'bi-archive' },
        { key: 'archiveTarget', name: '归档目标权限', icon: 'bi-box-arrow-in-right' }
    ];
    
    let html = '';
    permissionTypes.forEach((pt, index) => {
        if (index % 2 === 0) html += '<div class="row">';
        
        const paths = permissions[pt.key] || [];
        html += `
            <div class="col-md-6">
                <div class="edit-perm-section">
                    <label class="form-label">
                        <i class="bi ${pt.icon}"></i> ${pt.name}
                        <span class="badge bg-secondary path-count-badge edit-path-count" data-permission="${pt.key}">${paths.length}</span>
                    </label>
                    <div id="edit_${pt.key}Paths" class="permission-paths">
                        ${paths.map(p => `
                            <div class="input-group">
                                <input type="text" class="form-control form-control-sm" value="${escapeHtml(p)}">
                                <button type="button" class="btn btn-outline-danger btn-sm" onclick="removeEditPermissionPath(this)">
                                    <i class="bi bi-x-lg"></i>
                                </button>
                            </div>
                        `).join('')}
                    </div>
                    <button type="button" class="btn btn-sm btn-outline-primary mt-1" onclick="addEditPermissionInput('${pt.key}')">
                        <i class="bi bi-plus"></i> 添加路径
                    </button>
                </div>
            </div>
        `;
        
        if (index % 2 === 1 || index === permissionTypes.length - 1) html += '</div>';
    });
    
    container.innerHTML = html;
}

/**
 * 在编辑模态框中添加权限路径输入框
 * @param {string} permission - 权限类型
 */
function addEditPermissionInput(permission) {
    const container = document.getElementById(`edit_${permission}Paths`);
    const inputGroup = document.createElement('div');
    inputGroup.className = 'input-group';
    inputGroup.innerHTML = `
        <input type="text" class="form-control form-control-sm" placeholder="路径，如 /mnt/usb-archive/Public">
        <button type="button" class="btn btn-outline-danger btn-sm" onclick="removeEditPermissionPath(this)">
            <i class="bi bi-x-lg"></i>
        </button>
    `;
    container.appendChild(inputGroup);
    inputGroup.querySelector('input').focus();
    updateEditPathCount(permission);
}

/**
 * 移除编辑模态框中的权限路径
 * @param {HTMLElement} btn - 被点击的删除按钮
 */
function removeEditPermissionPath(btn) {
    const container = btn.closest('.permission-paths');
    btn.closest('.input-group').remove();
    const permissionKey = container.id.replace('edit_', '').replace('Paths', '');
    updateEditPathCount(permissionKey);
}

/**
 * 更新编辑模态框中权限路径的计数徽章
 * @param {string} permission - 权限类型
 */
function updateEditPathCount(permission) {
    const container = document.getElementById(`edit_${permission}Paths`);
    const badge = document.querySelector(`.edit-path-count[data-permission="${permission}"]`);
    if (container && badge) {
        const count = container.querySelectorAll('input[type="text"]').length;
        badge.textContent = count;
    }
}

/**
 * HTML转义工具函数
 * @param {string} text - 需要转义的文本
 * @returns {string} 转义后的安全HTML字符串
 */
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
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
    const alertHtml = `
        <div class="alert alert-${type} alert-dismissible fade show" role="alert">
            ${message}
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        </div>
    `;

    // 在页面顶部显示提示
    const container = document.querySelector('main');
    container.insertAdjacentHTML('afterbegin', alertHtml);

    // 自动隐藏提示
    setTimeout(() => {
        const alert = container.querySelector('.alert');
        if (alert) {
            const bsAlert = new bootstrap.Alert(alert);
            bsAlert.close();
        }
    }, 5000);
}

/**
 * 更新分页控件
 */
function updatePaginationControls() {
    const paginationContainer = document.getElementById('rolePagination');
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
        第 ${pagination.page} / ${pagination.totalPages} 页，共 ${pagination.total} 个角色
    </div>`;

    paginationContainer.innerHTML = html;

    // 绑定分页点击事件
    document.querySelectorAll('#rolePagination .page-link:not(.disabled)').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const page = parseInt(e.currentTarget.dataset.page);
            if (page && page !== pagination.page) {
                pagination.page = page;
                loadRoles(page);
            }
        });
    });
}
