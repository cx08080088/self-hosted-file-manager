/**
 * Directory Management Frontend Logic
 */

let currentDirectories = {};
let editModal;

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', function() {
    const modalElement = document.getElementById('editModal');
    if (modalElement) {
        editModal = new bootstrap.Modal(modalElement);
    }
    refreshDirectories();
    loadStats();
    
    // Bind form submission if needed
    const addForm = document.getElementById('add-directory-form');
    if (addForm) {
        addForm.addEventListener('submit', function(e) {
            e.preventDefault();
            addDirectory();
        });
    }
});

// Show different content sections
function showSection(section) {
    document.querySelectorAll('.content-section').forEach(el => {
        el.style.display = 'none';
    });
    
    const target = document.getElementById(`${section}-section`);
    if (target) {
        target.style.display = 'block';
    }
}

// Refresh directory list
async function refreshDirectories() {
    const container = document.getElementById('directory-list-container');
    container.classList.add('loading');
    
    try {
        const response = await fetch('/directories/config', { credentials: 'include' });
        const data = await response.json();
        
        // 提取 directoryMappings（真正的目录配置）
        const directoryMappings = data.directoryMappings || data;
        currentDirectories = directoryMappings;
        displayDirectories(directoryMappings);
        updateQuickStats(directoryMappings);
        
    } catch (error) {
        console.error('加载目录配置失败:', error);
        if (typeof showToast === 'function') {
            showToast('加载目录配置失败', 'danger');
        }
    } finally {
        container.classList.remove('loading');
    }
}

// Display directory list
function displayDirectories(directories) {
    const container = document.getElementById('directory-list-container');
    // 过滤掉非目录对象（确保每个项目都有path属性）
    const dirList = {};
    Object.entries(directories).forEach(([key, value]) => {
        if (value && typeof value === 'object' && (value.path || key !== 'settings')) {
            dirList[key] = value;
        }
    });
    const keys = Object.keys(dirList);
    
    if (keys.length === 0) {
        container.innerHTML = `
            <div class="text-center p-5 text-muted">
                <i class="bi bi-folder-x display-1 mb-3"></i>
                <p>暂无目录配置，请点击左侧"添加新配置"开始</p>
            </div>
        `;
        return;
    }
    
    let html = '<div class="table-responsive"><table class="table table-hover align-middle mb-0">';
    html += `
        <thead class="bg-light">
            <tr>
                <th class="ps-4">图标</th>
                <th>标识 (Key)</th>
                <th>显示名称</th>
                <th>物理路径</th>
                <th>类型</th>
                <th class="text-end pe-4">操作</th>
            </tr>
        </thead>
        <tbody>
    `;
    
    keys.forEach(key => {
        const dir = dirList[key];
        if (!dir) return; // 跳过无效项
        
        const iconColor = dir.color || 'inherit';
        const icon = dir.icon || '📁';
        const displayName = dir.displayName || key;
        const path = dir.path || '（未配置）';
        const type = dir.type || 'custom';
        
        html += `
            <tr>
                <td class="ps-4"><span class="fs-4" style="color: ${iconColor}">${icon}</span></td>
                <td><code>${key}</code></td>
                <td><strong>${displayName}</strong></td>
                <td><small class="text-muted" title="${path}">${path}</small></td>
                <td><span class="badge bg-light text-dark border">${type}</span></td>
                <td class="text-end pe-4">
                    <div class="btn-group">
                        <button class="btn btn-sm btn-outline-primary" onclick="editDirectory('${key}')" title="编辑">
                            <i class="bi bi-pencil"></i>
                        </button>
                        ${key === 'root' ? '' : `
                            <button class="btn btn-sm btn-outline-danger" onclick="deleteDirectory('${key}')" title="删除">
                                <i class="bi bi-trash"></i>
                            </button>
                        `}
                    </div>
                </td>
            </tr>
        `;
    });
    
    html += '</tbody></table></div>';
    container.innerHTML = html;
}

// Update quick stats in sidebar
function updateQuickStats(directories) {
    // 过滤掉非目录对象
    const dirList = {};
    Object.entries(directories).forEach(([key, value]) => {
        if (value && typeof value === 'object' && (value.path || key !== 'settings')) {
            dirList[key] = value;
        }
    });
    const keys = Object.keys(dirList);
    
    const totalDirsElement = document.getElementById('totalDirs');
    const existingDirsElement = document.getElementById('existingDirs');
    
    if (totalDirsElement) {
        totalDirsElement.textContent = keys.length;
    }
    
    if (existingDirsElement) {
        existingDirsElement.textContent = keys.length;
    }
}

// Load storage stats
async function loadStats() {
    const container = document.getElementById('stats-container');
    
    try {
        const response = await fetch('/directories/stats', { credentials: 'include' });
        const data = await response.json();
        
        displayStats(data);
        
    } catch (error) {
        console.error('获取统计信息失败:', error);
        container.innerHTML = '<div class="alert alert-danger">获取统计信息失败</div>';
    }
}

