const fs = require('fs').promises;
const path = require('path');
// Removed some currently-unused helpers to avoid lint warnings; re-require at use-site if needed
const { logger } = require('./logger');

class TaskManager {
    constructor() {
        this.noteDir = path.join(__dirname, '../note');
        this.noteFile = path.join(this.noteDir, 'note.json');
        this.taskQueue = [];
        this.isProcessing = false;
    }

    /**
     * 初始化任务管理器
     */
    async initialize() {
        try {
            await fs.access(this.noteDir);
        } catch {
            await fs.mkdir(this.noteDir, { recursive: true });
        }

        try {
            const data = await fs.readFile(this.noteFile, 'utf8');
            const noteData = JSON.parse(data);
            this.taskQueue = noteData.tasks || [];
        } catch {
            await this.saveTasks();
        }

        if (!this.isProcessing) {
            this.startTaskProcessor();
        }
    }

    /**
     * 保存任务到文件
     */
    async saveTasks() {
        try {
            const noteData = {
                tasks: this.taskQueue,
                userTasks: await this.getUserTasks(),
                taskCounter: await this.getNextTaskId(),
                lastUpdated: new Date().toISOString()
            };
            await fs.writeFile(this.noteFile, JSON.stringify(noteData, null, 2));
        } catch (error) {
            logger.error('保存任务失败:', error);
        }
    }

    /**
     * 获取下一个任务ID
     */
    async getNextTaskId() {
        let maxId = 0;
        try {
            const data = await fs.readFile(this.noteFile, 'utf8');
            const noteData = JSON.parse(data);
            maxId = Number(noteData.taskCounter) || 0;
        } catch {
            maxId = 0;
        }
        // 内存队列兜底：note.json 不可写（如 EACCES）时，避免每次都从同一个
        // 过期 counter 生成重复的任务 ID，导致同 ID 任务在队列里反复执行。
        for (const task of this.taskQueue) {
            const id = Number(task && task.id);
            if (Number.isFinite(id) && id > maxId) maxId = id;
        }
        return maxId + 1;
    }

    /**
     * 添加任务到队列
     */
    async addTask(username, type, params, priority = 'normal') {
        const taskId = await this.getNextTaskId();
        const task = {
            id: taskId,
            username,
            type,
            params,
            status: 'pending',
            priority,
            createdAt: new Date().toISOString(),
            startedAt: null,
            completedAt: null,
            result: null,
            error: null,
            progress: 0
        };

        this.taskQueue.push(task);
        await this.saveTasks();
        
        logger.info('添加新任务: id=%d, type=%s, user=%s', taskId, type, username);
        return taskId;
    }

    /**
     * 获取用户的待办任务
     */
    async getUserTasks() {
        try {
            const data = await fs.readFile(this.noteFile, 'utf8');
            const noteData = JSON.parse(data);
            return noteData.userTasks || {};
        } catch {
            return {};
        }
    }

    /**
     * 保存用户待办任务
     */
    async saveUserTask(username, taskId) {
        try {
            const userTasks = await this.getUserTasks();
            if (!userTasks[username]) {
                userTasks[username] = [];
            }
            if (!userTasks[username].includes(taskId)) {
                userTasks[username].push(taskId);
            }

            const data = await fs.readFile(this.noteFile, 'utf8');
            const noteData = JSON.parse(data);
            noteData.userTasks = userTasks;
            await fs.writeFile(this.noteFile, JSON.stringify(noteData, null, 2));
        } catch (error) {
            console.error('保存用户任务失败:', error);
        }
    }

    /**
     * 获取用户的所有任务
     */
    async getTasksByUsername(username) {
        const userTasks = await this.getUserTasks();
        const taskIds = userTasks[username] || [];
        return this.taskQueue.filter(task => taskIds.includes(task.id));
    }

    /**
     * 获取任务详情
     */
    getTask(taskId) {
        // 确保taskId是数字类型进行比较
        const numericTaskId = parseInt(taskId);
        return this.taskQueue.find(task => task.id === numericTaskId);
    }

    /**
     * 查找用户已有的、与当前搜索参数匹配的任务
     * 用于「重复搜索时优先复用历史任务结果」，避免再次占用搜索资源
     * @param {string} username
     * @param {Object} params - { searchPattern, searchPath, searchType }
     * @param {Object} options - { includeRunning: 是否同时匹配正在执行中的任务（默认 false） }
     * @returns {Object|null} 匹配的任务对象，未匹配返回 null
     */
    async findMatchingTask(username, params, options = {}) {
        if (!username || !params || !params.searchPattern) return null;
        const includeRunning = options.includeRunning === true;

        const targetPattern = String(params.searchPattern);
        const targetPath = String(params.searchPath || 'root');
        const targetType = String(params.searchType || 'all');

        // 优先级：running > completed（用户更希望复用正在进行的任务，避免重复发起）
        const statusPriority = includeRunning ? ['running', 'completed'] : ['completed'];

        for (const wantedStatus of statusPriority) {
            const match = this.taskQueue.find(task => {
                if (!task || task.type !== 'search') return false;
                if (task.username !== username) return false;
                if (task.status !== wantedStatus) return false;
                const tp = task.params || {};
                if (String(tp.searchPattern) !== targetPattern) return false;
                if (String(tp.searchPath || 'root') !== targetPath) return false;
                if (String(tp.searchType || 'all') !== targetType) return false;
                return true;
            });
            if (match) return match;
        }

        return null;
    }

