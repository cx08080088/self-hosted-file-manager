/**
 * 批量操作增强功能
 * 提供统一的批量操作流程：确认对话框、进度提示、成功提示
 */

// 检查全局变量是否已存在，避免重复声明
// 由于 selectedItems 可能在主页面中已经用 let 声明，这里不再重复声明
// 直接使用已存在的 selectedItems 变量

/**
 * 统一的批量操作权限检查函数
 * @param {string} operationType - 操作类型: 'download' | 'delete' | 'move' | 'copy' | 'upload'
 * @returns {Object} - { hasPermission: boolean, reason: string }
 */
function checkBatchOperationPermission(operationType) {
    // 检查用户权限对象是否存在
    if (!window.userPermissions) {
        console.error('[权限检查] window.userPermissions 未找到');
        console.error('[权限检查] 请确保 loadUserPermissions() 已被调用并成功加载权限数据');
        console.error('[权限检查] 当前 window.userPermissions =', window.userPermissions);

        // 尝试检查是否有局部变量 userPermissions（兼容处理）
        if (typeof userPermissions !== 'undefined' && userPermissions) {
            window.userPermissions = userPermissions;
        } else {
            return {
                hasPermission: false,
                reason: '用户权限信息未加载，请刷新页面重试'
            };
        }
    }

    // 管理员拥有所有权限
    if (window.userPermissions.role === 'admin') {
        return { hasPermission: true, reason: '' };
    }

    // 根据操作类型检查权限
    const permissionMap = {
        'download': {
            flag: 'canDownload',
            paths: 'downloadPaths',
            name: '批量下载',
            required: 'download权限'
        },
        'delete': {
            flag: 'canDelete',
            paths: 'deletePaths',
            name: '批量删除',
            required: 'delete权限'
        },
        'move': {
            flag: 'canModify',
            paths: 'modifyPaths',
            name: '批量移动',
            required: 'modify权限'
        },
        'copy': {
            flag: 'canModify',
            paths: 'modifyPaths',
            name: '批量复制',
            required: 'modify权限'
        },
        'upload': {
            flag: 'canUpload',
            paths: 'uploadPaths',
            name: '批量上传',
            required: 'upload权限'
        }
    };

    const permission = permissionMap[operationType];
    if (!permission) {
        console.error(`[权限检查] 未知操作类型: ${operationType}`);
        return {
            hasPermission: false,
            reason: `未知操作类型: ${operationType}`
        };
    }

    // 检查权限标志
    if (!window.userPermissions[permission.flag]) {
        return {
            hasPermission: false,
            reason: `您没有${permission.name}的权限（需要${permission.required}）`
        };
    }

    // 检查权限路径配置
    const paths = window.userPermissions[permission.paths] || [];
    if (paths.length === 0) {
        return {
            hasPermission: false,
            reason: `您没有配置任何${permission.required}的目录`
        };
    }

    // 权限检查通过
    return { hasPermission: true, reason: '' };
}

/**
 * 显示批量删除确认对话框
 */
