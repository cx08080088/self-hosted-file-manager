/**
 * 权限管理服务
 * 
 * 负责处理用户权限的分配、验证和管理
 * 支持基于角色的权限控制和用户目录权限管理
 */

// path is intentionally not required here to avoid unused import
const { loadUsers, saveUsers } = require('../utils/permissions');
const userDirectoryService = require('./userDirectoryService');

class PermissionService {
  constructor() {
    // 定义默认角色权限配置
    this.rolePermissions = {
      guest: {
        name: '访客',
        description: '只读权限，可以浏览和下载公开文件',
        permissions: {
          browse: ['/mnt/usb-archive/Public'],
          upload: [],
          download: ['/mnt/usb-archive/Public'],
          modify: [],
          delete: [],
          createFolder: [],
          rename: [],
          archive: [],
          archiveTarget: []
        },
        maxStorageSize: 100 * 1024 * 1024, // 100MB
        allowedFileTypes: ['.txt', '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.jpg', '.png']
      },
      user: {
        name: '普通用户',
        description: '标准用户权限，可以在自己的目录中执行所有操作',
        permissions: {
          browse: [], // 将在注册时动态设置
          upload: [],
          download: [],
          modify: [],
          delete: [],
          createFolder: [],
          rename: [],
          archive: [],
          archiveTarget: []
        },
        maxStorageSize: 1024 * 1024 * 1024, // 1GB
        allowedFileTypes: [] // 无限制
      },
      admin: {
        name: '管理员',
        description: '完全访问权限，可以管理所有文件和用户',
        permissions: {
          browse: ['/mnt/usb-archive/'],
          upload: ['/mnt/usb-archive/'],
          download: ['/mnt/usb-archive/'],
          modify: ['/mnt/usb-archive/'],
          delete: ['/mnt/usb-archive/'],
          createFolder: ['/mnt/usb-archive/'],
          rename: ['/mnt/usb-archive/'],
          archive: ['/mnt/usb-archive/'],
          archiveTarget: ['/mnt/usb-archive/']
        },
        maxStorageSize: 10 * 1024 * 1024 * 1024, // 10GB
        allowedFileTypes: [] // 无限制
      }
    };
  }

  /**
   * 获取角色的默认权限
   * @param {string} role - 角色名称
   * @returns {Object} 角色权限配置
   */
  getDefaultPermissions(role) {
    const roleConfig = this.rolePermissions[role];
    if (!roleConfig) {
      return this.rolePermissions.guest.permissions;
    }
    
    // 返回权限的深拷贝
    return JSON.parse(JSON.stringify(roleConfig.permissions));
  }

  /**
   * 获取角色的完整配置
   * @param {string} role - 角色名称
   * @returns {Object} 角色完整配置
   */
  getRoleConfig(role) {
    return this.rolePermissions[role] || this.rolePermissions.guest;
  }

  /**
   * 为新注册用户设置权限
   * 从 roles.json 读取角色权限配置，并追加用户个人目录权限
   * @param {string} username - 用户名
   * @param {string} department - 部门
   * @param {string} realName - 真实姓名
   * @param {string} role - 角色
   * @returns {Promise<Object>} 权限设置结果
   */
  async setupUserPermissions(username, department, realName, role = 'user') {
    try {
      // 从 roles.json 读取角色权限配置
      const roleService = require('./roleService');
      const roleData = await roleService.getRole(role);

      // 获取角色权限（深拷贝），若角色不存在则回退到默认权限
      let permissions;
      if (roleData && roleData.permissions) {
        permissions = JSON.parse(JSON.stringify(roleData.permissions));
        console.log(`[权限读取] 用户: ${username}, 角色: ${role}, 从 roles.json 读取权限`);
      } else {
        permissions = this.getDefaultPermissions(role);
        console.log(`[权限读取] 用户: ${username}, 角色: ${role}, 使用默认权限（roles.json 中不存在）`);
      }

      // 获取用户根目录路径
      const userRootPath = userDirectoryService.getUserRootPath(username, department, realName);

      // 为非管理员角色添加个人目录的完整权限（叠加到角色权限之上）
      if (role !== 'admin') {
        const personalPermTypes = ['browse', 'upload', 'download', 'modify', 'delete', 'createFolder', 'rename', 'archive'];
        personalPermTypes.forEach(permType => {
          if (!permissions[permType]) permissions[permType] = [];
          // 如果个人目录不在权限列表中，则添加
          if (!permissions[permType].includes(userRootPath)) {
            permissions[permType].push(userRootPath);
          }
        });

        // archiveTarget 默认添加归档目录（非管理员）
        if (!permissions.archiveTarget) permissions.archiveTarget = [];
        if (!permissions.archiveTarget.includes('/mnt/usb-archive/案件归档目录')) {
          permissions.archiveTarget.push('/mnt/usb-archive/案件归档目录');
        }

        console.log(`[权限追加] 用户: ${username}, 个人目录: ${userRootPath}`);
      } else {
        console.log(`[权限跳过] 用户: ${username}, 管理员角色不追加个人目录权限`);
      }

      // 保存权限到用户配置
      const users = loadUsers();
      if (users[username]) {
        users[username].permissions = permissions;
        users[username].role = role;

        if (saveUsers(users)) {
          console.log(`[权限设置完成] 用户: ${username}, 角色: ${role}, browse权限: ${permissions.browse.join(', ')}`);

          return {
            success: true,
            permissions: permissions,
            message: '用户权限设置成功'
          };
        } else {
          return {
            success: false,
            message: '保存用户权限失败'
          };
        }
      } else {
        return {
          success: false,
          message: '用户不存在'
        };
      }
    } catch (error) {
      console.error(`[权限设置失败] 用户: ${username}`, error);
      return {
        success: false,
        error: error.message,
        message: '权限设置失败'
      };
    }
  }

