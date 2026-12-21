/**
 * 用户API路由
 * 
 * 提供用户权限查询和目录管理功能
 */

const express = require('express');
const router = express.Router();
const { loadUsers, saveUsers } = require('../utils/permissions');
const permissionService = require('../services/permissionService');
const userDirectoryService = require('../services/userDirectoryService');

// 确保用户已认证的中间件
const ensureAuthenticated = (req, res, next) => {
  if (req.isAuthenticated()) {
    return next();
  }
  res.status(401).json({ error: '请先登录' });
};

// 管理员权限检查中间件
const requireAdmin = (req, res, next) => {
  if (req.isAuthenticated() && req.user.role === 'admin') {
    return next();
  }
  res.status(403).json({ error: '权限不足' });
};

/**
 * 获取所有用户列表（管理员专用）
 * GET /api/users
 */
router.get('/', requireAdmin, (req, res) => {
  try {
    const users = loadUsers();
    const userList = Object.keys(users).map(username => ({
      username: users[username].username,
      role: users[username].role,
      status: users[username].status || 'active',
      enabled: users[username].enabled !== false,
      disabled: users[username].disabled === true,
      locked: users[username].locked === true,
      expiresAt: users[username].expiresAt,
      permissions: users[username].permissions,
      description: users[username].description,
      createdAt: users[username].createdAt,
      updatedAt: users[username].updatedAt
    }));
    res.json({ success: true, data: userList });
  } catch (error) {
    console.error('[获取用户列表失败]', error);
    res.status(500).json({ error: '获取用户列表失败' });
  }
});

/**
 * 获取用户统计信息（管理员专用）
 * GET /api/users/stats
 */
router.get('/stats', requireAdmin, (req, res) => {
  try {
    const users = loadUsers();
    const userList = Object.keys(users).map(username => ({
      username: users[username].username,
      role: users[username].role,
      status: users[username].status || 'active',
      enabled: users[username].enabled !== false,
      locked: users[username].locked === true,
    }));

    const stats = {
      total: userList.length,
      active: userList.filter(u => u.status === 'active' && u.enabled).length,
      inactive: userList.filter(u => u.status === 'inactive' || !u.enabled).length,
      admins: userList.filter(u => u.role === 'admin').length,
      regular: userList.filter(u => u.role === 'user').length,
    };

    res.json({ success: true, data: stats });
  } catch (error) {
    console.error('[获取用户统计失败]', error);
    res.status(500).json({ error: '获取用户统计失败' });
  }
});

/**
 * 获取当前用户的权限摘要
 * GET /api/user/permissions
 */
router.get('/permissions', ensureAuthenticated, (req, res) => {
  try {
    const permissionSummary = permissionService.getUserPermissionSummary(req.user.username);
    
    if (!permissionSummary) {
      return res.status(404).json({ error: '未找到用户权限信息' });
    }
    
    res.json({
      success: true,
      data: permissionSummary
    });
  } catch (error) {
    console.error('[获取用户权限摘要失败]', error);
    res.status(500).json({ error: '获取权限信息失败' });
  }
});

/**
 * 获取当前用户的根目录信息
 * GET /api/user/directory
 */
router.get('/directory', ensureAuthenticated, async (req, res) => {
  try {
    const user = loadUsers()[req.user.username];
    if (!user) {
      return res.status(404).json({ error: '用户不存在' });
    }
    
    const directoryInfo = await userDirectoryService.getUserDirectoryInfo(
      user.username,
      user.department || '',
      user.realName || ''
    );
    
    if (!directoryInfo) {
      return res.status(404).json({ error: '用户目录不存在' });
    }
    
    res.json({
      success: true,
      data: {
        ...directoryInfo,
        pathSegments: directoryInfo.path.split('\\'),
        isRootOwner: true
      }
    });
  } catch (error) {
    console.error('[获取用户目录信息失败]', error);
    res.status(500).json({ error: '获取目录信息失败' });
  }
});

/**
 * 检查用户对指定路径的权限
 * POST /api/user/check-permission
 */
router.post('/check-permission', ensureAuthenticated, (req, res) => {
  try {
    const { path, permissionType } = req.body;
    
    if (!path || !permissionType) {
      return res.status(400).json({ error: '缺少路径或权限类型参数' });
    }
    
    const hasPermission = permissionService.checkUserPermission(
      req.user.username,
      permissionType,
      path
    );
    
    res.json({
      success: true,
      data: {
        path,
        permissionType,
        hasPermission,
        userRole: req.user.role
      }
    });
  } catch (error) {
    console.error('[检查用户权限失败]', error);
    res.status(500).json({ error: '权限检查失败' });
  }
});

/**
 * 获取所有可用的角色配置
 * GET /api/user/roles
 */
router.get('/roles', ensureAuthenticated, (req, res) => {
  try {
    // 只有管理员可以查看所有角色配置
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: '权限不足' });
    }
    
    const roles = permissionService.getAllRoles();
    
    // 处理角色数据，移除敏感信息
    const processedRoles = {};
    Object.keys(roles).forEach(roleKey => {
      processedRoles[roleKey] = {
        name: roles[roleKey].name,
        description: roles[roleKey].description,
        maxStorageSize: roles[roleKey].maxStorageSize,
        allowedFileTypes: roles[roleKey].allowedFileTypes,
        hasPermission: Object.keys(roles[roleKey].permissions).reduce((acc, perm) => {
          acc[perm] = roles[roleKey].permissions[perm].length > 0;
          return acc;
        }, {})
      };
    });
    
    res.json({
      success: true,
      data: processedRoles
    });
  } catch (error) {
    console.error('[获取角色配置失败]', error);
    res.status(500).json({ error: '获取角色配置失败' });
  }
});

/**
 * 获取用户详细信息
 * GET /api/user/profile
 */
router.get('/profile', ensureAuthenticated, (req, res) => {
  try {
    const users = loadUsers();
    const user = users[req.user.username];
    
    if (!user) {
      return res.status(404).json({ error: '用户不存在' });
    }
    
    // 获取权限摘要
    const permissionSummary = permissionService.getUserPermissionSummary(req.user.username);
    
    // 获取目录信息
    userDirectoryService.getUserDirectoryInfo(
      user.username,
      user.department || '',
      user.realName || ''
    ).then(directoryInfo => {
      res.json({
        success: true,
        data: {
          username: user.username,
          realName: user.realName,
          department: user.department,
          phone: user.phone,
          role: user.role,
          status: user.status || 'active',
          enabled: user.enabled !== false,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
          permissions: permissionSummary,
          directory: directoryInfo
        }
      });
    }).catch(error => {
      console.error('[获取用户详细信息失败]', error);
      res.status(500).json({ error: '获取用户信息失败' });
    });
  } catch (error) {
    console.error('[获取用户详细信息失败]', error);
    res.status(500).json({ error: '获取用户信息失败' });
  }
});

module.exports = router;