/**
 * 图标切换器 - Bootstrap Icons 与 Emoji 图标切换
 * 允许用户在两种图标风格之间切换，并保存用户偏好
 */

class IconSwitcher {
    constructor() {
        this.currentMode = this.loadUserPreference();
        this.init();
    }

    // 初始化
    init() {
        this.applyIconMode(this.currentMode);
        this.createToggleControl();
        this.bindEvents();
    }

    // 加载用户偏好设置
    loadUserPreference() {
        const saved = localStorage.getItem('iconMode');
        return saved || 'bootstrap'; // 默认使用 Bootstrap Icons
    }

    // 保存用户偏好设置
    saveUserPreference(mode) {
        localStorage.setItem('iconMode', mode);
    }

    // 应用图标模式
    applyIconMode(mode) {
        const body = document.body;
        
        // 移除所有模式类
        body.classList.remove('icon-mode-bootstrap', 'icon-mode-emoji');
        
        // 添加当前模式类
        body.classList.add(`icon-mode-${mode}`);
        
        // 更新CSS文件引用
        this.updateCSSLinks(mode);
        
        // 更新当前模式
        this.currentMode = mode;
        
        // 保存偏好
        this.saveUserPreference(mode);
        
        // 触发切换事件
        this.dispatchIconModeChangeEvent(mode);
    }

    // 更新CSS文件引用
    updateCSSLinks(mode) {
        // 移除现有的图标CSS文件
        const existingIconLinks = document.querySelectorAll('link[href*="icon-mapping"], link[href*="emoji-icon-mapping"]');
        existingIconLinks.forEach(link => link.remove());

        // 根据模式添加相应的CSS文件
        const head = document.head;
        const iconCSS = document.createElement('link');
        
        if (mode === 'emoji') {
            iconCSS.rel = 'stylesheet';
            iconCSS.href = '/css/emoji-icon-mapping.css';
            head.appendChild(iconCSS);
        } else {
            iconCSS.rel = 'stylesheet';
            iconCSS.href = '/css/icon-mapping.css';
            head.appendChild(iconCSS);
        }
    }

    // 创建切换控制组件
    createToggleControl() {
        // 查找合适的位置插入切换控制（通常在导航栏）
        const navbar = document.querySelector('.navbar-nav');
        if (!navbar) return;

        // 创建切换控制元素
        const toggleControl = document.createElement('div');
        toggleControl.className = 'nav-item dropdown';
        toggleControl.innerHTML = `
            <a class="nav-link dropdown-toggle" href="#" id="iconModeDropdown" role="button" 
               data-bs-toggle="dropdown" aria-expanded="false" title="切换图标风格">
                <span class="icon-mode-indicator">
                    ${this.currentMode === 'emoji' ? '😊' : '🎨'}
                </span>
                图标
            </a>
            <ul class="dropdown-menu" aria-labelledby="iconModeDropdown">
                <li>
                    <a class="dropdown-item ${this.currentMode === 'bootstrap' ? 'active' : ''}" 
                       href="#" data-mode="bootstrap">
                        <i class="bi bi-bootstrap"></i>
                        Bootstrap Icons
                        <small class="text-muted d-block">现代矢量图标</small>
                    </a>
                </li>
                <li>
                    <a class="dropdown-item ${this.currentMode === 'emoji' ? 'active' : ''}" 
                       href="#" data-mode="emoji">
                        <span class="emoji-icon emoji-md">😊</span>
                        Emoji 图标
                        <small class="text-muted d-block">彩色表情图标</small>
                    </a>
                </li>
                <li><hr class="dropdown-divider"></li>
                <li>
                    <a class="dropdown-item" href="#" id="resetIconPreference">
                        <i class="bi bi-arrow-clockwise"></i>
                        重置为默认
                        <small class="text-muted d-block">清除个人偏好设置</small>
                    </a>
                </li>
            </ul>
        `;

        // 插入到导航栏的适当位置
        const lastNavItem = navbar.lastElementChild;
        navbar.insertBefore(toggleControl, lastNavItem);
    }

    // 绑定事件处理
    bindEvents() {
        // 模式切换事件
        document.addEventListener('click', (e) => {
            const modeItem = e.target.closest('[data-mode]');
            if (modeItem) {
                e.preventDefault();
                const mode = modeItem.dataset.mode;
                this.switchToMode(mode);
            }

            // 重置偏好设置
            const resetBtn = e.target.closest('#resetIconPreference');
            if (resetBtn) {
                e.preventDefault();
                this.resetToDefault();
            }
        });

        // 键盘快捷键支持
        document.addEventListener('keydown', (e) => {
            // Ctrl/Cmd + I 切换图标模式
            if ((e.ctrlKey || e.metaKey) && e.key === 'i') {
                e.preventDefault();
                this.toggleMode();
            }
        });
    }