    /**
     * 更新任务状态
     */
    async updateTask(taskId, updates) {
        // 确保taskId是数字类型进行比较
        const numericTaskId = parseInt(taskId);
        const taskIndex = this.taskQueue.findIndex(task => task.id === numericTaskId);
        if (taskIndex !== -1) {
            this.taskQueue[taskIndex] = { ...this.taskQueue[taskIndex], ...updates };
            await this.saveTasks();
        }
    }

    /**
     * 执行搜索任务（真实后台递归搜索）
     * 搜索结果的路径按数据列表方式保存到数据库（MongoDB 不可用时回退保存到任务结果文件）
     */
    async executeSearchTask(task) {
        try {
            const taskStartTime = Date.now();
            await this.updateTask(task.id, { status: 'running', startedAt: new Date().toISOString(), progress: 20 });

            const fsSync = require('fs');
            const pathManager = require('./path-manager');
            const { searchPath, searchPattern, searchType = 'all', serverSearchDirs = [] } = task.params;
            const keywordLower = String(searchPattern || '').toLowerCase();

            logger.info('开始执行搜索任务: id=%d, keyword=%s, path=%s, dirs=%d',
                task.id, searchPattern, searchPath, serverSearchDirs.length);

            // 兼容旧任务参数：未提供服务器目录时尝试直接使用searchPath
            const searchDirs = serverSearchDirs.length > 0 ? serverSearchDirs : [searchPath].filter(Boolean);

            const results = [];
            const seenPaths = new Set();
            const MAX_RESULTS = 5000; // 后台搜索结果上限，防止无限膨胀

            const searchRecursive = (currentDir) => {
                if (results.length >= MAX_RESULTS) return;

                let items;
                try {
                    items = fsSync.readdirSync(currentDir, { encoding: 'utf8' });
                } catch {
                    return; // 无法读取的目录直接跳过
                }

                for (const item of items) {
                    if (results.length >= MAX_RESULTS) return;

                    const itemPath = path.join(currentDir, item);
                    if (seenPaths.has(itemPath)) continue;

                    try {
                        const stats = fsSync.statSync(itemPath);
                        const isDir = stats.isDirectory();

                        // 按任务类型过滤（all=文件+目录）
                        const typeMatched =
                            searchType === 'all' ||
                            (searchType === 'files' && !isDir) ||
                            (searchType === 'directories' && isDir);

                        if (typeMatched && item.toLowerCase().includes(keywordLower)) {
                            const clientPath = pathManager.mapServerToClient(itemPath);
                            results.push({
                                name: item,
                                path: clientPath || itemPath,
                                parentPath: isDir ? (clientPath || itemPath) : path.dirname(clientPath || itemPath),
                                serverPath: itemPath,
                                type: isDir ? 'directory' : 'file',
                                size: stats.size,
                                mtime: stats.mtime
                            });
                            seenPaths.add(itemPath);
                        }

                        if (isDir) {
                            searchRecursive(itemPath);
                        }
                    } catch {
                        continue; // 忽略无法访问的文件
                    }
                }
            };

            await this.updateTask(task.id, { progress: 50 });

            for (const dir of searchDirs) {
                if (results.length >= MAX_RESULTS) break;
                try {
                    if (fsSync.existsSync(dir)) {
                        searchRecursive(dir);
                    } else {
                        logger.warn('搜索目录不存在，跳过: %s', dir);
                    }
                } catch (err) {
                    logger.warn('搜索目录失败: %s, %s', dir, err.message);
                }
            }

            await this.updateTask(task.id, { progress: 80 });

            // 搜索结果保存到数据库
            const savedToDb = await this.saveSearchResults(task, results, Date.now() - taskStartTime);

            const result = {
                searchPath,
                keyword: searchPattern,
                searchType,
                totalCount: results.length,
                truncated: results.length >= MAX_RESULTS,
                savedToDatabase: savedToDb,
                duration: Date.now() - taskStartTime
            };
            // MongoDB 不可用时，回退将结果列表保存到任务结果文件
            if (!savedToDb) {
                result.results = results;
            }

            await this.updateTask(task.id, {
                status: 'completed',
                completedAt: new Date().toISOString(),
                progress: 100,
                result
            });
            logger.info('搜索任务执行完成: id=%d, 结果数量=%d, 存入数据库=%s',
                task.id, results.length, savedToDb);

        } catch (error) {
            await this.updateTask(task.id, {
                status: 'failed',
                completedAt: new Date().toISOString(),
                error: error.message
            });
            logger.error('搜索任务执行失败: id=%d, error=%s', task.id, error.message);
        }
    }

