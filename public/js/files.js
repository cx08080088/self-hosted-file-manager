/**
 * Files management core logic
 */

// Global state
let currentPath = 'root';
let selectedItems = [];
let userPermissions = null;
let navigationHistory = [{ type: 'path', path: 'root' }];
let historyIndex = 0;
let pendingViewStateRestore = null; // 待恢复的视图状态（历史回退时由渲染完成回调消费）
let currentTasks = [];
let currentTaskFilter = 'all';
let selectedTreeNode = 'root';
let currentEventSource = null;

// ===== 预览功能（阶段1：复用下载鉴权，能下载即可预览） =====
// 镜像后端 utils/preview-classifier.js 的扩展名集合；后端为权威判定，
// 前端仅用于决定是否展示「预览」按钮，后端 previewFile 仍会做权威分类。
const PREVIEW_EXTENSIONS = {
    image: ['jpg','jpeg','png','gif','webp','bmp','svg','ico'],
    pdf:   ['pdf'],
    text:  ['txt','log','md','json','xml','csv','tsv','yml','yaml','ini','conf','env','properties','sql','js','ts','css','py','java','cpp','c','h','sh','bat','html','htm'],
    audio: ['mp3','wav','ogg','m4a','aac','flac'],
    video: ['mp4','webm','mov'],
    docx:  ['docx'],
    xlsx:  ['xlsx','xlsm']
};
function getPreviewKind(filename) {
    if (!filename || typeof filename !== 'string') return null;
    const idx = filename.lastIndexOf('.');
    if (idx < 0 || idx === filename.length - 1) return null;
    const ext = filename.slice(idx + 1).toLowerCase();
    for (const kind of Object.keys(PREVIEW_EXTENSIONS)) {
        if (PREVIEW_EXTENSIONS[kind].includes(ext)) return kind;
    }
    return null;
}

// ===== 地址栏（分享地址：目录路径 / 搜索结果 两者皆支持） =====
// 当前主列表所处的视图类型，决定地址栏显示文本与分享 URL 形态：
//   'dir'    浏览目录         => ?path=<逻辑路径>
//   'search' 前台搜索结果      => ?kw=<关键词>&scope=<范围>
//   'task'   后台任务搜索结果   => ?task=<任务号>&page=<页码>
let currentViewType = 'dir';

/** 生成当前视图的「分享地址」（完整 URL，可直接发给他人浏览器打开）。 */
function getShareUrl() {
    const base = location.origin + '/files';
    if (currentViewType === 'search' && currentSearchKeyword) {
        const p = new URLSearchParams();
        p.set('kw', currentSearchKeyword);
        p.set('scope', currentSearchScopePath || 'root');
        return `${base}?${p.toString()}`;
    }
    if (currentViewType === 'task' && taskResultContext && taskResultContext.taskId) {
        const p = new URLSearchParams();
        p.set('task', String(taskResultContext.taskId));
        p.set('page', String(pagination.page || 1));
        if (taskResultContext.keyword) p.set('kw', taskResultContext.keyword);
        return `${base}?${p.toString()}`;
    }
    // 默认目录
    const p = new URLSearchParams();
    p.set('path', currentPath || 'root');
    return `${base}?${p.toString()}`;
}

/** 当前视图的人类可读地址文本（显示在输入框里）。 */
function getAddressDisplayText() {
    if (currentViewType === 'search' && currentSearchKeyword) {
        const scopeText = (!currentSearchScopePath || currentSearchScopePath === 'root') ? '全部目录' : currentSearchScopePath;
        return `搜索: "${currentSearchKeyword}" @ ${scopeText}`;
    }
    if (currentViewType === 'task' && taskResultContext && taskResultContext.taskId) {
        return `后台搜索任务 #${taskResultContext.taskId} 第${pagination.page || 1}页${taskResultContext.keyword ? ` "${taskResultContext.keyword}"` : ''}`;
    }
    return (currentPath === 'root' ? '根目录' : currentPath);
}

/** 刷新地址栏输入框显示（由各视图渲染完成后调用）。
 *  force=true：视图发生了「真实导航」（目录树点击 / 前进后退 / 搜索 / 任务结果 / 冷启动），
 *  此时以新视图为准，强制解除粘贴编辑锁并渲染新地址；
 *  force=false：仅失焦恢复等被动刷新，若用户正处于粘贴编辑态则不打扰。 */
function refreshAddressBar(force = false) {
    const input = document.getElementById('currentPath');
    const icon = document.getElementById('addressBarIcon');
    if (input) {
        // 仅当用户未处于「粘贴编辑」态（输入框未被解锁编辑）时刷新显示
        if (input.dataset.editing === '1') {
            // 真实导航（如点击目录树）优先：解除编辑锁，确保地址栏实时同步到新位置
            if (force) { input.dataset.editing = '0'; input.placeholder = ''; }
            else return;
        }
        input.value = getAddressDisplayText();
    }
    if (icon) {
        const iconName = currentViewType === 'search' ? 'bi-search'
            : (currentViewType === 'task' ? 'bi-list-task' : 'bi-house-door-fill');
        icon.innerHTML = `<i class="bi ${iconName}"></i>`;
    }
}

/** 一键复制分享地址到剪贴板。 */
async function copyShareAddress() {
    const url = getShareUrl();
    let ok = false;
    try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(url);
            ok = true;
        } else {
            ok = copyTextFallback(url);
        }
    } catch (e) {
        ok = copyTextFallback(url);
    }
    if (ok) showToast('分享地址已复制', 'success', 3000);
    else showToast('复制失败，请手动复制地址栏内容', 'warning', 4000);
}

/** 剪贴板 API 不可用时的兜底复制（execCommand）。 */
function copyTextFallback(text) {
    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus(); ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
    } catch (e) {
        return false;
    }
}

/** 清空地址栏，解锁编辑态并聚焦，便于粘贴分享地址后回车。 */
function clearAddressBar() {
    const input = document.getElementById('currentPath');
    if (!input) return;
    input.value = '';
    input.dataset.editing = '1';
    input.placeholder = '粘贴分享地址后按回车跳转…';
    input.focus();
}

/** 回车：解析输入框内的分享地址 / 路径，当前页内直接跳转或恢复视图。 */
function applyAddressBarInput() {
    const input = document.getElementById('currentPath');
    if (!input) return;
    const raw = (input.value || '').trim();
    input.dataset.editing = '0';
    input.placeholder = '';

    if (!raw) { refreshAddressBar(); return; }

    // 1) 提取查询参数：支持完整 URL 或裸查询串（?path=.. / path=..）
    let params = null;
    try {
        const qIdx = raw.indexOf('?');
        const qs = qIdx >= 0 ? raw.slice(qIdx + 1)
            : (/path=|kw=|task=/.test(raw) ? raw : '');
        if (qs) params = new URLSearchParams(qs);
    } catch (e) { params = null; }

    if (params) {
        if (params.get('task')) {
            const page = parseInt(params.get('page'), 10) || 1;
            currentViewType = 'task';
            viewSearchTaskResults(params.get('task'), page, { addToHistory: true });
            return;
        }
        if (params.get('kw')) {
            const scope = params.get('scope') || 'root';
            const searchInput = document.getElementById('searchInput');
            if (searchInput) searchInput.value = params.get('kw');
            currentViewType = 'search';
            performSearch(true, scope, params.get('kw'));
            return;
        }
        if (params.get('path')) {
            currentViewType = 'dir';
            navigateToPath(params.get('path'), true);
            refreshAddressBar();
            return;
        }
    }

    // 2) 纯路径文本（如 root/案件归档目录 或 根目录）
    let path = raw;
    if (path === '根目录' || path === '/') path = 'root';
    // 容错：去掉可能粘贴进来的主机前缀
    path = path.replace(/^.*\/files\//, '').replace(/^\/+/, '');
    if (path === 'files') path = 'root';
    currentViewType = 'dir';
    navigateToPath(path || 'root', true);
    refreshAddressBar();
}

/** 绑定地址栏事件（在 DOMContentLoaded 中调用）。 */
function setupAddressBar() {
    const copyBtn = document.getElementById('copyAddressBtn');
    const clearBtn = document.getElementById('clearAddressBtn');
    const input = document.getElementById('currentPath');
    if (copyBtn) copyBtn.addEventListener('click', copyShareAddress);
    if (clearBtn) clearBtn.addEventListener('click', clearAddressBar);
    if (input) {
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); applyAddressBarInput(); }
        });
        // 用户手动编辑时解锁粘贴态
        input.addEventListener('focus', () => {
            input.dataset.editing = '1';
            input.placeholder = '粘贴分享地址后按回车跳转…';
        });
        input.addEventListener('blur', () => {
            // 失焦且未提交则恢复当前显示
            setTimeout(() => {
                if (input.dataset.editing === '1' && !(input.value || '').trim()) {
                    input.dataset.editing = '0';
                    input.placeholder = '';
                    refreshAddressBar();
                }
            }, 120);
        });
    }
    refreshAddressBar();
}


// 分页状态
let pagination = {
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
    hasNext: false,
    hasPrev: false
};

// 当前文件列表数据（用于客户端排序）
let currentFileListData = [];
// 排序状态
let currentSortState = {
    field: null,
    direction: 'asc' // 'asc' 或 'desc'
};

// 增强的连接管理器 - 防止内存泄漏
class ConnectionManager {
    constructor(options = {}) {
        // 改用Map存储连接元数据，而不是Set
        this.connections = new Map();
        this.timers = new Map();
        
        // 配置参数
        this.maxConnections = options.maxConnections || 5000;  // 最多5000个连接
        this.connectionTimeout = options.connectionTimeout || 5 * 60 * 1000;  // 5分钟超时
        this.cleanupInterval = options.cleanupInterval || 60 * 1000;  // 每分钟检查一次
        
        // 统计信息
        this.stats = {
            created: 0,
            closed: 0,
            timedout: 0
        };
        
        // 启动定期清理任务
        this.startCleanupTimer();
    }
    
    /**
     * 添加连接到管理器
     * @param {*} connection - 要管理的连接（EventSource等）
     * @param {Object} metadata - 连接的元数据
     * @returns {*} 返回原始连接对象
     */
    addConnection(connection, metadata = {}) {
        // 防止无限增长：连接数超过上限时，关闭最早的连接
        if (this.connections.size >= this.maxConnections) {
            const firstKey = this.connections.keys().next().value;
            console.warn(`连接数超过限制 (${this.connections.size}/${this.maxConnections}),关闭最早的连接`);
            this.closeConnection(firstKey);
        }
        
        // 生成唯一的连接ID
        const connId = Symbol('connection');
        
        this.connections.set(connId, {
            connection: connection,
            createdAt: Date.now(),
            lastActivity: Date.now(),
            metadata: metadata
        });
        
        this.stats.created++;
        
        // 添加错误处理（如果连接对象支持）
        if (connection && typeof connection.addEventListener === 'function') {
            const errorHandler = (error) => {
                console.warn('连接错误:', error);
                this.closeConnection(connId);
            };
            connection.addEventListener('error', errorHandler);
        }
        
        return connection;
    }
    
    /**
     * 添加定时器到管理器，便于统一清理
     */
    addTimer(timerId, type = 'timeout') {
        this.timers.set(timerId, {
            id: timerId,
            type: type,
            createdAt: Date.now()
        });
        return timerId;
    }
    
    /**
     * 根据ID关闭连接
     */
    closeConnection(connId) {
        const entry = this.connections.get(connId);
        if (entry) {
            try {
                const conn = entry.connection;
                if (conn.close) {
                    conn.close();
                } else if (conn.abort) {
                    conn.abort();
                } else if (conn.disconnect) {
                    conn.disconnect();
                }
            } catch (e) {
                console.warn('关闭连接失败:', e);
            } finally {
                this.connections.delete(connId);
                this.stats.closed++;
            }
        }
    }
    
    /**
     * 清理定时器
     */
    clearTimer(timerId) {
        const entry = this.timers.get(timerId);
        if (entry) {
            clearTimeout(timerId);
            clearInterval(timerId);
            this.timers.delete(timerId);
        }
    }
    
    /**
     * 关闭所有连接和定时器
     */
    closeAll() {
        const connCount = this.connections.size;
        const timerCount = this.timers.size;
        
        // 关闭所有连接
        for (const [connId] of this.connections) {
            this.closeConnection(connId);
        }
        
        // 清除所有定时器
        for (const [timerId] of this.timers) {
            this.clearTimer(timerId);
        }
        
        // 停止清理定时器
        if (this.cleanupTimer) {
            clearInterval(this.cleanupTimer);
            this.cleanupTimer = null;
        }
        
    }
    
    /**
     * 启动定期清理任务
     */
    startCleanupTimer() {
        this.cleanupTimer = setInterval(() => {
            this.cleanupStaleConnections();
        }, this.cleanupInterval);
        
        // 允许进程正常退出
        if (this.cleanupTimer.unref) {
            this.cleanupTimer.unref();
        }
    }
    
    /**
     * 清理超时的连接
     */
    cleanupStaleConnections() {
        const now = Date.now();
        const expiredConnIds = [];
        
        for (const [connId, entry] of this.connections) {
            const age = now - entry.createdAt;
            const lastActivityAge = now - entry.lastActivity;
            
            // 如果连接已超时，且最后无活动超过30秒，则关闭
            if (age > this.connectionTimeout && lastActivityAge > 30000) {
                expiredConnIds.push(connId);
            }
        }
        
        // 关闭超时连接
        if (expiredConnIds.length > 0) {
            for (const connId of expiredConnIds) {
                this.closeConnection(connId);
                this.stats.timedout++;
            }
        }
    }
    
    /**
     * 获取连接统计信息
     */
    getStats() {
        return {
            currentConnections: this.connections.size,
            currentTimers: this.timers.size,
            totalCreated: this.stats.created,
            totalClosed: this.stats.closed,
            totalTimedout: this.stats.timedout,
            maxConnections: this.maxConnections
        };
    }
}

// 限制大小Map - 防止内存溢出
class LimitedMap {
    constructor(maxSize = 5000) {
        this.map = new Map();
        this.maxSize = maxSize;
        this.accessOrder = [];
    }
    
    set(key, value) {
        if (this.map.size >= this.maxSize && !this.map.has(key)) {
            // 删除最少使用的项
            const oldestKey = this.accessOrder.shift();
            this.map.delete(oldestKey);
        }
        
        this.map.set(key, value);
        if (!this.accessOrder.includes(key)) {
            this.accessOrder.push(key);
        }
    }
    
    get(key) {
        const value = this.map.get(key);
        if (value !== undefined) {
            // 更新访问顺序
            this.accessOrder = this.accessOrder.filter(k => k !== key);
            this.accessOrder.push(key);
        }
        return value;
    }
    
    has(key) {
        return this.map.has(key);
    }
    
    delete(key) {
        this.map.delete(key);
        this.accessOrder = this.accessOrder.filter(k => k !== key);
    }
    
    clear() {
        this.map.clear();
        this.accessOrder = [];
    }
    
    get size() {
        return this.map.size;
    }
    
    keys() {
        return this.map.keys();
    }
    
    values() {
        return this.map.values();
    }
    
    entries() {
        return this.map.entries();
    }
}

// ... existing code ...

// 全局实例
const connectionManager = new ConnectionManager();
const fileItemsData = new LimitedMap(5000); // 限制5000条记录
let itemIdCounter = 0;

/**
 * 调试工具：在控制台中查看连接状态
 * 使用: window.getConnectionStats()
 */
window.getConnectionStats = function() {
    const stats = connectionManager.getStats();
    console.table(stats);
    return stats;
};

/**
 * 调试工具：清理所有连接
 * 使用: window.cleanupConnections()
 */
window.cleanupConnections = function() {
    connectionManager.closeAll();
    return window.getConnectionStats();
};

/**
 * Load user permissions from server
 */
async function loadUserPermissions() {
    try {
        const response = await fetch('/files/permissions', {
            credentials: 'include'
        });
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        
        const data = await response.json();
        userPermissions = data;
        
        console.log('[权限加载] 用户:', data.user, '角色:', data.role);
        console.log('[权限加载] 浏览路径:', data.browsableDirectories);
        
        // 设置初始路径并加载文件列表
        setInitialPath();
        
        // 更新所有按钮状态（包括顶部按钮和文件列表按钮）
        updateButtonStates(currentPath);
        
    } catch (error) {
        console.error('[权限加载失败]', error);
        showToast('加载权限失败，请刷新页面', 'error');
    }
}

/**
 * Initialize the files page
 */
document.addEventListener('DOMContentLoaded', () => {
    loadUserPermissions();
    setupEventListeners();
    setupAddressBar();

    // Initial UI updates
    updateNavigationButtons();
    updateSearchScope();
});

function setupEventListeners() {
    // Search inputs
    const searchInput = document.getElementById('searchInput');
    const searchBtn = document.getElementById('searchBtn');
    const clearSearchBtn = document.getElementById('clearSearchBtn');

    if (searchInput) {
        searchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') performSearch();
        });
    }

    if (searchBtn) {
        searchBtn.addEventListener('click', () => performSearch());
    }

    if (clearSearchBtn) {
        clearSearchBtn.addEventListener('click', clearSearchResults);
    }

    // Navigation buttons
    const backBtn = document.getElementById('backBtn');
    const forwardBtn = document.getElementById('forwardBtn');

    if (backBtn) {
        backBtn.addEventListener('click', () => {
            navigateHistory(-1);
        });
    }

    if (forwardBtn) {
        forwardBtn.addEventListener('click', () => {
            navigateHistory(1);
        });
    }

    // Modal submit buttons
    const confirmNewFolder = document.getElementById('confirmNewFolder');
    const folderNameInput = document.getElementById('folderNameInput');
    if (confirmNewFolder) {
        confirmNewFolder.addEventListener('click', createFolder);
    }
    if (folderNameInput) {
        folderNameInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') createFolder();
        });
    }

    const startUploadBtn = document.getElementById('startUploadBtn');
    if (startUploadBtn) {
        startUploadBtn.addEventListener('click', function() {
            // 检查是否存在拖拽上传管理器实例
            if (window.dragFolderUploadManager) {
                // 获取所有要上传的文件和相对路径（包括文件夹中的文件）
                const uploadData = window.dragFolderUploadManager.getFilesForUpload();
                
                // 检查是否是新的返回格式（包含 files 和 relativePaths）
                if (uploadData && uploadData.files && Array.isArray(uploadData.files)) {
                    // 新格式
                    if (uploadData.files.length > 0) {
                        // 使用拖拽上传管理器中的文件进行上传，并传递相对路径
                        uploadFilesWithPaths(uploadData.files, uploadData.relativePaths);
                        // 上传后清空拖拽上传管理器中的文件
                        window.dragFolderUploadManager.clearAll();
                    } else {
                        // 如果拖拽管理器中没有文件，使用传统方式上传
                        uploadFiles();
                    }
                } else if (Array.isArray(uploadData)) {
                    // 旧格式（向后兼容）
                    if (uploadData.length > 0) {
                        uploadFiles(uploadData);
                        window.dragFolderUploadManager.clearAll();
                    } else {
                        uploadFiles();
                    }
                } else {
                    // 如果不存在拖拽上传管理器数据，使用传统方式上传
                    uploadFiles();
                }
            } else {
                // 如果不存在拖拽上传管理器，使用传统方式上传
                uploadFiles();
            }
        });
    }

    // 选择文件按钮
    const selectFilesBtn = document.getElementById('selectFilesBtn');
    if (selectFilesBtn) {
        selectFilesBtn.addEventListener('click', function() {
            const fileInput = document.getElementById('fileInput');
            if (fileInput) {
                fileInput.click();
            }
        });
    }

    // 选择文件夹按钮
    const selectFolderBtn = document.getElementById('selectFolderBtn');
    if (selectFolderBtn) {
        selectFolderBtn.addEventListener('click', function() {
            const folderInput = document.getElementById('folderInput');
            if (folderInput) {
                folderInput.click();
            }
        });
    }

    // 清除上传列表按鑵
    const clearUploadBtn = document.getElementById('clearUploadBtn');
    if (clearUploadBtn) {
        clearUploadBtn.addEventListener('click', function() {
            if (window.dragFolderUploadManager) {
                window.dragFolderUploadManager.clearAll();
                // 重置文件输入
                const fileInput = document.getElementById('fileInput');
                const folderInput = document.getElementById('folderInput');
                if (fileInput) fileInput.value = '';
                if (folderInput) folderInput.value = '';
                showToast('已清空选择列表', 'info');
            }
        });
    }
        
    // 最小化上传按鑵
    const minimizeUploadBtn = document.getElementById('minimizeUploadBtn');
    if (minimizeUploadBtn) {
        minimizeUploadBtn.addEventListener('click', minimizeUploadModal);
    }
    
    // 最小化归档按鑵
    const minimizeArchiveBtn = document.getElementById('minimizeArchiveBtn');
    if (minimizeArchiveBtn) {
        minimizeArchiveBtn.addEventListener('click', minimizeArchiveProgressModal);
    }

    const confirmRename = document.getElementById('confirmRename');
    const newNameInput = document.getElementById('newNameInput');
    if (confirmRename) {
        confirmRename.addEventListener('click', () => {
            const filePath = document.getElementById('renameModal').getAttribute('data-file-path');
            const newName = document.getElementById('newNameInput').value.trim();
            if (newName) {
                executeRename(filePath, newName);
            }
        });
    }
    if (newNameInput) {
        newNameInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                const filePath = document.getElementById('renameModal').getAttribute('data-file-path');
                const newName = newNameInput.value.trim();
                if (newName) {
                    executeRename(filePath, newName);
                }
            }
        });
    }

    const archiveSubmit = document.getElementById('archiveSubmit');
    if (archiveSubmit) {
        archiveSubmit.addEventListener('click', () => {
            const sourcePath = document.getElementById('archiveSourcePath').value;
            const targetPath = document.getElementById('archiveTargetSelect').value;
            if (!targetPath) {
                alert('请选择归档目标目录');
                return;
            }
            evaluateArchiveOperation(sourcePath, targetPath);
        });
    }

    // Select all checkbox
    const selectAllCheckbox = document.getElementById('selectAllCheckbox');
    if (selectAllCheckbox) {
        selectAllCheckbox.addEventListener('change', (e) => {
            const checkboxes = document.querySelectorAll('#fileList input[type="checkbox"]');
            checkboxes.forEach(cb => {
                cb.checked = e.target.checked;
            });
            updateSelectedItems();
        });
    }

    // New folder button
    const newFolderBtn = document.getElementById('newFolderBtn');
    if (newFolderBtn) {
        newFolderBtn.addEventListener('click', showNewFolderModal);
    }

    // Archive history button
    const archiveHistoryBtn = document.getElementById('archiveHistoryBtn');
    if (archiveHistoryBtn) {
        archiveHistoryBtn.addEventListener('click', showArchiveHistory);
    }

    // Tasks button
    const tasksBtn = document.getElementById('tasksBtn');
    if (tasksBtn) {
        tasksBtn.addEventListener('click', refreshTasks);
    }

    // 待办任务弹窗打开时，自动刷新一次任务列表
    const tasksModalEl = document.getElementById('tasksModal');
    if (tasksModalEl && typeof bootstrap !== 'undefined' && bootstrap.Modal) {
        tasksModalEl.addEventListener('shown.bs.modal', () => {
            refreshTasks();
        });
    }

    // 文件详情模态框按钮
    const copyUrlBtn = document.getElementById('copyUrlBtn');
    if (copyUrlBtn) {
        copyUrlBtn.addEventListener('click', copyDownloadUrl);
    }

    const downloadFromDetails = document.getElementById('downloadFromDetails');
    if (downloadFromDetails) {
        downloadFromDetails.addEventListener('click', downloadFromDetailsModal);
    }

    // 初始化上传监听器
    initUploadListeners();
    
    // 在上传模态框显示时，确保事件监听已绑定
    const uploadModal = document.getElementById('uploadModal');
    if (uploadModal) {
        uploadModal.addEventListener('shown.bs.modal', () => {
            
            // 隐藏上传进度模态框中的最小化按鑵（仅在上传本身执行时显示）
            const minimizeUploadBtn = document.getElementById('minimizeUploadBtn');
            if (minimizeUploadBtn) {
                minimizeUploadBtn.style.display = 'none';
            }
            
            // 重新获取输入元素，确保绑定
            const fileInput = document.getElementById('fileInput');
            const folderInput = document.getElementById('folderInput');
            
            if (fileInput && !fileInput._changeListenerBound) {
                fileInput.addEventListener('change', (e) => {
                    if (e.target.files && e.target.files.length > 0) {
                        updateSelectedFilesPreview(e.target.files);
                    } else {
                    }
                });
                fileInput._changeListenerBound = true;
            }
            
            if (folderInput && !folderInput._changeListenerBound) {
                folderInput.addEventListener('change', (e) => {
                    if (e.target.files && e.target.files.length > 0) {
                        updateSelectedFilesPreview(e.target.files);
                    } else {
                    }
                });
                folderInput._changeListenerBound = true;
            }
        });
    }
}

