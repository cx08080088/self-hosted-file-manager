/**
 * 管理员控制台前端逻辑
 * 实现实时监控所有用户操作
 */

// 全局变量
let eventSource = null;
let operations = [];
let isPaused = false;
let filters = {
    operationType: '',
    username: '',
    status: '',
    path: '',
    startTime: '',
    endTime: '',
    search: ''
};
let allUsers = new Set();
let debounceTimer = null;
let searchDebounceTimer = null;

// 图表实例
let trendChart = null;
let typeChart = null;

// 当前图表时间范围
let currentTrendRange = 'hour';

// 图表自动刷新定时器
let chartRefreshTimer = null;
const CHART_REFRESH_INTERVAL = 60000; // 1分钟刷新一次

// 分页相关变量
let currentPage = 1;
let pageSize = 50;
let totalPages = 0;
let totalRecords = 0;
let isLoadingMore = false;
let useApiFilter = false; // 是否使用 API 筛选

// 操作类型配置
const operationTypeConfig = {
    upload: { label: '上传', icon: 'bi-upload', color: '#4CAF50' },
    download: { label: '下载', icon: 'bi-download', color: '#2196F3' },
    copy: { label: '复制', icon: 'bi-files', color: '#009688' },
    move: { label: '移动', icon: 'bi-arrow-right', color: '#FF9800' },
    delete: { label: '删除', icon: 'bi-trash', color: '#f44336' },
    rename: { label: '重命名', icon: 'bi-pencil', color: '#9C27B0' },
    create_directory: { label: '创建文件夹', icon: 'bi-folder-plus', color: '#00BCD4' },
    archive: { label: '归档', icon: 'bi-archive', color: '#795548' },
    extract: { label: '解压', icon: 'bi-archive-fill', color: '#607D8B' }
};

// 页面初始化
document.addEventListener('DOMContentLoaded', function() {
    loadInitialStats();
    loadUsers();
    connectSSE();
    setupAutoScroll();
    initializeCharts();
    loadChartData();
    startChartAutoRefresh();
});

// 页面卸载时清理定时器
window.addEventListener('beforeunload', function() {
    if (chartRefreshTimer) {
        clearInterval(chartRefreshTimer);
    }
});

/**
 * 连接 SSE (Server-Sent Events)
 */
function connectSSE() {
    // 如果已连接，先关闭旧连接
    if (eventSource) {
        eventSource.close();
    }

    const url = `/admin/console/stream`;

    eventSource = new EventSource(url);

    // 连接打开
    eventSource.onopen = () => {
        updateConnectionStatus(true);
    };

    // 接收初始数据
    eventSource.addEventListener('initial', (event) => {
        const data = JSON.parse(event.data);
        operations = data.operations;
        operations.forEach(op => allUsers.add(op.username));
        renderOperations();
        updateStats();
        updateUserFilter();
    });

    // 接收错误提示（如数据库未连接）
    eventSource.addEventListener('error', (event) => {
        try {
            const data = JSON.parse(event.data);
            if (data.type === 'error') {
                const container = document.getElementById('operationsList');
                container.innerHTML = `
                    <div class="text-center text-muted py-5">
                        <i class="bi bi-database-x" style="font-size: 3rem; opacity: 0.5;"></i>
                        <div class="mt-3">${data.message || '服务暂时不可用'}</div>
                        <div class="small text-muted mt-2">请检查数据库服务状态后刷新页面</div>
                    </div>
                `;
                updateConnectionStatus(false);
            }
        } catch (e) {
            console.error('[SSE] 解析错误事件失败:', e);
        }
    });

    // 接收新操作
    eventSource.addEventListener('operations', (event) => {
        if (isPaused) return;

        const data = JSON.parse(event.data);
        
        data.operations.forEach(op => {
            allUsers.add(op.username);
            operations.unshift(op);
            
            // 实时更新图表
            realtimeUpdateChart(op);
            
            // 保持内存中最多 1000 条记录
            if (operations.length > 1000) {
                operations.pop();
            }
        });

        renderNewOperations(data.operations);
        updateStats();
        updateUserFilter();
    });

    // 连接错误
    eventSource.onerror = (error) => {
        console.error('[SSE] 连接错误:', error);
        updateConnectionStatus(false);
        
        // 5秒后尝试重连
        setTimeout(() => {
            if (eventSource.readyState === EventSource.CLOSED) {
                connectSSE();
            }
        }, 5000);
    };
}

/**
 * 更新连接状态显示
 */
function updateConnectionStatus(connected) {
    const statusEl = document.getElementById('connectionStatus');
    if (connected) {
        statusEl.className = 'connection-status connected';
        statusEl.innerHTML = '<span class="status-indicator status-success"></span> 已连接';
    } else {
        statusEl.className = 'connection-status disconnected';
        statusEl.innerHTML = '<span class="status-indicator status-failed"></span> 已断开';
    }
}

/**
 * 加载初始统计数据
 */
async function loadInitialStats() {
    try {
        const response = await fetch('/admin/console/stats?minutes=60');
        const result = await response.json();
        
        if (result.success) {
            updateStatsDisplay(result.data);
        }
    } catch (error) {
        console.error('加载统计数据失败:', error);
    }
}