function showDeleteConfirmationDialog() {
    if (selectedItems.length === 0) {
        showToast('请选择要删除的项目', 'warning');
        return;
    }

    const itemList = selectedItems.map(item => `
        <div class="d-flex justify-content-between align-items-center py-1">
            <span class="text-truncate" style="max-width: 250px;" title="${item.name}">
                <i class="bi bi-${item.type === 'directory' ? 'folder-fill text-warning' : 'file-earmark-fill text-danger'} me-2"></i>${item.name}
            </span>
            <small class="text-muted">${item.type === 'directory' ? '目录' : '文件'}</small>
        </div>
    `).join('');

    const modal = document.createElement('div');
    modal.className = 'modal fade';
    modal.innerHTML = `
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
                <div class="modal-header bg-danger text-white">
                    <h5 class="modal-title">
                        <i class="bi bi-trash3 me-2"></i>
                        批量删除确认
                    </h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <div class="alert alert-danger">
                        <i class="bi bi-exclamation-triangle me-2"></i>
                        <strong>警告：</strong>
                        即将永久删除 ${selectedItems.length} 个项目，此操作不可恢复！
                    </div>

                    <div class="mb-3">
                        <h6><i class="bi bi-list-ul me-2"></i>将要删除的项目</h6>
                        <div class="border border-danger rounded p-2" style="max-height: 250px; overflow-y: auto;">
                            ${itemList}
                        </div>
                    </div>

                    <div class="alert alert-warning">
                        <i class="bi bi-shield-exclamation me-2"></i>
                        <strong>删除后果：</strong>
                        <ul class="mb-0 mt-2">
                            <li>所有选中的文件和目录将被永久删除</li>
                            <li>无法撤销此操作，请确保没有备份重要数据</li>
                            <li>删除完成后将自动刷新文件列表</li>
                        </ul>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                        <i class="bi bi-x-lg me-1"></i>取消
                    </button>
                    <button type="button" class="btn btn-danger" id="confirmDeleteBtn">
                        <i class="bi bi-trash3 me-1"></i>确认删除
                    </button>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    const bsModal = new bootstrap.Modal(modal);
    bsModal.show();

    // 绑定确认删除按钮事件
    document.getElementById('confirmDeleteBtn').onclick = () => {
        // 移除焦点以避免 aria-hidden 警告
        if (document.activeElement && document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
        bsModal.hide();
        performBatchDelete();
    };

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

/**
 * 执行批量删除
 */
async function performBatchDelete() {
    // 大批量删除确认
    if (selectedItems.length > 50 && typeof showLargeBatchOperationConfirm === 'function') {
        showLargeBatchOperationConfirm('delete', selectedItems.length, async () => {
            await executeBatchDelete();
        });
        return;
    }

    await executeBatchDelete();
}

// 执行批量删除的核心逻辑
async function executeBatchDelete() {
    // 【统一权限检查】使用统一的权限检查函数
    const permissionCheck = checkBatchOperationPermission('delete');
    if (!permissionCheck.hasPermission) {
        showToast(permissionCheck.reason, 'error');
        hideBatchOperationProgress();
        return;
    }

    // 显示删除进度
    if (selectedItems.length > 20 && typeof showEnhancedBatchOperationProgress === 'function') {
        showEnhancedBatchOperationProgress('批量删除', selectedItems.length);
    } else {
        showBatchOperationProgress('删除');
    }

    try {

        // 【改进】构建完整的item数据
        const items = selectedItems.map(item => ({
            name: item.name,
            path: item.path, // ✅ 添加path字段，用于权限验证
            type: item.type,
            size: item.size || 0
        }));

        // 发送删除请求
        const baseUrl = window.location.origin;
        const response = await fetch(baseUrl + '/files/delete', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify({
                items: items,
                path: currentPath
            })
        });

        // 【改进】处理HTTP错误状态码
        if (response.status === 403) {
            const errorData = await response.json();
            throw new Error(errorData.message || '权限不足：您没有删除这些项目的权限');
        }

        const result = await response.json();

        if (response.ok && result.success) {
            // 🔧 修复：正确解析服务器返回的数据结构
            const serverData = result.data || {};
            let successItems = serverData.successItems || [];
            let failedItems = serverData.failedItems || [];
            const successCount = serverData.successCount || successItems.length;
            const failedCount = serverData.failedCount || failedItems.length;
            
            // 🔍 调试信息：显示实际的删除结果
            console.log('🔍 批量删除结果统计:', {
                code: result.code,
                successCount,
                failedCount,
                totalSelected: selectedItems.length
            });
            

            // 🔧 修复：确保successItems和failedItems是数组格式
            if (!Array.isArray(successItems)) {
                console.warn('successItems不是数组格式,重置为空数组');
                successItems = [];
            }
            if (!Array.isArray(failedItems)) {
                console.warn('failedItems不是数组格式,重置为空数组');
                failedItems = [];
            }

            // 🔧 修复：处理特殊情况，当successItems和failedItems都为空时
            if (successItems.length === 0 && failedItems.length === 0) {
                console.warn('successItems和failedItems都为空,假设所有项目都成功删除');
                // 在这种情况下，我们认为所有项目都成功删除
                successItems = selectedItems.map(item => ({
                    name: item.name,
                    type: item.type,
                    path: item.path || (currentPath === 'root' ? `root/${item.name}` : `${currentPath}/${item.name}`)
                }));
            }

        // 【性能优化】使用Map数据结构加速查找，时间复杂度从O(n²)降至O(n)
        const successMap = new Map();
        const failedMap = new Map();
        
        // 构建success和failed的Map索引
        successItems.forEach(item => {
            if (item.path) {
                successMap.set(item.path.replace(/\\/g, '/').toLowerCase(), item);
            }
            if (item.name) {
                successMap.set(item.name.toLowerCase(), item);
            }
        });
        
        failedItems.forEach(item => {
            if (item.path) {
                failedMap.set(item.path.replace(/\\/g, '/').toLowerCase(), item);
            }
            if (item.name) {
                failedMap.set(item.name.toLowerCase(), item);
            }
        });

            // 🔧 修复：构建更可靠的结果数组
            const results = selectedItems.map(item => {
                // 构建客户端路径用于匹配
                const clientItemPath = item.path || (currentPath === 'root' ? `root/${item.name}` : `${currentPath}/${item.name}`);
                const normalizedPath = clientItemPath.replace(/\\/g, '/').toLowerCase();
                const normalizedName = (item.name || '').toLowerCase();
                
                // 【性能优化】使用Map查找，O(1)时间复杂度
                let successMatch = successMap.get(normalizedPath) || successMap.get(normalizedName);
                let failedMatch = failedMap.get(normalizedPath) || failedMap.get(normalizedName);
                
                if (successMatch && !failedMatch) {
                    return {
                        item: item,
                        success: true,
                        result: { success: true, message: '删除成功' }
                    };
                }
                
                if (failedMatch) {
                    return {
                        item: item,
                        success: false,
                        result: failedMatch
                    };
                }
                
                // 【性能优化】简化容错逻辑
                return {
                    item: item,
                    success: successItems.length > 0 && failedItems.length === 0,
                    result: successItems.length > 0 && failedItems.length === 0 
                        ? { success: true, message: '删除成功' } 
                        : { message: '删除失败' }
                };
            });
            
            // 隐藏进度 - 🔧 修复：移到处理完所有结果之后再隐藏遮罩层
            if (typeof hideEnhancedBatchOperationProgress === 'function') {
                hideEnhancedBatchOperationProgress();
            } else {
                hideBatchOperationProgress();
            }
            
            // 使用增强的结果显示
            if (typeof showBatchOperationResult === 'function') {
                showBatchOperationResult('delete', results, currentPath);
            } else {
                // 回退到简单的Toast提示
                if (failedCount === 0) {
                    showToast(`成功删除 ${successCount} 个项目！`, 'success');
                } else if (successCount === 0) {
                    showToast(`删除失败，共 ${failedCount} 个项目`, 'error');
                } else {
                    showToast(`部分完成：成功 ${successCount} 个，失败 ${failedCount} 个`, 'warning');
                }
            }

            // 记录到本地历史
            if (window.operationHistory) {
                window.operationHistory.addOperation({
                    type: 'delete',
                    itemCount: selectedItems.length,
                    sourcePath: currentPath,
                    successCount: successCount,
                    failedCount: failedCount,
                    status: failedCount === 0 ? 'success' : (successCount === 0 ? 'failed' : 'partial'),
                    timestamp: Date.now(),
                    details: { results }
                });
            }

            // 刷新文件列表和目录树
            if (typeof loadFileList === 'function') {
                loadFileList(currentPath);
            }
            if (typeof loadFileTree === 'function') {
                loadFileTree();
            }

            // 清空选择
            if (typeof selectNoneItems === 'function') {
                selectNoneItems();
            }

        } else {
            throw new Error(result.message || '删除请求失败');
        }

    } catch (error) {
        console.error('批量删除失败:', error);
        if (typeof hideEnhancedBatchOperationProgress === 'function') {
            hideEnhancedBatchOperationProgress();
        } else {
            hideBatchOperationProgress();
        }
        showToast(`批量删除失败: ${error.message}`, 'error');
    }
}

/**
 * 显示批量下载确认对话框
 */
function showBatchDownloadDialogEnhanced() {
    if (selectedItems.length === 0) {
        showToast('请选择要下载的项目', 'warning');
        return;
    }

    // 【统一权限检查】使用统一的权限检查函数
    const permissionCheck = checkBatchOperationPermission('download');
    if (!permissionCheck.hasPermission) {
        showToast(permissionCheck.reason, 'error');
        return;
    }

    const files = selectedItems.filter(item => item.type === 'file');
    const directories = selectedItems.filter(item => item.type === 'directory');

    const itemList = selectedItems.map(item => `
        <div class="d-flex justify-content-between align-items-center py-1">
            <span class="text-truncate" style="max-width: 250px;" title="${item.name}">
                <i class="bi bi-${item.type === 'directory' ? 'folder-fill text-warning' : 'file-earmark-fill text-primary'} me-2"></i>${item.name}
            </span>
            <small class="text-muted">${item.type === 'directory' ? '目录' : '文件'}</small>
        </div>
    `).join('');

    const modal = document.createElement('div');
    modal.className = 'modal fade';
    modal.innerHTML = `
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
                <div class="modal-header bg-success text-white">
                    <h5 class="modal-title">
                        <i class="bi bi-download me-2"></i>
                        批量下载确认 (ZIP格式)
                    </h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <div class="alert alert-info">
                        <i class="bi bi-info-circle me-2"></i>
                        <strong>下载方式：</strong>
                        将下载${selectedItems.length}个项目合并为一个ZIP压缩包（文件名格式: 用户名_时间戳_目录名.zip）
                    </div>

                    <div class="mb-3">
                        <h6><i class="bi bi-list-ul me-2"></i>即将下载的项目</h6>
                        <div class="border rounded p-2" style="max-height: 250px; overflow-y: auto;">
                            ${itemList}
                        </div>
                    </div>

                    <div class="mb-3">
                        <label class="form-label">
                            <i class="bi bi-gear me-2"></i>压缩选项
                        </label>
                        <select class="form-select" id="compressionLevel">


                            <option value="0">无压缩 (最快)</option>
                            <option value="1">快速压缩 (推荐)</option>
                            <option value="6" selected>标准压缩</option>
                            <option value="9">最佳压缩 (最慢)</option>
                        </select>
                        <div class="form-text">选择压缩级别，更高的压缩率会生成更小的文件但需要更长时间</div>
                    </div>

                    <div class="mb-3">
                        <div class="form-check form-switch mb-2">
                            <input class="form-check-input" type="checkbox" id="enableVolumeSplit" onchange="toggleVolumeSplit()">
                            <label class="form-check-label" for="enableVolumeSplit">
                                <i class="bi bi-files me-2"></i>分卷压缩
                            </label>
                        </div>
                        <div id="volumeSplitOptions" style="display: none;">
                            <select class="form-select" id="volumeSize" onchange="updateVolumePreview()">
                                <option value="10">10 MB/卷</option>
                                <option value="50">50 MB/卷</option>
                                <option value="100" selected>100 MB/卷</option>
                                <option value="200">200 MB/卷</option>
                                <option value="500">500 MB/卷</option>
                                <option value="1024">1 GB/卷</option>
                            </select>
                            <div class="form-text">每个分卷文件的最大大小，超过此大小将自动分割</div>
                        </div>
                    </div>

                    <div class="mb-3">
                        <div class="form-check form-switch mb-2">
                            <input class="form-check-input" type="checkbox" id="enableResume" onchange="toggleResumeOptions()">
                            <label class="form-check-label" for="enableResume">
                                <i class="bi bi-arrow-repeat me-2"></i>断点续传
                            </label>
                        </div>
                        <div id="resumeOptions" style="display: none;">
                            <div class="alert alert-info">
                                <i class="bi bi-info-circle me-1"></i>
                                断点续传功能允许下载中断后从断点位置继续下载，适用于大文件或网络不稳定的情况
                            </div>
                            <div class="form-check">
                                <input class="form-check-input" type="radio" name="resumeMethod" id="resumeServer" value="server" checked>
                                <label class="form-check-label" for="resumeServer">
                                    <i class="bi bi-server me-1"></i>服务端断点续传 (推荐)
                                </label>
                            </div>
                            <div class="form-text small">服务器支持断点续传，下载中断后可从断点继续</div>
                            
                            <div class="form-check mt-2">
                                <input class="form-check-input" type="radio" name="resumeMethod" id="resumeChunk" value="chunk">
                                <label class="form-check-label" for="resumeChunk">
                                    <i class="bi bi-diagram-3 me-1"></i>分块下载
                                </label>
                            </div>
                            <div class="form-text small">将文件分块下载，提高大文件下载成功率</div>
                        </div>
                    </div>

                    <div class="mb-3" id="compressionPreviewSection" style="display: none;">
                        <div class="card bg-light">
                            <div class="card-body">
                                <h6 class="card-title">
                                    <i class="bi bi-bar-chart me-2"></i>压缩预览


                                </h6>
                                <div class="row text-center">
                                    <div class="col-4">
                                        <small class="text-muted d-block">原始大小</small>
                                        <strong id="originalSize">计算中...</strong>
                                    </div>
                                    <div class="col-4">
                                        <small class="text-muted d-block">预计大小</small>
                                        <strong id="estimatedSize">计算中...</strong>
                                    </div>
                                    <div class="col-4">
                                        <small class="text-muted d-block">压缩率</small>
                                        <strong id="compressionRatio">计算中...</strong>
                                    </div>
                                </div>
                                <div class="progress mt-2" style="height: 4px;">
                                    <div class="progress-bar" id="compressionPreviewBar" style="width: 0%"></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="mb-3">
                        <div class="row">
                            <div class="col-md-6">
                                <div class="card bg-light">
                                    <div class="card-body text-center">
                                        <i class="bi bi-file-earmark text-primary fs-3"></i>
                                        <h6 class="mt-2">文件</h6>
                                        <h4 class="text-primary">${files.length}</h4>
                                    </div>
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="card bg-light">
                                    <div class="card-body text-center">
                                        <i class="bi bi-folder-fill text-warning fs-3"></i>
                                        <h6 class="mt-2">目录</h6>
                                        <h4 class="text-warning">${directories.length}</h4>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    ${directories.length > 0 ? `
                    <div class="alert alert-success">
                        <i class="bi bi-check-circle me-2"></i>


                        <strong>目录支持：</strong>
                        所选目录将完整打包到ZIP文件中，包含所有子目录和文件。
                    </div>
                    ` : ''}

                    <div class="alert alert-warning">
                        <i class="bi bi-exclamation-triangle me-2"></i>
                        <strong>注意事项：</strong>
                        <ul class="mb-0 mt-2">
                            <li>所有选中的文件和目录将打包为一个ZIP文件下载</li>
                            <li>目录会完整包含所有子目录和文件</li>
                            <li>大文件或大量文件压缩可能需要较长时间，请耐心等待</li>
                            <li>下载过程中请勿关闭页面</li>
                            <li>ZIP文件将保存到浏览器默认下载目录</li>


                        </ul>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                        <i class="bi bi-x-lg me-1"></i>取消
                    </button>
                    <button type="button" class="btn btn-success" id="confirmBatchDownloadBtn">
                        <i class="bi bi-download me-1"></i>确认下载 (ZIP)
                    </button>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    const bsModal = new bootstrap.Modal(modal);
    bsModal.show();

    // 绑定压缩级别变化事件
    document.getElementById('compressionLevel').onchange = () => {
        updateCompressionPreview();
    };

    // 初始化压缩预览
    setTimeout(() => {
        updateCompressionPreview();
    }, 100);

    // 绑定确认下载按鈕事件
    // 更改: 改为ZIP下载
    document.getElementById('confirmBatchDownloadBtn').onclick = () => {
        // 移除焦点以避免 aria-hidden 警告
        if (document.activeElement && document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
        bsModal.hide();
        const compressionLevel = document.getElementById('compressionLevel').value;
        const enableVolumeSplit = document.getElementById('enableVolumeSplit').checked;
        const volumeSize = enableVolumeSplit ? document.getElementById('volumeSize').value : null;
        const enableResume = document.getElementById('enableResume').checked;
        const resumeMethod = enableResume ? document.querySelector('input[name="resumeMethod"]:checked')?.value : null;

        // 调用新的ZIP下载函数
        performBatchDownloadZip(compressionLevel, enableVolumeSplit, volumeSize, enableResume, resumeMethod);
    };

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

/**
 * 格式化文件大小
 */
function formatFileSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * 切换分卷压缩选项
 */
function toggleVolumeSplit() {
    const enableVolumeSplit = document.getElementById('enableVolumeSplit').checked;
    const volumeSplitOptions = document.getElementById('volumeSplitOptions');
    volumeSplitOptions.style.display = enableVolumeSplit ? 'block' : 'none';

    // 更新预览
    updateCompressionPreview();
    if (enableVolumeSplit) {
        updateVolumePreview();
    }
}

/**
 * 切换断点续传选项
 */
function toggleResumeOptions() {
    const enableResume = document.getElementById('enableResume').checked;
    const resumeOptions = document.getElementById('resumeOptions');
    resumeOptions.style.display = enableResume ? 'block' : 'none';

    // 如果启用断点续传，检查浏览器支持情况
    if (enableResume) {
        checkResumeSupport();
    }
}

/**
 * 检查断点续传支持情况
 */
function checkResumeSupport() {
    // 检查Service Worker支持
    const serviceWorkerSupported = 'serviceWorker' in navigator;
    // 检查Fetch API支持
    const fetchSupported = 'fetch' in window;
    // 检查Range请求支持
    const rangeSupported = 'headers' in new Request('test://test');

    if (!serviceWorkerSupported || !fetchSupported) {
        showToast('当前浏览器可能不完全支持断点续传功能，建议使用现代浏览器', 'warning');
    }

    // 检查是否有未完成的下载任务
    checkPendingDownloads();
}

/**
 * 检查未完成的下载任务
 */
function checkPendingDownloads() {
    try {
        const pendingDownloads = localStorage.getItem('pendingDownloads');
        if (pendingDownloads) {
            const downloads = JSON.parse(pendingDownloads);
            const activeDownloads = downloads.filter(d => d.status === 'paused' || d.status === 'interrupted');

            if (activeDownloads.length > 0) {
                const resumeInfo = document.createElement('div');
                resumeInfo.className = 'alert alert-warning alert-dismissible fade show';
                resumeInfo.innerHTML = `
                    <i class="bi bi-exclamation-triangle me-2"></i>
                    <strong>发现未完成的下载:</strong> ${activeDownloads.length} 个任务可以恢复
                    <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
                    <div class="mt-2">
                        <button class="btn btn-sm btn-outline-primary" onclick="showPendingDownloads()">
                            <i class="bi bi-clock-history me-1"></i>查看未完成下载
                        </button>
                        <button class="btn btn-sm btn-outline-secondary" onclick="clearPendingDownloads()">
                            <i class="bi bi-trash me-1"></i>清空记录
                        </button>
                    </div>
                `;

                // 插入到模态框主体中
                const modalBody = document.querySelector('.modal-body');
                modalBody.insertBefore(resumeInfo, modalBody.firstChild);
            }
        }
    } catch (error) {
        console.error('检查未完成下载失败:', error);
    }
}

/**
 * 显示未完成下载列表
 */
function showPendingDownloads() {
    try {
        const pendingDownloads = JSON.parse(localStorage.getItem('pendingDownloads') || '[]');
        const activeDownloads = pendingDownloads.filter(d => d.status === 'paused' || d.status === 'interrupted');

        if (activeDownloads.length === 0) {
            showToast('没有未完成的下载任务', 'info');
            return;
        }

        const modal = document.createElement('div');
        modal.className = 'modal fade';
        modal.innerHTML = `
            <div class="modal-dialog modal-lg">
                <div class="modal-content">
                    <div class="modal-header bg-warning text-white">
                        <h5 class="modal-title">
                            <i class="bi bi-clock-history me-2"></i>
                            未完成下载任务
                        </h5>
                        <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body">
                        <div class="list-group">
                            ${activeDownloads.map(download => `
                                <div class="list-group-item">
                                    <div class="d-flex justify-content-between align-items-center">
                                        <div>
                                            <h6 class="mb-1">${download.fileName}</h6>
                                            <small class="text-muted">
                                                ${download.totalSize ? formatFileSize(download.downloadedBytes || 0) + ' / ' + formatFileSize(download.totalSize) : '大小未知'}
                                                • ${new Date(download.startTime).toLocaleString()}
                                            </small>
                                            ${download.progress ? `
                                                <div class="progress mt-1" style="height: 4px;">
                                                    <div class="progress-bar" style="width: ${download.progress}%"></div>
                                                </div>
                                            ` : ''}
                                        </div>
                                        <div>
                                            <button class="btn btn-sm btn-primary" onclick="resumeDownload('${download.id}')">
                                                <i class="bi bi-play-fill me-1"></i>恢复
                                            </button>
                                            <button class="btn btn-sm btn-outline-danger" onclick="removePendingDownload('${download.id}')">
                                                <i class="bi bi-x-lg"></i>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">关闭</button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        const bsModal = new bootstrap.Modal(modal);
        bsModal.show();

        modal.addEventListener('hidden.bs.modal', () => {
            document.body.removeChild(modal);
        });

    } catch (error) {
        console.error('显示未完成下载失败:', error);
        showToast('显示未完成下载失败', 'error');
    }
}

/**
 * 恢复下载
 */
function resumeDownload(downloadId) {
    try {
        const pendingDownloads = JSON.parse(localStorage.getItem('pendingDownloads') || '[]');
        const download = pendingDownloads.find(d => d.id === downloadId);

        if (!download) {
            showToast('下载任务不存在', 'error');
            return;
        }

        // 这里可以实现恢复下载的逻辑
        showToast('恢复下载功能开发中...', 'info');

    } catch (error) {
        console.error('恢复下载失败:', error);
        showToast('恢复下载失败', 'error');
    }
}

/**
 * 删除未完成下载记录
 */
function removePendingDownload(downloadId) {
    try {
        const pendingDownloads = JSON.parse(localStorage.getItem('pendingDownloads') || '[]');
        const filteredDownloads = pendingDownloads.filter(d => d.id !== downloadId);
        localStorage.setItem('pendingDownloads', JSON.stringify(filteredDownloads));

        // 关闭并重新打开模态框以刷新列表
        const modal = bootstrap.Modal.getInstance(document.querySelector('.modal.show'));
        if (modal) modal.hide();

        setTimeout(() => showPendingDownloads(), 300);

    } catch (error) {
        console.error('删除下载记录失败:', error);
    }
}

/**
 * 清空所有未完成下载记录
 */
function clearPendingDownloads() {
    if (confirm('确定要清空所有未完成的下载记录吗？')) {
        localStorage.removeItem('pendingDownloads');
        showToast('已清空未完成下载记录', 'success');

        // 刷新当前显示的警告信息
        const alert = document.querySelector('.alert-warning');
        if (alert) alert.remove();
    }
}

/**
 * 更新分卷预览
 */
function updateVolumePreview() {
    const enableVolumeSplit = document.getElementById('enableVolumeSplit').checked;
    if (!enableVolumeSplit) {
        return;
    }

    const volumeSizeMB = parseInt(document.getElementById('volumeSize').value);
    const compressionLevel = document.getElementById('compressionLevel').value;

    try {
        // 计算原始大小
        let originalSize = 0;
        for (const item of selectedItems) {
            if (item.size) {
                originalSize += item.size;
            } else {
                originalSize += item.type === 'directory' ? 1024 * 1024 : 1024;
            }
        }

        // 根据压缩级别估算压缩率
        const compressionRatios = {
            '0': 1.0,    // 无压缩
            '1': 0.85,   // 快速压缩
            '6': 0.75,   // 标准压缩
            '9': 0.65    // 最佳压缩
        };

        const ratio = compressionRatios[compressionLevel] || 0.75;
        const estimatedSize = Math.floor(originalSize * ratio);
        const volumeSizeBytes = volumeSizeMB * 1024 * 1024;
        const volumeCount = Math.ceil(estimatedSize / volumeSizeBytes);

        // 更新分卷信息
        let volumeInfo = document.getElementById('volumeInfo');
        if (!volumeInfo) {
            // 创建分卷信息显示区域
            const previewSection = document.getElementById('compressionPreviewSection');
            const cardBody = previewSection.querySelector('.card-body');

            volumeInfo = document.createElement('div');
            volumeInfo.id = 'volumeInfo';
            volumeInfo.className = 'mt-3 pt-3 border-top';
            cardBody.appendChild(volumeInfo);
        }

        volumeInfo.innerHTML = `
            <div class="row text-center">
                <div class="col-6">
                    <small class="text-muted d-block">分卷大小</small>
                    <strong>${volumeSizeMB} MB</strong>
                </div>
                <div class="col-6">
                    <small class="text-muted d-block">预计分卷数</small>
                    <strong>${volumeCount} 个</strong>
                </div>
            </div>
            ${volumeCount > 1 ? `
                <div class="alert alert-info mt-2 mb-0">
                    <i class="bi bi-info-circle me-1"></i>
                    将生成 ${volumeCount} 个分卷文件，按顺序下载后合并
                </div>
            ` : ''}
        `;

    } catch (error) {
        console.error('更新分卷预览失败:', error);
    }
}

/**
 * 更新压缩预览
 */
async function updateCompressionPreview() {
    const compressionLevel = document.getElementById('compressionLevel').value;
    const previewSection = document.getElementById('compressionPreviewSection');

    // 显示预览区域
    previewSection.style.display = 'block';

    try {
        // 计算原始大小
        let originalSize = 0;
        for (const item of selectedItems) {
            if (item.size) {
                originalSize += item.size;
            } else {
                // 如果没有大小信息，估算
                originalSize += item.type === 'directory' ? 1024 * 1024 : 1024;
            }
        }

        document.getElementById('originalSize').textContent = formatFileSize(originalSize);

        // 根据压缩级别估算压缩率
        const compressionRatios = {
            '0': 1.0,    // 无压缩
            '1': 0.85,   // 快速压缩
            '6': 0.75,   // 标准压缩
            '9': 0.65    // 最佳压缩
        };

        const ratio = compressionRatios[compressionLevel] || 0.75;
        const estimatedSize = Math.floor(originalSize * ratio);

        document.getElementById('estimatedSize').textContent = formatFileSize(estimatedSize);
        document.getElementById('compressionRatio').textContent =
            compressionLevel === '0' ? '无压缩' : `${Math.round((1 - ratio) * 100)}%`;

        // 更新进度条
        const compressionPreviewBar = document.getElementById('compressionPreviewBar');
        compressionPreviewBar.style.width = `${ratio * 100}%`;

        // 根据压缩级别设置颜色
        const colors = {
            '0': 'bg-secondary',    // 无压缩 - 灰色
            '1': 'bg-info',         // 快速 - 蓝色
            '6': 'bg-warning',      // 标准 - 黄色
            '9': 'bg-success'       // 最佳 - 绿色
        };

        compressionPreviewBar.className = `progress-bar ${colors[compressionLevel] || 'bg-warning'}`;

    } catch (error) {
        console.error('更新压缩预览失败:', error);
        document.getElementById('originalSize').textContent = '计算失败';
        document.getElementById('estimatedSize').textContent = '计算失败';
        document.getElementById('compressionRatio').textContent = '计算失败';
    }
}

/**
 * 执行批量下载
 */
async function performBatchDownloadEnhanced(files) {
    // 显示下载进度
    showBatchOperationProgress('下载');

    try {
        const totalFiles = files.length;
        let successCount = 0;
        let failedCount = 0;
        const startTime = new Date();

        // 更新进度
        updateBatchOperationProgress(0, 0, totalFiles);

        // 逐个下载文件
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            try {
                const filePath = currentPath === 'root' ? file.name : `${currentPath}/${file.name}`;
                const downloadUrl = `/files/download?path=${encodeURIComponent(filePath)}`;

                const response = await fetch(downloadUrl, {
                    method: 'GET',
                    credentials: 'include'
                });

                if (response.ok) {
                    const blob = await response.blob();
                    const downloadLink = document.createElement('a');
                    downloadLink.href = URL.createObjectURL(blob);
                    downloadLink.download = file.name;
                    downloadLink.click();
                    URL.revokeObjectURL(downloadLink.href);

                    successCount++;
                } else {
                    failedCount++;
                }

                // 更新进度
                updateBatchOperationProgress(successCount, failedCount, totalFiles);

                // 添加延迟避免浏览器阻止多个下载
                await new Promise(resolve => setTimeout(resolve, 500));

            } catch (error) {
                console.error(`下载文件 ${file.name} 失败:`, error);
                failedCount++;
            }
        }

        // 隐藏进度
        if (typeof hideEnhancedBatchOperationProgress === 'function') {
            hideEnhancedBatchOperationProgress();
        } else {
            hideBatchOperationProgress();
        }

        // 显示结果
        if (failedCount === 0) {
            showToast(`成功下载 ${successCount} 个文件`, 'success');
        } else if (successCount === 0) {
            showToast('所有文件下载失败', 'error');
        } else {
            showToast(`下载完成：${successCount} 个成功，${failedCount} 个失败`, 'warning');
        }

        // 记录到操作历史
        if (window.operationHistory) {
            window.operationHistory.addOperation({
                type: 'download',
                itemCount: totalFiles,
                sourcePath: currentPath,
                successCount: successCount,
                failedCount: failedCount,
                status: failedCount === 0 ? 'success' : (successCount === 0 ? 'failed' : 'partial'),
                timestamp: startTime,
                details: {
                    downloadedFiles: files.map(f => f.name)
                }
            });
        }

        // 注意：操作历史记录由后端路由自动记录，无需前端手动记录

    } catch (error) {
        console.error('批量下载失败:', error);
        if (typeof hideEnhancedBatchOperationProgress === 'function') {
            hideEnhancedBatchOperationProgress();
        } else {
            hideBatchOperationProgress();
        }
        showToast(`批量下载失败: ${error.message}`, 'error');
    }

    // 清空选择
    if (typeof selectNoneItems === 'function') selectNoneItems();
}

/**
 * 显示批量操作进度
 */
function showBatchOperationProgress(operationName) {
    const progressModal = document.createElement('div');
    progressModal.className = 'modal fade';
    progressModal.id = 'batchOperationProgressModal';
    progressModal.innerHTML = `
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-body text-center py-4">
                    <div class="spinner-border text-primary mb-3" role="status">
                        <span class="visually-hidden">${operationName}中...</span>
                    </div>
                    <h5>批量${operationName}中...</h5>
                    <div class="progress mb-2">
                        <div class="progress-bar" id="batchOperationProgressBar" role="progressbar" style="width: 0%"></div>
                    </div>
                    <p class="text-muted mb-0" id="batchOperationStatus">正在处理...</p>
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
}

/**
 * 隐藏批量操作进度
 */
function hideBatchOperationProgress() {
    const progressModal = document.getElementById('batchOperationProgressModal');
    if (progressModal) {
        const bsModal = bootstrap.Modal.getInstance(progressModal);
        if (bsModal) {
            bsModal.hide();
        }
        setTimeout(() => {
            if (progressModal.parentNode) {
                progressModal.parentNode.removeChild(progressModal);
            }
            // 额外确保所有背景遮罩被移除
            const backdrops = document.querySelectorAll('.modal-backdrop');
            backdrops.forEach(b => b.remove());
            document.body.classList.remove('modal-open');
            document.body.style.overflow = '';
            document.body.style.paddingRight = '';
        }, 300);
    } else {
        // 如果找不到特定的模态框，也要尝试清理背景
        const backdrops = document.querySelectorAll('.modal-backdrop');
        if (backdrops.length > 0) {
            backdrops.forEach(b => b.remove());
            document.body.classList.remove('modal-open');
            document.body.style.overflow = '';
        }
    }
}

/**
 * 更新批量操作进度
 */
function updateBatchOperationProgress(success, failed, total) {
    const progressBar = document.getElementById('batchOperationProgressBar');
    const statusText = document.getElementById('batchOperationStatus');

    if (progressBar && statusText) {
        const completed = success + failed;
        const percentage = (completed / total) * 100;
        progressBar.style.width = `${percentage}%`;
        statusText.textContent = `已完成 ${completed}/${total} (成功: ${success}, 失败: ${failed})`;
    }
}

/**
 * 统一的批量操作框架
 * 提供标准化的批量操作流程：确认 → 进度遮罩 → 执行 → 结果反馈 → 界面更新 → 历史记录
 */

/**
 * 统一的批量操作执行器
 */
class BatchOperationExecutor {
    constructor() {
        this.currentOperation = null;
    }

    /**
     * 执行批量操作
     * @param {Object} config 操作配置
     * @param {string} config.type 操作类型 ('delete', 'copy', 'move', 'download')
     * @param {Array} config.items 要操作的项目
     * @param {Object} config.params 额外参数
     * @param {Function} config.confirmCallback 确认回调
     * @param {Function} config.executeCallback 执行回调
     */
    async execute(config) {
        const { type, items, params, confirmCallback, executeCallback } = config;

        try {
            this.currentOperation = {
                type,
                itemCount: items.length,
                sourcePath: currentPath,
                startTime: new Date(),
                status: 'running'
            };

            // 步骤1: 显示确认对话框
            const confirmed = await this.showConfirmationDialog(type, items, params);
            if (!confirmed) {
                this.currentOperation = null;
                return;
            }

            // 步骤2: 显示处理中遮罩
            this.showProcessingOverlay(type);

            // 步骤3: 执行操作
            const result = await this.performOperation(type, items, params);

            // 步骤4: 隐藏遮罩
            this.hideProcessingOverlay();

            // 步骤5: 显示结果反馈
            this.showResultFeedback(type, result);

            // 步骤6: 同步更新界面
            await this.updateInterface(type, result);

            // 步骤7: 记录操作历史
            this.recordOperationHistory(type, items, result);

        } catch (error) {
            console.error(`批量${type}操作失败:`, error);

            // 隐藏遮罩
            this.hideProcessingOverlay();

            // 显示错误反馈
            showToast(`批量${this.getOperationName(type)}失败: ${error.message}`, 'error');

            // 记录失败历史
            if (this.currentOperation) {
                this.recordOperationHistory(type, items || [], {
                    success: false,
                    successCount: 0,
                    failedCount: (items || []).length,
                    error: error.message
                });
            }
        } finally {
            this.currentOperation = null;
        }
    }

    /**
     * 显示确认对话框
     */
    async showConfirmationDialog(type, items, params) {
        return new Promise((resolve) => {
            const operationName = this.getOperationName(type);
            const itemList = this.renderItemList(items);

            // 根据操作类型生成不同的确认内容
            const confirmContent = this.generateConfirmContent(type, items, params);

            const modal = document.createElement('div');
            modal.className = 'modal fade';
            modal.innerHTML = `
                <div class="modal-dialog modal-lg">
                    <div class="modal-content">
                        <div class="modal-header bg-${this.getOperationColor(type)} text-white">
                            <h5 class="modal-title">
                                <i class="bi bi-${this.getOperationIcon(type)} me-2"></i>
                                批量${operationName}确认
                            </h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            ${confirmContent}
                            <div class="mb-3">
                                <h6><i class="bi bi-list-check me-2"></i>将要${operationName}的项目</h6>
                                <div class="border rounded p-2" style="max-height: 200px; overflow-y: auto;">
                                    ${itemList}
                                </div>
                            </div>
                            ${this.getOperationWarning(type)}
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                                <i class="bi bi-x-lg me-1"></i>取消
                            </button>
                            <button type="button" class="btn btn-${this.getOperationColor(type)}" id="confirmBatchOperationBtn">
                                <i class="bi bi-${this.getOperationIcon(type)} me-1"></i>确认${operationName}
                            </button>
                        </div>
                    </div>
                </div>
            `;

            document.body.appendChild(modal);
            const bsModal = new bootstrap.Modal(modal);
            bsModal.show();

            // 绑定确认按钮
            document.getElementById('confirmBatchOperationBtn').onclick = () => {
                bsModal.hide();
                resolve(true);
            };

            // 监听模态框关闭
            modal.addEventListener('hidden.bs.modal', () => {
                document.body.removeChild(modal);
                resolve(false);
            });
        });
    }

    /**
     * 显示处理中遮罩
     */
    showProcessingOverlay(type) {
        const operationName = this.getOperationName(type);
        const overlay = document.createElement('div');
        overlay.className = 'modal fade show';
        overlay.id = 'batchProcessingOverlay';
        overlay.style.display = 'block';
        overlay.style.backgroundColor = 'rgba(0,0,0,0.5)';
        overlay.innerHTML = `
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">
                    <div class="modal-body text-center py-4">
                        <div class="spinner-border text-${this.getOperationColor(type)} mb-3" role="status">
                            <span class="visually-hidden">${operationName}中...</span>
                        </div>
                        <h5>批量${operationName}中...</h5>
                        <div class="progress mb-2">
                            <div class="progress-bar bg-${this.getOperationColor(type)}" id="batchProgressBar" role="progressbar" style="width: 0%"></div>
                        </div>
                        <p class="text-muted mb-0" id="batchProgressText">正在处理...</p>
                        <small class="text-muted mt-2">请勿关闭页面</small>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(overlay);
    }

    /**
     * 隐藏处理中遮罩
     */
    hideProcessingOverlay() {
        const overlay = document.getElementById('batchProcessingOverlay');
        if (overlay) {
            overlay.style.display = 'none';
            setTimeout(() => {
                if (overlay.parentNode) {
                    overlay.parentNode.removeChild(overlay);
                }
            }, 300);
        }
    }

    /**
     * 执行操作
     */
    async performOperation(type, items, params) {
        const operationName = this.getOperationName(type);

        // 更新进度
        this.updateProgress(0, items.length, '正在准备...');

        try {
            switch (type) {
                case 'delete':
                    return await this.performDelete(items);
                case 'copy':
                    return await this.performCopy(items, params.targetPath);
                case 'move':
                    return await this.performMove(items, params.targetPath);
                case 'download':
                    return await this.performDownload(items);
                default:
                    throw new Error(`不支持的操作类型: ${type}`);
            }
        } catch (error) {
            console.error(`${operationName}操作失败:`, error);
            throw error;
        }
    }

    /**
     * 执行删除操作
     */
    async performDelete(items) {
        const baseUrl = window.location.origin;
        const response = await fetch(baseUrl + '/files/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ items, path: currentPath })
        });

        const result = await response.json();
        if (!response.ok) {
            throw new Error(result.message || '删除请求失败');
        }

        return result;
    }

    /**
     * 执行复制操作
     */
    async performCopy(items, targetPath) {
        const baseUrl = window.location.origin;
        const response = await fetch(baseUrl + '/files/batch-copy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                items: items.map(item => ({
                    name: item.name,
                    path: currentPath === 'root' ? item.name : `${currentPath}/${item.name}`,
                    type: item.type
                })),
                targetPath
            })
        });

        const result = await response.json();
        if (!response.ok) {
            throw new Error(result.message || '复制请求失败');
        }

        return result;
    }

    /**
     * 执行移动操作
     */
    async performMove(items, targetPath) {
        const baseUrl = window.location.origin;
        const response = await fetch(baseUrl + '/files/batch-move', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                items: items.map(item => ({
                    name: item.name,
                    path: currentPath === 'root' ? item.name : `${currentPath}/${item.name}`,
                    type: item.type
                })),
                targetPath
            })
        });

        const result = await response.json();
        if (!response.ok) {
            throw new Error(result.message || '移动请求失败');
        }

        return result;
    }

    /**
     * 执行下载操作
     */
    async performDownload(items) {
        const files = items.filter(item => item.type === 'file');
        let successCount = 0;
        let failedCount = 0;

        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            try {
                const filePath = currentPath === 'root' ? file.name : `${currentPath}/${file.name}`;
                const downloadUrl = `/files/download?path=${encodeURIComponent(filePath)}`;

                const response = await fetch(downloadUrl, {
                    method: 'GET',
                    credentials: 'include'
                });

                if (response.ok) {
                    const blob = await response.blob();
                    const downloadLink = document.createElement('a');
                    downloadLink.href = URL.createObjectURL(blob);
                    downloadLink.download = file.name;
                    downloadLink.click();
                    URL.revokeObjectURL(downloadLink.href);
                    successCount++;
                } else {
                    failedCount++;
                }

                // 更新进度
                this.updateProgress(i + 1, files.length, `已下载 ${successCount}/${files.length} 个文件`);

                // 添加延迟避免浏览器阻止多个下载
                if (i < files.length - 1) {
                    await new Promise(resolve => setTimeout(resolve, 500));
                }

            } catch (error) {
                console.error(`下载文件 ${file.name} 失败:`, error);
                failedCount++;
            }
        }

        return {
            success: failedCount === 0,
            successCount,
            failedCount,
            totalCount: files.length
        };
    }

    /**
     * 显示结果反馈
     */
    showResultFeedback(type, result) {
        const operationName = this.getOperationName(type);

        if (result.success || result.successCount > 0) {
            if (result.failedCount === 0 || !result.failedCount) {
                showToast(`批量${operationName}完成！成功处理 ${result.successCount || 0} 个项目`, 'success');
            } else {
                showToast(`批量${operationName}完成：${result.successCount || 0} 个成功，${result.failedCount || 0} 个失败`, 'warning');
            }
        } else {
            showToast(`批量${operationName}失败`, 'error');
        }
    }

    /**
     * 同步更新界面
     */
    async updateInterface(type, result) {
        // 刷新文件列表
        if (typeof loadFileList === 'function') {
            loadFileList(currentPath);
        }

        // 刷新文件树（对于会影响目录结构的操作）
        if (['delete', 'move', 'copy'].includes(type) && typeof loadFileTree === 'function') {
            loadFileTree();
        }

        // 清空选择
        if (typeof selectNoneItems === 'function') {
            selectNoneItems();
        }
    }

    /**
     * 记录操作历史
     */
    recordOperationHistory(type, items, result) {
        const operation = {
            type,
            itemCount: items.length,
            sourcePath: currentPath,
            successCount: result.successCount || 0,
            failedCount: result.failedCount || 0,
            status: result.success || result.failedCount === 0 ? 'success' : 'partial',
            timestamp: new Date(),
            details: result
        };

        // 使用操作历史管理器记录
        if (window.operationHistory) {
            window.operationHistory.addOperation(operation);
        }
    }

    /**
     * 更新进度
     */
    updateProgress(current, total, message = '') {
        const progressBar = document.getElementById('batchProgressBar');
        const progressText = document.getElementById('batchProgressText');

        if (progressBar) {
            const percentage = total > 0 ? (current / total) * 100 : 0;
            progressBar.style.width = `${percentage}%`;
        }

        if (progressText) {
            progressText.textContent = message || `正在处理... (${current}/${total})`;
        }
    }

    /**
     * 渲染项目列表
     */
    renderItemList(items) {
        return items.map(item => `
            <div class="d-flex justify-content-between align-items-center py-1">
                <span class="text-truncate" style="max-width: 250px;" title="${item.name}">
                    <i class="bi bi-${item.type === 'directory' ? 'folder-fill text-warning' : 'file-earmark-fill text-primary'} me-2"></i>
                    ${item.name}
                </span>
                <small class="text-muted">${item.type === 'directory' ? '目录' : '文件'}</small>
            </div>
        `).join('');
    }

    /**
     * 生成确认内容
     */
    generateConfirmContent(type, items, params) {
        const operationName = this.getOperationName(type);

        switch (type) {
            case 'delete':
                return `
                    <div class="alert alert-danger">
                        <i class="bi bi-exclamation-triangle me-2"></i>
                        <strong>危险操作：</strong>
                        即将永久删除 ${items.length} 个项目，此操作不可恢复！
                    </div>
                `;

            case 'copy':
            case 'move':
                return `
                    <div class="alert alert-info">
                        <i class="bi bi-info-circle me-2"></i>
                        <strong>${operationName}信息：</strong>
                        将${operationName} ${items.length} 个项目到 <strong>${params.targetPath}</strong>
                    </div>
                    <div class="mb-3">
                        <label class="form-label">目标目录</label>
                        <input type="text" class="form-control" value="${params.targetPath}" readonly>
                    </div>
                `;

            case 'download':
                const files = items.filter(item => item.type === 'file');
                const directories = items.filter(item => item.type === 'directory');
                return `
                    <div class="alert alert-info">
                        <i class="bi bi-info-circle me-2"></i>
                        <strong>下载信息：</strong>
                        将下载 ${files.length} 个文件${directories.length > 0 ? `，${directories.length} 个目录将被跳过` : ''}
                    </div>
                `;

            default:
                return '';
        }
    }

    /**
     * 获取操作警告
     */
    getOperationWarning(type) {
        switch (type) {
            case 'delete':
                return `
                    <div class="alert alert-warning">
                        <i class="bi bi-shield-exclamation me-2"></i>
                        <strong>删除后果：</strong>
                        <ul class="mb-0 mt-2">
                            <li>所有选中的文件和目录将被永久删除</li>
                            <li>无法撤销此操作，请确保没有备份重要数据</li>
                            <li>删除完成后将自动刷新文件列表</li>
                        </ul>
                    </div>
                `;

            case 'move':
                return `
                    <div class="alert alert-warning">
                        <i class="bi bi-exclamation-triangle me-2"></i>
                        <strong>移动注意：</strong>
                        <ul class="mb-0 mt-2">
                            <li>移动操作将从原位置删除项目</li>
                            <li>请确认目标位置正确</li>
                            <li>如果目标位置已存在同名项目，将自动重命名</li>
                        </ul>
                    </div>
                `;

            case 'copy':
                return `
                    <div class="alert alert-info">
                        <i class="bi bi-info-circle me-2"></i>
                        <strong>复制说明：</strong>
                        <ul class="mb-0 mt-2">
                            <li>复制操作将在目标位置创建副本</li>
                            <li>原文件保持不变</li>
                            <li>如果目标位置已存在同名项目，将自动重命名</li>
                        </ul>
                    </div>
                `;

            case 'download':
                return `
                    <div class="alert alert-warning">
                        <i class="bi bi-exclamation-triangle me-2"></i>
                        <strong>下载注意：</strong>
                        <ul class="mb-0 mt-2">
                            <li>批量下载将逐个下载文件到浏览器默认下载目录</li>
                            <li>大文件下载可能需要较长时间，请耐心等待</li>
                            <li>下载过程中请勿关闭页面</li>
                        </ul>
                    </div>
                `;

            default:
                return '';
        }
    }

    /**
     * 获取操作名称
     */
    getOperationName(type) {
        const names = {
            'delete': '删除',
            'copy': '复制',
            'move': '移动',
            'download': '下载'
        };
        return names[type] || '操作';
    }

    /**
     * 获取操作图标
     */
    getOperationIcon(type) {
        const icons = {
            'delete': 'trash3',
            'copy': 'files',
            'move': 'arrow-right-circle',
            'download': 'download'
        };
        return icons[type] || 'gear';
    }

    /**
     * 获取操作颜色
     */
    getOperationColor(type) {
        const colors = {
            'delete': 'danger',
            'copy': 'info',
            'move': 'primary',
            'download': 'success'
        };
        return colors[type] || 'secondary';
    }
}

