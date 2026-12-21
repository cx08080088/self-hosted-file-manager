/**
 * 搜索控制器 - 处理文件搜索相关的业务逻辑
 *
 * 功能概述：
 * - 文件名搜索
 * - 快速搜索评估
 * - 流式搜索
 * - 搜索结果缓存
 *
 * @author 文件管理系统开发团队
 * @version 1.0.0
 * @since 2024-01-01
 */

const fs = require('fs-extra');
const path = require('path');
const iconv = require('iconv-lite');
const { hasPermission, getBrowsableDirectories } = require('../utils/permissions');
const pathManager = require('../utils/path-manager');
const { handleApiError, successResponse } = require('../middleware/error-handler');
const { logger } = require('../utils/logger');
const searchCacheService = require('../services/SearchCacheService');

class SearchController {
  constructor() {
    // 搜索缓存
    this.searchCache = new Map();
    this.CACHE_TTL = 5 * 60 * 1000; // 5分钟缓存

    // 清理过期缓存
    this.startCacheCleanup();

    // 读取应用配置
    this.appConfig = {
      hiddenDirectories: [],
      hiddenFiles: []
    };
    this.loadAppConfig();
  }

  /**
   * 加载应用配置
   */
  loadAppConfig() {
    try {
      const configPath = path.join(__dirname, '../config/app.json');
      if (fs.existsSync(configPath)) {
        const configData = fs.readFileSync(configPath, 'utf8');
        this.appConfig = JSON.parse(configData);
      }
    } catch (error) {
      logger.error('加载搜索控制器配置失败:', error);
    }
  }

  /**
   * 启动缓存清理任务
   */
  startCacheCleanup() {
    // 存储定时器引用，以便可以停止
    this.cacheCleanupInterval = setInterval(() => {
      try {
        const now = Date.now();
        let deletedCount = 0;
        
        // 清理过期缓存
        for (const [key, value] of this.searchCache.entries()) {
          if (now - value.timestamp > this.CACHE_TTL) {
            this.searchCache.delete(key);
            deletedCount++;
          }
        }
        
        // 如果缓存过大，强制清理最旧的缓存（防止内存泄漏）
        const MAX_CACHE_SIZE = 1000; // 最大缓存条目数
        if (this.searchCache.size > MAX_CACHE_SIZE) {
          const entries = Array.from(this.searchCache.entries());
          entries.sort((a, b) => a[1].timestamp - b[1].timestamp); // 按时间戳排序
          const toDelete = entries.slice(0, this.searchCache.size - MAX_CACHE_SIZE);
          toDelete.forEach(([key]) => {
            this.searchCache.delete(key);
            deletedCount++;
          });
        }
        
        if (deletedCount > 0) {
          logger.debug(`清理搜索缓存: 删除 ${deletedCount} 条过期记录`);
        }
      } catch (error) {
        logger.error('清理搜索缓存失败:', error);
      }
    }, this.CACHE_TTL);
  }

  /**
   * 停止缓存清理任务
   */
  stopCacheCleanup() {
    if (this.cacheCleanupInterval) {
      clearInterval(this.cacheCleanupInterval);
      this.cacheCleanupInterval = null;
      logger.info('搜索缓存清理任务已停止');
    }
  }

  /**
   * 清空所有缓存
   */
  clearCache() {
    this.searchCache.clear();
    logger.info('搜索缓存已清空');
  }

