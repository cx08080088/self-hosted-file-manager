/**
 * 压缩包解压缩功能
 *
 * 支持: .zip, .rar, .tar.gz, .7z
 * 功能: 解压缩到指定目录，显示进度
 */

// 支持的压缩格式
const SUPPORTED_ARCHIVE_FORMATS = [
    { ext: '.zip', name: 'ZIP压缩包', icon: 'bi-file-zip' },
    { ext: '.rar', name: 'RAR压缩包', icon: 'bi-file-earmark-zip' },
    { ext: '.tar.gz', name: 'TAR.GZ压缩包', icon: 'bi-file-earmark-zip' },
    { ext: '.tgz', name: 'TAR.GZ压缩包', icon: 'bi-file-earmark-zip' },
    { ext: '.7z', name: '7Z压缩包', icon: 'bi-file-earmark-zip' }
];

// 全局进度跟踪变量
let extractStartTime = null;
let extractTotalFiles = 0;
let extractUpdateInterval = null;
let progressEventSource = null; // 用于SSE连接

/**
 * 检查文件是否为支持的压缩格式
 * @param {string} filename - 文件名
 * @returns {Object|null} 支持的格式对象，如果不支持返回null
 */
function isSupportedArchive(filename) {
    if (!filename || typeof filename !== 'string') return null;

    const lowerFilename = filename.toLowerCase();
    return SUPPORTED_ARCHIVE_FORMATS.find(format =>
        lowerFilename.endsWith(format.ext)
    ) || null;
}

/**
 * 显示解压缩选项对话框
 * @param {string} archivePath - 压缩包路径
 * @param {string} archiveName - 压缩包名称
 */
function showExtractDialog(archivePath, archiveName) {
    const modalId = 'extractOptionsModal';
    let modalElement = document.getElementById(modalId);

    if (!modalElement) {
        modalElement = document.createElement('div');
        modalElement.id = modalId;
        modalElement.className = 'modal fade';
        modalElement.setAttribute('aria-labelledby', 'extractOptionsModalLabel');
        modalElement.setAttribute('aria-hidden', 'true');
        document.body.appendChild(modalElement);
    }

    // 构建目标目录选项（当前目录或新建子目录）
    const extractDirName = archiveName.replace(/\.(zip|rar|tar\.gz|tgz|7z)$/i, '');

    modalElement.innerHTML = `
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header bg-primary text-white">
                    <h5 class="modal-title" id="extractOptionsModalLabel">
                        <i class="bi bi-box-seam me-2"></i>解压缩选项
                    </h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="关闭"></button>
                </div>
                <div class="modal-body">
                    <div class="mb-3">
                        <h6 class="mb-2">
                            <i class="bi bi-file-earmark-zip text-primary me-2"></i>
                            ${archiveName}
                        </h6>
                    </div>

                    <div class="mb-4">
                        <label class="form-label fw-bold">解压缩到：</label>
                        <div class="form-check mb-2">
                            <input type="radio" class="form-check-input" name="extractTarget"
                                   id="extractToCurrent" value="current" checked>
                            <label class="form-check-label" for="extractToCurrent">
                                <i class="bi bi-folder me-2 text-muted"></i>
                                当前目录
                            </label>
                        </div>
                        <div class="form-check">
                            <input type="radio" class="form-check-input" name="extractTarget"
                                   id="extractToNew" value="new">
                            <label class="form-check-label" for="extractToNew">
                                <i class="bi bi-folder-plus me-2 text-warning"></i>
                                新建子目录：<strong>${escapeHtml(extractDirName)}</strong>
                            </label>
                        </div>
                    </div>

                    <div class="alert alert-info d-flex align-items-start" role="alert">
                        <i class="bi bi-info-circle-fill me-2 flex-shrink-0"></i>
                        <div>
                            <strong>提示：</strong>
                            <ul class="mb-0 mt-1 small">
                                <li>解压缩操作将在服务器端执行</li>
                                <li>如果文件已存在，将自动重命名</li>
                                <li>大文件解压缩可能需要较长时间</li>
                            </ul>
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                        <i class="bi bi-x-lg me-1"></i>取消
                    </button>
                    <button type="button" class="btn btn-primary" onclick="checkExtractConflict('${archivePath}', '${archiveName.replace(/'/g, "\\'")}')">
                        <i class="bi bi-box-arrow-down-right me-1"></i>开始解压
                    </button>
                </div>
            </div>
        </div>
    `;

    const modal = new bootstrap.Modal(modalElement);
    modal.show();
}

