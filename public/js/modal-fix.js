/**
 * 模态框和遮罩层修复脚本
 * 解决Bootstrap模态框关闭后残留.backdrop元素的问题
 */

// 确保DOM加载完成后执行
document.addEventListener('DOMContentLoaded', function() {
    // 监听模态框隐藏事件，确保正确清理
    document.addEventListener('hidden.bs.modal', function(e) {
        // 延迟执行清理，确保动画完成
        setTimeout(function() {
            // 查找并移除所有残留的modal-backdrop元素
            const backdrops = document.querySelectorAll('.modal-backdrop');
            backdrops.forEach(function(backdrop) {
                if (backdrop.parentNode) {
                    backdrop.parentNode.removeChild(backdrop);
                }
            });
            
            // 确保body上的modal-open类被移除
            document.body.classList.remove('modal-open');
            
            // 清理可能残留的padding-right样式
            document.body.style.paddingRight = '';
        }, 300);
    });
    
    // 提供一个手动清理函数，可在需要时调用
    window.cleanupModals = function() {
        // 关闭所有模态框
        const modals = document.querySelectorAll('.modal.show');
        modals.forEach(function(modal) {
            const bsModal = bootstrap.Modal.getInstance(modal);
            if (bsModal) {
                bsModal.hide();
            }
        });
        
        // 移除所有backdrop
        setTimeout(function() {
            const backdrops = document.querySelectorAll('.modal-backdrop');
            backdrops.forEach(function(backdrop) {
                if (backdrop.parentNode) {
                    backdrop.parentNode.removeChild(backdrop);
                }
            });
            
            // 清理body样式
            document.body.classList.remove('modal-open');
            document.body.style.paddingRight = '';
        }, 300);
    };
    
    // 提供一个紧急清理函数，可用于立即移除遮罩层
    window.emergencyCleanup = function() {
        // 立即移除所有modal-backdrop元素
        const backdrops = document.querySelectorAll('.modal-backdrop');
        backdrops.forEach(function(backdrop) {
            if (backdrop.parentNode) {
                backdrop.parentNode.removeChild(backdrop);
            }
        });
        
        // 移除modal-open类
        document.body.classList.remove('modal-open');
        
        // 重置body样式
        document.body.style.paddingRight = '';
        document.body.style.overflow = '';
        
        console.log('紧急清理完成：已移除所有模态框遮罩层');
    };
});

// 全局错误处理，防止JavaScript错误导致的遮罩层残留
window.addEventListener('error', function(e) {
    console.error('全局错误:', e.error);
    // 出现错误时尝试清理模态框
    setTimeout(function() {
        if (typeof window.cleanupModals === 'function') {
            window.cleanupModals();
        }
    }, 500);
});