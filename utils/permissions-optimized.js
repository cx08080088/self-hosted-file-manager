/**
 * 优化的权限检查工具
 * 提供高性能的权限验证功能
 * 
 * 主要特性：
 * - 缓存机制减少重复权限检查
 * - 批量权限检查优化
 * - 路径匹配算法优化
 * - 权限预计算
 * 
 * @author 文件管理系统开发团队
 * @version 2.0.0
 */

const { hasPermission } = require('./permissions');
const pathAdapter = require('./path-adapter');
const { permissionCache } = require('../middleware/performance');

/**
 * 权限检查器类
 * 封装权限检查逻辑和缓存机制
 */
class PermissionChecker {
  constructor() {
    this.cache = permissionCache;
    this.stats = {
      checks: 0,
      cacheHits: 0,
      cacheMisses: 0
    };
  }

  /**
   * 检查用户权限（带缓存）
   * @param {Object} user - 用户对象
   * @param {string} permission - 权限类型
   * @param {string} targetPath - 目标路径
   * @returns {boolean} 权限检查结果
   */
  async checkPermission(user, permission, targetPath) {
    this.stats.checks++;
    
    // 管理员直接通过
    if (!user || user.role === 'admin') {
      return true;
    }

    // 检查缓存
    const cached = this.cache.getPermission(user.username, permission, targetPath);
    if (cached !== null) {
      this.stats.cacheHits++;
      return cached;
    }

    // 执行权限检查
    this.stats.cacheMisses++;
    const result = hasPermission(user, permission, targetPath);
    
    // 缓存结果
    this.cache.setPermission(user.username, permission, targetPath, result);
    
    return result;
  }

  /**
   * 批量权限检查
   * @param {Object} user - 用户对象
   * @param {Array} checks - 权限检查列表 [{permission, path}]
   * @returns {Array} 检查结果列表
   */
  async batchCheckPermissions(user, checks) {
    const results = [];
    
    // 批量处理，提高效率
    for (const { permission, path } of checks) {
      const result = await this.checkPermission(user, permission, path);
      results.push({ permission, path, result });
    }
    
    return results;
  }

  /**
   * 获取用户所有可访问路径
   * @param {Object} user - 用户对象
   * @param {string} permission - 权限类型
   * @returns {Array} 可访问路径列表
   */
  async getAccessiblePaths(user, permission) {
    if (!user || user.role === 'admin') {
      return [pathAdapter.PHYSICAL_ROOT]; // 管理员访问整个资料盘
    }

    const cacheKey = `accessible_paths:${user.username}:${permission}`;
    const cached = this.cache.cache.userPermissions.get(cacheKey);
    
    if (cached) {
      return cached;
    }

    // 从用户权限中获取路径
    const paths = user.permissions?.[permission] || [];
    
    // 缓存结果
    this.cache.cache.userPermissions.set(cacheKey, paths, 300); // 5分钟
    
    return paths;
  }

  /**
   * 清除用户权限缓存
   * @param {string} username - 用户名
   */
  clearUserCache(username) {
    this.cache.clearUserPermissions(username);
  }

  /**
   * 获取权限检查统计
   * @returns {Object} 统计信息
   */
  getStats() {
    const hitRate = this.stats.checks > 0 
      ? (this.stats.cacheHits / this.stats.checks * 100).toFixed(2) 
      : 0;
    
    return {
      ...this.stats,
      hitRate: `${hitRate}%`
    };
  }
}

/**
 * 路径匹配优化器
 * 优化路径匹配算法性能
 */
class PathMatcher {
  constructor() {
    this.patternCache = new Map();
  }

  /**
   * 检查路径是否匹配模式
   * @param {string} targetPath - 目标路径
   * @param {string} pattern - 匹配模式
   * @returns {boolean} 是否匹配
   */
  matchesPattern(targetPath, pattern) {
    // 检查缓存
    const cacheKey = `${targetPath}:${pattern}`;
    if (this.patternCache.has(cacheKey)) {
      return this.patternCache.get(cacheKey);
    }

    let result;
    
    if (pattern.includes('*')) {
      // 通配符匹配
      const regex = this.patternToRegex(pattern);
      result = regex.test(targetPath);
    } else {
      // 精确匹配
      result = targetPath.toLowerCase() === pattern.toLowerCase() ||
               targetPath.toLowerCase().startsWith(pattern.toLowerCase());
    }

    // 缓存结果（限制缓存大小）
    if (this.patternCache.size < 1000) {
      this.patternCache.set(cacheKey, result);
    }

    return result;
  }

  /**
   * 将通配符模式转换为正则表达式
   * @param {string} pattern - 通配符模式
   * @returns {RegExp} 正则表达式
   */
  patternToRegex(pattern) {
    // 转义特殊字符
    let regexPattern = pattern
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\\\*/g, '.*'); // 将 * 转换为 .*
    
    return new RegExp(`^${regexPattern}$`, 'i');
  }

  /**
   * 清除模式缓存
   */
  clearCache() {
    this.patternCache.clear();
  }

  /**
   * 获取缓存统计
   * @returns {Object} 缓存统计
   */
  getCacheStats() {
    return {
      size: this.patternCache.size,
      maxSize: 1000
    };
  }
}

/**
 * 权限预计算器
 * 预计算常用权限组合，提高性能
 */
class PermissionPrecomputer {
  constructor() {
    this.precomputedData = new Map();
  }