  /**
   * 验证用户是否有指定路径的权限
   * @param {string} username - 用户名
   * @param {string} permissionType - 权限类型 (browse, upload, download, 等)
   * @param {string} targetPath - 目标路径
   * @returns {boolean} 是否有权限
   */
  checkUserPermission(username, permissionType, targetPath) {
    try {
      const user = loadUsers()[username];
      if (!user || !user.permissions) {
        return false;
      }

      const permissions = user.permissions[permissionType];
      if (!permissions || !Array.isArray(permissions)) {
        return false;
      }

      // 检查是否有直接权限
      const hasDirectPermission = permissions.some(permPath => {
        return targetPath.startsWith(permPath);
      });

      // 管理员有所有权限
      if (user.role === 'admin') {
        return true;
      }

      return hasDirectPermission;
    } catch (error) {
      console.error(`[权限验证失败] 用户: ${username}, 权限: ${permissionType}, 路径: ${targetPath}`, error);
      return false;
    }
  }

  /**
   * 更新用户权限
   * @param {string} username - 用户名
   * @param {Object} newPermissions - 新权限配置
   * @returns {Object} 更新结果
   */
  updateUserPermissions(username, newPermissions) {
    try {
      const users = loadUsers();
      if (!users[username]) {
        return {
          success: false,
          message: '用户不存在'
        };
      }

      // 更新权限
      users[username].permissions = newPermissions;
      users[username].updatedAt = new Date().toISOString();

      if (saveUsers(users)) {
        console.log(`[权限更新] 用户: ${username}`);
        return {
          success: true,
          message: '权限更新成功'
        };
      } else {
        return {
          success: false,
          message: '保存权限失败'
        };
      }
    } catch (error) {
      console.error(`[权限更新失败] 用户: ${username}`, error);
      return {
        success: false,
        error: error.message,
        message: '权限更新失败'
      };
    }
  }

  /**
   * 获取用户权限摘要
   * @param {string} username - 用户名
   * @returns {Object} 权限摘要
   */
  getUserPermissionSummary(username) {
    try {
      const user = loadUsers()[username];
      if (!user) {
        return null;
      }

      const roleConfig = this.getRoleConfig(user.role);
      const permissions = user.permissions || {};

      const summary = {
        username: user.username,
        role: user.role,
        roleName: roleConfig.name,
        roleDescription: roleConfig.description,
        permissions: {},
        permissionPaths: {}
      };

      // 统计每种权限的路径数量
      Object.keys(permissions).forEach(permType => {
        if (Array.isArray(permissions[permType])) {
          summary.permissions[permType] = permissions[permType].length > 0;
          summary.permissionPaths[permType] = [...permissions[permType]];
        }
      });

      return summary;
    } catch (error) {
      console.error(`[获取权限摘要失败] 用户: ${username}`, error);
      return null;
    }
  }

  /**
   * 获取所有角色配置
   * @returns {Object} 角色配置
   */
  getAllRoles() {
    return this.rolePermissions;
  }
}

// 创建单例实例
const permissionService = new PermissionService();

module.exports = permissionService;