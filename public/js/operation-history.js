/**
 * 操作历史页面脚本
 */

// 操作历史数据
let currentPage = 1;
let pageSize = 20;
let currentFilter = {};

// 操作类型配置（与后端保持一致）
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
    loadOperationHistory();
    updateOperationStats();
    
    // 日期范围选择变化
    document.getElementById('dateRange').addEventListener('change', function() {
        const customDateRange = document.getElementById('customDateRange');
        customDateRange.style.display = this.value === 'custom' ? 'block' : 'none';
    });
});

// 加载操作历史
function loadOperationHistory() {
    // 构建 URL 查询参数
    const params = new URLSearchParams();
    params.append('page', currentPage);
    params.append('limit', pageSize);

    // 添加筛选参数（仅添加非空值）
    if (currentFilter.operationType) {
        params.append('operationType', currentFilter.operationType);
    }
    if (currentFilter.startDate) {
        params.append('startDate', currentFilter.startDate);
    }
    if (currentFilter.endDate) {
        params.append('endDate', currentFilter.endDate);
    }

    fetch(`/api/operation-history?${params.toString()}`, {
        method: 'GET'
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            renderOperationHistoryTable(data.operations || data.records || []);
            renderPagination(data.totalPages, currentPage);
        } else {
            throw new Error(data.message || '获取数据失败');
        }
    })
    .catch(error => {
        console.error('获取操作历史失败:', error);
        renderMockOperationHistory(); // 使用模拟数据用于演示
    });
}

// 更新操作统计
function updateOperationStats() {
    // 构建 URL 查询参数
    const params = new URLSearchParams();

    // 添加筛选参数（仅添加非空值）
    if (currentFilter.operationType) {
        params.append('operationType', currentFilter.operationType);
    }
    if (currentFilter.startDate) {
        params.append('startDate', currentFilter.startDate);
    }
    if (currentFilter.endDate) {
        params.append('endDate', currentFilter.endDate);
    }

    fetch(`/api/operation-history/stats?${params.toString()}`, {
        method: 'GET'
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            document.getElementById('totalOperations').textContent = data.totalOperations || data.total || 0;
            document.getElementById('todayOperations').textContent = data.today || 0;
            document.getElementById('userOperations').textContent = data.userOperations || 0;
            document.getElementById('systemOperations').textContent = data.systemOperations || 0;
        } else {
            throw new Error(data.message || '获取统计数据失败');
        }
    })
    .catch(error => {
        console.error('获取操作统计失败:', error);
    });
}

// 渲染操作历史表格
function renderOperationHistoryTable(records) {
    const tableBody = document.getElementById('operationHistoryTable');
    tableBody.innerHTML = '';


    if (!records || records.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">暂无操作记录</td></tr>';
        return;
    }

    records.forEach(record => {
        const row = document.createElement('tr');
        const config = operationTypeConfig[record.operationType] || { label: record.operationType, icon: 'bi-activity', color: '#666' };

        // 获取操作状态
        const status = record.status || (record.failedCount === 0 ? 'success' : record.successCount === 0 ? 'failed' : 'partial');

        row.innerHTML = `
            <td>${formatDateTime(record.startTime)}</td>
            <td>${record.username || '匿名'}</td>
            <td>
                <span class="badge bg-${getOperationTypeColor(record.operationType)} operation-type-badge">
                    <i class="bi ${config.icon}"></i> ${config.label}
                </span>
            </td>
            <td>${record.operationDescription || '-'}</td>
            <td><span class="path-display">${record.sourcePath || record.targetPath || '-'}</span></td>
            <td><span class="badge bg-${status === 'success' ? 'success' : status === 'failed' ? 'danger' : 'warning'}">${status}</span></td>
            <td>
                <button class="btn btn-sm btn-outline-primary" onclick="viewOperationDetail('${record._id}')">
                    <i class="bi bi-eye"></i>
                </button>
            </td>
        `;
        tableBody.appendChild(row);
    });
}

// 渲染分页控件
function renderPagination(totalPages, currentPage) {
    const pagination = document.getElementById('historyPagination');
    pagination.innerHTML = '';
    
    // 上一页
    const prevLi = document.createElement('li');
    prevLi.className = `page-item ${currentPage === 1 ? 'disabled' : ''}`;
    prevLi.innerHTML = `<a class="page-link" href="#" onclick="changePage(${currentPage - 1})">上一页</a>`;
    pagination.appendChild(prevLi);
    
    // 页码
    for (let i = 1; i <= totalPages; i++) {
        const pageLi = document.createElement('li');
        pageLi.className = `page-item ${i === currentPage ? 'active' : ''}`;
        pageLi.innerHTML = `<a class="page-link" href="#" onclick="changePage(${i})">${i}</a>`;
        pagination.appendChild(pageLi);
    }
    
    // 下一页
    const nextLi = document.createElement('li');
    nextLi.className = `page-item ${currentPage === totalPages ? 'disabled' : ''}`;
    nextLi.innerHTML = `<a class="page-link" href="#" onclick="changePage(${currentPage + 1})">下一页</a>`;
    pagination.appendChild(nextLi);
}