/**
 * 检查解压冲突并显示确认对话框
 * @param {string} archivePath - 压缩包路径
 * @param {string} archiveName - 压缩包名称
 */
function checkExtractConflict(archivePath, archiveName) {
    const extractToNew = document.querySelector('input[name="extractTarget"]:checked').value === 'new';
    const extractDirName = archiveName.replace(/\.(zip|rar|tar\.gz|tgz|7z)$/i, '');

    // 发送请求检查目标目录是否存在
    fetch('/files/check-extract-conflict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
            archivePath: archivePath,
            targetPath: extractToNew ? extractDirName : '',
            createNewDir: extractToNew
        })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success && data.hasConflict) {
            // 存在冲突，显示覆盖/重命名对话框
            showConflictDialog(archivePath, archiveName, data.targetDir, data.existingFiles);
        } else {
            // 无冲突，直接开始解压
            startExtract(archivePath, archiveName);
        }
    })
    .catch(error => {
        console.error('检查解压冲突失败:', error);
        // 如果检查失败，直接解压
        startExtract(archivePath, archiveName);
    });
}

/**
 * 显示冲突确认对话框
 * @param {string} archivePath - 压缩包路径
 * @param {string} archiveName - 压缩包名称
 * @param {string} targetDir - 目标目录
 * @param {Array} existingFiles - 已存在的文件列表
 */
function showConflictDialog(archivePath, archiveName, targetDir, existingFiles) {
    const modalId = 'extractConflictModal';
    let modalElement = document.getElementById(modalId);

    if (!modalElement) {
        modalElement = document.createElement('div');
        modalElement.id = modalId;
        modalElement.className = 'modal fade';
        modalElement.setAttribute('aria-labelledby', 'extractConflictModalLabel');
        modalElement.setAttribute('aria-hidden', 'true');
        document.body.appendChild(modalElement);
    }

    // 显示前10个已存在文件
    const displayFiles = existingFiles.slice(0, 10);
    const moreFilesCount = existingFiles.length - 10;

    modalElement.innerHTML = `
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header bg-warning">
                    <h5 class="modal-title" id="extractConflictModalLabel">
                        <i class="bi bi-exclamation-triangle-fill me-2"></i>解压目录已存在
                    </h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="关闭"></button>
                </div>
                <div class="modal-body">
                    <div class="alert alert-warning">
                        <i class="bi bi-folder-fill me-2"></i>
                        目录 <strong>${escapeHtml(targetDir)}</strong> 已存在，包含 ${existingFiles.length} 个文件/文件夹。
                    </div>

                    <div class="mb-3">
                        <label class="form-label fw-bold">请选择解压方式：</label>
                        <div class="list-group">
                            <button type="button" class="list-group-item list-group-item-action" onclick="selectExtractMode('overwrite')">
                                <div class="d-flex align-items-center">
                                    <input type="radio" class="form-check-input me-3" name="extractMode" value="overwrite" id="modeOverwrite">
                                    <div>
                                        <strong class="d-block text-primary">覆盖现有文件</strong>
                                        <small class="text-muted">同名文件将被覆盖，此操作无法撤销</small>
                                    </div>
                                </div>
                            </button>
                            <button type="button" class="list-group-item list-group-item-action" onclick="selectExtractMode('rename')">
                                <div class="d-flex align-items-center">
                                    <input type="radio" class="form-check-input me-3" name="extractMode" value="rename" id="modeRename" checked>
                                    <div>
                                        <strong class="d-block text-success">重命名解压目录</strong>
                                        <small class="text-muted">创建新目录，保留原目录内容</small>
                                    </div>
                                </div>
                            </button>
                        </div>
                    </div>

                    <!-- 重命名选项 -->
                    <div id="renameOptions" class="mb-3">
                        <label class="form-label">新目录名称：</label>
                        <input type="text" class="form-control" id="newDirectoryName" value="${escapeHtml(targetDir)}" placeholder="输入新的目录名称">
                        <div class="form-text">系统会自动添加序号避免冲突</div>
                    </div>

                    <!-- 已存在文件列表 -->
                    <div class="mt-3">
                        <small class="text-muted">已存在的文件：</small>
                        <ul class="list-unstyled small mt-2" style="max-height: 150px; overflow-y: auto;">
                            ${displayFiles.map(file => `
                                <li class="mb-1">
                                    <i class="bi bi-file-text me-1"></i>${escapeHtml(file)}
                                </li>
                            `).join('')}
                            ${moreFilesCount > 0 ? `<li class="text-muted">... 还有 ${moreFilesCount} 个文件</li>` : ''}
                        </ul>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                        <i class="bi bi-x-lg me-1"></i>取消
                    </button>
                    <button type="button" class="btn btn-primary" onclick="confirmExtractWithMode('${archivePath}', '${archiveName.replace(/'/g, "\\'")}')">
                        <i class="bi bi-check-lg me-1"></i>确认解压
                    </button>
                </div>
            </div>
        </div>
    `;

    const optionsModal = bootstrap.Modal.getInstance(document.getElementById('extractOptionsModal'));
    if (optionsModal) optionsModal.hide();

    const modal = new bootstrap.Modal(modalElement);
    modal.show();
}

