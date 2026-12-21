const express = require('express');
const router = express.Router();
const { loadUsers } = require('../utils/permissions');

// 管理员权限检查中间件
const { requireAdmin } = require('../middleware/enhancedPermissionMiddleware');

// 获取所有用户列表（替换原来的角色列表）
router.get('/', requireAdmin(), (req, res) => {
  try {
    const users = loadUsers();
    const userList = Object.keys(users).map(username => ({
      username,
      role: users[username].role || 'user',
      description: users[username].description || '',
      enabled: users[username].enabled !== false,
      disabled: users[username].disabled === true,
      locked: users[username].locked === true,
      status: users[username].status || 'active'
    }));

    res.json({
      success: true,
      message: '获取用户列表成功',
      data: userList
    });
  } catch (error) {
    console.error('获取用户列表失败:', error);
    res.status(500).json({
      success: false,
      message: '获取用户列表失败',
      error: error.message
    });
  }
});

// 获取所有用户列表（兼容前端调用）
router.get('/users', requireAdmin(), (req, res) => {
  try {
    const users = loadUsers();
    const userList = Object.keys(users).map(username => ({
      username,
      role: users[username].role || 'user',
      description: users[username].description || '',
      enabled: users[username].enabled !== false,
      disabled: users[username].disabled === true,
      locked: users[username].locked === true,
      status: users[username].status || 'active',
      permissions: users[username].permissions || {},
      createdAt: users[username].createdAt,
      updatedAt: users[username].updatedAt
    }));

    res.json({
      success: true,
      message: '获取用户列表成功',
      data: userList
    });
  } catch (error) {
    console.error('获取用户列表失败:', error);
    res.status(500).json({
      success: false,
      message: '获取用户列表失败',
      error: error.message
    });
  }
});

module.exports = router;