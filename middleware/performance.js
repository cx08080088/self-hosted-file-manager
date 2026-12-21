/**
 * 性能优化中间件
 * 提供缓存、性能监控和优化功能
 */

const redisCacheManager = require('../services/RedisCacheManager');
const NodeCache = require('node-cache');
const crypto = require('crypto');
const { logger } = require('../utils/logger');

console.log('[performance.js] redisCacheManager type:', typeof redisCacheManager);
console.log('[performance.js] redisCacheManager has getStats?', typeof redisCacheManager.getStats === 'function');

/**
 * 缓存管理器 - 支持Redis和内存缓存
 */
class CacheManager {
  constructor() {
    console.log('[CacheManager] Constructor called');
    console.log('[CacheManager] redisCacheManager:', redisCacheManager);
    console.log('[CacheManager] redisCacheManager keys:', Object.keys(redisCacheManager));
    
    // 使用Redis缓存管理器
    this.redisCache = redisCacheManager;
    
    // 兼容性：保留原有接口以便平滑迁移
    this.useRedis = false;
    
    // 启动后检查Redis状态
    setTimeout(async () => {
      console.log('[CacheManager] setTimeout callback executing');
      console.log('[CacheManager] this.redisCache:', this.redisCache);
      console.log('[CacheManager] this.redisCache.getStats:', this.redisCache.getStats);
      try {
        const stats = await this.redisCache.getStats();
        this.useRedis = stats.useRedis;
        console.log(`[缓存管理器] ${this.useRedis ? '使用Redis' : '使用内存缓存'}`);
      } catch (error) {
        console.error('[CacheManager] Error calling getStats:', error);
      }
    }, 1000);
  }
  
  /**
   * 检查缓存大小并记录警告
   */
  async checkCacheSizes() {
    try {
      const stats = await this.redisCache.getStats();
      
      if (stats.caches) {
        for (const [cacheName, stat] of Object.entries(stats.caches)) {
          if (stat.keys && stat.keys > 1000) { // Redis模式下调整警告阈值
            console.warn(`[缓存大小警告] ${cacheName}: ${stat.keys} 键`);
          }
        }
      }
    } catch (error) {
      console.error('[缓存管理器] 检查缓存大小失败:', error.message);
    }
  }

  /**
   * 获取缓存
   * @param {string} cacheName - 缓存名称
   * @param {string} key - 缓存键
   * @returns {*} 缓存值或null
   */
  async get(cacheName, key) {
    try {
      return await this.redisCache.get(cacheName, key);
    } catch (error) {
      logger.error(`[缓存管理器] 获取缓存失败 [${cacheName}:${key}]:`, error.message);
      return null;
    }
  }

  /**
   * 设置缓存
   * @param {string} cacheName - 缓存名称
   * @param {string} key - 缓存键
   * @param {*} value - 缓存值
   * @param {number} [ttl] - 生存时间（秒）
   * @returns {boolean} 是否设置成功
   */
  async set(cacheName, key, value, ttl) {
    try {
      return await this.redisCache.set(cacheName, key, value, ttl);
    } catch (error) {
      logger.error(`[缓存管理器] 设置缓存失败 [${cacheName}:${key}]:`, error.message);
      return false;
    }
  }

  /**
   * 删除缓存
   * @param {string} cacheName - 缓存名称
   * @param {string} key - 缓存键
   * @returns {boolean} 是否删除成功
   */
  async del(cacheName, key) {
    try {
      return await this.redisCache.del(cacheName, key);
    } catch (error) {
      logger.error(`[缓存管理器] 删除缓存失败 [${cacheName}:${key}]:`, error.message);
      return false;
    }
  }

  /**
   * 清空指定缓存
   * @param {string} cacheName - 缓存名称
   */
  async flush(cacheName) {
    try {
      await this.redisCache.clear(cacheName);
    } catch (error) {
      logger.error(`[缓存管理器] 清空缓存失败 [${cacheName}]:`, error.message);
    }
  }

  /**
   * 清空所有缓存
   */
  async flushAll() {
    try {
      await this.redisCache.clearAll();
    } catch (error) {
      logger.error('[缓存管理器] 清空所有缓存失败:', error.message);
    }
  }

  /**
   * 获取缓存统计信息
   * @returns {Object} 缓存统计
   */
  async getStats() {
    try {
      return await this.redisCache.getStats();
    } catch (error) {
      logger.error('[缓存管理器] 获取缓存统计失败:', error.message);
      return { useRedis: false, caches: {} };
    }
  }
  
  /**
   * 清理过期缓存（Redis自动处理）
   */
  async gc() {
    // Redis会自动清理过期键，此方法仅用于日志记录
    logger.debug('[缓存管理器] Redis自动清理过期缓存');
  }
  