/**
 * 选择解压模式
 * @param {string} mode - 模式 (overwrite | rename)
 */
function selectExtractMode(mode) {
    document.querySelectorAll('input[name="extractMode"]').forEach(radio => {
        radio.checked = radio.value === mode;
    });

    const renameOptions = document.getElementById('renameOptions');
    if (mode === 'rename') {
        renameOptions.style.display = 'block';
    } else {
        renameOptions.style.display = 'none';
    }
}

/**
 * 确认解压（带模式）
 * @param {string} archivePath - 压缩包路径
 * @param {string} archiveName - 压缩包名称
 */
function confirmExtractWithMode(archivePath, archiveName) {
    const mode = document.querySelector('input[name="extractMode"]:checked').value;
    const newDirName = document.getElementById('newDirectoryName').value;

    // 关闭冲突对话框
    const conflictModal = bootstrap.Modal.getInstance(document.getElementById('extractConflictModal'));
    if (conflictModal) conflictModal.hide();

    // 更新全局解压模式
    window.extractMode = mode;
    window.extractNewDirName = newDirName;

    // 开始解压
    startExtract(archivePath, archiveName);
}

/**
 * 开始解压缩操作
 * @param {string} archivePath - 压缩包路径
 * @param {string} archiveName - 压缩包名称
 */