/**
 * Select all items in the file list
 */
function selectAllItems() {
    const checkboxes = document.querySelectorAll('#fileList input[type="checkbox"]');
    checkboxes.forEach(cb => cb.checked = true);
    updateSelectedItems();

    // Update master checkbox
    const selectAllCheckbox = document.getElementById('selectAllCheckbox');
    if (selectAllCheckbox) selectAllCheckbox.checked = true;
}

/**
 * Deselect all items in the file list
 */
function selectNoneItems() {
    const checkboxes = document.querySelectorAll('#fileList input[type="checkbox"]');
    checkboxes.forEach(cb => cb.checked = false);
    updateSelectedItems();

    // Update master checkbox
    const selectAllCheckbox = document.getElementById('selectAllCheckbox');
    if (selectAllCheckbox) selectAllCheckbox.checked = false;
}

/**
 * According to user permissions, set the appropriate initial path
 */
function setInitialPath() {
    // 冷启动分享地址路由：直接打开 ?path= / ?kw=&scope= / ?task=&page= 时，优先进入对应视图
    try {
        const params = new URLSearchParams(location.search);
        if (params.get('task')) {
            const page = parseInt(params.get('page'), 10) || 1;
            currentViewType = 'task';
            viewSearchTaskResults(params.get('task'), page, { addToHistory: true });
            return;
        }
        if (params.get('kw')) {
            const scope = params.get('scope') || 'root';
            const searchInput = document.getElementById('searchInput');
            if (searchInput) searchInput.value = params.get('kw');
            currentViewType = 'search';
            performSearch(true, scope, params.get('kw'));
            return;
        }
        if (params.get('path')) {
            currentPath = params.get('path');
            navigationHistory = [{ type: 'path', path: currentPath }];
            historyIndex = 0;
            selectedTreeNode = currentPath;
            currentViewType = 'dir';
            loadFileList(currentPath);
            refreshAddressBar(true);
            updateNavigationButtons();
            updateSearchScope();
            return;
        }
    } catch (e) {
        console.warn('解析分享地址参数失败:', e);
    }

    if (userPermissions && userPermissions.role !== 'admin') {
        if (window.browsableDirectories && window.browsableDirectories.browsableDirectories) {
            const dirs = window.browsableDirectories.browsableDirectories;
            if (dirs.length > 0) {
                const firstDir = dirs[0];
                currentPath = firstDir.clientPath || firstDir.displayName || 'root';
                navigationHistory = [{ type: 'path', path: currentPath }];
                historyIndex = 0;
                selectedTreeNode = currentPath;
            }
        }
    } else if (userPermissions && userPermissions.role === 'admin') {
        currentPath = 'root';
        navigationHistory = [{ type: 'path', path: 'root' }];
        historyIndex = 0;
        selectedTreeNode = 'root';
    }

    // Load the file list for the initial path
    loadFileList(currentPath);
}

/**
 * Client path mapping function (simplified version, used for permission checks)
 */
function mapClientPathToServerPath(clientPath) {
    // 与后端 config/directories.json 的目录标识保持一致。
    // 此前只映射 root，legal_archive 等别名会被兜底拼成 E:\legal_archive，
    // 与 users.json 里的 E:\案件归档目录 永远匹配不上，导致按钮被误判为禁用。
    const pathMappings = {
        'root': '/mnt/usb-archive/',
        'public': '/mnt/usb-archive/Public',
        'legal_archive': '/mnt/usb-archive/案件归档目录'
    };

    if (!clientPath) return pathMappings.root;

    if (pathMappings[clientPath]) {
        return pathMappings[clientPath];
    }

    if (clientPath.startsWith('root/')) {
        const relativePath = clientPath.substring(5);
        return pathMappings.root + (pathMappings.root.endsWith('\\') ? '' : '\\') + relativePath.replace(/\//g, '\\');
    }

    for (const [key, serverPath] of Object.entries(pathMappings)) {
        if (clientPath.startsWith(key + '/')) {
            const relativePath = clientPath.substring(key.length + 1);
            return serverPath + (serverPath.endsWith('\\') ? '' : '\\') + relativePath.replace(/\//g, '\\');
        }
    }

    return pathMappings.root + (pathMappings.root.endsWith('\\') ? '' : '\\') + clientPath.replace(/\//g, '\\');
}

// 页面卸载时清理所有资源
window.addEventListener('beforeunload', () => {
    // 使用连接管理器清理所有连接和定时器
    connectionManager.closeAll();
    
    // 清理后台搜索任务监控定时器
    if (searchTaskMonitorTimer) {
        // 兼容：可能是 timer id（降级路径）或 joinMonitor 返回的 handle（主路径）
        if (typeof searchTaskMonitorTimer.leave === 'function') {
            try { searchTaskMonitorTimer.leave(); } catch (e) { /* noop */ }
        } else {
            try { clearInterval(searchTaskMonitorTimer); } catch (e) { /* noop */ }
        }
        searchTaskMonitorTimer = null;
    }
    clearBackgroundSearchPrompt();
    
    // 清理全局数据
    fileItemsData.clear();
    currentEventSource = null;
    currentTasks = [];
    
});

// 页面隐藏时也要清理（移动端切换标签页）
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        // 页面隐藏时暂停非关键操作
    } else {
        // 页面显示时恢复操作
    }
});  

/**
 * Load file list for a specific path with pagination support
 */
function loadFileList(path, page = 1) {
    const fileList = document.getElementById('fileList');
    fileList.innerHTML = '<tr><td colspan="5" class="text-center"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading...</span></div></td></tr>';

    // 清空之前的数据和排序状态
    fileItemsData.clear();
    itemIdCounter = 0;
    currentFileListData = [];
    currentSortState = { field: null, direction: 'asc' };
    // 退出后台搜索结果查看模式
    taskResultContext = null;
    updateSortIcons();

    const timestamp = new Date().getTime();
    fetch(`/files/list?path=${encodeURIComponent(path)}&page=${page}&pageSize=${pagination.pageSize}&_t=${timestamp}`, {
        credentials: 'include'
    })
        .then(response => {
            if (!response.ok) {
                if (response.status === 410) {
                    return response.json().then(data => {
                        throw { response: { status: 410, data: data }, message: '已被归档删除' };
                    });
                }
                throw new Error(`HTTP ${response.status}`);
            }
            return response.json();
        })
        .then(response => {
            fileList.innerHTML = '';

            // 支持新的响应格式 { success: true, data: { data: [], pagination: {} } }
            // 和旧版格式 { data: [], pagination: {} } 以及纯数组格式
            let listData;
            let paginationInfo = null;
            
            if (response.success && response.data) {
                // 新的响应格式，使用 successResponse 包装
                listData = response.data.data || response.data;
                paginationInfo = response.data.pagination || null;
            } else if (response.data && !response.success) {
                // 旧版格式 { data: [], pagination: {} }
                listData = response.data;
                paginationInfo = response.pagination || null;
            } else if (Array.isArray(response)) {
                // 纯数组格式
                listData = response;
            } else {
                // 未知格式
                fileList.innerHTML = '<tr><td colspan="5" class="text-center text-danger">返回数据格式错误</td></tr>';
                return;
            }

            if (!Array.isArray(listData)) {
                fileList.innerHTML = '<tr><td colspan="5" class="text-center text-danger">返回数据格式错误</td></tr>';
                return;
            }

            // 更新分页状态
            if (paginationInfo) {
                pagination = {
                    page: paginationInfo.page,
                    pageSize: paginationInfo.pageSize,
                    total: paginationInfo.total,
                    totalPages: paginationInfo.totalPages,
                    hasNext: paginationInfo.hasNext,
                    hasPrev: paginationInfo.hasPrev
                };
            } else {
                // 旧版数据格式，重置分页
                pagination = {
                    page: 1,
                    pageSize: listData.length,
                    total: listData.length,
                    totalPages: 1,
                    hasNext: false,
                    hasPrev: false
                };
            }

            if (listData.length === 0) {
                fileList.innerHTML = '<tr><td colspan="5" class="text-center text-muted">目录为空</td></tr>';
                updatePaginationControls();
                if (window.fileStatsManager) {
                    window.fileStatsManager.update([]);
                }
                return;
            }

            // 保存当前数据供排序使用
            currentFileListData = listData;

            // 渲染文件列表
            renderFileList(listData);

            updateButtonStates(path);
            updatePaginationControls();

            if (window.fileStatsManager) {
                window.fileStatsManager.update(listData);
            }

            // 历史回退恢复：还原勾选与滚动位置（无待恢复状态时为空操作）
            consumePendingViewStateRestore();
        })
        .catch(error => {
            console.error('Failed to load file list:', error);
            handleFileListError(error, path);
            // 加载失败时丢弃挂起的恢复状态，避免污染下一个视图
            pendingViewStateRestore = null;
        })
        .finally(() => {
            updateNavigationButtons();
        });
}

/**
 * 渲染文件列表
 */
function renderFileList(data) {
    const fileList = document.getElementById('fileList');
    fileList.innerHTML = '';

    data.forEach(item => {
        const itemId = itemIdCounter++;
        fileItemsData.set(itemId, {
            name: item.name,
            path: item.path,
            type: item.type,
            serverPath: item.serverPath
        });

        const row = document.createElement('tr');
        row.dataset.itemId = itemId;

        let icon;
        if (item.type === 'directory') {
            icon = '<i class="bi bi-folder-fill text-warning"></i>';
        } else {
            const iconClass = getFileIcon(item.name);
            icon = `<i class="${iconClass}"></i>`;
        }

        const sizeLabel = item.type === 'directory' ? '-' : formatFileSize(item.size);
        const mtimeLabel = formatDateTime(item.mtime);

        // 【权限验证增强】检查当前路径是否有对应权限（统一使用服务器路径）
        const itemServerPath = item.serverPath || item.path;

        // 权限检查：优先使用后端返回的权限，前端也要进行路径权限验证（双重保险）
        const canDownload = userPermissions && (
            userPermissions.role === 'admin' || 
            (userPermissions.canDownload && userPermissions.downloadPaths && 
                userPermissions.downloadPaths.some(p => itemServerPath.startsWith(p)))
        ) && item.type === 'file';
        
        const canDownloadDirectory = userPermissions && (
            userPermissions.role === 'admin' || 
            (userPermissions.canDownload && userPermissions.downloadPaths && 
                userPermissions.downloadPaths.some(p => itemServerPath.startsWith(p)))
        ) && item.type === 'directory';
        
        const canRename = userPermissions && (
            userPermissions.role === 'admin' || 
            (userPermissions.canRename && userPermissions.renamePaths && 
                userPermissions.renamePaths.some(p => itemServerPath.startsWith(p)))
        );
        
        const canDelete = userPermissions && (
            userPermissions.role === 'admin' || 
            (userPermissions.canDelete && userPermissions.deletePaths && 
                userPermissions.deletePaths.some(p => itemServerPath.startsWith(p)))
        );

        let previewButton = '';
        const previewKind = getPreviewKind(item.name);
        const canPreview = previewKind && item.type === 'file' && canDownload;
        if (canPreview) {
            previewButton = `<a href="/files/preview?path=${encodeURIComponent(item.path)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline-info" title="预览"><i class="bi bi-eye"></i></a>`;
        }

        let archiveButton = '';
        if (item.type === 'directory' && userPermissions) {            const canArchive = userPermissions.role === 'admin' ||
                (userPermissions.canArchive && userPermissions.archivePaths &&
                    userPermissions.archivePaths.some(p => itemServerPath.startsWith(p)));

            if (canArchive) {
                archiveButton = `<button class="btn btn-sm btn-outline-warning" data-action="archive" data-item-id="${itemId}" title="归档"><i class="bi bi-archive"></i></button>`;
            }
        }

        let extractButton = '';
        if (item.type === 'file' && canDownload && typeof isSupportedArchive === 'function') {
            const archiveFormat = isSupportedArchive(item.name);
            if (archiveFormat) {
                extractButton = `<button class="btn btn-sm btn-outline-success extract-btn" data-action="extract" data-item-id="${itemId}" title="解压缩"><i class="bi bi-box-arrow-down-right"></i></button>`;
            }
        }

        const nameHtml = escapeHtml(item.name);

        row.innerHTML = `
            <td><input type="checkbox" data-item-id="${itemId}" data-type="${item.type}"></td>
            <td class="${item.type === 'directory' ? 'clickable-directory' : ''}" data-item-id="${itemId}" ${item.type === 'directory' ? 'data-is-directory="true"' : ''}>
                ${icon} <span class="ms-2 file-name">${nameHtml}</span>
            </td>
            <td>${sizeLabel}</td>
            <td>${mtimeLabel}</td>
            <td class="action-buttons">
                <div class="btn-group btn-group-sm">
                    <button class="btn btn-sm btn-outline-info" data-action="details" data-item-id="${itemId}" title="详情"><i class="bi bi-info-circle"></i></button>
                    ${previewButton}
                    ${item.type === 'directory' ? `<button class="btn btn-sm btn-outline-secondary" data-action="open" data-item-id="${itemId}" title="打开"><i class="bi bi-folder2-open"></i></button>` : ''}
                    ${canDownload ? `<a href="/files/download?path=${encodeURIComponent(item.path)}" class="btn btn-sm btn-outline-primary" title="下载"><i class="bi bi-download"></i></a>` : ''}
                    ${canDownloadDirectory ? `<button class="btn btn-sm btn-outline-primary" data-action="download-dir" data-item-id="${itemId}" title="打包下载"><i class="bi bi-download"></i></button>` : ''}
                    ${extractButton}
                    ${canRename ? `<button class="btn btn-sm btn-outline-primary" data-action="rename" data-item-id="${itemId}" title="重命名"><i class="bi bi-pencil"></i></button>` : ''}
                    ${archiveButton}
                    ${canDelete ? `<button class="btn btn-sm btn-outline-danger" data-action="delete" data-item-id="${itemId}" title="删除"><i class="bi bi-trash"></i></button>` : ''}
                </div>
            </td>
        `;
        fileList.appendChild(row);
    });

    // Re-bind click events for checkboxes and action buttons
    document.querySelectorAll('#fileList input[type="checkbox"]').forEach(cb => {
        cb.addEventListener('change', updateSelectedItems);
    });

    // Bind directory click events
    document.querySelectorAll('#fileList td[data-is-directory="true"]').forEach(cell => {
        cell.addEventListener('click', (e) => {
            if (e.target.closest('input[type="checkbox"]')) return;
            const itemId = cell.getAttribute('data-item-id');
            const item = fileItemsData.get(parseInt(itemId));
            if (item) openDirectory(item.path);
        });
    });

    // Bind action button click events
    document.querySelectorAll('#fileList button[data-action]').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const action = btn.getAttribute('data-action');
            const itemId = parseInt(btn.getAttribute('data-item-id'));
            const item = fileItemsData.get(itemId);
            if (!item) return;

            switch(action) {
                case 'details':
                    showFileDetails(item.path);
                    break;
                case 'open':
                    openDirectory(item.path);
                    break;
                case 'download-dir':
                    downloadDirectoryAction(item.serverPath || item.path, item.name);
                    break;
                case 'rename':
                    showRenameDialog(item.serverPath || item.path, item.name);
                    break;
                case 'delete':
                    deleteItem(item.serverPath || item.path, item.name, item.type);
                    break;
                case 'archive':
                    showArchiveModalForItem(item.serverPath || item.path, item.name);
                    break;
                case 'extract':
                    if (typeof showExtractDialog === 'function') {
                        showExtractDialog(item.serverPath || item.path, item.name);
                    }
                    break;
            }
        });
    });

    // 强制重绘滚动条容器，解决 WebKit 浏览器内容更新后滚动条不显示的问题
    const tableResponsive = document.querySelector('.table-responsive');
    if (tableResponsive) {
        const originalOverflow = tableResponsive.style.overflowY;
        tableResponsive.style.overflowY = 'hidden';
        tableResponsive.offsetHeight; // 强制重排
        tableResponsive.style.overflowY = originalOverflow || 'auto';
    }
}

/**
 * 排序文件列表
 * @param {string} field - 排序字段: 'name', 'size', 'mtime'
 */
function sortFileList(field) {
    if (!currentFileListData || currentFileListData.length === 0) return;

    // 切换排序方向：如果点击同一字段，则切换方向；否则默认升序
    if (currentSortState.field === field) {
        currentSortState.direction = currentSortState.direction === 'asc' ? 'desc' : 'asc';
    } else {
        currentSortState.field = field;
        currentSortState.direction = 'asc';
    }

    const dir = currentSortState.direction === 'asc' ? 1 : -1;

    const sortedData = [...currentFileListData].sort((a, b) => {
        let result = 0;

        if (field === 'name') {
            // 名称排序：文件夹优先，然后按字母顺序
            if (a.type === 'directory' && b.type !== 'directory') return -1 * dir;
            if (a.type !== 'directory' && b.type === 'directory') return 1 * dir;
            result = (a.name || '').localeCompare(b.name || '', 'zh-CN', { sensitivity: 'base' });
        } else if (field === 'size') {
            // 大小排序：文件夹视为 Infinity（排在最后），文件按大小
            const sizeA = a.type === 'directory' ? Infinity : (parseInt(a.size) || 0);
            const sizeB = b.type === 'directory' ? Infinity : (parseInt(b.size) || 0);
            result = sizeA - sizeB;
        } else if (field === 'mtime') {
            // 修改时间排序
            const timeA = a.mtime ? new Date(a.mtime).getTime() : 0;
            const timeB = b.mtime ? new Date(b.mtime).getTime() : 0;
            result = timeA - timeB;
        }

        return result * dir;
    });

    // 重新渲染
    renderFileList(sortedData);
    updateSortIcons();
}

/**
 * 更新排序图标显示
 */
function updateSortIcons() {
    const fields = ['name', 'size', 'mtime'];
    fields.forEach(field => {
        const icon = document.getElementById(`sort-icon-${field}`);
        if (!icon) return;

        if (currentSortState.field === field) {
            // 当前激活的排序字段
            icon.className = currentSortState.direction === 'asc'
                ? 'bi bi-arrow-up sort-icon active-sort'
                : 'bi bi-arrow-down sort-icon active-sort';
        } else {
            // 未激活
            icon.className = 'bi bi-arrow-down-up sort-icon';
        }
    });
}

// HTML转义函数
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
 * 更新分页控件
 */
function updatePaginationControls() {
    const paginationContainer = document.getElementById('paginationContainer');
    if (!paginationContainer) return;

    if (pagination.totalPages <= 1) {
        paginationContainer.innerHTML = '';
        return;
    }

    // 构建分页控件 HTML：左侧每页数量选择器 + 中间分页按钮 + 右侧分页信息
    let html = '<div class="d-flex justify-content-between align-items-center">';
    
    // 左侧：每页显示数量选择器
    html += '<div class="d-flex align-items-center">';
    html += '<span class="text-muted me-2 small">每页显示:</span>';
    html += '<select id="pageSizeSelect" class="form-select form-select-sm" style="width: 80px;">';
    html += '<option value="20" ' + (pagination.pageSize === 20 ? 'selected' : '') + '>20</option>';
    html += '<option value="50" ' + (pagination.pageSize === 50 ? 'selected' : '') + '>50</option>';
    html += '<option value="100" ' + (pagination.pageSize === 100 ? 'selected' : '') + '>100</option>';
    html += '<option value="200" ' + (pagination.pageSize === 200 ? 'selected' : '') + '>200</option>';
    html += '</select>';
    html += '</div>';
    
    // 中间：分页按钮
    html += '<nav><ul class="pagination pagination-sm mb-0">';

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

    // 右侧：分页信息
    html += '<div class="text-muted small">';
    html += `第 ${pagination.page} / ${pagination.totalPages} 页，共 ${pagination.total} 项`;
    html += '</div>';
    html += '</div>';

    paginationContainer.innerHTML = html;

    // 绑定每页显示数量选择器事件
    const pageSizeSelect = document.getElementById('pageSizeSelect');
    if (pageSizeSelect) {
        pageSizeSelect.addEventListener('change', function() {
            const newPageSize = parseInt(this.value);
            changePageSize(newPageSize);
        });
    }

    // 绑定分页点击事件
    document.querySelectorAll('#paginationContainer .page-link:not(.disabled)').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const page = parseInt(e.currentTarget.dataset.page);
            if (page && page !== pagination.page) {
                pagination.page = page;
                loadFileList(currentPath, page);
            }
        });
    });

    // 更新项目数量显示
    updateItemCountDisplay();
}

/**
 * 更新项目数量显示
 */
function updateItemCountDisplay() {
    const itemCountInfo = document.getElementById('itemCountInfo');
    if (!itemCountInfo) return;

    const start = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.pageSize + 1;
    const end = Math.min(pagination.page * pagination.pageSize, pagination.total);

    itemCountInfo.textContent = `显示 ${start} - ${end} / 共 ${pagination.total} 项`;
}

/**
 * 改变每页显示数量
 */
function changePageSize(newPageSize) {
    if (newPageSize === pagination.pageSize) {
        return; // 没有变化
    }
    
    pagination.pageSize = newPageSize;
    pagination.page = 1; // 重置到第一页
    
    // 重新加载文件列表
    loadFileList(currentPath, 1);
}

