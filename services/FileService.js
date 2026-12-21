/**
 * 文件服务 - 文件操作业务逻辑层
 *
 * 功能概述：
 * - 文件上传处理
 * - 文件下载处理
 * - 文件删除处理
 * - 文件重命名处理
 * - 文件详情获取
 *
 * @author 文件管理系统开发团队
 * @version 1.0.0
 * @since 2024-01-01
 */

const fs = require('fs-extra');
const path = require('path');
const { hasPermission } = require('../utils/permissions');
const pathManager = require('../utils/path-manager');

class FileService {
  constructor() {
    this.uploadDir = path.join(__dirname, '../uploads');
    this.ensureUploadDirectory();
  }

  /**
   * 确保上传目录存在
   */
  ensureUploadDirectory() {
    if (!fs.existsSync(this.uploadDir)) {
      fs.ensureDirSync(this.uploadDir);
      console.log('创建上传目录:', this.uploadDir);
    }
  }

  /**
   * 处理文件上传
   * @param {Array} files - 上传的文件数组
   * @param {Object} body - 请求体数据
   * @param {Object} user - 用户对象
   * @returns {Promise<Object>} 处理结果
   */
  async processFileUpload(files, body, user) {
    if (!user) {
      throw new Error('用户未认证');
    }

    let clientPath = body.path || 'root';

    // 解码路径
    try {
      clientPath = decodeURIComponent(clientPath);
    } catch (e) {
      throw new Error('无效的路径格式');
    }

    // 映射到服务器路径
    const targetPath = pathManager.mapClientToServer(clientPath, user);

    if (!targetPath) {
      throw new Error('无效的目标路径');
    }

    // 确保目标目录存在
    if (!fs.existsSync(targetPath)) {
      fs.ensureDirSync(targetPath);
    }

    // 检查权限
    if (!hasPermission(user, 'upload', targetPath)) {
      throw new Error(`无权在该目录上传文件`);
    }

    if (!files || files.length === 0) {
      throw new Error('没有上传文件');
    }

    let successCount = 0;
    let errorCount = 0;
    const errors = [];

    // 处理每个上传的文件
    for (let i = 0; i < files.length; i++) {
      const file = files[i];

      try {
        if (!file || !file.path) {
          errorCount++;
          errors.push(`文件 ${i}: 无效的文件对象`);
          continue;
        }

        const actualFilename = path.basename(file.path);
        const destPath = path.join(targetPath, actualFilename);

        // 检查文件是否已存在
        let finalDest = destPath;
        let counter = 1;
        while (fs.existsSync(finalDest)) {
          const parsed = path.parse(destPath);
          finalDest = path.join(parsed.dir, `${parsed.name}(${counter})${parsed.ext}`);
          counter++;
        }

        // 移动文件
        await fs.move(file.path, finalDest, { overwrite: true });
        successCount++;

      } catch (fileError) {
        errorCount++;
        errors.push(`${file.originalname}: ${fileError.message}`);

        // 清理临时文件
        try {
          if (file.path && fs.existsSync(file.path)) {
            await fs.unlink(file.path);
          }
        } catch (cleanupError) {
          console.error('清理临时文件失败:', cleanupError);
        }
      }
    }

    return {
      successCount,
      errorCount,
      errors: errors.slice(0, 5), // 只返回前5个错误
      message: `上传完成: 成功 ${successCount} 个文件`
    };
  }

  /**
   * 处理文件下载
   * @param {string} clientPath - 客户端路径
   * @param {Object} user - 用户对象
   * @returns {Promise<Object>} 下载信息
   */
  async prepareFileDownload(clientPath, user) {
    if (!user) {
      throw new Error('用户未认证');
    }

    if (!clientPath) {
      throw new Error('缺少文件路径参数');
    }

    // 解码路径
    try {
      clientPath = decodeURIComponent(clientPath);
    } catch (e) {
      throw new Error('无效的路径格式');
    }

    // 映射到服务器路径
    const filePath = pathManager.mapClientToServer(clientPath, user);

    if (!filePath) {
      throw new Error('无效的文件路径');
    }

    // 检查权限
    if (!hasPermission(user, 'download', filePath)) {
      throw new Error('无权下载该文件');
    }

    if (!fs.existsSync(filePath)) {
      throw new Error('文件不存在');
    }

    const stats = fs.statSync(filePath);
    if (stats.isDirectory()) {
      throw new Error('暂不支持直接下载目录');
    }

    // 返回下载信息
    const basename = path.basename(filePath);
    const asciiFallback = basename.replace(/[^\x20-\x7E]/g, '_');

    return {
      filePath,
      fileName: basename,
      asciiFallback,
      contentType: 'application/octet-stream',
      size: stats.size
    };
  }

