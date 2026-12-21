/**
 * 批量操作增强功能 v2.0
 * 改进错误信息显示和大数量操作用户体验
 */

// 增强的批量操作结果显示函数
function showBatchOperationResult(operationType, results, targetPath = '') {
    const successCount = results.filter(r => r.success).length;
    const failedCount = results.length - successCount;
    const failedItems = results.filter(r => !r.success);

    // 创建详细的结果模态框
    const modal = document.createElement('div');
    modal.className = 'modal fade';
    modal.innerHTML = `
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
                <div class="modal-header ${failedCount === 0 ? 'bg-success text-white' : (successCount === 0 ? 'bg-danger text-white' : 'bg-warning text-dark')}">
                    <h5 class="modal-title">
                        <i class="bi bi-${failedCount === 0 ? 'check-circle' : (successCount === 0 ? 'x-circle' : 'exclamation-triangle')} me-2"></i>
                        ${getOperationTypeName(operationType)}结果
                    </h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <!-- 结果统计 -->
                    <div class="row mb-3">
                        <div class="col-md-4">
                            <div class="card text-center border-success">
                                <div class="card-body">
                                    <h5 class="text-success mb-1">${successCount}</h5>
                                    <small class="text-muted">成功</small>
                                </div>
                            </div>
                        </div>
                        <div class="col-md-4">
                            <div class="card text-center border-danger">
                                <div class="card-body">
                                    <h5 class="text-danger mb-1">${failedCount}</h5>
                                    <small class="text-muted">失败</small>
                                </div>
                            </div>
                        </div>
                        <div class="col-md-4">
                            <div class="card text-center border-primary">
                                <div class="card-body">
                                    <h5 class="text-primary mb-1">${results.length}</h5>
                                    <small class="text-muted">总计</small>
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    ${targetPath ? `
                    <div class="alert alert-info">
                        <i class="bi bi-info-circle me-2"></i>
                        <strong>目标路径：</strong>${targetPath}
                    </div>
                    ` : ''}
                    
                    ${failedCount > 0 ? `
                    <!-- 失败项目详情 -->
                    <div class="alert alert-danger">
                        <h6><i class="bi bi-exclamation-triangle me-2"></i>失败项目详情</h6>
                        <div class="table-responsive" style="max-height: 300px; overflow-y: auto;">
                            <table class="table table-sm table-striped">
                                <thead class="sticky-top bg-white">
                                    <tr>
                                        <th>文件/目录名</th>
                                        <th>错误原因</th>
                                        <th>操作</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${failedItems.map(item => `
                                        <tr>
                                            <td class="text-truncate" style="max-width: 200px;" title="${item.item.name}">
                                                <i class="bi bi-${item.item.type === 'directory' ? 'folder-fill text-warning' : 'file-earmark-fill text-primary'} me-1"></i>
                                                ${item.item.name}
                                            </td>
                                            <td class="text-truncate" style="max-width: 300px;" title="${getErrorMessage(item)}">
                                                <span class="text-danger">${getErrorMessage(item)}</span>
                                            </td>
                                            <td>
                                                <button class="btn btn-outline-primary btn-sm" onclick="retrySingleOperation('${operationType}', '${item.item.path}', '${targetPath}', this)">
                                                    <i class="bi bi-arrow-clockwise me-1"></i>重试
                                                </button>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>
                    ` : ''}
                    
                    ${successCount > 0 ? `
                    <!-- 成功项目提示 -->
                    <div class="alert alert-success">
                        <h6><i class="bi bi-check-circle me-2"></i>成功项目</h6>
                        <div class="row">
                            ${results.filter(r => r.success).slice(0, 6).map(item => `
                                <div class="col-md-6 col-lg-4 mb-2">
                                    <span class="badge bg-light text-dark me-1">
                                        <i class="bi bi-${item.item.type === 'directory' ? 'folder-fill' : 'file-earmark-fill'} me-1"></i>
                                        ${item.item.name}
                                    </span>
                                </div>
                            `).join('')}
                        </div>
                        ${successCount > 6 ? `<small class="text-muted">... 还有 ${successCount - 6} 个项目成功${getOperationTypeName(operationType)}</small>` : ''}
                    </div>
                    ` : ''}
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">关闭</button>
                    ${failedCount > 0 ? `
                        <button type="button" class="btn btn-warning" onclick="retryFailedOperations('${operationType}', '${targetPath}')">
                            <i class="bi bi-arrow-clockwise me-1"></i>重试失败项
                        </button>
                    ` : ''}
                    ${successCount > 0 ? `
                        <button type="button" class="btn btn-primary" onclick="refreshCurrentView()">
                            <i class="bi bi-arrow-repeat me-1"></i>刷新视图
                        </button>
                    ` : ''}
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    const bsModal = new bootstrap.Modal(modal);
    bsModal.show();

    // 添加通用焦点移除逻辑
    modal.addEventListener('hide.bs.modal', () => {
        if (document.activeElement && document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
    });

    // 清理DOM
    modal.addEventListener('hidden.bs.modal', () => {
        document.body.removeChild(modal);
    });
}

// 获取操作类型名称
function getOperationTypeName(operationType) {
    const names = {
        'move': '移动',
        'copy': '复制',
        'delete': '删除'
    };
    return names[operationType] || operationType;
}

// 获取错误信息
function getErrorMessage(item) {
    if (item.error) {
        return item.error;
    }
    if (item.result && item.result.message) {
        return item.result.message;
    }
    if (item.result && item.result.error) {
        return item.result.error;
    }
    return '未知错误';
}

// 重试单个操作
async function retrySingleOperation(operationType, itemPath, targetPath, button) {
    const originalButton = button;
    originalButton.disabled = true;
    originalButton.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>重试中...';

    try {
        let response;
        if (operationType === 'move') {
            const baseUrl = window.location.origin;
            response = await fetch(baseUrl + '/files/move', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    source: itemPath,
                    destination: targetPath + '/' + itemPath.split('/').pop()
                })
            });
        } else if (operationType === 'copy') {
            const baseUrl = window.location.origin;
            response = await fetch(baseUrl + '/files/copy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    source: itemPath,
                    destination: targetPath + '/' + itemPath.split('/').pop()
                })
            });
        }

        if (response && response.ok) {
            originalButton.innerHTML = '<i class="bi bi-check-circle me-1"></i>成功';
            originalButton.className = 'btn btn-success btn-sm';
            showToast('重试成功', 'success');
        } else {
            const error = response ? await response.json() : { message: '网络错误' };
            originalButton.innerHTML = '<i class="bi bi-x-circle me-1"></i>重试失败';
            originalButton.className = 'btn btn-danger btn-sm';
            showToast(`重试失败: ${error.message}`, 'error');
        }
    } catch (error) {
        originalButton.innerHTML = '<i class="bi bi-x-circle me-1"></i>重试失败';
        originalButton.className = 'btn btn-danger btn-sm';
        showToast(`重试失败: ${error.message}`, 'error');
    }
}

