/**
 * 搜索结果缓存服务（Redis + 内存降级）
 *
 * 用途：
 * - 将前台流式搜索的结果按 (用户名 + 搜索路径 + 关键词 + 搜索类型) 作为 key 缓存到 Redis
 * - 短期内重复执行相同搜索时立即命中，跳过磁盘扫描，节省 CPU/IO 资源
 * - Redis 不可用时通过 RedisCacheManager 自动降级到内存缓存
 *
 * 与 TaskManager 任务的区别：
 * - TaskManager 任务用于「超长搜索转后台」场景，结果存 MongoDB / 任务文件，长期保留
 * - 本服务是「快速命中缓存」，用于加速相同条件的重复搜索，TTL 到期自动释放
 * - 两者互不影响，可并存
 */

const crypto = require('crypto');
const redisCacheManager = require('./RedisCacheManager');
const { logger } = require('../utils/logger');

class SearchCacheService {
    constructor() {
        this.cacheName = 'searchCache';
        // 缓存默认 TTL：30 分钟，足以覆盖用户的「短期重复搜索」场景
        // 同时也避免长期占用 Redis 空间
        this.defaultTTL = 30 * 60; // 秒
    }

    /**
     * 生成稳定缓存 key
     * 同用户 + 同搜索类型 + 同关键词 + 同服务器搜索目录集合 → 同一个 key
     * @param {Object} params
     * @param {string} params.username
     * @param {string} params.searchPattern
     * @param {string} [params.searchType='all']
     * @param {string[]} [params.searchDirs] - 服务器侧搜索目录列表（数组会先排序，保证路径顺序无关）
     * @returns {string}
     */
    generateKey(params) {
        const {
            username,
            searchPattern,
            searchType = 'all',
            searchDirs = []
        } = params || {};

        const normalizedKeyword = String(searchPattern || '').trim().toLowerCase();
        const normalizedType = String(searchType || 'all').toLowerCase();
        const sortedDirs = Array.isArray(searchDirs)
            ? [...searchDirs].map(d => String(d || '').trim()).filter(Boolean).sort()
            : [];

        const raw = [username || '', normalizedType, normalizedKeyword, ...sortedDirs].join('|');
        const hash = crypto.createHash('sha1').update(raw).digest('hex').slice(0, 16);

        return `u=${username || 'anonymous'}|t=${normalizedType}|k=${hash}`;
    }

    /**
     * 查询缓存
     * @param {Object} params - 同 generateKey
     * @returns {Promise<Object|null>} 命中返回 {items, totalCount, truncated, duration, cachedAt, params}；未命中返回 null
     */
    async lookup(params) {
        try {
            const key = this.generateKey(params);
            const cached = await redisCacheManager.get(this.cacheName, key);
            if (cached && Array.isArray(cached.items)) {
                logger.debug('[SearchCache] 命中: key=%s, items=%d', key, cached.items.length);
                return cached;
            }
            return null;
        } catch (error) {
            logger.warn('[SearchCache] 查询失败，降级为空（不影响搜索流程）:', error.message);
            return null;
        }
    }

    /**
     * 写入缓存
     * @param {Object} params - 同 generateKey + searchPath（保存到 payload 里便于回溯）
     * @param {Array} items - 搜索结果数组
     * @param {Object} meta - { truncated, duration }
     * @returns {Promise<boolean>}
     */
    async store(params, items, meta = {}) {
        try {
            if (!Array.isArray(items) || items.length === 0) {
                // 空结果不缓存，避免占用空间且下次也大概率仍是空（文件可能动态变化，但保守起见不缓存）
                return false;
            }

            const key = this.generateKey(params);
            const payload = {
                params: {
                    searchPath: params.searchPath || 'root',
                    searchPattern: params.searchPattern,
                    searchType: params.searchType || 'all'
                },
                items: items,
                totalCount: items.length,
                truncated: !!meta.truncated,
                duration: meta.duration || 0,
                cachedAt: new Date().toISOString()
            };

            const ok = await redisCacheManager.set(this.cacheName, key, payload, this.defaultTTL);
            if (ok) {
                logger.info('[SearchCache] 写入: key=%s, items=%d, ttl=%ds',
                    key, items.length, this.defaultTTL);
            }
            return ok;
        } catch (error) {
            logger.warn('[SearchCache] 写入失败（不影响搜索流程）:', error.message);
            return false;
        }
    }

    /**
     * 手动清空缓存（管理员调试用）
     */
    async clear() {
        try {
            await redisCacheManager.clear(this.cacheName);
            logger.info('[SearchCache] 缓存已清空');
            return true;
        } catch (error) {
            logger.warn('[SearchCache] 清空失败:', error.message);
            return false;
        }
    }
}

module.exports = new SearchCacheService();