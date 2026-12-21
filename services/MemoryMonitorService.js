/**
 * 内存监控服务
 * 提供实时的内存监控、告警和自动清理功能
 */

const { logger } = require('../utils/logger');
const { cacheManager, performanceMonitor, PerformanceMonitor } = require('../middleware/performance');

class MemoryMonitorService {
  constructor() {
    this.config = {
      // 内存阈值（MB）
      warningThreshold: 300,    // 警告阈值
      criticalThreshold: 500,   // 严重阈值
      maxThreshold: 800,        // 最大阈值
      
      // 检查间隔
      checkInterval: 30000,     // 30秒检查一次
      detailedCheckInterval: 60000, // 1分钟详细检查
      
      // 自动清理配置
      autoCleanup: {
        enabled: true,
        minInterval: 5 * 60 * 1000, // 最小清理间隔5分钟
        lastCleanupTime: 0
      },
      
      // 告警配置
      alerts: {
        enabled: true,
        cooldown: 10 * 60 * 1000, // 10分钟冷却时间
        lastAlertTime: 0
      }
    };
    
    this.stats = {
      checkCount: 0,
      warningCount: 0,
      criticalCount: 0,
      cleanupCount: 0
    };
    
    this.isRunning = false;
  }
  
  /**
   * 启动内存监控
   */
  start() {
    if (this.isRunning) {
      logger.warn('[内存监控] 已经启动');
      return;
    }
    
    logger.info('[内存监控] 启动内存监控服务');
    this.isRunning = true;
    
    // 定期检查内存使用
    this.checkInterval = setInterval(() => {
      this.checkMemoryUsage();
    }, this.config.checkInterval);
    
    // 详细检查（包括缓存统计）
    this.detailedCheckInterval = setInterval(() => {
      this.checkMemoryUsageDetailed();
    }, this.config.detailedCheckInterval);
    
    // 初始检查
    this.checkMemoryUsage();
  }
  
  /**
   * 停止内存监控
   */
  stop() {
    if (!this.isRunning) {
      return;
    }
    
    logger.info('[内存监控] 停止内存监控服务');
    this.isRunning = false;
    
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
    }
    
