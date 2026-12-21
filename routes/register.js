/**
 * 用户注册路由
 * 处理用户注册请求
 */

const express = require('express');
const router = express.Router();
const { loadUsers, saveUsers } = require('../utils/permissions');
const bcrypt = require('bcryptjs');
const userDirectoryService = require('../services/userDirectoryService');
const permissionService = require('../services/permissionService');
const roleService = require('../services/roleService');

/**
 * 注册页面
 */
router.get('/', async (req, res) => {
  try {
    const roles = await roleService.getRoles();
    
    // 【自定义角色过滤】过滤掉系统角色（guest、user、admin），只显示自定义角色
    const systemRoles = ['guest', 'user', 'admin'];
    const availableRoles = Object.entries(roles)
      .filter(([key]) => !systemRoles.includes(key))  // 过滤掉系统角色
      .map(([key, role]) => ({
        key,
        name: role.name || key,
        description: role.description || ''
      }));

    console.log('[注册页面] 自定义角色数量:', availableRoles.length);

    res.render('register', {
      error: req.flash('error'),
      success_msg: req.flash('success_msg'),
      error_msg: req.flash('error_msg'),
      roles: availableRoles,
      // 如果没有自定义角色，默认使用 user 角色（隐藏字段）
      defaultRole: 'user'
    });
  } catch (error) {
    console.error('[注册页面] 获取角色列表失败:', error);
    res.render('register', {
      error: req.flash('error'),
      success_msg: req.flash('success_msg'),
      error_msg: req.flash('error_msg'),
      roles: [],
      defaultRole: 'user'
    });
  }
});

/**
 * 处理用户注册请求
 */
router.post('/', async (req, res) => {
  try {
    const { username, realName, department, phone, password, confirmPassword, role } = req.body;

    // 输入验证
    if (!username || !realName || !department || !phone || !password || !confirmPassword) {
      req.flash('error_msg', '所有字段都必须填写');
      return res.redirect('/register');
    }

    // 验证用户名格式
    if (username.length < 3 || username.length > 20) {
      req.flash('error_msg', '用户名长度应在3-20个字符之间');
      return res.redirect('/register');
    }

    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
      req.flash('error_msg', '用户名只能包含字母、数字和下划线');
      return res.redirect('/register');
    }

    // 验证手机号格式
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      req.flash('error_msg', '请输入有效的11位手机号码');
      return res.redirect('/register');
    }

    // 验证密码长度
    if (password.length < 6) {
      req.flash('error_msg', '密码至少需要6个字符');
      return res.redirect('/register');
    }

    // 验证密码一致性
    if (password !== confirmPassword) {
      req.flash('error_msg', '两次输入的密码不一致');
      return res.redirect('/register');
    }

    // 验证角色选择（只允许自定义角色，如果没有自定义角色则默认使用 user 角色）
    const roles = await roleService.getRoles();
    const systemRoles = ['guest', 'user', 'admin'];
    const customRoleKeys = Object.keys(roles).filter(key => !systemRoles.includes(key));
    
    // 如果没有自定义角色，默认使用 user 角色
    let selectedRole = 'user';
    
    // 如果有自定义角色且用户选择了，则使用用户选择的角色
    if (customRoleKeys.length > 0 && role && customRoleKeys.includes(role)) {
      selectedRole = role;
    }
    
    console.log(`[注册验证] 自定义角色数量: ${customRoleKeys.length}, 使用角色: ${selectedRole}`);

    // 检查用户是否已存在（用户名唯一性验证）
    const users = loadUsers();
    if (users[username]) {
      req.flash('error_msg', '用户名已存在，请选择其他用户名，');
      return res.redirect('/register');
    }

    // 【手机号唯一性验证】检查手机号是否已被其他用户使用
    const existingUserByPhone = Object.values(users).find(user => user.phone === phone);
    if (existingUserByPhone) {
      console.log(`[注册验证] 手机号已被使用: ${phone}, 归属用户: ${existingUserByPhone.username}`);
      req.flash('error_msg', '该手机号已被其他用户注册，请使用其他手机号');
      return res.redirect('/register');
    }

    // 加密密码
    const hashedPassword = await bcrypt.hash(password, 10);

    const now = new Date().toISOString();

    // 创建新用户对象
    const newUser = {
      username,
      password: hashedPassword,
      realName,
      department,
      phone,
      role: selectedRole,  // 使用验证后的角色
      status: 'active',
      enabled: true,
      disabled: false,
      locked: false,
      expiresAt: null,
      // 权限将在创建用户目录后设置
      permissions: {},
      description: `${realName} (${department})`,
      createdAt: now,
      updatedAt: now
    };

    // 保存用户基本信息
    users[username] = newUser;
    if (!saveUsers(users)) {
      req.flash('error_msg', '注册失败，请稍后重试');
      return res.redirect('/register');
    }

    // 创建用户根目录
    const directoryResult = await userDirectoryService.createUserRootDirectory(
      username, 
      department, 
      realName, 
      selectedRole  // 使用验证后的角色
    );

    if (!directoryResult.success) {
      // 目录创建失败，删除已创建的用户
      delete users[username];
      saveUsers(users);
      
      console.error(`[用户注册失败] 用户名: ${username}, 目录创建失败: ${directoryResult.message}`);
      req.flash('error_msg', `注册失败：${directoryResult.message}`);
      return res.redirect('/register');
    }

    // 设置用户权限
    const permissionResult = await permissionService.setupUserPermissions(
      username, 
      department, 
      realName, 
      selectedRole  // 使用验证后的角色
    );

    if (!permissionResult.success) {
      // 权限设置失败，删除已创建的用户和目录
      delete users[username];
      saveUsers(users);
      await userDirectoryService.deleteUserRootDirectory(username, department, realName, true);
      
      console.error(`[用户注册失败] 用户名: ${username}, 权限设置失败: ${permissionResult.message}`);
      req.flash('error_msg', `注册失败：${permissionResult.message}`);
      return res.redirect('/register');
    }

    console.log(`[用户注册成功] 用户名: ${username}, 角色: ${selectedRole}, 真实姓名: ${realName}, 部门: ${department}, 目录: ${directoryResult.path}`);
    req.flash('success_msg', '注册成功！您的账户和用户目录已创建，可以开始使用了。');
    return res.redirect('/login');
  } catch (error) {
    console.error('[用户注册失败]', error);
    req.flash('error_msg', '注册过程中发生错误，请稍后重试');
    return res.redirect('/register');
  }
});