// Display stats data
function displayStats(stats) {
    const container = document.getElementById('stats-container');
    
    // 处理对象结构 - 提取 directoryDetails 数组
    const statsArray = stats.directoryDetails || (Array.isArray(stats) ? stats : []);
    
    if (!statsArray || statsArray.length === 0) {
        container.innerHTML = '<p class="text-center text-muted">暂无统计数据</p>';
        return;
    }
    
    let html = '<div class="row row-cols-1 row-cols-md-2 g-4">';
    
    statsArray.forEach(item => {
        const usagePercent = item.size > 0 ? ((item.size / (item.size + 1048576)) * 100).toFixed(1) : 0;
        const progressBarClass = usagePercent > 90 ? 'bg-danger' : (usagePercent > 70 ? 'bg-warning' : 'bg-success');
        
        html += `
            <div class="col">
                <div class="card h-100 border shadow-sm">
                    <div class="card-body">
                        <h6 class="card-title fw-bold d-flex justify-content-between">
                            <span>${item.displayName || item.key}</span>
                            <small class="text-muted">${item.key}</small>
                        </h6>
                        <p class="card-text small text-muted mb-2">${item.path}</p>
                        
                        <div class="progress mb-2" style="height: 10px;">
                            <div class="progress-bar ${progressBarClass}" role="progressbar" 
                                style="width: ${usagePercent}%" aria-valuenow="${usagePercent}" 
                                aria-valuemin="0" aria-valuemax="100"></div>
                        </div>
                        
                        <div class="d-flex justify-content-between small">
                            <span>已用: ${formatSize(item.size)}</span>
                            <span>文件: ${item.fileCount || 0}, 目录: ${item.folderCount || 0}</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
    });
    
    html += '</div>';
    container.innerHTML = html;
}

// Format byte size
function formatSize(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// Add directory
async function addDirectory() {
    const key = document.getElementById('dir-key').value.trim();
    if (!key) return;
    
    const formData = {
        path: document.getElementById('dir-path').value.trim(),
        displayName: document.getElementById('dir-displayName').value.trim(),
        icon: document.getElementById('dir-icon').value.trim(),
        color: document.getElementById('dir-color').value,
        type: document.getElementById('dir-type').value,
        description: document.getElementById('dir-description').value.trim()
    };
    
    try {
        const response = await fetch(`/directories/config/${key}`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(formData)
        });
        
        const result = await response.json();
        
        if (response.ok) {
            if (typeof showToast === 'function') showToast('目录添加成功', 'success');
            clearAddForm();
            showSection('directories');
            refreshDirectories();
        } else {
            if (typeof showToast === 'function') showToast('添加失败: ' + result.error, 'danger');
        }
    } catch (error) {
        console.error('添加目录失败:', error);
        if (typeof showToast === 'function') showToast('添加失败: ' + error.message, 'danger');
    }
}

// Clear add form
function clearAddForm() {
    const form = document.getElementById('add-directory-form');
    if (form) {
        form.reset();
        document.getElementById('dir-icon').value = '📁';
        document.getElementById('dir-color').value = '#6c757d';
    }
}

// Edit directory
function editDirectory(key) {
    const dir = currentDirectories[key];
    if (!dir) return;
    
    document.getElementById('edit-key').value = key;
    document.getElementById('edit-path').value = dir.path;
    document.getElementById('edit-displayName').value = dir.displayName || '';
    document.getElementById('edit-icon').value = dir.icon || '📁';
    document.getElementById('edit-color').value = dir.color || '#6c757d';
    document.getElementById('edit-type').value = dir.type || 'custom';
    document.getElementById('edit-description').value = dir.description || '';
    
    if (editModal) editModal.show();
}

// Save directory changes
async function saveDirectoryChanges() {
    const key = document.getElementById('edit-key').value;
    const formData = {
        path: document.getElementById('edit-path').value,
        displayName: document.getElementById('edit-displayName').value,
        icon: document.getElementById('edit-icon').value,
        color: document.getElementById('edit-color').value,
        type: document.getElementById('edit-type').value,
        description: document.getElementById('edit-description').value
    };
    
    try {
        const response = await fetch(`/directories/config/${key}`, {
            method: 'PUT',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(formData)
        });
        
        const result = await response.json();
        
        if (response.ok) {
            if (typeof showToast === 'function') showToast('目录配置更新成功', 'success');
            if (editModal) editModal.hide();
            refreshDirectories();
        } else {
            if (typeof showToast === 'function') showToast('更新失败: ' + result.error, 'danger');
        }
        
    } catch (error) {
        console.error('更新目录配置失败:', error);
        if (typeof showToast === 'function') showToast('更新失败: ' + error.message, 'danger');
    }
}

// Delete directory
async function deleteDirectory(key) {
    if (!confirm('确定要删除这个目录配置吗？此操作不可撤销。')) {
        return;
    }
    
    try {
        const response = await fetch(`/directories/config/${key}`, {
            method: 'DELETE',
            credentials: 'include'
        });
        
        const result = await response.json();
        
        if (response.ok) {
            if (typeof showToast === 'function') showToast('目录配置删除成功', 'success');
            refreshDirectories();
        } else {
            if (typeof showToast === 'function') showToast('删除失败: ' + result.error, 'danger');
        }
        
    } catch (error) {
        console.error('删除目录配置失败:', error);
        if (typeof showToast === 'function') showToast('删除失败: ' + error.message, 'danger');
    }
}

// Reload config
async function reloadConfig() {
    try {
        const response = await fetch('/directories/reload', {
            method: 'POST',
            credentials: 'include'
        });
        
        const result = await response.json();
        
        if (response.ok) {
            if (typeof showToast === 'function') showToast('配置重载成功', 'success');
            refreshDirectories();
        } else {
            if (typeof showToast === 'function') showToast('重载失败: ' + result.error, 'danger');
        }
        
    } catch (error) {
        console.error('重载配置失败:', error);
        if (typeof showToast === 'function') showToast('重载失败: ' + error.message, 'danger');
    }
}