  /**
   * 获取缓存大小信息（兼容旧API）
   */
  async getSize() {
    try {
      const stats = await this.redisCache.getStats();
      return stats;
    } catch (error) {
      logger.error('[缓存管理器] 获取缓存大小失败:', error.message);
      return {};
    }
  }
}

/**
 * 权限缓存工具
 */
class PermissionCache {
  constructor(cacheManager) {
    this.cache = cacheManager;
  }

  /**
   * 生成权限缓存键
   * @param {string} username - 用户名
   * @param {string} permission - 权限类型
   * @param {string} path - 路径
   * @returns {string} 缓存键
   */
  generateKey(username, permission, path) {
    const data = `${username}:${permission}:${path}`;
    return crypto.createHash('md5').update(data).digest('hex');
  }

  /**
   * 缓存权限检查结果
   * @param {string} username - 用户名
   * @param {string} permission - 权限类型
   * @param {string} path - 路径
   * @param {boolean} result - 权限检查结果
   */
  async setPermission(username, permission, path, result) {
    const key = this.generateKey(username, permission, path);
    // 优化：根据权限类型设置不同的TTL
    let ttl = 900; // 默认15分钟
    if (permission === 'browse') {
      ttl = 1800; // 浏览权限缓存30分钟
    } else if (permission === 'upload' || permission === 'download') {
      ttl = 600; // 文件操作权限缓存10分钟
    } else if (permission === 'admin' || permission === 'delete') {
      ttl = 300; // 管理员和删除权限缓存5分钟
    }
    await this.cache.set('userPermissions', key, result, ttl);
  }

  /**
   * 获取缓存的权限检查结果
   * @param {string} username - 用户名
   * @param {string} permission - 权限类型
   * @param {string} path - 路径
   * @returns {boolean|null} 缓存的权限结果或null
   */
  async getPermission(username, permission, path) {
    const key = this.generateKey(username, permission, path);
    return await this.cache.get('userPermissions', key);
  }

  /**
   * 清除用户所有权限缓存
   * @param {string} username - 用户名
   */
  async clearUserPermissions(username) {
    // Redis模式下，按模式删除特定用户的权限缓存
    try {
      const pattern = `cache:user:${username}:*`;
      await this.cache.redisCache.delPattern(pattern);
      
      // 同时清除通用的权限缓存键
      const permissionPattern = `cache:userPermissions:${username}:*`;
      await this.cache.redisCache.delPattern(permissionPattern);
    } catch (error) {
      logger.error('[权限缓存] 清除用户权限缓存失败:', error.message);
      // 降级到清空所有权限缓存
      await this.cache.clear('userPermissions');
    }
  }

  /**
   * 批量清除权限缓存
   * @param {string[]} usernames - 用户名数组
   */
  async clearMultipleUserPermissions(usernames) {
    try {
      for (const username of usernames) {
        await this.clearUserPermissions(username);
      }
    } catch (error) {
      logger.error('[权限缓存] 批量清除用户权限缓存失败:', error.message);
    }
  }

  /**
   * 获取权限缓存统计
   * @returns {Object} 缓存统计信息
   */
  async getPermissionCacheStats() {
    try {
      return await this.cache.get('userPermissions');
    } catch (error) {
      logger.error('[权限缓存] 获取权限缓存统计失败:', error.message);
      return null;
    }
  }
}

/**
 * 性能监控器 - 优化内存使用
 */
class PerformanceMonitor {
  constructor() {
    this.metrics = {
      requests: new Map(),
      slowQueries: [],
      memoryUsage: [],
      totalRequests: 0,
      totalErrors: 0
    };
    
    // 配置限制
    this.config = {
      maxSlowQueries: 50,        // 最多保留50个慢查询
      maxMemoryRecords: 200,     // 最多保留200条内存记录
      slowQueryThreshold: 1000,  // 慢查询阈值(ms)
      maxRequestAge: 5 * 60 * 1000  // 请求最大存活时间(5分钟)
    };
    
    // 定期清理过期请求
    this.startCleanupTimer();
  }

  /**
   * 记录请求开始
   * @param {Express.Request} req - Express请求对象
   */
  startRequest(req) {
    const requestId = req.requestId || 'unknown';
    
    // 只记录关键信息，减少内存占用
    this.metrics.requests.set(requestId, {
      method: req.method,
      url: req.url.length > 200 ? req.url.substring(0, 200) + '...' : req.url,
      startTime: Date.now(),
      ip: req.ip
    });
    
    this.metrics.totalRequests++;
    
    // 定期检查并限制Map大小
    if (this.metrics.requests.size > 1000) {
      this.cleanupOldRequests();
    }
  }

