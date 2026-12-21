/**
 * 角色管理路由
 * 提供角色的创建、查询、更新、删除功能
 */

const express = require('express');
const router = express.Router();
const roleService = require('../services/roleService');
const pathAdapter = require('../utils/path-adapter');
const { requireAdmin } = require('../middleware/enhancedPermissionMiddleware');

/**
 * 获取所有角色（支持分页）
 * GET /api/roles
 */
router.get('/', requireAdmin(), async (req, res) => {
  try {
    const roles = await roleService.getRoles();

    // 转换为数组格式
    const roleList = Object.entries(roles).map(([roleKey, role]) => ({
      key: roleKey,
      ...role,
      isSystem: ['guest', 'user', 'admin'].includes(roleKey)
    }));

    // 分页参数
    const page = parseInt(req.query.page) || 1;
    const pageSize = parseInt(req.query.pageSize) || 12;
    const offset = (page - 1) * pageSize;

    // 分页
    const total = roleList.length;
    const totalPages = Math.ceil(total / pageSize);
    const paginatedRoles = roleList.slice(offset, offset + pageSize);

    res.json({
      success: true,
      message: '获取角色列表成功',
      data: paginatedRoles,
      pagination: {
        page: page,
        pageSize: pageSize,
        total: total,
        totalPages: totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('获取角色列表失败:', error);
    res.status(500).json({
      success: false,
      message: '获取角色列表失败',
      error: error.message
    });
  }
});

/**
 * 获取角色权限配置模板
 * GET /api/roles/template
 */
router.get('/template', requireAdmin(), async (req, res) => {
  try {
    const template = {
      browse: [
        "/mnt/usb-archive/Public",
        "/mnt/usb-archive/案件归档目录"
      ],
      upload: [
        "/mnt/usb-archive/Public"
      ],
      download: [
        "/mnt/usb-archive/Public",
        "/mnt/usb-archive/案件归档目录"
      ],
      delete: [],
      createFolder: [
        "/mnt/usb-archive/Public"
      ],
      rename: [],
      modify: [],
      archive: [],
      archiveTarget: []
    };
    
    res.json({
      success: true,
      message: '获取角色权限模板成功',
      data: template
    });
  } catch (error) {
    console.error('获取角色权限模板失败:', error);
    res.status(500).json({
      success: false,
      message: '获取角色权限模板失败',
      error: error.message
    });
  }
});

/**
 * 获取单个角色详情
 * GET /api/roles/:roleName
 */
router.get('/:roleName', requireAdmin(), async (req, res) => {
  try {
    const { roleName } = req.params;
    const role = await roleService.getRole(roleName);
    
    if (!role) {
      return res.status(404).json({
        success: false,
        message: '角色不存在'
      });
    }
    
    res.json({
      success: true,
      message: '获取角色详情成功',
      data: role
    });
  } catch (error) {
    console.error('获取角色详情失败:', error);
    res.status(500).json({
      success: false,
      message: '获取角色详情失败',
      error: error.message
    });
  }
});

/**
 * 创建新角色
 * POST /api/roles
 */
router.post('/', requireAdmin(), async (req, res) => {
  try {
    const { roleName, displayName, description, permissions } = req.body;
    
    // 验证必需参数
    if (!roleName || !displayName) {
      return res.status(400).json({
        success: false,
        message: '角色名称和显示名称不能为空'
      });
    }
    
    // 验证角色名称格式
    if (!/^[a-zA-Z0-9_-]+$/.test(roleName)) {
      return res.status(400).json({
        success: false,
        message: '角色名称只能包含字母、数字、下划线和连字符'
      });
    }
    
    // 创建角色
    const result = await roleService.createRole(roleName, displayName, description, permissions);
    
    if (result.success) {
      res.status(201).json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error('创建角色失败:', error);
    res.status(500).json({
      success: false,
      message: '创建角色失败',
      error: error.message
    });
  }
});

/**
 * 更新角色
 * PUT /api/roles/:roleName
 */
router.put('/:roleName', requireAdmin(), async (req, res) => {
  try {
    const { roleName } = req.params;
    const { displayName, description, permissions } = req.body;
    
    // 构建更新对象
    const updates = {};
    if (displayName !== undefined) updates.name = displayName;
    if (description !== undefined) updates.description = description;
    if (permissions !== undefined) updates.permissions = permissions;
    
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: '没有提供要更新的数据'
      });
    }
    
    // 更新角色
    const result = await roleService.updateRole(roleName, updates);
    
    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error('更新角色失败:', error);
    res.status(500).json({
      success: false,
      message: '更新角色失败',
      error: error.message
    });
  }
});

/**
 * 删除角色
 * DELETE /api/roles/:roleName
 */
router.delete('/:roleName', requireAdmin(), async (req, res) => {
  try {
    const { roleName } = req.params;
    
    // 不允许删除系统默认角色
    if (['guest', 'user', 'admin'].includes(roleName)) {
      return res.status(400).json({
        success: false,
        message: '不能删除系统默认角色'
      });
    }
    
    // 删除角色
    const result = await roleService.deleteRole(roleName);
    
    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error('删除角色失败:', error);
    res.status(500).json({
      success: false,
      message: '删除角色失败',
      error: error.message
    });
  }
});

/**
 * 复制角色
 * POST /api/roles/:roleName/copy
 */
router.post('/:roleName/copy', requireAdmin(), async (req, res) => {
  try {
    const { roleName } = req.params;
    const { newRoleName, displayName } = req.body;
    
    if (!newRoleName || !displayName) {
      return res.status(400).json({
        success: false,
        message: '新角色名称和显示名称不能为空'
      });
    }
    
    // 获取源角色
    const sourceRole = await roleService.getRole(roleName);
    if (!sourceRole) {
      return res.status(404).json({
        success: false,
        message: '源角色不存在'
      });
    }
    
    // 创建新角色（复制权限）
    const result = await roleService.createRole(
      newRoleName, 
      displayName, 
      `基于角色 "${roleName}" 复制`,
      sourceRole.permissions
    );
    
    if (result.success) {
      res.status(201).json({
        success: true,
        message: '角色复制成功',
        data: result.data
      });
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error('复制角色失败:', error);
    res.status(500).json({
      success: false,
      message: '复制角色失败',
      error: error.message
    });
  }
});

/**
 * 检查用户权限
 * POST /api/roles/check-permission
 */
router.post('/check-permission', async (req, res) => {
  try {
    // 检查用户是否已登录
    if (!req.session || !req.session.username) {
      return res.status(401).json({
        success: false,
        message: '请先登录'
      });
    }
    
    const { permission, targetPath } = req.body;
    
    if (!permission || !targetPath) {
      return res.status(400).json({
        success: false,
        message: '权限类型和目标路径不能为空'
      });
    }
    
    // 检查权限
    const result = await roleService.checkUserPermission(
      req.session.username,
      permission,
      targetPath
    );
    
    res.json({
      success: true,
      message: '权限检查完成',
      data: result
    });
  } catch (error) {
    console.error('检查权限失败:', error);
    res.status(500).json({
      success: false,
      message: '检查权限失败',
      error: error.message
    });
  }
});

/**
 * 添加角色权限路径
 * POST /api/roles/:roleName/permissions/:permissionType/paths
 */
router.post('/:roleName/permissions/:permissionType/paths', requireAdmin(), async (req, res) => {
  try {
    const { roleName, permissionType } = req.params;
    const { path: newPath } = req.body;
    
    if (!newPath || !newPath.trim()) {
      return res.status(400).json({ success: false, message: '路径不能为空' });
    }
    
    const role = await roleService.getRole(roleName);
    if (!role) {
      return res.status(404).json({ success: false, message: '角色不存在' });
    }
    
    if (!role.permissions[permissionType]) {
      return res.status(400).json({ success: false, message: `无效的权限类型: ${permissionType}` });
    }
    
    if (role.permissions[permissionType].includes(newPath.trim())) {
      return res.status(400).json({ success: false, message: '该路径已存在' });
    }
    
    role.permissions[permissionType].push(newPath.trim());
    const result = await roleService.updateRole(roleName, { permissions: role.permissions });
    
    // 确保目录存在
    const fs = require('fs-extra');
    const pathModule = require('path');
    const trimmedPath = newPath.trim();
    if (!trimmedPath.includes('Users\\') && trimmedPath !== '/mnt/usb-archive/' && trimmedPath !== 'E:') {
      // 权限数据保持 E:\ 逻辑格式，真实建目录时转换为资料盘物理路径
      await fs.ensureDir(pathAdapter.toPhysical(trimmedPath)).catch(err =>
        console.warn(`[目录创建] 路径 ${trimmedPath} 创建失败:`, err.message)
      );
    }
    
    res.json({ success: true, message: '权限路径添加成功', data: result });
  } catch (error) {
    console.error('添加权限路径失败:', error);
    res.status(500).json({ success: false, message: '添加权限路径失败', error: error.message });
  }
});

/**
 * 移除角色权限路径
 * DELETE /api/roles/:roleName/permissions/:permissionType/paths
 */
router.delete('/:roleName/permissions/:permissionType/paths', requireAdmin(), async (req, res) => {
  try {
    const { roleName, permissionType } = req.params;
    const { path: removePath } = req.body;
    
    if (!removePath) {
      return res.status(400).json({ success: false, message: '路径不能为空' });
    }
    
    const role = await roleService.getRole(roleName);
    if (!role) {
      return res.status(404).json({ success: false, message: '角色不存在' });
    }
    
    if (!role.permissions[permissionType]) {
      return res.status(400).json({ success: false, message: `无效的权限类型: ${permissionType}` });
    }
    
    const idx = role.permissions[permissionType].indexOf(removePath);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: '该路径不存在于权限配置中' });
    }
    
    role.permissions[permissionType].splice(idx, 1);
    const result = await roleService.updateRole(roleName, { permissions: role.permissions });
    
    res.json({ success: true, message: '权限路径移除成功', data: result });
  } catch (error) {
    console.error('移除权限路径失败:', error);
    res.status(500).json({ success: false, message: '移除权限路径失败', error: error.message });
  }
});

module.exports = router;