/**
 * 加载用户列表
 */
async function loadUsers() {
    try {
        const response = await fetch('/admin/console/users');
        const result = await response.json();
        
        if (result.success) {
            updateUserFilter(result.data);
        }
    } catch (error) {
        console.error('加载用户列表失败:', error);
    }
}

/**
 * 更新用户筛选下拉框
 */
function updateUserFilter(users) {
    const select = document.getElementById('filterUsername');
    const currentValue = select.value;
    
    select.innerHTML = '<option value="">所有用户</option>';
    
    if (users) {
        users.forEach(user => {
            const option = document.createElement('option');
            option.value = user._id;
            option.textContent = user._id;
            select.appendChild(option);
        });
    } else {
        allUsers.forEach(username => {
            const option = document.createElement('option');
            option.value = username;
            option.textContent = username;
            select.appendChild(option);
        });
    }
    
    // 恢复之前的选择
    select.value = currentValue;
}

/**
 * 渲染所有操作记录
 */
function renderOperations() {
    const container = document.getElementById('operationsList');
    const filteredOperations = applyFilters();
    
    if (filteredOperations.length === 0) {
        container.innerHTML = `
            <div class="text-center text-muted py-5">
                <i class="bi bi-inbox" style="font-size: 3rem; opacity: 0.5;"></i>
                <div class="mt-3">暂无操作记录</div>
            </div>
        `;
        return;
    }

    container.innerHTML = '';
    const fragment = document.createDocumentFragment();

    filteredOperations.slice(0, 100).forEach(op => {
        fragment.appendChild(createOperationCard(op));
    });

    container.appendChild(fragment);
}

/**
 * 渲染新操作（带动画）
 */
function renderNewOperations(newOps) {
    const container = document.getElementById('operationsList');
    
    // 如果是第一条数据，清空加载提示
    if (operations.length === newOps.length) {
        container.innerHTML = '';
    }

    newOps.reverse().forEach(op => {
        const card = createOperationCard(op);
        card.classList.add('new');
        container.insertBefore(card, container.firstChild);
    });

    // 限制显示的记录数量
    const cards = container.querySelectorAll('.operation-card');
    if (cards.length > 100) {
        for (let i = 100; i < cards.length; i++) {
            cards[i].remove();
        }
    }
}

/**
 * 创建操作卡片元素
 */
function createOperationCard(op) {
    const card = document.createElement('div');
    const config = operationTypeConfig[op.operationType] || { label: op.operationType, icon: 'bi-activity', color: '#666' };
    const status = getOperationStatus(op);
    
    card.className = `operation-card ${op.operationType} ${status.class}`;
    card.dataset.id = op._id;
    card.onclick = () => showOperationDetails(op._id);
    
    card.innerHTML = `
        <div class="d-flex justify-content-between align-items-start">
            <div class="flex-grow-1">
                <div class="d-flex align-items-center gap-2 mb-1">
                    <i class="bi ${config.icon}" style="color: ${config.color};"></i>
                    <strong>${config.label}</strong>
                    <span class="badge operation-badge bg-${status.color}">${status.text}</span>
                </div>
                <div class="text-muted small mb-1">
                    <i class="bi bi-person"></i> ${op.username}
                    <span class="mx-2">|</span>
                    <i class="bi bi-clock"></i> ${formatTimestamp(op.startTime)}
                </div>
                ${op.operationDescription ? `<div class="text-muted small">${op.operationDescription}</div>` : ''}
                ${op.sourcePath ? `<div class="text-muted small">源: ${op.sourcePath}</div>` : ''}
                ${op.targetPath ? `<div class="text-muted small">目标: ${op.targetPath}</div>` : ''}
                ${op.itemCount > 0 ? `<div class="text-muted small">项目数: ${op.itemCount} (${op.successCount}/${op.failedCount})</div>` : ''}
            </div>
            <div class="text-end small text-muted timestamp">
                ${formatDuration(op.duration)}
            </div>
        </div>
    `;
    
    return card;
}

/**
 * 获取操作状态
 */
function getOperationStatus(op) {
    if (op.failedCount === 0) {
        return { text: '成功', color: 'success', class: '' };
    } else if (op.successCount === 0) {
        return { text: '失败', color: 'danger', class: 'failed' };
    } else {
        return { text: '部分成功', color: 'warning', class: 'partial' };
    }
}

/**
 * 格式化时间戳
 */
function formatTimestamp(date) {
    if (!date) return '-';
    const d = new Date(date);
    const now = new Date();
    const diff = now - d;
    
    // 1分钟内显示相对时间
    if (diff < 60000) {
        return `${Math.floor(diff / 1000)}秒前`;
    }
    
    // 1小时内显示相对时间
    if (diff < 3600000) {
        return `${Math.floor(diff / 60000)}分钟前`;
    }
    
    // 当天显示时间
    if (d.toDateString() === now.toDateString()) {
        return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    }
    
    // 其他情况显示完整日期时间
    return d.toLocaleString('zh-CN');
}

/**
 * 格式化持续时间
 */
function formatDuration(ms) {
    if (!ms) return '-';
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    if (ms < 3600000) return `${(ms / 60000).toFixed(1)}min`;
    return `${(ms / 3600000).toFixed(2)}h`;
}

