/**
 * 角色管理服务
 * 负责角色的创建、更新、删除和权限管理
 */

const fs = require('fs').promises;
const path = require('path');

// 配置文件路径
const ROLES_FILE = path.join(__dirname, '../config/roles.json');
const USERS_FILE = path.join(__dirname, '../config/users.json');

/**
 * 加载角色数据
 * @returns {Object} 角色数据对象
 */
async function loadRoles() {
  try {
    const data = await fs.readFile(ROLES_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.warn('角色文件不存在，创建默认角色配置');
    const defaultRoles = await createDefaultRoles();
    await saveRoles(defaultRoles);
    return defaultRoles;
  }
}

/**
 * 保存角色数据
 * @param {Object} roles - 角色数据对象
 * @returns {boolean} 是否保存成功
 */
async function saveRoles(roles) {
  try {
    await fs.writeFile(ROLES_FILE, JSON.stringify(roles, null, 2), 'utf8');
    return true;
  } catch (error) {
    console.error('保存角色文件失败:', error);
    return false;
  }
}

/**
 * 获取下一个角色ID
 * @param {Object} roles - 角色数据对象
 * @returns {number} 下一个角色ID
 */
function getNextRoleId(roles) {
  const roleIds = Object.values(roles).map(role => parseInt(role.roleid || '0'));
  const maxId = Math.max(...roleIds, 9999); // 确保从10000开始
  return maxId + 1;
}

/**
 * 创建默认角色配置
 * @returns {Object} 默认角色配置
 */
async function createDefaultRoles() {
  return {
    guest: {
      roleid: "10001",
      role: "guest",
      name: "访客",
      description: "只读访问权限，可以浏览和下载公共文件",
      permissions: {
        browse: [
          "/mnt/usb-archive/Public"
        ],
        upload: [],
        download: [
          "/mnt/usb-archive/Public"
        ],
        delete: [],
        createFolder: [],
        rename: [],
        modify: [],
        archive: [],
        archiveTarget: []
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    user: {
      roleid: "10002",
      role: "user",
      name: "普通用户",
      description: "基础用户权限，可以操作自己的文件和公共文件",
      permissions: {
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
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    admin: {
      roleid: "10003",
      role: "admin",
      name: "管理员",
      description: "系统管理员，拥有所有权限",
      permissions: {
        browse: [
          "/mnt/usb-archive/"
        ],
        upload: [
          "/mnt/usb-archive/"
        ],
        download: [
          "/mnt/usb-archive/"
        ],
        delete: [
          "/mnt/usb-archive/"
        ],
        createFolder: [
          "/mnt/usb-archive/"
        ],
        rename: [
          "/mnt/usb-archive/"
        ],
        modify: [
          "/mnt/usb-archive/"
        ],
        archive: [
          "/mnt/usb-archive/"
        ],
        archiveTarget: [
          "/mnt/usb-archive/"
        ]
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  };
}

/**
 * 创建新角色
 * @param {string} roleName - 角色名称
 * @param {string} displayName - 角色显示名称
 * @param {string} description - 角色描述
 * @param {Object} permissions - 权限配置
 * @returns {Object} 创建结果
 */
async function createRole(roleName, displayName, description, permissions) {
  try {
    const roles = await loadRoles();
    
    // 检查角色是否已存在
    if (roles[roleName]) {
      return {
        success: false,
        message: `角色 "${roleName}" 已存在`
      };
    }
    
    // 获取新的角色ID
    const roleId = getNextRoleId(roles).toString();
    
    // 创建新角色对象
    const newRole = {
      roleid: roleId,
      role: roleName,
      name: displayName || roleName,
      description: description || '',
      permissions: permissions || {
        browse: [],
        upload: [],
        download: [],
        delete: [],
        createFolder: [],
        rename: [],
        modify: [],
        archive: [],
        archiveTarget: []
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    
    // 保存角色
    roles[roleName] = newRole;
    if (await saveRoles(roles)) {
      console.log(`[角色创建] 角色名: ${roleName}, ID: ${roleId}, 显示名: ${displayName}`);
      return {
        success: true,
        message: '角色创建成功',
        data: newRole
      };
    } else {
      return {
        success: false,
        message: '保存角色失败'
      };
    }
  } catch (error) {
    console.error('创建角色失败:', error);
    return {
      success: false,
      message: `创建角色失败: ${error.message}`
    };
  }
}

/**
 * 更新角色
 * @param {string} roleName - 角色名称
 * @param {Object} updates - 更新数据
 * @returns {Object} 更新结果
 */
async function updateRole(roleName, updates) {
  try {
    const roles = await loadRoles();
    
    // 检查角色是否存在
    if (!roles[roleName]) {
      return {
        success: false,
        message: `角色 "${roleName}" 不存在`
      };
    }
    
    // 更新角色信息
    const role = roles[roleName];
    if (updates.name !== undefined) role.name = updates.name;
    if (updates.description !== undefined) role.description = updates.description;
    if (updates.permissions !== undefined) role.permissions = updates.permissions;
    
    role.updatedAt = new Date().toISOString();
    
    // 保存角色
    if (await saveRoles(roles)) {
      console.log(`[角色更新] 角色名: ${roleName}, 显示名: ${role.name}`);
      return {
        success: true,
        message: '角色更新成功',
        data: role
      };
    } else {
      return {
        success: false,
        message: '保存角色失败'
      };
    }
  } catch (error) {
    console.error('更新角色失败:', error);
    return {
      success: false,
      message: `更新角色失败: ${error.message}`
    };
  }
}

/**
 * 删除角色
 * @param {string} roleName - 角色名称
 * @returns {Object} 删除结果
 */
async function deleteRole(roleName) {
  try {
    const roles = await loadRoles();
    
    // 检查角色是否存在
    if (!roles[roleName]) {
      return {
        success: false,
        message: `角色 "${roleName}" 不存在`
      };
    }
    
    // 检查是否有用户使用该角色
    const usersData = await fs.readFile(USERS_FILE, 'utf8').catch(() => '{}');
    const users = JSON.parse(usersData);
    const usersWithRole = Object.values(users).filter(user => user.role === roleName);
    
    if (usersWithRole.length > 0) {
      return {
        success: false,
        message: `无法删除角色 "${roleName}"，还有 ${usersWithRole.length} 个用户使用该角色`
      };
    }
    
    // 删除角色
    delete roles[roleName];
    
    // 保存角色
    if (await saveRoles(roles)) {
      console.log(`[角色删除] 角色名: ${roleName}`);
      return {
        success: true,
        message: '角色删除成功'
      };
    } else {
      return {
        success: false,
        message: '保存角色失败'
      };
    }
  } catch (error) {
    console.error('删除角色失败:', error);
    return {
      success: false,
      message: `删除角色失败: ${error.message}`
    };
  }
}

/**
 * 获取角色列表
 * @returns {Object} 角色列表
 */
async function getRoles() {
  return await loadRoles();
}

/**
 * 获取角色详情
 * @param {string} roleName - 角色名称
 * @returns {Object|null} 角色详情
 */
async function getRole(roleName) {
  const roles = await loadRoles();
  return roles[roleName] || null;
}

/**
 * 获取角色权限
 * @param {string} roleName - 角色名称
 * @returns {Object} 角色权限
 */
async function getRolePermissions(roleName) {
  const role = await getRole(roleName);
  return role ? role.permissions : null;
}

/**
 * 检查用户是否有指定路径的权限
 * @param {string} username - 用户名
 * @param {string} permission - 权限类型
 * @param {string} targetPath - 目标路径
 * @returns {Object} 权限检查结果
 */
async function checkUserPermission(username, permission, targetPath) {
  try {
    // 加载用户数据
    const usersData = await fs.readFile(USERS_FILE, 'utf8').catch(() => '{}');
    const users = JSON.parse(usersData);
    const user = users[username];
    
    if (!user) {
      return {
        hasPermission: false,
        reason: '用户不存在'
      };
    }
    
    // 管理员拥有所有权限
    if (user.role === 'admin') {
      return {
        hasPermission: true,
        reason: '管理员拥有所有权限'
      };
    }
    
    // 检查用户根目录权限
    const userRootDir = getUserRootDirectory(username);
    if (targetPath.startsWith(userRootDir)) {
      // 用户对自己的根目录拥有所有权限
      return {
        hasPermission: true,
        reason: '用户对自己根目录拥有完全权限'
      };
    }
    
    // 获取角色权限
    const rolePermissions = await getRolePermissions(user.role);
    if (!rolePermissions) {
      return {
        hasPermission: false,
        reason: '角色权限配置不存在'
      };
    }
    
    // 检查角色权限
    const permissionPaths = rolePermissions[permission] || [];
    const hasPermission = permissionPaths.some(permPath => {
      // 精确匹配或父目录匹配
      return targetPath === permPath || targetPath.startsWith(permPath + path.sep);
    });
    
    return {
      hasPermission,
      reason: hasPermission ? '角色权限允许' : '角色权限不允许',
      permissionPaths: permissionPaths
    };
  } catch (error) {
    console.error('检查用户权限失败:', error);
    return {
      hasPermission: false,
      reason: `权限检查失败: ${error.message}`
    };
  }
}

/**
 * 获取用户根目录路径
 * @param {string} username - 用户名
 * @returns {string} 用户根目录路径
 */
function getUserRootDirectory(username) {
  // 这里需要从用户信息中获取部门、真实姓名等信息
  // 简化处理，返回默认路径
  return `/mnt/usb-archive/Users\\${username}`;
}

module.exports = {
  loadRoles,
  saveRoles,
  createRole,
  updateRole,
  deleteRole,
  getRoles,
  getRole,
  getRolePermissions,
  checkUserPermission,
  createDefaultRoles,
  getNextRoleId,
  getUserRootDirectory
};