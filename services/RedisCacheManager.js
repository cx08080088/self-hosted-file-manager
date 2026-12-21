/**
 * Redis缓存管理器
 * 提供Redis缓存功能，如果Redis不可用则降级到内存缓存
 */

const NodeCache = require('node-cache');
const logUtil = require('../utils/logger');
// 导出文件中包含 logger 实例；某些位置直接使用了 `logger`，添加解构以避免 no-undef 报错
const { logger } = require('../utils/logger');

class RedisCacheManager {
  constructor(options = {}) {
    console.log('[RedisCacheManager] Constructor called');
    this.redisAvailable = false;
    // maxKeys：Redis 故障时所有缓存降级到这里，加容量上限防止无界增长
    this.memoryCache = new NodeCache({ stdTTL: 600, checkperiod: 120, maxKeys: 5000 });
    this.cacheStats = {
      hits: 0,
      misses: 0,
      keys: 0
    };
    this.initialized = false;
    this.initializing = false;
    this.testMode = options.testMode || false; // 测试模式
    
    // 尝试连接Redis（测试模式下不自动连接）
    if (!this.testMode) {
      this.initialize();
    }
  }
  
  async initialize() {
    console.log('[RedisCacheManager] initialize called');

    // 外部 Redis 需要认证或本机未部署 Redis 时，可显式关闭，
    // 直接使用内存缓存，避免 NOAUTH 反复重连与未处理 Promise 拒绝。
    if (process.env.REDIS_DISABLED === '1') {
      this.redisAvailable = false;
      this.initialized = true;
      this.initializing = false;
      console.log('[RedisCacheManager] REDIS_DISABLED=1，使用内存缓存');
      return;
    }

    // 防止重复初始化
    if (this.initialized) {
      console.log('[RedisCacheManager] already initialized');
      return;
    }
    
    // 防止并发初始化
    if (this.initializing) {
      console.log('[RedisCacheManager] already initializing, waiting...');
      // 等待当前初始化完成
      while (this.initializing) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      return;
    }
    
    this.initializing = true;
    
    try {
      // 检查Redis依赖
      const redis = require('redis');
      console.log('[RedisCacheManager] redis module loaded');
      
      // 优化的重连策略
      const reconnectStrategy = (retries, delay) => {
        const maxRetries = process.env.REDIS_MAX_RETRIES || 5;
        const baseDelay = process.env.REDIS_BASE_DELAY || 100;
        const maxDelay = process.env.REDIS_MAX_DELAY || 5000;
        
        console.log(`[RedisCacheManager] 重连尝试 ${retries + 1}/${maxRetries}, 延迟 ${delay}ms`);
        
        if (retries >= maxRetries) {
          console.warn('[RedisCacheManager] Redis连接失败，已达到最大重试次数');
          this.redisAvailable = false;
          // 改为断开连接而不是返回false，避免客户端持续尝试
          this.redisClient?.quit();
          return new Error('达到最大重试次数，停止重连');
        }
        
        // 指数退避算法
        const calculatedDelay = Math.min(baseDelay * Math.pow(2, retries), maxDelay);
        console.log(`[RedisCacheManager] 下次重连延迟: ${calculatedDelay}ms`);
        
        return calculatedDelay;
      };
      
      // Docker 部署由 Compose 注入 REDIS_HOST / REDIS_PORT / REDIS_PASSWORD。
      // redis v5 的密码是顶层选项（不是 socket 内的），缺失会导致 NOAUTH 反复重连。
      this.redisClient = redis.createClient({
        socket: {
            host: process.env.REDIS_HOST || 'localhost',
            port: Number(process.env.REDIS_PORT) || 6379,
            reconnectStrategy: reconnectStrategy,
            // 连接超时设置
            connectionTimeout: 5000,
            // 网络超时设置
            readyTimeout: 5000
        },
        // Redis requirepass / ACL 认证；未设置时保持匿名连接（兼容旧部署）
        password: process.env.REDIS_PASSWORD || undefined,
        // 命令超时设置
        commandTimeout: 3000,
        // 启用 keep-alive
        enableReadyCheck: true,
        // 连接名称标识
        name: 'file-manager-cache'
      });
      
      // 改进的错误处理
      this.redisClient.on('error', (err) => {
        console.error(`[RedisCacheManager] Redis客户端错误:`, err.message);
        this.redisAvailable = false;
        
        // 记录详细的错误信息用于调试
        if (err.code === 'ECONNREFUSED') {
          console.warn('[RedisCacheManager] Redis服务器拒绝连接，请检查Redis服务是否运行');
        } else if (err.code === 'ENOTFOUND') {
          console.warn('[RedisCacheManager] Redis主机地址解析失败，请检查REDIS_HOST配置');
        } else {
          console.warn(`[RedisCacheManager] Redis未知错误: ${err.code}`);
        }
      });
      
      this.redisClient.on('connect', () => {
        console.log('[RedisCacheManager] Redis连接成功');
        this.redisAvailable = true;
      });
      
      this.redisClient.on('ready', () => {
        console.log('[RedisCacheManager] Redis准备就绪');
        this.redisAvailable = true;
      });
      
      this.redisClient.on('reconnecting', (delay) => {
        console.log(`[RedisCacheManager] Redis正在重连，延迟 ${delay}ms`);
        this.redisAvailable = false;
      });
      
      this.redisClient.on('end', () => {
        console.log('[RedisCacheManager] Redis连接已关闭');
        this.redisAvailable = false;
      });
      
      console.log('[RedisCacheManager] 正在连接到Redis...');
      await this.redisClient.connect();
      console.log('[RedisCacheManager] Redis连接完成');
      
      // 连接成功后测试
      try {
        await this.redisClient.ping();
        console.log('[RedisCacheManager] Redis连接测试成功');
      } catch (pingError) {
        console.error('[RedisCacheManager] Redis连接测试失败:', pingError.message);
        throw pingError;
      }
      
      this.initialized = true;
      console.log('[RedisCacheManager] initialization completed, redisAvailable:', this.redisAvailable);
    } catch (error) {
      console.warn('[RedisCacheManager] Redis initialization failed:', error.message);
      if (logUtil.logger && logUtil.logger.warn) {
        logUtil.logger.warn('Redis初始化失败，使用内存缓存:', error.message);
      } else {
        console.warn('Redis初始化失败，使用内存缓存:', error.message);
      }
      this.redisAvailable = false;
      this.initialized = true; // 即使失败也标记为已初始化，避免重复尝试
    } finally {
      this.initializing = false;
    }
  }
  