  /**
   * 处理文件删除
   * @param {Array} items - 要删除的项目数组
   * @param {string} clientBasePath - 客户端基础路径
   * @param {Object} user - 用户对象
   * @returns {Promise<Object>} 删除结果
   */
  async processFileDeletion(items, clientBasePath, user) {
    if (!user) {
      throw new Error('用户未认证');
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      throw new Error('没有指定要删除的项目');
    }

    // 映射基础路径
    const basePath = pathManager.mapClientToServer(clientBasePath, user);
    if (!basePath) {
      throw new Error('无效的基础路径');
    }

    let successCount = 0;
    let errorCount = 0;
    const errors = [];

    // 处理每个删除项目
    for (const item of items) {
      try {
        const itemPath = path.join(basePath, item.name);

        // 检查权限
        if (!hasPermission(user, 'delete', itemPath)) {
          errorCount++;
          errors.push(`${item.name}: 无删除权限`);
          continue;
        }

        if (item.type === 'directory') {
          // 删除目录
          await fs.remove(itemPath);
        } else {
          // 删除文件
          await fs.unlink(itemPath);
        }

        successCount++;

      } catch (error) {
        errorCount++;
        errors.push(`${item.name}: ${error.message}`);
      }
    }

    return {
      successCount,
      errorCount,
      errors: errors.slice(0, 5),
      message: successCount > 0 ? '删除成功' : '删除失败'
    };
  }

  /**
   * 处理文件重命名
   * @param {string} clientPath - 客户端路径
   * @param {string} newName - 新文件名
   * @param {Object} user - 用户对象
   * @returns {Promise<Object>} 重命名结果
   */
  async processFileRename(clientPath, newName, user) {
    if (!user) {
      throw new Error('用户未认证');
    }

    if (!clientPath || !newName) {
      throw new Error('缺少路径或新名称参数');
    }

    if (!newName || newName.trim() === '') {
      throw new Error('新名称不能为空');
    }

    if (/[\\/:*?"<>|\r\n\t]/.test(newName)) {
      throw new Error('文件名包含非法字符');
    }

    // 解码路径
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(clientPath);
    } catch (e) {
      throw new Error('无效的路径格式');
    }

    // 映射到服务器路径
    const oldPath = pathManager.mapClientToServer(decodedPath, user);

    if (!oldPath) {
      throw new Error('无效的文件路径');
    }

    // 检查权限
    if (!hasPermission(user, 'rename', oldPath)) {
      throw new Error('无权重命名该文件');
    }

    if (!fs.existsSync(oldPath)) {
      throw new Error('文件不存在');
    }

    const oldParsed = path.parse(oldPath);
    const newNameParsed = path.parse(newName);

    // 保留原扩展名
    let finalNewName = newName;
    if (!newNameParsed.ext && oldParsed.ext && !fs.statSync(oldPath).isDirectory()) {
      finalNewName = newNameParsed.name + oldParsed.ext;
    }

    const newPath = path.join(oldParsed.dir, finalNewName);

    // 检查新路径是否已存在
    if (fs.existsSync(newPath)) {
      throw new Error('目标名称已存在');
    }

    // 执行重命名
    fs.renameSync(oldPath, newPath);

    // 返回新的客户端路径
    const newClientPath = pathManager.mapServerToClient(newPath);

    return {
      oldPath: clientPath,
      newPath: newClientPath || clientPath,
      newName: finalNewName,
      message: '重命名成功'
    };
  }

