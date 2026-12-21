/**
 * 文件管理系统用户体验优化功能
 * 包含拖拽上传增强、实时文件预览、批量操作优化
 */

// 全局变量
let previewCache = new Map();
let batchOperations = null;

/**
 * 改进的拖拽上传功能增强
 */
class EnhancedDragDrop {
    constructor() {
        this.dragCounter = 0;
        this.filePreviews = new Map();
        this.maxFileSize = 100 * 1024 * 1024; // 100MB
        this.maxTotalSize = 500 * 1024 * 1024; // 500MB
        this.maxFileCount = 50; // 最多50个文件
    }

    initialize() {
        const dragDropArea = document.getElementById('dragDropArea');
        const dragDropOverlay = document.getElementById('dragDropOverlay');

        if (!dragDropArea || !dragDropOverlay) {
            console.warn('拖拽上传元素未找到');
            return;
        }

        // 增强的拖拽事件处理
        dragDropArea.addEventListener('dragenter', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.dragCounter++;
            this.updateDragDropState(true, e);
        });

        dragDropArea.addEventListener('dragleave', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.dragCounter--;
            if (this.dragCounter <= 0) {
                this.dragCounter = 0;
                this.updateDragDropState(false, e);
            }
        });

        dragDropArea.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.stopPropagation();
            // 添加实时反馈
            this.updateDragDropState(true, e);
        });

        dragDropArea.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.dragCounter = 0;
            this.updateDragDropState(false, e);

            if (this.isProcessingDrop) return;
            this.isProcessingDrop = true;

            const files = Array.from(e.dataTransfer.files);
            this.handleDroppedFilesWithPreview(files).finally(() => {
                // 延迟重置标志位，防止快速重复触发
                setTimeout(() => {
                    this.isProcessingDrop = false;
                }, 1000);
            });
        });

    }

    updateDragDropState(isDragging, event) {
        const dragDropOverlay = document.getElementById('dragDropOverlay');
        const dragDropArea = document.getElementById('dragDropArea');

        if (isDragging) {
            // 实时显示拖拽状态
            dragDropOverlay.style.display = 'flex';
            dragDropArea.classList.add('drag-over');

            // 更新拖拽提示文本
            const dragDropContent = dragDropOverlay.querySelector('.drag-drop-content h5');
            if (dragDropContent) {
                const files = event.dataTransfer ? event.dataTransfer.files.length : 0;
                dragDropContent.textContent = files > 0 ? `拖拽 ${files} 个文件到此处上传` : '拖拽文件到此处上传';
            }
        } else {
            dragDropOverlay.style.display = 'none';
            dragDropArea.classList.remove('drag-over');
        }
    }

    async handleDroppedFilesWithPreview(files) {

        // 检查用户权限
        if (!userPermissions || !userPermissions.canUpload) {
            showToast('您没有上传文件的权限', 'error');
            return;
        }

        // 验证文件数量
        if (files.length > this.maxFileCount) {
            showToast(`一次最多只能上传${this.maxFileCount}个文件`, 'warning');
            return;
        }

        // 验证文件大小
        let totalSize = 0;
        for (let file of files) {
            totalSize += file.size;
            if (file.size > this.maxFileSize) {
                showToast(`文件 "${file.name}" 超过${this.formatFileSize(this.maxFileSize)}限制`, 'warning');
                return;
            }
        }

        if (totalSize > this.maxTotalSize) {
            showToast(`文件总大小不能超过${this.formatFileSize(this.maxTotalSize)}`, 'warning');
            return;
        }

        // 显示带预览的上传确认对话框
        await this.showUploadConfirmationWithPreview(files);
    }

    async showUploadConfirmationWithPreview(files) {
        // 保存当前文件列表
        this.currentFiles = Array.from(files);

        // 计算总大小
        const totalSize = this.currentFiles.reduce((acc, file) => acc + file.size, 0);

        // 移除可能存在的旧模态框
        const existingModal = document.getElementById('uploadPreviewModal');
        if (existingModal) {
            const existingInstance = bootstrap.Modal.getInstance(existingModal);
            if (existingInstance) {
                existingInstance.hide();
            }
            if (existingModal.parentNode) {
                existingModal.parentNode.removeChild(existingModal);
            }
        }

        // 创建模态框HTML结构
        const modal = document.createElement('div');
        modal.className = 'modal fade';
        modal.id = 'uploadPreviewModal';
        modal.innerHTML = `
            <div class="modal-dialog modal-lg">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">
                            <i class="bi bi-cloud-upload me-2"></i>确认上传文件
                        </h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body">
                        <div class="alert alert-info">
                            <strong>上传信息：</strong>
                            将上传 <span id="previewFileCount">${this.currentFiles.length}</span> 个文件到 <strong>${currentPath === 'root' ? '根目录' : currentPath}</strong>
                            <br>总大小：<span id="previewTotalSize">${this.formatFileSize(totalSize)}</span>
                        </div>
                        
                        <div class="file-preview-container" id="filePreviewContainer" style="max-height: 400px; overflow-y: auto;">
                            <!-- 文件列表将通过 JS 动态插入 -->
                            <div class="text-center py-5">
                                <div class="spinner-border text-primary" role="status">
                                    <span class="visually-hidden">加载预览...</span>
                                </div>
                                <p class="mt-2 text-muted">正在生成文件预览...</p>
                            </div>
                        </div>
                        
                        <div class="upload-options mt-3">
                            <div class="form-check">
                                <input class="form-check-input" type="checkbox" id="autoRename" checked>
                                <label class="form-check-label" for="autoRename">
                                    自动重命名重复文件
                                </label>
                            </div>
                            <div class="form-check">
                                <input class="form-check-input" type="checkbox" id="skipExisting">
                                <label class="form-check-label" for="skipExisting">
                                    跳过已存在的文件
                                </label>
                            </div>
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                            <i class="bi bi-x-circle me-1"></i>取消
                        </button>
                        <button type="button" class="btn btn-primary" id="confirmUploadWithPreviewBtn">
                            <i class="bi bi-cloud-upload me-1"></i>开始上传
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        const modalInstance = new bootstrap.Modal(modal);
        modalInstance.show();

        // 异步渲染文件预览列表
        this.renderPreviewList();

        // 绑定确认上传按钮事件
        document.getElementById('confirmUploadWithPreviewBtn').onclick = async () => {
            const autoRename = document.getElementById('autoRename').checked;
            const skipExisting = document.getElementById('skipExisting').checked;

            if (this.currentFiles.length === 0) {
                showToast('没有可上传的文件', 'warning');
                return;
            }

            // 隐藏确认模态框
            modalInstance.hide();
            
            // 执行上传
            await this.performEnhancedUpload(this.currentFiles, { autoRename, skipExisting });
        };

        // 清理 - 在模态框完全隐藏后移除DOM
        modal.addEventListener('hidden.bs.modal', () => {
            if (modal.parentNode) {
                modal.parentNode.removeChild(modal);
            }
            this.currentFiles = []; // 清空文件列表
        });
    }

    async renderPreviewList() {
        const container = document.getElementById('filePreviewContainer');
        if (!container) return;

        if (this.currentFiles.length === 0) {
            container.innerHTML = '<div class="text-center py-5 text-muted">没有文件</div>';
            return;
        }

        // 生成所有预览
        const previews = await this.generateFilePreviews(this.currentFiles);

        const fileListHtml = this.currentFiles.map((file, index) => `
            <div class="file-preview-item d-flex justify-content-between align-items-center py-2 border-bottom">
                <div class="d-flex align-items-center">
                    <div class="file-preview-thumbnail me-3">
                        ${previews[index]}
                    </div>
                    <div>
                        <div class="fw-semibold text-truncate" style="max-width: 250px;" title="${file.name}">
                            ${file.name}
                        </div>
                        <small class="text-muted">
                            ${this.formatFileSize(file.size)} • ${this.getFileTypeDescription(file.type)}
                        </small>
                    </div>
                </div>
                <div class="file-actions">
                    ${this.getFileActionButtons(file, index)}
                </div>
            </div>
        `).join('');

        container.innerHTML = fileListHtml;
    }

    // 预览单个文件（大图预览或其他）
    previewFile(index) {
        const file = this.currentFiles[index];
        if (!file) return;

        // 简单实现：如果是图片，在新窗口打开
        if (file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = (e) => {
                const win = window.open('');
                win.document.write(`<img src="${e.target.result}" style="max-width: 100%; height: auto;">`);
            };
            reader.readAsDataURL(file);
        } else {
            showToast(`暂不支持预览 ${file.type} 类型的文件`, 'info');
        }
    }

    // 移除单个文件
    removeFile(index) {
        this.currentFiles.splice(index, 1);

        // 更新统计信息
        const totalSize = this.currentFiles.reduce((acc, file) => acc + file.size, 0);
        const countSpan = document.getElementById('previewFileCount');
        const sizeSpan = document.getElementById('previewTotalSize');

        if (countSpan) countSpan.textContent = this.currentFiles.length;
        if (sizeSpan) sizeSpan.textContent = this.formatFileSize(totalSize);

        // 重新渲染列表
        this.renderPreviewList();
    }

    async generateFilePreviews(files) {
        const previews = [];

        for (const file of files) {
            let preview = '';

            if (previewCache.has(file.name + file.size)) {
                preview = previewCache.get(file.name + file.size);
            } else {
                preview = await this.createFilePreview(file);
                previewCache.set(file.name + file.size, preview);
            }

            previews.push(preview);
        }

        return previews;
    }

    async createFilePreview(file) {
        return new Promise((resolve) => {
            if (file.type.startsWith('image/')) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    resolve(`<img src="${e.target.result}" class="img-thumbnail" style="width: 60px; height: 60px; object-fit: cover;">`);
                };
                reader.readAsDataURL(file);
            } else if (file.type === 'application/pdf') {
                resolve(`<div class="pdf-preview" style="width: 60px; height: 60px; background: #ff5252; display: flex; align-items: center; justify-content: center; border-radius: 4px;">
                    <i class="bi bi-file-earmark-pdf text-white" style="font-size: 24px;"></i>
                </div>`);
            } else if (file.type.includes('text/') || file.type === 'application/json') {
                resolve(`<div class="text-preview" style="width: 60px; height: 60px; background: #4caf50; display: flex; align-items: center; justify-content: center; border-radius: 4px;">
                    <i class="bi bi-file-earmark-text text-white" style="font-size: 24px;"></i>
                </div>`);
            } else if (file.type.includes('video/')) {
                resolve(`<div class="video-preview" style="width: 60px; height: 60px; background: #2196f3; display: flex; align-items: center; justify-content: center; border-radius: 4px;">
                    <i class="bi bi-play-circle text-white" style="font-size: 24px;"></i>
                </div>`);
            } else if (file.type.includes('audio/')) {
                resolve(`<div class="audio-preview" style="width: 60px; height: 60px; background: #9c27b0; display: flex; align-items: center; justify-content: center; border-radius: 4px;">
                    <i class="bi bi-music-note text-white" style="font-size: 24px;"></i>
                </div>`);
            } else {
                resolve(`<div class="default-preview" style="width: 60px; height: 60px; background: #607d8b; display: flex; align-items: center; justify-content: center; border-radius: 4px;">
                    <i class="bi bi-file-earmark text-white" style="font-size: 24px;"></i>
                </div>`);
            }
        });
    }

    getFileActionButtons(file, index) {
        return `
            <button type="button" class="btn btn-sm btn-outline-secondary" onclick="enhancedDragDrop.previewFile('${index}')" title="预览">
                <i class="bi bi-eye"></i>
            </button>
            <button type="button" class="btn btn-sm btn-outline-danger" onclick="enhancedDragDrop.removeFile(${index})" title="移除">
                <i class="bi bi-trash"></i>
            </button>
        `;
    }

    getFileTypeDescription(type) {
        if (type.startsWith('image/')) return '图片';
        if (type.startsWith('video/')) return '视频';
        if (type.startsWith('audio/')) return '音频';
        if (type.includes('text/') || type === 'application/json') return '文本';
        if (type === 'application/pdf') return 'PDF文档';
        if (type.includes('zip') || type.includes('rar') || type.includes('7z')) return '压缩包';
        return '其他文件';
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    async performEnhancedUpload(files, options) {
        // 显示上传进度遮罩层
        this.showUploadProgressWithDetails(files.length);
        
        const formData = new FormData();
        formData.append('path', currentPath);
        formData.append('autoRename', options.autoRename);
        formData.append('skipExisting', options.skipExisting);
        
        // 添加所有文件到FormData
        for (let file of files) {
            formData.append('files', file);
        }
        
        let successFiles = [];
        let failedFiles = [];
        
        try {
            const baseUrl = window.location.origin;
            const response = await fetch(baseUrl + '/files/upload', {
                method: 'POST',
                body: formData,
                credentials: 'include'
            });
            
            const data = await response.json();
            
            // 兼容直接返回和 successResponse 包装的情况
            const responseData = data.data || data;
            
            if (data.success) {
                // 上传成功，显示成功文件列表
                successFiles = files.map(file => file.name);
                this.showUploadResult('success', successFiles, failedFiles);
                loadFileList(currentPath);
                loadFileTree();
            } else {
                // 上传失败，显示失败文件列表
                failedFiles = files.map(file => ({ name: file.name, error: data.message }));
                this.showUploadResult('error', successFiles, failedFiles);
            }
        } catch (error) {
            console.error('增强上传失败:', error);
            // 网络错误或其他异常，显示失败文件列表
            failedFiles = files.map(file => ({ name: file.name, error: error.message }));
            this.showUploadResult('error', [], failedFiles);
        } finally {
            // 确保遮罩层被关闭
            this.hideUploadProgress();
        }
    }
    
    showUploadProgressWithDetails(fileCount) {
        // 清理旧的模态框
        const existingModal = document.getElementById('uploadProgressModal');
        if (existingModal) {
            const existingInstance = bootstrap.Modal.getInstance(existingModal);
            if (existingInstance) {
                existingInstance.hide();
            }
            // 等待动画完成后移除
            setTimeout(() => {
                if (existingModal.parentNode) {
                    existingModal.parentNode.removeChild(existingModal);
                }
            }, 300);
        }
        
        // 创建带详细信息的进度模态框
        const modal = document.createElement('div');
        modal.className = 'modal fade';
        modal.id = 'uploadProgressModal';
        modal.setAttribute('data-bs-backdrop', 'static'); // 防止点击背景关闭
        modal.setAttribute('data-bs-keyboard', 'false');  // 防止ESC关闭
        modal.innerHTML = `
            <div class="modal-dialog">
                <div class="modal-content">
                    <div class="modal-header bg-primary text-white">
                        <h5 class="modal-title">
                            <i class="bi bi-cloud-upload me-2"></i>文件上传中...
                        </h5>
                    </div>
                    <div class="modal-body">
                        <div class="text-center mb-3">
                            <div class="spinner-border text-primary" role="status">
                                <span class="visually-hidden">上传中...</span>
                            </div>
                        </div>
                        
                        <div class="progress mb-3">
                            <div class="progress-bar progress-bar-striped progress-bar-animated" 
                                 id="uploadProgressBar" 
                                 role="progressbar" 
                                 style="width: 0%"></div>
                        </div>
                        
                        <div class="upload-details">
                            <div class="row text-center">
                                <div class="col-6">
                                    <div class="border rounded p-2">
                                        <div class="h5 mb-0" id="uploadedCount">0</div>
                                        <small class="text-muted">已上传</small>
                                    </div>
                                </div>
                                <div class="col-6">
                                    <div class="border rounded p-2">
                                        <div class="h5 mb-0" id="totalCount">${fileCount}</div>
                                        <small class="text-muted">总计</small>
                                    </div>
                                </div>
                            </div>
                            
                            <div class="mt-3">
                                <h6 class="text-center">正在上传:</h6>
                                <div class="upload-file-list" id="uploadFileList" style="max-height: 200px; overflow-y: auto;">
                                    <!-- 文件列表将动态插入 -->
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        // 保存实例引用
        this.uploadProgressInstance = new bootstrap.Modal(modal, {
            backdrop: 'static',
            keyboard: false
        });
        this.uploadProgressInstance.show();
        
        // 绑定模态框隐藏事件，确保DOM被清理
        modal.addEventListener('hidden.bs.modal', () => {
            if (modal.parentNode) {
                modal.parentNode.removeChild(modal);
            }
        });
        
        // 初始化文件列表显示
        this.updateUploadFileList();
    }
    
    updateUploadProgress(current, total) {
        const progressBar = document.getElementById('uploadProgressBar');
        const uploadedCountEl = document.getElementById('uploadedCount');
        
        if (progressBar && uploadedCountEl) {
            const percentage = Math.round((current / total) * 100);
            progressBar.style.width = `${percentage}%`;
            uploadedCountEl.textContent = current;
        }
    }
    
    updateUploadFileList() {
        const fileListEl = document.getElementById('uploadFileList');
        if (fileListEl && this.currentFiles) {
            const fileListHtml = this.currentFiles.map((file, index) => `
                <div class="d-flex align-items-center py-1 border-bottom">
                    <div class="file-icon me-2">
                        <i class="bi bi-file-earmark"></i>
                    </div>
                    <div class="flex-grow-1 text-truncate">
                        <small class="text-truncate d-block">${file.name}</small>
                        <small class="text-muted">${this.formatFileSize(file.size)}</small>
                    </div>
                    <div class="file-status" id="fileStatus-${index}">
                        <span class="badge bg-secondary">等待</span>
                    </div>
                </div>
            `).join('');
            
            fileListEl.innerHTML = fileListHtml;
        }
    }
    
    updateFileStatus(index, status) {
        const statusEl = document.getElementById(`fileStatus-${index}`);
        if (statusEl) {
            switch (status) {
                case 'uploading':
                    statusEl.innerHTML = '<span class="badge bg-primary">上传中</span>';
                    break;
                case 'success':
                    statusEl.innerHTML = '<span class="badge bg-success">成功</span>';
                    break;
                case 'error':
                    statusEl.innerHTML = '<span class="badge bg-danger">失败</span>';
                    break;
                default:
                    statusEl.innerHTML = '<span class="badge bg-secondary">等待</span>';
            }
        }
    }
    
    showUploadResult(type, successFiles, failedFiles) {
        // 创建结果模态框
        const modal = document.createElement('div');
        modal.className = 'modal fade';
        modal.id = 'uploadResultModal';
        modal.innerHTML = `
            <div class="modal-dialog modal-lg">
                <div class="modal-content">
                    <div class="modal-header ${type === 'success' ? 'bg-success' : 'bg-danger'} text-white">
                        <h5 class="modal-title">
                            <i class="bi ${type === 'success' ? 'bi-check-circle' : 'bi-exclamation-triangle'} me-2"></i>
                            上传${type === 'success' ? '成功' : '失败'}
                        </h5>
                        <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body">
                        ${type === 'success' ? `
                            <div class="alert alert-success">
                                <i class="bi bi-check-circle me-2"></i>
                                <strong>上传完成!</strong> 成功上传 ${successFiles.length} 个文件
                            </div>
                        ` : `
                            <div class="alert alert-danger">
                                <i class="bi bi-exclamation-triangle me-2"></i>
                                <strong>上传失败!</strong> ${failedFiles.length} 个文件上传失败
                            </div>
                        `}
                        
                        ${successFiles.length > 0 ? `
                            <div class="mb-3">
                                <h6><i class="bi bi-check-circle-fill text-success me-2"></i>成功文件列表:</h6>
                                <div class="border rounded p-2" style="max-height: 200px; overflow-y: auto;">
                                    ${successFiles.map(name => `
                                        <div class="d-flex align-items-center py-1 border-bottom">
                                            <i class="bi bi-file-earmark-text text-success me-2"></i>
                                            <span class="text-truncate flex-grow-1">${name}</span>
                                            <span class="badge bg-success">成功</span>
                                        </div>
                                    `).join('')}
                                </div>
                            </div>
                        ` : ''}
                        
                        ${failedFiles.length > 0 ? `
                            <div>
                                <h6><i class="bi bi-x-circle-fill text-danger me-2"></i>失败文件列表:</h6>
                                <div class="border rounded p-2" style="max-height: 200px; overflow-y: auto;">
                                    ${failedFiles.map(file => `
                                        <div class="d-flex align-items-center py-1 border-bottom">
                                            <i class="bi bi-file-earmark-x text-danger me-2"></i>
                                            <span class="text-truncate flex-grow-1">${file.name}</span>
                                            <span class="badge bg-danger" title="${file.error}">失败</span>
                                        </div>
                                    `).join('')}
                                </div>
                            </div>
                        ` : ''}
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-primary" data-bs-dismiss="modal">确定</button>
                    </div>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        const modalInstance = new bootstrap.Modal(modal);
        modalInstance.show();
        
        // 关键修复：在结果模态框显示时，隐藏进度模态框
        this.hideUploadProgress();
        
        // 记录操作历史
        this.recordUploadHistory(successFiles, failedFiles);
        
        // 清理DOM
        modal.addEventListener('hidden.bs.modal', () => {
            if (document.body.contains(modal)) {
                document.body.removeChild(modal);
            }
        });
    }
    
    recordUploadHistory(successFiles, failedFiles) {
        // 构建操作历史对象
        const operation = {
            type: 'upload',
            itemCount: successFiles.length + failedFiles.length,
            sourcePath: currentPath,
            successCount: successFiles.length,
            failedCount: failedFiles.length,
            status: failedFiles.length === 0 ? 'success' : (successFiles.length > 0 ? 'partial' : 'failed'),
            timestamp: new Date(),
            details: {
                success: failedFiles.length === 0,
                successCount: successFiles.length,
                failedCount: failedFiles.length,
                successFiles: successFiles,
                failedFiles: failedFiles
            }
        };

        // 使用操作历史管理器记录
        if (window.operationHistory) {
            window.operationHistory.addOperation(operation);
        } else {
            console.warn('操作历史管理器未初始化');
        }
    }
    
    hideUploadProgress() {
        // 隐藏和清理上传进度模态框
        const progressModal = document.getElementById('uploadProgressModal');
        if (progressModal) {
            const modalInstance = bootstrap.Modal.getInstance(progressModal);
            if (modalInstance) {
                modalInstance.hide();
            }
            
            // 在模态框完全隐藏后移除DOM
            progressModal.addEventListener('hidden.bs.modal', () => {
                if (progressModal.parentNode) {
                    progressModal.parentNode.removeChild(progressModal);
                }
            }, { once: true });
        }
        
        // 重置上传进度实例
        if (this.uploadProgressInstance) {
            this.uploadProgressInstance = null;
        }
    }
}

/**
 * 增强的批量操作类
 */
class EnhancedBatchOperations {
    constructor() {
        this.selectedItems = new Set();
        this.operationHistory = [];
        this.maxBatchSize = 100;
    }

    initialize() {
        this.bindBatchEvents();
        this.createBatchOperationUI();
    }

    bindBatchEvents() {
        // 监听选择状态变化
        document.addEventListener('selectionChanged', (e) => {
            this.updateBatchOperationButtons();
        });

        // 键盘快捷键支持
        document.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.metaKey) {
                switch (e.key) {
                    case 'a':
                        e.preventDefault();
                        this.selectAll();
                        break;
                    case 'd':
                        e.preventDefault();
                        this.batchDownload();
                        break;
                    case 'Delete':
                        e.preventDefault();
                        this.batchDelete();
                        break;
                }
            }
        });
    }

    createBatchOperationUI() {
        // 创建批量操作工具栏
        const toolbar = document.createElement('div');
        toolbar.className = 'batch-operation-toolbar';

        // 根据用户权限动态生成批量操作按钮
        const perms = (typeof userPermissions !== 'undefined') ? userPermissions : null;
        const isAdmin = perms && perms.role === 'admin';
        const canDownload = perms && (isAdmin || perms.canDownload);
        const canDelete = perms && (isAdmin || perms.canDelete);
        const canUpload = perms && (isAdmin || perms.canUpload);

        // 始终允许的选择类按钮
        let batchButtonsHtml = `
                    <button class="btn btn-sm btn-outline-primary" onclick="enhancedBatchOps.selectAll()" title="全选 (Ctrl+A)">
                        <i class="bi bi-check-all"></i> 全选
                    </button>
                    <button class="btn btn-sm btn-outline-secondary" onclick="enhancedBatchOps.selectNone()" title="取消选择">
                        <i class="bi bi-x-square"></i> 取消
                    </button>`;

        // 如果权限信息已加载，则按权限过滤操作按钮
        // 未加载权限时，暂时显示全部按钮，由后端再做最终校验
        if (!perms) {
            batchButtonsHtml += `
                    <button class="btn btn-sm btn-outline-success" onclick="enhancedBatchOps.batchDownload()" title="批量下载 (Ctrl+D)">
                        <i class="bi bi-download"></i> 下载
                    </button>
                    <button class="btn btn-sm btn-outline-info" onclick="enhancedBatchOps.batchMove()" title="批量移动">
                        <i class="bi bi-arrow-right-circle"></i> 移动
                    </button>
                    <button class="btn btn-sm btn-outline-warning" onclick="enhancedBatchOps.batchCopy()" title="批量复制">
                        <i class="bi bi-files"></i> 复制
                    </button>
                    <button class="btn btn-sm btn-outline-danger" onclick="enhancedBatchOps.batchDelete()" title="批量删除">
                        <i class="bi bi-trash"></i> 删除
                    </button>
                    <button class="btn btn-sm btn-outline-dark" onclick="enhancedBatchOps.createZip()" title="打包下载">
                        <i class="bi bi-file-zip"></i> 打包
                    </button>`;
        } else {
            // 批量下载 / 打包：需要下载权限
            if (canDownload) {
                batchButtonsHtml += `
                    <button class="btn btn-sm btn-outline-success" onclick="enhancedBatchOps.batchDownload()" title="批量下载 (Ctrl+D)">
                        <i class="bi bi-download"></i> 下载
                    </button>
                    <button class="btn btn-sm btn-outline-dark" onclick="enhancedBatchOps.createZip()" title="打包下载">
                        <i class="bi bi-file-zip"></i> 打包
                    </button>`;
            }

            // 批量复制：需要具备上传能力
            if (canUpload) {
                batchButtonsHtml += `
                    <button class="btn btn-sm btn-outline-warning" onclick="enhancedBatchOps.batchCopy()" title="批量复制">
                        <i class="bi bi-files"></i> 复制
                    </button>`;
            }

            // 批量移动：通常需要删除 + 上传权限
            if (canUpload && canDelete) {
                batchButtonsHtml += `
                    <button class="btn btn-sm btn-outline-info" onclick="enhancedBatchOps.batchMove()" title="批量移动">
                        <i class="bi bi-arrow-right-circle"></i> 移动
                    </button>`;
            }

            // 批量删除：需要删除权限
            if (canDelete) {
                batchButtonsHtml += `
                    <button class="btn btn-sm btn-outline-danger" onclick="enhancedBatchOps.batchDelete()" title="批量删除">
                        <i class="bi bi-trash"></i> 删除
                    </button>`;
            }
        }

        toolbar.innerHTML = `
            <div class="d-flex justify-content-between align-items-center p-2 bg-light border rounded">
                <div class="batch-info">
                    <span class="badge bg-primary" id="selectedCount">0</span> 个项目已选择
                </div>
                <div class="batch-actions">
                    ${batchButtonsHtml}
                </div>
            </div>
        `;

        // 插入到文件列表上方
        const fileContainer = document.querySelector('.file-list-container');
        if (fileContainer) {
            fileContainer.parentNode.insertBefore(toolbar, fileContainer);
        }
    }

    updateBatchOperationButtons() {
        const count = this.selectedItems.size;
        const selectedCountEl = document.getElementById('selectedCount');
        const buttons = document.querySelectorAll('.batch-actions button');

        if (selectedCountEl) {
            selectedCountEl.textContent = count;
        }

        // 更新按钮状态
        buttons.forEach(button => {
            button.disabled = count === 0;
        });
    }

    selectAll() {
        const checkboxes = document.querySelectorAll('.file-checkbox');
        checkboxes.forEach(checkbox => {
            if (!checkbox.disabled) {
                checkbox.checked = true;
                this.selectedItems.add(checkbox.value);
            }
        });
        this.updateBatchOperationButtons();
        this.updateSelectionDisplay();
    }

    selectNone() {
        this.selectedItems.clear();
        const checkboxes = document.querySelectorAll('.file-checkbox:checked');
        checkboxes.forEach(checkbox => {
            checkbox.checked = false;
        });
        this.updateBatchOperationButtons();
        this.updateSelectionDisplay();
    }

    async batchDownload() {
        if (this.selectedItems.size === 0) {
            showToast('请先选择要下载的文件', 'warning');
            return;
        }

        const files = Array.from(this.selectedItems).filter(item => {
            const type = item.dataset ? item.dataset.type : 'file'; // 需要从实际选择项获取
            return type === 'file';
        });

        if (files.length === 0) {
            showToast('批量下载仅支持文件，请逐个下载目录', 'warning');
            return;
        }

        if (files.length > 50) {
            showToast('批量下载最多支持50个文件，请减少选择数量', 'warning');
            return;
        }

        await this.performBatchDownload(files);
    }

    async performBatchDownload(files) {
        // 显示下载进度
        this.showBatchProgress('下载', files.length);

        try {
            let successCount = 0;
            let failCount = 0;

            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                try {
                    const response = await fetch(`/files/download?path=${encodeURIComponent(currentPath)}&file=${encodeURIComponent(file)}`);

                    if (response.ok) {
                        const blob = await response.blob();
                        const url = window.URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = file;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        window.URL.revokeObjectURL(url);

                        successCount++;
                    } else {
                        failCount++;
                    }
                } catch (error) {
                    console.error('下载文件失败:', file, error);
                    failCount++;
                }

                this.updateBatchProgress(i + 1, files.length);
            }

            showToast(`下载完成：成功 ${successCount} 个，失败 ${failCount} 个`, successCount > failCount ? 'success' : 'warning');

        } catch (error) {
            showToast('批量下载失败: ' + error.message, 'error');
        } finally {
            this.hideBatchProgress();
        }
    }

    async createZip() {
        if (this.selectedItems.size === 0) {
            showToast('请先选择要打包的文件', 'warning');
            return;
        }

        const items = Array.from(this.selectedItems);

        // 显示打包进度
        this.showBatchProgress('打包', 1);

        try {
            const baseUrl = window.location.origin;
            const response = await fetch(baseUrl + '/files/createZip', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    items: items,
                    path: currentPath,
                    zipName: `archive_${new Date().getTime()}.zip`
                })
            });

            const data = await response.json();

            if (data.success) {
                showToast('打包成功，开始下载...', 'success');
                // 触发下载
                const a = document.createElement('a');
                a.href = data.downloadUrl;
                a.download = data.filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            } else {
                showToast('打包失败: ' + data.message, 'error');
            }
        } catch (error) {
            showToast('打包失败: ' + error.message, 'error');
        } finally {
            this.hideBatchProgress();
        }
    }

    showBatchProgress(operation, total) {
        const modal = document.createElement('div');
        modal.className = 'modal fade';
        modal.id = 'batchProgressModal';
        modal.innerHTML = `
            <div class="modal-dialog">
                <div class="modal-content">
                    <div class="modal-body text-center">
                        <div class="spinner-border text-primary mb-3" role="status">
                            <span class="visually-hidden">处理中...</span>
                        </div>
                        <h5>批量${operation}中...</h5>
                        <div class="progress mb-3">
                            <div class="progress-bar" id="batchProgressBar" role="progressbar" style="width: 0%"></div>
                        </div>
                        <p class="text-muted mb-0" id="batchStatus">正在处理...</p>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        const modalInstance = new bootstrap.Modal(modal);
        modalInstance.show();
    }

    updateBatchProgress(current, total) {
        const progressBar = document.getElementById('batchProgressBar');
        const statusText = document.getElementById('batchStatus');

        if (progressBar) {
            const percentage = (current / total) * 100;
            progressBar.style.width = percentage + '%';
            progressBar.setAttribute('aria-valuenow', percentage);
        }

        if (statusText) {
            statusText.textContent = `正在处理第 ${current} / ${total} 个项目...`;
        }
    }

    hideBatchProgress() {
        const modal = document.getElementById('batchProgressModal');
        if (modal) {
            const modalInstance = bootstrap.Modal.getInstance(modal);
            if (modalInstance) {
                modalInstance.hide();
            }
            setTimeout(() => {
                if (modal.parentNode) {
                    modal.parentNode.removeChild(modal);
                }
            }, 300);
        }
    }

    updateSelectionDisplay() {
        // 更新选中项的视觉反馈
        const rows = document.querySelectorAll('.file-row');
        rows.forEach(row => {
            const checkbox = row.querySelector('.file-checkbox');
            if (checkbox && checkbox.checked) {
                row.classList.add('table-primary');
            } else {
                row.classList.remove('table-primary');
            }
        });
    }

    // 批量移动和复制功能（需要后端支持）
    batchMove() {
        // 严格检查modify权限（移动需要modify权限）
        if (!userPermissions || (!userPermissions.canModify && userPermissions.role !== 'admin')) {
            showToast('您没有批量移动的权限（需要modify权限）', 'error');
            return;
        }
        if (typeof enhancedBatchOps !== 'undefined' && enhancedBatchOps.batchMove) {
            enhancedBatchOps.batchMove();
        } else {
            showToast('批量移动功能加载中...', 'info');
        }
    }

    batchCopy() {
        // 严格检查modify权限（复制需要modify权限）
        if (!userPermissions || (!userPermissions.canModify && userPermissions.role !== 'admin')) {
            showToast('您没有批量复制的权限（需要modify权限）', 'error');
            return;
        }
        if (typeof enhancedBatchOps !== 'undefined' && enhancedBatchOps.batchCopy) {
            enhancedBatchOps.batchCopy();
        } else {
            showToast('批量复制功能加载中...', 'info');
        }
    }

    batchDelete() {
        // ✅ 严格检查delete权限（需要permissions.delete配置）
        if (!userPermissions || (!userPermissions.canDelete && userPermissions.role !== 'admin')) {
            showToast('您没有批量删除的权限', 'error');
            return;
        }
        
        // ✅ 检查用户是否有delete权限的路径配置
        const deletePaths = userPermissions?.deletePaths || [];
        if (deletePaths.length === 0 && userPermissions?.role !== 'admin') {
            showToast('您没有配置任何删除权限的目录', 'error');
            return;
        }

        if (typeof enhancedBatchOps !== 'undefined' && enhancedBatchOps.batchDelete) {
            enhancedBatchOps.batchDelete();
        } else {
            showToast('批量删除功能加载中...', 'info');
        }
    }
}

// 初始化增强功能
let enhancedDragDrop = null;
let enhancedBatchOps = null;

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', function () {
    // 延迟初始化，确保其他脚本已加载
    setTimeout(() => {
        try {
            enhancedDragDrop = new EnhancedDragDrop();
            enhancedDragDrop.initialize();

            enhancedBatchOps = new EnhancedBatchOperations();
            enhancedBatchOps.initialize();

        } catch (error) {
            console.error('初始化用户体验优化功能失败:', error);
        }
    }, 1000);
});

// 导出到全局作用域
window.enhancedDragDrop = enhancedDragDrop;
window.enhancedBatchOps = enhancedBatchOps;
