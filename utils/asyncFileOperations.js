const fs = require('fs-extra');
const path = require('path');

/**
 * 异步文件操作工具类
 * 用于替换同步操作，避免阻塞事件循环
 */
class AsyncFileOperations {
  /**
   * 安全的异步重命名操作
   * @param {string} oldPath - 源路径
   * @param {string} newPath - 目标路径
   * @param {number} maxRetries - 最大重试次数
   * @param {number} retryDelay - 重试延迟(毫秒)
   */
  static async safeRename(oldPath, newPath, maxRetries = 3, retryDelay = 100) {
    let lastError;
    
    for (let i = 0; i < maxRetries; i++) {
      try {
        // 确保目标目录存在
        const targetDir = path.dirname(newPath);
        await fs.ensureDir(targetDir);
        
        // 尝试重命名
        await fs.rename(oldPath, newPath);
        
        // 验证操作是否成功
        const newExists = await fs.pathExists(newPath);
        const oldExists = await fs.pathExists(oldPath);
        
        if (newExists && !oldExists) {
          return { success: true, newPath };
        } else {
          throw new Error('重命名操作验证失败');
        }
      } catch (error) {
        lastError = error;
        
        // 如果是跨设备错误，使用复制后删除的方式
        if (error.code === 'EXDEV') {
          try {
            await fs.copy(oldPath, newPath, { preserveTimestamps: true });
            await fs.remove(oldPath);
            
            // 验证操作
            const newExists = await fs.pathExists(newPath);
            const oldExists = await fs.pathExists(oldPath);
            
            if (newExists && !oldExists) {
              return { success: true, newPath };
            } else {
              throw new Error('跨设备重命名验证失败');
            }
          } catch (copyError) {
            throw new Error(`跨设备重命名失败: ${copyError.message}`);
          }
        }
        
        // 如果是最后一次重试，抛出错误
        if (i === maxRetries - 1) {
          throw new Error(`重命名失败: ${lastError.message}`);
        }
        
        // 等待后重试
        await new Promise(resolve => setTimeout(resolve, retryDelay * Math.pow(2, i)));
      }
    }
    
    throw lastError;
  }

  /**
   * 安全的异步复制操作
   * @param {string} src - 源路径
   * @param {string} dest - 目标路径
   * @param {object} options - 复制选项
   */
  static async safeCopy(src, dest, options = {}) {
    const defaultOptions = {
      preserveTimestamps: true,
      overwrite: false,
      errorOnExist: true
    };
    
    const copyOptions = { ...defaultOptions, ...options };
    
    try {
      // 确保目标目录存在
      const targetDir = path.dirname(dest);
      await fs.ensureDir(targetDir);
      
      // 执行复制
      await fs.copy(src, dest, copyOptions);
      
      // 验证复制结果
      const srcExists = await fs.pathExists(src);
      const destExists = await fs.pathExists(dest);
      
      if (!srcExists || !destExists) {
        throw new Error('复制验证失败');
      }
      
      const srcStats = await fs.stat(src);
      const destStats = await fs.stat(dest);
      
      // 简单验证文件大小
      if (srcStats.size !== destStats.size && !srcStats.isDirectory()) {
        throw new Error('文件大小不匹配');
      }
      
      return { success: true, destPath: dest };
    } catch (error) {
      throw new Error(`复制失败: ${error.message}`);
    }
  }

  /**
   * 安全的异步删除操作
   * @param {string} targetPath - 目标路径
   * @param {boolean} recursive - 是否递归删除
   * @param {number} maxRetries - 最大重试次数
   */
  static async safeDelete(targetPath, recursive = true, maxRetries = 3) {
    let lastError;
    
    for (let i = 0; i < maxRetries; i++) {
      try {
        const exists = await fs.pathExists(targetPath);
        if (!exists) {
          return { success: true, deleted: false };
        }
        
        const stats = await fs.lstat(targetPath);
        
        if (stats.isDirectory() && recursive) {
          await fs.remove(targetPath);
        } else if (stats.isFile()) {
          await fs.unlink(targetPath);
        } else if (stats.isDirectory() && !recursive) {
          throw new Error('目录需要递归删除');
        }
        
        // 验证删除是否成功
        const stillExists = await fs.pathExists(targetPath);
        if (stillExists) {
          throw new Error('删除验证失败');
        }
        
        return { success: true, deleted: true };
      } catch (error) {
        lastError = error;
        
        if (i === maxRetries - 1) {
          throw new Error(`删除失败: ${lastError.message}`);
        }
        
        // 等待后重试
        await new Promise(resolve => setTimeout(resolve, 100 * Math.pow(2, i)));
      }
    }
    
    throw lastError;
  }

  /**
   * 安全的文件状态检查
   * @param {string} targetPath - 目标路径
   * @param {boolean} followSymlinks - 是否跟随符号链接
   */
  static async safeStat(targetPath, followSymlinks = true) {
    try {
      const exists = await fs.pathExists(targetPath);
      if (!exists) {
        throw new Error('文件不存在');
      }
      
      if (followSymlinks) {
        return await fs.stat(targetPath);
      } else {
        return await fs.lstat(targetPath);
      }
    } catch (error) {
      throw new Error(`状态检查失败: ${error.message}`);
    }
  }

  /**
   * 异步批量操作管理器
   */
  static createBatchManager(concurrency = 5) {
    const queue = [];
    let running = 0;
    
    const execute = async (operation) => {
      return new Promise((resolve, reject) => {
        queue.push({ operation, resolve, reject });
        process();
      });
    };
    
    const process = async () => {
      if (running >= concurrency || queue.length === 0) {
        return;
      }
      
      running++;
      const { operation, resolve, reject } = queue.shift();
      
      try {
        const result = await operation();
        resolve(result);
      } catch (error) {
        reject(error);
      } finally {
        running--;
        process();
      }
    };
    
    return { execute };
  }

  /**
   * 带超时的文件操作
   * @param {Promise} operation - 文件操作Promise
   * @param {number} timeoutMs - 超时时间(毫秒)
   * @param {string} operationName - 操作名称
   */
  static async withTimeout(operation, timeoutMs = 30000, operationName = '文件操作') {
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error(`${operationName}超时`));
      }, timeoutMs);
    });
    
    return Promise.race([operation, timeoutPromise]);
  }

  /**
   * 带内存监控的操作
   * @param {Promise} operation - 文件操作Promise
   * @param {number} memoryLimit - 内存限制(字节)
   */
  static async withMemoryMonitor(operation, memoryLimit = 1024 * 1024 * 1024) {
    const checkMemory = () => {
      const memUsage = process.memoryUsage();
      if (memUsage.heapUsed > memoryLimit) {
        throw new Error('系统内存使用过高，操作被中止');
      }
    };
    
    // 操作前检查
    checkMemory();
    
    // 定期检查内存使用
    const memoryInterval = setInterval(checkMemory, 1000);
    
    try {
      const result = await operation;
      return result;
    } finally {
      clearInterval(memoryInterval);
    }
  }
}

module.exports = AsyncFileOperations;