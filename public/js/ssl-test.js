/**
 * SSL Test Page Logic
 */

(function() {
    // 重写console.log来显示在页面上
    const originalLog = console.log;
    const consoleLogDiv = document.getElementById('console-log');
    
    if (consoleLogDiv) {
        console.log = function(...args) {
            originalLog.apply(console, args);
            const logMessage = args.join(' ');
            const logEntry = document.createElement('div');
            logEntry.className = 'log-entry';
            logEntry.textContent = `[${new Date().toLocaleTimeString()}] ${logMessage}`;
            consoleLogDiv.appendChild(logEntry);
            consoleLogDiv.scrollTop = consoleLogDiv.scrollHeight;
        };
    }
    
    // 测试静态资源加载
    window.addEventListener('load', function() {
        console.log('页面加载完成');
        console.log('协议:', window.location.protocol);
        console.log('主机:', window.location.host);
        
        // 检查CSS文件
        const bootstrapCSS = document.querySelector('link[href*="bootstrap.min.css"]');
        if (bootstrapCSS) {
            console.log('Bootstrap CSS URL:', bootstrapCSS.href);
            const statusEl = document.getElementById('bootstrap-css-status');
            if (statusEl) {
                statusEl.innerHTML = 
                    bootstrapCSS.href.startsWith('http://') ? 
                    '<span class="status-success">✓ HTTP协议</span>' : 
                    '<span class="status-error">✗ HTTPS协议</span>';
            }
        }
        
        // 检查Icons CSS
        const iconsCSS = document.querySelector('link[href*="bootstrap-icons.css"]');
        if (iconsCSS) {
            console.log('Bootstrap Icons URL:', iconsCSS.href);
            const statusEl = document.getElementById('bootstrap-icons-status');
            if (statusEl) {
                statusEl.innerHTML = 
                    iconsCSS.href.startsWith('http://') ? 
                    '<span class="status-success">✓ HTTP协议</span>' : 
                    '<span class="status-error">✗ HTTPS协议</span>';
            }
        }
        
        // 检查JS文件
        const scripts = document.querySelectorAll('script');
        scripts.forEach((script, index) => {
            if (script.src) {
                console.log(`Script ${index + 1}:`, script.src);
            }
        });
        
        console.log('SSL协议修复测试完成');
    });
    
    // 检测网络错误
    window.addEventListener('error', function(e) {
        if (e.target.tagName === 'LINK' || e.target.tagName === 'SCRIPT') {
            console.error('资源加载失败:', e.target.src || e.target.href);
        }
    }, true);
})();