// 更改页码
function changePage(page) {
    currentPage = page;
    loadOperationHistory();
}

// 应用筛选
function applyFilter() {
    // 处理日期范围
    const dateRange = document.getElementById('dateRange').value;
    let startDate = document.getElementById('startDate').value;
    let endDate = document.getElementById('endDate').value;

    // 根据日期范围预设值计算日期
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (dateRange === 'today') {
        startDate = today.toISOString().split('T')[0];
        const endOfDay = new Date(today);
        endOfDay.setHours(23, 59, 59, 999);
        endDate = endOfDay.toISOString().split('T')[0];
    } else if (dateRange === 'week') {
        const weekStart = new Date(today);
        weekStart.setDate(weekStart.getDate() - weekStart.getDay()); // 本周日
        startDate = weekStart.toISOString().split('T')[0];
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekEnd.getDate() + 6);
        weekEnd.setHours(23, 59, 59, 999);
        endDate = weekEnd.toISOString().split('T')[0];
    } else if (dateRange === 'month') {
        const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
        startDate = monthStart.toISOString().split('T')[0];
        const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        monthEnd.setHours(23, 59, 59, 999);
        endDate = monthEnd.toISOString().split('T')[0];
    }

    currentFilter = {
        operationType: document.getElementById('operationType').value,
        startDate: startDate,
        endDate: endDate
    };


    // 关闭模态框
    const modal = bootstrap.Modal.getInstance(document.getElementById('filterModal'));
    modal.hide();

    // 重新加载数据
    currentPage = 1;
    loadOperationHistory();
    updateOperationStats();
}

// 导出操作历史
function exportHistory() {
    // 这里应该调用导出API
    window.location.href = '/api/operation-history/export';
}

// 清空操作历史
function clearHistory() {
    if (confirm('确定要清空所有操作历史吗？此操作不可恢复。')) {
        fetch('/api/operation-history/clear', {
            method: 'DELETE'
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                showToast('操作历史已清空', 'success');
                loadOperationHistory();
                updateOperationStats();
            } else {
                showToast('清空失败: ' + data.message, 'error');
            }
        })
        .catch(error => {
            console.error('清空操作历史失败:', error);
            showToast('清空失败，请稍后重试', 'error');
        });
    }
}

// 查看操作详情
function viewOperationDetail(operationId) {
    // 这里可以显示操作详情模态框
}

// 辅助函数
function formatDateTime(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleString();
}

function getOperationTypeColor(type) {
    const colors = {
        'upload': 'success',
        'download': 'primary',
        'copy': 'info',
        'move': 'warning',
        'delete': 'danger',
        'rename': 'purple',
        'create_directory': 'cyan',
        'archive': 'brown',
        'extract': 'secondary'
    };
    return colors[type] || 'secondary';
}

// 模拟数据（用于演示）
function renderMockOperationHistory() {
    const mockData = [
        { _id: '1', startTime: new Date(), username: 'admin', operationType: 'upload', operationDescription: '上传文件', sourcePath: '/uploads/report.pdf', status: 'success' },
        { _id: '2', startTime: new Date(Date.now() - 3600000), username: 'user1', operationType: 'download', operationDescription: '下载文件', targetPath: '/downloads/file.zip', status: 'success' },
        { _id: '3', startTime: new Date(Date.now() - 7200000), username: 'user1', operationType: 'copy', operationDescription: '复制文件', sourcePath: '/source/file.txt', targetPath: '/target/file.txt', status: 'success' },
        { _id: '4', startTime: new Date(Date.now() - 10800000), username: 'admin', operationType: 'delete', operationDescription: '删除文件', sourcePath: '/E:/Public/temp.txt', status: 'success' },
        { _id: '5', startTime: new Date(Date.now() - 14400000), username: 'admin', operationType: 'create_directory', operationDescription: '创建文件夹', targetPath: '/E:/Public/new_folder', status: 'success' }
    ];
    
    document.getElementById('totalOperations').textContent = '128';
    document.getElementById('todayOperations').textContent = '24';
    document.getElementById('userOperations').textContent = '96';
    document.getElementById('systemOperations').textContent = '32';
    
    renderOperationHistoryTable(mockData);
    renderPagination(5, 1);
}