// 创建全局批量操作执行器
window.batchOperationExecutor = new BatchOperationExecutor();

/**
 * 操作历史记录功能
 */
class OperationHistoryManager {
    constructor() {
        this.operations = [];
        this.maxHistory = 100;
        this.currentPage = 1;
        this.pageSize = 10;
        this.totalPages = 1;
        this.totalCount = 0;
        this.loadFromStorage();
        // 从服务器加载操作历史记录
        this.loadFromServer();
    }

    // 添加操作记录
    addOperation(operation) {
        operation.timestamp = new Date();
        operation.id = Date.now().toString(36) + Math.random().toString(36).substr(2);
        this.operations.unshift(operation);

        // 限制历史记录数量
        if (this.operations.length > this.maxHistory) {
            this.operations = this.operations.slice(0, this.maxHistory);
        }

        // 保存到本地存储
        this.saveToStorage();

        // 保存到服务器
        this.saveOperationToServer(operation);
    }

    // 注意：操作历史记录由后端路由自动记录，无需前端手动保存
    async saveOperationToServer(operation) {
        // 操作历史由后端自动记录，前端无需额外处理
    }

    // 显示操作历史
    async showHistory(page = 1) {
        this.currentPage = page;
        await this.loadFromServer(page);
        this.renderHistoryModal();
    }