/**
 * 应用筛选条件
 */
function applyFilters() {
    // 获取当前筛选值
    filters.operationType = document.getElementById('filterOperationType').value;
    filters.username = document.getElementById('filterUsername').value;
    filters.status = document.getElementById('filterStatus').value;
    filters.path = document.getElementById('filterPath').value.toLowerCase();

    return operations.filter(op => {
        if (filters.operationType && op.operationType !== filters.operationType) return false;
        if (filters.username && op.username !== filters.username) return false;
        if (filters.status) {
            const status = getOperationStatus(op);
            if (filters.status === 'success' && status.text !== '成功') return false;
            if (filters.status === 'failed' && status.text !== '失败') return false;
            if (filters.status === 'partial' && status.text !== '部分成功') return false;
        }
        if (filters.path) {
            const fullPath = (op.sourcePath || '') + (op.targetPath || '') + (op.operationDescription || '');
            if (!fullPath.toLowerCase().includes(filters.path)) return false;
        }
        return true;
    });
}

/**
 * 应用筛选并重新渲染
 */
function applyFiltersAndRender() {
    renderOperations();
}

/**
 * 重置筛选条件
 */
function resetFilters() {
    document.getElementById('filterOperationType').value = '';
    document.getElementById('filterUsername').value = '';
    document.getElementById('filterStatus').value = '';
    document.getElementById('filterPath').value = '';
    document.getElementById('filterStartTime').value = '';
    
    filters = {
        operationType: '',
        username: '',
        status: '',
        path: '',
        startTime: ''
    };
    
    renderOperations();
}

/**
 * 更新统计显示
 */
function updateStatsDisplay(stats) {
    const total = stats.total || 0;
    const failed = stats.byStatus?.failed || 0;
    const success = stats.byStatus?.success || 0;
    const successRate = total > 0 ? Math.round((success / total) * 100) : 0;
    const activeUsers = Object.keys(stats.byUser || {}).length;

    document.getElementById('totalOperations').textContent = total;
    document.getElementById('activeUsers').textContent = activeUsers;
    document.getElementById('successRate').textContent = successRate + '%';
    document.getElementById('failedOperations').textContent = failed;
}

/**
 * 更新统计（基于当前数据）
 */
function updateStats() {
    const total = operations.length;
    const success = operations.filter(op => op.failedCount === 0).length;
    const failed = operations.filter(op => op.successCount === 0).length;
    const partial = operations.filter(op => op.failedCount > 0 && op.successCount > 0).length;
    const successRate = total > 0 ? Math.round((success / total) * 100) : 0;
    const activeUsers = allUsers.size;

    document.getElementById('totalOperations').textContent = total;
    document.getElementById('activeUsers').textContent = activeUsers;
    document.getElementById('successRate').textContent = successRate + '%';
    document.getElementById('failedOperations').textContent = failed + partial;
}

/**
 * 显示操作详情
 */
function showOperationDetails(operationId) {
    const op = operations.find(o => o._id == operationId);
    if (!op) {
        // 如果内存中没有，从服务器获取
        fetch(`/admin/console/operations/${operationId}`)
            .then(response => response.json())
            .then(result => {
                if (result.success) {
                    showOperationModal(result.data);
                }
            });
        return;
    }
    
    showOperationModal(op);
}

/**
 * 显示操作详情模态框
 */
function showOperationModal(op) {
    const modal = document.getElementById('operationModal');
    const details = document.getElementById('operationDetails');
    const config = operationTypeConfig[op.operationType] || { label: op.operationType, icon: 'bi-activity', color: '#666' };
    const status = getOperationStatus(op);
    
    let itemsHtml = '';
    if (op.items && op.items.length > 0) {
        itemsHtml = `
            <div class="mt-3">
                <h6>操作项目</h6>
                <div class="item-list table-responsive">
                    <table class="table table-sm table-striped">
                        <thead>
                            <tr>
                                <th>名称</th>
                                <th>类型</th>
                                <th>路径</th>
                                <th>状态</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${op.items.map(item => `
                                <tr>
                                    <td>${item.name}</td>
                                    <td><span class="badge bg-secondary">${item.type}</span></td>
                                    <td><small>${item.path || '-'}</small></td>
                                    <td>
                                        <span class="badge ${item.status === 'success' ? 'bg-success' : item.status === 'failed' ? 'bg-danger' : 'bg-warning'}">
                                            ${item.status}
                                        </span>
                                        ${item.error ? `<br><small class="text-danger">${item.error}</small>` : ''}
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }
    
    details.innerHTML = `
        <div class="row">
            <div class="col-md-6">
                <table class="table table-sm">
                    <tr>
                        <th>操作类型</th>
                        <td><i class="bi ${config.icon}" style="color: ${config.color};"></i> ${config.label}</td>
                    </tr>
                    <tr>
                        <th>用户</th>
                        <td>${op.username}</td>
                    </tr>
                    <tr>
                        <th>状态</th>
                        <td><span class="badge bg-${status.color}">${status.text}</span></td>
                    </tr>
                    <tr>
                        <th>开始时间</th>
                        <td>${new Date(op.startTime).toLocaleString('zh-CN')}</td>
                    </tr>
                    ${op.endTime ? `<tr><th>结束时间</th><td>${new Date(op.endTime).toLocaleString('zh-CN')}</td></tr>` : ''}
                    <tr>
                        <th>持续时间</th>
                        <td>${formatDuration(op.duration)}</td>
                    </tr>
                </table>
            </div>
            <div class="col-md-6">
                <table class="table table-sm">
                    ${op.sourcePath ? `<tr><th>源路径</th><td><small class="path-display">${op.sourcePath}</small></td></tr>` : ''}
                    ${op.targetPath ? `<tr><th>目标路径</th><td><small class="path-display">${op.targetPath}</small></td></tr>` : ''}
                    <tr>
                        <th>项目数量</th>
                        <td>${op.itemCount || 0}</td>
                    </tr>
                    <tr>
                        <th>成功</th>
                        <td><span class="badge bg-success">${op.successCount || 0}</span></td>
                    </tr>
                    <tr>
                        <th>失败</th>
                        <td><span class="badge bg-danger">${op.failedCount || 0}</span></td>
                    </tr>
                </table>
            </div>
        </div>
        ${itemsHtml}
        ${op.ipAddress ? `<div class="mt-3 small text-muted">IP: ${op.ipAddress} | User-Agent: ${op.userAgent || 'N/A'}</div>` : ''}
    `;
    
    const bsModal = new bootstrap.Modal(modal);
    bsModal.show();
}

