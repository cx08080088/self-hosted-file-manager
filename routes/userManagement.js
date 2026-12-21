/**
 * 用户管理路由
 * 提供用户的创建、查询、更新、删除功能
 */

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const fs = require('fs').promises;
const path = require('path');
const userDirectoryService = require('../services/userDirectoryService');
const permissionService = require('../services/permissionService');
const roleService = require('../services/roleService');
const { requireAdmin } = require('../middleware/enhancedPermissionMiddleware');

// 配置文件路径
const USERS_FILE = path.join(__dirname, '../config/users.json');

/**
 * 加载用户数据
 * @returns {Object} 用户数据对象
 */
async function loadUsers() {
  try {
    const data = await fs.readFile(USERS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.warn('用户文件不存在，创建默认用户配置');
    return {};
  }
}

/**
 * 保存用户数据
 * @param {Object} users - 用户数据对象
 * @returns {boolean} 是否保存成功
 */
async function saveUsers(users) {
  try {
    // 添加重试机制
    let retries = 3;
    while (retries > 0) {
      try {
        const jsonData = JSON.stringify(users, null, 2);
        await fs.writeFile(USERS_FILE, jsonData, 'utf8');

        // 【关键修复】强制刷新到磁盘
        const fd = await fs.open(USERS_FILE, 'r+');
        await fd.sync();
        await fd.close();

        // 【关键修复】验证保存是否成功
        const verifyData = await fs.readFile(USERS_FILE, 'utf8');
        const verifyUsers = JSON.parse(verifyData);

        // 简单验证：检查用户数量是否一致
        if (Object.keys(verifyUsers).length === Object.keys(users).length) {
          console.log('[用户文件保存成功]');
          return true;
        } else {
          throw new Error('保存验证失败：用户数量不匹配');
        }
      } catch (writeError) {
        retries--;
        if (retries > 0) {
          console.warn(`[保存失败] 重试 (${4 - retries}/3)...`);
          await new Promise(resolve => setTimeout(resolve, 100));
        } else {
          throw writeError;
        }
      }
    }
    return false;
  } catch (error) {
    console.error('保存用户文件失败:', error);
    return false;
  }
}

/**
 * 获取所有用户（支持分页、筛选和全文搜索）
 * GET /api/users
 * 
 * 支持参数：
 * - page: 页码
 * - pageSize: 每页数量
 * - search: 全文搜索关键词
 * - username: 用户名筛选
 * - realName: 真实姓名筛选
 * - department: 部门筛选
 * - role: 角色筛选
 * - status: 状态筛选（active, disabled, locked）
 * - phone: 手机号筛选
 */
router.get('/', requireAdmin(), async (req, res) => {
  try {
    const users = await loadUsers();

    // 转换为数组格式，并移除密码字段
    let userList = Object.values(users).map(user => {
      const userWithoutPassword = Object.assign({}, user);
      delete userWithoutPassword.password;
      return userWithoutPassword;
    });

    // 获取筛选参数
    const {
      search,           // 全文搜索
      username,         // 用户名
      realName,         // 真实姓名
      department,       // 部门
      role,             // 角色
      status,           // 状态
      phone             // 手机号
    } = req.query;

    // 应用筛选条件
    if (search) {
      // 全文搜索 - 在所有文本字段中搜索
      const searchLower = search.toLowerCase();
      userList = userList.filter(user => {
        return (
          (user.username && user.username.toLowerCase().includes(searchLower)) ||
          (user.realName && user.realName.toLowerCase().includes(searchLower)) ||
          (user.department && user.department.toLowerCase().includes(searchLower)) ||
          (user.phone && user.phone.toLowerCase().includes(searchLower)) ||
          (user.description && user.description.toLowerCase().includes(searchLower)) ||
          (user.role && user.role.toLowerCase().includes(searchLower))
        );
      });
    } else {
      // 精确筛选
      if (username) {
        userList = userList.filter(user => 
          user.username && user.username.toLowerCase().includes(username.toLowerCase())
        );
      }
      
      if (realName) {
        userList = userList.filter(user => 
          user.realName && user.realName.toLowerCase().includes(realName.toLowerCase())
        );
      }
      
      if (department) {
        userList = userList.filter(user => 
          user.department && user.department.toLowerCase().includes(department.toLowerCase())
        );
      }
      
      if (role) {
        userList = userList.filter(user => user.role === role);
      }
      
      if (status) {
        if (status === 'disabled') {
          userList = userList.filter(user => user.disabled);
        } else if (status === 'locked') {
          userList = userList.filter(user => user.locked);
        } else if (status === 'active') {
          userList = userList.filter(user => !user.disabled && !user.locked);
        }
      }
      
      if (phone) {
        userList = userList.filter(user => 
          user.phone && user.phone.includes(phone)
        );
      }
    }

    // 分页参数
    const page = parseInt(req.query.page) || 1;
    const pageSize = parseInt(req.query.pageSize) || 10;
    const offset = (page - 1) * pageSize;

    // 排序：按创建时间倒序
    userList.sort((a, b) => {
      const dateA = a.createdAt ? new Date(a.createdAt) : new Date(0);
      const dateB = b.createdAt ? new Date(b.createdAt) : new Date(0);
      return dateB - dateA;
    });

    // 分页
    const total = userList.length;
    const totalPages = Math.ceil(total / pageSize);
    const paginatedUsers = userList.slice(offset, offset + pageSize);

    res.json({
      success: true,
      message: '获取用户列表成功',
      data: paginatedUsers,
      pagination: {
        page: page,
        pageSize: pageSize,
        total: total,
        totalPages: totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
        filters: { search, username, realName, department, role, status, phone }
      }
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

/**
 * 获取用户统计信息
 * GET /api/users/stats
 */
router.get('/stats', requireAdmin(), async (req, res) => {
  try {
    const users = await loadUsers();
    const userArray = Object.values(users);

    const stats = {
      total: userArray.length,
      active: userArray.filter(u => !u.disabled).length,
      admin: userArray.filter(u => u.role === 'admin').length,
      guest: userArray.filter(u => u.role === 'guest').length,
      enabled: userArray.filter(u => u.enabled).length,
      disabled: userArray.filter(u => u.disabled).length,
      byRole: {},
      byDepartment: {}
    };

    // 按角色统计
    userArray.forEach(user => {
      stats.byRole[user.role] = (stats.byRole[user.role] || 0) + 1;
    });

    // 按部门统计
    userArray.forEach(user => {
      stats.byDepartment[user.department] = (stats.byDepartment[user.department] || 0) + 1;
    });

    res.json({
      success: true,
      message: '获取用户统计信息成功',
      data: stats
    });
  } catch (error) {
    console.error('获取用户统计信息失败:', error);
    res.status(500).json({
      success: false,
      message: '获取用户统计信息失败',
      error: error.message
    });
  }
});

/**
 * 获取单个用户详情
 * GET /api/users/:username
 */
router.get('/:username', requireAdmin(), async (req, res) => {
  try {
    const { username } = req.params;
    const users = await loadUsers();
    const user = users[username];
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
    
  // 移除密码字段
  const userWithoutPassword = Object.assign({}, user);
  delete userWithoutPassword.password;
    
    res.json({
      success: true,
      message: '获取用户详情成功',
      data: userWithoutPassword
    });
  } catch (error) {
    console.error('获取用户详情失败:', error);
    res.status(500).json({
      success: false,
      message: '获取用户详情失败',
      error: error.message
    });
  }
});

/**
 * 创建新用户
 * POST /api/users
 */
router.post('/', requireAdmin(), async (req, res) => {
  try {
    const { 
      username, 
      password, 
      realName, 
      department, 
      phone, 
      role, 
      description,
      enabled = true 
    } = req.body;
    
    // 验证必需参数
    if (!username || !password || !realName || !department || !role) {
      return res.status(400).json({
        success: false,
        message: '用户名、密码、真实姓名、部门和角色不能为空'
      });
    }
    
    // 验证角色是否存在
    const roleData = await roleService.getRole(role);
    if (!roleData) {
      return res.status(400).json({
        success: false,
        message: '指定的角色不存在'
      });
    }
    
    // 检查用户是否已存在
    const users = await loadUsers();
    if (users[username]) {
      return res.status(400).json({
        success: false,
        message: '用户名已存在'
      });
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
      phone: phone || '',
      role,
      status: 'active',
      enabled,
      disabled: !enabled,
      locked: false,
      expiresAt: null,
      permissions: {},
      description: description || `${realName} (${department})`,
      createdAt: now,
      updatedAt: now
    };
    
    // 保存用户基本信息
    users[username] = newUser;
    if (!await saveUsers(users)) {
      return res.status(500).json({
        success: false,
        message: '保存用户失败'
      });
    }
    
    // 创建用户根目录
    const directoryResult = await userDirectoryService.createUserRootDirectory(
      username, 
      department, 
      realName, 
      role
    );
    
    if (!directoryResult.success) {
      // 目录创建失败，删除已创建的用户
      delete users[username];
      await saveUsers(users);
      
      return res.status(500).json({
        success: false,
        message: `创建用户失败：${directoryResult.message}`
      });
    }
    
    // 设置用户权限
    const permissionResult = await permissionService.setupUserPermissions(
      username, 
      department, 
      realName, 
      role
    );
    
    if (!permissionResult.success) {
      // 权限设置失败，删除已创建的用户和目录
      delete users[username];
      await saveUsers(users);
      await userDirectoryService.deleteUserRootDirectory(username, department, realName, true);
      
      return res.status(500).json({
        success: false,
        message: `创建用户失败：${permissionResult.message}`
      });
    }
    
    console.log(`[用户创建成功] 用户名: ${username}, 角色: ${role}, 真实姓名: ${realName}, 部门: ${department}`);
    
  // 移除密码字段后返回
  const userWithoutPassword = Object.assign({}, newUser);
  delete userWithoutPassword.password;
    
    res.status(201).json({
      success: true,
      message: '用户创建成功',
      data: {
        user: userWithoutPassword,
        directory: directoryResult.path
      }
    });
  } catch (error) {
    console.error('创建用户失败:', error);
    res.status(500).json({
      success: false,
      message: '创建用户失败',
      error: error.message
    });
  }
});

/**
 * 更新用户
 * PUT /api/users/:username
 */
router.put('/:username', requireAdmin(), async (req, res) => {
  try {
    const { username } = req.params;
    const {
      realName,
      department,
      phone,
      role,
      description,
      enabled,
      status,
      locked,
      expiresAt,
      permissions
    } = req.body;

    console.log(`[用户更新请求] 用户: ${username}, 更新字段: ${Object.keys(req.body).join(', ')}`);

    const users = await loadUsers();
    const user = users[username];

    if (!user) {
      console.warn(`[用户更新失败] 用户不存在: ${username}`);
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }

    // 防止修改admin用户的基本角色
    if (username === 'admin' && role && role !== 'admin') {
      console.warn(`[用户更新失败] 尝试修改admin角色`);
      return res.status(400).json({
        success: false,
        message: '不能修改admin用户的角色'
      });
    }

    // 如果要修改角色，验证角色是否存在
    if (role && role !== user.role) {
      const roleData = await roleService.getRole(role);
      if (!roleData) {
        console.warn(`[用户更新失败] 角色不存在: ${role}`);
        return res.status(400).json({
          success: false,
          message: '指定的角色不存在'
        });
      }
    }

    // 更新用户信息
    const oldUser = { ...user };
    if (realName !== undefined) user.realName = realName;
    if (department !== undefined) user.department = department;
    if (phone !== undefined) user.phone = phone;
    if (role !== undefined) user.role = role;
    if (description !== undefined) user.description = description;
    if (enabled !== undefined) {
      user.enabled = enabled;
      user.disabled = !enabled;
    }
    if (status !== undefined) user.status = status;
    if (locked !== undefined) user.locked = locked;
    if (expiresAt !== undefined) user.expiresAt = expiresAt;
    
    // 更新权限信息
    if (permissions !== undefined) {
      if (!user.permissions) {
        user.permissions = {};
      }
      user.permissions = {
        browse: permissions.browse || [],
        upload: permissions.upload || [],
        download: permissions.download || [],
        delete: permissions.delete || [],
        createFolder: permissions.createFolder || [],
        rename: permissions.rename || [],
        modify: permissions.modify || [],
        archive: permissions.archive || [],
        archiveTarget: permissions.archiveTarget || []
      };
      console.log(`[权限已更新] 用户: ${username}, 权限字段数: ${Object.keys(user.permissions).length}`);
    }

    user.updatedAt = new Date().toISOString();

    console.log(`[用户信息已更新] 用户: ${username}, 旧角色: ${oldUser.role}, 新角色: ${user.role}`);

    // 保存用户
    if (await saveUsers(users)) {
      console.log(`[用户更新成功] 用户名: ${username}, 角色: ${user.role}`);

  // 移除密码字段后返回
  const userWithoutPassword = Object.assign({}, user);
  delete userWithoutPassword.password;

      res.json({
        success: true,
        message: '用户更新成功',
        data: userWithoutPassword
      });
    } else {
      console.error(`[用户更新失败] 保存失败: ${username}`);
      res.status(500).json({
        success: false,
        message: '保存用户失败，请稍后重试'
      });
    }
  } catch (error) {
    console.error('更新用户失败:', error);
    console.error('错误堆栈:', error.stack);
    res.status(500).json({
      success: false,
      message: '更新用户失败',
      error: error.message
    });
  }
});

/**
 * 重置用户密码
 * PUT /api/users/:username/reset-password
 */
router.put('/:username/reset-password', requireAdmin(), async (req, res) => {
  try {
    const { username } = req.params;
    const { newPassword } = req.body;
    
    if (!newPassword) {
      return res.status(400).json({
        success: false,
        message: '新密码不能为空'
      });
    }
    
    const users = await loadUsers();
    const user = users[username];
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
    
    // 加密新密码
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    user.password = hashedPassword;
    user.updatedAt = new Date().toISOString();
    
    // 保存用户
    if (await saveUsers(users)) {
      console.log(`[密码重置成功] 用户名: ${username}`);
      res.json({
        success: true,
        message: '密码重置成功'
      });
    } else {
      res.status(500).json({
        success: false,
        message: '密码重置失败'
      });
    }
  } catch (error) {
    console.error('重置密码失败:', error);
    res.status(500).json({
      success: false,
      message: '重置密码失败',
      error: error.message
    });
  }
});

/**
 * 删除用户
 * DELETE /api/users/:username
 */
router.delete('/:username', requireAdmin(), async (req, res) => {
  try {
    const { username } = req.params;
    
    // 不允许删除admin用户
    if (username === 'admin') {
      return res.status(400).json({
        success: false,
        message: '不能删除admin用户'
      });
    }
    
    const users = await loadUsers();
    const user = users[username];
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
    
    // 删除用户根目录
    const directoryResult = await userDirectoryService.deleteUserRootDirectory(
      username, 
      user.department, 
      user.realName, 
      true
    );
    
    // 删除用户
    delete users[username];
    
    // 保存用户
    if (await saveUsers(users)) {
      console.log(`[用户删除成功] 用户名: ${username}`);
      res.json({
        success: true,
        message: '用户删除成功',
        data: {
          user: {
            username,
            realName: user.realName,
            department: user.department,
            role: user.role
          },
          directoryDeleted: directoryResult.success
        }
      });
    } else {
      res.status(500).json({
        success: false,
        message: '删除用户失败'
      });
    }
  } catch (error) {
    console.error('删除用户失败:', error);
    res.status(500).json({
      success: false,
      message: '删除用户失败',
      error: error.message
    });
  }
});

/**
 * 启用/禁用用户
 * PUT /api/users/:username/toggle-status
 */
router.put('/:username/toggle-status', requireAdmin(), async (req, res) => {
  try {
    const { username } = req.params;
    let { enabled } = req.body;
    
    // 【修复】支持字符串和布尔值类型的 enabled 参数
    if (enabled === undefined || enabled === null || enabled === '') {
      return res.status(400).json({
        success: false,
        message: '必须指定启用状态'
      });
    }
    
    // 将字符串 'true'/'false' 转换为布尔值，或直接使用布尔值
    if (typeof enabled === 'string') {
      enabled = enabled.toLowerCase() === 'true';
    } else if (typeof enabled !== 'boolean') {
      enabled = Boolean(enabled);
    }
    
    const users = await loadUsers();
    const user = users[username];
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }
    
    // 不允许禁用admin用户 - 但如果已经被禁用，允许启用（防止误操作）
    if (username === 'admin' && !enabled) {
      return res.status(400).json({
        success: false,
        message: '不能禁用admin用户'
      });
    }
    
    // 更新用户状态 - 确保使用布尔值类型，避免类型混淆
    user.enabled = enabled;
    user.disabled = !enabled;  // disabled 始终是 enabled 的反向布尔值

    // 【状态重算】复用 PUT /admin/users/:username/status 的既有约定，
    // 同步 status 描述字段：避免 userApi 统计（status==='active'）与
    // GET /api/users 状态筛选（disabled 字段）口径不一致
    if (user.disabled === true) {
      user.status = 'disabled';
    } else if (user.locked === true) {
      user.status = 'locked';
    } else if (user.expiresAt && new Date(user.expiresAt) < new Date()) {
      user.status = 'expired';
    } else {
      user.status = 'active';
    }

    user.updatedAt = new Date().toISOString();
    
    // 保存用户
    if (await saveUsers(users)) {
      console.log(`[用户状态更新] 用户名: ${username}, 启用: ${enabled} (${typeof enabled})`);
      res.json({
        success: true,
        message: `用户${enabled ? '启用' : '禁用'}成功`
      });
    } else {
      res.status(500).json({
        success: false,
        message: '更新用户状态失败'
      });
    }
  } catch (error) {
    console.error('更新用户状态失败:', error);
    res.status(500).json({
      success: false,
      message: '更新用户状态失败',
      error: error.message
    });
  }
});

module.exports = router;