    // 生成分页控件
    generatePagination() {
        if (this.totalPages <= 1) return '';

        let paginationHtml = `
            <nav aria-label="操作历史分页">
                <ul class="pagination justify-content-center mt-3 mb-0">
        `;

        // 上一页按钮
        if (this.currentPage > 1) {
            paginationHtml += `
                <li class="page-item">
                    <a class="page-link pagination-link" href="#" data-page="${this.currentPage - 1}">上一页</a>
                </li>
            `;
        } else {
            paginationHtml += `
                <li class="page-item disabled">
                    <span class="page-link">上一页</span>
                </li>
            `;
        }

        // 页码按钮
        const startPage = Math.max(1, this.currentPage - 2);
        const endPage = Math.min(this.totalPages, startPage + 4);
        
        for (let i = startPage; i <= endPage; i++) {
            if (i === this.currentPage) {
                paginationHtml += `
                <li class="page-item active">
                    <span class="page-link">${i}</span>
                </li>
                `;
            } else {
                paginationHtml += `
                <li class="page-item">
                    <a class="page-link pagination-link" href="#" data-page="${i}">${i}</a>
                </li>
                `;
            }
        }

        // 下一页按钮
        if (this.currentPage < this.totalPages) {
            paginationHtml += `
                <li class="page-item">
                    <a class="page-link pagination-link" href="#" data-page="${this.currentPage + 1}">下一页</a>
                </li>
            `;
        } else {
            paginationHtml += `
                <li class="page-item disabled">
                    <span class="page-link">下一页</span>
                </li>
            `;
        }

        paginationHtml += `
                </ul>
            </nav>
            <div class="text-center text-muted small mt-2">
                第 ${this.currentPage} 页，共 ${this.totalPages} 页，总计 ${this.totalCount} 条记录
            </div>
        `;

        return paginationHtml;
    }

