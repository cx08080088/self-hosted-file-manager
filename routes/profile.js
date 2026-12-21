const express = require('express');
const router = express.Router();
const { loadUsers, saveUsers } = require('../utils/permissions');
const bcrypt = require('bcryptjs');

/**
 * 渲染个人资料页面
 * GET /profile
 */
router.get('/', (req, res) => {
  res.render('profile', { user: req.user });
});

/**
 * 获取用户个人资料
 * GET /profile/profile 或 /api/user/profile
 */
router.get('/profile', (req, res) => {
  try {
    const user = req.user;
    
    // 不返回敏感信息
    const profile = {
      username: user.username,
      realName: user.realName || '',
      department: user.department || '',
      phone: user.phone || '',
      email: user.email || '',
      description: user.description || '',
      role: user.role,
      status: user.status,
      createdAt: user.createdAt
    };
    
    return res.json({
      success: true,
      data: profile
    });
  } catch (error) {
    console.error('获取个人资料失败:', error);
    return res.status(500).json({
      success: false,
      message: '获取个人资料失败'
    });
  }
});

/**
 * 更新用户个人资料
 * PUT /api/user/profile
 */
router.put('/profile', (req, res) => {
  try {
    const { realName, department, phone, email, description } = req.body;
    const username = req.user.username;
    
    // 加载用户数据
    const users = loadUsers();
    
    // 检查用户是否存在
    if (!users[username]) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
    
    // 更新用户信息
    users[username].realName = realName || '';
    users[username].department = department || '';
    users[username].phone = phone || '';
    users[username].email = email || '';
    users[username].description = description || '';
    users[username].updatedAt = new Date().toISOString();
    
    // 保存用户数据
    if (saveUsers(users)) {
      console.log(`[个人资料更新] 用户: ${username}`);
      return res.json({
        success: true,
        message: '个人资料更新成功'
      });
    } else {
      return res.status(500).json({
        success: false,
        message: '保存个人资料失败'
      });
    }
  } catch (error) {
    console.error('更新个人资料失败:', error);
    return res.status(500).json({
      success: false,
      message: '更新个人资料失败'
    });
  }
});

/**
 * 修改用户密码
 * POST /api/user/change-password
 */
router.post('/change-password', async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const username = req.user.username;
    
    // 表单验证
    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: '请填写当前密码和新密码'
      });
    }
    
    // 密码强度验证
    if (newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: '新密码长度至少为8位'
      });
    }
    
    // 加载用户数据
    const users = loadUsers();
    
    // 检查用户是否存在
    if (!users[username]) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
    
    // 验证当前密码
    const isCurrentPasswordValid = await bcrypt.compare(currentPassword, users[username].password);
    
    if (!isCurrentPasswordValid) {
      return res.status(401).json({
        success: false,
        message: '当前密码不正确'
      });
    }
    
    // 加密新密码
    const hashedNewPassword = await bcrypt.hash(newPassword, 10);
    
    // 更新密码
    users[username].password = hashedNewPassword;
    users[username].passwordChangedAt = new Date().toISOString();
    users[username].updatedAt = new Date().toISOString();
    
    // 保存用户数据
    if (saveUsers(users)) {
      console.log(`[密码修改] 用户: ${username}`);
      return res.json({
        success: true,
        message: '密码修改成功'
      });
    } else {
      return res.status(500).json({
        success: false,
        message: '保存密码失败'
      });
    }
  } catch (error) {
    console.error('修改密码失败:', error);
    return res.status(500).json({
      success: false,
      message: '修改密码失败'
    });
  }
});

module.exports = router;