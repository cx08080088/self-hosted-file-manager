/**
 * 增强权限验证中间件
 * 严格按照绑定的角色权限设置的目录进行操作验证
 */

const path = require('path');
const pathAdapter = require('../utils/path-adapter');
const roleService = require('../services/roleService');
const userDirectoryService = require('../services/userDirectoryService');

/**
 * 权限验证中间件生成器
 * @param {string} permissionType - 权限类型 (browse, upload, download, delete, createFolder, rename, modify, archive, archiveTarget)
 * @returns {Function} Express中间件函数
 */
function requirePermission(permissionType) {
  return async (req, res, next) => {
    try {
      // 检查用户是否已登录
      if (!req.session || !req.session.username) {
        return res.status(401).json({
          success: false,
          message: '请先登录'
        });
      }

      const username = req.session.username;
      
      // 获取目标路径 - 从请求参数或请求体中提取
      let targetPath = null;
      
      // 从不同的请求来源获取路径
      if (req.query.path) {
        targetPath = req.query.path;
      } else if (req.body.path) {
        targetPath = req.body.path;
      } else if (req.body.directory) {
        targetPath = req.body.directory;
      } else if (req.params.path) {
        targetPath = req.params.path;
      } else if (req.body.targetPath) {
        targetPath = req.body.targetPath;
      } else if (req.body.target) {
        targetPath = req.body.target;
      } else if (req.file && req.file.path) {
        targetPath = req.file.path;
      }

      // 如果是创建文件夹操作，从请求中获取父目录
      if (permissionType === 'createFolder' && req.body.parentDir) {
        targetPath = req.body.parentDir;
      }

      // 如果是重命名操作，需要检查源路径和目标路径的权限
      if (permissionType === 'rename') {
        const sourcePath = req.body.oldPath || req.body.sourcePath || req.body.path;
        const destPath = req.body.newPath || req.body.destPath || req.body.newName;
        
        if (!sourcePath || !destPath) {
          return res.status(400).json({
            success: false,
            message: '重命名操作需要源路径和目标路径'
          });
        }
        
        // 检查源路径的删除权限和目标路径的创建权限
        const sourcePermission = await roleService.checkUserPermission(username, 'delete', sourcePath);
        const destParentPath = path.dirname(destPath);
        const destPermission = await roleService.checkUserPermission(username, 'createFolder', destParentPath);
        
        if (!sourcePermission.hasPermission || !destPermission.hasPermission) {
          return res.status(403).json({
            success: false,
            message: '权限不足',
            details: {
              source: sourcePermission.reason,
              destination: destPermission.reason
            }
          });
        }
        
        return next();
      }

      // 如果是归档操作，需要检查源路径和目标路径
      if (permissionType === 'archive') {
        const sourcePath = req.body.sourcePath || req.body.path;
        const targetPath = req.body.targetPath || req.body.archiveTarget;
        
        if (!sourcePath || !targetPath) {
          return res.status(400).json({
            success: false,
            message: '归档操作需要源路径和目标路径'
          });
        }
        
        // 检查源路径的读取权限和目标路径的创建权限
        const sourcePermission = await roleService.checkUserPermission(username, 'browse', sourcePath);
        const targetPermission = await roleService.checkUserPermission(username, 'archiveTarget', targetPath);
        
        if (!sourcePermission.hasPermission || !targetPermission.hasPermission) {
          return res.status(403).json({
            success: false,
            message: '权限不足',
            details: {
              source: sourcePermission.reason,
              target: targetPermission.reason
            }
          });
        }
        
        return next();
      }

      // 如果没有找到目标路径，根据请求类型进行默认处理
      if (!targetPath) {
        // 对于浏览操作，如果没有指定路径，使用默认路径
        if (permissionType === 'browse') {
          targetPath = pathAdapter.PHYSICAL_ROOT;
        } else {
          return res.status(400).json({
            success: false,
            message: '无法确定操作目标路径'
          });
        }
      }

      // 规范化路径
      targetPath = path.resolve(targetPath);

      // 检查用户权限
      const permissionResult = await roleService.checkUserPermission(username, permissionType, targetPath);
      
      if (!permissionResult.hasPermission) {
        console.warn(`[权限拒绝] 用户: ${username}, 权限: ${permissionType}, 路径: ${targetPath}, 原因: ${permissionResult.reason}`);
        
        return res.status(403).json({
          success: false,
          message: '权限不足',
          details: {
            permission: permissionType,
            path: targetPath,
            reason: permissionResult.reason,
            allowedPaths: permissionResult.permissionPaths || []
          }
        });
      }

      console.log(`[权限验证通过] 用户: ${username}, 权限: ${permissionType}, 路径: ${targetPath}`);
      next();
    } catch (error) {
      console.error('权限验证中间件错误:', error);
      res.status(500).json({
        success: false,
        message: '权限验证失败',
        error: error.message
      });
    }
  };
}

/**
 * 批量操作权限验证中间件
 * 用于批量删除、移动等操作
 */