    // 切换到指定模式
    switchToMode(mode) {
        if (mode === this.currentMode) return;
        
        // 显示加载指示器
        this.showLoadingIndicator();
        
        // 延迟执行以显示加载效果
        setTimeout(() => {
            this.applyIconMode(mode);
            this.updateToggleUI(mode);
            this.hideLoadingIndicator();
            this.showNotification(`已切换到 ${mode === 'emoji' ? 'Emoji' : 'Bootstrap'} 图标模式`);
        }, 300);
    }

    // 切换模式（在两种模式间切换）
    toggleMode() {
        const newMode = this.currentMode === 'bootstrap' ? 'emoji' : 'bootstrap';
        this.switchToMode(newMode);
    }

    // 重置为默认模式
    resetToDefault() {
        localStorage.removeItem('iconMode');
        this.switchToMode('bootstrap');
    }

    // 更新切换控件UI
    updateToggleUI(mode) {
        // 更新下拉菜单的活动状态
        const dropdownItems = document.querySelectorAll('[data-mode]');
        dropdownItems.forEach(item => {
            if (item.dataset.mode === mode) {
                item.classList.add('active');
            } else {
                item.classList.remove('active');
            }
        });

        // 更新指示器图标
        const indicator = document.querySelector('.icon-mode-indicator');
        if (indicator) {
            indicator.textContent = mode === 'emoji' ? '😊' : '🎨';
        }
    }

    // 显示加载指示器
    showLoadingIndicator() {
        const indicator = document.createElement('div');
        indicator.id = 'iconModeLoadingIndicator';
        indicator.className = 'position-fixed top-0 start-0 w-100 h-100 d-flex justify-content-center align-items-center';
        indicator.style.cssText = `
            background: rgba(0,0,0,0.5);
            z-index: 9999;
            backdrop-filter: blur(2px);
        `;
        indicator.innerHTML = `
            <div class="bg-white p-4 rounded-3 shadow-lg text-center">
                <div class="spinner-border text-primary mb-3" role="status">
                    <span class="visually-hidden">切换中...</span>
                </div>
                <h6 class="mb-0">正在切换图标模式...</h6>
            </div>
        `;
        document.body.appendChild(indicator);
    }

    // 隐藏加载指示器
    hideLoadingIndicator() {
        const indicator = document.getElementById('iconModeLoadingIndicator');
        if (indicator) {
            indicator.remove();
        }
    }

    // 显示通知
    showNotification(message) {
        // 创建通知元素
        const notification = document.createElement('div');
        notification.className = 'position-fixed top-0 end-0 m-3';
        notification.style.zIndex = '9998';
        notification.innerHTML = `
            <div class="toast show" role="alert">
                <div class="toast-header">
                    <strong class="me-auto">图标模式</strong>
                    <button type="button" class="btn-close" data-bs-dismiss="toast"></button>
                </div>
                <div class="toast-body">
                    ${message}
                </div>
            </div>
        `;

        document.body.appendChild(notification);

        // 自动移除通知
        setTimeout(() => {
            if (notification.parentNode) {
                notification.remove();
            }
        }, 3000);
    }

    // 触发图标模式切换事件
    dispatchIconModeChangeEvent(mode) {
        const event = new CustomEvent('iconModeChange', {
            detail: { mode, previousMode: this.currentMode }
        });
        document.dispatchEvent(event);
    }

    // 获取当前模式
    getCurrentMode() {
        return this.currentMode;
    }

    // 检查是否支持指定模式
    isModeSupported(mode) {
        return ['bootstrap', 'emoji'].includes(mode);
    }

    // 获取支持的模式列表
    getSupportedModes() {
        return ['bootstrap', 'emoji'];
    }
}

// 自动映射器 - 将Bootstrap Icons类映射到Emoji类
class IconClassMapper {
    constructor() {
        this.mapping = this.createMapping();
    }