/**
 * 暂停/恢复监控
 */
function pauseMonitoring() {
    isPaused = !isPaused;
    const btn = document.getElementById('pauseBtn');
    
    if (isPaused) {
        btn.innerHTML = '<i class="bi bi-play"></i> 恢复';
        btn.classList.remove('btn-outline-secondary');
        btn.classList.add('btn-outline-success');
        showToast('监控已暂停', 'info');
    } else {
        btn.innerHTML = '<i class="bi bi-pause"></i> 暂停';
        btn.classList.remove('btn-outline-success');
        btn.classList.add('btn-outline-secondary');
        showToast('监控已恢复', 'success');
    }
}

/**
 * 清空显示
 */
function clearDisplay() {
    if (confirm('确定要清空显示的操作记录吗？这只是清空显示，不会删除数据库中的记录。')) {
        const container = document.getElementById('operationsList');
        operations = [];
        container.innerHTML = `
            <div class="text-center text-muted py-5">
                <div class="spinner-border" role="status">
                    <span class="visually-hidden">加载中...</span>
                </div>
                <div class="mt-3">等待新数据...</div>
            </div>
        `;
        updateStats();
        showToast('显示已清空', 'info');
    }
}

/**
 * 导出日志
 */
function exportLogs() {
    const dataStr = JSON.stringify(operations, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `operations-${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('日志已导出', 'success');
}

/**
 * 设置自动滚动
 */
function setupAutoScroll() {
    const container = document.getElementById('operationsList');
    let autoScroll = true;

    container.addEventListener('scroll', () => {
        // 如果用户向上滚动，暂停自动滚动
        const threshold = 50;
        autoScroll = container.scrollHeight - container.scrollTop - container.clientHeight < threshold;
    });

    // 监听新操作，自动滚动到底部
    const originalRenderNewOperations = renderNewOperations;
    renderNewOperations = function(newOps) {
        originalRenderNewOperations.call(this, newOps);
        
        if (autoScroll && !isPaused) {
            container.scrollTop = 0; // 滚动到顶部（最新记录在顶部）
        }
    };
}

/**
 * 显示提示信息
 */
function showToast(message, type = 'info') {
    const toastId = 'toast-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
    const alertHtml = `
        <div class="alert alert-${type} alert-dismissible fade show position-fixed top-0 end-0 m-3" style="z-index: 9999;" role="alert" id="${toastId}">
            ${message}
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', alertHtml);

    setTimeout(() => {
        const alert = document.getElementById(toastId);
        if (alert) {
            const bsAlert = bootstrap.Alert.getOrCreateInstance(alert);
            bsAlert.close();
        }
    }, 3000);
}

// 页面卸载时关闭 SSE 连接
window.addEventListener('beforeunload', () => {
    if (eventSource) {
        eventSource.close();
    }
});

/**
 * 防抖函数
 */
function debounceFilter() {
    if (debounceTimer) {
        clearTimeout(debounceTimer);
    }
    debounceTimer = setTimeout(() => {
        applyFiltersAndRender();
    }, 300);
}

/**
 * 从 API 加载历史记录（分页）
 */
async function loadHistoryFromAPI(page = 1) {
    try {
        const params = new URLSearchParams({
            page: page,
            limit: pageSize
        });

        // 添加筛选参数
        if (filters.operationType) params.append('operationType', filters.operationType);
        if (filters.username) params.append('username', filters.username);
        if (filters.status) params.append('status', filters.status);
        if (filters.path) params.append('path', filters.path);
        if (filters.startTime) params.append('startDate', filters.startTime);
        if (filters.endTime) params.append('endDate', filters.endTime);

        const response = await fetch(`/admin/console/operations?${params.toString()}`);
        const result = await response.json();

        if (result.success) {
            const { operations: apiOps, pagination } = result.data;

            if (page === 1) {
                // 第一页时，替换当前数据
                operations = apiOps;
            } else {
                // 后续页时，追加数据
                operations = [...operations, ...apiOps];
            }

            currentPage = pagination.page;
            totalPages = pagination.totalPages;
            totalRecords = pagination.total;

            updateRecordCount();
            updatePagination();
            renderOperations();
        }
    } catch (error) {
        console.error('加载历史记录失败:', error);
        showToast('加载历史记录失败', 'danger');
    }
}

/**
 * 加载更多历史记录
 */
async function loadMoreHistory() {
    if (isLoadingMore || currentPage >= totalPages) {
        return;
    }

    isLoadingMore = true;
    const btn = document.getElementById('loadMoreBtn');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>加载中...';
    }

    try {
        const nextPage = currentPage + 1;
        const params = new URLSearchParams({
            page: nextPage,
            limit: pageSize
        });

        // 添加筛选参数
        if (filters.operationType) params.append('operationType', filters.operationType);
        if (filters.username) params.append('username', filters.username);
        if (filters.status) params.append('status', filters.status);
        if (filters.path) params.append('path', filters.path);
        if (filters.startTime) params.append('startDate', filters.startTime);
        if (filters.endTime) params.append('endDate', filters.endTime);

        const response = await fetch(`/admin/console/operations?${params.toString()}`);
        const result = await response.json();

        if (result.success) {
            const { operations: newOps, pagination } = result.data;
            operations = [...operations, ...newOps];
            currentPage = pagination.page;
            totalRecords = pagination.total;

            updateRecordCount();
            updatePagination();

            // 渲染新加载的记录
            const container = document.getElementById('operationsList');
            newOps.forEach(op => {
                const card = createOperationCard(op);
                container.appendChild(card);
            });

            // 隐藏加载按钮如果已经是最后一页
            if (currentPage >= totalPages) {
                btn.style.display = 'none';
            }
        }
    } catch (error) {
        console.error('加载更多记录失败:', error);
        showToast('加载失败，请重试', 'danger');
    } finally {
        isLoadingMore = false;
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="bi bi-chevron-down"></i> 加载更多历史记录';
        }
    }
}

