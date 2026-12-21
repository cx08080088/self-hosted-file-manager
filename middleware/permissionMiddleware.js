/**
 * 权限验证中间件
 * 
 * 在文件操作时检查用户权限
 */

const permissionService = require('../services/permissionService');

/**
 * 创建权限验证中间件
 * @param {string} permissionType - 权限类型 (browse, upload, download, delete, createFolder, rename, modify, archive, archiveTarget)
 * @returns {Function} 中间件函数
 */
function checkPermission(permissionType) {
  return (req, res, next) => {
    try {
      // 检查用户是否已认证
      if (!req.isAuthenticated()) {
        return res.status(401).json({ 
          error: '请先登录',
          code: 'AUTH_REQUIRED'
        });
      }

      // 获取请求的路径
      let targetPath = '';
      
      // 从请求体中获取路径（POST/PUT请求）
      if (req.body && req.body.path) {
        targetPath = req.body.path;
      }
      // 从查询参数中获取路径（GET请求）
      else if (req.query.path) {
        targetPath = req.query.path;
      }
      // 从URL参数中获取路径
      else if (req.params.path) {
        targetPath = decodeURIComponent(req.params.path);
      }
      // 对于上传文件的特殊处理
      else if (req.files && req.files.length > 0) {
        // 从上传路径中提取目录
        const uploadPath = req.files[0].path;
        targetPath = uploadPath.substring(0, uploadPath.lastIndexOf('\\'));
      }
      
      // 如果没有找到路径，返回错误
      if (!targetPath) {
        return res.status(400).json({
          error: '未指定操作路径',
          code: 'MISSING_PATH'
        });
      }

      // 检查用户是否有指定路径的权限
      const hasPermission = permissionService.checkUserPermission(
        req.user.username,
        permissionType,
        targetPath
      );

      if (!hasPermission) {
        console.log(`[权限拒绝] 用户: ${req.user.username}, 权限: ${permissionType}, 路径: ${targetPath}`);
        
        // 检查是否是管理员，管理员应该有所有权限
        if (req.user.role === 'admin') {
          return next();
        }
        
        return res.status(403).json({
          error: '权限不足',
          code: 'PERMISSION_DENIED',
          requiredPermission: permissionType,
          path: targetPath
        });
      }

      // 将路径信息添加到请求对象中，供后续使用
      req.targetPath = targetPath;
      
      next();
    } catch (error) {
      console.error('[权限验证中间件错误]', error);
      return res.status(500).json({
        error: '权限验证失败',
        code: 'PERMISSION_CHECK_ERROR'
      });
    }
  };
}

/**
 * 创建目录所有者检查中间件
 * 用于检查用户是否是目录的所有者（创建者）
 */
function checkDirectoryOwnership() {
  return (req, res, next) => {
    try {
      // 管理员跳过检查
      if (req.user.role === 'admin') {
        return next();
      }

      // 获取目标路径
      let targetPath = '';
      if (req.body && req.body.path) {
        targetPath = req.body.path;
      } else if (req.query.path) {
        targetPath = req.query.path;
      } else if (req.params.path) {
        targetPath = decodeURIComponent(req.params.path);
      }

      // 获取用户的根目录路径
      const userDirectoryService = require('../services/userDirectoryService');
      const userRootPath = userDirectoryService.getUserRootPath(
        req.user.username,
        req.user.department || '',
        req.user.realName || ''
      );

      // 检查目标路径是否在用户的根目录下
      if (!targetPath.startsWith(userRootPath)) {
        return res.status(403).json({
          error: '只能操作自己的目录',
          code: 'OWNERSHIP_CHECK_FAILED',
          userRootPath: userRootPath,
          targetPath: targetPath
        });
      }

      req.targetPath = targetPath;
      next();
    } catch (error) {
      console.error('[目录所有者检查中间件错误]', error);
      return res.status(500).json({
        error: '目录所有者验证失败',
        code: 'OWNERSHIP_CHECK_ERROR'
      });
    }
  };
}

/**
 * 创建综合权限检查中间件
 * 同时检查权限和目录所有者
 * @param {string} permissionType - 权限类型
 * @returns {Function} 中间件函数
 */
function checkPermissionAndOwnership(permissionType) {
  return [checkPermission(permissionType), checkDirectoryOwnership()];
}

module.exports = {
  checkPermission,
  checkDirectoryOwnership,
  checkPermissionAndOwnership,
  // 预定义的常用权限检查中间件
  browseCheck: checkPermission('browse'),
  uploadCheck: checkPermission('upload'),
  downloadCheck: checkPermission('download'),
  deleteCheck: checkPermission('delete'),
  createFolderCheck: checkPermission('createFolder'),
  renameCheck: checkPermission('rename'),
  modifyCheck: checkPermission('modify'),
  archiveCheck: checkPermission('archive'),
  archiveTargetCheck: checkPermission('archiveTarget')
};