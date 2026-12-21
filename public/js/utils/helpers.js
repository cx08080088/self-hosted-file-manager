/**
 * UI Helpers and Utility Functions
 */

/**
 * Format file size in bytes to human readable format
 * @param {number} bytes 
 * @returns {string}
 */
function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Format date string to local format
 * @param {string} dateString 
 * @returns {string}
 */
function formatDateTime(dateString) {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleString('zh-CN');
}

/**
 * Show a toast notification
 * @param {string} message
 * @param {string} type - 'success', 'error', 'warning', 'info'
 */
function showToast(message, type = 'info', duration = 5000) {
    // 类型映射：同时兼容 'error' 与 'danger'
    const bgClass = {
        success: 'bg-success',
        error: 'bg-danger',
        danger: 'bg-danger',
        warning: 'bg-warning',
        info: 'bg-info'
    }[type] || 'bg-secondary';

    // Check if toast container exists
    let toastContainer = document.getElementById('toastContainer');
    if (!toastContainer) {
        toastContainer = document.createElement('div');
        toastContainer.id = 'toastContainer';
        toastContainer.className = 'toast-container position-fixed bottom-0 end-0 p-3';
        document.body.appendChild(toastContainer);
    }

    // 限制同时显示的 toast 数量，避免长时间搜索/连续操作时堆积遮挡界面
    const MAX_TOASTS = 3;
    const existingToasts = Array.from(toastContainer.querySelectorAll('.toast'));
    if (existingToasts.length >= MAX_TOASTS) {
        existingToasts.slice(0, existingToasts.length - MAX_TOASTS + 1).forEach(t => t.remove());
    }

    const id = 'toast-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
    const delay = Number(duration) > 0 ? Number(duration) : 5000;

    const toastHtml = `
        <div id="${id}" class="toast align-items-center text-white ${bgClass} border-0" role="alert" aria-live="assertive" aria-atomic="true" data-bs-delay="${delay}">
            <div class="d-flex">
                <div class="toast-body">
                    ${message}
                </div>
                <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
            </div>
        </div>
    `;

    toastContainer.insertAdjacentHTML('beforeend', toastHtml);
    const toastElement = document.getElementById(id);
    const toast = new bootstrap.Toast(toastElement, { delay, autohide: true });
    toast.show();

    // 正确的事件名为 hidden.bs.toast（原代码误写为 hidden.bs.modal，导致节点永不回收）
    toastElement.addEventListener('hidden.bs.toast', () => {
        toastElement.remove();
    });
}

/**
 * 增强的toast提示 - 支持操作类型和详细信息
 * @param {string} operationType - 操作类型 (upload, download, delete, copy, move, rename, create_directory, archive, extract)
 * @param {Object} result - 操作结果对象
 * @param {Object} options - 配置选项
 */
function showOperationToast(operationType, result, options = {}) {
    const {
        successCount = 0,
        failedCount = 0,
        errors = [],
        hasErrors = false
    } = result || {};

    const operationLabels = {
        upload: '上传',
        download: '下载',
        delete: '删除',
        copy: '复制',
        move: '移动',
        rename: '重命名',
        create_directory: '创建文件夹',
        archive: '归档',
        extract: '解压'
    };

    const operationLabel = operationLabels[operationType] || '操作';
    let message = '';
    let type = 'info';

    if (failedCount === 0 && successCount > 0) {
        // 完全成功
        type = 'success';
        if (successCount === 1) {
            message = `${operationLabel}成功`;
        } else {
            message = `${operationLabel}完成：成功 ${successCount} 个项目`;
        }
    } else if (successCount === 0 && failedCount > 0) {
        // 完全失败
        type = 'error';
        message = `${operationLabel}失败：${failedCount} 个项目失败`;
        if (errors && errors.length > 0) {
            message += `<br><small>${errors[0]}</small>`;
        }
    } else if (successCount > 0 && failedCount > 0) {
        // 部分成功
        type = 'warning';
        message = `${operationLabel}完成：成功 ${successCount} 个，失败 ${failedCount} 个`;
        if (errors && errors.length > 0) {
            message += `<br><small>错误：${errors[0]}</small>`;
        }
    } else if (hasErrors) {
        // 有错误标记
        type = 'warning';
        message = `${operationLabel}完成：部分项目失败`;
        if (errors && errors.length > 0) {
            message += `<br><small>${errors[0]}</small>`;
        }
    } else {
        // 默认消息
        message = options.defaultMessage || `${operationLabel}操作完成`;
    }

    showToast(message, type);

    // 如果有错误，记录到控制台
    if (errors && errors.length > 0) {
        console.warn(`${operationType} 操作错误:`, errors);
    }
}