function startExtract(archivePath, archiveName) {
    // 获取解压缩目标
    const extractToNew = document.querySelector('input[name="extractTarget"]:checked').value === 'new';
    let extractDirName = archiveName.replace(/\.(zip|rar|tar\.gz|tgz|7z)$/i, '');

    // 如果选择了重命名模式，使用新的目录名
    if (window.extractMode === 'rename' && window.extractNewDirName) {
        extractDirName = window.extractNewDirName;
    }

    // 关闭选项对话框（先移除焦点避免aria-hidden警告）
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
    }
    const optionsModal = bootstrap.Modal.getInstance(document.getElementById('extractOptionsModal'));
    if (optionsModal) optionsModal.hide();

    // 显示进度模态框
    showExtractProgress(archiveName);

    // 初始化进度跟踪
    extractStartTime = Date.now();
    extractTotalFiles = 0;

    // 定时更新速度（每500ms）
    if (extractUpdateInterval) clearInterval(extractUpdateInterval);
    extractUpdateInterval = setInterval(() => {
        // 这里可以添加速度更新逻辑
    }, 500);

    // 生成progressId
    const progressId = `extract_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // 先建立SSE连接
    listenExtractProgress(progressId);

    // 等待一下让SSE连接建立
    setTimeout(() => {
        // 发送解压缩请求
        fetch('/files/extract', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                archivePath: archivePath,
                targetPath: extractToNew ? extractDirName : '',
                createNewDir: extractToNew,
                mode: window.extractMode || 'overwrite', // 覆盖模式
                newDirName: window.extractNewDirName || '', // 新目录名（重命名模式）
                progressId: progressId  // 传递progressId
            })
        })
            .then(response => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return response.json();
            })
            .then(data => {
                if (!data.success) {
                    // 解压缩失败
                    hideExtractProgress(false);
                    showToast('解压缩失败: ' + data.message, 'error');
                    // 关闭SSE连接
                    if (progressEventSource) {
                        progressEventSource.close();
                        progressEventSource = null;
                    }
                }
            })
            .catch(error => {
                console.error('Extract failed:', error);

                // 清除定时器
                if (extractUpdateInterval) {
                    clearInterval(extractUpdateInterval);
                    extractUpdateInterval = null;
                }

                // 清除全局模式
                window.extractMode = null;
                window.extractNewDirName = null;

                // 关闭SSE连接
                if (progressEventSource) {
                    progressEventSource.close();
                    progressEventSource = null;
                }

                hideExtractProgress(false);
                showToast('解压缩过程中出错', 'error');
            });
    }, 200);  // 等待200ms让SSE连接建立
}

/**
 * 显示解压缩进度模态框
 * @param {string} archiveName - 压缩包名称
 */
function showExtractProgress(archiveName) {
    const modalId = 'extractProgressModal';
    let modalElement = document.getElementById(modalId);

    if (!modalElement) {
        modalElement = document.createElement('div');
        modalElement.id = modalId;
        modalElement.className = 'modal fade';
        modalElement.setAttribute('aria-labelledby', 'extractProgressModalLabel');
        modalElement.setAttribute('aria-hidden', 'true');
        modalElement.setAttribute('data-bs-backdrop', 'static');
        modalElement.setAttribute('data-bs-keyboard', 'false');
        document.body.appendChild(modalElement);
    }

    modalElement.innerHTML = `
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header bg-primary text-white">
                    <h5 class="modal-title" id="extractProgressModalLabel">
                        <i class="bi bi-box-arrow-down-right me-2"></i>正在解压缩
                    </h5>
                </div>
                <div class="modal-body">
                    <div class="text-center mb-3">
                        <i class="bi bi-file-earmark-zip fs-1 text-primary"></i>
                        <h5 class="mt-2">${escapeHtml(archiveName)}</h5>
                    </div>

                    <div class="extract-progress-container">
                        <div class="extract-progress">
                            <div class="extract-progress-bar progress-bar-striped progress-bar-animated" 
                                 id="extractProgressBar" 
                                 role="progressbar" 
                                 aria-valuenow="0" 
                                 aria-valuemin="0" 
                                 aria-valuemax="100"
                                 style="width: 0%;"></div>
                        </div>

                        <div class="extract-status">
                            <span class="extract-status-text" id="extractStatusText">正在解压...</span>
                            <span class="extract-status-percent" id="extractPercent">0%</span>
                        </div>

                        <!-- 动态文件信息 -->
                        <div class="extract-file-info mt-2 small text-muted" id="extractFileInfo" style="display: none;">
                            <i class="bi bi-file-text me-1"></i>
                            <span id="currentFileName">-</span>
                        </div>

                        <!-- 速度和剩余时间 -->
                        <div class="extract-stats mt-2 small" id="extractStats" style="display: none;">
                            <div class="row">
                                <div class="col-6">
                                    <i class="bi bi-speedometer2 me-1"></i>
                                    <span id="extractSpeed">0</span> 文件/秒
                                </div>
                                <div class="col-6 text-end">
                                    <i class="bi bi-clock me-1"></i>
                                    预计: <span id="extractEta">-</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;

    const modal = new bootstrap.Modal(modalElement, {
        backdrop: 'static',
        keyboard: false
    });
    modal.show();
}

/**
 * 更新解压缩进度
 * @param {number} percent - 进度百分比 (0-100)
 * @param {string} status - 状态文本
 * @param {boolean} success - 是否成功
 * @param {string} currentFile - 当前文件名
 * @param {number} extractedCount - 已提取文件数
 * @param {number} totalFiles - 总文件数
 */
