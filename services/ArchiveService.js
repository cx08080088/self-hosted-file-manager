/**
 * 归档服务 - 处理文件和目录的归档逻辑
 */

const fs = require('fs-extra');
const path = require('path');
const pathManager = require('../utils/path-manager');
const { hasArchivePermission, getArchiveTarget } = require('../utils/permissions');

class ArchiveService {
  /**
   * 评估归档复杂度
   * @param {string} sourcePath - 源路径（客户端）
   * @param {Object} user - 用户对象
   * @returns {Promise<Object>} 评估结果
   */
  async evaluateArchive(sourcePath, user) {
    if (!sourcePath) {
      throw new Error('源路径不能为空');
    }

    // 验证归档权限
    const archivePermission = hasArchivePermission(user, sourcePath);
    if (!archivePermission.canArchive) {
      throw new Error(archivePermission.reason || '没有归档权限');
    }

    // 使用路径管理器获取真实路径
    const realSourcePath = pathManager.mapClientToServer(sourcePath, user);

    // 检查路径映射是否成功
    if (!realSourcePath) {
      throw new Error('源路径映射失败');
    }

    // 检查源路径是否存在
    if (!await fs.pathExists(realSourcePath)) {
      throw new Error('源路径不存在');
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
              try {
                await analyzeDirectory(itemPath);
              } catch (subDirError) {
                console.warn(`分析子目录失败: ${itemPath}`, subDirError.message);
              }
            } else {
              fileCount++;
              totalSize += stats.size;
            }
          } catch (statError) {
            console.warn(`获取文件统计信息失败: ${itemPath}`, statError.message);
            itemCount++;
          }
        }
      } catch (readdirError) {
        console.warn(`读取目录失败: ${dirPath}`, readdirError.message);
      }
    };

    try {
      await analyzeDirectory(realSourcePath);
      return {
        itemCount,
        directoryCount,
        fileCount,
        totalSize
      };
    } catch (error) {
      console.warn('归档评估分析失败，返回估算值:', error.message);
      return {
        itemCount: Math.max(itemCount, 100),
        directoryCount,
        fileCount,
        totalSize: Math.max(totalSize, 50 * 1024 * 1024),
        estimated: true
      };
    }
  }

  /**
   * 执行归档操作
   * @param {string} sourcePath - 源路径（客户端）
   * @param {string} targetPath - 目标路径（客户端，可选）
   * @param {Object} user - 用户对象
   * @returns {Promise<Object>} 归档结果
   */
  async archive(sourcePath, targetPath, user) {
    if (!sourcePath) {
      throw new Error('源路径不能为空');
    }

    // 获取归档目标路径
    let finalTargetPath = targetPath;
    if (!finalTargetPath) {
      finalTargetPath = getArchiveTarget(user);
      if (!finalTargetPath) {
        throw new Error('未配置归档目标路径');
      }
    }

    // 检查归档权限
    const archivePermission = hasArchivePermission(user, sourcePath, finalTargetPath);
    if (!archivePermission.canArchive) {
      throw new Error(archivePermission.reason || '无权限执行此归档操作');
    }

    // 路径映射
    const serverSourcePath = pathManager.mapClientToServer(sourcePath, user);
    const serverTargetPath = pathManager.mapClientToServer(finalTargetPath, user);

    if (!serverSourcePath || !serverTargetPath) {
      throw new Error('路径映射失败');
    }

    // 检查源路径是否存在
    if (!await fs.pathExists(serverSourcePath)) {
      throw new Error('源路径不存在');
    }

    // 确保目标目录存在
    await fs.ensureDir(serverTargetPath);

    // 获取源路径的名称
    const sourceStats = await fs.stat(serverSourcePath);
    const sourceName = path.basename(serverSourcePath);
    const finalDestination = path.join(serverTargetPath, sourceName);

    // 检查目标位置是否已存在同名文件/目录
    if (await fs.pathExists(finalDestination)) {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
      const nameWithoutExt = path.parse(sourceName).name;
      const ext = path.parse(sourceName).ext;
      const newName = sourceStats.isDirectory()
        ? `${nameWithoutExt}_${timestamp}`
        : `${nameWithoutExt}_${timestamp}${ext}`;

      const finalDestinationWithTimestamp = path.join(serverTargetPath, newName);

      await fs.move(serverSourcePath, finalDestinationWithTimestamp, { overwrite: false });

      return {
        success: true,
        message: '归档成功（已重命名避免冲突）',
        sourcePath: serverSourcePath,
        targetPath: finalDestinationWithTimestamp
      };
    } else {
      await fs.move(serverSourcePath, finalDestination, { overwrite: false });

      return {
        success: true,
        message: '归档成功',
        sourcePath: serverSourcePath,
        targetPath: finalDestination
      };
    }
  }

  /**
   * 获取归档权限信息
   * @param {Object} user - 用户对象
   * @returns {Object} 权限信息
   */
  getArchivePermissions(user) {
    if (!user) {
      throw new Error('用户未认证');
    }

    // 获取用户的所有 archiveTarget 权限目录
    const archiveTargets = [];
    if (user.permissions && Array.isArray(user.permissions.archiveTarget)) {
      archiveTargets.push(...user.permissions.archiveTarget);
    }
    
    // 如果用户是管理员，添加默认归档目录
    if (user.role === 'admin' && !archiveTargets.includes('/mnt/usb-archive/案件归档目录')) {
      archiveTargets.push('/mnt/usb-archive/案件归档目录');
    }

    return {
      canArchive: user.role === 'admin' || (user.permissions && user.permissions.archive),
      archiveTarget: getArchiveTarget(user),
      archiveTargets: archiveTargets // 返回所有权限的目录列表
    };
  }

  /**
   * 检查目录是否已被归档删除
   * @param {string} serverPath - 服务器路径
   * @param {Object} taskManager - 任务管理器实例
   * @returns {Promise<Object>} 检查结果
   */
  async checkIfDirectoryArchived(serverPath, taskManager) {
    try {
      if (!taskManager || !taskManager.taskQueue) {
        return { isArchived: false };
      }

      // 查找所有已完成的归档任务
      const completedArchiveTasks = taskManager.taskQueue.filter(task =>
        task.type === 'archive' &&
        task.status === 'completed' &&
        task.result &&
        task.result.sourcePath === serverPath
      );

      if (completedArchiveTasks.length > 0) {
        const latestTask = completedArchiveTasks[completedArchiveTasks.length - 1];
        return {
          isArchived: true,
          archivedAt: latestTask.result.archivedAt,
          targetPath: latestTask.result.targetPath,
          taskId: latestTask.id
        };
      }

      return { isArchived: false };
    } catch (error) {
      console.error('检查归档状态失败:', error);
      return { isArchived: false };
    }
  }
}

module.exports = new ArchiveService();