/**
 * 应用筛选并使用 API 加载数据
 */
async function applyFiltersAndRender() {
    // 获取当前筛选值
    filters.operationType = document.getElementById('filterOperationType').value;
    filters.username = document.getElementById('filterUsername').value;
    filters.status = document.getElementById('filterStatus').value;
    filters.path = document.getElementById('filterPath').value.toLowerCase();
    filters.startTime = document.getElementById('filterStartTime').value;
    filters.endTime = document.getElementById('filterEndTime').value || '';

    // 如果有筛选条件，使用 API 筛选
    const hasFilter = filters.operationType || filters.username || filters.status ||
                       filters.path || filters.startTime || filters.endTime;

    if (hasFilter) {
        useApiFilter = true;
        document.getElementById('filterInfo').textContent = '从数据库查询';
        document.getElementById('loadMoreBtn').style.display = 'block';
        document.getElementById('paginationNav').style.display = 'block';

        currentPage = 1;
        await loadHistoryFromAPI(1);
    } else {
        // 无筛选条件，使用 SSE 内存数据
        useApiFilter = false;
        document.getElementById('filterInfo').textContent = '显示实时流数据';
        document.getElementById('loadMoreBtn').style.display = 'none';
        document.getElementById('paginationNav').style.display = 'none';
        renderOperations();
    }
}

/**
 * 更新记录数显示
 */
function updateRecordCount() {
    const countEl = document.getElementById('recordCount');
    if (countEl) {
        countEl.textContent = `已加载 ${operations.length} / ${totalRecords} 条记录`;
    }
}

/**
 * 更新分页导航
 */
function updatePagination() {
    const paginationList = document.getElementById('paginationList');
    const loadMoreBtn = document.getElementById('loadMoreBtn');
    const paginationNav = document.getElementById('paginationNav');

    if (!useApiFilter) {
        paginationNav.style.display = 'none';
        loadMoreBtn.style.display = 'none';
        return;
    }

    // 生成分页按钮
    let html = '';

    // 上一页
    html += `
        <li class="page-item ${currentPage === 1 ? 'disabled' : ''}">
            <a class="page-link" href="#" onclick="goToPage(${currentPage - 1}); return false;">&laquo;</a>
        </li>
    `;

    // 页码显示（最多显示 5 个页码）
    const startPage = Math.max(1, currentPage - 2);
    const endPage = Math.min(totalPages, startPage + 4);

    if (startPage > 1) {
        html += `<li class="page-item"><a class="page-link" href="#" onclick="goToPage(1); return false;">1</a></li>`;
        if (startPage > 2) {
            html += `<li class="page-item disabled"><span class="page-link">...</span></li>`;
        }
    }

    for (let i = startPage; i <= endPage; i++) {
        html += `
            <li class="page-item ${i === currentPage ? 'active' : ''}">
                <a class="page-link" href="#" onclick="goToPage(${i}); return false;">${i}</a>
            </li>
        `;
    }

    if (endPage < totalPages) {
        if (endPage < totalPages - 1) {
            html += `<li class="page-item disabled"><span class="page-link">...</span></li>`;
        }
        html += `<li class="page-item"><a class="page-link" href="#" onclick="goToPage(${totalPages}); return false;">${totalPages}</a></li>`;
    }

    // 下一页
    html += `
        <li class="page-item ${currentPage === totalPages ? 'disabled' : ''}">
            <a class="page-link" href="#" onclick="goToPage(${currentPage + 1}); return false;">&raquo;</a>
        </li>
    `;

    paginationList.innerHTML = html;
    paginationNav.style.display = 'block';

    // 加载更多按钮
    if (currentPage < totalPages) {
        loadMoreBtn.style.display = 'inline-block';
    } else {
        loadMoreBtn.style.display = 'none';
    }
}