  /**
   * 记录请求结束
   * @param {Express.Request} req - Express请求对象
   * @param {number} statusCode - HTTP状态码
   */
  endRequest(req, statusCode) {
    const requestId = req.requestId || 'unknown';
    const request = this.metrics.requests.get(requestId);
    
    if (request) {
      const duration = Date.now() - request.startTime;
      
      // 记录错误请求
      if (statusCode >= 400) {
        this.metrics.totalErrors++;
      }
      
      // 记录慢查询 - 只保留关键信息
      if (duration > this.config.slowQueryThreshold) {
        this.metrics.slowQueries.push({
          method: request.method,
          url: request.url,
          duration,
          statusCode,
          timestamp: Date.now()  // 使用时间戳而不是字符串，节省内存
        });
        
        // 只保留最近的N个慢查询
        if (this.metrics.slowQueries.length > this.config.maxSlowQueries) {
          this.metrics.slowQueries = this.metrics.slowQueries.slice(-this.config.maxSlowQueries);
        }
      }
      
      this.metrics.requests.delete(requestId);
    }
  }

  /**
   * 记录内存使用情况 - 优化存储格式
   */
  recordMemoryUsage() {
    const memUsage = process.memoryUsage();
    
    // 只记录关键指标，使用更紧凑的格式
    this.metrics.memoryUsage.push({
      t: Date.now(),  // 使用缩写t表示timestamp
      hu: memUsage.heapUsed,  // hu: heapUsed
      ht: memUsage.heapTotal,  // ht: heapTotal
      rs: memUsage.rss  // rs: rss
      // 不记录external，减少内存占用
    });
    
    // 只保留最近的N条记录
    if (this.metrics.memoryUsage.length > this.config.maxMemoryRecords) {
      // 删除最旧的记录，保留最新的
      const toRemove = this.metrics.memoryUsage.length - this.config.maxMemoryRecords;
      this.metrics.memoryUsage.splice(0, toRemove);
    }
  }

  /**
   * 清理过期请求
   */
  cleanupOldRequests() {
    const now = Date.now();
    const maxAge = this.config.maxRequestAge;
    let cleaned = 0;
    
    for (const [id, request] of this.metrics.requests.entries()) {
      if (now - request.startTime > maxAge) {
        this.metrics.requests.delete(id);
        cleaned++;
      }
    }
    
    if (cleaned > 0) {
      console.log(`[性能监控器] 清理了 ${cleaned} 个过期请求`);
    }
  }

  /**
   * 启动定期清理定时器
   */
  startCleanupTimer() {
    // 每30秒清理一次过期请求
    setInterval(() => {
      if (this.metrics.requests.size > 500) {
        this.cleanupOldRequests();
      }
    }, 30000);
  }

  /**
   * 获取性能统计
   * @returns {Object} 性能统计信息
   */
  getStats() {
    // 转换时间戳为ISO字符串，只在获取时转换，减少存储占用
    const recentSlowQueries = this.metrics.slowQueries.slice(-10).map(q => ({
      ...q,
      timestamp: new Date(q.timestamp).toISOString()
    }));
    
    // 转换内存记录的时间戳
    const recentMemoryUsage = this.metrics.memoryUsage.slice(-20).map(m => ({
      timestamp: new Date(m.t).toISOString(),
      heapUsed: m.hu,
      heapTotal: m.ht,
      rss: m.rs
    }));
    
    return {
      activeRequests: this.metrics.requests.size,
      slowQueriesCount: this.metrics.slowQueries.length,
      memoryRecords: this.metrics.memoryUsage.length,
      recentSlowQueries,
      recentMemoryUsage,
      currentMemoryUsage: process.memoryUsage(),
      totalRequests: this.metrics.totalRequests,
      totalErrors: this.metrics.totalErrors,
      errorRate: this.metrics.totalRequests > 0 ? 
        (this.metrics.totalErrors / this.metrics.totalRequests * 100).toFixed(2) + '%' : '0%'
    };
  }
}

// 创建全局实例
const cacheManager = new CacheManager();
const permissionCache = new PermissionCache(cacheManager);
const performanceMonitor = new PerformanceMonitor();

/**
 * 缓存中间件工厂
 * @param {string} cacheName - 缓存名称
 * @param {Function} keyGenerator - 缓存键生成函数
 * @param {number} [ttl] - 生存时间（秒）
 * @returns {Function} 缓存中间件
 */
function cacheMiddleware(cacheName, keyGenerator, ttl = 300) {
  return (req, res, next) => {
    const key = keyGenerator(req);
    const cached = cacheManager.get(cacheName, key);
    
    if (cached !== null) {
      res.set('X-Cache', 'HIT');
      return res.json(cached);
    }
    
    // 保存原始的res.json方法
    const originalJson = res.json;
    
    // 重写res.json方法以缓存响应
    res.json = function(data) {
      if (res.statusCode === 200) {
        cacheManager.set(cacheName, key, data, ttl);
        res.set('X-Cache', 'MISS');
      }
      return originalJson.call(this, data);
    };
    
    next();
  };
}