function handleFileListError(error, path) {
    const fileList = document.getElementById('fileList');
    let errorMessage = '加载失败: ' + (error.message || '未知错误');

    if (error.response && error.response.status === 410) {
        const data = error.response.data;
        const archivedDate = data.archivedAt ? formatDateTime(data.archivedAt) : '未知时间';
        errorMessage = `该目录已于 ${archivedDate} 被归档删除`;

        fileList.innerHTML = `
            <tr>
                <td colspan="5" class="text-center">
                    <div class="alert alert-warning">
                        <i class="bi bi-archive me-2"></i><strong>${errorMessage}</strong>
                        ${data.targetPath ? `<div class="small mt-1">归档位置: ${data.targetPath}</div>` : ''}
                    </div>
                    <button class="btn btn-primary btn-sm" onclick="navigateToPath('root')">返回根目录</button>
                </td>
            </tr>
        `;
        // ... existing code ...
        // 清空统计信息
        if (window.fileStatsManager) {
            window.fileStatsManager.clear();
        }
        return;
    }

    fileList.innerHTML = `<tr><td colspan="5" class="text-center text-danger">${errorMessage}</td></tr>`;
    // ... existing code ...
    // 清空统计信息
    if (window.fileStatsManager) {
        window.fileStatsManager.clear();
    }
}

/**
 * Navigate to a path
 */
function navigateToPath(path, addToHistory = true) {
    // 用户主动发起新导航时，丢弃未消费的历史恢复状态，避免误应用到新视图
    if (addToHistory) {
        pendingViewStateRestore = null;
    }
    currentPath = path;
    currentViewType = 'dir';
    refreshAddressBar(true);

    // 传递当前页码
    loadFileList(path, pagination.page);

    // Update active state and expand tree
    expandTreeNode(path);

    if (addToHistory) {
        pushHistoryEntry({ type: 'path', path: path });
    }

    updateNavigationButtons();
    updateSearchScope();
    updateButtonStates(path);
}

/**
 * 通用导航历史前进/后退
 * @param {number} direction - 后退: -1；前进: 1
 */
function navigateHistory(direction) {
    const newIndex = historyIndex + direction;
    if (newIndex < 0 || newIndex >= navigationHistory.length) return;
    historyIndex = newIndex;
    // 标记待恢复的视图状态（勾选 + 滚动位置），由各视图渲染完成后统一消费
    pendingViewStateRestore = navigationHistory[historyIndex];
    navigateToHistoryEntry(navigationHistory[historyIndex]);
    updateNavigationButtons();
}

/**
 * 根据历史条目的类型恢复对应视图
 * - type: 'path'          => 重新加载目录文件列表
 * - type: 'searchResults' => 重新执行前台搜索恢复结果列表（通常命中 Redis 缓存，秒级返回）
 * - type: 'taskResults'   => 重新展示后台搜索结果列表（支持翻页记忆）
 */
function navigateToHistoryEntry(entry) {
    if (!entry) return;

    if (entry.type === 'searchResults') {
        // 恢复前台搜索结果视图：重放搜索（后端 Redis 缓存命中时几乎瞬时返回）
        // 恢复时不向历史栈追加新条目
        const searchInput = document.getElementById('searchInput');
        if (searchInput) searchInput.value = entry.keyword || '';
        performSearch(false, entry.scopePath || 'root', entry.keyword);
        return;
    }

    if (entry.type === 'taskResults') {
        // 恢复时不向历史栈追加新条目
        viewSearchTaskResults(entry.taskId, entry.page || 1, { addToHistory: false });
        return;
    }

    // 普通路径条目
    const path = entry.path;
    if (!path) return;

    currentPath = path;
    currentViewType = 'dir';
    refreshAddressBar(true);

    // 切回目录视图时重置分页到第 1 页
    pagination.page = 1;
    loadFileList(path, 1);
    expandTreeNode(path);
    updateSearchScope();
    updateButtonStates(path);
}

/**
 * 向历史栈追加一条新的导航条目（会自动截断前进栈）
 * @param {Object} entry - 历史条目
 * @param {Object} options - { skipSnapshot: 跳过对当前条目的状态快照（调用方已自行快照时使用） }
 */
function pushHistoryEntry(entry, options = {}) {
    // 入栈前先把「当前视图」的勾选与滚动位置快照到当前条目，
    // 保证之后后退回来时能还原用户离开时的状态
    if (options.skipSnapshot !== true) {
        snapshotCurrentHistoryEntryState();
    }
    if (historyIndex < navigationHistory.length - 1) {
        navigationHistory = navigationHistory.slice(0, historyIndex + 1);
    }
    navigationHistory.push(entry);
    historyIndex = navigationHistory.length - 1;
}

/**
 * 将当前视图状态（勾选项的 path 集合 + 滚动位置）快照到当前历史条目
 * 勾选基于 path 而非 itemId 记忆，因为恢复渲染后 itemId 会重新分配
 */
function snapshotCurrentHistoryEntryState() {
    const entry = navigationHistory[historyIndex];
    if (!entry) return;
    try {
        const selectedPaths = [];
        document.querySelectorAll('#fileList input[type="checkbox"]:checked').forEach(cb => {
            const itemId = parseInt(cb.getAttribute('data-item-id'), 10);
            const item = fileItemsData.get(itemId);
            if (item && item.path) selectedPaths.push(item.path);
        });
        entry.selectedPaths = selectedPaths;
        entry.scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    } catch (e) {
        // 快照失败不影响导航
        console.warn('快照视图状态失败:', e);
    }
}

/**
 * 消费待恢复的视图状态：按 path 重新勾选 + 还原滚动位置
 * 由各视图（目录列表 / 前台搜索结果 / 后台任务结果）渲染完成后调用
 * @returns {boolean} 是否执行了恢复（false 表示当前没有待恢复状态）
 */
function consumePendingViewStateRestore() {
    const entry = pendingViewStateRestore;
    pendingViewStateRestore = null;
    if (!entry) return false;
    try {
        // 勾选恢复：按 path 匹配（恢复后 itemId 已变化，不能按 id 匹配）
        if (Array.isArray(entry.selectedPaths) && entry.selectedPaths.length > 0) {
            const pathSet = new Set(entry.selectedPaths);
            let restored = 0;
            document.querySelectorAll('#fileList input[type="checkbox"]').forEach(cb => {
                const itemId = parseInt(cb.getAttribute('data-item-id'), 10);
                const item = fileItemsData.get(itemId);
                if (item && pathSet.has(item.path)) {
                    cb.checked = true;
                    restored++;
                }
            });
            if (restored > 0) updateSelectedItems();
        }

        // 滚动位置恢复
        if (typeof entry.scrollTop === 'number' && entry.scrollTop > 0) {
            // 等待一帧确保布局稳定后再滚动
            requestAnimationFrame(() => {
                window.scrollTo({ top: entry.scrollTop });
            });
        }
        return true;
    } catch (e) {
        console.warn('恢复视图状态失败:', e);
        return false;
    }
}

function updateNavigationButtons() {
    const backBtn = document.getElementById('backBtn');
    const forwardBtn = document.getElementById('forwardBtn');

    if (backBtn) backBtn.disabled = historyIndex <= 0;
    if (forwardBtn) forwardBtn.disabled = historyIndex >= navigationHistory.length - 1;
}

function updateSearchScope() {
    const searchScopeElement = document.getElementById('searchScope');
    if (!searchScopeElement) return;

    let displayPath;
    let scopeClass = '';
    let tooltip = '';

    if (selectedTreeNode === 'root') {
        displayPath = '全部目录';
        scopeClass = 'text-muted';
        tooltip = '在您有权限访问的所有目录中搜索';
    } else if (selectedTreeNode === currentPath) {
        displayPath = '当前目录';
        scopeClass = 'text-primary';
        tooltip = '仅在当前显示的目录中搜索';
    } else {
        displayPath = selectedTreeNode;
        scopeClass = 'text-info';
        tooltip = `仅在 "${selectedTreeNode}" 目录中搜索`;
    }

    searchScopeElement.innerHTML = `
        <div class="d-flex align-items-center justify-content-between">
            <div class="d-flex align-items-center">
                <i class="bi bi-search me-1"></i>
                <span>搜索范围: </span>
                <span class="${scopeClass} ms-1" title="${tooltip}">${displayPath}</span>
            </div>
            <button class="btn btn-sm btn-link p-0 text-decoration-none" id="toggleSearchScope" title="切换搜索范围">
                <i class="bi bi-arrow-repeat"></i>
            </button>
        </div>
    `;

    const toggleBtn = document.getElementById('toggleSearchScope');
    if (toggleBtn) {
        toggleBtn.onclick = () => {
            selectedTreeNode = (selectedTreeNode === 'root') ? currentPath : 'root';
            updateSearchScope();
        };
    }
}

function updateSelectedItems() {
    selectedItems = [];
    document.querySelectorAll('#fileList input[type="checkbox"]:checked').forEach(cb => {
        const itemId = parseInt(cb.getAttribute('data-item-id'));
        const item = fileItemsData.get(itemId);
        if (item) {
            selectedItems.push({
                name: item.name,
                path: item.path,
                type: item.type
            });
        }
    });

    const deleteBtn = document.getElementById('deleteSelected');
    if (deleteBtn) {
        if (selectedItems.length > 0 && userPermissions && userPermissions.canDelete) {
            deleteBtn.classList.remove('disabled');
        } else {
            deleteBtn.classList.add('disabled');
        }
    }
}

function openDirectory(path) {
    if (!path) return;
    let cleanPath = path.toString().replace(/\\/g, '/').replace(/[\x00-\x1F\x7F]/g, '').trim();


    // 已知的预定义目录标识符（来自directories.json配置）
    const predefinedDirectories = ['root', 'public', 'legal_archive', 'legal_work_directory'];

    // 检查是否是预定义目录的标识符或其子路径
    const isPredefinedIdentifier = predefinedDirectories.some(dir =>
        cleanPath === dir || cleanPath.startsWith(dir + '/')
    );

    // 检查是否已经是完整路径（包含 root/ 前缀或其他分隔符）
    const isCompleteClientPath = cleanPath.includes('/') || cleanPath === 'root';

    // 如果是预定义目录标识符或已经是完整路径，直接使用
    // 只有当路径既不是预定义标识符也不是完整路径时，才添加root/前缀
    if (!isPredefinedIdentifier && !isCompleteClientPath && cleanPath !== 'root') {
        cleanPath = 'root/' + cleanPath;
    }

    // Clear search
    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.value = '';

    // 重置分页到第一页
    pagination.page = 1;

    navigateToPath(cleanPath, true);
}

function showFileDetails(filePath) {
    if (!filePath) return;

    const timestamp = new Date().getTime();
    fetch(`/files/details?path=${encodeURIComponent(filePath)}&_t=${timestamp}`, {
        credentials: 'include'
    })
        .then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        })
        .then(res => {
            const data = res.success ? res.data : res;

            document.getElementById('detailFileName').textContent = data.displayName || data.name || '-';
            document.getElementById('detailFileType').innerHTML = `<i class="bi ${getFileIcon(data.name || '')} me-1"></i>${data.fileType || '未知类型'}`;
            document.getElementById('detailFileSize').textContent = data.formattedSize || formatFileSize(data.size || 0);
            document.getElementById('detailCreatedAt').textContent = data.createdAt ? formatDateTime(data.createdAt) : '-';
            document.getElementById('detailModifiedAt').textContent = (data.modifiedAt || data.mtime) ? formatDateTime(data.modifiedAt || data.mtime) : '-';
            document.getElementById('detailAccessedAt').textContent = (data.accessedAt || data.atime) ? formatDateTime(data.accessedAt || data.atime) : '-';
            document.getElementById('detailFilePath').textContent = data.path || filePath;

            // 【优化】存储文件类型到全局变量，用于下载时判断是否需要打包
            window.currentDetailItemType = data.type || 'file';
            window.currentDetailItemPath = filePath;

            const downloadUrlInput = document.getElementById('downloadUrl');
            if (downloadUrlInput) {
                // 【改进】对于目录，保存特殊标记；对于文件，保存直接下载链接
                if (data.type === 'directory') {
                    downloadUrlInput.value = `[DIRECTORY_DOWNLOAD]${filePath}`;
                } else {
                    downloadUrlInput.value = window.location.origin + `/files/download?path=${encodeURIComponent(filePath)}`;
                }
            }

            // Permissions in details
            if (data.permissions) {
                const permRead = document.getElementById('permRead');
                const permWrite = document.getElementById('permWrite');
                const permRename = document.getElementById('permRename');
                const permDelete = document.getElementById('permDelete');
                const permDownload = document.getElementById('permDownload');

                if (permRead) permRead.checked = data.permissions.read || false;
                if (permWrite) permWrite.checked = data.permissions.write || false;
                if (permRename) permRename.checked = data.permissions.rename || false;
                if (permDelete) permDelete.checked = data.permissions.delete || false;
                if (permDownload) permDownload.checked = data.permissions.download || false;
            }

            const modal = new bootstrap.Modal(document.getElementById('fileDetailsModal'));
            modal.show();
        })
        .catch(error => {
            console.error('Failed to load file details:', error);
            showToast('加载文件详情失败', 'error');
        });
}

function loadUserPermissions() {
    const baseUrl = window.location.origin;
    Promise.all([
        fetch(baseUrl + '/files/permissions', { credentials: 'include' }).then(r => r.json()),
        fetch(baseUrl + '/files/browsable-directories', { credentials: 'include' }).then(r => r.json())
    ])
        .then(([permData, dirData]) => {
            userPermissions = permData;
            window.userPermissions = permData;  // 【修复】将权限数据设置到window对象，供其他模块使用
            window.browsableDirectories = dirData;

            displayPermissionInfo(permData);
            setInitialPath();
            updateButtonStates(currentPath);
            loadFileTree();
        })
        .catch(error => {
            console.error('Failed to load permissions:', error);
            showToast('加载权限信息失败', 'error');
        });
}

/** 权限类型显示配置（与用户管理页 admin.js 的 permissionTypeConfig 保持一致） */
const PERMISSION_TYPE_CONFIG = {
    browse:        { label: '浏览',     icon: 'bi-eye',                color: '#0d6efd' },
    upload:        { label: '上传',     icon: 'bi-upload',             color: '#198754' },
    download:      { label: '下载',     icon: 'bi-download',           color: '#0dcaf0' },
    delete:        { label: '删除',     icon: 'bi-trash',              color: '#dc3545' },
    createFolder:  { label: '新建',     icon: 'bi-folder-plus',        color: '#6f42c1' },
    rename:        { label: '重命名',   icon: 'bi-pencil',             color: '#fd7e14' },
    modify:        { label: '移动',     icon: 'bi-arrow-left-right',   color: '#20c997' },
    archive:       { label: '归档',     icon: 'bi-archive',            color: '#795548' },
    archiveTarget: { label: '归档目标', icon: 'bi-box-arrow-in-right', color: '#6c757d' }
};

function displayPermissionInfo(permissions) {
    const container = document.getElementById('permissionInfo');
    if (!container) return;

    const roleNames = { 'admin': '管理员', 'user': '普通用户', 'guest': '访客' };
    const roleIcons = { 'admin': 'bi-shield-fill-check text-danger', 'user': 'bi-person-fill text-primary', 'guest': 'bi-person-fill text-secondary' };

    let html = `
        <div class="permission-item mb-2">
            <strong>角色:</strong> <i class="${roleIcons[permissions.role]} ms-1"></i> ${roleNames[permissions.role] || permissions.role}
        </div>
    `;

    html += renderPermissionSummarySidebar(permissions.permissions, permissions.role);

    container.innerHTML = html;
}

/**
 * 侧边栏权限概览（复用用户管理页 renderPermissionSummary 的徽章 + 「查看目录」展开结构）
 * @param {Object} permissions 原始权限对象（browse/upload/.../archiveTarget 路径数组）
 * @param {String} role 用户角色（admin 显示「全部」）
 */
function renderPermissionSummarySidebar(permissions, role) {
    const isAdmin = role === 'admin';

    if (!permissions && !isAdmin) {
        return '<div class="permission-item small text-muted">无权限信息</div>';
    }

    const items = [];
    const detailItems = [];

    Object.keys(PERMISSION_TYPE_CONFIG).forEach(key => {
        const dirs = (permissions && permissions[key]) || [];
        if (isAdmin) {
            // 管理员拥有全部目录权限，徽章显示「全部」，不展开具体目录清单
            const cfg = PERMISSION_TYPE_CONFIG[key];
            items.push(`<span class="badge me-1 mb-1" style="background:${cfg.color};font-size:0.7rem;">
                <i class="bi ${cfg.icon}"></i> ${cfg.label} 全部
            </span>`);
            detailItems.push(`<div class="small mb-1"><strong style="color:${cfg.color}">${cfg.label}</strong>: 全部目录</div>`);
            return;
        }
        if (dirs.length > 0) {
            const cfg = PERMISSION_TYPE_CONFIG[key];
            items.push(`<span class="badge me-1 mb-1" style="background:${cfg.color};font-size:0.7rem;">
                <i class="bi ${cfg.icon}"></i> ${cfg.label} ${dirs.length}
            </span>`);
            detailItems.push(`<div class="small mb-1"><strong style="color:${cfg.color}">${cfg.label}</strong>: ${dirs.map(escapePermissionText).join(', ')}</div>`);
        }
    });

    if (items.length === 0) {
        return '<div class="permission-item small text-muted">无权限配置</div>';
    }

    const summaryId = 'perm-' + Math.random().toString(36).substr(2, 9);

    return `
        <div class="permission-item small">
            <div class="d-flex flex-wrap mb-1">${items.join('')}</div>
            <button class="btn btn-link btn-sm p-0 text-decoration-none" type="button"
                    data-bs-toggle="collapse" data-bs-target="#${summaryId}" aria-expanded="false">
                <i class="bi bi-chevron-down small"></i> 查看目录
            </button>
            <div class="collapse mt-1" id="${summaryId}">
                <div class="bg-light p-2 rounded small permission-detail-box">
                    ${detailItems.join('')}
                </div>
            </div>
        </div>
    `;
}