/**
 * 跳转到指定页码
 */
function goToPage(page) {
    if (page < 1 || page > totalPages || page === currentPage) {
        return;
    }
    loadHistoryFromAPI(page);
}

/**
 * 重置筛选条件
 */
function resetFilters() {
    document.getElementById('filterOperationType').value = '';
    document.getElementById('filterUsername').value = '';
    document.getElementById('filterStatus').value = '';
    document.getElementById('filterPath').value = '';
    document.getElementById('filterStartTime').value = '';
    document.getElementById('filterEndTime').value = '';

    filters = {
        operationType: '',
        username: '',
        status: '',
        path: '',
        startTime: '',
        endTime: ''
    };

    useApiFilter = false;
    currentPage = 1;
    document.getElementById('filterInfo').textContent = '显示实时流数据';
    document.getElementById('loadMoreBtn').style.display = 'none';
    document.getElementById('paginationNav').style.display = 'none';

    renderOperations();
    showToast('筛选已重置', 'info');
}

/**
 * 修改 renderOperations 函数，根据模式选择渲染方式
 */
const originalRenderOperations = renderOperations;
renderOperations = function() {
    if (useApiFilter) {
        // API 筛选模式：渲染所有加载的数据
        const container = document.getElementById('operationsList');
        const filteredOperations = applyFiltersFromAPI();

        if (filteredOperations.length === 0) {
            container.innerHTML = `
                <div class="text-center text-muted py-5">
                    <i class="bi bi-inbox" style="font-size: 3rem; opacity: 0.5;"></i>
                    <div class="mt-3">没有找到符合条件的记录</div>
                </div>
            `;
            return;
        }

        container.innerHTML = '';
        const fragment = document.createDocumentFragment();
        filteredOperations.forEach(op => {
            fragment.appendChild(createOperationCard(op));
        });
        container.appendChild(fragment);

        updateRecordCount();
    } else {
        // SSE 实时模式：限制显示最新 100 条
        originalRenderOperations();
    }
};

/**
 * API 筛选模式下的过滤函数
 */
function applyFiltersFromAPI() {
    const filteredPath = document.getElementById('filterPath').value.toLowerCase();
    const filterUsername = document.getElementById('filterUsername').value;
    const filterStatus = document.getElementById('filterStatus').value;

    // 注意：这里 operations 已经是通过 API 加载并应用了服务端筛选的数据
    // 如果需要在前端进行额外的筛选（如路径），可以在这里添加
    if (filteredPath) {
        return operations.filter(op => {
            const fullPath = (op.sourcePath || '') + (op.targetPath || '') + (op.operationDescription || '');
            return fullPath.toLowerCase().includes(filteredPath);
        });
    }

    return operations;
}

/**
 * 防抖搜索函数
 */
function debounceSearch() {
    if (searchDebounceTimer) {
        clearTimeout(searchDebounceTimer);
    }
    searchDebounceTimer = setTimeout(() => {
        executeSearch();
    }, 500);
}

/**
 * 执行搜索
 */
async function executeSearch() {
    const searchTerm = document.getElementById('searchInput').value.trim();
    filters.search = searchTerm;

    if (!searchTerm) {
        // 如果搜索为空，使用普通筛选
        applyFiltersAndRender();
        return;
    }

    try {
        useApiFilter = true;
        document.getElementById('filterInfo').textContent = '搜索结果';
        document.getElementById('loadMoreBtn').style.display = 'block';
        document.getElementById('paginationNav').style.display = 'block';

        currentPage = 1;

        const params = new URLSearchParams({
            page: currentPage,
            limit: pageSize,
            search: searchTerm
        });

        // 添加其他筛选参数
        if (filters.operationType) params.append('operationType', filters.operationType);
        if (filters.username) params.append('username', filters.username);
        if (filters.status) params.append('status', filters.status);
        if (filters.startTime) params.append('startDate', filters.startTime);
        if (filters.endTime) params.append('endDate', filters.endTime);

        const response = await fetch(`/admin/console/search?${params.toString()}`);
        const result = await response.json();

        if (result.success) {
            const { operations: searchOps, pagination } = result.data;
            operations = searchOps;
            currentPage = pagination.page;
            totalPages = pagination.totalPages;
            totalRecords = pagination.total;

            updateRecordCount();
            updatePagination();
            renderOperations();
        }
    } catch (error) {
        console.error('搜索失败:', error);
        showToast('搜索失败，请重试', 'danger');
    }
}