  /**
   * 获取文件详情
   * @param {string} clientPath - 客户端路径
   * @param {Object} user - 用户对象
   * @returns {Promise<Object>} 文件详情
   */
  async getFileDetails(clientPath, user) {
    if (!user) {
      throw new Error('用户未认证');
    }

    if (!clientPath) {
      throw new Error('缺少文件路径参数');
    }

    // 解码路径
    try {
      clientPath = decodeURIComponent(clientPath);
    } catch (e) {
      throw new Error('无效的路径格式');
    }

    // 映射到服务器路径
    const filePath = pathManager.mapClientToServer(clientPath, user);

    if (!filePath) {
      throw new Error('无效的文件路径');
    }

    // 检查权限
    if (!hasPermission(user, 'browse', filePath)) {
      throw new Error('无权访问该文件');
    }

    if (!fs.existsSync(filePath)) {
      throw new Error('文件不存在');
    }

    const stats = fs.statSync(filePath);

    // 文件大小格式化
    const formatFileSize = (bytes) => {
      if (bytes === 0) return '0 B';
      const k = 1024;
      const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    // 文件类型判断
    const ext = path.extname(filePath).toLowerCase();
    let fileType = 'unknown';
    let fileIcon = 'file';

    if (stats.isDirectory()) {
      fileType = 'directory';
      fileIcon = 'folder';
    } else {
      const typeMap = {
        '.pdf': { type: 'PDF文档', icon: 'pdf' },
        '.doc': { type: 'Word文档', icon: 'word' },
        '.docx': { type: 'Word文档', icon: 'word' },
        '.xls': { type: 'Excel表格', icon: 'excel' },
        '.xlsx': { type: 'Excel表格', icon: 'excel' },
        '.txt': { type: '文本文件', icon: 'text' },
        '.jpg': { type: 'JPEG图片', icon: 'image' },
        '.jpeg': { type: 'JPEG图片', icon: 'image' },
        '.png': { type: 'PNG图片', icon: 'image' },
        '.zip': { type: 'ZIP压缩包', icon: 'archive' }
      };

      if (typeMap[ext]) {
        fileType = typeMap[ext].type;
        fileIcon = typeMap[ext].icon;
      }
    }

    const details = {
      name: path.basename(filePath),
      displayName: path.basename(filePath),
      path: clientPath,
      serverPath: filePath,
      type: stats.isDirectory() ? 'directory' : 'file',
      fileType: fileType,
      fileIcon: fileIcon,
      size: stats.size,
      formattedSize: formatFileSize(stats.size),
      mtime: stats.mtime,
      createdAt: stats.birthtime || stats.ctime,
      extension: ext,
      baseName: path.basename(filePath, ext),
      canRename: hasPermission(user, 'rename', filePath),
      canDelete: hasPermission(user, 'delete', filePath),
      canDownload: hasPermission(user, 'download', filePath),
      permissions: {
        read: hasPermission(user, 'browse', filePath),
        write: hasPermission(user, 'upload', path.dirname(filePath)),
        rename: hasPermission(user, 'rename', filePath),
        delete: hasPermission(user, 'delete', filePath),
        download: hasPermission(user, 'download', filePath)
      }
    };

    return details;
  }

  /**
   * 创建文件夹
   * @param {string} folderName - 文件夹名称
   * @param {string} clientPath - 客户端路径
   * @param {Object} user - 用户对象
   * @returns {Promise<Object>} 创建结果
   */
  async createFolder(folderName, clientPath, user) {
    if (!user) {
      throw new Error('用户未认证');
    }

    if (!folderName || !clientPath) {
      throw new Error('缺少文件夹名称或路径参数');
    }

    // 验证文件夹名称
    if (!/^[a-zA-Z0-9\u4e00-\u9fa5_\-\s]+$/.test(folderName)) {
      throw new Error('文件夹名称包含非法字符');
    }

    // 映射到服务器路径
    const targetPath = pathManager.mapClientToServer(clientPath, user);

    if (!targetPath) {
      throw new Error('无效的目标路径');
    }

    // 检查权限
    if (!hasPermission(user, 'createFolder', targetPath)) {
      throw new Error('无权在该目录新建文件夹');
    }

    const newFolderPath = path.join(targetPath, folderName);

    // 检查文件夹是否已存在
    if (fs.existsSync(newFolderPath)) {
      throw new Error('文件夹已存在');
    }

    // 创建文件夹
    fs.ensureDirSync(newFolderPath);

    return {
      message: '文件夹创建成功',
      folderPath: newFolderPath
    };
  }

  /**
   * 清理临时文件
   * @param {Array} files - 文件数组
   */
  async cleanupTempFiles(files) {
    if (!files || !Array.isArray(files)) return;

    for (const file of files) {
      try {
        if (file.path && fs.existsSync(file.path)) {
          await fs.unlink(file.path);
          console.log('已清理临时文件:', file.path);
        }
      } catch (error) {
        console.error('清理临时文件失败:', error);
      }
    }
  }
}

module.exports = FileService;
