/**
 * 缓存服务 - 统一的缓存管理层
 *
 * 支持多种缓存后端：
 * - 内存缓存 (NodeCache)
 * - Redis缓存 (可选)
 * - 多层缓存策略
 *
 * @author 文件管理系统开发团队
 * @version 1.0.0
 * @since 2024-01-01
 */

const NodeCache = require('node-cache');

// Redis 客户端（遗留分支）：本模块仍是 redis v3 回调式 API
// （redisClient.get(key, cb) / redisClient.connected），与项目实际安装的 redis v5
// 不兼容，创建后也不会自动连接。Redis 缓存统一由 services/RedisCacheManager.js
// （v5 风格，支持 REDIS_HOST/PORT/PASSWORD）提供，此处固定走内存缓存，
// 避免 Docker 环境下产生无效客户端或误连到宿主机 Redis。
// 如需调试遗留分支，显式设置 REDIS_LEGACY_CLIENT=1。
let redisClient = null;
if (process.env.REDIS_LEGACY_CLIENT !== '1') {
  console.log('[CacheService] 使用内存缓存；Redis 缓存由 RedisCacheManager 统一接入');
} else try {
  const redis = require('redis');
  redisClient = redis.createClient({
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    retry_strategy: (options) => {
      if (options.error && options.error.code === 'ECONNREFUSED') {
        console.error('Redis连接失败，使用内存缓存');
        return new Error('Redis连接失败');
      }
      if (options.total_retry_time > 1000 * 60 * 60) {
        console.error('Redis重试时间过长，使用内存缓存');
        return new Error('重试时间过长');
      }
      if (options.attempt > 10) {
        console.error('Redis重试次数过多，使用内存缓存');
        return undefined;
      }
      return Math.min(options.attempt * 100, 3000);
    }
  });

  redisClient.on('error', (err) => {
    console.warn('Redis连接错误，使用内存缓存:', err.message);
    redisClient = null;
  });

  redisClient.on('connect', () => {
    console.log('✅ Redis缓存服务已连接');
  });

} catch (error) {
  console.log('Redis未安装，使用内存缓存');
  redisClient = null;
}

class CacheService {
  constructor() {
    // 多层缓存配置
    this.caches = {
      // 权限缓存 - 5分钟
      permissions: new NodeCache({
        stdTTL: 5 * 60,
        checkperiod: 60,
        maxKeys: 1000
      }),

      // 文件树缓存 - 1分钟
      fileTree: new NodeCache({
        stdTTL: 1 * 60,
        checkperiod: 30,
        maxKeys: 500
      }),

      // 搜索缓存 - 5分钟
      search: new NodeCache({
        stdTTL: 5 * 60,
        checkperiod: 120,
        maxKeys: 200
      }),

      // 配置缓存 - 30分钟
      config: new NodeCache({
        stdTTL: 30 * 60,
        checkperiod: 300,
        maxKeys: 100
      }),

      // 文件列表缓存 - 2分钟
      fileList: new NodeCache({
        stdTTL: 2 * 60,
        checkperiod: 60,
        maxKeys: 300
      }),

      // 用户数据缓存 - 10分钟
      user: new NodeCache({
        stdTTL: 10 * 60,
        checkperiod: 120,
        maxKeys: 200
      })
    };

    // 缓存统计
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      clears: 0
    };

    // 启动统计报告
    this.startStatsReporting();