    createMapping() {
        return {
            // 文件和目录
            'bi-folder-fill': 'emoji-directory',
            'bi-folder2-open': 'emoji-directory-open',
            'bi-file-earmark': 'emoji-file-default',
            'bi-file-earmark-text': 'emoji-file-document',
            'bi-file-image': 'emoji-file-image',
            'bi-file-play': 'emoji-file-video',
            'bi-file-music': 'emoji-file-audio',
            'bi-file-zip': 'emoji-file-archive',
            'bi-file-code': 'emoji-file-code',
            'bi-hdd-stack': 'emoji-database',
            'bi-hdd-stack-fill': 'emoji-database',

            // 导航
            'bi-chevron-left': 'emoji-back',
            'bi-chevron-right': 'emoji-forward',
            'bi-chevron-double-down': 'emoji-expand-all',
            'bi-chevron-right': 'emoji-collapse',
            'bi-arrow-repeat': 'emoji-refresh',
            'bi-house-door-fill': 'emoji-home',

            // 操作按钮
            'bi-cloud-arrow-up': 'emoji-upload',
            'bi-folder-plus': 'emoji-new-folder',
            'bi-clock-history': 'emoji-history',
            'bi-list-task': 'emoji-tasks',
            'bi-list-check': 'emoji-batch',
            'bi-check-all': 'emoji-select-all',
            'bi-x-square': 'emoji-select-none',
            'bi-download': 'emoji-download',
            'bi-arrows-move': 'emoji-move',
            'bi-files': 'emoji-copy',
            'bi-trash3': 'emoji-delete',

            // 搜索和清除
            'bi-search': 'emoji-search',
            'bi-x-lg': 'emoji-clear',

            // 文件操作
            'bi-pencil-square': 'emoji-rename',
            'bi-info-circle': 'emoji-details',
            'bi-folder2-open': 'emoji-open',

            // 确认和取消
            'bi-check-lg': 'emoji-confirm',
            'bi-x-lg': 'emoji-cancel',

            // 权限和用户
            'bi-shield-check': 'emoji-permissions',
            'bi-person-circle': 'emoji-user-circle',
            'bi-people-fill': 'emoji-users',
            'bi-gear-fill': 'emoji-settings',

            // 状态
            'bi-box-seam': 'emoji-archive',
            'bi-exclamation-triangle': 'emoji-warning',
            'bi-info-circle-fill': 'emoji-info',

            // 其他
            'bi-box-arrow-right': 'emoji-logout',
            'bi-clipboard': 'emoji-copy-link',
            'bi-link-45deg': 'emoji-copy-link',

            // 用户管理
            'bi-person-plus': 'emoji-user-plus',
            'bi-gear': 'emoji-settings',
            'bi-pencil': 'emoji-rename',
            'bi-trash': 'emoji-delete',
            'bi-lock': 'emoji-lock',
            'bi-check-circle': 'emoji-success',
            'bi-slash-circle': 'emoji-disabled',
            'bi-clock': 'emoji-loading',

            // 导航和路径
            'bi-folder': 'emoji-directory',
            'bi-folder-fill': 'emoji-directory',
            'bi-menu-button-wide': 'emoji-sidebar',
            'bi-graph-up': 'emoji-chart',
            'bi-plus-circle': 'emoji-success',
            'bi-arrow-clockwise': 'emoji-refresh',

            // 文件类型
            'bi-file-earmark-image': 'emoji-file-image',
            'bi-file-earmark-play': 'emoji-file-video',
            'bi-file-earmark-music': 'emoji-file-audio',
            'bi-file-earmark-zip': 'emoji-file-archive',
            'bi-file-earmark-code': 'emoji-file-code',
            'bi-file-earmark-pdf': 'emoji-file-document',
            'bi-file-earmark-word': 'emoji-file-document',
            'bi-file-earmark-excel': 'emoji-file-spreadsheet',
            'bi-file-earmark-ppt': 'emoji-file-presentation',

            // 操作和工具
            'bi-bar-chart': 'emoji-chart',
            'bi-exclamation-triangle': 'emoji-warning',
            'bi-shield-lock': 'emoji-shield',
            'bi-server': 'emoji-hardware',
            'bi-database': 'emoji-storage',
            'bi-gear-fill': 'emoji-settings',
        };
    }

    // 将Bootstrap图标类转换为Emoji类
    mapBootstrapToEmoji(bootstrapClass) {
        return this.mapping[bootstrapClass] || null;
    }

    // 批量转换图标类
    convertIconClasses(element) {
        if (!element) return;

        const classes = Array.from(element.classList);
        let converted = false;

        classes.forEach(cls => {
            if (cls.startsWith('bi-')) {
                const emojiClass = this.mapBootstrapToEmoji(cls);
                if (emojiClass) {
                    element.classList.remove(cls);
                    element.classList.add(emojiClass);
                    converted = true;
                }
            }
        });

        return converted;
    }

    // 批量转换文档中的所有图标
    convertAllIcons() {
        const iconElements = document.querySelectorAll('[class*="bi-"]');
        iconElements.forEach(element => {
            this.convertIconClasses(element);
        });
    }
}

// 全局实例
window.iconSwitcher = null;
window.iconClassMapper = null;

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    window.iconSwitcher = new IconSwitcher();
    window.iconClassMapper = new IconClassMapper();
});

// 导出类以供其他脚本使用
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { IconSwitcher, IconClassMapper };
}