// 重试失败的操作
async function retryFailedOperations(operationType, targetPath) {
    // 关闭当前模态框
    const currentModal = document.querySelector('.modal.show');
    if (currentModal) {
        bootstrap.Modal.getInstance(currentModal).hide();
    }

    // 重新执行批量操作，只针对失败项
    showToast('正在重试失败的操作...', 'info');

    // 这里需要根据具体需求实现重试逻辑
    // 可以重新调用相应的批量操作函数
}

// 刷新当前视图
function refreshCurrentView() {
    if (typeof loadFileList === 'function') {
        loadFileList(currentPath);
    }
    if (typeof loadFileTree === 'function') {
        loadFileTree();
    }
    showToast('视图已刷新', 'success');
}

// 增强的进度显示，支持大数量操作
function showEnhancedBatchOperationProgress(operationName, totalItems, estimatedTime = null) {
    const progressModal = document.createElement('div');
    progressModal.id = 'batchOperationProgressModal';
    progressModal.className = 'modal fade';
    progressModal.style.backgroundColor = 'rgba(0,0,0,0.5)';

    const estimatedTimeText = estimatedTime ?
        `<small class="text-muted">预计完成时间: ${estimatedTime}</small>` :
        '<small class="text-muted">正在处理...</small>';

    progressModal.innerHTML = `
        <div class="modal-dialog modal-md">
            <div class="modal-content">
                <div class="modal-header bg-primary text-white">
                    <h5 class="modal-title">
                        <i class="bi bi-gear-fill me-2"></i>
                        ${operationName}进度
                    </h5>
                </div>
                <div class="modal-body">
                    <div class="text-center mb-3">
                        <div class="spinner-border text-primary" role="status" style="width: 3rem; height: 3rem;">
                            <span class="visually-hidden">处理中...</span>
                        </div>
                    </div>
                    
                    <div class="progress mb-3" style="height: 20px;">
                        <div id="batchProgressBar" class="progress-bar progress-bar-striped progress-bar-animated" 
                             role="progressbar" style="width: 0%">0%</div>
                    </div>
                    
                    <div class="d-flex justify-content-between align-items-center mb-2">
                        <span id="currentItemText">准备开始...</span>
                        <span class="badge bg-primary" id="progressCounter">0/${totalItems}</span>
                    </div>
                    
                    <div class="text-center">
                        ${estimatedTimeText}
                    </div>
                    
                    ${totalItems > 50 ? `
                    <div class="alert alert-info mt-3">
                        <i class="bi bi-info-circle me-2"></i>
                        <strong>大批量操作提示：</strong>
                        处理大量项目可能需要较长时间，请耐心等待。您可以继续使用其他功能。
                    </div>
                    ` : ''}
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-outline-secondary btn-sm" onclick="minimizeProgressModal()">
                        <i class="bi bi-dash-lg me-1"></i>最小化
                    </button>
                    <button type="button" class="btn btn-outline-danger btn-sm" onclick="cancelBatchOperation()">
                        <i class="bi bi-x-circle me-1"></i>取消操作
                    </button>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(progressModal);
    const bsModal = new bootstrap.Modal(progressModal, {
        backdrop: 'static',
        keyboard: false
    });
    bsModal.show();

    // 防止意外关闭
    progressModal.addEventListener('hide.bs.modal', (e) => {
        if (!window.batchOperationCancelled && !window.batchOperationClosing) {
            e.preventDefault();
        }
    });

    return progressModal;
}

// 更新增强的进度
function updateEnhancedBatchOperationProgress(currentItem, totalItems, itemName = '', remainingTime = null) {
    const progress = Math.round((currentItem / totalItems) * 100);
    const progressBar = document.getElementById('batchProgressBar');
    const currentItemText = document.getElementById('currentItemText');
    const progressCounter = document.getElementById('progressCounter');

    if (progressBar) {
        progressBar.style.width = progress + '%';
        progressBar.textContent = progress + '%';

        // 根据进度改变颜色
        progressBar.className = 'progress-bar progress-bar-striped progress-bar-animated';
        if (progress < 30) {
            progressBar.classList.add('bg-danger');
        } else if (progress < 70) {
            progressBar.classList.add('bg-warning');
        } else {
            progressBar.classList.add('bg-success');
        }
    }

    if (currentItemText) {
        currentItemText.textContent = itemName ? `正在处理: ${itemName}` : `处理项目 ${currentItem}/${totalItems}`;
    }

    if (progressCounter) {
        progressCounter.textContent = `${currentItem}/${totalItems}`;
    }

    // 更新剩余时间估计
    if (remainingTime) {
        const timeText = document.querySelector('#batchOperationProgressModal .text-muted');
        if (timeText) {
            timeText.textContent = `剩余时间: ${remainingTime}`;
        }
    }
}

// 最小化进度模态框
function minimizeProgressModal() {
    const modal = document.getElementById('batchOperationProgressModal');
    if (modal) {
        const dialog = modal.querySelector('.modal-dialog');
        const isMinimizing = !dialog.classList.contains('minimized');
        
        if (isMinimizing) {
            // 执行最小化操作
            dialog.classList.add('minimized');
            modal.classList.add('batch-minimized');
            
            const body = modal.querySelector('.modal-body');
            const footer = modal.querySelector('.modal-footer');
            
            body.style.display = 'none';
            footer.style.display = 'none';
            modal.querySelector('.modal-header h5').innerHTML = '<i class="bi bi-gear-fill me-2"></i>处理中...';
            
            // 隐藏其他所有模态框（除了当前的批量操作模态框）
            document.querySelectorAll('.modal.show').forEach(m => {
                if (m.id !== 'batchOperationProgressModal') {
                    const bsModal = bootstrap.Modal.getInstance(m);
                    if (bsModal) {
                        m.style.display = 'none';
                        m.setAttribute('data-was-visible', 'true');
                    }
                }
            });
            
            // 隐藏其他遮罩，只保留当前模态框的遮罩
            document.querySelectorAll('.modal-backdrop').forEach((backdrop, idx) => {
                backdrop.style.display = 'none';
                backdrop.setAttribute('data-hidden-by-minimize', 'true');
            });
            
            // 为当前模态框添加一个新的遮罩（最小化样式）
            const minimizedBackdrop = document.createElement('div');
            minimizedBackdrop.className = 'modal-backdrop fade show minimized';
            minimizedBackdrop.id = 'batchMinimizedBackdrop';
            minimizedBackdrop.style.backgroundColor = 'transparent';
            minimizedBackdrop.style.position = 'fixed';
            minimizedBackdrop.style.bottom = '10px';
            minimizedBackdrop.style.right = '10px';
            minimizedBackdrop.style.width = 'auto';
            minimizedBackdrop.style.height = 'auto';
            document.body.appendChild(minimizedBackdrop);
            
            // 浮动显示最小化的批量操作进度条
            dialog.classList.remove('modal-md');
            dialog.classList.add('batch-progress-minimized');
            modal.style.position = 'fixed';
            modal.style.bottom = '10px';
            modal.style.right = '10px';
            modal.style.width = 'auto';
            modal.style.zIndex = '1060';
            
            // 为最小化模态框添加点击事件，可以通过点击标题恢复正常化
            const header = modal.querySelector('.modal-header');
            if (header && !header.dataset.minimizeListenerAdded) {
                header.style.cursor = 'pointer';
                header.addEventListener('click', minimizeProgressModal);
                header.dataset.minimizeListenerAdded = 'true';
            }
            
            // 移除 backdrop 样式（已通过最小化按钮自定义）
            const backdrops = document.querySelectorAll('.modal-backdrop:not([data-hidden-by-minimize])');
            backdrops.forEach(b => {
                if (b.id !== 'batchMinimizedBackdrop') {
                    b.style.display = 'none';
                }
            });
        } else {
            // 执行最大化操作
            dialog.classList.remove('minimized');
            modal.classList.remove('batch-minimized');
            
            const body = modal.querySelector('.modal-body');
            const footer = modal.querySelector('.modal-footer');
            
            body.style.display = 'block';
            footer.style.display = 'block';
            
            // 恢复样式
            modal.style.position = '';
            modal.style.bottom = '';
            modal.style.right = '';
            modal.style.width = '';
            dialog.classList.add('modal-md');
            dialog.classList.remove('batch-progress-minimized');
            
            // 移除最小化背景
            const minimizedBackdrop = document.getElementById('batchMinimizedBackdrop');
            if (minimizedBackdrop) {
                minimizedBackdrop.remove();
            }
            
            // 移除点击监听器和样式
            const header = modal.querySelector('.modal-header');
            if (header) {
                header.style.cursor = '';
                header.removeAttribute('data-minimize-listener-added');
                // 重新创建header以移除旧的监听器
                const newHeader = header.cloneNode(true);
                header.parentNode.replaceChild(newHeader, header);
            }
            
            // 恢复所有被隐藏的模态框和遮罩
            document.querySelectorAll('[data-was-visible="true"]').forEach(m => {
                m.style.display = '';
                m.removeAttribute('data-was-visible');
            });
            
            document.querySelectorAll('[data-hidden-by-minimize="true"]').forEach(backdrop => {
                backdrop.style.display = '';
                backdrop.removeAttribute('data-hidden-by-minimize');
            });
        }
    }
}

// 取消批量操作
window.batchOperationCancelled = false;
window.batchOperationClosing = false;
function cancelBatchOperation() {
    if (confirm('确定要取消当前操作吗？已处理的项目不会受到影响。')) {
        window.batchOperationCancelled = true;
        hideBatchOperationProgress();
        showToast('操作已取消', 'warning');

        // 显示取消结果
        setTimeout(() => {
            showBatchOperationResult('cancelled', [], '');
        }, 500);
    }
}

// 隐藏增强的进度
function hideEnhancedBatchOperationProgress() {
    const modal = document.getElementById('batchOperationProgressModal');
    if (modal) {
        window.batchOperationClosing = true;

        // 先恢复遮罩层的指针事件（如果之前最小化时禁用了）
        const backdrop = document.querySelector('.modal-backdrop');
        if (backdrop) {
            backdrop.style.pointerEvents = '';
            backdrop.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
        }

        const bsModal = bootstrap.Modal.getInstance(modal);
        if (bsModal) {
            bsModal.hide();
        }
        setTimeout(() => {
            if (document.body.contains(modal)) {
                document.body.removeChild(modal);
            }
            // 确保移除所有遮罩层和恢复 body 状态
            const backdrops = document.querySelectorAll('.modal-backdrop');
            backdrops.forEach(b => b.remove());
            document.body.classList.remove('modal-open');
            document.body.style.overflow = '';
            document.body.style.paddingRight = '';
            window.batchOperationClosing = false;
        }, 300);
    } else {
        // 兜底清理
        const backdrops = document.querySelectorAll('.modal-backdrop');
        if (backdrops.length > 0) {
            backdrops.forEach(b => b.remove());
            document.body.classList.remove('modal-open');
            document.body.style.overflow = '';
        }
    }
    window.batchOperationCancelled = false;
}

// 大批量操作确认对话框
function showLargeBatchOperationConfirm(operationType, itemCount, operationFunction) {
    const modal = document.createElement('div');
    modal.className = 'modal fade';
    modal.innerHTML = `
        <div class="modal-dialog">
            <div class="modal-content">
                <div class="modal-header bg-warning text-dark">
                    <h5 class="modal-title">
                        <i class="bi bi-exclamation-triangle me-2"></i>
                        大批量操作确认
                    </h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <div class="alert alert-warning">
                        <i class="bi bi-info-circle me-2"></i>
                        <strong>操作规模：</strong>您即将对 ${itemCount} 个项目执行${getOperationTypeName(operationType)}操作
                    </div>
                    
                    <div class="mb-3">
                        <h6>性能建议：</h6>
                        <ul class="mb-0">
                            <li>大批量操作可能需要较长时间完成</li>
                            <li>建议在网络稳定时执行此操作</li>
                            <li>操作期间请勿关闭浏览器页面</li>
                            ${itemCount > 200 ? '<li>建议将操作分批进行，每批不超过200个项目</li>' : ''}
                        </ul>
                    </div>
                    
                    <div class="form-check mb-3">
                        <input class="form-check-input" type="checkbox" id="confirmLargeOperation">
                        <label class="form-check-label" for="confirmLargeOperation">
                            我已了解操作规模和风险，确认继续执行
                        </label>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">取消</button>
                    <button type="button" class="btn btn-warning" id="confirmLargeBtn" disabled>
                        <i class="bi bi-check-circle me-1"></i>确认继续
                    </button>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    const bsModal = new bootstrap.Modal(modal);
    bsModal.show();

    // 绑定复选框事件
    const checkbox = document.getElementById('confirmLargeOperation');
    const confirmBtn = document.getElementById('confirmLargeBtn');

    checkbox.addEventListener('change', () => {
        confirmBtn.disabled = !checkbox.checked;
    });

    // 绑定确认按钮事件
    confirmBtn.addEventListener('click', () => {
        bsModal.hide();
        setTimeout(() => {
            operationFunction();
        }, 300);
    });

    // 清理DOM
    modal.addEventListener('hidden.bs.modal', () => {
        document.body.removeChild(modal);
    });
}

// 导出所有增强函数
window.showBatchOperationResult = showBatchOperationResult;
window.showEnhancedBatchOperationProgress = showEnhancedBatchOperationProgress;
window.updateEnhancedBatchOperationProgress = updateEnhancedBatchOperationProgress;
window.hideEnhancedBatchOperationProgress = hideEnhancedBatchOperationProgress;
window.showLargeBatchOperationConfirm = showLargeBatchOperationConfirm;
window.cancelBatchOperation = cancelBatchOperation;
window.refreshCurrentView = refreshCurrentView;