function updateExtractProgress(percent, status, success = false, currentFile = null, extractedCount = 0, totalFiles = 0) {
    const progressBar = document.getElementById('extractProgressBar');
    const statusText = document.getElementById('extractStatusText');
    const percentText = document.getElementById('extractPercent');
    const fileInfo = document.getElementById('extractFileInfo');
    const fileNameEl = document.getElementById('currentFileName');
    const statsDiv = document.getElementById('extractStats');
    const speedEl = document.getElementById('extractSpeed');
    const etaEl = document.getElementById('extractEta');

    // 更新进度条
    if (progressBar) {
        progressBar.style.width = `${percent}%`;
        progressBar.setAttribute('aria-valuenow', percent);
        
        // 根据进度改变颜色
        if (success) {
            progressBar.classList.add('bg-success');
            progressBar.classList.remove('progress-bar-striped', 'progress-bar-animated');
        } else {
            progressBar.classList.remove('bg-success');
            if(!progressBar.classList.contains('progress-bar-striped')) {
                progressBar.classList.add('progress-bar-striped', 'progress-bar-animated');
            }
        }
    }

    // 更新状态文本
    if (statusText) {
        statusText.textContent = status;
    }

    // 更新百分比
    if (percentText) percentText.textContent = `${percent}%`;

    // 更新当前文件信息
    if (currentFile && fileNameEl && fileInfo) {
        fileNameEl.textContent = currentFile;
        fileInfo.style.display = 'block';
    }

    // 更新速度和预计时间
    if (extractedCount > 0 && totalFiles > 0 && statsDiv && speedEl && etaEl) {
        const elapsed = (Date.now() - extractStartTime) / 1000; // 秒
        const speed = (extractedCount / elapsed).toFixed(1); // 文件/秒
        const remaining = totalFiles - extractedCount;
        const eta = Math.round(remaining / speed); // 秒

        speedEl.textContent = speed;
        etaEl.textContent = formatEta(eta);
        statsDiv.style.display = 'block';
    }
}

/**
 * 格式化剩余时间
 * @param {number} seconds - 秒数
 * @returns {string} 格式化的时间字符串
 */
function formatEta(seconds) {
    if (seconds < 60) {
        return `${seconds} 秒`;
    } else if (seconds < 3600) {
        const minutes = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${minutes} 分 ${secs} 秒`;
    } else {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return `${hours} 小时 ${minutes} 分`;
    }
}

/**
 * 隐藏解压缩进度模态框
 * @param {boolean} success - 是否成功
 */
function hideExtractProgress(success) {
    // 关闭SSE连接
    if (progressEventSource) {
        progressEventSource.close();
        progressEventSource = null;
    }

    const modalElement = document.getElementById('extractProgressModal');
    if (modalElement) {
        // 移除焦点避免aria-hidden警告
        if (document.activeElement && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur();
        }
        const modal = bootstrap.Modal.getInstance(modalElement);
        if (modal) {
            modal.hide();
        }
    }
}

/**
 * HTML转义函数
 */
function escapeHtml(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, m => map[m]);
}

/**
 * 监听解压缩进度更新
 * @param {string} progressId - 进度ID
 */
function listenExtractProgress(progressId) {
    console.log('[解压进度] 开始监听进度:', progressId);

    // 如果已经有活动的连接，先关闭
    if (progressEventSource) {
        progressEventSource.close();
        progressEventSource = null;
    }

    // 创建新的SSE连接
    progressEventSource = new EventSource(`/files/extract-progress/${progressId}`);

    // 连接打开
    progressEventSource.onopen = function() {
        console.log('[解压进度] SSE连接已建立');
    };

    progressEventSource.addEventListener('connected', function(event) {
        console.log('[解压进度] 收到连接确认:', event.data);
    });

    progressEventSource.addEventListener('progress', function(event) {
        try {
            const data = JSON.parse(event.data);
            console.log('[解压进度] 收到进度更新:', data);

            updateExtractProgress(
                data.progress || 0,
                data.status || '解压中...',
                false,
                data.currentFile || null,
                data.extractedCount || 0,
                data.totalFiles || 0
            );
        } catch (e) {
            console.error('解析进度数据失败:', e);
        }
    });

    progressEventSource.addEventListener('complete', function(event) {
        try {
            const data = JSON.parse(event.data);
            console.log('[解压进度] 收到完成事件:', data);

            updateExtractProgress(100, '解压缩完成！', true);

            // 关闭连接
            setTimeout(() => {
                if (progressEventSource) {
                    progressEventSource.close();
                    progressEventSource = null;
                }

                // 隐藏进度条
                hideExtractProgress(true);

                // 显示成功提示
                const archiveName = document.querySelector('#extractProgressModal h5')?.textContent || '文件';
                showToast(`${archiveName} 解压缩成功`, 'success');

                // 刷新文件列表
                if (typeof loadFileList === 'function') {
                    loadFileList(currentPath);
                }
                if (typeof loadFileTree === 'function') {
                    loadFileTree();
                }
            }, 1500);
        } catch (e) {
            console.error('解析完成数据失败:', e);
        }
    });

    progressEventSource.addEventListener('error', function(event) {
        console.error('[解压进度] SSE错误:', event);
        if (progressEventSource) {
            progressEventSource.close();
            progressEventSource = null;
        }
    });
}