/**
 * 初始化图表
 */
function initializeCharts() {
    // 检查 Chart.js 是否加载
    if (typeof Chart === 'undefined') {
        console.error('Chart.js 未加载,无法初始化图表');
        return;
    }

    // 检查 canvas 元素是否存在
    const trendCanvas = document.getElementById('trendChart');
    const typeCanvas = document.getElementById('typeChart');

    if (!trendCanvas || !typeCanvas) {
        console.error('图表 canvas 元素未找到');
        return;
    }

    // 初始化趋势图
    const trendCtx = trendCanvas.getContext('2d');
    trendChart = new Chart(trendCtx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [
                {
                    label: '成功',
                    data: [],
                    borderColor: '#4CAF50',
                    backgroundColor: 'rgba(76, 175, 80, 0.1)',
                    fill: true,
                    tension: 0.4,
                    borderWidth: 2,
                    pointRadius: 3,
                    pointHoverRadius: 6,
                    pointBackgroundColor: '#4CAF50',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2
                },
                {
                    label: '失败',
                    data: [],
                    borderColor: '#f44336',
                    backgroundColor: 'rgba(244, 67, 54, 0.1)',
                    fill: true,
                    tension: 0.4,
                    borderWidth: 2,
                    pointRadius: 3,
                    pointHoverRadius: 6,
                    pointBackgroundColor: '#f44336',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                intersect: false,
                mode: 'index'
            },
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        usePointStyle: true,
                        padding: 15,
                        font: {
                            size: 12,
                            weight: '500'
                        }
                    }
                },
                tooltip: {
                    backgroundColor: 'rgba(30, 58, 95, 0.95)',
                    titleColor: '#fff',
                    bodyColor: '#fff',
                    padding: 12,
                    cornerRadius: 8,
                    displayColors: true,
                    callbacks: {
                        label: function(context) {
                            const label = context.dataset.label || '';
                            const value = context.parsed.y;
                            const total = context.chart.data.datasets.reduce((sum, ds) => sum + ds.data[context.dataIndex], 0);
                            const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
                            return `${label}: ${value} (${percentage}%)`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        stepSize: 1,
                        font: {
                            size: 11
                        }
                    },
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    }
                },
                x: {
                    ticks: {
                        maxRotation: 45,
                        minRotation: 0,
                        font: {
                            size: 10
                        }
                    },
                    grid: {
                        display: false
                    }
                }
            },
            animation: {
                duration: 750,
                easing: 'easeInOutQuart'
            }
        }
    });

    // 初始化类型分布图
    const typeCtx = document.getElementById('typeChart').getContext('2d');
    typeChart = new Chart(typeCtx, {
        type: 'doughnut',
        data: {
            labels: [],
            datasets: [{
                data: [],
                backgroundColor: Object.values(operationTypeConfig).map(config => config.color),
                borderColor: '#fff',
                borderWidth: 2,
                hoverOffset: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            cutout: '60%',
            layout: {
                padding: 10
            },
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        usePointStyle: true,
                        pointStyle: 'circle',
                        padding: 12,
                        font: {
                            size: 11,
                            weight: '500'
                        },
                        generateLabels: function(chart) {
                            const data = chart.data;
                            if (data.labels.length && data.datasets.length) {
                                const colors = data.datasets[0].backgroundColor;
                                return data.labels.map((label, i) => ({
                                    text: `${label} (${data.datasets[0].data[i]})`,
                                    fillStyle: colors[i],
                                    hidden: false,
                                    index: i
                                }));
                            }
                            return [];
                        }
                    }
                },
                tooltip: {
                    backgroundColor: 'rgba(30, 58, 95, 0.95)',
                    titleColor: '#fff',
                    bodyColor: '#fff',
                    padding: 12,
                    cornerRadius: 8,
                    callbacks: {
                        label: function(context) {
                            const value = context.parsed;
                            const total = context.dataset.data.reduce((a, b) => a + b, 0);
                            const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
                            return `数量: ${value} (${percentage}%)`;
                        }
                    }
                }
            },
            animation: {
                animateRotate: true,
                animateScale: true,
                duration: 800,
                easing: 'easeInOutQuart'
            }
        }
    });
}

/**
 * 加载图表数据
 */
async function loadChartData() {
    try {
        const response = await fetch(`/admin/console/charts?range=${currentTrendRange}`);
        const result = await response.json();

        if (result.success) {
            updateTrendChart(result.data.trend);
            updateTypeChart(result.data.type);
        }
    } catch (error) {
        console.error('加载图表数据失败:', error);
    }
}

/**
 * 更新趋势图
 */
