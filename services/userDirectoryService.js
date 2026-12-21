/**
 * 用户目录服务
 * 
 * 负责管理用户根目录的创建、权限设置和管理
 * 用户根目录命名规则: 用户名_部门_真实姓名
 */

const fs = require('fs-extra');
const path = require('path');
const pathManager = require('../utils/path-manager');
const pathAdapter = require('../utils/path-adapter');

class UserDirectoryService {
  constructor() {
    // 用户根目录的基础路径
    this.userRootBasePath = '/mnt/usb-archive/Users'; // 可以根据需要修改
  }

  /**
   * 获取用户的根目录路径
   * 命名规则: 用户名_部门_真实姓名
   * @param {string} username - 用户名
   * @param {string} department - 部门
   * @param {string} realName - 真实姓名
   * @returns {string} 用户根目录的完整路径
   */
  getUserRootPath(username, department, realName) {
    // 格式化部门名称，移除特殊字符
    const formattedDepartment = department.replace(/[^\w\u4e00-\u9fa5]/g, '_');
    // 格式化真实姓名，移除特殊字符
    const formattedRealName = realName.replace(/[^\w\u4e00-\u9fa5]/g, '_');
    
    const directoryName = `${username}_${formattedDepartment}_${formattedRealName}`;
    // 保持 E:\ 逻辑路径格式写入权限配置；真实 IO 前由 path-adapter 转换
    return `${this.userRootBasePath}\\${directoryName}`;
  }

  /**
   * 为新注册用户创建根目录
   * @param {string} username - 用户名
   * @param {string} department - 部门
   * @param {string} realName - 真实姓名
   * @param {string} role - 用户角色
   * @returns {Promise<Object>} 创建结果
   */
  async createUserRootDirectory(username, department, realName, role = 'user') {
    try {
      // userRootPath 为 E:\ 逻辑路径（写入权限配置时使用）；
      // physicalRootPath 为资料盘上的真实路径（所有文件 IO 使用）。
      const userRootPath = this.getUserRootPath(username, department, realName);
      const physicalRootPath = pathAdapter.toPhysical(userRootPath);

      // 检查目录是否已存在
      if (await fs.pathExists(physicalRootPath)) {
        return {
          success: true,
          path: userRootPath,
          message: '用户根目录已存在'
        };
      }

      // 创建用户根目录
      await fs.ensureDir(physicalRootPath);
      
      // 创建基础子目录
      const subDirectories = [
        'Documents',  // 文档
        'Images',     // 图片
        'Videos',     // 视频
        'Downloads',  // 下载
        'Archives'    // 归档
      ];

      for (const dir of subDirectories) {
        await fs.ensureDir(path.join(physicalRootPath, dir));
      }

      // 创建说明文件
      const readmeContent = this.generateReadmeContent(username, department, realName, role);
      await fs.writeFile(
        path.join(physicalRootPath, 'README.txt'),
        readmeContent,
        'utf8'
      );

      // 设置目录权限（Windows系统）
      if (process.platform === 'win32') {
        // Windows下可以使用icacls命令设置权限，但这里简化处理
        console.log(`[用户目录创建] Windows平台: ${userRootPath}`);
      }

      console.log(`[用户目录创建] 用户: ${username}, 部门: ${department}, 姓名: ${realName}, 路径: ${userRootPath}`);
      
      return {
        success: true,
        path: userRootPath,
        message: '用户根目录创建成功'
      };
    } catch (error) {
      console.error(`[用户目录创建失败] 用户: ${username}`, error);
      return {
        success: false,
        error: error.message,
        message: '用户根目录创建失败'
      };
    }
  }