/**
 * 显示批量操作进度提示
 * @param {string} operationType - 操作类型
 * @param {number} current - 当前进度
 * @param {number} total - 总数
 * @param {string} itemName - 正在处理的项目名称
 */
function showProgressToast(operationType, current, total, itemName = '') {
    const operationLabels = {
        upload: '上传',
        download: '下载',
        delete: '删除',
        copy: '复制',
        move: '移动',
        archive: '归档',
        extract: '解压'
    };

    const operationLabel = operationLabels[operationType] || '操作';
    const message = `${operationLabel}中 (${current}/${total})${itemName ? ': ' + itemName : ''}`;
    showToast(message, 'info');
}

/**
 * Highlight keywords in text
 * @param {string} text 
 * @param {string} keyword 
 * @returns {string}
 */
function highlightKeyword(text, keyword) {
    if (!text || !keyword) return text;
    const regex = new RegExp(`(${escapeRegExp(keyword)})`, 'gi');
    return text.replace(regex, '<mark>$1</mark>');
}

/**
 * Escape regex special characters
 * @param {string} string 
 * @returns {string}
 */
function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Get CSS icon class for file name
 * @param {string} fileName 
 * @returns {string}
 */
function getFileIcon(fileName) {
    const ext = fileName.split('.').pop().toLowerCase();
    const iconMap = {
        'jpg': 'bi-file-image text-success',
        'jpeg': 'bi-file-image text-success',
        'png': 'bi-file-image text-success',
        'gif': 'bi-file-image text-success',
        'svg': 'bi-file-image text-success',
        'pdf': 'bi-file-pdf text-danger',
        'doc': 'bi-file-word text-primary',
        'docx': 'bi-file-word text-primary',
        'xls': 'bi-file-excel text-success',
        'xlsx': 'bi-file-excel text-success',
        'ppt': 'bi-file-ppt text-warning',
        'pptx': 'bi-file-ppt text-warning',
        'zip': 'bi-file-zip text-info',
        'rar': 'bi-file-zip text-info',
        '7z': 'bi-file-zip text-info',
        'js': 'bi-file-code text-warning',
        'html': 'bi-file-code text-warning',
        'css': 'bi-file-code text-warning',
        'json': 'bi-file-code text-warning',
        'xml': 'bi-file-code text-warning',
        'mp4': 'bi-file-play text-danger',
        'avi': 'bi-file-play text-danger',
        'mov': 'bi-file-play text-danger',
        'mp3': 'bi-file-music text-info',
        'wav': 'bi-file-music text-info',
        'flac': 'bi-file-music text-info'
    };
    return iconMap[ext] || 'bi-file-earmark text-secondary';
}

/**
 * Show a full screen progress overlay
 * @param {string} message 
 */
function showProgressOverlay(message = '处理中...') {
    let overlay = document.getElementById('progressOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'progressOverlay';
        // 使用自定义类名避免被 Bootstrap 逻辑误删或产生冲突，但保留背景样式
        overlay.className = 'custom-progress-overlay d-flex align-items-center justify-content-center flex-column';
        overlay.style.position = 'fixed';
        overlay.style.top = '0';
        overlay.style.left = '0';
        overlay.style.width = '100vw';
        overlay.style.height = '100vh';
        overlay.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
        overlay.style.zIndex = '11000'; // 确保在 Bootstrap Modal (1050) 之上
        overlay.innerHTML = `
            <div class="spinner-border text-light mb-2" role="status">
                <span class="visually-hidden">Loading...</span>
            </div>
            <div class="text-white fw-bold">${message}</div>
        `;
        document.body.appendChild(overlay);
    } else {
        overlay.querySelector('div:last-child').textContent = message;
    }
    document.body.style.overflow = 'hidden';
}

/**
 * Hide the progress overlay
 */
function hideProgressOverlay() {
    const overlay = document.getElementById('progressOverlay');
    if (overlay) {
        overlay.remove();
    }
    
    // 强制清理可能残留的 Bootstrap 遮罩层
    const backdrops = document.querySelectorAll('.modal-backdrop');
    if (backdrops.length > 0) {
        backdrops.forEach(b => {
            // 如果不是我们自己的进度遮罩，且它处于显示状态，可能是 Bootstrap 的残留
            if (b.id !== 'progressOverlay') {
                b.remove();
            }
        });
    }

    document.body.classList.remove('modal-open');
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
}