    // 绑定分页事件
    bindPaginationEvents() {
        // 使用事件委托处理分页点击
        const modal = document.getElementById('operationHistoryModal');
        if (!modal) return;

        // 移除旧的事件监听器（如果存在）
        if (this._paginationHandler) {
            modal.removeEventListener('click', this._paginationHandler);
        }

        // 创建新的事件处理器
        this._paginationHandler = (e) => {
            const target = e.target.closest('.pagination-link');
            if (target) {
                e.preventDefault();
                const page = parseInt(target.getAttribute('data-page'));
                if (page && page !== this.currentPage) {
                    this.showHistory(page);
                }
            }
        };

        // 添加事件监听器
        modal.addEventListener('click', this._paginationHandler);
    }

    // 渲染历史记录模态框
    renderHistoryModal() {
        // 获取当前页的操作记录
        const startIndex = (this.currentPage - 1) * this.pageSize;
        const endIndex = startIndex + this.pageSize;
        const currentPageOperations = this.operations.slice(startIndex, endIndex);

        const historyItems = currentPageOperations.map(op => `
            <div class="card mb-2 shadow-sm">
                <div class="card-body py-2 px-3">
                    <div class="row align-items-center">
                        <div class="col-md-6">
                            <h6 class="mb-1">
                                <i class="bi bi-${this.getOperationIcon(op.type)} me-2 text-primary"></i>
                                ${this.getOperationDescription(op)}
                            </h6>
                            <div class="small text-muted">
                                <i class="bi bi-clock me-1"></i>
                                ${new Date(op.startTime || op.timestamp).toLocaleString()}
                            </div>
                        </div>
                        <div class="col-md-4">
                            <div class="small">
                                <i class="bi bi-folder2 me-1 text-warning"></i>
                                <span class="text-truncate d-inline-block" style="max-width: 200px;" title="${this.getOperationPath(op)}">
                                    ${this.getOperationPath(op)}
                                </span>
                            </div>
                            ${op.targetPath ? `
                                <div class="small text-muted mt-1">
                                    <i class="bi bi-arrow-right me-1"></i>
                                    <span class="text-truncate d-inline-block" style="max-width: 200px;" title="${op.targetPath}">
                                        ${op.targetPath}
                                    </span>
                                </div>
                            ` : ''}
                        </div>
                        <div class="col-md-2 text-end">
                            <span class="badge bg-${this.getStatusColor(op.status)} mb-1 d-block">
                                ${this.getStatusText(op.status)}
                            </span>
                            <small class="text-muted d-block">
                                <i class="bi bi-check-circle text-success"></i> ${op.successCount || 0}
                                <i class="bi bi-x-circle text-danger ms-2"></i> ${op.failedCount || 0}
                            </small>
                        </div>
                    </div>
                </div>
            </div>
        `).join('');

        // 生成分页控件
        const pagination = this.generatePagination();

        const modal = document.createElement('div');
        modal.className = 'modal fade';
        modal.id = 'operationHistoryModal';
        modal.innerHTML = `
            <div class="modal-dialog modal-xl">
                <div class="modal-content">
                    <div class="modal-header bg-dark text-white">
                        <h5 class="modal-title">
                            <i class="bi bi-clock-history me-2"></i>
                            操作历史记录
                        </h5>
                        <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body" style="max-height: 70vh; overflow-y: auto;">
                        ${historyItems || '<p class="text-muted text-center py-5"><i class="bi bi-inbox display-4 d-block mb-3"></i>暂无操作记录</p>'}
                    </div>
                    <div class="modal-footer bg-light">
                        <div class="w-100">
                            ${pagination}
                        </div>
                        <div class="mt-2">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">关闭</button>
                            <button type="button" class="btn btn-danger" onclick="window.operationHistory.clearHistory()">清空历史</button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        // 移除旧的模态框（如果存在）
        const oldModal = document.getElementById('operationHistoryModal');
        if (oldModal) {
            const oldBsModal = bootstrap.Modal.getInstance(oldModal);
            if (oldBsModal) {
                oldBsModal.dispose();
            }
            oldModal.remove();
        }

        document.body.appendChild(modal);
        const bsModal = new bootstrap.Modal(modal);
        bsModal.show();

        modal.addEventListener('hide.bs.modal', () => {
             // 移除焦点以避免 aria-hidden 警告
             if (document.activeElement && document.activeElement instanceof HTMLElement) {
                 document.activeElement.blur();
             }
        });

        modal.addEventListener('hidden.bs.modal', () => {
            if (document.body.contains(modal)) {
                // 清理事件监听器
                if (this._paginationHandler) {
                    modal.removeEventListener('click', this._paginationHandler);
                }
                document.body.removeChild(modal);
            }
        });

        // 绑定分页点击事件
        this.bindPaginationEvents();
    }

    // 获取操作路径
    getOperationPath(op) {
        if (op.sourcePath) return op.sourcePath;
        if (op.path) return op.path;
        if (op.details && op.details.path) return op.details.path;
        return '未知路径';
    }

    // 获取操作图标
    getOperationIcon(type) {
        const icons = {
            'delete': 'trash3',
            'download': 'download',
            'upload': 'upload',
            'copy': 'files',
            'move': 'arrow-right-circle',
            'rename': 'pencil-square',
            'create_directory': 'folder-plus'
        };
        return icons[type] || 'gear';
    }

    // 获取操作描述
    getOperationDescription(op) {
        const operationNames = {
            'delete': '删除',
            'copy': '复制',
            'move': '移动',
            'download': '下载',
            'upload': '上传',
            'rename': '重命名',
            'create_directory': '新建文件夹'
        };
        
        const operationName = operationNames[op.type] || '未知操作';
        const itemCount = op.itemCount || 0;
        
        // 根据操作类型提供更详细的描述
        if (op.type === 'rename' && op.details) {
            return `${operationName}: ${op.details.oldName || '文件'} → ${op.details.newName || '新名称'}`;
        } else if (op.type === 'create_directory' && op.details) {
            return `${operationName}: ${op.details.folderName || '新文件夹'}`;
        } else if (op.type === 'upload' && op.details && op.details.fileNames) {
            const names = op.details.fileNames.split(', ');
            if (names.length > 3) {
                return `${operationName} ${itemCount} 个文件 (${names.slice(0, 2).join(', ')} 等)`;
            }
            return `${operationName}: ${op.details.fileNames}`;
        } else if (itemCount > 0) {
            return `${operationName} ${itemCount} 个项目`;
        } else {
            return operationName;
        }
    }

    // 获取状态颜色
    getStatusColor(status) {
        const colors = {
            'success': 'success',
            'failed': 'danger',
            'partial': 'warning'
        };
        return colors[status] || 'secondary';
    }

    // 获取状态文本
    getStatusText(status) {
        const texts = {
            'success': '成功',
            'failed': '失败',
            'partial': '部分成功'
        };
        return texts[status] || '未知';
    }

    // 清空历史记录
    async clearHistory() {
        if (confirm('确定要清空所有操作历史记录吗？此操作不可恢复。')) {
            try {
                // 显示进度遮罩
                if (typeof window.showProgressOverlay === 'function') {
                    window.showProgressOverlay('正在清空操作历史记录...');
                }
                
                // 清空本地数据
                this.operations = [];
                localStorage.removeItem('operationHistory');
                this.saveToStorage();
                
                // 从服务器清空历史记录
                const baseUrl = window.location.origin;
                const response = await fetch(`${baseUrl}/operation-history`, {
                    method: 'DELETE',
                    credentials: 'include', // 包含认证信息（cookies）
                    headers: {
                        'Content-Type': 'application/json'
                    }
                });
                
                if (response.ok) {
                    const result = await response.json();
                    if (result.success) {
                        showToast('操作历史已清空', 'success');
                    } else {
                        throw new Error(result.message || '服务器清空失败');
                    }
                } else {
                    throw new Error(`服务器错误: ${response.statusText}`);
                }
                
                // 重新从服务器加载数据以确保清空
                await this.loadFromServer(1);
                
                // 关闭当前模态框并重新显示
                const currentModal = document.getElementById('operationHistoryModal');
                if (currentModal) {
                    // 监听模态框关闭事件，然后重新显示
                    currentModal.addEventListener('hidden.bs.modal', function handler() {
                        currentModal.removeEventListener('hidden.bs.modal', handler);
                        // 等待一小段时间确保DOM完全清理
                        setTimeout(() => {
                            // 显示新的模态框，显示清空后的历史记录
                            window.operationHistory.showHistory(1);
                        }, 100);
                    }, { once: true });
                    
                    const bsModal = bootstrap.Modal.getInstance(currentModal);
                    if (bsModal) {
                        bsModal.hide();
                    } else {
                        // 如果没有获取到实例，直接移除DOM元素
                        currentModal.remove();
                        window.operationHistory.showHistory(1);
                    }
                } else {
                    // 如果没有当前模态框，直接显示新的
                    this.showHistory(1);
                }
                
            } catch (error) {
                console.error('清空操作历史失败:', error);
                showToast('清空操作历史失败: ' + error.message, 'error');
            } finally {
                // 隐藏进度遮罩
                if (typeof window.hideProgressOverlay === 'function') {
                    window.hideProgressOverlay();
                }
            }
        }
    }

    // 从本地存储加载历史
    loadFromStorage() {
        const stored = localStorage.getItem('operationHistory');
        if (stored) {
            try {
                this.operations = JSON.parse(stored);
            } catch (error) {
                console.error('加载操作历史失败:', error);
                this.operations = [];
            }
        }
    }

    // 保存到本地存储
    saveToStorage() {
        try {
            localStorage.setItem('operationHistory', JSON.stringify(this.operations));
        } catch (error) {
            console.error('保存操作历史失败:', error);
        }
    }

    // 从服务器加载操作历史记录
    async loadFromServer(page = 1) {
        try {
            const baseUrl = window.location.origin;
            const response = await fetch(`${baseUrl}/operation-history?page=${page}&limit=${this.pageSize}`, {
                credentials: 'include' // 包含认证信息（cookies）
            });

            // 检查响应状态
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            // 检查响应类型
            const contentType = response.headers.get('content-type');
            if (!contentType || !contentType.includes('application/json')) {
                // 如果返回 HTML，可能是重定向到登录页面
                if (contentType && contentType.includes('text/html')) {
                    throw new Error('会话已过期，请重新登录');
                }
                throw new Error(`服务器返回了非 JSON 响应 (${contentType || 'unknown'})`);
            }

            const data = await response.json();

            if (data.success) {
                // 更新分页信息
                this.totalCount = data.total || 0;
                this.totalPages = data.totalPages || 1;

                // 规范化服务器数据，将后端字段映射到前端格式
                const normalizedOperations = (data.operations || []).map(op => ({
                    id: op._id || op.id,
                    type: op.operationType || op.type,
                    itemCount: op.itemCount || 0,
                    sourcePath: op.sourcePath || '未知路径',
                    targetPath: op.targetPath,
                    path: op.sourcePath || op.path,
                    successCount: op.successCount || 0,
                    failedCount: op.failedCount || 0,
                    status: op.status || (op.failedCount === 0 ? 'success' : (op.successCount === 0 ? 'failed' : 'partial')),
                    startTime: op.startTime || op.timestamp || op.createdAt,
                    timestamp: op.startTime || op.timestamp || op.createdAt,
                    details: op.metadata || op.details || {}
                }));

                // 只使用服务器数据，避免重复
                if (page === 1) {
                    this.operations = normalizedOperations;
                } else {
                    const startIndex = (page - 1) * this.pageSize;
                    this.operations.splice(startIndex, this.pageSize, ...normalizedOperations);
                }

                this.saveToStorage();
            }
        } catch (error) {
            console.error('从服务器加载操作历史失败:', error);

            // 如果是会话过期，提示用户
            if (error.message.includes('会话已过期') || error.message.includes('重新登录')) {
                showToast(error.message, 'warning');
                setTimeout(() => {
                    window.location.href = '/login';
                }, 1500);
            }
        }
    }

    // 刷新操作历史记录
    async refreshHistory() {
        await this.loadFromServer();
    }
}

// 创建全局操作历史管理器
window.operationHistory = new OperationHistoryManager();

/**
 * 执行批量下载ZIP
 */
async function performBatchDownloadZip(compressionLevel = '6', enableVolumeSplit = false, volumeSize = null, enableResume = false, resumeMethod = null) {
    // 显示下载进度
    showBatchOperationProgress('ZIP压缩');

    const startTime = new Date();
    const totalItems = selectedItems.length;
    const downloadId = Date.now().toString(36) + Math.random().toString(36).substr(2);

    try {
        // 更新进度
        updateBatchOperationProgress(0, 0, 1);
        updateBatchOperationProgress(0, 0, 1, '正在生成ZIP文件...');

        // 调用后端的batch-download-zip API
        const requestBody = {
            items: selectedItems,
            currentPath: currentPath,
            compressionLevel: parseInt(compressionLevel)
        };

        // 如果启用分卷压缩，添加分卷参数
        if (enableVolumeSplit && volumeSize) {
            requestBody.enableVolumeSplit = true;
            requestBody.volumeSize = parseInt(volumeSize);
        }

        // 如果启用断点续传，添加相关参数
        if (enableResume && resumeMethod) {
            requestBody.enableResume = true;
            requestBody.resumeMethod = resumeMethod;
            requestBody.downloadId = downloadId;
        }

        // 如果启用断点续传且是服务端方式，使用不同的下载策略
        if (enableResume && resumeMethod === 'server') {
            return performServerResumeDownload(requestBody, downloadId, startTime);
        } else if (enableResume && resumeMethod === 'chunk') {
            return performChunkDownload(requestBody, downloadId, startTime);
        }

        const baseUrl = window.location.origin;
        const response = await fetch(baseUrl + '/files/batch-download-zip', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            throw new Error(`下载失败: ${response.statusText}`);
        }

        // 获取ZIP文件
        const blob = await response.blob();

        // 提取文件名
        const timestamp = new Date().toISOString().replace(/[:-]/g, '').substring(0, 15);
        const dirName = currentPath === 'root' ? 'root' : currentPath.split('/').pop();
        const userName = document.querySelector('[data-username]')?.getAttribute('data-username') || 'user';
        const zipFileName = `${userName}_${timestamp}_${dirName}.zip`;

        // 创建下载链接
        const downloadLink = document.createElement('a');
        downloadLink.href = URL.createObjectURL(blob);
        downloadLink.download = zipFileName;
        downloadLink.click();
        URL.revokeObjectURL(downloadLink.href);

        // 隐藏进度
        hideBatchOperationProgress();

        // 显示成功提示
        showToast(`成功下载${totalItems}个项目的ZIP文件！��`, 'success');

        // 记录到本地历史
        if (window.operationHistory) {
            window.operationHistory.addOperation({
                type: 'download',
                itemCount: totalItems,
                sourcePath: currentPath,
                successCount: totalItems,
                failedCount: 0,
                status: 'success',
                timestamp: startTime,
                details: {
                    downloadType: 'zip',
                    zipFileName: zipFileName,
                    itemCount: totalItems
                }
            });
        }

        // 清空选择
        if (typeof selectNoneItems === 'function') selectNoneItems();

    } catch (error) {
        console.error('批量下载ZIP失败:', error);
        hideBatchOperationProgress();
        showToast(`批量下载失败: ${error.message}`, 'error');
    }
}

/**
 * 服务端断点续传下载
 */
async function performServerResumeDownload(requestBody, downloadId, startTime) {
    try {
        // 创建下载记录
        const downloadRecord = {
            id: downloadId,
            type: 'batch-download-zip',
            startTime,
            status: 'downloading',
            requestBody,
            downloadedBytes: 0,
            totalSize: null,
            progress: 0
        };

        // 保存到本地存储
        saveDownloadRecord(downloadRecord);

        // 首先获取文件大小（使用POST请求获取下载信息）
        const baseUrl = window.location.origin;
        const infoResponse = await fetch(baseUrl + '/files/batch-download-zip-info', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify(requestBody)
        });

        if (!infoResponse.ok) {
            throw new Error('无法获取文件信息');
        }

        const info = await infoResponse.json();
        const totalSize = parseInt(info.totalSize || '0');

        // 检查是否有已下载的部分
        const downloadedBytes = getDownloadedBytes(downloadId);

        // 创建下载请求
        const response = await fetch(baseUrl + '/files/batch-download-zip', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(downloadedBytes > 0 ? { 'Range': `bytes=${downloadedBytes}-` } : {})
            },
            credentials: 'include',
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            throw new Error(`下载失败: ${response.statusText}`);
        }

        // 下载文件
        const reader = response.body.getReader();
        const chunks = [];
        let receivedLength = downloadedBytes;

        while (true) {
            const { done, value } = await reader.read();

            if (done) break;

            chunks.push(value);
            receivedLength += value.length;

            // 更新进度
            const progress = totalSize > 0 ? (receivedLength / totalSize) * 100 : 0;
            updateBatchOperationProgress(
                Math.floor(receivedLength / (1024 * 1024)) + 'MB',
                Math.floor(progress) + '%',
                'downloading'
            );

            // 更新下载记录
            updateDownloadRecord(downloadId, {
                downloadedBytes: receivedLength,
                totalSize,
                progress,
                status: 'downloading'
            });
        }

        // 组合所有chunks
        const blob = new Blob(chunks);

        // 创建下载链接
        const downloadLink = document.createElement('a');
        downloadLink.href = URL.createObjectURL(blob);
        downloadLink.download = generateFileName(requestBody, downloadId);
        downloadLink.click();
        URL.revokeObjectURL(downloadLink.href);

        // 完成下载
        hideBatchOperationProgress();
        showToast('ZIP文件下载完成！', 'success');

        // 清理下载记录
        removeDownloadRecord(downloadId);

    } catch (error) {
        console.error('服务端断点续传失败:', error);
        hideBatchOperationProgress();

        // 标记为暂停状态
        updateDownloadRecord(downloadId, {
            status: 'interrupted',
            error: error.message
        });

        showToast(`下载失败: ${error.message}`, 'error');
    }
}

/**
 * 分块下载
 */
async function performChunkDownload(requestBody, downloadId, startTime) {
    try {
        hideBatchOperationProgress();
        showToast('分块下载功能开发中...', 'info');
        // TODO: 实现分块下载逻辑
    } catch (error) {
        console.error('分块下载失败:', error);
        hideBatchOperationProgress();
        showToast('分块下载失败', 'error');
    }
}

/**
 * 保存下载记录
 */
function saveDownloadRecord(record) {
    try {
        const downloads = JSON.parse(localStorage.getItem('pendingDownloads') || '[]');
        downloads.push(record);
        localStorage.setItem('pendingDownloads', JSON.stringify(downloads));
    } catch (error) {
        console.error('保存下载记录失败:', error);
    }
}

/**
 * 更新下载记录
 */
function updateDownloadRecord(downloadId, updates) {
    try {
        const downloads = JSON.parse(localStorage.getItem('pendingDownloads') || '[]');
        const index = downloads.findIndex(d => d.id === downloadId);
        if (index !== -1) {
            downloads[index] = { ...downloads[index], ...updates };
            localStorage.setItem('pendingDownloads', JSON.stringify(downloads));
        }
    } catch (error) {
        console.error('更新下载记录失败:', error);
    }
}

/**
 * 删除下载记录
 */
function removeDownloadRecord(downloadId) {
    try {
        const downloads = JSON.parse(localStorage.getItem('pendingDownloads') || '[]');
        const filteredDownloads = downloads.filter(d => d.id !== downloadId);
        localStorage.setItem('pendingDownloads', JSON.stringify(filteredDownloads));
    } catch (error) {
        console.error('删除下载记录失败:', error);
    }
}

/**
 * 获取已下载的字节数
 */
function getDownloadedBytes(downloadId) {
    try {
        const downloads = JSON.parse(localStorage.getItem('pendingDownloads') || '[]');
        const download = downloads.find(d => d.id === downloadId);
        return download ? download.downloadedBytes || 0 : 0;
    } catch (error) {
        console.error('获取下载字节数失败:', error);
        return 0;
    }
}

/**
 * 生成文件名
 */
function generateFileName(requestBody, downloadId) {
    const timestamp = new Date().toISOString().replace(/[:-]/g, '').substring(0, 15);
    const dirName = requestBody.currentPath === 'root' ? 'root' : path.basename(requestBody.currentPath);
    const compressionLabels = {
        0: 'no-compression',
        1: 'fast',
        6: 'standard',
        9: 'best'
    };

    let fileName = `${timestamp}_${dirName}_download.zip`;

    if (requestBody.compressionLevel !== undefined) {
        fileName = `${timestamp}_${dirName}_${compressionLabels[requestBody.compressionLevel] || 'standard'}.zip`;
    }

    if (requestBody.enableVolumeSplit) {
        fileName = `${timestamp}_${dirName}_volumes.zip`;
    }

    return fileName;
}

/**
 * 显示批量移动对话框
 */
function showBatchMoveDialog() {
    if (selectedItems.length === 0) {
        showToast('请选择要移动的项目', 'warning');
        return;
    }

    // 【新增】严格检查modify权限
    if (!window.userPermissions || (!window.userPermissions.canModify && window.userPermissions.role !== 'admin')) {
        showToast('您没有批量移动的权限（需要modify权限）', 'error');
        return;
    }

    // 【新增】检查用户是否有modify权限的路径配置
    const modifyPaths = window.userPermissions?.modifyPaths || [];
    if (modifyPaths.length === 0 && window.userPermissions?.role !== 'admin') {
        showToast('您没有配置任何移动/复制权限的目录', 'error');
        return;
    }

    const itemList = selectedItems.map(item => `
        <div class="d-flex justify-content-between align-items-center py-1">
            <span class="text-truncate" style="max-width: 250px;" title="${item.name}">
                <i class="bi bi-${item.type === 'directory' ? 'folder-fill text-warning' : 'file-earmark-fill text-primary'} me-2"></i>${item.name}
            </span>
            <small class="text-muted">${item.type === 'directory' ? '目录' : '文件'}</small>
        </div>
    `).join('');

    const modal = document.createElement('div');
    modal.className = 'modal fade';
    modal.innerHTML = `
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
                <div class="modal-header bg-primary text-white">
                    <h5 class="modal-title">
                        <i class="bi bi-arrow-left-right me-2"></i>
                        批量移动确认
                    </h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <div class="alert alert-info">
                        <i class="bi bi-info-circle me-2"></i>
                        即将移动 ${selectedItems.length} 个项目到指定目录
                    </div>

                    <div class="mb-3">
                        <h6><i class="bi bi-list-ul me-2"></i>要移动的项目</h6>
                        <div class="border rounded p-2" style="max-height: 200px; overflow-y: auto;">
                            ${itemList}
                        </div>
                    </div>

                    <div class="mb-3">
                        <label class="form-label">
                            <i class="bi bi-folder-symlink me-2"></i>目标目录
                        </label>
                        <select class="form-select" id="batchMoveTargetPath" autocomplete="off">
                            <option value="">请选择目标目录</option>
                        </select>
                        <div class="form-text">选择要移动到的目标目录</div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                        <i class="bi bi-x-circle me-1"></i>取消
                    </button>
                    <button type="button" class="btn btn-primary" onclick="performBatchMove(this)">
                        <i class="bi bi-arrow-right-circle me-1"></i>确认移动
                    </button>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    // 初始化模态框
    const bsModal = new bootstrap.Modal(modal);
    bsModal.show();

    // 加载目标目录选项
    loadTargetDirectories('batchMoveTargetPath');

    // 模态框关闭时移除焦点
    modal.addEventListener('hide.bs.modal', () => {
        if (document.activeElement && document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
    });

    // 模态框销毁时移除DOM
    modal.addEventListener('hidden.bs.modal', () => {
        document.body.removeChild(modal);
    });
}

/**
 * 执行批量移动
 */
async function performBatchMove(button) {
    // 【统一权限检查】使用统一的权限检查函数
    const permissionCheck = checkBatchOperationPermission('move');
    if (!permissionCheck.hasPermission) {
        showToast(permissionCheck.reason, 'error');
        return;
    }

    const targetPath = document.getElementById('batchMoveTargetPath').value;
    if (!targetPath) {
        showToast('请选择目标目录', 'warning');
        return;
    }

    const startTime = Date.now();
    button.disabled = true;
    button.innerHTML = '<i class="bi bi-hourglass-split me-1"></i>移动中...';

    try {
        // 大批量操作确认
        if (selectedItems.length > 50 && typeof showLargeBatchOperationConfirm === 'function') {
            showLargeBatchOperationConfirm('move', selectedItems.length, async () => {
                await executeBatchMove(button, targetPath);
            });
            return;
        }

        await executeBatchMove(button, targetPath);
    } catch (error) {
        console.error('批量移动失败:', error);

        // 隐藏进度
        if (typeof hideEnhancedBatchOperationProgress === 'function') {
            hideEnhancedBatchOperationProgress();
        } else {
            hideBatchOperationProgress();
        }

        // 优化错误提示
        let errorMessage = error.message || '未知错误';
        if (errorMessage === '未知错误' || !errorMessage) {
            errorMessage = '批量移动失败，请稍后重试';
        }
        showToast(`批量移动失败: ${errorMessage}`, 'error');
    } finally {
        button.disabled = false;
        button.innerHTML = '<i class="bi bi-arrow-right-circle me-1"></i>确认移动';
    }
}

// 执行批量移动的核心逻辑
async function executeBatchMove(button, targetPath) {
    const startTime = Date.now();
    // 保存当前批量移动模态框引用
    let batchMoveModal = null;
    const activeModals = document.querySelectorAll('.modal.show');
    activeModals.forEach(modal => {
        if (modal.innerHTML.includes('批量移动') || modal.innerHTML.includes('batchMoveTargetPath')) {
            batchMoveModal = modal;
        }
    });

    // 显示进度
    if (selectedItems.length > 5 && typeof showEnhancedBatchOperationProgress === 'function') {
        showEnhancedBatchOperationProgress('批量移动', selectedItems.length);
    } else if (selectedItems.length > 20) {
        showBatchOperationProgress('正在批量移动项目...', 0, selectedItems.length);
    }

    try {
        // 【改进】构建符合后端要求的 items 数组 (包含 path、name 和 type)
        const items = selectedItems.map(item => ({
            path: item.path,
            name: item.name,
            type: item.type // 【新增】严格验证项目类型
        }));

        const baseUrl = window.location.origin;
        const response = await fetch(baseUrl + '/files/batch-move', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify({
                items: items,
                targetPath: targetPath
            })
        });

        // 【改进】处理各种HTTP状态码，提供更详细的错误信息
        if (response.status === 403) {
            let errorMessage = '权限不足：您没有移动这些项目的权限';
            try {
                const errorData = await response.json();
                if (errorData.message) {
                    // 优化错误信息，提供更友好的提示
                    if (errorData.message.includes('无权限')) {
                        errorMessage = `权限不足：${errorData.message}`;
                    } else {
                        errorMessage = errorData.message;
                    }
                }
            } catch (e) {
                console.error('解析错误响应失败:', e);
            }
            throw new Error(errorMessage);
        }

        if (!response.ok) {
            let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
            try {
                const errorData = await response.json();
                if (errorData.message) {
                    errorMessage = errorData.message;
                } else if (errorData.error) {
                    errorMessage = errorData.error;
                }
            } catch (e) {
                console.error('解析错误响应失败:', e);
            }
            throw new Error(errorMessage);
        }

        const result = await response.json();

        // 【性能优化】使用Map数据结构，时间复杂度从O(n²)降至O(n)
        const successMap = new Map();
        (result.results?.success || []).forEach(r => {
            successMap.set((r.item || '').toLowerCase(), true);
        });
        
        const failedMap = new Map();
        (result.results?.failed || []).forEach(r => {
            failedMap.set((r.item || '').toLowerCase(), r);
        });

        // 【性能优化】一次遍历完成结果映射，同步进度更新
        const results = selectedItems.map((item, index) => {
            const itemKey = (item.name || '').toLowerCase();
            const isSuccess = successMap.has(itemKey) && !failedMap.has(itemKey);
            const failureInfo = failedMap.get(itemKey);

            // 【性能优化】合并进度更新，减少函数调用开销
            if (typeof updateEnhancedBatchOperationProgress === 'function' && index % 5 === 0) {
                updateEnhancedBatchOperationProgress(
                    index + 1,
                    selectedItems.length,
                    item.name,
                    isSuccess ? null : (failureInfo?.reason || '未知错误')
                );
            }

            return {
                item: item,
                success: isSuccess,
                result: failureInfo ? { success: false, reason: failureInfo.reason } : { success: true }
            };
        });
        
        // 最后一次确保进度更新到100%
        if (typeof updateEnhancedBatchOperationProgress === 'function') {
            updateEnhancedBatchOperationProgress(selectedItems.length, selectedItems.length, '', null);
        }
        // 隐藏进度
        if (typeof hideEnhancedBatchOperationProgress === 'function') {
            hideEnhancedBatchOperationProgress();
        } else {
            hideBatchOperationProgress();
        }

        const successCount = results.filter(r => r.success).length;
        const failedCount = results.length - successCount;

        // 关闭批量移动模态框
        if (batchMoveModal) {
            const bsModal = bootstrap.Modal.getInstance(batchMoveModal);
            if (bsModal) {
                bsModal.hide();
            }
        }

        // 使用增强的结果显示
        if (typeof showBatchOperationResult === 'function') {
            showBatchOperationResult('move', results, targetPath);
        } else {
            // 回退到简单的Toast提示
            if (failedCount === 0) {
                showToast(`成功移动 ${successCount} 个项目！`, 'success');
            } else if (successCount === 0) {
                showToast(`移动失败，共 ${failedCount} 个项目`, 'error');
            } else {
                showToast(`部分完成：成功 ${successCount} 个，失败 ${failedCount} 个`, 'warning');
            }
        }

        // 记录到本地历史
        if (window.operationHistory) {
            window.operationHistory.addOperation({
                type: 'move',
                itemCount: selectedItems.length,
                sourcePath: currentPath,
                targetPath: targetPath,
                successCount: successCount,
                failedCount: failedCount,
                status: failedCount === 0 ? 'success' : (successCount === 0 ? 'failed' : 'partial'),
                timestamp: startTime,
                details: {
                    results: results
                }
            });
        }

        // 刷新文件列表和目录树
        if (typeof loadFileList === 'function') {
            loadFileList(currentPath);
        }
        if (typeof loadFileTree === 'function') {
            loadFileTree();
        }

        // 清空选择
        if (typeof selectNoneItems === 'function') {
            selectNoneItems();
        }

        const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);

    } catch (error) {
        console.error('批量移动失败:', error);

        // 隐藏进度
        if (typeof hideEnhancedBatchOperationProgress === 'function') {
            hideEnhancedBatchOperationProgress();
        } else {
            hideBatchOperationProgress();
        }

        // 关闭批量移动模态框
        if (batchMoveModal) {
            const bsModal = bootstrap.Modal.getInstance(batchMoveModal);
            if (bsModal) {
                bsModal.hide();
            }
        }

        // 优化错误提示
        let errorMessage = error.message || '未知错误';
        if (errorMessage === '未知错误' || !errorMessage) {
            errorMessage = '批量移动失败，请稍后重试';
        }
        showToast(`批量移动失败: ${errorMessage}`, 'error');

        throw error;
    }
}