    /**
     * 将搜索结果保存到数据库（MongoDB）
     * @returns {Promise<boolean>} 是否保存成功
     */
    async saveSearchResults(task, results, duration = 0) {
        try {
            const mongoose = require('mongoose');
            if (mongoose.connection.readyState !== 1) {
                logger.warn('MongoDB 未连接，搜索结果将回退保存到任务文件: taskId=%d', task.id);
                return false;
            }

            const SearchResult = require('../models/SearchResult');
            const { searchPath, searchPattern, searchType = 'all' } = task.params;

            await SearchResult.findOneAndUpdate(
                { taskId: task.id },
                {
                    $set: {
                        taskId: task.id,
                        username: task.username,
                        keyword: searchPattern,
                        searchPath: searchPath,
                        searchType: searchType,
                        items: results,
                        totalCount: results.length,
                        truncated: results.length >= 5000,
                        duration: duration,
                        completedAt: new Date()
                    }
                },
                { upsert: true, new: true }
            );
            return true;
        } catch (error) {
            logger.error('搜索结果保存到数据库失败: taskId=%d, error=%s', task.id, error.message);
            return false;
        }
    }

    /**
     * 执行归档任务
     */
    async executeArchiveTask(task) {
        let historyOperation = null;

        try {
            await this.updateTask(task.id, { status: 'running', startedAt: new Date().toISOString(), progress: 10 });

            const { sourcePath, targetPath } = task.params;
            const fs = require('fs').promises;
            const path = require('path');
            const OperationHistoryService = require('../services/OperationHistoryService');

            // 导入路径管理器实例
            const pathManager = require('./path-manager');

            await this.updateTask(task.id, { progress: 20 });

            // 将客户端路径转换为服务器路径
            // 检查源路径是否为客户端路径（不包含驱动器号）
            const serverSourcePath = sourcePath.includes(':\\') ? sourcePath : pathManager.mapClientToServer(sourcePath);

            // 检查目标路径是否为客户端路径（不包含驱动器号）
            const serverTargetPath = targetPath.includes(':\\') ? targetPath : pathManager.mapClientToServer(targetPath);

            logger.info('[归档任务] 路径映射: 源=%s -> %s, 目标=%s -> %s',
                sourcePath, serverSourcePath, targetPath, serverTargetPath);

            if (!serverSourcePath || !serverTargetPath) {
                throw new Error(`路径映射失败: 源路径=${sourcePath}, 目标路径=${targetPath}`);
            }

            // 获取源目录信息用于操作历史记录
            const sourceStats = await fs.stat(serverSourcePath);
            const itemType = sourceStats.isDirectory() ? 'directory' : 'file';

            // 记录操作历史开始
            try {
                historyOperation = await OperationHistoryService.startOperation(
                    { user: { username: task.username } },
                    'archive',
                    `归档${itemType === 'directory' ? '目录' : '文件'}: ${path.basename(serverSourcePath)}`,
                    [{
                        name: path.basename(serverSourcePath),
                        type: itemType,
                        path: sourcePath,
                        size: sourceStats.size || 0
                    }],
                    {
                        sourcePath: sourcePath,
                        targetPath: targetPath,
                        taskId: task.id
                    }
                );
                logger.info('[归档任务] 操作历史记录已创建: %s', historyOperation._id);
            } catch (historyError) {
                logger.error('[归档任务] 记录操作历史失败:', historyError);
            }

            await this.updateTask(task.id, { progress: 30 });

            // 检查源目录是否存在
            try {
                await fs.access(serverSourcePath);
            } catch {
                throw new Error(`源目录不存在: ${serverSourcePath}`);
            }

            await this.updateTask(task.id, { progress: 50 });

            // 构造完整的目标路径（目标目录+源目录名）
            const sourceName = path.basename(serverSourcePath);
            const fullTargetPath = path.join(serverTargetPath, sourceName);

            logger.info('[归档任务] 构造完整目标路径: %s -> %s', serverSourcePath, fullTargetPath);

            // 移动目录
            await this.updateTask(task.id, { progress: 70 });
            const finalTargetPath = await this.moveDirectory(serverSourcePath, fullTargetPath);

            // 更新结果中的实际目标路径
            const serverFinalTargetPath = finalTargetPath;

            await this.updateTask(task.id, { progress: 90 });

            const result = {
                sourcePath: serverSourcePath,
                targetPath: serverFinalTargetPath,
                archivedAt: new Date().toISOString()
            };

            await this.updateTask(task.id, {
                status: 'completed',
                completedAt: new Date().toISOString(),
                progress: 100,
                result
            });

            // 完成操作历史记录
            if (historyOperation) {
                try {
                    await OperationHistoryService.completeOperation(historyOperation._id, {
                        success: [{
                            name: path.basename(serverSourcePath),
                            path: result.targetPath
                        }],
                        failed: []
                    });
                    logger.info('[归档任务] 操作历史记录已完成: %s', historyOperation._id);
                } catch (completeError) {
                    logger.error('[归档任务] 完成操作历史失败:', completeError);
                }
            }

        } catch (error) {
            logger.error('[归档任务] 执行失败: id=%d, error=%s', task.id, error.message);
            await this.updateTask(task.id, {
                status: 'failed',
                completedAt: new Date().toISOString(),
                error: error.message
            });

            // 完成操作历史记录（失败）
            if (historyOperation) {
                try {
                    const OperationHistoryService = require('../services/OperationHistoryService');
                    await OperationHistoryService.completeOperation(historyOperation._id, {
                        success: [],
                        failed: [{ name: '归档操作', reason: error.message }]
                    });
                } catch (completeError) {
                    logger.error('[归档任务] 完成失败操作历史失败:', completeError);
                }
            }
        }
    }