/** 权限路径文本转义（防止路径中的特殊字符破坏 HTML） */
function escapePermissionText(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function updateButtonStates(path) {
    if (!userPermissions) {
        console.warn('[按钮状态] 权限未加载');
        return;
    }

    // 1. 更新顶部操作栏按钮
    const uploadBtn = document.getElementById('uploadBtn');
    const newFolderBtn = document.getElementById('newFolderBtn');

    if (uploadBtn) {
        const canUpload = userPermissions.role === 'admin' ||
            (userPermissions.canUpload && userPermissions.uploadPaths &&
                userPermissions.uploadPaths.some(p => mapClientPathToServerPath(path).startsWith(p)));
        uploadBtn.disabled = !canUpload;
        uploadBtn.title = canUpload ? '上传文件' : '没有上传权限';
    }

    if (newFolderBtn) {
        const canCreate = userPermissions.role === 'admin' ||
            (userPermissions.canCreateFolder && userPermissions.createFolderPaths &&
                userPermissions.createFolderPaths.some(p => mapClientPathToServerPath(path).startsWith(p)));
        newFolderBtn.disabled = !canCreate;
        newFolderBtn.title = canCreate ? '新建文件夹' : '没有创建文件夹权限';
    }

    // 2. 更新批量操作按钮的权限控制
    const downloadSelectedBtn = document.getElementById('downloadSelected');
    const moveSelectedBtn = document.getElementById('moveSelected');
    const copySelectedBtn = document.getElementById('copySelected');
    const deleteSelectedBtn = document.getElementById('deleteSelected');

    if (downloadSelectedBtn) {
        const canDownload = userPermissions.role === 'admin' || userPermissions.canDownload;
        downloadSelectedBtn.classList.toggle('disabled', !canDownload);
        downloadSelectedBtn.style.pointerEvents = canDownload ? 'auto' : 'none';
        downloadSelectedBtn.style.opacity = canDownload ? '1' : '0.5';
    }

    if (moveSelectedBtn) {
        // 移动需要源路径的下载权限和目标路径的上传权限
        const canMove = userPermissions.role === 'admin' || 
            (userPermissions.canDownload && userPermissions.canUpload);
        moveSelectedBtn.classList.toggle('disabled', !canMove);
        moveSelectedBtn.style.pointerEvents = canMove ? 'auto' : 'none';
        moveSelectedBtn.style.opacity = canMove ? '1' : '0.5';
    }

    if (copySelectedBtn) {
        const canCopy = userPermissions.role === 'admin' || 
            (userPermissions.canDownload && userPermissions.canUpload);
        copySelectedBtn.classList.toggle('disabled', !canCopy);
        copySelectedBtn.style.pointerEvents = canCopy ? 'auto' : 'none';
        copySelectedBtn.style.opacity = canCopy ? '1' : '0.5';
    }

    if (deleteSelectedBtn) {
        const canDelete = userPermissions.role === 'admin' || userPermissions.canDelete;
        deleteSelectedBtn.classList.toggle('disabled', !canDelete);
        deleteSelectedBtn.style.pointerEvents = canDelete ? 'auto' : 'none';
        deleteSelectedBtn.style.opacity = canDelete ? '1' : '0.5';
    }

    // 3. 更新文件列表中的按钮（通过重新渲染）
    if (currentFileListData && currentFileListData.length > 0) {
        renderFileList(currentFileListData);
    }

}

/**
 * Perform search
 */
let currentSearchConnectionId = null;  // 记录当前搜索连接的ID
let searchStartTime = 0;  // 记录搜索开始时间
let searchTimeoutId = null;  // 搜索超时定时器
let backgroundSearchPromptTimer = null;  // 30秒后台搜索提示定时器
let currentSearchKeyword = '';  // 当前搜索关键词
let currentSearchScopePath = 'root';  // 当前搜索范围路径
let searchTaskMonitorTimer = null;  // 后台搜索任务状态轮询定时器
let taskResultContext = null;  // 后台搜索结果查看模式上下文
let searchInProgress = false;  // 前台搜索是否仍在进行（不受EventSource连接状态影响）

/**
 * 清除30秒后台搜索提示定时器
 */
function clearBackgroundSearchPrompt() {
    if (backgroundSearchPromptTimer) {
        clearTimeout(backgroundSearchPromptTimer);
        backgroundSearchPromptTimer = null;
    }
}

/**
 * 执行前台搜索（SSE 流式）
 * @param {boolean} addToHistory - 搜索完成后是否把「搜索结果视图」作为新条目追加到历史栈（默认 true）
 * @param {string|null} scopeOverride - 恢复历史时指定的搜索范围（默认取当前选中目录）
 * @param {string|null} keywordOverride - 恢复历史时指定的关键词（默认取搜索框输入）
 */
async function performSearch(addToHistory = true, scopeOverride = null, keywordOverride = null) {
    const searchInput = document.getElementById('searchInput');
    const keyword = (keywordOverride != null ? keywordOverride : searchInput.value).trim();

    if (!keyword) {
        showToast('请输入关键词', 'warning');
        return;
    }

    // 计算本次搜索生效的范围
    const effectiveScope = (scopeOverride != null ? scopeOverride
        : ((selectedTreeNode === 'root' ? 'root' : selectedTreeNode) || 'root'));

    // 【新增】命中缓存前先查询：待办任务中是否已有相同搜索的任务（已完成 / 运行中）
    // - completed：直接打开任务结果视图（5000 条 / 分页 / 勾选滚动保留），优于 Redis 缓存
    // - running  ：启动轮询（复用 monitorSearchTask），完成后自动跳转结果视图
    if (addToHistory) {
        try {
            const matchUrl = `/files/tasks/matching?keyword=${encodeURIComponent(keyword)}&path=${encodeURIComponent(effectiveScope)}&type=all&includeRunning=true`;
            const matchResp = await fetch(matchUrl, { credentials: 'include' });
            const matchData = await matchResp.json();
            if (matchData && matchData.success && matchData.data && matchData.data.taskId) {
                const hit = matchData.data;

                // 清理任何残留状态（不调用 stopForegroundSearch 以免清掉搜索输入框）
                if (currentEventSource) {
                    try { currentEventSource.close(); } catch (e) { /* ignore */ }
                    currentEventSource = null;
                }
                if (searchTimeoutId) {
                    clearTimeout(searchTimeoutId);
                    searchTimeoutId = null;
                }
                clearBackgroundSearchPrompt();
                searchInProgress = false;
                hideBackgroundSearchDialog();

                if (hit.status === 'running') {
                    // 后台正在执行：启动 monitorSearchTask 监听，完成后自动加载结果
                    const startedAt = hit.startedAt ? new Date(hit.startedAt).toLocaleTimeString() : '';
                    const startedInfo = startedAt ? `（已运行至 ${startedAt}）` : '';
                    updateSearchStatus('done', `已为您关联后台搜索任务 #${hit.taskId}${startedInfo}，完成后将自动加载结果`);
                    showToast(`已为您关联后台搜索任务 #${hit.taskId}，完成后自动加载结果`, 'info', 6000);

                    monitorSearchTask(hit.taskId, keyword, {
                        jumpOnComplete: true,
                        statusPrefix: `关联的后台任务 #${hit.taskId}`,
                        taskLabel: `后台任务 #${hit.taskId}`
                    });
                    // 刷新待办任务列表与角标
                    refreshTasks();
                    return;
                }

                // 命中已完成任务：直接跳转任务结果视图
                updateSearchStatus('done', `已为您打开历史搜索任务 #${hit.taskId} 的结果（共 ${hit.totalCount || 0} 项）`);
                showToast(`已从历史任务 #${hit.taskId} 中加载结果`, 'success', 4000);

                // 跳转到任务结果视图（addToHistory=true 自动入历史栈，支持后退/前进）
                viewSearchTaskResults(hit.taskId, 1, { addToHistory: true });
                return;
            }
        } catch (matchErr) {
            console.warn('匹配历史搜索任务失败，继续正常搜索:', matchErr);
        }
    }

    // 在清空 DOM 前先把当前视图的勾选与滚动状态快照到当前历史条目
    // （稍后 done 时以 skipSnapshot 入栈，避免把清空后的空状态误存到上一条目）
    snapshotCurrentHistoryEntryState();

    // 关闭之前的EventSource
    if (currentEventSource) {
        currentEventSource.close();
        currentEventSource = null;
    }

    const fileList = document.getElementById('fileList');
    fileList.innerHTML = '';

    // 清空上次搜索的数据
    fileItemsData.clear();
    itemIdCounter = 0;

    // 记录搜索开始时间
    searchStartTime = Date.now();

    // 记录当前搜索的关键词与范围（供转入后台搜索与历史恢复使用）
    currentSearchKeyword = keyword;
    currentSearchScopePath = effectiveScope;
    currentViewType = 'search';
    refreshAddressBar(true);

    // 前台等待安全阈值：略晚于后端 120 秒超时，确保后端 timeout 事件能优先到达
    if (searchTimeoutId) {
        clearTimeout(searchTimeoutId);
    }
    searchTimeoutId = setTimeout(() => {
        handleSearchTimeout();
    }, 130000); // 130秒安全阈值（后端 120 秒会先返回 timeout 事件）

    // 搜索超过30秒仍未完成时，弹窗提醒用户可选择转入后台静默搜索
    clearBackgroundSearchPrompt();
    searchInProgress = true;
    backgroundSearchPromptTimer = setTimeout(() => {
        // 仅在前台搜索仍在进行中时提示
        if (searchInProgress) {
            showBackgroundSearchDialog();
        }
    }, 30000); // 30秒

    // 显示搜索中提示（带关键词）
    updateSearchStatus('searching', `正在为您搜索"${keyword}"，请稍候...`);
    if (addToHistory) {
        showToast(`正在搜索 "${keyword}"...`, 'info', 4000);
    }

    const scopePath = effectiveScope;
    const url = `/files/search-stream?keyword=${encodeURIComponent(keyword)}&path=${encodeURIComponent(scopePath)}&recursive=true`;

    try {
        currentEventSource = new EventSource(url);
        
        // 将连接添加到管理器
        currentSearchConnectionId = Math.random().toString(36).substr(2, 9);
        connectionManager.addConnection(currentEventSource, {
            type: 'search',
            keyword: keyword,
            startTime: searchStartTime
        });

        // 处理消息
        currentEventSource.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.type === 'result') {
                    addSearchResultsToTable(data.results, keyword);
                } else if (data.type === 'done') {
                    // 搜索完成
                    const searchDuration = ((Date.now() - searchStartTime) / 1000).toFixed(2);

                    // 清除超时定时器和后台搜索提示定时器
                    if (searchTimeoutId) {
                        clearTimeout(searchTimeoutId);
                        searchTimeoutId = null;
                    }
                    clearBackgroundSearchPrompt();
                    searchInProgress = false;

                    currentEventSource.close();
                    currentEventSource = null;

                    // 关闭可能仍在显示的“转入后台”确认弹窗，避免残留
                    hideBackgroundSearchDialog();

                    if (data.fromCache) {
                        // 命中缓存：突出“秒级返回”的体验
                        updateSearchStatus('done', `已命中搜索缓存，${searchDuration} 秒返回 ${data.total} 个项目`);
                        showToast(`已从缓存快速返回 ${data.total} 个项目，用时 ${searchDuration} 秒`, 'success', 4000);
                    } else {
                        // 正常完成
                        updateSearchStatus('done', `搜索完成！共找到 ${data.total} 个项目，用时 ${searchDuration} 秒`);
                        showToast(`本次搜索用时 ${searchDuration} 秒，共搜索到 ${data.total} 个项目`, 'success', 4000);
                    }

                    // 将「前台搜索结果视图」写入历史栈，支持从结果中进入目录后按后退返回结果列表
                    if (addToHistory) {
                        pushHistoryEntry({
                            type: 'searchResults',
                            keyword: currentSearchKeyword,
                            scopePath: currentSearchScopePath
                        }, { skipSnapshot: true }); // 函数开头已快照
                        updateNavigationButtons();
                    }

                    // 历史回退恢复：还原勾选与滚动位置
                    consumePendingViewStateRestore();
                } else if (data.type === 'timeout') {
                    // 后端超时通知（已保留部分结果）
                    console.warn('[后端超时通知]', data.message);

                    // 清除前端超时定时器和后台搜索提示定时器（避免重复触发）
                    if (searchTimeoutId) {
                        clearTimeout(searchTimeoutId);
                        searchTimeoutId = null;
                    }
                    clearBackgroundSearchPrompt();
                    searchInProgress = false;

                    currentEventSource.close();
                    currentEventSource = null;

                    const partial = data.total || 0;
                    // 使用 warning 而非 error：这是“未完成但已保留结果”的中间态
                    updateSearchStatus('warning', `搜索超时（已用时 ${data.elapsed} 秒），已保留找到的 ${partial} 个结果；可缩小搜索范围，或转入后台继续完整搜索。`);
                    showToast(`搜索超时：已保留 ${partial} 个结果，建议缩小范围或转入后台搜索`, 'warning', 6000);

                    // 结果不完整，主动询问是否转入后台继续搜索
                    showBackgroundSearchDialog(`已找到 ${partial} 个结果，转入后台可继续完整搜索。`, '知道了');

                    // 历史回退恢复（超时部分结果场景同样还原勾选与滚动）
                    consumePendingViewStateRestore();
                }
            } catch (e) {
                console.error('处理搜索结果出错:', e);
            }
        };

        // 处理错误
        currentEventSource.onerror = (error) => {
            console.error('搜索流出错:', error);
            
            // 清除超时定时器和后台搜索提示定时器
            if (searchTimeoutId) {
                clearTimeout(searchTimeoutId);
                searchTimeoutId = null;
            }
            clearBackgroundSearchPrompt();
            searchInProgress = false;
            
            currentEventSource.close();
            currentEventSource = null;
            updateSearchStatus('error', '搜索出错');
            showToast('搜索服务出错', 'error');
            // 搜索出错时丢弃挂起的恢复状态，避免污染下一个视图
            pendingViewStateRestore = null;
        };
        
    } catch (error) {
        console.error('创建EventSource失败:', error);
        updateSearchStatus('error', '搜索初始化失败');
        showToast('搜索初始化失败', 'error');
    }
}

function clearSearchResults() {
    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.value = '';

    // 关闭EventSource连接
    if (currentEventSource) {
        try {
            currentEventSource.close();
        } catch (e) {
            console.warn('关闭EventSource失败:', e);
        }
        currentEventSource = null;
    }
    
    // 清除超时定时器和后台搜索提示定时器
    if (searchTimeoutId) {
        clearTimeout(searchTimeoutId);
        searchTimeoutId = null;
    }
    clearBackgroundSearchPrompt();
    searchInProgress = false;

    updateSearchStatus('idle');
    currentViewType = 'dir';
    refreshAddressBar(true);
    loadFileList(currentPath);
}

/**
 * 处理搜索超时（前端安全阈值：后端未在预期时间内响应时兜底）
 * 说明：正常情况下后端会在 120 秒返回 timeout 事件并主动收尾，此处仅作为兜底。
 */
function handleSearchTimeout() {
    console.warn('[搜索超时] 前台等待已超过安全阈值，自动终止连接');

    // 关闭EventSource连接
    if (currentEventSource) {
        try {
            currentEventSource.close();
        } catch (e) {
            console.warn('关闭EventSource失败:', e);
        }
        currentEventSource = null;
    }

    // 清除超时定时器和后台搜索提示定时器
    if (searchTimeoutId) {
        clearTimeout(searchTimeoutId);
        searchTimeoutId = null;
    }
    clearBackgroundSearchPrompt();
    searchInProgress = false;

    // 统计已保留的结果数量
    const partial = (typeof fileItemsData !== 'undefined' && fileItemsData.size) ? fileItemsData.size : 0;

    // 保留已找到的结果，不再自动清空列表（避免用户已看到的结果瞬间消失）
    updateSearchStatus('warning', `搜索等待超时，已保留找到的 ${partial} 个结果；可缩小搜索范围，或转入后台继续完整搜索。`);
    showToast(`搜索等待超时，已保留 ${partial} 个结果，建议缩小范围或转入后台搜索`, 'warning', 6000);

    // 主动询问是否转入后台搜索
    showBackgroundSearchDialog(`已找到 ${partial} 个结果，转入后台可继续完整搜索。`, '知道了');
}

/**
 * 显示"转入后台搜索"确认弹窗
 * @param {string} extraInfo - 追加到描述末尾的补充信息
 * @param {string} cancelLabel - 取消按钮文案（超时场景改为“知道了”）
 */
function showBackgroundSearchDialog(extraInfo = '', cancelLabel = '继续前台等待') {
    const modalEl = document.getElementById('backgroundSearchModal');
    if (!modalEl) {
        console.error('未找到后台搜索确认弹窗元素');
        return;
    }

    const elapsed = Math.floor((Date.now() - searchStartTime) / 1000);
    const desc = document.getElementById('backgroundSearchDesc');
    if (desc) {
        desc.textContent = `搜索 "${currentSearchKeyword}" 已进行 ${elapsed} 秒仍未完成，前台继续等待可能耗时较长。是否转入后台静默搜索？`
            + (extraInfo ? ' ' + extraInfo : '');
    }

    // 动态调整取消按钮文案，适配“搜索已完成/超时后询问”的场景
    const cancelBtn = document.getElementById('backgroundSearchCancelBtn');
    if (cancelBtn) cancelBtn.textContent = cancelLabel;

    bootstrap.Modal.getOrCreateInstance(modalEl).show();
}

/**
 * 关闭"转入后台搜索"确认弹窗（搜索完成后调用，避免残留弹窗）
 */
function hideBackgroundSearchDialog() {
    const modalEl = document.getElementById('backgroundSearchModal');
    if (!modalEl) return;
    const instance = bootstrap.Modal.getInstance(modalEl);
    if (instance) instance.hide();
}

/**
 * 用户确认转入后台静默搜索
 */
function confirmBackgroundSearch() {
    // 关闭确认弹窗
    const modalEl = document.getElementById('backgroundSearchModal');
    if (modalEl) {
        const instance = bootstrap.Modal.getInstance(modalEl);
        if (instance) instance.hide();
    }

    startBackgroundSearchTask(currentSearchKeyword, currentSearchScopePath);
}

/**
 * 停止前台搜索（关闭连接并清理所有搜索定时器）
 */
function stopForegroundSearch() {
    if (currentEventSource) {
        try {
            currentEventSource.close();
        } catch (e) {
            console.warn('关闭EventSource失败:', e);
        }
        currentEventSource = null;
    }

    if (searchTimeoutId) {
        clearTimeout(searchTimeoutId);
        searchTimeoutId = null;
    }

    clearBackgroundSearchPrompt();
    searchInProgress = false;
}

/**
 * 创建后台静默搜索任务并开始监控
 */
async function startBackgroundSearchTask(keyword, scopePath) {
    // 停止前台搜索
    stopForegroundSearch();

    updateSearchStatus('searching', `搜索 "${keyword}" 已转入后台静默执行，完成后请在「待办任务」中查看结果`);
    showToast('已转入后台静默搜索，完成后将提醒您查看结果', 'info', 5000);

    // 反代层（Cloudflare/OpenResty）偶发 502/503/504 会返回非 JSON，
    // 直接用 response.json() 会得到 "Unexpected token '<'" 这类无意义报错。
    // 这里做 content-type 校验 + 网关错误重试，失败给明确提示。
    const MAX_RETRY = 2;
    let lastError = null;

    for (let attempt = 0; attempt <= MAX_RETRY; attempt++) {
        try {
            const response = await fetch('/files/tasks/search', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    searchPath: scopePath || 'root',
                    searchPattern: keyword,
                    searchType: 'all'
                })
            });

            const contentType = response.headers.get('content-type') || '';
            const retryableGateway = response.status === 502 || response.status === 503 || response.status === 504;

            if (!contentType.includes('application/json')) {
                const snippet = (await response.text().catch(() => '')).slice(0, 80);
                console.warn('[后台搜索] 非JSON响应', { status: response.status, contentType, snippet, attempt });
                if (retryableGateway && attempt < MAX_RETRY) {
                    await new Promise(resolve => setTimeout(resolve, 600 * (attempt + 1)));
                    continue;
                }
                throw new Error(retryableGateway
                    ? `服务暂时不可用（${response.status}），请稍后重试`
                    : '服务返回异常，请刷新页面重试');
            }

            const data = await response.json();
            if (!data.success) {
                throw new Error(data.message || '创建后台搜索任务失败');
            }

            // 开始轮询任务状态，完成后提醒用户
            monitorSearchTask(data.data.taskId, keyword);
            // 刷新待办任务列表与角标
            refreshTasks();
            return;
        } catch (error) {
            lastError = error;
            const retryable = /暂时不可用/.test(error.message || '');
            if (retryable && attempt < MAX_RETRY) {
                await new Promise(resolve => setTimeout(resolve, 600 * (attempt + 1)));
                continue;
            }
            break;
        }
    }

    console.error('创建后台搜索任务失败:', lastError);
    showToast('转入后台搜索失败: ' + (lastError && lastError.message || '未知错误'), 'error');
    updateSearchStatus('error', '转入后台搜索失败');
}

/**
 * 统一的「任务完成」UI 回调（leader 轮询命中完成 / follower 收到 storage 事件共用）
 */
function _applyMonitorOnComplete(task, ctx) {
    const { jumpOnComplete, statusPrefix, taskLabel } = ctx;
    const total = (task && task.result && task.result.totalCount) || 0;
    if (jumpOnComplete) {
        updateSearchStatus('done', `${statusPrefix}已完成，共找到 ${total} 个项目，已为您自动加载结果`);
        showToast(`${taskLabel}已完成，共 ${total} 个结果，已自动加载到结果视图`, 'success', 10000);
        if (typeof refreshTasks === 'function') refreshTasks();
        // 自动加载任务结果视图
        viewSearchTaskResults(ctx.taskId, 1, { addToHistory: true });
    } else {
        updateSearchStatus('done', `${statusPrefix}已完成，共找到 ${total} 个项目，请到「待办任务」中查看结果`);
        showToast(`${taskLabel}已完成，共 ${total} 个结果，请到「待办任务」中点击查看`, 'success', 10000);
        if (typeof refreshTasks === 'function') refreshTasks();
    }
}

/**
 * 统一的「任务失败」UI 回调
 */
function _applyMonitorOnFailed(task, ctx) {
    const { statusPrefix, taskLabel } = ctx;
    const errMsg = (task && task.error) || '未知错误';
    updateSearchStatus('error', `${statusPrefix}失败: ${errMsg}`);
    showToast(`${taskLabel}失败: ${errMsg}`, 'error');
    if (typeof refreshTasks === 'function') refreshTasks();
}

/**
 * 监控后台搜索任务状态（多标签页协调版）
 *
 * 通过 window.SearchTabMonitor.joinMonitor 实现：
 *   - 第一个加入的标签页（leader）负责轮询 /files/tasks/:id
 *   - 其他标签页（follower）订阅 localStorage 广播，避免重复请求与重复跳转
 *   - leader 异常关闭后，follower 自动拾遗升格为 leader
 *
 * @param {string} taskId
 * @param {string} keyword - 搜索关键词，用于展示文案
 * @param {Object} options
 *   - jumpOnComplete {boolean}  任务完成后是否自动打开任务结果视图（默认 false）
 *   - statusPrefix  {string}   状态栏文案前缀，默认 `后台搜索 "${keyword}"`
 *   - taskLabel    {string}   toast 文案中的任务标识，默认 `后台搜索 "${keyword}"`
 */
function monitorSearchTask(taskId, keyword, options = {}) {
    const ctx = {
        taskId: taskId,
        keyword: keyword,
        jumpOnComplete: options.jumpOnComplete === true,
        statusPrefix: options.statusPrefix || `后台搜索 "${keyword}"`,
        taskLabel: options.taskLabel || `后台搜索 "${keyword}"`
    };

    // 同一 monitor 调用方先 leave 旧 handle（避免同一 tab 内重复 joinMonitor）
    if (searchTaskMonitorTimer && typeof searchTaskMonitorTimer.leave === 'function') {
        try { searchTaskMonitorTimer.leave(); } catch (e) { /* noop */ }
    }
    searchTaskMonitorTimer = null;

    // 没有协调器（极旧浏览器/异常环境）则降级为单 tab setInterval 逻辑
    if (!window.SearchTabMonitor || typeof window.SearchTabMonitor.joinMonitor !== 'function') {
        searchTaskMonitorTimer = _legacyMonitorWithSetInterval(taskId, ctx);
        return;
    }

    const handle = window.SearchTabMonitor.joinMonitor(taskId, {
        onComplete: function (task) {
            _applyMonitorOnComplete(task, ctx);
            searchTaskMonitorTimer = null;
        },
        onFailed: function (task) {
            _applyMonitorOnFailed(task, ctx);
            searchTaskMonitorTimer = null;
        }
    });

    searchTaskMonitorTimer = handle;
}

/**
 * 降级路径：localStorage 不可用时使用原生 setInterval（保持旧行为）
 */
function _legacyMonitorWithSetInterval(taskId, ctx) {
    const { jumpOnComplete, statusPrefix, taskLabel } = ctx;
    const startTime = Date.now();
    const MAX_WAIT_MS = 30 * 60 * 1000;

    const timer = setInterval(async () => {
        if (Date.now() - startTime > MAX_WAIT_MS) {
            clearInterval(timer);
            searchTaskMonitorTimer = null;
            return;
        }
        try {
            const response = await fetch(`/files/tasks/${taskId}`, { credentials: 'include' });
            const data = await response.json();
            if (!data.success) return;
            const task = data.data;
            if (task.status === 'completed') {
                clearInterval(timer);
                searchTaskMonitorTimer = null;
                _applyMonitorOnComplete(task, ctx);
            } else if (task.status === 'failed') {
                clearInterval(timer);
                searchTaskMonitorTimer = null;
                _applyMonitorOnFailed(task, ctx);
            }
        } catch (error) {
            console.error('查询后台搜索任务状态失败:', error);
        }
    }, 5000);

    return timer;
}

/**
 * 从任务列表查看后台搜索结果（支持翻页、选择、下载、历史导航）
 * @param {string} taskId
 * @param {number} page
 * @param {Object} options
 *   - addToHistory {boolean} 是否作为新条目追加到历史栈（默认 true）
 *   - updateCurrentPage {boolean} 是否仅更新当前条目记录的最新页码（用于翻页）
 */