/**
 * 显示批量复制对话框
 */
function showBatchCopyDialog() {
    if (selectedItems.length === 0) {
        showToast('请选择要复制的项目', 'warning');
        return;
    }

    // 【新增】严格检查modify权限
    if (!window.userPermissions || (!window.userPermissions.canModify && window.userPermissions.role !== 'admin')) {
        showToast('您没有批量复制的权限（需要modify权限）', 'error');
        return;
    }

    // 【新增】检查用户是否有modify权限的路径配置
    const modifyPaths = window.userPermissions?.modifyPaths || [];
    if (modifyPaths.length === 0 && window.userPermissions?.role !== 'admin') {
        showToast('您没有配置任何移动/复制权限的目录', 'error');
        return;
    }

    const itemList = selectedItems.map(item => `
        <div class="d-flex justify-content-between align-items-center py-1">
            <span class="text-truncate" style="max-width: 250px;" title="${item.name}">
                <i class="bi bi-${item.type === 'directory' ? 'folder-fill text-warning' : 'file-earmark-fill text-primary'} me-2"></i>${item.name}
            </span>
            <small class="text-muted">${item.type === 'directory' ? '目录' : '文件'}</small>
        </div>
    `).join('');

    const modal = document.createElement('div');
    modal.className = 'modal fade';
    modal.innerHTML = `
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
                <div class="modal-header bg-success text-white">
                    <h5 class="modal-title">
                        <i class="bi bi-files me-2"></i>
                        批量复制确认
                    </h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <div class="alert alert-info">
                        <i class="bi bi-info-circle me-2"></i>
                        即将复制 ${selectedItems.length} 个项目到指定目录
                    </div>

                    <div class="mb-3">
                        <h6><i class="bi bi-list-ul me-2"></i>要复制的项目</h6>
                        <div class="border rounded p-2" style="max-height: 200px; overflow-y: auto;">
                            ${itemList}
                        </div>
                    </div>

                    <div class="mb-3">
                        <label class="form-label">
                            <i class="bi bi-folder-symlink me-2"></i>目标目录
                        </label>
                        <select class="form-select" id="batchCopyTargetPath" autocomplete="off">
                            <option value="">请选择目标目录</option>
                        </select>
                        <div class="form-text">选择要复制到的目标目录</div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                        <i class="bi bi-x-circle me-1"></i>取消
                    </button>
                    <button type="button" class="btn btn-success" onclick="performBatchCopy(this)">
                        <i class="bi bi-files me-1"></i>确认复制
                    </button>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    // 初始化模态框
    const bsModal = new bootstrap.Modal(modal);
    bsModal.show();

    // 加载目标目录选项
    loadTargetDirectories('batchCopyTargetPath');

    // 模态框关闭时移除焦点
    modal.addEventListener('hide.bs.modal', () => {
        if (document.activeElement && document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
    });

    // 模态框销毁时移除DOM
    modal.addEventListener('hidden.bs.modal', () => {
        document.body.removeChild(modal);
    });
}

/**
 * 执行批量复制
 */
async function performBatchCopy(button) {
    // 【统一权限检查】使用统一的权限检查函数
    const permissionCheck = checkBatchOperationPermission('copy');
    if (!permissionCheck.hasPermission) {
        showToast(permissionCheck.reason, 'error');
        return;
    }

    const targetPath = document.getElementById('batchCopyTargetPath').value;
    if (!targetPath) {
        showToast('请选择目标目录', 'warning');
        return;
    }

    const startTime = Date.now();
    button.disabled = true;
    button.innerHTML = '<i class="bi bi-hourglass-split me-1"></i>复制中...';

    try {
        // 大批量操作确认
        if (selectedItems.length > 50 && typeof showLargeBatchOperationConfirm === 'function') {
            showLargeBatchOperationConfirm('copy', selectedItems.length, async () => {
                await executeBatchCopy(button, targetPath);
            });
            return;
        }

        await executeBatchCopy(button, targetPath);
    } catch (error) {
        console.error('批量复制失败:', error);

        // 隐藏进度
        if (typeof hideEnhancedBatchOperationProgress === 'function') {
            hideEnhancedBatchOperationProgress();
        } else {
            hideBatchOperationProgress();
        }

        // 优化错误提示
        let errorMessage = error.message || '未知错误';
        if (errorMessage === '未知错误' || !errorMessage) {
            errorMessage = '批量复制失败，请稍后重试';
        }
        showToast(`批量复制失败: ${errorMessage}`, 'error');
    } finally {
        button.disabled = false;
        button.innerHTML = '<i class="bi bi-files me-1"></i>确认复制';
    }
}

// 执行批量复制的核心逻辑
async function executeBatchCopy(button, targetPath) {
    const startTime = Date.now();
    // 显示进度
    if (selectedItems.length > 5 && typeof showEnhancedBatchOperationProgress === 'function') {
        showEnhancedBatchOperationProgress('批量复制', selectedItems.length);
    } else if (selectedItems.length > 20) {
        showBatchOperationProgress('正在批量复制项目...', 0, selectedItems.length);
    }

    try {
        // 【性能优化】构建项目时不增加不必要的字段
        const items = selectedItems.map(item => ({
            path: item.path,
            name: item.name
        }));

        const baseUrl = window.location.origin;
        // 【性能优化】使用AbortController，一旦超时上湖端有恐怕会丢成本文件自简提示I/O錯误
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), Math.max(30000, selectedItems.length * 10));
        
        const response = await fetch(baseUrl + '/files/batch-copy', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify({
                items: items,
                targetPath: targetPath
            }),
            signal: controller.signal
        });
        
        clearTimeout(timeoutId);

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const result = await response.json();

        // 【性能优化】使用Set结构速度更快
        const failedSet = new Set((result.failedItems || []).map(p => (p || '').toLowerCase()));
        
        // 【性能优化】一次遍历，合并结果映射
        const results = selectedItems.map((item, index) => {
            const itemPath = (item.path || '').toLowerCase();
            const isSuccess = result.success && !failedSet.has(itemPath);
            
            // 【性能优化】每5个更新一次进度，减少DOM操作
            if (typeof updateEnhancedBatchOperationProgress === 'function' && index % 5 === 0) {
                updateEnhancedBatchOperationProgress(
                    index + 1,
                    selectedItems.length,
                    item.name,
                    null
                );
            }
            
            return {
                item: item,
                success: isSuccess,
                result: isSuccess ? { success: true } : result
            };
        });
        
        // 最后一次确保进度更新到100%
        if (typeof updateEnhancedBatchOperationProgress === 'function') {
            updateEnhancedBatchOperationProgress(selectedItems.length, selectedItems.length, '', null);
        }

        // 隐藏进度
        if (typeof hideEnhancedBatchOperationProgress === 'function') {
            hideEnhancedBatchOperationProgress();
        } else {
            hideBatchOperationProgress();
        }

        const successCount = results.filter(r => r.success).length;
        const failedCount = results.length - successCount;

        // 使用增强的结果显示
        if (typeof showBatchOperationResult === 'function') {
            showBatchOperationResult('copy', results, targetPath);
        } else {
            // 回退到简单的Toast提示
            if (failedCount === 0) {
                showToast(`成功复制 ${successCount} 个项目！`, 'success');
            } else if (successCount === 0) {
                showToast(`复制失败，共 ${failedCount} 个项目`, 'error');
            } else {
                showToast(`部分完成：成功 ${successCount} 个，失败 ${failedCount} 个`, 'warning');
            }
        }

        // 记录到本地历史
        if (window.operationHistory) {
            window.operationHistory.addOperation({
                type: 'copy',
                itemCount: selectedItems.length,
                sourcePath: currentPath,
                targetPath: targetPath,
                successCount: successCount,
                failedCount: failedCount,
                status: failedCount === 0 ? 'success' : (successCount === 0 ? 'failed' : 'partial'),
                timestamp: startTime,
                details: {
                    results: results
                }
            });
        }

        // 刷新文件列表和目录树
        if (typeof loadFileList === 'function') loadFileList(currentPath);
        if (typeof loadFileTree === 'function') loadFileTree();

        // 如果在对话框中执行，尝试关闭对话框
        if (button) {
            const modalElement = button.closest('.modal');
            if (modalElement) {
                const bsModal = bootstrap.Modal.getInstance(modalElement);
                if (bsModal) bsModal.hide();
            }
        }

    } catch (error) {
        console.error('批量复制执行出错:', error);
        if (typeof hideEnhancedBatchOperationProgress === 'function') {
            hideEnhancedBatchOperationProgress();
        } else {
            hideBatchOperationProgress();
        }
        showToast(`批量复制失败: ${error.message}`, 'error');
    }

    // 清空选择
    if (typeof selectNoneItems === 'function') selectNoneItems();
}

/**
 * 执行批量复制
 */
async function performBatchCopy(button) {
    // 【统一权限检查】使用统一的权限检查函数
    const permissionCheck = checkBatchOperationPermission('copy');
    if (!permissionCheck.hasPermission) {
        showToast(permissionCheck.reason, 'error');
        return;
    }

    const targetPath = document.getElementById('batchCopyTargetPath').value;
    if (!targetPath) {
        showToast('请选择目标目录', 'warning');
        return;
    }

    const startTime = Date.now();
    button.disabled = true;
    button.innerHTML = '<i class="bi bi-hourglass-split me-1"></i>复制中...';

    try {
        // 大批量操作确认
        if (selectedItems.length > 50 && typeof showLargeBatchOperationConfirm === 'function') {
            showLargeBatchOperationConfirm('copy', selectedItems.length, async () => {
                await executeBatchCopy(button, targetPath);
            });
            return;
        }

        await executeBatchCopy(button, targetPath);
    } catch (error) {
        console.error('批量复制失败:', error);

        // 隐藏进度
        if (typeof hideEnhancedBatchOperationProgress === 'function') {
            hideEnhancedBatchOperationProgress();
        } else {
            hideBatchOperationProgress();
        }

        // 优化错误提示
        let errorMessage = error.message || '未知错误';
        if (errorMessage === '未知错误' || !errorMessage) {
            errorMessage = '批量复制失败，请稍后重试';
        }
        showToast(`批量复制失败: ${errorMessage}`, 'error');
    } finally {
        button.disabled = false;
        button.innerHTML = '<i class="bi bi-files me-1"></i>确认复制';
    }
}

// 执行批量复制的核心逻辑
async function executeBatchCopy(button, targetPath) {
    const startTime = Date.now();
    // 保存当前批量复制模态框引用
    let batchCopyModal = null;
    const activeModals = document.querySelectorAll('.modal.show');
    activeModals.forEach(modal => {
        if (modal.innerHTML.includes('批量复制') || modal.innerHTML.includes('batchCopyTargetPath')) {
            batchCopyModal = modal;
        }
    });

    // 显示进度
    if (selectedItems.length > 5 && typeof showEnhancedBatchOperationProgress === 'function') {
        showEnhancedBatchOperationProgress('批量复制', selectedItems.length);
    } else if (selectedItems.length > 20) {
        showBatchOperationProgress('正在批量复制项目...', 0, selectedItems.length);
    }

    try {
        // 【改进】构建符合后端要求的 items 数组 (包含 path、name 和 type)
        const items = selectedItems.map(item => ({
            path: item.path,
            name: item.name,
            type: item.type // 【新增】严格验证项目类型
        }));

        const baseUrl = window.location.origin;
        const response = await fetch(baseUrl + '/files/batch-copy', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify({
                items: items,
                targetPath: targetPath
            })
        });

        // 【改进】处理各种HTTP状态码，提供更详细的错误信息
        if (response.status === 403) {
            let errorMessage = '权限不足：您没有复制这些项目的权限';
            try {
                const errorData = await response.json();
                if (errorData.message) {
                    // 优化错误信息，提供更友好的提示
                    if (errorData.message.includes('无权限')) {
                        errorMessage = `权限不足：${errorData.message}`;
                    } else {
                        errorMessage = errorData.message;
                    }
                }
            } catch (e) {
                console.error('解析错误响应失败:', e);
            }
            throw new Error(errorMessage);
        }

        if (!response.ok) {
            let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
            try {
                const errorData = await response.json();
                if (errorData.message) {
                    errorMessage = errorData.message;
                } else if (errorData.error) {
                    errorMessage = errorData.error;
                }
            } catch (e) {
                console.error('解析错误响应失败:', e);
            }
            throw new Error(errorMessage);
        }

        const result = await response.json();

        // 生成结果数组
        const results = [];
        selectedItems.forEach((item, index) => {
            // 【改进】更准确的成功判断逻辑
            const itemResult = result.results?.success?.find(r => r.item === item.name);
            const itemFailure = result.results?.failed?.find(r => r.item === item.name);
            const isSuccess = !!itemResult && !itemFailure;

            results.push({
                item: item,
                success: isSuccess,
                result: itemFailure ? { success: false, reason: itemFailure.reason } : { success: true }
            });

            // 使用增强的进度更新
            if (typeof updateEnhancedBatchOperationProgress === 'function') {
                updateEnhancedBatchOperationProgress(
                    index + 1,
                    selectedItems.length,
                    item.name,
                    isSuccess ? null : (itemFailure?.reason || '未知错误')
                );
            } else {
                updateBatchOperationProgress(
                    `${isSuccess ? '✓' : '✗'} 复制: ${item.name}`,
                    index + 1,
                    selectedItems.length
                );
            }
        });

        // 隐藏进度
        if (typeof hideEnhancedBatchOperationProgress === 'function') {
            hideEnhancedBatchOperationProgress();
        } else {
            hideBatchOperationProgress();
        }

        const successCount = results.filter(r => r.success).length;
        const failedCount = results.length - successCount;

        // 关闭批量复制模态框
        if (batchCopyModal) {
            const bsModal = bootstrap.Modal.getInstance(batchCopyModal);
            if (bsModal) {
                bsModal.hide();
            }
        }

        // 使用增强的结果显示
        if (typeof showBatchOperationResult === 'function') {
            showBatchOperationResult('copy', results, targetPath);
        } else {
            // 回退到简单的Toast提示
            if (failedCount === 0) {
                showToast(`成功复制 ${successCount} 个项目！`, 'success');
            } else if (successCount === 0) {
                showToast(`复制失败，共 ${failedCount} 个项目`, 'error');
            } else {
                showToast(`部分完成：成功 ${successCount} 个，失败 ${failedCount} 个`, 'warning');
            }
        }

        // 记录到本地历史
        if (window.operationHistory) {
            window.operationHistory.addOperation({
                type: 'copy',
                itemCount: selectedItems.length,
                sourcePath: currentPath,
                targetPath: targetPath,
                successCount: successCount,
                failedCount: failedCount,
                status: failedCount === 0 ? 'success' : (successCount === 0 ? 'failed' : 'partial'),
                timestamp: startTime,
                details: {
                    results: results
                }
            });
        }

        // 刷新文件列表和目录树
        if (typeof loadFileList === 'function') {
            loadFileList(currentPath);
        }
        if (typeof loadFileTree === 'function') {
            loadFileTree();
        }

        // 清空选择
        if (typeof selectNoneItems === 'function') {
            selectNoneItems();
        }

        const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);

    } catch (error) {
        console.error('批量复制失败:', error);

        // 隐藏进度
        if (typeof hideEnhancedBatchOperationProgress === 'function') {
            hideEnhancedBatchOperationProgress();
        } else {
            hideBatchOperationProgress();
        }

        // 关闭批量复制模态框
        if (batchCopyModal) {
            const bsModal = bootstrap.Modal.getInstance(batchCopyModal);
            if (bsModal) {
                bsModal.hide();
            }
        }

        // 优化错误提示
        let errorMessage = error.message || '未知错误';
        if (errorMessage === '未知错误' || !errorMessage) {
            errorMessage = '批量复制失败，请稍后重试';
        }
        showToast(`批量复制失败: ${errorMessage}`, 'error');

        throw error;
    }
}

/**
 * 加载目标目录选项
 */
function loadTargetDirectories(selectId) {
    const select = document.getElementById(selectId);
    if (!select) return;

    // 获取当前用户权限
    const baseUrl = window.location.origin;
    fetch(baseUrl + '/files/permissions')
        .then(response => response.json())
        .then(permissions => {
            // 使用 modifyPaths 而不是 browseDirectories
            // 因为批量移动/复制需要 modify 权限
            const modifyPaths = permissions.modifyPaths || permissions.modify || [];

            if (modifyPaths && modifyPaths.length > 0) {
                modifyPaths.forEach((serverPath, index) => {
                    // 将Windows服务器路径转换为客户端路径
                    const clientPath = convertServerPathToClientPath(serverPath);

                    const option = document.createElement('option');
                    option.value = clientPath;
                    option.textContent = (clientPath === 'root' ? '根目录' : clientPath) + ' (修改权限目录)';
                    select.appendChild(option);

                    // 为每个权限目录递归加载所有子目录（无层级限制）
                    loadTargetSubdirectories(select, clientPath, 0);

                    // 在不同权限目录之间添加分隔符
                    if (index < modifyPaths.length - 1) {
                        const separator = document.createElement('option');
                        separator.disabled = true;
                        separator.textContent = '─────────────';
                        select.appendChild(separator);
                    }
                });
            } else {
                console.warn('未找到修改目录权限,响应:', permissions);
                // 显示提示信息
                const option = document.createElement('option');
                option.disabled = true;
                option.textContent = '无可用目录（您没有修改权限）';
                select.appendChild(option);
            }
        })
        .catch(error => {
            console.error('加载目录权限失败:', error);
            showToast('加载目录权限失败', 'error');
            // 显示错误提示
            const option = document.createElement('option');
            option.disabled = true;
            option.textContent = '加载权限失败';
            select.appendChild(option);
        });
}

/**
 * 将Windows服务器路径转换为客户端路径
 * 例如：E:\案件归档目录 -> root案件归档目录
 */
function convertServerPathToClientPath(serverPath) {
    if (!serverPath) return 'root';
    
    // 如果已经是客户端格式（包含 / 且不包含 \\），直接返回
    if (!serverPath.includes('\\')) {
        return serverPath;
    }
    
    // 获取当前系统的驱动盘符（通常是 E:\ 或 C:\）
    // 查找第一个 \ 的位置来获取驱动盘符
    const driveMatch = serverPath.match(/^[A-Z]:\\/);
    if (driveMatch) {
        const relative = serverPath.substring(3); // 移除驱动盘符和冒号反斜杠（如 '/mnt/usb-archive/'）
        return 'root' + (relative ? '/' + relative.replace(/\\/g, '/') : '');
    }
    
    // 其他情况，用斜杠替换反斜杠
    return serverPath.replace(/\\/g, '/');
}

/**
 * 递归加载目标目录的子目录（无层级限制）
 * @param {HTMLSelectElement} selectElement - 下拉选择框元素
 * @param {string} parentPath - 父目录路径（客户端格式）
 * @param {number} currentLevel - 当前层级（0=权限目录，1=子目录，2=孙目录...）
 */
function loadTargetSubdirectories(selectElement, parentPath, currentLevel) {
    // 移除层级限制，递归加载所有子目录
    if (!parentPath) {
        return;
    }

    const baseUrl = window.location.origin;

    // 重点：确保 parentPath 是客户端格式，用 encodeURIComponent 编码传给后端

    fetch(baseUrl + `/files/list?path=${encodeURIComponent(parentPath)}`, {
        credentials: 'include'
    })
        .then(response => {
            if (!response.ok) {
                console.warn(`加载失败,状态码: ${response.status},路径: ${parentPath}`);
                throw new Error(`HTTP ${response.status}`);
            }
            return response.json();
        })
        .then(data => {
            if (Array.isArray(data)) {
                // 只获取目录
                const directories = data.filter(item => item.type === 'directory');

                directories.forEach(dir => {
                    // 正确构建子目录的客户端路径，统一使用 / 分隔符
                    const fullPath = parentPath === 'root'
                        ? `root/${dir.name}`
                        : `${parentPath}/${dir.name}`;
                    const indentation = '&nbsp;&nbsp;'.repeat((currentLevel + 1) * 2);

                    const option = document.createElement('option');
                    option.value = fullPath;
                    // 使用 HTML 实体来显示缩进，显示层级信息
                    const level = currentLevel + 1;
                    option.innerHTML = `${indentation}├─ ${dir.name}`;
                    selectElement.appendChild(option);


                    // 递归加载子目录的子目录（无层级限制）
                    loadTargetSubdirectories(selectElement, fullPath, currentLevel + 1);
                });
            }
        })
        .catch(error => {
            console.warn(`加载 ${parentPath} 的子目录失败:`, error);
            // 静默失败，不影响主流程
        });
}

/**
 * 增强的批量操作结果显示函数
 * 支持显示详细的成功/失败结果
 */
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

    // 清理DOM
    modal.addEventListener('hidden.bs.modal', () => {
        if (document.body.contains(modal)) {
            document.body.removeChild(modal);
        }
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
    if (!item.result) return '未知错误';
    
    // 如果 result 有 message 属性
    if (item.result.message) return item.result.message;
    
    // 如果 result 是字符串
    if (typeof item.result === 'string') return item.result;
    
    // 如果 result 有 error 属性
    if (item.result.error) return item.result.error;
    
    return '操作失败';
}

// 刷新当前视图
function refreshCurrentView() {
    // 刷新文件列表
    if (typeof loadFileList === 'function') {
        loadFileList(currentPath);
    }
    
    // 刷新文件树
    if (typeof loadFileTree === 'function') {
        loadFileTree();
    }
    
    // 刷新操作历史
    if (typeof window.operationHistory !== 'undefined') {
        window.operationHistory.refreshHistory();
    }
}

// 导出函数供其他文件使用
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        showDeleteConfirmationDialog,
        performBatchDelete,
        showBatchMoveDialog,
        performBatchMove,
        showBatchCopyDialog,
        performBatchCopy,
        showBatchDownloadDialogEnhanced,
        performBatchDownloadEnhanced,
        performBatchDownloadZip,
        showBatchOperationProgress,
        hideBatchOperationProgress,
        updateBatchOperationProgress,
        showBatchOperationResult,
        getOperationTypeName,
        getErrorMessage,
        refreshCurrentView,
        OperationHistoryManager
    };
}
