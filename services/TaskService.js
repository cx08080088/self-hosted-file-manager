/**
 * 任务服务 - 处理异步任务管理的业务逻辑
 */

const TaskManager = require('../utils/taskManager');
const { hasPermission, hasArchivePermission, getBrowsableDirectories } = require('../utils/permissions');

class TaskService {
  /**
   * 获取用户的任务列表
   * @param {Object} user - 用户对象
   * @param {Object} appLocals - Express app.locals 对象
   * @returns {Promise<Array>} 任务列表
   */
  async getTasks(user, appLocals) {
    if (!user) {
      throw new Error('未登录');
    }

    const taskManager = appLocals.taskManager || new TaskManager();
    const tasks = await taskManager.getTasksByUsername(user.username);

    return tasks.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  /**
   * 获取任务详情
   * @param {string} taskId - 任务ID
   * @param {Object} user - 用户对象
   * @param {Object} appLocals - Express app.locals 对象
   * @returns {Promise<Object>} 任务详情
   */
  async getTaskDetails(taskId, user, appLocals) {
    if (!user) {
      throw new Error('未登录');
    }

    const taskManager = appLocals.taskManager || new TaskManager();
    const task = await taskManager.getTask(taskId);

    if (!task) {
      throw new Error('任务不存在');
    }

    // 验证任务权限
    if (task.username !== user.username && user.role !== 'admin') {
      throw new Error('无权限访问此任务');
    }

    return task;
  }

  /**
   * 查找匹配的搜索任务（默认已完成，可选包含运行中）
   * 用于「重复搜索时优先复用历史任务结果」，避免再次占用搜索资源
   * @param {Object} params - { searchPattern, searchPath, searchType }
   * @param {Object} user
   * @param {Object} appLocals
   * @param {Object} options - { includeRunning: 是否同时匹配正在执行中的任务（默认 false） }
   * @returns {Promise<Object|null>}
   */
  async findMatchingTask(params, user, appLocals, options = {}) {
    if (!user) throw new Error('未登录');
    if (!params || !params.searchPattern) throw new Error('缺少搜索关键词');

    const taskManager = appLocals.taskManager || new TaskManager();
    return await taskManager.findMatchingTask(user.username, params, options);
  }

  /**
   * 创建搜索任务（后台静默搜索）
   * @param {Object} params - 搜索参数 { searchPath, searchPattern, searchType, priority }
   * @param {Object} user - 用户对象
   * @param {Object} appLocals - Express app.locals 对象
   * @returns {Promise<string>} 任务ID
   */
  async createSearchTask(params, user, appLocals) {
    const { searchPath, searchPattern, searchType = 'all', priority = 'normal' } = params;

    if (!user) {
      throw new Error('未登录');
    }

    if (!searchPattern) {
      throw new Error('缺少搜索关键词');
    }

    // 解析服务器搜索目录（携带权限校验）
    const fs = require('fs');
    const pathManager = require('../utils/path-manager');
    let serverSearchDirs = [];

    if (searchPath && searchPath !== 'root') {
      const serverDir = pathManager.mapClientToServer(searchPath, user);
      if (!serverDir || !fs.existsSync(serverDir)) {
        throw new Error('搜索目录不存在');
      }
      if (!hasPermission(user, 'browse', serverDir)) {
        throw new Error('无权限搜索此目录');
      }
      serverSearchDirs = [serverDir];
    } else {
      // 未指定路径时，在用户有浏览权限的所有目录中搜索
      serverSearchDirs = getBrowsableDirectories(user);
      if (!serverSearchDirs || serverSearchDirs.length === 0) {
        throw new Error('没有可搜索的目录');
      }
    }

    const taskManager = appLocals.taskManager || new TaskManager();
    const taskId = await taskManager.addTask(
      user.username,
      'search',
      {
        searchPath: searchPath || 'root',
        searchPattern,
        searchType,
        serverSearchDirs
      },
      priority
    );

    return taskId;
  }

  /**
   * 分页获取搜索任务的結果列表
   * 优先从数据库（SearchResult 集合）读取，数据库不可用时回退读取任务文件中保存的结果
   * @param {string} taskId - 任务ID
   * @param {Object} user - 用户对象
   * @param {number} page - 页码（从1开始）
   * @param {number} pageSize - 每页数量
   * @param {Object} appLocals - Express app.locals 对象
   * @returns {Promise<Object>} { data, keyword, searchPath, pagination }
   */
  async getSearchTaskResults(taskId, user, page = 1, pageSize = 50, appLocals) {
    if (!user) {
      throw new Error('未登录');
    }

    const taskManager = appLocals.taskManager || new TaskManager();
    const task = await taskManager.getTask(taskId);

    if (!task) {
      throw new Error('任务不存在');
    }

    // 验证任务权限
    if (task.username !== user.username && user.role !== 'admin') {
      throw new Error('无权限访问此任务');
    }

    if (task.type !== 'search') {
      throw new Error('该任务不是搜索任务');
    }

    let items = null;
    let keyword = (task.params && task.params.searchPattern) || '';
    let searchPath = (task.params && task.params.searchPath) || '';

    // 优先从数据库读取结果列表
    try {
      const mongoose = require('mongoose');
      if (mongoose.connection.readyState === 1) {
        const SearchResult = require('../models/SearchResult');
        const doc = await SearchResult.findOne({ taskId: parseInt(taskId, 10) }).lean();
        if (doc) {
          items = doc.items || [];
          keyword = doc.keyword || keyword;
          searchPath = doc.searchPath || searchPath;
        }
      }
    } catch (error) {
      console.error('从数据库读取搜索结果失败，回退任务文件:', error.message);
    }

    // 回退：读取任务结果文件中保存的结果列表
    if (items === null) {
      if (task.status !== 'completed') {
        throw new Error('搜索任务尚未完成');
      }
      items = (task.result && task.result.results) || [];
    }

    // 分页计算
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * pageSize;

    return {
      data: items.slice(start, start + pageSize),
      keyword,
      searchPath,
      totalCount: (task.result && task.result.totalCount) || total,
      truncated: !!(task.result && task.result.truncated),
      pagination: {
        page: safePage,
        pageSize,
        total,
        totalPages,
        hasNext: safePage < totalPages,
        hasPrev: safePage > 1
      }
    };
  }

  /**
   * 创建归档任务
   * @param {Object} params - 归档参数
   * @param {Object} user - 用户对象
   * @param {Object} appLocals - Express app.locals 对象
   * @returns {Promise<string>} 任务ID
   */
  async createArchiveTask(params, user, appLocals) {
    const { sourcePath, targetPath, priority = 'normal' } = params;

    if (!sourcePath || !targetPath) {
      throw new Error('缺少必要参数');
    }

    // 验证归档权限
    const archivePermission = hasArchivePermission(user, sourcePath, targetPath);
    if (!archivePermission.canArchive) {
      throw new Error(archivePermission.reason || '无权限执行此归档操作');
    }

    const taskManager = appLocals.taskManager || new TaskManager();
    const taskId = await taskManager.addTask(
      user.username,
      'archive',
      { sourcePath, targetPath },
      priority
    );

    return taskId;
  }

  /**
   * 删除任务
   * @param {string} taskId - 任务ID
   * @param {Object} user - 用户对象
   * @param {Object} appLocals - Express app.locals 对象
   * @returns {Promise<boolean>} 是否删除成功
   */
  async deleteTask(taskId, user, appLocals) {
    if (!user) {
      throw new Error('未登录');
    }

    const taskManager = appLocals.taskManager || new TaskManager();
    const task = await taskManager.getTask(taskId);

    if (!task) {
      throw new Error('任务不存在');
    }

    // 验证任务权限
    if (task.username !== user.username && user.role !== 'admin') {
      throw new Error('无权限删除此任务');
    }

    // 只能删除已完成、失败或取消的任务
    if (!['completed', 'failed', 'cancelled'].includes(task.status)) {
      throw new Error('只能删除已完成或失败的任务');
    }

    await taskManager.deleteTask(taskId);
    return true;
  }
}

module.exports = new TaskService();
