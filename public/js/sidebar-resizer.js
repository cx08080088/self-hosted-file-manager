/**
 * 侧边栏分隔线拖动功能
 * 支持左右拖动调整侧边栏宽度
 */

(function() {
    'use strict';

    const resizer = document.getElementById('sidebarResizer');
    const sidebar = document.getElementById('sidebarContainer');
    
    if (!resizer || !sidebar) return;
    
    // 从localStorage恢复之前保存的宽度
    const savedWidth = localStorage.getItem('sidebarWidth');
    if (savedWidth) {
        sidebar.style.flex = `0 0 ${savedWidth}px`;
    }
    
    let isResizing = false;
    let startX = 0;
    let startWidth = 0;
    
    /**
     * 鼠标按下时开始拖动
     */
    resizer.addEventListener('mousedown', (e) => {
        isResizing = true;
        startX = e.clientX;
        startWidth = sidebar.offsetWidth;
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'col-resize';
        resizer.style.boxShadow = 'inset 0 0 12px rgba(13, 110, 253, 0.3), 0 0 8px rgba(13, 110, 253, 0.2)';
    });
    
    /**
     * 整个文档控制拖动
     */
    document.addEventListener('mousemove', (e) => {
        if (!isResizing) return;
        
        const diff = e.clientX - startX;
        const newWidth = startWidth + diff;
        
        // 限制最小宽度为200px，最大宽度为70%
        if (newWidth >= 200 && newWidth <= window.innerWidth * 0.7) {
            sidebar.style.flex = `0 0 ${newWidth}px`;
        }
    });
    
    /**
     * 鼠标抬起时停止拖动
     */
    document.addEventListener('mouseup', () => {
        if (isResizing) {
            isResizing = false;
            document.body.style.userSelect = '';
            document.body.style.cursor = '';
            resizer.style.boxShadow = '';
            // 保存当前宽度
            localStorage.setItem('sidebarWidth', sidebar.offsetWidth);
        }
    });
})();