function updateTrendChart(range) {
    if (!trendChart) {
        console.warn('趋势图实例不存在');
        return;
    }

    // 如果传入了数据，直接更新
    if (arguments[0] && arguments[0].labels) {
        trendChart.data.labels = arguments[0].labels;

        // 更新成功和失败数据
        trendChart.data.datasets[0].data = arguments[0].success || [];
        trendChart.data.datasets[1].data = arguments[0].failed || [];

        // 如果没有单独的成功/失败数据，使用总数据
        if (!arguments[0].success && arguments[0].data) {
            trendChart.data.datasets[0].data = arguments[0].data;
            trendChart.data.datasets[1].data = new Array(arguments[0].data.length).fill(0);
        }

        trendChart.update();
        return;
    }

    // 如果传入了范围字符串，更新当前范围并重新加载数据
    if (range && typeof range === 'string') {
        currentTrendRange = range;
        loadChartData();
        return;
    }
    
    // 如果传入了事件对象，从data属性获取范围
    if (range && range.target && range.target.dataset && range.target.dataset.range) {
        currentTrendRange = range.target.dataset.range;
        loadChartData();
        return;
    }

    // 更新按钮状态
    updateTrendButton(currentTrendRange);
}

/**
 * 更新类型分布图
 */
function updateTypeChart(typeData) {
    if (!typeChart) {
        console.warn('类型图实例不存在');
        return;
    }

    if (!typeData || Object.keys(typeData).length === 0) {
        typeChart.data.labels = ['暂无数据'];
        typeChart.data.datasets[0].data = [1];
        typeChart.data.datasets[0].backgroundColor = ['#E0E0E0'];
        typeChart.update();
        return;
    }

    // 过滤数量为0的类型
    const filteredTypes = Object.keys(typeData).filter(type => typeData[type].count > 0);

    if (filteredTypes.length === 0) {
        typeChart.data.labels = ['暂无数据'];
        typeChart.data.datasets[0].data = [1];
        typeChart.data.datasets[0].backgroundColor = ['#E0E0E0'];
        typeChart.update();
        return;
    }

    // 按数量排序
    filteredTypes.sort((a, b) => typeData[b].count - typeData[a].count);

    const labels = filteredTypes.map(type => {
        const config = operationTypeConfig[type];
        return config ? config.label : type;
    });

    const data = filteredTypes.map(type => typeData[type].count);

    // 按照操作类型配置的顺序设置颜色
    const colors = filteredTypes.map(type => {
        const config = operationTypeConfig[type];
        return config ? config.color : '#666';
    });

    typeChart.data.labels = labels;
    typeChart.data.datasets[0].data = data;
    typeChart.data.datasets[0].backgroundColor = colors;
    typeChart.update();
}

/**
 * 更新时间范围按钮状态
 */
function updateTrendButton(range) {
    const buttonGroup = document.querySelector('#trendChart')?.closest('.card')?.querySelector('.btn-group');
    if (!buttonGroup) return;
    const buttons = buttonGroup.querySelectorAll('button');
    buttons.forEach(btn => {
        if (btn.textContent.includes(range === 'hour' ? '1小时' : range === 'day' ? '24小时' : '7天')) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
}

/**
 * 启动图表自动刷新
 */
function startChartAutoRefresh() {
    // 清除已存在的定时器
    if (chartRefreshTimer) {
        clearInterval(chartRefreshTimer);
    }

    // 设置新的定时器
    chartRefreshTimer = setInterval(() => {
        loadChartData();
        loadInitialStats();
    }, CHART_REFRESH_INTERVAL);

}

/**
 * 停止图表自动刷新
 */
function stopChartAutoRefresh() {
    if (chartRefreshTimer) {
        clearInterval(chartRefreshTimer);
        chartRefreshTimer = null;
    }
}

/**
 * 实时更新图表（通过 SSE）
 */
function realtimeUpdateChart(operation) {
    // 检查图表实例是否存在
    if (!trendChart || !typeChart) {
        console.warn('图表实例不存在,跳过实时更新');
        return;
    }

    // 只在当前时间范围内更新图表
    const now = new Date();
    const opTime = new Date(operation.startTime);
    const timeDiff = now - opTime;

    let interval;
    switch (currentTrendRange) {
        case 'hour':
            interval = 5 * 60 * 1000; // 5分钟
            if (timeDiff > 60 * 60 * 1000) return; // 超过1小时不更新
            break;
        case 'day':
            interval = 60 * 60 * 1000; // 1小时
            if (timeDiff > 24 * 60 * 60 * 1000) return; // 超过24小时不更新
            break;
        case 'week':
            interval = 24 * 60 * 60 * 1000; // 1天
            if (timeDiff > 7 * 24 * 60 * 60 * 1000) return; // 超过7天不更新
            break;
        default:
            return;
    }

    // 计算数据索引
    const index = Math.floor(timeDiff / interval);
    if (trendChart.data.labels.length > index) {
        const dataIndex = trendChart.data.labels.length - 1 - index;

        // 更新对应的数据点
        if (operation.failedCount > 0) {
            trendChart.data.datasets[1].data[dataIndex]++;
        } else {
            trendChart.data.datasets[0].data[dataIndex]++;
        }

        trendChart.update('none'); // 无动画更新
    }

    // 更新类型分布图
    const operationType = operation.operationType;
    const config = operationTypeConfig[operationType];
    if (!config) return;

    const typeIndex = typeChart.data.labels.indexOf(config.label);

    if (typeIndex !== -1) {
        typeChart.data.datasets[0].data[typeIndex]++;
    } else {
        typeChart.data.labels.push(config.label);
        typeChart.data.datasets[0].data.push(1);
        typeChart.data.datasets[0].backgroundColor.push(config.color);
    }

    typeChart.update('none');
}
