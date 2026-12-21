/**
 * 禁用鼠标右键菜单
 * 全局应用于所有页面
 */
(function() {
    'use strict';

    // 禁用右键菜单
    document.addEventListener('contextmenu', function(e) {
        e.preventDefault();
        return false;
    }, false);

    // 禁用某些按键组合
    document.addEventListener('keydown', function(e) {
        // F12 - 开发者工具
        if (e.key === 'F12') {
            e.preventDefault();
            return false;
        }

        // Ctrl+Shift+I - 开发者工具
        if (e.ctrlKey && e.shiftKey && e.key.toUpperCase() === 'I') {
            e.preventDefault();
            return false;
        }

        // Ctrl+Shift+J - 控制台
        if (e.ctrlKey && e.shiftKey && e.key.toUpperCase() === 'J') {
            e.preventDefault();
            return false;
        }

        // Ctrl+Shift+C - 元素检查
        if (e.ctrlKey && e.shiftKey && e.key.toUpperCase() === 'C') {
            e.preventDefault();
            return false;
        }

        // Ctrl+Shift+K - 控制台
        if (e.ctrlKey && e.shiftKey && e.key.toUpperCase() === 'K') {
            e.preventDefault();
            return false;
        }
    }, false);

    // 禁用拖动和选择
    document.addEventListener('dragstart', function(e) {
        e.preventDefault();
        return false;
    }, false);

    document.addEventListener('drop', function(e) {
        e.preventDefault();
        return false;
    }, false);

})();