async function viewSearchTaskResults(taskId, page = 1, options = {}) {
    const addToHistory = options.addToHistory !== false;
    const updateCurrentPage = options.updateCurrentPage === true;
    // 在清空 DOM / 发起请求前先把当前视图状态快照到当前历史条目
    if (addToHistory) {
        snapshotCurrentHistoryEntryState();
    }
    try {
        // 保持当前任务的每页数量设置
        const pageSize = (taskResultContext && taskResultContext.taskId === taskId) ? taskResultContext.pageSize : 50;

        const response = await fetch(`/files/tasks/${taskId}/results?page=${page}&pageSize=${pageSize}`, {
            credentials: 'include'
        });
        const data = await response.json();
        if (!data.success) {
            throw new Error(data.message || '获取搜索结果失败');
        }

        const payload = data.data;
        const items = payload.data || [];
        const pg = payload.pagination || {};
        const keyword = payload.keyword || '';

        // 仅在用户主动从「待办任务」查看时关闭任务列表弹窗；历史恢复时不重复关闭
        if (addToHistory) {
            const tasksModalEl = document.getElementById('tasksModal');
            if (tasksModalEl) {
                const tasksModal = bootstrap.Modal.getInstance(tasksModalEl);
                if (tasksModal) tasksModal.hide();
            }
        }

        // 进入后台搜索结果查看模式
        taskResultContext = {
            taskId: taskId,
            keyword: keyword,
            pageSize: pg.pageSize || pageSize
        };
        currentViewType = 'task';

        // 渲染到主文件列表（复用搜索结果渲染：勾选、详情、打开所在目录）
        const fileList = document.getElementById('fileList');
        fileList.innerHTML = '';
        fileItemsData.clear();
        itemIdCounter = 0;
        currentFileListData = items;

        if (items.length === 0) {
            fileList.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-5">后台搜索未找到匹配结果</td></tr>';
        } else {
            addSearchResultsToTable(items, keyword);
        }

        // 更新全局分页状态并渲染任务结果分页控件
        pagination = {
            page: pg.page || 1,
            pageSize: pg.pageSize || pageSize,
            total: pg.total || 0,
            totalPages: pg.totalPages || 1,
            hasNext: !!pg.hasNext,
            hasPrev: !!pg.hasPrev
        };
        renderTaskResultPagination(taskId);

        updateSelectedItems();
        updateButtonStates(currentPath);
        refreshAddressBar(true);
        updateSearchStatus('done', `后台搜索结果 "${keyword}"：共 ${pg.total || 0} 个项目${payload.truncated ? '（已达结果上限，已截断）' : ''}`);

        // 历史栈联动：首次进入追加条目；翻页时仅更新当前条目页码
        if (addToHistory) {
            pushHistoryEntry({
                type: 'taskResults',
                taskId: taskId,
                keyword: keyword,
                page: pg.page || page,
                pageSize: pg.pageSize || pageSize
            }, { skipSnapshot: true }); // 函数开头已快照
            updateNavigationButtons();
        } else if (updateCurrentPage && navigationHistory[historyIndex] && navigationHistory[historyIndex].type === 'taskResults') {
            // 翻页时同步更新历史条目中的页码，方便前后退恢复到对应页
            navigationHistory[historyIndex].page = pg.page || page;
        }

        // 历史回退恢复：还原勾选与滚动位置（覆盖默认的回到顶部）
        if (!consumePendingViewStateRestore()) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    } catch (error) {
        console.error('查看后台搜索结果失败:', error);
        showToast('查看搜索结果失败: ' + error.message, 'error');
        // 加载失败时丢弃挂起的恢复状态，避免污染下一个视图
        pendingViewStateRestore = null;
    }
}

/**
 * 渲染后台搜索结果的分页控件
 */
function renderTaskResultPagination(taskId) {
    const paginationContainer = document.getElementById('paginationContainer');
    if (!paginationContainer) return;

    if (pagination.totalPages <= 1) {
        paginationContainer.innerHTML = pagination.total > 0
            ? `<div class="text-muted small">共 ${pagination.total} 项</div>`
            : '';
        return;
    }

    let html = '<div class="d-flex justify-content-between align-items-center">';
    html += '<div class="text-muted small">后台搜索结果</div>';
    html += '<nav><ul class="pagination pagination-sm mb-0">';

    // 上一页
    html += `<li class="page-item ${!pagination.hasPrev ? 'disabled' : ''}">
        <a class="page-link" href="#" data-page="${pagination.page - 1}" ${!pagination.hasPrev ? 'tabindex="-1"' : ''}>
            <i class="bi bi-chevron-left"></i>
        </a>
    </li>`;

    // 页码（最多显示5个）
    let startPage = Math.max(1, pagination.page - 2);
    let endPage = Math.min(pagination.totalPages, startPage + 4);
    if (endPage - startPage < 4) {
        startPage = Math.max(1, endPage - 4);
    }

    if (startPage > 1) {
        html += `<li class="page-item"><a class="page-link" href="#" data-page="1">1</a></li>`;
        if (startPage > 2) {
            html += `<li class="page-item disabled"><span class="page-link">...</span></li>`;
        }
    }

    for (let i = startPage; i <= endPage; i++) {
        html += `<li class="page-item ${i === pagination.page ? 'active' : ''}">
            <a class="page-link" href="#" data-page="${i}">${i}</a>
        </li>`;
    }

    if (endPage < pagination.totalPages) {
        if (endPage < pagination.totalPages - 1) {
            html += `<li class="page-item disabled"><span class="page-link">...</span></li>`;
        }
        html += `<li class="page-item"><a class="page-link" href="#" data-page="${pagination.totalPages}">${pagination.totalPages}</a></li>`;
    }

    // 下一页
    html += `<li class="page-item ${!pagination.hasNext ? 'disabled' : ''}">
        <a class="page-link" href="#" data-page="${pagination.page + 1}" ${!pagination.hasNext ? 'tabindex="-1"' : ''}>
            <i class="bi bi-chevron-right"></i>
        </a>
    </li>`;

    html += '</ul></nav>';
    html += `<div class="text-muted small">第 ${pagination.page} / ${pagination.totalPages} 页，共 ${pagination.total} 项</div>`;
    html += '</div>';

    paginationContainer.innerHTML = html;

    // 绑定分页点击事件
    paginationContainer.querySelectorAll('.page-link[data-page]').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            if (link.closest('.page-item').classList.contains('disabled')) return;
            const page = parseInt(link.dataset.page, 10);
            if (page && page !== pagination.page) {
                // 翻页不追加历史条目，仅更新当前条目页码
                viewSearchTaskResults(taskId, page, { addToHistory: false, updateCurrentPage: true });
            }
        });
    });
}

// 页面卸载时清理所有连接和定时器
window.addEventListener('beforeunload', () => {
    connectionManager.closeAll();
});

// 标签页切换时清理（如果离开此页面）
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        if (currentEventSource) {
            currentEventSource.close();
            currentEventSource = null;
        }
    }
});

/**
 * 更新搜索状态提示（侧边栏 + 底部状态栏保持完全一致）
 *
 * 【重要】只更新状态元素自身的内容与样式，绝不替换父容器的 innerHTML，
 * 否则会销毁 #searchStatusText 节点本身，导致后续 done/timeout/error 提示无法更新，
 * 从而出现“侧边栏停留在正在搜索、底部却显示超时”等自相矛盾的现象。
 *
 * @param {'searching'|'done'|'warning'|'error'|'idle'} state
 * @param {string} message
 */
function updateSearchStatus(state, message = '') {
    const clearBtn = document.getElementById('clearSearchBtn');
    const sidebarContainer = document.getElementById('searchStatusContainer');
    const sidebarAlert = document.getElementById('searchStatusText');       // 侧边栏 alert 块（自身即状态节点）
    const bottomContainer = document.getElementById('searchStatus');        // 底部状态栏容器
    const bottomText = document.getElementById('searchBottomStatusText');   // 底部状态文本

    const config = {
        searching: { alert: 'alert alert-info py-2 mb-2 small', icon: 'bi-search', bottom: 'small text-primary' },
        done: { alert: 'alert alert-success py-2 mb-2 small', icon: 'bi-check-circle-fill', bottom: 'small text-success' },
        warning: { alert: 'alert alert-warning py-2 mb-2 small', icon: 'bi-exclamation-triangle-fill', bottom: 'small text-warning' },
        error: { alert: 'alert alert-danger py-2 mb-2 small', icon: 'bi-x-circle-fill', bottom: 'small text-danger' },
        idle: { alert: 'alert alert-info py-2 mb-2 small', icon: 'bi-info-circle', bottom: 'small text-muted' }
    };
    const cfg = config[state] || config.idle;

    // 清理上一次 done 状态的延迟隐藏定时器，避免其误隐藏新的状态提示
    if (updateSearchStatus._hideTimer) {
        clearTimeout(updateSearchStatus._hideTimer);
        updateSearchStatus._hideTimer = null;
    }

    if (state === 'idle') {
        if (clearBtn) clearBtn.style.display = 'none';
        if (sidebarContainer) sidebarContainer.style.display = 'none';
        if (sidebarAlert) {
            sidebarAlert.className = cfg.alert;
            sidebarAlert.innerHTML = '<i class="bi bi-info-circle me-1"></i><span>搜索中...</span>';
        }
        if (bottomContainer) bottomContainer.className = cfg.bottom;
        if (bottomText) bottomText.textContent = '';
        return;
    }

    if (clearBtn) clearBtn.style.display = 'block';
    if (sidebarContainer) sidebarContainer.style.display = 'block';

    // 更新侧边栏提示（修改节点自身，而不是父容器）
    if (sidebarAlert) {
        sidebarAlert.className = cfg.alert;
        sidebarAlert.innerHTML = '<i class="bi ' + cfg.icon + ' me-1"></i><span>' + escapeHtml(message) + '</span>';
    }

    // 同步更新底部状态栏
    if (bottomContainer) bottomContainer.className = cfg.bottom;
    if (bottomText) bottomText.textContent = message;

    // done 状态：8 秒后自动收起侧边栏提示（底部摘要保留，便于随时回看）
    if (state === 'done' && sidebarContainer) {
        updateSearchStatus._hideTimer = setTimeout(() => {
            if (sidebarContainer) sidebarContainer.style.display = 'none';
        }, 8000);
    }
}

function addSearchResultsToTable(results, keyword) {
    // 【企业级优化】1：使用DocumentFragment批量插入DOM，减少reflow
    const fileList = document.getElementById('fileList');
    const fragment = document.createDocumentFragment();

    results.forEach(item => {
        const itemId = itemIdCounter++;
        fileItemsData.set(itemId, {
            name: item.name,
            path: item.path,
            type: item.type,
            parentPath: item.parentPath || 'root'
        });

        const row = document.createElement('tr');
        row.className = 'search-result-row';
        row.dataset.itemId = itemId;

        const iconClass = item.type === 'directory' ? 'bi-folder-fill text-warning' : getFileIcon(item.name);
        // 【企业级优化】2：预检是否需要高亮，避免冗余处理
        const nameHighlighted = highlightKeyword(item.name, keyword);
        const pathHighlighted = highlightKeyword(item.path, keyword);

        row.innerHTML = `
            <td><input type="checkbox" data-item-id="${itemId}" data-type="${item.type}"></td>
            <td class="${item.type === 'directory' ? 'clickable-directory' : ''}" data-item-id="${itemId}" ${item.type === 'directory' ? 'data-is-directory="true"' : ''}>
                <i class="bi ${iconClass}"></i>
                <div class="d-inline-block ms-2">
                    <div>${nameHighlighted}</div>
                    <small class="text-muted" style="font-size: 0.7rem;">${pathHighlighted}</small>
                </div>
            </td>
            <td>${item.type === 'directory' ? '-' : formatFileSize(item.size)}</td>
            <td>${formatDateTime(item.mtime)}</td>
            <td class="action-buttons">
                <div class="btn-group btn-group-sm">
                    <button class="btn btn-outline-info" data-action="details" data-item-id="${itemId}"><i class="bi bi-info-circle"></i></button>
                    <button class="btn btn-outline-secondary" data-action="open-parent" data-item-id="${itemId}"><i class="bi bi-folder2-open"></i></button>
                </div>
            </td>
        `;
        // 【企业级优化】3：添加到fragment而不是直接添加到DOM
        fragment.appendChild(row);
    });

    // 【企业级优化】4：一次性批量插入所有DOM（只触发一次reflow）
    fileList.appendChild(fragment);

    // 【企业级优化】5：使用事件委托而不是逐个绑定
    // 检查是否已经绑定了委托事件
    if (!fileList._delegationBound) {
        // 复选框事件
        fileList.addEventListener('change', (e) => {
            if (e.target.tagName === 'INPUT' && e.target.type === 'checkbox') {
                updateSelectedItems();
            }
        });

        // 目录单元格点击
        fileList.addEventListener('click', (e) => {
            const directoryCell = e.target.closest('td[data-is-directory="true"]');
            if (directoryCell && !e.target.closest('input[type="checkbox"]')) {
                const itemId = parseInt(directoryCell.getAttribute('data-item-id'));
                const item = fileItemsData.get(itemId);
                if (item) openDirectory(item.path);
            }

            // 操作按钮点击
            const actionBtn = e.target.closest('button[data-action]');
            if (actionBtn) {
                const action = actionBtn.getAttribute('data-action');
                const itemId = parseInt(actionBtn.getAttribute('data-item-id'));
                const item = fileItemsData.get(itemId);
                if (!item) return;

                if (action === 'details') {
                    showFileDetails(item.path);
                } else if (action === 'open-parent') {
                    openDirectory(item.parentPath);
                }
            }
        });

        fileList._delegationBound = true;
    }

    updateSelectedItems();
}

/**
 * Directory Tree Functions
 */
function loadFileTree() {
    const fileTree = document.getElementById('fileTree');
    if (!fileTree) return;

    // Show loading spinner
    fileTree.innerHTML = '<div class="text-center py-2"><div class="spinner-border spinner-border-sm text-primary"></div></div>';

    fetch('/files/tree', { credentials: 'include' })
        .then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        })
        .then(data => {
            if (!Array.isArray(data) || data.length === 0) {
                fileTree.innerHTML = '<div class="text-muted text-center py-2 small">暂无可映射目录</div>';
                return;
            }

            let html = '';
            data.forEach(root => {
                html += renderTreeItem(root, 0);
            });
            fileTree.innerHTML = html;
        })
        .catch(error => {
            console.error('Failed to load file tree:', error);
            fileTree.innerHTML = '<div class="text-danger text-center py-2 small">加载失败</div>';
        });
}

function renderTreeItem(item, level) {
    if (item.type !== 'directory') return '';

    const hasChildren = item.children && item.children.length > 0;
    const targetId = `tree-child-${Math.random().toString(36).substr(2, 9)}`;
    const paddingLeft = level * 15;

    // Determine icon and color
    const icon = item.icon || '<i class="bi bi-folder-fill text-warning"></i>';
    const color = item.color || '#ffc107';
    const isEmoji = !icon.includes('<i ');

    // 使用encodeURIComponent不是直接嵌入onclick中，这样中文会丢失
    const itemId = Math.random().toString(36).substr(2, 9);
    const displayName = item.displayName || item.name;

    let html = `
        <div class="tree-node ${item.path === currentPath ? 'active-node' : ''}" 
             data-path="${item.path}" 
             data-tree-id="${itemId}"
             style="padding-left: ${paddingLeft}px">
            ${hasChildren ? `
                <span class="toggle-icon" data-target="${targetId}" onclick="toggleTree(event, '${targetId}')">
                    <i class="bi bi-chevron-right"></i>
                </span>
            ` : '<span class="toggle-icon-placeholder"></span>'}
            <span class="tree-icon me-1" ${isEmoji ? 'style="font-style: normal;"' : ''}>
                ${isEmoji ? `<span class="emoji-icon">${icon}</span>` : icon}
            </span>
            <span class="tree-label" ${item.isRoot ? `style="font-weight: 600; color: ${color};"` : ''}>${escapeHtml(displayName)}</span>
        </div>
    `;

    if (hasChildren) {
        html += `<ul id="${targetId}" class="tree-children" style="display: none;">`;
        item.children.forEach(child => {
            html += renderTreeItem(child, level + 1);
        });
        html += '</ul>';
    }

    // 添加点击事件监听器，而不是直接使用onclick
    setTimeout(() => {
        const node = document.querySelector(`[data-tree-id="${itemId}"]`);
        if (node) {
            node.addEventListener('click', (e) => {
                if (e.target.closest('.toggle-icon')) return;
                openDirectory(item.path);
            });
        }
    }, 0);

    return html;
}

function toggleTree(event, targetId) {
    event.stopPropagation();
    const target = document.getElementById(targetId);
    const icon = event.currentTarget.querySelector('i');

    if (target.style.display === 'none') {
        target.style.display = 'block';
        icon.className = 'bi bi-chevron-down';
    } else {
        target.style.display = 'none';
        icon.className = 'bi bi-chevron-right';
    }
}

function expandTreeNode(targetPath) {
    if (!targetPath) return;

    // 递归查找并展开父节点
    const treeNodes = document.querySelectorAll('.tree-node');
    let targetNode = null;

    for (const node of treeNodes) {
        if (node.getAttribute('data-path') === targetPath) {
            targetNode = node;
            break;
        }
    }

    if (targetNode) {
        // 先移除所有活跃状态
        treeNodes.forEach(n => n.classList.remove('active-node'));
        // 设置当前节点活跃
        targetNode.classList.add('active-node');
        selectedTreeNode = targetPath;

        // 向上展开所有父级 ul
        let parent = targetNode.parentElement;
        while (parent && parent.id !== 'fileTree') {
            if (parent.tagName === 'UL') {
                parent.style.display = 'block';
                // 更新对应的切换图标
                const toggleIcon = document.querySelector(`[data-target="${parent.id}"]`);
                if (toggleIcon) {
                    const icon = toggleIcon.querySelector('i');
                    if (icon) icon.className = 'bi bi-chevron-down';
                }
            }
            parent = parent.parentElement;
        }

        // 滚动到该节点
        targetNode.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
}

/**
 * Modal Operations
 */
function showNewFolderModal() {
    if (!userPermissions) {
        showToast('权限未加载，请刷新页面', 'error');
        return;
    }

    // 【权限验证增强】检查当前路径是否有创建文件夹权限
    const currentServerPath = mapClientPathToServerPath(currentPath);
    const canCreateInCurrentPath = userPermissions.role === 'admin' || 
        (userPermissions.canCreateFolder && userPermissions.createFolderPaths && 
            userPermissions.createFolderPaths.some(p => currentServerPath.startsWith(p)));

    if (!canCreateInCurrentPath) {
        showToast('您在当前目录没有创建文件夹的权限', 'error');
        return;
    }

    const displayPath = currentPath === 'root' ? '根目录' : currentPath;
    const locationInput = document.getElementById('folderLocationInput');
    const nameInput = document.getElementById('folderNameInput');

    if (locationInput) locationInput.value = displayPath;
    if (nameInput) nameInput.value = '';

    const modal = new bootstrap.Modal(document.getElementById('newFolderModal'));
    modal.show();
}

function createFolder() {
    const folderNameInput = document.getElementById('folderNameInput');
    const folderName = folderNameInput ? folderNameInput.value.trim() : '';

    if (!folderName) {
        showToast('请输入文件夹名称', 'warning');
        return;
    }

    if (!/^[a-zA-Z0-9\u4e00-\u9fa5_\-\s]+$/.test(folderName)) {
        showToast('文件夹名称格式不正确', 'error');
        return;
    }

    // 添加日志确保路径正确

    fetch('/files/create-folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ folderName, path: currentPath })
    })
        .then(response => {
            return response.json();
        })
        .then(data => {
            if (data.success) {
                showToast('文件夹创建成功', 'success');

                // 移除焦点以避免 aria-hidden 警告
                if (document.activeElement && typeof document.activeElement.blur === 'function') {
                    document.activeElement.blur();
                }

                const modal = bootstrap.Modal.getInstance(document.getElementById('newFolderModal'));
                if (modal) modal.hide();

                // 延迟后刷新
                setTimeout(() => {
                    loadFileList(currentPath);
                    loadFileTree();
                }, 100);
            } else {
                showToast('创建失败: ' + data.message, 'error');
            }
        })
        .catch(error => {
            console.error('[创建文件夹] 错误:', error);
            showToast('创建文件夹失败', 'error');
        });
}

function showRenameDialog(filePath, currentName) {
    if (!userPermissions) {
        showToast('权限未加载，请刷新页面', 'error');
        return;
    }

    // 【权限验证增强】检查当前项目是否有重命名权限（检查路径权限）
    const itemServerPath = filePath; // filePath 已经是服务器路径
    const canRenameItem = userPermissions.role === 'admin' || 
        (userPermissions.canRename && userPermissions.renamePaths && 
            userPermissions.renamePaths.some(p => itemServerPath.startsWith(p)));

    if (!canRenameItem) {
        showToast('您没有重命名此项目的权限', 'error');
        return;
    }

    const originalInput = document.getElementById('originalName');
    const nameInput = document.getElementById('newNameInput');
    const renameModal = document.getElementById('renameModal');

    if (originalInput) originalInput.value = currentName;
    if (nameInput) {
        nameInput.value = currentName;
        nameInput.classList.remove('is-invalid');
    }

    if (renameModal) {
        renameModal.setAttribute('data-file-path', filePath);
        const modal = new bootstrap.Modal(renameModal);
        modal.show();

        setTimeout(() => {
            nameInput.focus();
            nameInput.select();
        }, 200);
    }
}

function executeRename(filePath, newName) {
    const originalName = document.getElementById('originalName').value;
    if (newName === originalName) {
        showToast('新名称与原名称相同', 'warning');
        return;
    }

    showProgressOverlay('正在重命名...');

    fetch('/files/rename', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ path: filePath, newName: newName })
    })
        .then(response => response.json())
        .then(data => {
            hideProgressOverlay();
            if (data.success) {
                showToast('重命名成功', 'success');

                // 移除焦点以避免 aria-hidden 警告
                if (document.activeElement && typeof document.activeElement.blur === 'function') {
                    document.activeElement.blur();
                }

                const modal = bootstrap.Modal.getInstance(document.getElementById('renameModal'));
                if (modal) modal.hide();


                loadFileList(currentPath);
                if (filePath.endsWith('/')) loadFileTree();
            } else {
                showToast('重命名失败: ' + data.message, 'error');
                document.getElementById('newNameInput').classList.add('is-invalid');
            }
        })
        .catch(error => {
            hideProgressOverlay();
            console.error('Rename failed:', error);
            showToast('重命名失败', 'error');
        });
}

function deleteItem(filePath, itemName, itemType) {
    showDeleteConfirmModal(filePath, itemName, itemType);
}

function showDeleteConfirmModal(filePath, itemName, itemType) {
    if (!userPermissions) {
        showToast('权限未加载，请刷新页面', 'error');
        return;
    }

    // 【权限验证增强】检查当前项目是否有删除权限（检查路径权限）
    const itemServerPath = filePath; // filePath 已经是服务器路径
    const canDeleteItem = userPermissions.role === 'admin' || 
        (userPermissions.canDelete && userPermissions.deletePaths && 
            userPermissions.deletePaths.some(p => itemServerPath.startsWith(p)));

    if (!canDeleteItem) {
        showToast('您没有删除此项目的权限', 'error');
        return;
    }

    const modalId = 'deleteConfirmModal';
    let modalElement = document.getElementById(modalId);

    if (!modalElement) {
        modalElement = document.createElement('div');
        modalElement.id = modalId;
        modalElement.className = 'modal fade';
        document.body.appendChild(modalElement);
    }

    modalElement.innerHTML = `
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header bg-danger text-white">
                    <h5 class="modal-title"><i class="bi bi-exclamation-triangle me-2"></i>确认删除</h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <p>确定要删除${itemType === 'directory' ? '目录' : '文件'} "<strong>${itemName}</strong>" 吗？</p>
                    <p class="text-danger small"><i class="bi bi-info-circle me-1"></i>此操作不可恢复！</p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">取消</button>
                    <button type="button" class="btn btn-danger" onclick="executeDelete('${filePath.replace(/'/g, "\\'")}', '${itemName.replace(/'/g, "\\'")}', '${itemType}')">
                        <i class="bi bi-trash3 me-1"></i>确认删除
                    </button>
                </div>
            </div>
        </div>
    `;

    const modal = new bootstrap.Modal(modalElement);
    modal.show();
}