  /**
   * 快速搜索评估
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async quickSearch(req, res) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json(successResponse(null, '未登录'));
      }

      const keyword = req.query.q || req.query.keyword;
      const searchPath = req.query.path;
      const quick = req.query.quick === 'true';

      if (!keyword) {
        return res.json(successResponse([]));
      }

      logger.info('执行快速搜索: keyword=%s, user=%s, path=%s', keyword, user.username, searchPath || 'all');

      let searchDirs = [];

      // 如果指定了搜索路径，将其映射到服务器路径
      if (searchPath) {
        try {
          const searchDir = pathManager.mapClientToServer(searchPath, user);

          // 检查目录是否存在
          if (!fs.existsSync(searchDir)) {
            return res.status(404).json(successResponse(null, '搜索目录不存在'));
          }

          // 检查用户是否有权限访问该目录
          if (!hasPermission(user, 'browse', searchDir)) {
            return res.status(403).json(successResponse(null, '无权访问该目录'));
          }

          searchDirs = [searchDir];
        } catch (error) {
          console.error('路径映射失败:', error);
          searchDirs = getBrowsableDirectories(user);
        }
      } else {
        searchDirs = getBrowsableDirectories(user);
      }

      if (searchDirs.length === 0) {
        return res.json(successResponse([]));
      }

      // 执行快速搜索
      const results = [];
      const maxResults = quick ? 200 : 500; // 快速搜索限制结果数量
      

      for (const searchDir of searchDirs) {
        if (!fs.existsSync(searchDir)) continue;

        // 递归搜索文件
        // 注意：由于searchDirs已经过权限检查，所有子目录和文件都有浏览权限，无需再次检查
  const searchInDir = (dir, baseRelativePath = '') => {
          try {
            const items = fs.readdirSync(dir);

            for (const item of items) {
              if (results.length >= maxResults) return true; // 达到最大数量，停止搜索

              const itemPath = path.join(dir, item);
              const relativePath = baseRelativePath ? path.join(baseRelativePath, item) : item;

              try {
                const stats = fs.statSync(itemPath);

                // 检查文件名是否匹配关键词
                if (item.toLowerCase().includes(keyword.toLowerCase())) {
                  const clientPath = pathManager.mapServerToClient(itemPath);
                  const parentPath = stats.isDirectory() ? (clientPath) : path.dirname(clientPath || itemPath);
                  results.push({
                    name: item,
                    path: clientPath,
                    parentPath: parentPath, // 添加父目录路径
                    type: stats.isDirectory() ? 'directory' : 'file',
                    size: stats.size,
                    modified: stats.mtime,
                    relativePath: relativePath
                  });
                }

                // 如果是目录且未达到最大数量，递归搜索
                // 不需要权限检查，因为搜索目录已经过权限验证
                if (stats.isDirectory() && results.length < maxResults) {
                  if (searchInDir(itemPath, relativePath)) {
                    return true; // 子目录已达到最大数量，停止搜索
                  }
                }
              } catch (statError) {
                // 忽略无法访问的文件
                console.warn('无法访问文件:', itemPath, statError.message);
              }
            }
          } catch (readError) {
            console.warn('无法读取目录:', dir, readError.message);
          }

          return false; // 继续搜索其他目录
        };

        // 开始搜索
        if (searchInDir(searchDir)) {
          break; // 达到最大结果数，停止搜索其他目录
        }
      }

      res.json(successResponse({
        data: results,
        summary: {
          totalResults: results.length,
          searchDirs: searchDirs.length,
          isQuick: quick
        }
      }));

    } catch (error) {
      console.error('快速搜索失败:', error);
      return handleApiError(res, error, '快速搜索');
    }
  }

  /**
   * 普通文件搜索（支持缓存）
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async searchFiles(req, res) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json(successResponse(null, '未登录'));
      }

      const keyword = req.query.keyword;
      const searchPath = req.query.path;

      if (!keyword) {
        return res.json([]);
      }

      let searchDirs = [];

      // 如果指定了搜索路径，将其映射到服务器路径
      if (searchPath) {
        try {
          const searchDir = pathManager.mapClientToServer(searchPath, user);
          console.log('搜索路径参数:', searchPath, '映射到服务器路径:', searchDir);

          // 检查目录是否存在
          if (!fs.existsSync(searchDir)) {
            console.warn('搜索目录不存在:', searchDir);
            return res.status(404).json(successResponse(null, '搜索目录不存在'));
          }

          // 检查用户是否有权限访问该目录
          if (!hasPermission(user, 'browse', searchDir)) {
            return res.status(403).json(successResponse(null, '无权访问该目录'));
          }

          searchDirs = [searchDir];
        } catch (error) {
          console.error('路径映射失败:', error);
          // 如果路径映射失败，使用权限范围内的目录
          searchDirs = getBrowsableDirectories(user);
        }
      } else {
        // 未指定搜索路径时，在用户有权限的所有目录中搜索
        searchDirs = getBrowsableDirectories(user);
        console.log('未指定搜索路径，在用户权限目录中搜索:', searchDirs);
      }

      // 如果没有可搜索的目录，返回空结果
      if (searchDirs.length === 0) {
        console.log('用户无任何目录浏览权限');
        return res.json([]);
      }

      // 尝试使用缓存
      const searchDirsKey = searchDirs.join(',');
      const cacheKey = `${searchDirsKey}:${keyword}:${user?.username || 'anonymous'}:${Date.now() - (Date.now() % this.CACHE_TTL)}`;
      const cached = this.searchCache.get(cacheKey);

      if (cached && (Date.now() - cached.timestamp) < this.CACHE_TTL) {
        console.log('使用缓存结果');
        return res.json(cached.results.slice(0, 100));
      }

      console.time('搜索耗时');
      const results = [];

      // 在每个可搜索的目录中进行搜索
      for (const searchDir of searchDirs) {
        console.log('在目录中搜索:', searchDir);

        // 再次检查目录是否存在和可访问
        if (!fs.existsSync(searchDir)) {
          console.warn('跳过不存在的目录:', searchDir);
          continue;
        }

        try {
          this.searchFilesOptimized(searchDir, keyword.toLowerCase(), results, user);
        } catch (error) {
          console.error('搜索目录时出错:', searchDir, error.message);
          continue; // 跳过出错的目录，继续搜索其他目录
        }

        // 如果结果数量已达到上限，停止搜索
        if (results.length >= 100) {
          break;
        }
      }

      console.timeEnd('搜索耗时');
      console.log(`搜索完成，共找到 ${results.length} 个结果`);

      // 缓存结果
      this.searchCache.set(cacheKey, {
        results: results,
        timestamp: Date.now()
      });

      res.json(results.slice(0, 100)); // 限制返回结果数量

    } catch (error) {
      console.error('搜索文件失败:', error);
      res.json([]);
    }
  }

  /**
   * 流式搜索 - 优化版本（带背压处理和事件管理）
   */
  async streamSearch(req, res) {
    try {
      const user = req.user;
      if (!user) {
        // 设置 SSE 响应头，避免 EventSource 报错
        res.writeHead(401, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive'
        });
        res.write('data: ' + JSON.stringify({
          type: 'error',
          message: '未登录'
        }) + '\n\n');
        res.end();
        return;
      }

      const keyword = req.query.keyword;
      const searchPath = req.query.path;

      if (!keyword) {
        // 设置 SSE 响应头，避免 EventSource 报错
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive'
        });
        res.end();
        return;
      }

      let searchDirs = [];

      // 路径映射逻辑同普通搜索
      if (searchPath) {
        try {
          const searchDir = pathManager.mapClientToServer(searchPath, user);

          if (!fs.existsSync(searchDir)) {
            console.warn('搜索目录不存在:', searchDir);
            res.writeHead(404, {
              'Content-Type': 'text/event-stream',
              'Cache-Control': 'no-cache',
              'Connection': 'keep-alive'
            });
            res.write('data: ' + JSON.stringify({
              type: 'error',
              message: '搜索目录不存在'
            }) + '\n\n');
            res.end();
            return;
          }

          if (!hasPermission(user, 'browse', searchDir)) {
            res.writeHead(403, {
              'Content-Type': 'text/event-stream',
              'Cache-Control': 'no-cache',
              'Connection': 'keep-alive'
            });
            res.write('data: ' + JSON.stringify({
              type: 'error',
              message: '无权访问该目录'
            }) + '\n\n');
            res.end();
            return;
          }

          searchDirs = [searchDir];
        } catch (error) {
          console.error('路径映射失败:', error);
          searchDirs = getBrowsableDirectories(user);
        }
      } else {
        searchDirs = getBrowsableDirectories(user);
      }

      if (searchDirs.length === 0) {
        console.log('用户无任何目录浏览权限');
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive'
        });
        res.end();
        return;
      }

      // 设置SSE响应头
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*'
      });

      // 【改进】简化背压处理：只在客户端断开时中止搜索
      const streamSearchResults = async () => {
        let resultCount = 0;
        const maxResults = 100;
        let searchAborted = false;
        const searchStartTime = Date.now();
        const SEARCH_TIMEOUT = 120000; // 120秒超时

        // 【改进】只监听客户端断开连接
        const abortHandler = () => {
          searchAborted = true;
          console.log('客户端断开连接，停止搜索');
        };

        if (res.on) {
          res.on('close', abortHandler);
        }

        // 【新】构造缓存键所需的搜索参数（每次搜索独立生成）
        const cacheParams = {
          username: user.username,
          searchPattern: keyword,
          // 前台搜索默认包含文件+目录，与后台任务的 all 对齐
          searchType: 'all',
          searchDirs: [...searchDirs].sort(),
          searchPath: searchPath || 'root'
        };

        // 【新】先查询 Redis 缓存：命中则跳过磁盘扫描直接返回
        try {
          const cached = await searchCacheService.lookup(cacheParams);
          if (cached && Array.isArray(cached.items) && cached.items.length > 0 && !searchAborted) {
            const cachedItems = cached.items;
            const total = cached.totalCount || cachedItems.length;
            const cacheHitDuration = Date.now() - searchStartTime;

            console.log(`[搜索缓存命中] keyword=${keyword}, user=${user.username}, items=${cachedItems.length}, hit耗时=${cacheHitDuration}ms`);

            // 按 5 个/批 推送，模拟正常搜索节奏，前端体验一致
            const BATCH_SIZE = 5;
            for (let i = 0; i < cachedItems.length && !searchAborted; i += BATCH_SIZE) {
              if (!res.writable) break;
              const batch = cachedItems.slice(i, i + BATCH_SIZE);
              res.write('data: ' + JSON.stringify({
                type: 'result',
                results: batch,
                fromCache: true
              }) + '\n\n');
              resultCount += batch.length;
              if (resultCount >= maxResults) break;
            }

            // 立即发送完成事件
            if (!searchAborted && res.writable) {
              res.write('data: ' + JSON.stringify({
                type: 'done',
                total: resultCount,
                complete: true,
                fromCache: true,
                cachedAt: cached.cachedAt || null,
                cacheHitDuration: cacheHitDuration
              }) + '\n\n');
            }

            res.end();
            if (res.off) res.off('close', abortHandler);
            return; // 命中后直接结束，不进入磁盘搜索
          }
        } catch (cacheErr) {
          // 缓存读取失败不应阻断正常搜索
          logger.warn('[SearchCache] 查询失败，继续走磁盘搜索:', cacheErr.message);
        }

        // 【累积器】用于缓存写入：所有磁盘搜索得到的结果统一汇总到这里
        const accumulatedResults = [];

        // 【改进】搜索主循环 - 正确处理中止和超时
        for (const searchDir of searchDirs) {
          // 检查超时（120秒）
          const elapsed = Date.now() - searchStartTime;
          if (elapsed >= SEARCH_TIMEOUT) {
            console.warn(`[搜索超时] 搜索已用时 ${Math.floor(elapsed / 1000)}秒，超过120秒限制，终止搜索`);
            searchAborted = true;

            // 发送超时消息给前端
            if (res.writable) {
              res.write('data: ' + JSON.stringify({
                type: 'timeout',
                message: '搜索超时：搜索时间超过120秒，为避免资源占用已自动终止',
                elapsed: Math.floor(elapsed / 1000),
                total: resultCount
              }) + '\n\n');
            }
            break;
          }

          if (searchAborted) break;

          console.log('开始流式搜索目录:', searchDir);

          if (!fs.existsSync(searchDir)) continue;

          try {
            await this.searchFilesStream(searchDir, keyword.toLowerCase(), accumulatedResults, user, (newResults) => {
              // 【改进】及早检查中止标志
              if (searchAborted) return true;

              // 【改进】简单的结果发送 - 无背压
              if (newResults && newResults.length > 0) {
                const toSend = newResults.filter(_r => resultCount < maxResults);
                if (toSend.length > 0) {
                  const message = 'data: ' + JSON.stringify({
                    type: 'result',
                    results: toSend
                  }) + '\n\n';

                  res.write(message);
                  resultCount += toSend.length;
                }
              }

              // 如果达到最大结果数，停止搜索
              if (resultCount >= maxResults) {
                return true; // 停止搜索
              }

              return false; // 继续搜索
            });
          } catch (error) {
            console.error('流式搜索目录时出错:', searchDir, error.message);
          }

          if (resultCount >= maxResults) break;
        }

        // 【新】搜索完成后写入 Redis 缓存，供后续重复搜索命中
        // 仅在非中止、非超时的正常完成时缓存，避免错误/不完整结果污染缓存
        if (!searchAborted && accumulatedResults.length > 0) {
          try {
            await searchCacheService.store(cacheParams, accumulatedResults, {
              truncated: resultCount >= maxResults,
              duration: Date.now() - searchStartTime
            });
          } catch (cacheErr) {
            logger.warn('[SearchCache] 写入失败（不影响本次搜索）:', cacheErr.message);
          }
        }

        // 搜索完成
        if (!searchAborted && res.writable) {
          res.write('data: ' + JSON.stringify({
            type: 'done',
            total: resultCount,
            complete: true,
            fromCache: false
          }) + '\n\n');
        }

        res.end();

        // 清理事件监听
        if (res.off) {
          res.off('close', abortHandler);
        }
      };

      streamSearchResults();

    } catch (error) {
    console.error('流式搜索失败:', error);
    try {
      if (res.writable) {
        res.write('data: ' + JSON.stringify({
          type: 'error',
          message: error.message
        }) + '\n\n');
      }
      } catch (e) {
        // 忽略写入SSE时的短连接或响应异常，记录调试信息以便排查
        logger.debug('流式搜索：SSE写入或连接关闭异常（忽略）', e.message);
      }
    res.end();
  }
}

  /**
   * 优化的搜索文件函数
   * 【企业级优化】：
   * 1. 使用编码优化层级：UTF-8(默认) → GBK → 降级处理
   * 2. 字符串关键字编译为正则表达式缓存
   * 3. 使用Set预检去重，避免重复处理
   * 4. 递归深度限制，防止无限遍历
   * @param {string} dirPath - 搜索目录路径
   * @param {string} keyword - 搜索关键词
   * @param {Array} results - 结果数组
   * @param {Object} user - 用户对象
   * @param {number} depth - 当前递归深度
   */
  searchFilesOptimized(dirPath, keyword, results, user = null, depth = 0) {
    // 【企业级优化】深度限制：防止无限递归
    const MAX_DEPTH = 15;
    if (depth > MAX_DEPTH) return results;

    // 【企业级优化】早期退出：如果已经找到足够结果
    if (results.length >= 100) return results;

    // 【企业级优化】用于去重的Set，基于文件完整路径
    const seenPaths = new Set(results.map(r => r.serverPath || r.path));

    try {
      // 【企业级优化】编码处理层级：从最可能成功的开始
      let items;
      try {
        // 第一层：UTF-8（最常见）
        items = fs.readdirSync(dirPath, { encoding: 'utf8' });
      } catch (error) {
        // 第二层：GBK（中文Windows）
        try {
          const buffers = fs.readdirSync(dirPath, { encoding: 'buffer' });
          items = buffers.map(buf => {
            try {
              return iconv.decode(buf, 'gbk');
            } catch (e) {
              // 第三层：降级到UTF-8
              return buf.toString('utf8');
            }
          });
        } catch (error2) {
          return results; // 无法读取，直接返回
        }
      }

      // 【企业级优化】预编译正则表达式（外层缓存）
      const keywordLower = keyword.toLowerCase();
      const isRegex = keyword.startsWith('/') && keyword.endsWith('/');
      let matchFunc;
      
      if (isRegex) {
        try {
          const pattern = new RegExp(keyword.slice(1, -1), 'i');
          matchFunc = (name) => pattern.test(name);
        } catch (e) {
          // 正则语法错误，降级为字符串匹配
          matchFunc = (name) => name.toLowerCase().includes(keywordLower);
        }
      } else {
        // 字符串匹配
        matchFunc = (name) => name.toLowerCase().includes(keywordLower);
      }

      // 【企业级优化】过滤隐藏文件（单次遍历）
      const filteredItems = items.filter(item => {
        const itemName = item.toLowerCase();
        return !this.appConfig.hiddenFiles.includes(itemName) &&
               !this.appConfig.hiddenDirectories.some(dir => itemName.includes(dir));
      });

      // 【企业级优化】简化内层循环逻辑，提前返回
      for (const item of filteredItems) {
        if (results.length >= 100) break;

        const itemPath = path.join(dirPath, item);
        
        // 【企业级优化】预检去重（避免stat调用）
        if (seenPaths.has(itemPath)) continue;

        try {
          const stats = fs.statSync(itemPath);

          // 【企业级优化】匹配检查在前，只处理匹配项
          if (matchFunc(item)) {
            const clientPath = pathManager.mapServerToClient(itemPath);
            const parentPath = stats.isDirectory() ? (clientPath || itemPath) : path.dirname(clientPath || itemPath);
            results.push({
              name: item,
              path: clientPath || itemPath,
              parentPath: parentPath,
              serverPath: itemPath,
              type: stats.isDirectory() ? 'directory' : 'file',
              size: stats.size,
              mtime: stats.mtime
            });
            seenPaths.add(itemPath);
          }

          // 【企业级优化】递归处理目录
          if (stats.isDirectory() && results.length < 100) {
            this.searchFilesOptimized(itemPath, keyword, results, user, depth + 1);
          }
        } catch (err) {
          // 忽略无法访问的文件
          continue;
        }
      }
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'EACCES' && error.code !== 'EPERM') {
        console.error('搜索目录时发生严重错误:', dirPath, error.message);
      }
    }

    return results;
  }

  /**
   * 流式搜索文件函数
   * @param {string} dirPath - 搜索目录路径
   * @param {string} keyword - 搜索关键词
   * @param {Array} results - 结果数组
   * @param {Object} user - 用户对象
   * @param {Function} onNewResults - 新结果回调函数
   */
  async searchFilesStream(dirPath, keyword, results, _user = null, onNewResults = null) {
    return new Promise((resolve) => {
      // 用于去重的Set，基于文件完整路径
      const seenPaths = new Set(results.map(r => r.serverPath || r.path));
      const newResultsBuffer = [];

  const processDirectory = (currentDir) => {
        try {
          // 简化编码处理，优先使用UTF-8
          let items;
          try {
            items = fs.readdirSync(currentDir, { encoding: 'utf8' });
          } catch (error) {
            // 只有在UTF-8失败时才使用复杂编码
            try {
              const buffers = fs.readdirSync(currentDir, { encoding: 'buffer' });
              items = buffers.map(buf => {
                try {
                  return iconv.decode(buf, 'gbk');
                } catch (e) {
                  return buf.toString('utf8');
                }
              });
            } catch (error2) {
              return; // 跳过无法读取的目录
            }
          }

          // 过滤掉隐藏文件和目录
          const filteredItems = items.filter(item => {
            const itemName = item.toLowerCase();
            return !this.appConfig.hiddenFiles.includes(itemName) &&
                   !this.appConfig.hiddenDirectories.some(dir => itemName.includes(dir));
          });

          for (const item of filteredItems) {
            const itemPath = path.join(currentDir, item);
            try {
              const stats = fs.statSync(itemPath);

              // 检查文件名是否匹配关键字
              if (item.toLowerCase().includes(keyword)) {
                // 不需要权限检查，因为搜索目录已经过权限验证
                if (!seenPaths.has(itemPath)) {
                  // 将服务器路径转换为客户端路径用于显示
                  const clientPath = pathManager.mapServerToClient(itemPath);
                  const parentPath = stats.isDirectory() ? (clientPath || itemPath) : path.dirname(clientPath || itemPath);
                  const result = {
                    name: item,
                    path: clientPath || itemPath, // 优先使用客户端路径
                    parentPath: parentPath, // 添加父目录路径用于打开定位
                    serverPath: itemPath, // 保留服务器路径用于其他操作
                    type: stats.isDirectory() ? 'directory' : 'file',
                    size: stats.size,
                    mtime: stats.mtime
                  };

                  results.push(result);
                  newResultsBuffer.push(result);
                  seenPaths.add(itemPath);
                }
              }

              // 如果是目录，则继续递归搜索
              // 不需要权限检查，因为搜索目录已经过权限验证
              if (stats.isDirectory()) {
                processDirectory(itemPath);
              }

              // 定期发送新结果（避免过于频繁的发送）
              if (newResultsBuffer.length >= 5) {
                if (onNewResults) {
                  const shouldStop = onNewResults([...newResultsBuffer]);
                  newResultsBuffer.length = 0; // 清空缓冲区
                  if (shouldStop) {
                    resolve();
                    return;
                  }
                }
              }
            } catch (err) {
              // 忽略无法访问的文件或目录
              continue;
            }
          }
        } catch (error) {
          // 只有在严重错误时才记录，避免干扰正常搜索流程
          if (error.code !== 'ENOENT' && error.code !== 'EACCES' && error.code !== 'EPERM') {
            console.error('流式搜索目录时发生严重错误:', currentDir, error.message);
          }
        }
      };

  // 开始处理目录
  processDirectory(dirPath);

      // 发送剩余的结果
      if (newResultsBuffer.length > 0 && onNewResults) {
        onNewResults([...newResultsBuffer]);
      }

      resolve();
    });
  }

  /**
   * 评估归档操作复杂度
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async evaluateArchive(req, res) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json(successResponse(null, '未登录'));
      }

      const { sourcePath } = req.body;

      console.log(`[评估归档] 用户: ${user.username}, 源路径: ${sourcePath}`);

      // 验证路径参数
      if (!sourcePath) {
        return res.status(400).json(successResponse(null, '源路径不能为空'));
      }

      // 验证归档权限
      const { hasArchivePermission } = require('../utils/permissions');
      const archivePermission = hasArchivePermission(user, sourcePath);
      if (!archivePermission.canArchive) {
        return res.status(403).json(successResponse(null, archivePermission.reason || '没有归档权限'));
      }

      // 使用路径管理器获取真实路径
      const realSourcePath = pathManager.mapClientToServer(sourcePath, user);

      // 检查路径映射是否成功
      if (!realSourcePath) {
        return res.status(400).json(successResponse(null, '源路径映射失败'));
      }

      // 检查源路径是否存在
      if (!await fs.pathExists(realSourcePath)) {
        return res.status(404).json(successResponse(null, '源路径不存在'));
      }

      // 统计目录内容
      let itemCount = 0;
      let directoryCount = 0;
      let fileCount = 0;
      let totalSize = 0;

      const analyzeDirectory = async (dirPath) => {
        try {
          const items = await fs.readdir(dirPath);

          for (const item of items) {
            const itemPath = path.join(dirPath, item);

            // 检查是否超出处理限制
            if (itemCount > 10000) {
              throw new Error('目录内容过多，超出处理限制');
            }

            try {
              const stats = await fs.stat(itemPath);

              itemCount++;

              if (stats.isDirectory()) {
                directoryCount++;
                // 递归分析子目录，但捕获可能的异常
                try {
                  await analyzeDirectory(itemPath);
                } catch (subDirError) {
                  console.warn(`分析子目录失败: ${itemPath}`, subDirError.message);
                  // 继续处理其他项目
                }
              } else {
                fileCount++;
                totalSize += stats.size;
              }
            } catch (statError) {
              console.warn(`获取文件统计信息失败: ${itemPath}`, statError.message);
              // 继续处理其他项目
              itemCount++;
            }
          }
        } catch (readdirError) {
          console.warn(`读取目录失败: ${dirPath}`, readdirError.message);
          // 如果无法读取目录，我们仍然返回已收集的信息
        }
      }

      try {
        await analyzeDirectory(realSourcePath);

        res.json(successResponse({
          itemCount,
          directoryCount,
          fileCount,
          totalSize
        }));
      } catch (error) {
        // 如果分析失败，返回估算值
        console.warn('归档评估分析失败，返回估算值:', error.message);

        res.json(successResponse({
          itemCount: Math.max(itemCount, 100),
          directoryCount,
          fileCount,
          totalSize: Math.max(totalSize, 50 * 1024 * 1024), // 至少50MB
          estimated: true
        }));
      }
    } catch (error) {
      console.error('评估归档操作失败:', error);
      return handleApiError(res, error, '评估归档操作');
    }
  }
}

module.exports = new SearchController();