/**
 * 性能监控中间件
 */
function performanceMiddleware() {
  return (req, res, next) => {
    // 记录请求开始
    performanceMonitor.startRequest(req);
    
    // 监听响应完成
    res.on('finish', () => {
      performanceMonitor.endRequest(req, res.statusCode);
    });
    
    next();
  };
}

/**
 * 内存监控中间件
 */
function memoryMonitorMiddleware() {
  return (req, res, next) => {
    // 每隔一定时间记录内存使用情况
    if (Math.random() < 0.01) { // 1%的概率记录
      performanceMonitor.recordMemoryUsage();
    }
    next();
  };
}

/**
 * 优化的权限检查函数
 * 带有缓存机制
 * @param {Object} user - 用户对象
 * @param {string} permission - 权限类型
 * @param {string} targetPath - 目标路径
 * @param {Function} originalCheckFn - 原始权限检查函数
 * @returns {boolean} 权限检查结果
 */
function cachedPermissionCheck(user, permission, targetPath, originalCheckFn) {
  if (!user || user.role === 'admin') {
    return true;
  }
  
  // 检查缓存
  const cached = permissionCache.getPermission(user.username, permission, targetPath);
  if (cached !== null) {
    return cached;
  }
  
  // 执行原始权限检查
  const result = originalCheckFn(user, permission, targetPath);
  
  // 缓存结果
  permissionCache.setPermission(user.username, permission, targetPath, result);
  
  return result;
}

/**
 * 定期清理任务
 */
function startCleanupTasks() {
  const { logger } = require('../utils/logger');

  // 每10分钟输出一次简化的缓存统计（减少日志量）
  setInterval(() => {
    const stats = cacheManager.getStats();
    // 只输出关键统计信息，避免输出完整的缓存数据
    const summary = {};
    Object.entries(stats).forEach(([name, stat]) => {
      summary[name] = {
        keys: stat.keys,
        hits: stat.hits,
        misses: stat.misses,
        ksize: stat.ksize,
        vsize: stat.vsize
      };
    });
    logger.debug('[缓存统计]', JSON.stringify(summary));
  }, 600000); // 改为每10分钟执行一次

  // 每5分钟记录内存使用情况
  setInterval(() => {
    performanceMonitor.recordMemoryUsage();
    // 只在内存使用超过阈值时记录警告
    const memUsage = process.memoryUsage();
    const heapUsagePercent = memUsage.heapUsed / memUsage.heapTotal;
    if (heapUsagePercent > 0.8) {
      logger.warn('[内存使用率过高]', {
        heapUsed: `${(heapUsagePercent * 100).toFixed(2)}%`,
        heapTotal: `${(memUsage.heapTotal / 1024 / 1024).toFixed(2)}MB`,
        rss: `${(memUsage.rss / 1024 / 1024).toFixed(2)}MB`
      });
    }
  }, 300000);

  // 每小时清理一次临时上传文件
  const fs = require('fs-extra');
  const path = require('path');
  setInterval(() => {
    try {
      const uploadDir = path.join(__dirname, '../uploads');
      if (fs.existsSync(uploadDir)) {
        const files = fs.readdirSync(uploadDir);
        const now = Date.now();
        const maxAge = 60 * 60 * 1000; // 1小时
        let deletedCount = 0;

        files.forEach(file => {
          const filePath = path.join(uploadDir, file);
          try {
            const stats = fs.statSync(filePath);
            if (now - stats.mtime.getTime() > maxAge) {
              fs.unlinkSync(filePath);
              deletedCount++;
            }
          } catch (error) {
            // 静默处理单个文件删除失败，避免产生大量错误日志
          }
        });

        // 只在实际删除了文件时记录日志
        if (deletedCount > 0) {
          logger.info('[清理临时文件]', { deletedCount });
        }
      }
    } catch (error) {
      logger.error('[清理任务出错]', { error: error.message });
    }
  }, 3600000); // 1小时
  
  // 每5分钟清理缓存
  setInterval(() => {
    cacheManager.gc();
  }, 300000); // 5分钟
}

module.exports = {
  // 类
  CacheManager,
  PermissionCache,
  PerformanceMonitor,
  
  // 实例
  cacheManager,
  permissionCache,
  performanceMonitor,
  
  // 中间件
  cacheMiddleware,
  performanceMiddleware,
  memoryMonitorMiddleware,
  
  // 工具函数
  cachedPermissionCheck,
  startCleanupTasks
};