    if (this.detailedCheckInterval) {
      clearInterval(this.detailedCheckInterval);
    }
  }
  
  /**
   * 检查内存使用情况
   */
  checkMemoryUsage() {
    try {
      this.stats.checkCount++;
      
      const memUsage = process.memoryUsage();
      const heapUsedMB = memUsage.heapUsed / 1024 / 1024;
      const rssMB = memUsage.rss / 1024 / 1024;
      const heapUsagePercent = (memUsage.heapUsed / memUsage.heapTotal * 100).toFixed(1);
      
      // 检查是否超过阈值
      let level = 'normal';
      if (heapUsedMB >= this.config.maxThreshold) {
        level = 'max';
        this.stats.criticalCount++;
      } else if (heapUsedMB >= this.config.criticalThreshold) {
        level = 'critical';
        this.stats.criticalCount++;
      } else if (heapUsedMB >= this.config.warningThreshold) {
        level = 'warning';
        this.stats.warningCount++;
      }
      
      // 记录内存使用（只记录异常和定期采样）
      if (level !== 'normal' || this.stats.checkCount % 10 === 0) {
        logger.info('[内存监控]', {
          heapUsed: `${heapUsedMB.toFixed(1)}MB`,
          heapTotal: `${(memUsage.heapTotal / 1024 / 4).toFixed(1)}MB`,
          rss: `${rssMB.toFixed(1)}MB`,
          heapUsage: `${heapUsagePercent}%`,
          level
        });
      }
      
      // 根据级别采取不同措施
      switch (level) {
        case 'max':
          this.handleMaxMemory();
          break;
        case 'critical':
          this.handleCriticalMemory();
          break;
        case 'warning':
          this.handleWarningMemory();
          break;
      }
      
      return {
        heapUsedMB,
        rssMB,
        heapUsagePercent,
        level
      };
    } catch (error) {
      logger.error('[内存监控] 检查内存失败', error.message);
      return null;
    }
  }
  
  /**
   * 详细内存检查（包括缓存统计）
   */
  checkMemoryUsageDetailed() {
    try {
      const memoryCheck = this.checkMemoryUsage();
      if (!memoryCheck) return;
      
  // 获取缓存统计
  const cacheStats = cacheManager.getStats();
  const cacheSizes = cacheManager.getSize();
      
      // 获取性能监控器统计
      const perfStats = performanceMonitor.getStats();
      
      // 获取SSE连接数（如果有）
      let sseConnections = 0;
      if (global.progressConnections) {
        sseConnections = global.progressConnections.size || 0;
      }
      
      logger.info('[内存监控-详细]', {
        memory: {
          heapUsed: `${memoryCheck.heapUsedMB.toFixed(1)}MB`,
          rss: `${memoryCheck.rssMB.toFixed(1)}MB`,
          heapUsage: `${memoryCheck.heapUsagePercent}%`
        },
        caches: {
          sizes: cacheSizes,
          stats: cacheStats
        },
        performance: {
          activeRequests: perfStats.activeRequests,
          slowQueries: perfStats.slowQueriesCount
        },
        sseConnections
      });
      
      // 检查缓存是否过大
      this.checkCacheSizes(cacheSizes);
      
    } catch (error) {
      logger.error('[内存监控] 详细检查失败', error.message);
    }
  }
  
  /**
   * 检查缓存大小
   */
  checkCacheSizes(cacheSizes) {
    const warnings = [];
    
    for (const [cacheName, info] of Object.entries(cacheSizes)) {
      if (info.keys > 5000) {
        warnings.push(`${cacheName}: ${info.keys}键`);
      }
    }
    
    if (warnings.length > 0) {
      logger.warn('[内存监控] 缓存过大', warnings.join(', '));
    }
  }
  
  /**
   * 处理警告级别内存使用
   */
  handleWarningMemory() {
    logger.warn('[内存监控] 内存使用达到警告阈值');
    
    // 触发垃圾回收（如果可用）
    if (global.gc) {
      logger.info('[内存监控] 触发垃圾回收');
      global.gc();
    }
  }
  
  /**
   * 处理严重级别内存使用
   */
  handleCriticalMemory() {
    logger.error('[内存监控] 内存使用达到严重阈值');
    
    // 发送告警（遵守冷却时间）
    if (this.canSendAlert()) {
      this.sendAlert('critical', '内存使用达到严重阈值');
    }
    
    // 执行清理操作
    this.performCleanup('critical');
  }
  
  /**
   * 处理最大级别内存使用
   */
  handleMaxMemory() {
    logger.error('[内存监控] 内存使用达到最大阈值，执行紧急清理');
    
    // 发送告警
    if (this.canSendAlert()) {
      this.sendAlert('max', '内存使用达到最大阈值，执行紧急清理');
    }
    
    // 执行紧急清理
    this.performCleanup('max');
    
    // 考虑重启进程（如果是集群环境）
    // this.restartProcess();
  }
  
  /**
   * 执行清理操作
   */
  performCleanup(level = 'normal') {
    const now = Date.now();
    
    // 检查清理间隔
    if (now - this.config.autoCleanup.lastCleanupTime < this.config.autoCleanup.minInterval) {
      logger.info('[内存监控] 清理间隔未到，跳过清理');
      return;
    }
    
    logger.info('[内存监控] 执行内存清理', { level });
    this.config.autoCleanup.lastCleanupTime = now;
    this.stats.cleanupCount++;
    
    try {
      // 1. 清理缓存
      cacheManager.gc();
      cacheManager.flush('userPermissions'); // 清空权限缓存
      
      // 2. 触发垃圾回收
      if (global.gc) {
        global.gc();
      }
      
      // 3. 清理性能监控数据
      performanceMonitor.recordMemoryUsage = function() {
        // 临时替换为空函数，减少监控本身的开销
      };
      
      setTimeout(() => {
        // 恢复内存记录
        performanceMonitor.recordMemoryUsage = PerformanceMonitor.prototype.recordMemoryUsage;
      }, 30000);
      
      logger.info('[内存监控] 清理完成');
      
      // 清理后再次检查内存
      setTimeout(() => {
        const afterCleanup = this.checkMemoryUsage();
        if (afterCleanup) {
          logger.info('[内存监控] 清理后内存', {
            heapUsed: `${afterCleanup.heapUsedMB.toFixed(1)}MB`,
            level: afterCleanup.level
          });
        }
      }, 5000);
      
    } catch (error) {
      logger.error('[内存监控] 清理失败', error.message);
    }
  }
  
  /**
   * 是否可以发送告警（检查冷却时间）
   */
  canSendAlert() {
    if (!this.config.alerts.enabled) return false;
    
    const now = Date.now();
    const cooldown = this.config.alerts.cooldown;
    const lastAlert = this.config.alerts.lastAlertTime;
    
    if (now - lastAlert > cooldown) {
      this.config.alerts.lastAlertTime = now;
      return true;
    }
    
    return false;
  }
  
  /**
   * 发送告警
   */
  sendAlert(level, message) {
    // 这里可以实现具体的告警逻辑，如：
    // - 发送邮件
    // - 发送钉钉/企业微信消息
    // - 记录到告警系统
    
    logger.error('[内存监控-告警]', {
      level,
      message,
      timestamp: new Date().toISOString()
    });
  }
  
  /**
   * 获取监控统计
   */
  getStats() {
    return {
      ...this.stats,
      isRunning: this.isRunning,
      config: {
        warningThreshold: this.config.warningThreshold,
        criticalThreshold: this.config.criticalThreshold,
        maxThreshold: this.config.maxThreshold
      }
    };
  }
  
  /**
   * 获取当前内存使用
   */
  getCurrentMemory() {
    const memUsage = process.memoryUsage();
    return {
      heapUsed: memUsage.heapUsed / 1024 / 1024,
      heapTotal: memUsage.heapTotal / 1024 / 1024,
      rss: memUsage.rss / 1024 / 1024,
      heapUsage: (memUsage.heapUsed / memUsage.heapTotal * 100).toFixed(1)
    };
  }
}

// 创建单例
const memoryMonitorService = new MemoryMonitorService();

module.exports = memoryMonitorService;