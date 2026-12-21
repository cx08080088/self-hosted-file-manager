/**
 * 安全工具函数
 * 防止 XSS 攻击
 */

/**
 * HTML 转义函数
 * 防止 XSS 攻击
 * @param {string} unsafe - 不安全的字符串
 * @returns {string} 转义后的安全字符串
 */
function escapeHtml(unsafe) {
  if (typeof unsafe !== 'string') {
    return unsafe;
  }
  
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * 安全地设置 innerHTML
 * 自动转义内容
 * @param {HTMLElement} element - 目标元素
 * @param {string} html - HTML 内容
 */
function setSafeHtml(element, html) {
  if (typeof html !== 'string') {
    element.innerHTML = html;
    return;
  }
  
  // 转义 HTML 内容
  const safeHtml = escapeHtml(html);
  element.innerHTML = safeHtml;
}

/**
 * 安全地创建文本节点
 * @param {string} text - 文本内容
 * @returns {Text} 文本节点
 */
function createSafeTextNode(text) {
  if (typeof text !== 'string') {
    text = String(text);
  }
  
  // 转义文本
  const safeText = escapeHtml(text);
  return document.createTextNode(safeText);
}

/**
 * 安全地设置元素的文本内容
 * @param {HTMLElement} element - 目标元素
 * @param {string} text - 文本内容
 */
function setSafeText(element, text) {
  if (typeof text !== 'string') {
    text = String(text);
  }
  
  element.textContent = text;
}

/**
 * 验证和清理 URL
 * 防止 JavaScript URL 注入
 * @param {string} url - URL 字符串
 * @returns {string} 安全的 URL
 */
function sanitizeUrl(url) {
  if (typeof url !== 'string') {
    return '';
  }
  
  // 移除危险的协议
  const dangerousProtocols = ['javascript:', 'vbscript:', 'data:', 'file:'];
  const lowerUrl = url.toLowerCase();
  
  for (const protocol of dangerousProtocols) {
    if (lowerUrl.startsWith(protocol)) {
      return '';
    }
  }
  
  return url;
}

/**
 * 验证文件名
 * 防止路径遍历攻击
 * @param {string} filename - 文件名
 * @returns {boolean} 是否安全
 */
function isSafeFilename(filename) {
  if (typeof filename !== 'string') {
    return false;
  }
  
  // 检查路径遍历
  if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    return false;
  }
  
  // 检查特殊字符
  const dangerousChars = /[<>:"|?*\x00-\x1f]/;
  if (dangerousChars.test(filename)) {
    return false;
  }
  
  return true;
}

/**
 * 清理文件名
 * 移除不安全的字符
 * @param {string} filename - 文件名
 * @returns {string} 清理后的文件名
 */
function sanitizeFilename(filename) {
  if (typeof filename !== 'string') {
    return '';
  }
  
  // 移除路径遍历
  filename = filename.replace(/[\/\\]/g, '');
  
  // 移除特殊字符
  filename = filename.replace(/[<>:"|?*\x00-\x1f]/g, '');
  
  // 移除控制字符
  filename = filename.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
  
  return filename.trim();
}

// 导出函数
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    escapeHtml,
    setSafeHtml,
    createSafeTextNode,
    setSafeText,
    sanitizeUrl,
    isSafeFilename,
    sanitizeFilename
  };
}