  /**
   * 生成用户目录说明文件内容
   * @param {string} username - 用户名
   * @param {string} department - 部门
   * @param {string} realName - 真实姓名
   * @param {string} role - 用户角色
   * @returns {string} README文件内容
   */
  generateReadmeContent(username, department, realName, role) {
    const now = new Date().toLocaleString('zh-CN');
    const roleText = {
      guest: '访客',
      user: '普通用户',
      admin: '管理员'
    }[role] || '未知';

    return `用户目录说明
============

用户名: ${username}
真实姓名: ${realName}
部门: ${department}
角色: ${roleText}
创建时间: ${now}

目录结构:
---------
Documents/  - 文档目录
Images/     - 图片目录
Videos/     - 视频目录
Downloads/  - 下载目录
Archives/   - 归档目录

权限说明:
---------
您在此目录及所有子目录中拥有完整权限，包括：
- 浏览 (browse)
- 上传 (upload)
- 下载 (download)
- 修改 (modify)
- 删除 (delete)
- 创建文件夹 (createFolder)
- 重命名 (rename)
- 归档 (archive)
- 归档目标 (archiveTarget)

注意事项:
---------
1. 请妥善保管您的文件
2. 定期备份重要数据
3. 遵守相关法律法规
4. 如有问题，请联系系统管理员

---
系统自动生成
`;
  }

  /**
   * 检查用户目录是否存在
   * @param {string} username - 用户名
   * @param {string} department - 部门
   * @param {string} realName - 真实姓名
   * @returns {Promise<boolean>} 目录是否存在
   */
  async checkUserDirectoryExists(username, department, realName) {
    const userRootPath = this.getUserRootPath(username, department, realName);
    return await fs.pathExists(userRootPath);
  }

  /**
   * 获取用户目录信息
   * @param {string} username - 用户名
   * @param {string} department - 部门
   * @param {string} realName - 真实姓名
   * @returns {Promise<Object|null>} 目录信息
   */
  async getUserDirectoryInfo(username, department, realName) {
    try {
      const userRootPath = this.getUserRootPath(username, department, realName);
      
      if (!await fs.pathExists(userRootPath)) {
        return null;
      }

      const stats = await fs.stat(userRootPath);
      const subDirectories = await fs.readdir(userRootPath);
      
      return {
        path: userRootPath,
        created: stats.birthtime,
        modified: stats.mtime,
        size: await this.getDirectorySize(userRootPath),
        subDirectoryCount: subDirectories.length
      };
    } catch (error) {
      console.error(`[获取用户目录信息失败] 用户: ${username}`, error);
      return null;
    }
  }

  /**
   * 获取目录大小（递归计算）
   * @param {string} dirPath - 目录路径
   * @returns {Promise<number>} 目录大小（字节）
   */
  async getDirectorySize(dirPath) {
    try {
      let totalSize = 0;
      const items = await fs.readdir(dirPath);
      
      for (const item of items) {
        const itemPath = path.join(dirPath, item);
        const stats = await fs.stat(itemPath);
        
        if (stats.isDirectory()) {
          totalSize += await this.getDirectorySize(itemPath);
        } else {
          totalSize += stats.size;
        }
      }
      
      return totalSize;
    } catch (error) {
      console.error(`[计算目录大小失败] 路径: ${dirPath}`, error);
      return 0;
    }
  }

  /**
   * 删除用户目录（谨慎使用）
   * @param {string} username - 用户名
   * @param {string} department - 部门
   * @param {string} realName - 真实姓名
   * @param {boolean} force - 是否强制删除
   * @returns {Promise<Object>} 删除结果
   */
  async deleteUserRootDirectory(username, department, realName, force = false) {
    try {
      const userRootPath = this.getUserRootPath(username, department, realName);
      
      if (!await fs.pathExists(userRootPath)) {
        return {
          success: true,
          message: '用户目录不存在'
        };
      }

      if (!force) {
        return {
          success: false,
          message: '请使用强制删除参数确认删除操作',
          path: userRootPath
        };
      }

      await fs.remove(userRootPath);
      
      console.log(`[用户目录删除] 用户: ${username}, 路径: ${userRootPath}`);
      
      return {
        success: true,
        message: '用户目录删除成功'
      };
    } catch (error) {
      console.error(`[用户目录删除失败] 用户: ${username}`, error);
      return {
        success: false,
        error: error.message,
        message: '用户目录删除失败'
      };
    }
  }
}

// 创建单例实例
const userDirectoryService = new UserDirectoryService();

module.exports = userDirectoryService;