function executeDelete(filePath, itemName, itemType) {
    // 移除焦点以避免 aria-hidden 警告
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
    }

    const modal = bootstrap.Modal.getInstance(document.getElementById('deleteConfirmModal'));
    if (modal) modal.hide();

    showProgressOverlay('正在删除...');

    // 构造客户端路径（与批量删除保持一致）
    const clientPath = currentPath === 'root' ? itemName : `${currentPath}/${itemName}`;
    
    // 发送客户端路径给后端，让后端统一处理路径映射
    console.log('[DEBUG executeDelete] 发送删除请求:', { clientPath, itemName, itemType, filePath });

    fetch('/files/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
            items: [{ 
                name: itemName, 
                path: clientPath,  // 客户端路径，后端会转换
                type: itemType
                // 不再发送 fullPath，让后端统一使用 path 进行路径映射
            }],
            path: currentPath
        })
    })
        .then(response => response.json())
        .then(data => {
            hideProgressOverlay();
            if (data.success) {
                showToast(`${itemName} 已成功删除`, 'success');


                loadFileList(currentPath);
                if (itemType === 'directory') loadFileTree();
            } else {
                showToast('删除失败: ' + data.message, 'error');
            }
        })
        .catch(error => {
            hideProgressOverlay();
            console.error('Delete failed:', error);
            showToast('删除过程中出错', 'error');
        });
}

/**
 * 显示批量删除确认对话框
 */
function showDeleteConfirmationDialog() {
    // 检查是否有选中的项目
    if (!selectedItems || selectedItems.length === 0) {
        showToast('请先选择要删除的项目', 'warning');
        return;
    }

    if (!userPermissions) {
        showToast('权限未加载，请刷新页面', 'error');
        return;
    }

    // 【权限验证增强】检查每个选中项目是否有删除权限
    const itemsWithoutPermission = [];
    selectedItems.forEach(item => {
        const itemServerPath = item.serverPath || item.path;
        const hasPermission = userPermissions.role === 'admin' || 
            (userPermissions.canDelete && userPermissions.deletePaths && 
                userPermissions.deletePaths.some(p => itemServerPath.startsWith(p)));
        if (!hasPermission) {
            itemsWithoutPermission.push(item.name);
        }
    });

    if (itemsWithoutPermission.length > 0) {
        showToast(`您没有删除以下项目的权限: ${itemsWithoutPermission.slice(0, 3).join(', ')}`, 'error');
        return;
    }

    const modalId = 'batchDeleteConfirmModal';
    let modalElement = document.getElementById(modalId);

    if (!modalElement) {
        modalElement = document.createElement('div');
        modalElement.id = modalId;
        modalElement.className = 'modal fade';
        modalElement.setAttribute('aria-labelledby', 'batchDeleteConfirmModalLabel');
        modalElement.setAttribute('aria-hidden', 'true');
        document.body.appendChild(modalElement);
    }

    // 构建要删除的项目列表
    const itemsListHtml = selectedItems.slice(0, 10).map(item => `
        <div class="d-flex align-items-center py-1">
            <i class="bi ${item.type === 'directory' ? 'bi-folder-fill text-warning' : 'bi-file-earmark text-info'} me-2"></i>
            <span class="text-break">${item.name}</span>
        </div>
    `).join('');

    const moreItemsText = selectedItems.length > 10 ? `<div class="text-muted small mt-1">... 还有 ${selectedItems.length - 10} 个项目</div>` : '';

    modalElement.innerHTML = `
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header bg-danger text-white">
                    <h5 class="modal-title" id="batchDeleteConfirmModalLabel">
                        <i class="bi bi-exclamation-triangle-fill me-2"></i>批量删除确认
                    </h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="关闭"></button>
                </div>
                <div class="modal-body">
                    <p class="fs-5">确定要删除选中的 <strong>${selectedItems.length}</strong> 个项目吗？</p>
                    <div class="bg-light rounded p-3 mb-3" style="max-height: 200px; overflow-y: auto;">
                        ${itemsListHtml}
                        ${moreItemsText}
                    </div>
                    <p class="text-danger mb-0">
                        <i class="bi bi-info-circle-fill me-1"></i>
                        <strong>此操作不可恢复！删除后数据将永久丢失。</strong>
                    </p>
                    <div class="mt-3 pt-3 border-top">
                        <div class="form-check">
                            <input type="checkbox" class="form-check-input" id="confirmDeleteCheckbox"
                                   onchange="toggleDeleteConfirmButton(this)">
                            <label class="form-check-label text-danger" for="confirmDeleteCheckbox">
                                <strong>我已了解此操作的后果，确认要删除这些项目</strong>
                            </label>
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                        <i class="bi bi-x-lg me-1"></i>取消
                    </button>
                    <button type="button" class="btn btn-danger" id="confirmDeleteBtn" disabled
                            onclick="executeBatchDelete()">
                        <i class="bi bi-trash3-fill me-1"></i>确认删除
                    </button>
                </div>
            </div>
        </div>
    `;

    const modal = new bootstrap.Modal(modalElement);
    modal.show();
}

/**
 * 切换删除确认按钮状态
 */
function toggleDeleteConfirmButton(checkbox) {
    const confirmBtn = document.getElementById('confirmDeleteBtn');
    if (confirmBtn) {
        confirmBtn.disabled = !checkbox.checked;
    }
}

/**
 * 执行批量删除
 */
function executeBatchDelete() {
    // 移除焦点以避免 aria-hidden 警告
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
    }

    // 关闭确认对话框
    const confirmModal = bootstrap.Modal.getInstance(document.getElementById('batchDeleteConfirmModal'));
    if (confirmModal) confirmModal.hide();

    showProgressOverlay('正在批量删除...');

    // 准备要删除的项目数据（传递客户端路径给后端）
    const itemsToDelete = selectedItems.map(item => ({
        name: item.name,
        type: item.type,
        path: item.path,  // 客户端路径，后端会转换
        size: item.size,
        fullPath: item.serverPath || item.path  // 服务器路径，用于后端权限验证
    }));

    // 发送删除请求
    fetch('/files/delete-items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
            items: itemsToDelete,
            path: currentPath
        })
    })
        .then(response => response.json())
        .then(data => {
            hideProgressOverlay();
            if (data.success) {
                const successCount = data.data?.successCount || 0;
                const failedCount = data.data?.failedCount || 0;
                const message = data.message || `批量删除完成`;

                // 根据结果显示不同的提示
                if (failedCount === 0) {
                    showToast(`${successCount} 个项目已成功删除`, 'success');
                } else if (successCount === 0) {
                    showToast(`批量删除失败: ${message}`, 'error');
                } else {
                    showToast(`部分成功: ${successCount} 个删除成功, ${failedCount} 个失败`, 'warning');
                }

                // 清空选中状态
                selectedItems = [];
                updateBatchActions();

                // 刷新文件列表和目录树
                loadFileList(currentPath);
                loadFileTree();
            } else {
                showToast('批量删除失败: ' + data.message, 'error');
            }
        })
        .catch(error => {
            hideProgressOverlay();
            console.error('Batch delete failed:', error);
            showToast('批量删除过程中出错', 'error');
        });
}

/**
 * Upload Logic
 */
function uploadFilesWithPaths(files, relativePaths) {
    if (!files || files.length === 0) {
        showToast('请选择要上传的文件', 'warning');
        return;
    }

    const formData = new FormData();
    const fileNames = [];
    for (let i = 0; i < files.length; i++) {
        formData.append('files', files[i]);
        fileNames.push(files[i].name);
    }
    formData.append('path', currentPath);
    formData.append('fileNames', JSON.stringify(fileNames));

    // 发送相对路径信息
    if (relativePaths && Array.isArray(relativePaths)) {
        formData.append('relativePaths', JSON.stringify(relativePaths));
    } else {
        formData.append('relativePaths', JSON.stringify(relativePaths || []));
    }

    // 使用增强的批量操作进度模态框（支持最小化）
    showEnhancedBatchOperationProgress('上传文件', files.length);

    const fileInput = document.getElementById('fileInput');

    fetch('/files/upload', {
        method: 'POST',
        credentials: 'include',
        body: formData
    })
        .then(response => response.json())
        .then(data => {
            // 隐藏进度模态框
            if (typeof hideEnhancedBatchOperationProgress === 'function') {
                hideEnhancedBatchOperationProgress();
            }

            const hasErrors = data.data?.hasErrors === true;
            const successCount = data.data?.successCount || 0;
            const errorCount = data.data?.errorCount || 0;
            const errors = data.data?.errors || [];

            if (data.success && !hasErrors && successCount > 0) {
                showToast(`成功上传 ${successCount} 个文件`, 'success');

                const modalElement = document.getElementById('uploadModal');
                if (modalElement) {
                    if (document.activeElement && typeof document.activeElement.blur === 'function') {
                        document.activeElement.blur();
                    }
                    const modal = bootstrap.Modal.getInstance(modalElement);
                    if (modal) modal.hide();
                }

                if (fileInput) fileInput.value = '';
                if (typeof updateSelectedFilesPreview === 'function') {
                    updateSelectedFilesPreview([]);
                }
                if (window.dragFolderUploadManager) {
                    window.dragFolderUploadManager.clearAll();
                }

                setTimeout(() => {
                    // 强制恢复页面滚动状态（修复拖拽上传后滚动条不可用的问题）
                    document.body.classList.remove('modal-open');
                    document.body.style.overflow = '';
                    document.body.style.paddingRight = '';
                    document.querySelectorAll('.modal-backdrop').forEach(b => b.remove());
                    const dragDropOverlay = document.getElementById('dragDropOverlay');
                    if (dragDropOverlay) dragDropOverlay.style.display = 'none';

                    loadFileList(currentPath);
                    loadFileTree();
                }, 100);
            } else if (data.success && hasErrors && successCount > 0) {
                let errorMsg = `部分文件上传失败（成功${successCount}个，失败${errorCount}个）`;
                if (errors && errors.length > 0) {
                    errorMsg += `: ${errors.slice(0, 3).join('; ')}`;
                    if (errors.length > 3) errorMsg += '...';
                }
                showToast(errorMsg, 'warning');
                console.warn('[上传的错误]', errors);

                const modalElement = document.getElementById('uploadModal');
                if (modalElement) {
                    if (document.activeElement && typeof document.activeElement.blur === 'function') {
                        document.activeElement.blur();
                    }
                    const modal = bootstrap.Modal.getInstance(modalElement);
                    if (modal) modal.hide();
                }

                if (fileInput) fileInput.value = '';
                if (typeof updateSelectedFilesPreview === 'function') {
                    updateSelectedFilesPreview([]);
                }
                if (window.dragFolderUploadManager) {
                    window.dragFolderUploadManager.clearAll();
                }

                setTimeout(() => {
                    // 强制恢复页面滚动状态（修复拖拽上传后滚动条不可用的问题）
                    document.body.classList.remove('modal-open');
                    document.body.style.overflow = '';
                    document.body.style.paddingRight = '';
                    document.querySelectorAll('.modal-backdrop').forEach(b => b.remove());
                    const dragDropOverlay = document.getElementById('dragDropOverlay');
                    if (dragDropOverlay) dragDropOverlay.style.display = 'none';

                    loadFileList(currentPath);
                    loadFileTree();
                }, 100);
            } else {
                showToast('上传失败: ' + (data.message || '未知服务器错误'), 'error');
                console.error('[上传错误]', data);
            }
        })
        .catch(error => {
            // 隐藏进度模态框
            if (typeof hideEnhancedBatchOperationProgress === 'function') {
                hideEnhancedBatchOperationProgress();
            }
            console.error('Upload failed:', error);
            showToast('上传过程中出错: ' + error.message, 'error');
        });
}


/**
 * 创建上传进度模态框
 */
function createUploadProgressModal(totalFiles) {
    const modal = document.createElement('div');
    modal.id = 'uploadProgressModal';
    modal.className = 'modal fade';
    modal.setAttribute('data-bs-backdrop', 'static');
    modal.setAttribute('data-bs-keyboard', 'false');
    modal.innerHTML = `
        <div class="modal-dialog modal-sm">
            <div class="modal-content">
                <div class="modal-header bg-primary text-white">
                    <h5 class="modal-title">
                        <i class="bi bi-cloud-upload me-2"></i>上传进度
                    </h5>
                </div>
                <div class="modal-body">
                    <div class="mb-2" id="uploadStatusText">正在上传1/${totalFiles}...</div>
                    <div class="progress" style="height: 24px;">
                        <div id="uploadProgressBar" class="progress-bar progress-bar-striped progress-bar-animated bg-primary" 
                             role="progressbar" style="width: 0%;" aria-valuenow="0" aria-valuemin="0" aria-valuemax="100">
                            0%
                        </div>
                    </div>
                    <div class="text-muted small mt-2" id="uploadSpeedText">计算速度中...</div>
                    <div class="text-muted small" id="uploadTimeText"></div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-outline-secondary btn-sm" onclick="minimizeUploadModal()">
                        <i class="bi bi-dash-lg me-1"></i>最小化
                    </button>
                    <button type="button" class="btn btn-outline-danger btn-sm" onclick="cancelUploadOperation()">
                        <i class="bi bi-x-circle me-1"></i>取消上传
                    </button>
                </div>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    const bsModal = new bootstrap.Modal(modal, {
        backdrop: 'static',
        keyboard: false
    });
    bsModal.show();
    
    // 防止意外关闭modal
    modal.addEventListener('hide.bs.modal', (e) => {
        if (!window.uploadCancelled && !window.uploadClosing) {
            e.preventDefault();
        }
    });
    
    return modal;
}

/**
 * 最小化上传进度模态框
 */
function minimizeUploadModal() {
    const modal = document.getElementById('uploadProgressModal');
    if (modal) {
        const dialog = modal.querySelector('.modal-dialog');
        const isMinimizing = !dialog.classList.contains('minimized');
        
        if (isMinimizing) {
            // 执行最小化操作
            dialog.classList.add('minimized');
            modal.classList.add('upload-minimized');

            const body = modal.querySelector('.modal-body');
            const footer = modal.querySelector('.modal-footer');

            body.style.display = 'none';
            footer.style.display = 'none';
            modal.querySelector('.modal-header h5').innerHTML = '<i class="bi bi-cloud-upload me-2"></i>正在上传...';

            // 隐藏其他所有模态框（除了当前的上传进度模态框）
            document.querySelectorAll('.modal.show').forEach(m => {
                if (m.id !== 'uploadProgressModal') {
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

            // 【关键修复】移除 body 的 modal-open 类和 overflow 样式，允许页面操作
            document.body.classList.remove('modal-open');
            document.body.style.overflow = '';
            document.body.style.paddingRight = '';

            // 为当前模态框添加一个新的遮罩（最小化样式）
            const minimizedBackdrop = document.createElement('div');
            minimizedBackdrop.className = 'modal-backdrop fade show minimized';
            minimizedBackdrop.id = 'uploadMinimizedBackdrop';
            minimizedBackdrop.style.backgroundColor = 'transparent';
            minimizedBackdrop.style.position = 'fixed';
            minimizedBackdrop.style.bottom = '10px';
            minimizedBackdrop.style.right = '10px';
            minimizedBackdrop.style.width = 'auto';
            minimizedBackdrop.style.height = 'auto';
            document.body.appendChild(minimizedBackdrop);

            // 浮动显示最小化的上传进度条
            dialog.classList.remove('modal-sm');
            dialog.classList.add('upload-progress-minimized');
            modal.style.position = 'fixed';
            modal.style.bottom = '10px';
            modal.style.right = '10px';
            modal.style.width = 'auto';
            modal.style.zIndex = '1060';

            // 为最小化模态框添加点击事件，可以通过点击标题恢复正常化
            const header = modal.querySelector('.modal-header');
            if (header && !header.dataset.minimizeListenerAdded) {
                header.style.cursor = 'pointer';
                header.addEventListener('click', minimizeUploadModal);
                header.dataset.minimizeListenerAdded = 'true';
            }

            // 移除 backdrop 样式（已通过最小化按钮自定义）
            const backdrops = document.querySelectorAll('.modal-backdrop:not([data-hidden-by-minimize])');
            backdrops.forEach(b => {
                if (b.id !== 'uploadMinimizedBackdrop') {
                    b.style.display = 'none';
                }
            });
        } else {
            // 执行最大化操作
            dialog.classList.remove('minimized');
            modal.classList.remove('upload-minimized');

            const body = modal.querySelector('.modal-body');
            const footer = modal.querySelector('.modal-footer');

            body.style.display = 'block';
            footer.style.display = 'block';

            // 恢复样式
            modal.style.position = '';
            modal.style.bottom = '';
            modal.style.right = '';
            modal.style.width = '';
            dialog.classList.add('modal-sm');
            dialog.classList.remove('upload-progress-minimized');

            // 移除最小化背景
            const minimizedBackdrop = document.getElementById('uploadMinimizedBackdrop');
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

            // 【关键修复】恢复时重新添加 modal-open 类和 overflow 样式
            document.body.classList.add('modal-open');
            document.body.style.overflow = 'hidden';
        }
    }
}

/**
 * 更新上传进度
 */
function updateUploadProgress(currentFile, totalFiles, fileName = '', uploadedSize = 0, totalSize = 0) {
    const progress = Math.round((currentFile / totalFiles) * 100);
    const progressBar = document.getElementById('uploadProgressBar');
    const statusText = document.getElementById('uploadStatusText');
    
    if (progressBar) {
        progressBar.style.width = progress + '%';
        progressBar.textContent = progress + '%';
    }
    
    if (statusText) {
        statusText.textContent = fileName 
            ? `正在上传: ${fileName} (${currentFile}/${totalFiles})`
            : `正在上传 ${currentFile}/${totalFiles}...`;
    }
}

/**
 * 取消上传操作
 */
window.uploadCancelled = false;
window.uploadClosing = false;
function cancelUploadOperation() {
    if (confirm('确定要取消上传吗?已上传的文件不会取消。')) {
        window.uploadCancelled = true;
        if (window.uploadController) {
            window.uploadController.abort();
        }
        hideUploadProgressModal();
        showToast('上传已取消', 'warning');
    }
}

/**
 * 隐藏上传进度模态框
 */
function hideUploadProgressModal() {
    const modal = document.getElementById('uploadProgressModal');
    if (modal) {
        window.uploadClosing = true;
        const bsModal = bootstrap.Modal.getInstance(modal);
        if (bsModal) {
            bsModal.hide();
        }
        setTimeout(() => {
            if (document.body.contains(modal)) {
                document.body.removeChild(modal);
            }
            const backdrops = document.querySelectorAll('.modal-backdrop');
            backdrops.forEach(b => b.remove());
            document.body.classList.remove('modal-open');
            document.body.style.overflow = '';
            document.body.style.paddingRight = '';
            window.uploadClosing = false;
        }, 300);
    } else {
        const backdrops = document.querySelectorAll('.modal-backdrop');
        if (backdrops.length > 0) {
            backdrops.forEach(b => b.remove());
            document.body.classList.remove('modal-open');
            document.body.style.overflow = '';
        }
    }
    window.uploadCancelled = false;
}

function uploadFiles(filesToUpload = null) {
    let files;

    // 如果有传入的文件列表（来自拖拽上传管理器），则使用传入的文件
    if (filesToUpload && Array.isArray(filesToUpload)) {
        files = filesToUpload;
    } else {
        // 否则使用传统的文件输入元素
        const fileInput = document.getElementById('fileInput');
        files = fileInput ? fileInput.files : [];
    }

    if (files.length === 0) {
        showToast('请选择要上传的文件', 'warning');
        return;
    }

    if (files.length > 2000) {
        showToast(`文件数量过多（${files.length}个），建议分批上传，最多一次2000个文件`, 'warning');
        return;
    }

    // 检查文件总大小
    const totalSize = Array.from(files).reduce((sum, f) => sum + (f.size || 0), 0);
    const MAX_TOTAL_SIZE = 5 * 1024 * 1024 * 1024; // 5GB
    const MAX_SINGLE_FILE_SIZE = 2 * 1024 * 1024 * 1024; // 2GB

    // 检查是否有单个文件超过2GB
    const oversizedFiles = Array.from(files).filter(f => f.size > MAX_SINGLE_FILE_SIZE);
    if (oversizedFiles.length > 0) {
        const fileNames = oversizedFiles.slice(0, 3).map(f => f.name).join(', ');
        const moreText = oversizedFiles.length > 3 ? ` 等${oversizedFiles.length}个文件` : '';
        showToast(`单个文件大小不能超过2GB。以下文件过大: ${fileNames}${moreText}`, 'error');
        return;
    }

    // 检查总大小是否超过5GB
    if (totalSize > MAX_TOTAL_SIZE) {
        const sizeText = formatFileSize(totalSize);
        showToast(`上传总大小过大（${sizeText}），建议分批上传，单次最多5GB`, 'error');
        return;
    }

    const formData = new FormData();
    const fileNames = [];
    const relativePaths = [];
    
    // 【性能优化】1次遍历，最小化DOM访问
    for (let i = 0; i < files.length; i++) {
        formData.append('files', files[i]);
        fileNames.push(files[i].name);
        // 【性能优化】使用webkitRelativePath即时转换，不需要额外判断
        relativePaths.push(files[i].webkitRelativePath || null);
    }
    
    // 【性能优化】使用批量序列化，一次JSON.stringify
    formData.append('path', currentPath);
    formData.append('fileNames', JSON.stringify(fileNames));
    formData.append('relativePaths', JSON.stringify(relativePaths));

    // 【性能优化】不应对下深入被良好地缓存的formData，需一次DOM查询

    // 获取fileInput元素，用于重置和清理
    const fileInput = document.getElementById('fileInput');

    // 使用增强的批量操作进度模态框（支持最小化）
    showEnhancedBatchOperationProgress('上传文件', files.length);

    // 【性能优化】计算timeout，基于文件大小而不是数量
    const uploadTimeoutMs = Math.max(30000, (totalSize / (1024 * 1024)) * 10000);

    // 【性能优化【1次性创建上AbortController和timeout
    window.uploadController = new AbortController();
    const uploadTimeout = setTimeout(() => window.uploadController.abort(), uploadTimeoutMs);
    const startTime = Date.now();

    fetch('/files/upload', {
        method: 'POST',
        credentials: 'include',
        body: formData,
        signal: window.uploadController.signal
    })
            .then(response => {
                clearTimeout(uploadTimeout);
                return response.json();
            })
            .then(data => {
                // 隐藏进度模态框
                if (typeof hideEnhancedBatchOperationProgress === 'function') {
                    hideEnhancedBatchOperationProgress();
                }

                // 检查是否有错误（hasErrors标记或不是successCount超过0）
                const hasErrors = data.data?.hasErrors === true;
                const successCount = data.data?.successCount || 0;
                const errorCount = data.data?.errorCount || 0;
                const errors = data.data?.errors || [];

                if (data.success && !hasErrors && successCount > 0) {
                    // 上传完全成功
                    showToast(`成功上传 ${successCount} 个文件`, 'success');

                    // 只有成功后才关闭上传对话框
                    const modalElement = document.getElementById('uploadModal');
                    if (modalElement) {
                        // 先去除焦点，然后关闭modal以避免 aria-hidden 警告
                        if (document.activeElement && typeof document.activeElement.blur === 'function') {
                            document.activeElement.blur();
                        }
                        const modal = bootstrap.Modal.getInstance(modalElement);
                        if (modal) modal.hide();
                    }

                    // 重置上传表单和预览
                    if (fileInput) fileInput.value = '';
                    if (typeof updateSelectedFilesPreview === 'function') {
                        updateSelectedFilesPreview([]);
                    }
                    // 如果存在拖拽上传管理器，也清空其中的文件
                    if (window.dragFolderUploadManager) {
                        window.dragFolderUploadManager.clearAll();
                    }

                    // 延迟100ms确保模态框完全关闭，然后刷新列表
                    setTimeout(() => {
                        // 强制恢复页面滚动状态（修复拖拽上传后滚动条不可用的问题）
                        document.body.classList.remove('modal-open');
                        document.body.style.overflow = '';
                        document.body.style.paddingRight = '';
                        document.querySelectorAll('.modal-backdrop').forEach(b => b.remove());
                        const dragDropOverlay = document.getElementById('dragDropOverlay');
                        if (dragDropOverlay) dragDropOverlay.style.display = 'none';

                        loadFileList(currentPath);
                        loadFileTree();
                    }, 100);
                } else if (data.success && hasErrors && successCount > 0) {
                    // 部分成功部分失败
                    let errorMsg = `部分文件上传失败（成功${successCount}个，失败${errorCount}个）`;
                    if (errors && errors.length > 0) {
                        errorMsg += `: ${errors.slice(0, 3).join('; ')}`;
                        if (errors.length > 3) errorMsg += '...';
                    }
                    showToast(errorMsg, 'warning');
                    console.warn('[上传的错误]', errors);

                    // 部分成功，仍然关闭模态框并刷新
                    const modalElement = document.getElementById('uploadModal');
                    if (modalElement) {
                        if (document.activeElement && typeof document.activeElement.blur === 'function') {
                            document.activeElement.blur();
                        }
                        const modal = bootstrap.Modal.getInstance(modalElement);
                        if (modal) modal.hide();
                    }

                    if (fileInput) fileInput.value = '';
                    if (typeof updateSelectedFilesPreview === 'function') {
                        updateSelectedFilesPreview([]);
                    }
                    // 如果存在拖拽上传管理器，也清空其中的文件
                    if (window.dragFolderUploadManager) {
                        window.dragFolderUploadManager.clearAll();
                    }

                    setTimeout(() => {
                        // 强制恢复页面滚动状态（修复拖拽上传后滚动条不可用的问题）
                        document.body.classList.remove('modal-open');
                        document.body.style.overflow = '';
                        document.body.style.paddingRight = '';
                        document.querySelectorAll('.modal-backdrop').forEach(b => b.remove());
                        const dragDropOverlay = document.getElementById('dragDropOverlay');
                        if (dragDropOverlay) dragDropOverlay.style.display = 'none';

                        loadFileList(currentPath);
                        loadFileTree();
                    }, 100);
                } else {
                    // 上传完全失败
                    showToast('上传失败: ' + (data.message || '未知服务器错误'), 'error');
                    console.error('[上传错误]', data);
                }
            })
            .catch(error => {
                clearTimeout(uploadTimeout);

                // 隐藏进度模态框
                if (typeof hideEnhancedBatchOperationProgress === 'function') {
                    hideEnhancedBatchOperationProgress();
                }

                // 检查是否是超时
                if (error.name === 'AbortError') {
                    console.error('上传超时:', uploadTimeoutMs + 'ms');
                    showToast(`上传超时（${Math.floor(uploadTimeoutMs / 1000)}s），请选择较少文件后重试或检查网络`, 'error');
                } else {
                    console.error('上传失败:', error);
                    showToast('上传过程中出错: ' + error.message, 'error');
                }
            });
}

/**
 * Archive Logic
 */
function showArchiveModalForItem(itemPath, itemName) {
    showArchiveModalWithPath(itemPath);
}

function showArchiveModalWithPath(sourcePath) {
    const sourcePathInput = document.getElementById('archiveSourcePath');
    if (sourcePathInput) sourcePathInput.value = sourcePath;

    fetch('/files/archive-permissions', { credentials: 'include' })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                const targetSelect = document.getElementById('archiveTargetSelect');
                targetSelect.innerHTML = '';

                // 获取所有有权限的 archiveTarget 目录
                const archiveTargets = data.data.archiveTargets || [];

                // 只显示权限目录的子目录（最多1级），不显示权限根目录本身
                if (archiveTargets.length > 0) {
                    loadArchiveTargetSubdirectoriesForAll(targetSelect, archiveTargets, 0);
                } else {
                    console.warn('没有找到任何 archiveTarget 目录');
                }

                const modal = new bootstrap.Modal(document.getElementById('archiveModal'));
                modal.show();
                previewArchiveContent(sourcePath);
            } else {
                showToast('获取归档权限失败: ' + data.message, 'error');
            }
        })
        .catch(error => {
            console.error('获取归档权限错误:', error);
            showToast('获取归档权限失败', 'error');
        });
}

/**
 * 为所有 archiveTarget 根目录加载其第一级子目录（仅1级）
 * @param {HTMLElement} selectElement - 选择框元素
 * @param {Array} targetPaths - archiveTarget 根目录数组
 * @param {number} currentTargetIndex - 当前处理的 archiveTarget 索引
 */
function loadArchiveTargetSubdirectoriesForAll(selectElement, targetPaths, currentTargetIndex) {
    if (currentTargetIndex >= targetPaths.length) {
        return;
    }

    const currentPath = targetPaths[currentTargetIndex];
    
    // 为每个 archiveTarget 加载其第一级子目录
    loadArchiveTargetSubdirectories(selectElement, currentPath, () => {
        // 加载下一个 archiveTarget 根目录
        loadArchiveTargetSubdirectoriesForAll(selectElement, targetPaths, currentTargetIndex + 1);
    });
}

/**
 * 加载指定目录的第一级子目录（仅1级，不递归）
 * @param {HTMLElement} selectElement - 选择框元素
 * @param {string} parentPath - 根目录路径
 * @param {Function} callback - 加载完成回调
 */
function loadArchiveTargetSubdirectories(selectElement, parentPath, callback) {
    if (!parentPath) {
        if (callback) callback();
        return;
    }

    fetch(`/files/list?path=${encodeURIComponent(parentPath)}`, { credentials: 'include' })
        .then(response => response.json())
        .then(data => {
            if (Array.isArray(data)) {
                const directories = data.filter(item => item.type === 'directory');
                let pendingLoads = directories.length;
                
                directories.forEach(dir => {
                    const fullPath = parentPath === 'root' ? dir.name : `${parentPath}/${dir.name}`;
                    const option = document.createElement('option');
                    option.value = fullPath;
                    option.textContent = dir.name;
                    selectElement.appendChild(option);
                    
                    pendingLoads--;
                    if (pendingLoads === 0 && callback) {
                        callback();
                    }
                });
                
                if (directories.length === 0 && callback) {
                    callback();
                }
            } else if (callback) {
                callback();
            }
        })
        .catch(error => {
            console.error(`加载目录失败: ${parentPath}`, error);
            if (callback) callback();
        });
}

function previewArchiveContent(sourcePath) {
    const previewDiv = document.getElementById('archiveContentPreview');
    if (!previewDiv) return;

    previewDiv.innerHTML = '<div class="text-center"><div class="spinner-border spinner-border-sm"></div><small class="d-block mt-1">加载中...</small></div>';

    fetch(`/files/list?path=${encodeURIComponent(sourcePath)}`, { credentials: 'include' })
        .then(response => response.json())
        .then(data => {
            if (Array.isArray(data)) {
                const files = data.filter(item => item.type === 'file');
                const dirs = data.filter(item => item.type === 'directory');
                const totalSize = files.reduce((s, f) => s + f.size, 0);

                previewDiv.innerHTML = `
                    <div class="small mb-2">
                        <span><i class="bi bi-folder me-1"></i>${dirs.length} 目录</span>
                        <span class="ms-2"><i class="bi bi-file-earmark me-1"></i>${files.length} 文件</span>
                        <span class="ms-2"><i class="bi bi-hdd me-1"></i>${formatFileSize(totalSize)}</span>
                    </div>
                    <div class="list-group list-group-flush border rounded" style="max-height: 200px; overflow-y: auto;">
                        ${data.slice(0, 50).map(item => `
                            <div class="list-group-item py-1">
                                <i class="bi ${item.type === 'directory' ? 'bi-folder' : getFileIcon(item.name)} me-2"></i>
                                <small>${item.name}</small>
                            </div>
                        `).join('')}
                        ${data.length > 50 ? '<div class="list-group-item text-center text-muted small">... 以及更多项目</div>' : ''}
                    </div>
                `;
            }
        });
}

async function evaluateArchiveOperation(sourcePath, targetPath) {
    const submitBtn = document.getElementById('archiveSubmit');
    const originalText = submitBtn.innerHTML;

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>评估中...';

    try {
        const response = await fetch('/files/evaluate-archive', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ sourcePath })
        });
        const result = await response.json();

        if (result.success) {
            showEnhancedArchiveDialog(sourcePath, targetPath, result.data);
        } else {
            showToast('评估失败: ' + result.message, 'error');
        }
    } catch (e) {
        showToast('评估过程出错', 'error');
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalText;
    }
}

function showEnhancedArchiveDialog(sourcePath, targetPath, evaluation) {
    const { itemCount, totalSize, isComplex } = evaluation;

    // Using a simpler confirm for now if the HTML is not available
    const msg = `确认将 "${sourcePath}" 归档到 "${targetPath}" 吗？\n共 ${itemCount} 个项目, 大小: ${formatFileSize(totalSize)}。${isComplex ? '\n这是一个大型任务，将在后台处理。' : ''}`;

    if (confirm(msg)) {
        const modal = bootstrap.Modal.getInstance(document.getElementById('archiveModal'));
        if (modal) modal.hide();
        // 创建归档进度模态框
        createArchiveProgressModal(itemCount, totalSize);
        createArchiveTask(sourcePath, targetPath);
    }
}

/**
 * 创建归档进度模态框
 */
function createArchiveProgressModal(totalItems, totalSize) {
    const modal = document.createElement('div');
    modal.id = 'archiveProgressModal';
    modal.className = 'modal fade';
    modal.setAttribute('data-bs-backdrop', 'static');
    modal.setAttribute('data-bs-keyboard', 'false');
    modal.innerHTML = `
        <div class="modal-dialog modal-sm">
            <div class="modal-content">
                <div class="modal-header bg-warning text-dark">
                    <h5 class="modal-title">
                        <i class="bi bi-archive me-2"></i>归档进度
                    </h5>
                </div>
                <div class="modal-body">
                    <div class="mb-2" id="archiveStatusText">正在处理中...</div>
                    <div class="progress" style="height: 24px;">
                        <div id="archiveProgressBar" class="progress-bar progress-bar-striped progress-bar-animated bg-warning" 
                             role="progressbar" style="width: 0%;" aria-valuenow="0" aria-valuemin="0" aria-valuemax="100">
                            0%
                        </div>
                    </div>
                    <div class="text-muted small mt-2" id="archiveSizeText">正在处理: 0 / ${formatFileSize(totalSize)}</div>
                    <div class="text-muted small" id="archiveTimeText"></div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-outline-secondary btn-sm" onclick="minimizeArchiveProgressModal()">
                        <i class="bi bi-dash-lg me-1"></i>最小化
                    </button>
                    <button type="button" class="btn btn-outline-danger btn-sm" onclick="cancelArchiveOperation()">
                        <i class="bi bi-x-circle me-1"></i>取消归档
                    </button>
                </div>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    const bsModal = new bootstrap.Modal(modal, {
        backdrop: 'static',
        keyboard: false
    });
    bsModal.show();
    
    // 防止意外关闭modal
    modal.addEventListener('hide.bs.modal', (e) => {
        if (!window.archiveCancelled && !window.archiveClosing) {
            e.preventDefault();
        }
    });
    
    return modal;
}