function requireBatchPermission(permissionType) {
  return async (req, res, next) => {
    try {
      // 检查用户是否已登录
      if (!req.session || !req.session.username) {
        return res.status(401).json({
          success: false,
          message: '请先登录'
        });
      }

      const username = req.session.username;
      
      // 获取批量操作的路径列表
      let paths = [];
      
      if (req.body.paths && Array.isArray(req.body.paths)) {
        paths = req.body.paths;
      } else if (req.body.items && Array.isArray(req.body.items)) {
        paths = req.body.items.map(item => item.path || item);
      } else if (req.body.selectedItems && Array.isArray(req.body.selectedItems)) {
        paths = req.body.selectedItems.map(item => item.path || item);
      } else {
        return res.status(400).json({
          success: false,
          message: '批量操作需要指定路径列表'
        });
      }

      // 检查每个路径的权限
      const permissionResults = [];
      let hasAllPermissions = true;
      
      for (const targetPath of paths) {
        if (!targetPath) continue;
        
        const normalizedPath = path.resolve(targetPath);
        const permissionResult = await roleService.checkUserPermission(username, permissionType, normalizedPath);
        
        permissionResults.push({
          path: normalizedPath,
          hasPermission: permissionResult.hasPermission,
          reason: permissionResult.reason
        });
        
        if (!permissionResult.hasPermission) {
          hasAllPermissions = false;
        }
      }

      if (!hasAllPermissions) {
        const deniedPaths = permissionResults.filter(r => !r.hasPermission);
        
        console.warn(`[批量权限拒绝] 用户: ${username}, 权限: ${permissionType}, 拒绝路径数: ${deniedPaths.length}`);
        
        return res.status(403).json({
          success: false,
          message: '批量操作权限不足',
          details: {
            totalPaths: paths.length,
            deniedPaths: deniedPaths,
            permissionType
          }
        });
      }

      console.log(`[批量权限验证通过] 用户: ${username}, 权限: ${permissionType}, 路径数: ${paths.length}`);
      next();
    } catch (error) {
      console.error('批量权限验证中间件错误:', error);
      res.status(500).json({
        success: false,
        message: '批量权限验证失败',
        error: error.message
      });
    }
  };
}

/**
 * 用户目录访问权限验证
 * 专门用于验证用户是否可以访问特定用户的目录
 */
function requireUserDirectoryAccess() {
  return async (req, res, next) => {
    try {
      if (!req.session || !req.session.username) {
        return res.status(401).json({
          success: false,
          message: '请先登录'
        });
      }

      const currentUsername = req.session.username;
      const targetUsername = req.params.username || req.query.username;
      
      if (!targetUsername) {
        return res.status(400).json({
          success: false,
          message: '未指定目标用户'
        });
      }

      // 管理员可以访问所有用户目录
      if (currentUsername === 'admin') {
        return next();
      }

      // 用户只能访问自己的目录
      if (currentUsername !== targetUsername) {
        return res.status(403).json({
          success: false,
          message: '只能访问自己的用户目录'
        });
      }

      next();
    } catch (error) {
      console.error('用户目录访问权限验证错误:', error);
      res.status(500).json({
        success: false,
        message: '权限验证失败',
        error: error.message
      });
    }
  };
}

/**
 * 管理员权限验证中间件
 */
function requireAdmin() {
  return async (req, res, next) => {
    try {
      // 检查是否已登录 - 支持多种session格式
      if (!req.session) {
        console.warn('[权限检查] Session不存在');
        return res.status(401).json({
          success: false,
          message: '请先登录'
        });
      }

      // 尝试从不同的session字段获取用户信息
      const userInfo = req.session.user || req.session.passport?.user || req.session.username;

      if (!userInfo) {
        console.warn('[权限检查] 用户信息不存在');
        return res.status(401).json({
          success: false,
          message: '请先登录'
        });
      }

      // 获取username - 支持多种格式
      const username = userInfo.username || userInfo;

      // 检查是否为管理员 - 需要从配置文件读取用户状态
      if (username !== 'admin') {
        console.warn(`[权限检查] 用户不是管理员: ${username}`);
        return res.status(403).json({
          success: false,
          message: '需要管理员权限'
        });
      }

      // 【关键修复】检查管理员用户是否被禁用
      const fs = require('fs').promises;
      const path = require('path');
      const usersFilePath = path.join(__dirname, '../config/users.json');
      
      try {
        const usersData = await fs.readFile(usersFilePath, 'utf8');
        const users = JSON.parse(usersData);
        const adminUser = users['admin'];
        
        if (adminUser && adminUser.disabled === true) {
          console.warn(`[权限检查] 管理员用户已被禁用: ${username}`);
          // 清除session
          req.session.destroy();
          return res.status(403).json({
            success: false,
            message: '用户已被禁用，请联系管理员'
          });
        }
      } catch (readError) {
        console.error('[权限检查] 读取用户配置失败:', readError);
        // 如果读取失败，继续执行（避免系统锁定）
      }

      console.log(`[权限检查通过] 用户: ${username}`);
      next();
    } catch (error) {
      console.error('管理员权限验证错误:', error);
      res.status(500).json({
        success: false,
        message: '权限验证失败',
        error: error.message
      });
    }
  };
}

module.exports = {
  requirePermission,
  requireBatchPermission,
  requireUserDirectoryAccess,
  requireAdmin
};