  /**
   * 预计算用户权限
   * @param {Object} user - 用户对象
   * @param {Array} commonPaths - 常用路径列表
   * @param {Array} permissions - 权限类型列表
   */
  precomputeUserPermissions(user, commonPaths = [], permissions = []) {
    const username = user.username;
    const result = {};

    permissions.forEach(permission => {
      result[permission] = {};
      
      commonPaths.forEach(path => {
        const key = `${username}:${permission}:${path}`;
        const hasPermissionResult = hasPermission(user, permission, path);
        this.precomputedData.set(key, hasPermissionResult);
        result[permission][path] = hasPermissionResult;
      });
    });

    return result;
  }

  /**
   * 获取预计算的权限结果
   * @param {string} username - 用户名
   * @param {string} permission - 权限类型
   * @param {string} path - 路径
   * @returns {boolean|null} 预计算结果或null
   */
  getPrecomputed(username, permission, path) {
    const key = `${username}:${permission}:${path}`;
    return this.precomputedData.get(key) || null;
  }

  /**
   * 清除预计算数据
   */
  clearPrecomputed() {
    this.precomputedData.clear();
  }

  /**
   * 获取预计算统计
   * @returns {Object} 统计信息
   */
  getStats() {
    return {
      precomputedCount: this.precomputedData.size
    };
  }
}

/**
 * 文件过滤优化器
 * 优化文件列表的权限过滤
 */
class FileFilterOptimizer {
  constructor() {
    this.batchSize = 100; // 批处理大小
  }

  /**
   * 批量过滤文件列表
   * @param {Object} user - 用户对象
   * @param {Array} items - 文件/目录列表
   * @param {string} basePath - 基础路径
   * @param {string} permission - 权限类型
   * @returns {Array} 过滤后的文件列表
   */
  async batchFilter(user, items, basePath, permission) {
    if (user?.role === 'admin') {
      return items; // 管理员无需过滤
    }

    const result = [];
    
    // 分批处理，避免阻塞
    for (let i = 0; i < items.length; i += this.batchSize) {
      const batch = items.slice(i, i + this.batchSize);
      
      for (const item of batch) {
        const itemPath = `${basePath}\\${item.name}`;
        
        // 使用优化的权限检查
        if (await global.permissionChecker?.checkPermission?.(user, permission, itemPath)) {
          result.push(item);
        }
      }
      
      // 在批次之间让出控制权
      if (i + this.batchSize < items.length) {
        await new Promise(resolve => setImmediate(resolve));
      }
    }
    
    return result;
  }

  /**
   * 并行过滤文件列表
   * @param {Object} user - 用户对象
   * @param {Array} items - 文件/目录列表
   * @param {string} basePath - 基础路径
   * @param {string} permission - 权限类型
   * @returns {Array} 过滤后的文件列表
   */
  async parallelFilter(user, items, basePath, permission) {
    if (user?.role === 'admin') {
      return items;
    }

    // 并行检查权限
    const checks = items.map(async item => {
      const itemPath = `${basePath}\\${item.name}`;
      const hasAccess = await global.permissionChecker?.checkPermission?.(
        user, permission, itemPath
      );
      return hasAccess ? item : null;
    });

    const results = await Promise.all(checks);
    return results.filter(item => item !== null);
  }
}

// 创建全局实例
const permissionChecker = new PermissionChecker();
const pathMatcher = new PathMatcher();
const permissionPrecomputer = new PermissionPrecomputer();
const fileFilterOptimizer = new FileFilterOptimizer();

// 将权限检查器设置为全局变量，便于其他模块使用
global.permissionChecker = permissionChecker;

/**
 * 优化的权限检查函数
 * 全局可用的权限检查函数
 * @param {Object} user - 用户对象
 * @param {string} permission - 权限类型
 * @param {string} targetPath - 目标路径
 * @returns {Promise<boolean>} 权限检查结果
 */
async function optimizedHasPermission(user, permission, targetPath) {
  return await permissionChecker.checkPermission(user, permission, targetPath);
}

/**
 * 过滤文件列表的优化函数
 * @param {Object} user - 用户对象
 * @param {Array} items - 文件/目录列表
 * @param {string} basePath - 基础路径
 * @param {string} permission - 权限类型
 * @param {boolean} useParallel - 是否使用并行处理
 * @returns {Promise<Array>} 过滤后的文件列表
 */
async function optimizedFilterItems(user, items, basePath, permission, useParallel = false) {
  if (useParallel && items.length > 50) {
    return await fileFilterOptimizer.parallelFilter(user, items, basePath, permission);
  } else {
    return await fileFilterOptimizer.batchFilter(user, items, basePath, permission);
  }
}

/**
 * 获取系统性能统计
 * @returns {Object} 性能统计信息
 */
function getPermissionPerformanceStats() {
  return {
    permissionChecker: permissionChecker.getStats(),
    pathMatcher: pathMatcher.getCacheStats(),
    precomputer: permissionPrecomputer.getStats()
  };
}

/**
 * 清除所有缓存
 */
function clearAllPermissionCaches() {
  permissionChecker.clearUserCache('*');
  pathMatcher.clearCache();
  permissionPrecomputer.clearPrecomputed();
}

module.exports = {
  // 类
  PermissionChecker,
  PathMatcher,
  PermissionPrecomputer,
  FileFilterOptimizer,
  
  // 全局实例
  permissionChecker,
  pathMatcher,
  permissionPrecomputer,
  fileFilterOptimizer,
  
  // 工具函数
  optimizedHasPermission,
  optimizedFilterItems,
  getPermissionPerformanceStats,
  clearAllPermissionCaches
};