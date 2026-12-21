const express = require('express');
const router = express.Router();
const { loadUsers, saveUsers, addUser, updateUser, deleteUser } = require('../utils/permissions');
const bcrypt = require('bcryptjs');

// 管理员权限检查中间件
const requireAdmin = (req, res, next) => {
  if (req.isAuthenticated() && req.user.role === 'admin') {
    return next();
  }
  res.status(403).json({ error: '权限不足' });
};

// 管理员首页
router.get('/', requireAdmin, (req, res) => {
  res.render('admin', { user: req.user });
});

// 获取所有用户列表（支持分页）
router.get('/users', requireAdmin, (req, res) => {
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

    // 分页参数
    const page = parseInt(req.query.page) || 1;
    const pageSize = parseInt(req.query.pageSize) || 10;
    const total = userList.length;
    const totalPages = Math.ceil(total / pageSize);
    
    // 计算分页范围
    const startIndex = (page - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    
    // 分页数据
    const paginatedUsers = userList.slice(startIndex, endIndex);

    res.json({
      success: true,
      data: paginatedUsers,
      pagination: {
        page,
        pageSize,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('获取用户列表失败:', error);
    res.status(500).json({ error: '获取用户列表失败' });
  }
});

// 添加新用户
router.post('/users', requireAdmin, async (req, res) => {
  try {
    const { username, password, role, permissions, description, status, enabled, disabled, locked, expiresAt } = req.body;
    
    if (!username || !password) {
      return res.status(400).json({ error: '用户名和密码不能为空' });
    }
    
    // 检查用户是否已存在
    const users = loadUsers();
    if (users[username]) {
      return res.status(400).json({ error: '用户已存在' });
    }
    
    // 加密密码
    const hashedPassword = await bcrypt.hash(password, 10);
    
    const now = new Date().toISOString();
    
    const newUser = {
      username,
      password: hashedPassword,
      role: role || 'user',
      status: status || 'active',
      enabled: enabled !== false,
      disabled: disabled === true,
      locked: locked === true,
      expiresAt: expiresAt || null,
      permissions: permissions || {
        browse: [],
        upload: [],
        download: [],
        delete: [],
        createFolder: [],
        rename: []
      },
      description: description || '',
      createdAt: now,
      updatedAt: now
    };
    
    if (addUser(newUser)) {
      res.json({ success: true, message: '用户添加成功' });
    } else {
      res.status(500).json({ error: '添加用户失败' });
    }
  } catch (error) {
    console.error('添加用户失败:', error);
    res.status(500).json({ error: '添加用户失败' });
  }
});

// 更新用户信息（角色、描述、权限、状态）
router.put('/users/:username', requireAdmin, (req, res) => {
  try {
    const { username } = req.params;
    
    // 检查请求体是否存在
    if (!req.body || Object.keys(req.body).length === 0) {
      console.error('请求体为空或未定义');
      return res.status(400).json({ error: '请求体不能为空' });
    }
    
    const { role, description, permissions, status, enabled, disabled, locked, expiresAt } = req.body;
    
    console.log('更新用户请求 - 用户名:', username);
    console.log('请求体:', req.body);

    // 至少需要有一项更新内容
    if (typeof role === 'undefined' && typeof description === 'undefined' && typeof permissions === 'undefined' &&
        typeof status === 'undefined' && typeof enabled === 'undefined' && typeof disabled === 'undefined' && 
        typeof locked === 'undefined' && typeof expiresAt === 'undefined') {
      return res.status(400).json({ error: '没有要更新的内容' });
    }

    const updateData = { updatedAt: new Date().toISOString() };
    if (typeof role !== 'undefined') updateData.role = role;
    if (typeof description !== 'undefined') updateData.description = description;
    if (typeof permissions !== 'undefined') updateData.permissions = permissions;
    if (typeof status !== 'undefined') updateData.status = status;
    if (typeof enabled !== 'undefined') updateData.enabled = enabled;
    if (typeof disabled !== 'undefined') updateData.disabled = disabled;
    if (typeof locked !== 'undefined') updateData.locked = locked;
    if (typeof expiresAt !== 'undefined') updateData.expiresAt = expiresAt;

    if (updateUser(username, updateData)) {
      res.json({ success: true, message: '用户信息更新成功' });
    } else {
      res.status(500).json({ error: '更新用户信息失败' });
    }
  } catch (error) {
    console.error('更新用户信息失败:', error);
    if (error.message.includes('JSON')) {
      console.error('JSON解析错误，请求体可能是:', req.body);
      res.status(400).json({ error: '请求数据格式错误' });
    } else {
      res.status(500).json({ error: '更新用户信息失败' });
    }
  }
});

// 删除用户
router.delete('/users/:username', requireAdmin, (req, res) => {
  try {
    const { username } = req.params;
    
    if (username === 'admin') {
      return res.status(400).json({ error: '不能删除管理员账户' });
    }
    
    if (deleteUser(username)) {
      res.json({ success: true, message: '用户删除成功' });
    } else {
      res.status(500).json({ error: '删除用户失败' });
    }
  } catch (error) {
    console.error('删除用户失败:', error);
    res.status(500).json({ error: '删除用户失败' });
  }
});

// 修改用户密码
router.put('/users/:username/password', requireAdmin, async (req, res) => {
  try {
    const { username } = req.params;
    const { newPassword } = req.body;
    
    if (!newPassword) {
      return res.status(400).json({ error: '新密码不能为空' });
    }
    
    const users = loadUsers();
    if (!users[username]) {
      return res.status(404).json({ error: '用户不存在' });
    }
    
    // 加密新密码
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    users[username].password = hashedPassword;
    
    if (saveUsers(users)) {
      res.json({ success: true, message: '密码修改成功' });
    } else {
      res.status(500).json({ error: '修改密码失败' });
    }
  } catch (error) {
    console.error('修改用户密码失败:', error);
    res.status(500).json({ error: '修改用户密码失败' });
  }
});

// 更新用户状态
router.put('/users/:username/status', requireAdmin, (req, res) => {
  try {
    const { username } = req.params;
    const { enabled, disabled, locked, expiresAt } = req.body;
    
    console.log('更新用户状态请求 - 用户名:', username);
    console.log('状态数据:', req.body);

    const users = loadUsers();
    if (!users[username]) {
      return res.status(404).json({ error: '用户不存在' });
    }

    // 更新状态字段
    if (typeof enabled !== 'undefined') users[username].enabled = enabled;
    if (typeof disabled !== 'undefined') users[username].disabled = disabled;
    if (typeof locked !== 'undefined') users[username].locked = locked;
    if (typeof expiresAt !== 'undefined') users[username].expiresAt = expiresAt;
    
    // 更新状态描述
    if (users[username].disabled === true) {
      users[username].status = 'disabled';
    } else if (users[username].locked === true) {
      users[username].status = 'locked';
    } else if (users[username].expiresAt && new Date(users[username].expiresAt) < new Date()) {
      users[username].status = 'expired';
    } else {
      users[username].status = 'active';
    }
    
    // 更新时间戳
    users[username].updatedAt = new Date().toISOString();

    if (saveUsers(users)) {
      res.json({ success: true, message: '用户状态更新成功' });
    } else {
      res.status(500).json({ error: '更新用户状态失败' });
    }
  } catch (error) {
    console.error('更新用户状态失败:', error);
    res.status(500).json({ error: '更新用户状态失败' });
  }
});

// 获取用户状态详情
router.get('/users/:username/status', requireAdmin, (req, res) => {
  try {
    const { username } = req.params;
    
    const users = loadUsers();
    if (!users[username]) {
      return res.status(404).json({ error: '用户不存在' });
    }

    const user = users[username];
    const now = new Date();
    const expiresAt = user.expiresAt ? new Date(user.expiresAt) : null;
    const isExpired = expiresAt && expiresAt < now;
    const daysUntilExpiry = expiresAt ? Math.ceil((expiresAt - now) / (1000 * 60 * 60 * 24)) : null;

    const statusInfo = {
      username: user.username,
      status: user.status || 'active',
      enabled: user.enabled !== false,
      disabled: user.disabled === true,
      locked: user.locked === true,
      expired: isExpired,
      expiresAt: user.expiresAt,
      daysUntilExpiry: daysUntilExpiry,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt
    };

    res.json(statusInfo);
  } catch (error) {
    console.error('获取用户状态失败:', error);
    res.status(500).json({ error: '获取用户状态失败' });
  }
});

module.exports = router;