/**
 * AJAX验证用户名唯一性（实时检查）
 */
router.get('/check-username', async (req, res) => {
  try {
    const { username } = req.query;
    
    console.log(`[AJAX用户名验证] 检查用户名: ${username}`);
    
    if (!username) {
      return res.json({ available: false, message: '用户名不能为空' });
    }
    
    // 验证用户名格式
    if (username.length < 3 || username.length > 20) {
      return res.json({ available: false, message: '用户名长度应在3-20个字符之间' });
    }
    
    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
      return res.json({ available: false, message: '用户名只能包含字母、数字和下划线' });
    }
    
    // 检查用户名是否已存在
    const users = loadUsers();
    console.log(`[AJAX用户名验证] 当前用户列表:`, Object.keys(users));
    
    if (users[username]) {
      console.log(`[AJAX用户名验证] 用户名已存在: ${username}`);
      return res.json({ available: false, message: '用户名已被占用，请选择其他用户名' });
    }
    
    // 用户名可用
    console.log(`[AJAX用户名验证] 用户名可用: ${username}`);
    return res.json({ available: true, message: '用户名可用' });
  } catch (error) {
    console.error('[用户名验证失败]', error);
    return res.status(500).json({ available: false, message: '验证失败，请稍后重试' });
  }
});

/**
 * AJAX验证手机号唯一性（实时检查）
 */
router.get('/check-phone', async (req, res) => {
  try {
    const { phone } = req.query;
    
    console.log(`[AJAX手机号验证] 检查手机号: ${phone}`);
    
    if (!phone) {
      return res.json({ available: false, message: '手机号不能为空' });
    }
    
    // 验证手机号格式
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      return res.json({ available: false, message: '请输入有效的11位手机号码' });
    }
    
    // 检查手机号是否已存在
    const users = loadUsers();
    const existingUser = Object.values(users).find(user => user.phone === phone);
    
    if (existingUser) {
      console.log(`[AJAX手机号验证] 手机号已存在: ${phone}, 归属用户: ${existingUser.username}`);
      return res.json({ 
        available: false, 
        message: `该手机号已被注册（用户：${existingUser.username}），请使用其他手机号` 
      });
    }
    
    // 手机号可用
    console.log(`[AJAX手机号验证] 手机号可用: ${phone}`);
    return res.json({ available: true, message: '手机号可用' });
  } catch (error) {
    console.error('[手机号验证失败]', error);
    return res.status(500).json({ available: false, message: '验证失败，请稍后重试' });
  }
});

/**
 * AJAX验证真实姓名是否重复（仅提示，不阻止注册）
 */
router.get('/check-realname', async (req, res) => {
  try {
    const { realName } = req.query;
    
    if (!realName || !realName.trim()) {
      return res.json({ duplicate: false, message: '' });
    }
    
    // 检查真实姓名是否已存在（模糊匹配）
    const users = loadUsers();
    const existingUsers = Object.values(users).filter(user => user.realName === realName.trim());
    
    if (existingUsers.length > 0) {
      const usernames = existingUsers.map(u => u.username).join('、');
      return res.json({ 
        duplicate: true, 
        message: `注意：真实姓名“${realName}”已被以下用户使用：${usernames}`,
        usernames: usernames
      });
    }
    
    // 姓名不重复（不显示成功提示，只保持空白）
    return res.json({ duplicate: false, message: '' });
  } catch (error) {
    console.error('[真实姓名验证失败]', error);
    return res.status(500).json({ duplicate: false, message: '' });
  }
});

module.exports = router;