  async get(cacheName, key) {
    const fullKey = `${cacheName}:${key}`;
    
    if (this.redisAvailable && this.redisClient) {
      try {
        const value = await this.redisClient.get(fullKey);
        if (value !== null) {
          this.cacheStats.hits++;
          return JSON.parse(value);
        }
      } catch (error) {
        if (logger && logger.error) {
          logger.error('Redis获取失败，降级到内存缓存:', error.message);
        } else {
          console.error('Redis获取失败，降级到内存缓存:', error.message);
        }
        this.redisAvailable = false;
      }
    }
    
    // 降级到内存缓存
    this.cacheStats.misses++;
    return this.memoryCache.get(fullKey) || null;
  }
  
  async set(cacheName, key, value, ttl = 300) {
    const fullKey = `${cacheName}:${key}`;
    const serializedValue = JSON.stringify(value);
    
    if (this.redisAvailable && this.redisClient) {
      try {
        await this.redisClient.set(fullKey, serializedValue, { EX: ttl });
        this.cacheStats.keys++;
        return true;
      } catch (error) {
        if (logger && logger.error) {
          logger.error('Redis设置失败，降级到内存缓存:', error.message);
        } else {
          console.error('Redis设置失败，降级到内存缓存:', error.message);
        }
        this.redisAvailable = false;
      }
    }
    
    // 降级到内存缓存
    this.memoryCache.set(fullKey, value, ttl);
    this.cacheStats.keys++;
    return true;
  }
  
  async del(cacheName, key) {
    const fullKey = `${cacheName}:${key}`;
    
    if (this.redisAvailable && this.redisClient) {
      try {
        await this.redisClient.del(fullKey);
        this.cacheStats.keys--;
        return true;
      } catch (error) {
        if (logger && logger.error) {
          logger.error('Redis删除失败，降级到内存缓存:', error.message);
        } else {
          console.error('Redis删除失败，降级到内存缓存:', error.message);
        }
        this.redisAvailable = false;
      }
    }
    
    // 降级到内存缓存
    const deleted = this.memoryCache.del(fullKey);
    if (deleted) this.cacheStats.keys--;
    return deleted;
  }
  
  async clear(cacheName) {
    if (this.redisAvailable && this.redisClient) {
      try {
        // 删除所有以cacheName:开头的键
        const keys = await this.redisClient.keys(`${cacheName}:*`);
        if (keys.length > 0) {
          await this.redisClient.del(keys);
        }
        return true;
      } catch (error) {
        if (logger && logger.error) {
          logger.error('Redis清空失败，降级到内存缓存:', error.message);
        } else {
          console.error('Redis清空失败，降级到内存缓存:', error.message);
        }
        this.redisAvailable = false;
      }
    }
    
    // 降级到内存缓存：无法按前缀删除，所以清空所有缓存
    this.memoryCache.flushAll();
    this.cacheStats.keys = 0;
    return true;
  }
  
  async clearAll() {
    if (this.redisAvailable && this.redisClient) {
      try {
        await this.redisClient.flushAll();
        this.cacheStats.keys = 0;
        return true;
      } catch (error) {
        if (logger && logger.error) {
          logger.error('Redis清空所有失败:', error.message);
        } else {
          console.error('Redis清空所有失败:', error.message);
        }
      }
    }
    
    this.memoryCache.flushAll();
    this.cacheStats.keys = 0;
    return true;
  }
  
  async getStats() {
    console.log('[RedisCacheManager] getStats called, redisAvailable:', this.redisAvailable);
    return {
      useRedis: this.redisAvailable,
      caches: {
        default: {
          keys: this.cacheStats.keys,
          hits: this.cacheStats.hits,
          misses: this.cacheStats.misses,
          ksize: 0,
          vsize: 0
        }
      }
    };
  }
  
  async delPattern(pattern) {
    if (this.redisAvailable && this.redisClient) {
      try {
        const keys = await this.redisClient.keys(pattern);
        if (keys.length > 0) {
          await this.redisClient.del(keys);
        }
        return true;
      } catch (error) {
        if (logger && logger.error) {
          logger.error('Redis模式删除失败:', error.message);
        } else {
          console.error('Redis模式删除失败:', error.message);
        }
      }
    }
    return false;
  }
}

// 导出单例实例
module.exports = new RedisCacheManager();