/**
 * 最小化归档进度模态框
 */
function minimizeArchiveProgressModal() {
    const modal = document.getElementById('archiveProgressModal');
    if (modal) {
        const dialog = modal.querySelector('.modal-dialog');
        const body = modal.querySelector('.modal-body');
        const footer = modal.querySelector('.modal-footer');

        const isMinimizing = dialog.classList.contains('modal-sm');

        if (isMinimizing) {
            // 执行最小化操作
            dialog.classList.remove('modal-sm');
            body.style.display = 'none';
            footer.style.display = 'none';
            modal.querySelector('.modal-header h5').innerHTML = '<i class="bi bi-archive me-2"></i>正在归档...';

            // 【关键修复】移除 body 的 modal-open 类和 overflow 样式，允许页面操作
            document.body.classList.remove('modal-open');
            document.body.style.overflow = '';
            document.body.style.paddingRight = '';
        } else {
            // 执行最大化操作
            dialog.classList.add('modal-sm');
            body.style.display = 'block';
            footer.style.display = 'block';

            // 【关键修复】恢复时重新添加 modal-open 类和 overflow 样式
            document.body.classList.add('modal-open');
            document.body.style.overflow = 'hidden';
        }
    }
}

/**
 * 更新归档进度
 */
function updateArchiveProgress(processedItems, totalItems, processedSize, totalSize) {
    const progress = totalItems > 0 ? Math.round((processedItems / totalItems) * 100) : 0;
    const progressBar = document.getElementById('archiveProgressBar');
    const statusText = document.getElementById('archiveStatusText');
    const sizeText = document.getElementById('archiveSizeText');
    
    if (progressBar) {
        progressBar.style.width = progress + '%';
        progressBar.textContent = progress + '%';
    }
    
    if (statusText) {
        statusText.textContent = `正在处理: ${processedItems}/${totalItems}`;
    }
    
    if (sizeText && totalSize > 0) {
        sizeText.textContent = `大小: ${formatFileSize(processedSize)} / ${formatFileSize(totalSize)}`;
    }
}

/**
 * 取消归档操作
 */
window.archiveCancelled = false;
window.archiveClosing = false;
function cancelArchiveOperation() {
    if (confirm('确定要取消归档吗？已处理的项目不会取消。')) {
        window.archiveCancelled = true;
        hideArchiveProgressModal();
        showToast('归档已取消', 'warning');
    }
}

/**
 * 隐藏归档进度模态框
 */
function hideArchiveProgressModal() {
    const modal = document.getElementById('archiveProgressModal');
    if (modal) {
        window.archiveClosing = true;
        const bsModal = bootstrap.Modal.getInstance(modal);
        if (bsModal) {
            bsModal.hide();
        }
        setTimeout(() => {
            if (document.body.contains(modal)) {
                document.body.removeChild(modal);
            }
            const backdrops = document.querySelectorAll('.modal-backdrop');
            backdrops.forEach(b => b.remove());
            document.body.classList.remove('modal-open');
            document.body.style.overflow = '';
            document.body.style.paddingRight = '';
            window.archiveClosing = false;
        }, 300);
    } else {
        const backdrops = document.querySelectorAll('.modal-backdrop');
        if (backdrops.length > 0) {
            backdrops.forEach(b => b.remove());
            document.body.classList.remove('modal-open');
            document.body.style.overflow = '';
        }
    }
    window.archiveCancelled = false;
}

/**
 * 创建归档任务
 */
async function createArchiveTask(sourcePath, targetPath) {
    showProgressOverlay('正在创建归档任务...');
    try {
        const response = await fetch('/files/tasks/archive', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ sourcePath, targetPath, priority: 'normal' })
        });
        const data = await response.json();

        hideProgressOverlay();
        if (data.success) {
            const taskId = data.data.taskId;
            showToast('归档任务已创建，正在后台处理...', 'info');
            addToArchiveHistory({ sourcePath, targetPath, status: 'pending', taskId: taskId });

            // 开始轮询任务状态，完成后刷新界面
            monitorArchiveTask(taskId, sourcePath);
        } else {
            showToast('创建任务失败: ' + data.message, 'error');
        }
    } catch (e) {
        hideProgressOverlay();
        showToast('连接服务器失败', 'error');
    }
}

/**
 * 监控归档任务状态，完成后刷新文件列表和目录树
 */
function monitorArchiveTask(taskId, sourcePath) {
    const checkInterval = 2000; // 每2秒检查一次
    const maxAttempts = 150; // 最多检5分钟
    let attempts = 0;

    const checkStatus = () => {
        if (attempts >= maxAttempts) {
            hideArchiveProgressModal();
            return;
        }

        fetch(`/files/tasks/${taskId}`, { credentials: 'include' })
            .then(response => response.json())
            .then(data => {
                if (data.success && data.data) {
                    const task = data.data;

                    if (task.status === 'completed') {
                        // 任务完成，网告进度模态框
                        hideArchiveProgressModal();
                        showToast('归档任务已完成', 'success');
                        loadFileList(currentPath);
                        loadFileTree();

                        // 更新归档历史状态
                        updateArchiveHistoryStatus(taskId, 'completed');
                    } else if (task.status === 'failed') {
                        // 任务失败。隐藏进度模态框
                        hideArchiveProgressModal();
                        showToast('归档任务失败: ' + (task.error || '未知错误'), 'error');
                        updateArchiveHistoryStatus(taskId, 'failed');
                    } else if (task.status === 'processing' || task.status === 'pending') {
                        // 正在处理，更新进度
                        if (task.processedItems !== undefined && task.totalItems !== undefined) {
                            updateArchiveProgress(
                                task.processedItems, 
                                task.totalItems,
                                task.processedSize || 0,
                                task.totalSize || 0
                            );
                        }
                        attempts++;
                        setTimeout(checkStatus, checkInterval);
                    }
                } else {
                    // 任务不存在或查询失败，停止监控
                    console.error('无法查询任务状态');
                    hideArchiveProgressModal();
                }
            })
            .catch(error => {
                console.error('查询任务状态失败:', error);
                attempts++;
                if (attempts < maxAttempts) {
                    setTimeout(checkStatus, checkInterval);
                }
            });
    };

    // 开始第一次检查
    setTimeout(checkStatus, checkInterval);
}

/**
 * 更新归档历史中的任务状态
 */
function updateArchiveHistoryStatus(taskId, status) {
    try {
        // 【性能优化】1次解析，使用findIndex而不是find
        const rawHistory = localStorage.getItem('archiveHistory') || '[]';
        const history = JSON.parse(rawHistory);
        const index = history.findIndex(item => item.taskId === taskId);
        if (index !== -1) {
            history[index].status = status;
            // 【性能优化】直接序列化和保存，不需要额外的变量赋值
            localStorage.setItem('archiveHistory', JSON.stringify(history));
        }
    } catch (e) {
        console.warn('更新归档历史失败,但不影响主流程:', e);
        // 【性能优化】不阻止主流程，继续执行
    }
}

function addToArchiveHistory(operation) {
    let history = JSON.parse(localStorage.getItem('archiveHistory') || '[]');
    history.unshift({ ...operation, timestamp: new Date().toISOString(), id: Date.now() });
    if (history.length > 50) history = history.slice(0, 50);
    localStorage.setItem('archiveHistory', JSON.stringify(history));
}

function showArchiveHistory() {
    // 【性能优化【1次解析，不需要多次localStorage访问
    let history = [];
    try {
        history = JSON.parse(localStorage.getItem('archiveHistory') || '[]');
    } catch (e) {
        console.warn('解析归档历史失败');
    }

    const modalId = 'archiveHistoryModal';
    let modalElement = document.getElementById(modalId);

    if (!modalElement) {
        modalElement = document.createElement('div');
        modalElement.id = modalId;
        modalElement.className = 'modal fade';
        document.body.appendChild(modalElement);
    }

    // 【性能优化】使用简洁的三元表达式，避免重复清流控制
    const getStatusClass = (itemStatus) =>
        itemStatus === 'completed' ? 'bg-success' : (itemStatus === 'failed' ? 'bg-danger' : 'bg-warning');
    const getStatusLabel = (itemStatus) =>
        itemStatus === 'completed' ? '已完成' : (itemStatus === 'failed' ? '失败' : '进行中');

    // 【性能优化】合并整个HTML生成，减少DOM操作
    const historyRows = history.map(item => `
        <tr>
            <td class="ps-3"><small>${new Date(item.timestamp).toLocaleString('zh-CN')}</small></td>
            <td><small title="${item.sourcePath}" style="word-break: break-all;">${item.sourcePath}</small></td>
            <td><small title="${item.targetPath}" style="word-break: break-all;">${item.targetPath}</small></td>
            <td><span class="badge ${getStatusClass(item.status)}">${getStatusLabel(item.status)}</span></td>
        </tr>
    `).join('');

    modalElement.innerHTML = `
        <div class="modal-dialog modal-lg">
            <div class="modal-content border-0 shadow">
                <div class="modal-header bg-primary text-white py-2">
                    <h5 class="modal-title">
                        <i class="bi bi-clock-history me-2"></i>归档历史
                    </h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body p-0">
                    ${history.length === 0 ? `
                        <div class="text-center text-muted py-5">
                            <i class="bi bi-inbox d-block h1 mb-2"></i>
                            <p>暂无归档历史</p>
                        </div>
                    ` : `
                        <div class="table-responsive">
                            <table class="table table-hover mb-0">
                                <thead class="bg-light border-bottom">
                                    <tr>
                                        <th class="ps-3"><small>时间</small></th>
                                        <th><small>源</small></th>
                                        <th><small>目标</small></th>
                                        <th><small>状态</small></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${historyRows}
                                </tbody>
                            </table>
                        </div>
                    `}
                </div>
                <div class="modal-footer border-top bg-light py-2">
                    <small class="text-muted">共 ${history.length} 条记录</small>
                    <button type="button" class="btn btn-sm btn-outline-secondary" id="clearHistoryBtn">清空历史</button>
                    <button type="button" class="btn btn-sm btn-secondary" id="closeHistoryBtn">关闭</button>
                </div>
            </div>
        </div>
    `;

    const bsModal = new bootstrap.Modal(modalElement);
    bsModal.show();

    // 绑定按钮事件
    document.getElementById('clearHistoryBtn').onclick = () => {
        if (document.activeElement && document.activeElement.blur) {
            document.activeElement.blur();
        }
        clearArchiveHistory();
    };

    document.getElementById('closeHistoryBtn').onclick = () => {
        if (document.activeElement && document.activeElement.blur) {
            document.activeElement.blur();
        }
        bsModal.hide();
    };

    // 【可访问性修复】隐藏前移除焦点
    modalElement.addEventListener('hide.bs.modal', () => {
        if (document.activeElement && document.activeElement.blur) {
            document.activeElement.blur();
        }
    });

    // 清理DOM
    modalElement.addEventListener('hidden.bs.modal', () => {
        // 保留模态框元素以便重复使用
    });
}

function clearArchiveHistory() {
    if (!confirm('确定要清空所有归档历史吗？此操作不可恢复。')) return;
    localStorage.removeItem('archiveHistory');
    showToast('归档历史已清空', 'success');
    // 关闭模态框并刷新
    const modalElement = document.getElementById('archiveHistoryModal');
    if (modalElement) {
        // 先移除焦点，避免aria-hidden警告
        if (document.activeElement && document.activeElement.blur) {
            document.activeElement.blur();
        }
        const bsModal = bootstrap.Modal.getInstance(modalElement);
        if (bsModal) bsModal.hide();
    }
    // 重新显示空的归档历史
    setTimeout(() => {
        showArchiveHistory();
    }, 300);
}