    console.log('✅ 缓存服务已初始化', {
      redis: redisClient ? '启用' : '禁用',
      caches: Object.keys(this.caches).length
    });
  }

  /**
   * 启动统计报告
   */
  startStatsReporting() {
    setInterval(() => {
      const total = this.stats.hits + this.stats.misses;
      const hitRate = total > 0 ? (this.stats.hits / total * 100).toFixed(2) : 0;

      console.log('📊 缓存统计:', {
        命中率: `${hitRate}%`,
        命中: this.stats.hits,
        缺失: this.stats.misses,
        设置: this.stats.sets,
        删除: this.stats.deletes,
        清理: this.stats.clears
      });
    }, 5 * 60 * 1000); // 每5分钟报告一次
  }

  /**
   * 生成缓存键
   * @param {string} namespace - 命名空间
   * @param {string|Array} key - 键
   * @returns {string} 缓存键
   */
  generateKey(namespace, key) {
    if (Array.isArray(key)) {
      return `${namespace}:${key.join(':')}`;
    }
    return `${namespace}:${key}`;
  }

  /**
   * 获取缓存值
   * @param {string} namespace - 命名空间
   * @param {string|Array} key - 键
   * @returns {Promise<any>} 缓存值
   */
  async get(namespace, key) {
    const cacheKey = this.generateKey(namespace, key);

    try {
      // 先尝试Redis缓存
      if (redisClient && redisClient.connected) {
        const redisValue = await this.getFromRedis(cacheKey);
        if (redisValue !== null) {
          this.stats.hits++;
          return JSON.parse(redisValue);
        }
      }

      // 再尝试内存缓存
      const cache = this.caches[namespace];
      if (cache) {
        const value = cache.get(cacheKey);
        if (value !== undefined) {
          this.stats.hits++;

          // 同步到Redis（如果可用）
          if (redisClient && redisClient.connected) {
            await this.setToRedis(cacheKey, JSON.stringify(value), cache.options.stdTTL);
          }

          return value;
        }
      }

      this.stats.misses++;
      return null;

    } catch (error) {
      console.warn('缓存获取失败:', error.message);
      this.stats.misses++;
      return null;
    }
  }

  /**
   * 设置缓存值
   * @param {string} namespace - 命名空间
   * @param {string|Array} key - 键
   * @param {any} value - 值
   * @param {number} ttl - 过期时间（秒）
   * @returns {Promise<boolean>} 是否成功
   */
  async set(namespace, key, value, ttl = null) {
    const cacheKey = this.generateKey(namespace, key);

    try {
      const cache = this.caches[namespace];
      if (!cache) {
        console.warn(`未知的缓存命名空间: ${namespace}`);
        return false;
      }

      // 设置内存缓存
      const success = cache.set(cacheKey, value, ttl || cache.options.stdTTL);
      if (success) {
        this.stats.sets++;

        // 同步到Redis（如果可用）
        if (redisClient && redisClient.connected) {
          const redisTTL = ttl || cache.options.stdTTL;
          await this.setToRedis(cacheKey, JSON.stringify(value), redisTTL);
        }
      }

      return success;

    } catch (error) {
      console.warn('缓存设置失败:', error.message);
      return false;
    }
  }

  /**
   * 删除缓存值
   * @param {string} namespace - 命名空间
   * @param {string|Array} key - 键
   * @returns {Promise<boolean>} 是否成功
   */
  async delete(namespace, key) {
    const cacheKey = this.generateKey(namespace, key);

    try {
      let deleted = false;

      // 删除内存缓存
      const cache = this.caches[namespace];
      if (cache) {
        deleted = cache.del(cacheKey);
      }

      // 删除Redis缓存
      if (redisClient && redisClient.connected) {
        await this.deleteFromRedis(cacheKey);
      }

      if (deleted) {
        this.stats.deletes++;
      }

      return deleted;

    } catch (error) {
      console.warn('缓存删除失败:', error.message);
      return false;
    }
  }

  /**
   * 清空命名空间缓存
   * @param {string} namespace - 命名空间
   * @returns {Promise<boolean>} 是否成功
   */
  async clear(namespace) {
    try {
      const cache = this.caches[namespace];
      if (cache) {
        cache.flushAll();
        this.stats.clears++;
      }

      // 清空Redis命名空间（异步）
      if (redisClient && redisClient.connected) {
        await this.clearRedisNamespace(namespace);
      }

      return true;

    } catch (error) {
      console.warn('缓存清空失败:', error.message);
      return false;
    }
  }

  /**
   * 检查键是否存在
   * @param {string} namespace - 命名空间
   * @param {string|Array} key - 键
   * @returns {Promise<boolean>} 是否存在
   */
  async has(namespace, key) {
    const cacheKey = this.generateKey(namespace, key);

    try {
      // 检查Redis
      if (redisClient && redisClient.connected) {
        const exists = await this.hasInRedis(cacheKey);
        if (exists) return true;
      }

      // 检查内存缓存
      const cache = this.caches[namespace];
      if (cache) {
        return cache.has(cacheKey);
      }

      return false;

    } catch (error) {
      console.warn('缓存检查失败:', error.message);
      return false;
    }
  }

  /**
   * 获取缓存统计信息
   * @returns {Object} 统计信息
   */
  getStats() {
    const cacheStats = {};

    // 各命名空间统计
    for (const [namespace, cache] of Object.entries(this.caches)) {
      cacheStats[namespace] = {
        keys: cache.keys().length,
        maxKeys: cache.options.maxKeys,
        ttl: cache.options.stdTTL
      };
    }

    return {
      overall: { ...this.stats },
      caches: cacheStats,
      redis: redisClient && redisClient.connected
    };
  }

  /**
   * 获取或设置缓存（缓存未命中时调用函数）
   * @param {string} namespace - 命名空间
   * @param {string|Array} key - 键
   * @param {Function} fn - 获取数据的函数
   * @param {number} ttl - 过期时间
   * @returns {Promise<any>} 缓存值或函数返回值
   */
  async getOrSet(namespace, key, fn, ttl = null) {
    let value = await this.get(namespace, key);

    if (value === null) {
      value = await fn();
      if (value !== null && value !== undefined) {
        await this.set(namespace, key, value, ttl);
      }
    }

    return value;
  }

  /**
   * 批量获取缓存值
   * @param {string} namespace - 命名空间
   * @param {Array} keys - 键数组
   * @returns {Promise<Object>} 键值对对象
   */
  async mget(namespace, keys) {
    const results = {};

    for (const key of keys) {
      results[key] = await this.get(namespace, key);
    }

    return results;
  }

  /**
   * 批量设置缓存值
   * @param {string} namespace - 命名空间
   * @param {Object} keyValues - 键值对对象
   * @param {number} ttl - 过期时间
   * @returns {Promise<boolean>} 是否成功
   */
  async mset(namespace, keyValues, ttl = null) {
    try {
      for (const [key, value] of Object.entries(keyValues)) {
        await this.set(namespace, key, value, ttl);
      }
      return true;
    } catch (error) {
      console.warn('批量设置缓存失败:', error.message);
      return false;
    }
  }

  // Redis辅助方法
  async getFromRedis(key) {
    return new Promise((resolve) => {
      if (!redisClient || !redisClient.connected) {
        resolve(null);
        return;
      }

      redisClient.get(key, (err, reply) => {
        if (err) {
          console.warn('Redis GET失败:', err.message);
          resolve(null);
        } else {
          resolve(reply);
        }
      });
    });
  }

  async setToRedis(key, value, ttl) {
    return new Promise((resolve) => {
      if (!redisClient || !redisClient.connected) {
        resolve(false);
        return;
      }

      if (ttl) {
        redisClient.setex(key, ttl, value, (err, reply) => {
          if (err) {
            console.warn('Redis SETEX失败:', err.message);
            resolve(false);
          } else {
            resolve(reply === 'OK');
          }
        });
      } else {
        redisClient.set(key, value, (err, reply) => {
          if (err) {
            console.warn('Redis SET失败:', err.message);
            resolve(false);
          } else {
            resolve(reply === 'OK');
          }
        });
      }
    });
  }

  async deleteFromRedis(key) {
    return new Promise((resolve) => {
      if (!redisClient || !redisClient.connected) {
        resolve(false);
        return;
      }

      redisClient.del(key, (err, reply) => {
        if (err) {
          console.warn('Redis DEL失败:', err.message);
          resolve(false);
        } else {
          resolve(reply > 0);
        }
      });
    });
  }

  async hasInRedis(key) {
    return new Promise((resolve) => {
      if (!redisClient || !redisClient.connected) {
        resolve(false);
        return;
      }

      redisClient.exists(key, (err, reply) => {
        if (err) {
          console.warn('Redis EXISTS失败:', err.message);
          resolve(false);
        } else {
          resolve(reply === 1);
        }
      });
    });
  }

  async clearRedisNamespace(namespace) {
    return new Promise((resolve) => {
      if (!redisClient || !redisClient.connected) {
        resolve(false);
        return;
      }

      // 使用SCAN命令删除命名空间下的所有键
      const pattern = `${namespace}:*`;
      const keys = [];

      const scanAndDelete = (cursor) => {
        redisClient.scan(cursor, 'MATCH', pattern, 'COUNT', 100, (err, reply) => {
          if (err) {
            console.warn('Redis SCAN失败:', err.message);
            resolve(false);
            return;
          }

          const [nextCursor, foundKeys] = reply;
          keys.push(...foundKeys);

          if (nextCursor === '0') {
            // 扫描完成，批量删除
            if (keys.length > 0) {
              redisClient.del(keys, (delErr, delReply) => {
                if (delErr) {
                  console.warn('Redis批量删除失败:', delErr.message);
                  resolve(false);
                } else {
                  console.log(`已删除Redis缓存: ${delReply} 个键`);
                  resolve(true);
                }
              });
            } else {
              resolve(true);
            }
          } else {
            scanAndDelete(nextCursor);
          }
        });
      };

      scanAndDelete('0');
    });
  }

  /**
   * 关闭缓存服务
   */
  async close() {
    if (redisClient && redisClient.connected) {
      redisClient.quit();
    }

    for (const cache of Object.values(this.caches)) {
      cache.close();
    }

    console.log('✅ 缓存服务已关闭');
  }
}

// 创建全局缓存服务实例
const cacheService = new CacheService();

module.exports = cacheService;