    /**
     * 移动目录
     */
    async moveDirectory(source, target) {
        const fs = require('fs').promises;
        const path = require('path');

        // 确保目标目录存在
        const targetDir = path.dirname(target);
        await fs.mkdir(targetDir, { recursive: true });
        
        // 检查目标位置是否已存在同名文件/目录，如果存在则添加时间戳后缀
        let finalTarget = target;
        try {
            // 检查目标位置是否已存在同名文件/目录
            await fs.access(target);
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const targetName = path.basename(target);
            finalTarget = path.join(targetDir, `${targetName}_${timestamp}`);
            console.log(`[移动目录] 目标位置已存在，使用新名称: ${finalTarget}`);
        } catch {
            // 目标不存在，可以使用原名
            console.log(`[移动目录] 目标位置不存在，使用原名称: ${target}`);
        }

        console.log(`[移动目录] 尝试移动: ${source} -> ${finalTarget}`);
        await fs.rename(source, finalTarget);
        console.log(`[移动目录] 成功: ${source} -> ${finalTarget}`);
        return finalTarget;
    }

    /**
     * 启动任务处理器
     */
    async startTaskProcessor() {
        const { logger } = require('./logger');
        this.isProcessing = true;

        while (this.isProcessing) {
            try {
                const pendingTask = this.taskQueue.find(task => task.status === 'pending');

                if (pendingTask) {
                    // 保存任务到用户待办列表
                    await this.saveUserTask(pendingTask.username, pendingTask.id);

                    // 根据任务类型执行不同的处理逻辑
                    switch (pendingTask.type) {
                        case 'search':
                            await this.executeSearchTask(pendingTask);
                            break;
                        case 'archive':
                            await this.executeArchiveTask(pendingTask);
                            break;
                        default:
                            await this.updateTask(pendingTask.id, {
                                status: 'failed',
                                error: `未知任务类型: ${pendingTask.type}`
                            });
                    }
                } else {
                    // 没有待处理任务，等待一段时间
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }
            } catch (error) {
                // 使用 logger 而不是 console.error，避免产生过多日志
                logger.error('任务处理错误', {
                    taskId: error.taskId,
                    error: error.message,
                    stack: error.stack
                });
                await new Promise(resolve => setTimeout(resolve, 5000));
            }
        }
    }

    /**
     * 停止任务处理器
     */
    stopTaskProcessor() {
        this.isProcessing = false;
    }

    /**
     * 删除任务
     */
    async deleteTask(taskId) {
        // 确保taskId是数字类型进行比较
        const numericTaskId = parseInt(taskId);
        const taskIndex = this.taskQueue.findIndex(task => task.id === numericTaskId);
        if (taskIndex !== -1) {
            this.taskQueue.splice(taskIndex, 1);
            await this.saveTasks();
            
            // 从用户待办列表中移除
            const userTasks = await this.getUserTasks();
            for (const username in userTasks) {
                const userTaskIndex = userTasks[username].indexOf(numericTaskId);
                if (userTaskIndex !== -1) {
                    userTasks[username].splice(userTaskIndex, 1);
                    break;
                }
            }
            
            const data = await fs.readFile(this.noteFile, 'utf8');
            const noteData = JSON.parse(data);
            noteData.userTasks = userTasks;
            await fs.writeFile(this.noteFile, JSON.stringify(noteData, null, 2));
        }
    }
}

module.exports = TaskManager;