/**
 * Task Management
 */
function refreshTasks() {
    const taskList = document.getElementById('taskList');
    const taskCount = document.getElementById('taskCount');

    if (taskList) taskList.innerHTML = '<div class="text-center py-4"><div class="spinner-border text-primary"></div></div>';

    fetch('/files/tasks', { credentials: 'include' })
        .then(response => {
            // 检查是否重定向到登录页面（状态码 200 但返回 HTML）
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

            return response.json();
        })
        .then(data => {
            if (data.success) {
                renderTasks(data.data);
                if (taskCount) {
                    taskCount.textContent = data.data.length;
                    taskCount.style.display = data.data.length > 0 ? 'inline' : 'none';
                }
            } else {
                throw new Error(data.message || '获取任务列表失败');
            }
        })
        .catch(error => {
            console.error('刷新任务列表失败:', error);

            // 如果是会话过期，跳转到登录页面
            if (error.message.includes('会话已过期') || error.message.includes('重新登录')) {
                showToast(error.message, 'warning');
                setTimeout(() => {
                    window.location.href = '/login';
                }, 1500);
            }

            if (taskList) {
                taskList.innerHTML = '<div class="text-center text-muted py-4"><i class="bi bi-exclamation-triangle"></i>加载失败</div>';
            }
        });
}

function renderTasks(tasks) {
    const taskList = document.getElementById('taskList');
    if (!taskList) return;

    if (tasks.length === 0) {
        taskList.innerHTML = '<div class="text-center text-muted py-5"><i class="bi bi-inbox d-block h1"></i>暂无任务</div>';
        return;
    }

    taskList.innerHTML = tasks.map(task => {
        // 获取任务类型描述
        const typeLabel = task.type === 'archive' ? '归档任务' : (task.type === 'search' ? '搜索任务' : '常规任务');

        // 获取任务源路径（从params中提取）
        const sourcePath = task.params?.sourcePath || task.params?.searchPath || task.sourcePath || '未知路径';

        // 搜索任务关键词
        const searchKeyword = task.params?.searchPattern || task.params?.keyword || '';

        // 搜索结果数量（已完成时展示）
        const resultCount = (task.type === 'search' && task.status === 'completed' && task.result) ? (task.result.totalCount || 0) : null;

        // 格式化创建时间
        const createdAt = new Date(task.createdAt).toLocaleString('zh-CN');

        return `
            <div class="card mb-2 shadow-sm border-0 bg-light">
                <div class="card-body p-3">
                    <div class="d-flex justify-content-between align-items-start mb-2">
                        <div class="flex-grow-1">
                            <div class="d-flex align-items-center gap-2">
                                <strong class="small">${typeLabel}</strong>
                                <span class="badge ${getStatusBadgeClass(task.status)}">${getStatusLabel(task.status)}</span>
                                ${resultCount !== null ? `<span class="badge bg-info bg-opacity-75">${resultCount} 个结果</span>` : ''}
                            </div>
                            ${searchKeyword ? `<div class="small mt-1"><i class="bi bi-search me-1"></i>关键词: <strong>${escapeHtml(searchKeyword)}</strong></div>` : ''}
                            <div class="small text-muted mt-1" style="word-break: break-all;">${escapeHtml(sourcePath)}</div>
                            <div class="small text-muted mt-1">${createdAt}</div>
                        </div>
                        <div class="ms-2 d-flex gap-1">
                            ${task.type === 'search' && task.status === 'completed' ? `
                                <button class="btn btn-sm btn-outline-primary py-0 px-2" title="查看搜索结果"
                                    onclick="viewSearchTaskResults('${task.id}')">
                                    <i class="bi bi-search me-1"></i>查看结果
                                </button>
                            ` : ''}
                            <button class="btn btn-sm btn-link p-0" title="查看详情" onclick="viewTaskDetails('${task.id}')">
                                <i class="bi bi-eye"></i>
                            </button>
                            <button class="btn btn-sm btn-link p-0 text-danger" title="删除任务" onclick="deleteTask('${task.id}')">
                                <i class="bi bi-x-circle"></i>
                            </button>
                        </div>
                    </div>
                    ${task.status === 'running' ? `
                        <div class="progress" style="height: 6px;">
                            <div class="progress-bar progress-bar-striped progress-bar-animated" style="width: ${task.progress || 0}%"></div>
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

function getStatusBadgeClass(status) {
    const map = {
        'pending': 'bg-secondary',
        'processing': 'bg-primary',
        'completed': 'bg-success',
        'failed': 'bg-danger'
    };
    return map[status] || 'bg-info';
}

function getStatusLabel(status) {
    const labels = {
        'pending': '等待中',
        'running': '运行中',
        'completed': '已完成',
        'failed': '失败',
        'cancelled': '已取消'
    };
    return labels[status] || status;
}

async function viewTaskDetails(taskId) {
    try {
        const response = await fetch(`/files/tasks/${taskId}`, { credentials: 'include' });
        const data = await response.json();
        if (!data.success) {
            throw new Error(data.message || '获取任务详情失败');
        }

        const task = data.data;

        // 搜索任务：完成后可直接查看结果列表（支持翻页、选择、下载）
        if (task.type === 'search') {
            if (task.status === 'completed') {
                viewSearchTaskResults(taskId);
            } else if (task.status === 'failed') {
                showToast('搜索任务失败: ' + (task.error || '未知错误'), 'error');
            } else {
                showToast('搜索任务正在后台执行中，请稍后再查看', 'info');
            }
            return;
        }

        showToast(`任务状态: ${getStatusLabel(task.status)}`, 'info');
    } catch (error) {
        console.error('获取任务详情失败:', error);
        showToast('获取任务详情失败: ' + error.message, 'error');
    }
}

function deleteTask(taskId) {
    if (!confirm('确定要删除此任务吗？')) return;

    fetch(`/files/tasks/${taskId}`, { method: 'DELETE', credentials: 'include' })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                showToast('任务已删除', 'success');
                refreshTasks();
            }
        });
}

/**
 * 初始化上传相关的事件监听器
 */
function initUploadListeners() {
    const fileInput = document.getElementById('fileInput');
    const folderInput = document.getElementById('folderInput');
    const uploadDropZone = document.getElementById('uploadDropZone');

    // 文件选择监听
    if (fileInput) {
        fileInput.addEventListener('change', (e) => {
            console.log('[fileInput] change事件触发', {
                filesLength: e.target.files ? e.target.files.length : 0,
                filesObj: e.target.files
            });
            if (e.target.files && e.target.files.length > 0) {
                updateSelectedFilesPreview(e.target.files);
            } else {
            }
        });
    } else {
        console.warn('[fileInput] 未找到文件输入元素');
    }

    // 文件夹选择监听
    if (folderInput) {
        folderInput.addEventListener('change', (e) => {
            console.log('[folderInput] change事件触发', {
                filesLength: e.target.files ? e.target.files.length : 0,
                filesObj: e.target.files
            });
            if (e.target.files && e.target.files.length > 0) {
                updateSelectedFilesPreview(e.target.files);
            } else {
            }
        });
    } else {
        console.warn('[folderInput] 未找到文件夹输入元素');
    }

    if (uploadDropZone) {
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            uploadDropZone.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
            }, false);
        });

        ['dragenter', 'dragover'].forEach(eventName => {
            uploadDropZone.addEventListener(eventName, () => {
                uploadDropZone.classList.add('border-primary', 'bg-white', 'shadow-sm');
                uploadDropZone.style.borderStyle = 'solid';
            }, false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            uploadDropZone.addEventListener(eventName, () => {
                uploadDropZone.classList.remove('border-primary', 'bg-white', 'shadow-sm');
                uploadDropZone.style.borderStyle = 'dashed';
            }, false);
        });

        uploadDropZone.addEventListener('drop', (e) => {
            const dt = e.dataTransfer;
            const files = dt.files;
            if (fileInput && files.length > 0) {
                fileInput.files = files;
                updateSelectedFilesPreview(files);
            }
        }, false);
    }

    // 全局拖拽上传（直接拖到文件列表区域）
    const dragDropOverlay = document.getElementById('dragDropOverlay');
    let dragCounter = 0;

    document.addEventListener('dragenter', (e) => {
        e.preventDefault();
        e.stopPropagation();
        dragCounter++;
        if (dragDropOverlay) dragDropOverlay.style.display = 'flex';
    }, false);

    document.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.stopPropagation();
    }, false);

    document.addEventListener('dragleave', (e) => {
        e.preventDefault();
        e.stopPropagation();
        dragCounter--;
        if (dragCounter === 0 && dragDropOverlay) {
            dragDropOverlay.style.display = 'none';
        }
    }, false);

    document.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        dragCounter = 0;
        if (dragDropOverlay) dragDropOverlay.style.display = 'none';

        const items = e.dataTransfer.items;
        if (!items || items.length === 0) return;

        // 检查是否包含文件夹
        let hasFolders = false;
        for (let i = 0; i < items.length; i++) {
            if (items[i].kind === 'file') {
                const entry = items[i].webkitGetAsEntry();
                if (entry && entry.isDirectory) {
                    hasFolders = true;
                    break;
                }
            }
        }

        // 如果包含文件夹，使用拖拽上传管理器处理
        if (hasFolders && window.dragFolderUploadManager) {
            const modalElement = document.getElementById('uploadModal');
            if (modalElement) {
                const uploadModal = bootstrap.Modal.getOrCreateInstance(modalElement);
                uploadModal.show();

                // 延迟处理以确保模态框已渲染
                setTimeout(() => {
                    window.dragFolderUploadManager.handleDrop(e);
                }, 300);
            }
        } else {
            // 普通文件处理
            const files = e.dataTransfer.files;
            if (files && files.length > 0) {
                const modalElement = document.getElementById('uploadModal');
                if (modalElement) {
                    const uploadModal = bootstrap.Modal.getOrCreateInstance(modalElement);
                    uploadModal.show();

                    setTimeout(() => {
                        const modalFileInput = document.getElementById('fileInput');
                        if (modalFileInput) {
                            modalFileInput.files = files;
                            if (typeof updateSelectedFilesPreview === 'function') {
                                updateSelectedFilesPreview(files);
                            }
                        }
                    }, 300);
                }
            }
        }
    }, false);
}

/**
 * 更新已选文件列表预览
 * @param {FileList|Array} files 
 */
function updateSelectedFilesPreview(files) {
    const selectedFilesList = document.getElementById('selectedFilesList');
    const uploadStats = document.getElementById('uploadStats');

    if (!selectedFilesList) {
        return;
    }

    if (!files || files.length === 0) {
        selectedFilesList.classList.add('d-none');
        selectedFilesList.innerHTML = '';
        if (uploadStats) uploadStats.textContent = '';
        return;
    }

    selectedFilesList.classList.remove('d-none');
    selectedFilesList.innerHTML = '';

    let totalSize = 0;
    Array.from(files).forEach((file, index) => {
        totalSize += file.size;
        const item = document.createElement('div');
        item.className = 'list-group-item d-flex justify-content-between align-items-center py-2 bg-light border-start-0 border-end-0';

        const iconClass = typeof getFileIcon === 'function' ? getFileIcon(file.name) : 'bi-file-earmark';
        const sizeText = typeof formatFileSize === 'function' ? formatFileSize(file.size) : `${file.size} B`;

        
        item.innerHTML = `
            <div class="d-flex align-items-center overflow-hidden me-2">
                <i class="bi ${iconClass} me-2 flex-shrink-0"></i>
                <span class="text-truncate small" title="${file.name}">${file.name}</span>
            </div>
            <span class="badge bg-white text-dark border small flex-shrink-0">${sizeText}</span>
        `;
        selectedFilesList.appendChild(item);
    });

    if (uploadStats) {
        const totalSizeText = typeof formatFileSize === 'function' ? formatFileSize(totalSize) : `${totalSize} B`;
        uploadStats.innerHTML = `<i class="bi bi-info-circle me-1"></i>共 <strong>${files.length}</strong> 个文件, 合计 <strong>${totalSizeText}</strong>`;
    }
}

/**
 * 复制下载链接到剪贴板
 */
function copyDownloadUrl() {
    const downloadUrlInput = document.getElementById('downloadUrl');
    if (!downloadUrlInput || !downloadUrlInput.value) {
        showToast('没有可复制的链接', 'warning');
        return;
    }

    // 使用现代剪贴板API
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(downloadUrlInput.value)
            .then(() => {
                showToast('下载链接已复制到剪贴板', 'success');

                // 临时改变按钮图标以提供视觉反馈
                const copyBtn = document.getElementById('copyUrlBtn');
                if (copyBtn) {
                    const originalHTML = copyBtn.innerHTML;
                    copyBtn.innerHTML = '<i class="bi bi-check2"></i>';
                    setTimeout(() => {
                        copyBtn.innerHTML = originalHTML;
                    }, 2000);
                }
            })
            .catch(err => {
                console.error('复制失败:', err);
                // 降级到传统方法
                fallbackCopyToClipboard(downloadUrlInput.value);
            });
    } else {
        // 浏览器不支持现代API，使用传统方法
        fallbackCopyToClipboard(downloadUrlInput.value);
    }
}

/**
 * 降级复制方法（兼容旧浏览器）
 */
function fallbackCopyToClipboard(text) {
    const downloadUrlInput = document.getElementById('downloadUrl');
    if (!downloadUrlInput) return;

    try {
        downloadUrlInput.select();
        downloadUrlInput.setSelectionRange(0, 99999); // 移动端兼容

        const successful = document.execCommand('copy');
        if (successful) {
            showToast('下载链接已复制到剪贴板', 'success');
        } else {
            showToast('复制失败，请手动复制', 'error');
        }
    } catch (err) {
        console.error('降级复制也失败:', err);
        showToast('复制失败，请手动复制', 'error');
    }
}

/**
 * 从详情模态框触发下载
 */
function downloadFromDetailsModal() {
    const downloadUrlInput = document.getElementById('downloadUrl');
    if (!downloadUrlInput || !downloadUrlInput.value) {
        showToast('下载链接无效', 'error');
        return;
    }

    const downloadUrl = downloadUrlInput.value;
    const fileName = document.getElementById('detailFileName')?.textContent || 'download';
    const itemType = window.currentDetailItemType || 'file';

    // 【优化】检测是否是目录下载
    if (downloadUrl.startsWith('[DIRECTORY_DOWNLOAD]')) {
        const directoryPath = downloadUrl.substring('[DIRECTORY_DOWNLOAD]'.length);
        
        // 关闭模态框
        const modal = bootstrap.Modal.getInstance(document.getElementById('fileDetailsModal'));
        if (modal) {
            modal.hide();
        }
        
        // 延时调用下载函数
        setTimeout(() => {
            downloadDirectory(directoryPath, fileName);
        }, 300);
        return;
    }

    // 【原逻辑】单文件下载
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast('开始下载文件...', 'info');

    // 可选：关闭模态框
    const modal = bootstrap.Modal.getInstance(document.getElementById('fileDetailsModal'));
    if (modal) {
        setTimeout(() => {
            modal.hide();
        }, 500);
    }
}

/**
 * 【新增】目录下载按钮点击处理
 */
function downloadDirectoryAction(directoryPath, directoryName) {
    showToast('正在准备打包下载...', 'info');
    downloadDirectory(directoryPath, directoryName);
}

/**
 * 【优化】下载目录（打包成ZIP）
 *
 * 2026-11-26：改为「隐藏 form + iframe」原生流式下载。
 * 旧实现用 fetch → response.blob()，会把整个 ZIP（上限 1GB）全缓冲进浏览器内存，
 * 大目录下载时内存飙升。form 提交后由浏览器直接把响应流写入磁盘，内存恒定。
 * 服务端已是 archive.pipe(res) 流式输出 + Content-Disposition，无需改动。
 *
 * 错误提示：403/413 时服务端返回 JSON，iframe 会导航到该 JSON 文档，
 * 在 onload 里读取其 body 文本解析 message 显示 toast；成功时是 ZIP 附件下载，
 * iframe 保持空白，不显示错误。
 *
 * 兼容性：form 提交所有浏览器都支持，不依赖 File System Access API
 * （本系统 http://YOUR.SERVER.IP 非安全上下文，showSaveFilePicker 不可用）。
 */
function downloadDirectory(directoryPath, directoryName) {
    const fileName = directoryName || '文件';

    const requestBody = {
        items: [{
            name: fileName,
            path: directoryPath,
            type: 'directory'
        }],
        currentPath: directoryPath
    };

    // 隐藏 iframe 作为 form 的 target，接收响应（ZIP 下载 or 错误 JSON）
    const iframeName = 'fm-zip-dl-' + Date.now() + '-' + Math.floor(Math.random() * 10000);
    const iframe = document.createElement('iframe');
    iframe.name = iframeName;
    iframe.style.display = 'none';
    document.body.appendChild(iframe);

    const form = document.createElement('form');
    form.method = 'POST';
    form.action = window.location.origin + '/files/batch-download-zip';
    form.target = iframeName;
    form.style.display = 'none';

    const payloadInput = document.createElement('input');
    payloadInput.type = 'hidden';
    payloadInput.name = 'payload';
    payloadInput.value = JSON.stringify(requestBody);
    form.appendChild(payloadInput);
    document.body.appendChild(form);

    let settled = false;
    let cleanupTimer = null;
    const removeNodes = () => {
        try { document.body.removeChild(iframe); } catch (e) { /* noop */ }
        try { document.body.removeChild(form); } catch (e) { /* noop */ }
    };
    const cleanup = () => {
        // 延迟清理：给浏览器时间把附件响应交给下载管理器
        if (cleanupTimer) clearTimeout(cleanupTimer);
        cleanupTimer = setTimeout(removeNodes, 60000);
    };
    // 兜底：部分浏览器对附件下载不触发 iframe load，120s 后无条件清理隐藏节点，
    // 避免多次下载后残留 DOM。此时下载已由浏览器接管，移除节点不影响下载流。
    setTimeout(removeNodes, 120000);
    const fail = (message) => {
        if (settled) return;
        settled = true;
        console.error('目录下载失败:', message);
        showToast(`下载失败: ${message}`, 'error');
        cleanup();
    };

    iframe.addEventListener('load', () => {
        if (settled) return;
        let text = '';
        try {
            const doc = iframe.contentDocument || (iframe.contentWindow && iframe.contentWindow.document);
            text = (doc && doc.body ? (doc.body.textContent || doc.body.innerText) : '') || '';
        } catch (e) {
            // 跨域/附件下载时读取被拒，属正常，视为成功
            settled = true;
            showToast(`已开始下载 ${fileName}.zip`, 'success');
            return cleanup();
        }
        // 空文档 = 附件下载已交给浏览器
        if (!text.trim()) {
            settled = true;
            showToast(`已开始下载 ${fileName}.zip`, 'success');
            return cleanup();
        }
        // 有内容 = 服务端返回了 JSON 错误
        try {
            const data = JSON.parse(text.trim());
            const msg = (data && data.message) ? data.message : `HTTP 错误`;
            fail(msg);
        } catch (parseError) {
            fail('下载失败，服务器返回了无法识别的响应');
        }
    });

    // form 提交失败兜底（如被拦截），回退到原 fetch+blob 方案
    try {
        form.submit();
    } catch (submitError) {
        settled = true;
        try { document.body.removeChild(iframe); } catch (e) { /* noop */ }
        try { document.body.removeChild(form); } catch (e) { /* noop */ }
        downloadDirectoryFallback(directoryPath, directoryName);
    }
}

/**
 * 回退方案：原 fetch → response.blob() 全缓冲下载（仅在 form 提交抛异常时使用）。
 * 保留原有超时、错误提示与 blob 释放逻辑，确保兼容极端环境。
 */
function downloadDirectoryFallback(directoryPath, directoryName) {
    const fileName = directoryName || '文件';

    // 构建请求
    const requestBody = {
        items: [{
            name: fileName,
            path: directoryPath,
            type: 'directory'
        }],
        currentPath: directoryPath
    };

    // 2026-11-12：超大目录曾导致 fetch 长时间挂起并最终报
    // TypeError: Failed to fetch / net::ERR_FAILED。这里加超时与明确错误提示；
    // 后端已改为「超限返回 413 JSON」，前端把服务端文案透传给用户。
    const controller = new AbortController();
    const DOWNLOAD_TIMEOUT_MS = 180000;
    const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);

    fetch(window.location.origin + '/files/batch-download-zip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(requestBody),
        signal: controller.signal
    })
        .then(async response => {
            if (!response.ok) {
                let serverMessage = '';
                try {
                    const contentType = response.headers.get('content-type') || '';
                    if (contentType.indexOf('application/json') !== -1) {
                        const data = await response.json();
                        serverMessage = (data && data.message) ? data.message : '';
                    }
                } catch (parseError) {
                    serverMessage = '';
                }
                if (!serverMessage) {
                    if (response.status === 403) {
                        serverMessage = '您没有下载权限';
                    } else if (response.status === 404) {
                        serverMessage = '目录不存在或已被删除';
                    } else if (response.status === 413) {
                        serverMessage = '目录过大，无法一次性打包，请进入子目录分批下载';
                    } else {
                        serverMessage = `HTTP ${response.status}`;
                    }
                }
                throw new Error(serverMessage);
            }
            return response.blob();
        })
        .then(blob => {
            clearTimeout(timer);
            // 生成下载链接
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${fileName}.zip`;
            link.style.display = 'none';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            // 100ms 就 revoke 会让大体积 blob 的下载被浏览器中断，延长到 60s
            setTimeout(() => URL.revokeObjectURL(url), 60000);

            showToast(`已开始下载 ${fileName}.zip`, 'success');
        })
        .catch(error => {
            clearTimeout(timer);
            let message = (error && error.message) ? error.message : String(error);
            if (error && error.name === 'AbortError') {
                message = `下载超时（超过 ${Math.round(DOWNLOAD_TIMEOUT_MS / 1000)} 秒），目录可能过大，请进入子目录分批下载`;
            } else if (error instanceof TypeError) {
                message = '网络连接中断或下载超时，请缩小目录范围后重试';
            }
            console.error('目录下载失败:', message, error);
            showToast(`下载失败: ${message}`, 'error');
        });
}

// ========== 模态框全局焦点管理 ==========
// 在所有模态框上添加焦点管理事件
if (typeof bootstrap !== 'undefined') {
    const modals = document.querySelectorAll('.modal');
    modals.forEach(modalEl => {
        // 监听模态框隐藏事件
        modalEl.addEventListener('hide.bs.modal', () => {
            // 清除焦点
            if (document.activeElement && typeof document.activeElement.blur === 'function') {
                document.activeElement.blur();
            }
        });
        
        // 监听模态框隐藏完成事件
        modalEl.addEventListener('hidden.bs.modal', () => {
            // 再次确保焦点被清除
            if (document.activeElement && typeof document.activeElement.blur === 'function') {
                document.activeElement.blur();
            }
            // 移除aria-hidden属性中的焦点
            document.activeElement?.blur?.();
        });
    });
}

