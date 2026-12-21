/**
 * 路径验证工具
 * 防止路径遍历攻击
 */

const path = require('path');

/**
 * 验证路径是否安全
 * @param {string} userPath - 用户提供的路径
 * @param {string} basePath - 基础路径
 * @returns {boolean} 是否安全
 */
function isSafePath(userPath, basePath) {
  if (typeof userPath !== 'string' || typeof basePath !== 'string') {
    return false;
  }
  
  // 规范化路径
  const normalizedUserPath = path.normalize(userPath);
  const normalizedBasePath = path.normalize(basePath);
  
  // 检查是否包含路径遍历
  if (normalizedUserPath.includes('..') || normalizedUserPath.includes('~')) {
    return false;
  }
  
  // 检查是否在基础路径内
  const resolvedPath = path.resolve(basePath, normalizedUserPath);
  if (!resolvedPath.startsWith(normalizedBasePath)) {
    return false;
  }
  
  return true;
}

/**
 * 安全地解析路径
 * @param {string} userPath - 用户提供的路径
 * @param {string} basePath - 基础路径
 * @returns {string|null} 安全的绝对路径，如果不安全则返回 null
 */
function resolveSafePath(userPath, basePath) {
  if (typeof userPath !== 'string' || typeof basePath !== 'string') {
    return null;
  }
  
  try {
    // 规范化路径
    const normalizedUserPath = path.normalize(userPath);
    const normalizedBasePath = path.normalize(basePath);
    
    // 检查是否包含路径遍历
    if (normalizedUserPath.includes('..') || normalizedUserPath.includes('~')) {
      return null;
    }
    
    // 解析绝对路径
    const resolvedPath = path.resolve(normalizedBasePath, normalizedUserPath);
    
    // 检查是否在基础路径内
    if (!resolvedPath.startsWith(normalizedBasePath)) {
      return null;
    }
    
    return resolvedPath;
  } catch (error) {
    return null;
  }
}

/**
 * 验证文件名是否安全
 * @param {string} filename - 文件名
 * @returns {boolean} 是否安全
 */
function isSafeFilename(filename) {
  if (typeof filename !== 'string') {
    return false;
  }
  
  // 空文件名
  if (filename.trim() === '') {
    return false;
  }
  
  // 检查路径分隔符
  if (filename.includes('/') || filename.includes('\\')) {
    return false;
  }
  
  // 检查路径遍历
  if (filename.includes('..') || filename.includes('~')) {
    return false;
  }
  
    // 检查危险字符
    const dangerousSymbolRegex = /[<>:"|?*]/;
    // 使用字符码检测控制字符，避免在正则里直接写控制字符范围
    function hasControlChars(str) {
      for (let i = 0; i < str.length; i++) {
        const code = str.charCodeAt(i);
        if (code >= 0 && code <= 31) return true; // C0 控制字符
        if (code === 127) return true; // DEL
      }
      return false;
    }

    if (dangerousSymbolRegex.test(filename) || hasControlChars(filename)) {
      return false;
    }
  
  // 检查保留文件名（Windows）
  const reservedNames = [
    'CON', 'PRN', 'AUX', 'NUL',
    'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9',
    'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9'
  ];
  
  const nameWithoutExt = path.parse(filename).name.toUpperCase();
  if (reservedNames.includes(nameWithoutExt)) {
    return false;
  }
  
  return true;
}

/**
 * 清理文件名
 * @param {string} filename - 文件名
 * @returns {string} 清理后的文件名
 */
function sanitizeFilename(filename) {
  if (typeof filename !== 'string') {
    return '';
  }
  
  // 移除路径分隔符（使用 RegExp 构造器，避免字面量中对 / 的转义引起 lint 报告）
  let cleaned = filename.replace(new RegExp('[\\/]', 'g'), '');
  
  // 移除路径遍历
  cleaned = cleaned.replace(/\.\./g, '');
  cleaned = cleaned.replace(/~/g, '');
  
    // 移除危险字符（符号）
    cleaned = cleaned.replace(/[<>:"|?*]/g, '');

    // 移除控制字符（使用字符码遍历而非在正则中写控制字符）
    function removeControlChars(str) {
      let out = '';
      for (let i = 0; i < str.length; i++) {
        const code = str.charCodeAt(i);
        if (code >= 32 && code !== 127) {
          out += str.charAt(i);
        }
      }
      return out;
    }
    cleaned = removeControlChars(cleaned);
  
    // （控制字符已通过 removeControlChars 处理）
  
  // 限制长度
  cleaned = cleaned.substring(0, 255);
  
  // 移除前后空格
  cleaned = cleaned.trim();
  
  // 如果为空，返回默认名称
  if (cleaned === '') {
    return 'unnamed';
  }
  
  return cleaned;
}

/**
 * 验证目录路径是否安全
 * @param {string} dirPath - 目录路径
 * @returns {boolean} 是否安全
 */
function isSafeDirectory(dirPath) {
  if (typeof dirPath !== 'string') {
    return false;
  }
  
  // 规范化路径
  const normalizedPath = path.normalize(dirPath);
  
  // 检查是否包含路径遍历
  if (normalizedPath.includes('..') || normalizedPath.includes('~')) {
    return false;
  }
  
  return true;
}

/**
 * 获取安全的相对路径
 * @param {string} fromPath - 起始路径
 * @param {string} toPath - 目标路径
 * @returns {string|null} 安全的相对路径，如果不安全则返回 null
 */
function getSafeRelativePath(fromPath, toPath) {
  try {
    const relativePath = path.relative(fromPath, toPath);
    
    // 检查相对路径是否包含路径遍历
    if (relativePath.includes('..') || relativePath.includes('~')) {
      return null;
    }
    
    return relativePath;
  } catch (error) {
    return null;
  }
}

module.exports = {
  isSafePath,
  resolveSafePath,
  isSafeFilename,
  sanitizeFilename,
  isSafeDirectory,
  getSafeRelativePath
};