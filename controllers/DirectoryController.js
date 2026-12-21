/**
 * 目录控制器 - 处理目录相关的业务逻辑
 *
 * 功能概述：
 * - 目录列表获取
 * - 目录树构建
 * - 目录创建
 * - 目录权限检查
 *
 * @author 文件管理系统开发团队
 * @version 1.0.0
 * @since 2024-01-01
 */

const fs = require('fs-extra');
const path = require('path');
// iconv-lite was previously used for charset conversions; currently unused
const { hasPermission, filterItemsByPermission } = require('../utils/permissions');
const pathManager = require('../utils/path-manager');
const pathAdapter = require('../utils/path-adapter');
const { handleApiError, successResponse } = require('../middleware/error-handler');

class DirectoryController {
  constructor() {
    // 读取应用配置
    this.appConfig = {
      hiddenDirectories: [],
      hiddenFiles: []
    };

    // 加载配置
    this.loadAppConfig();
  }

  /**
   * 加载应用配置
   */
  loadAppConfig() {
    try {
      const configPath = path.join(__dirname, '../config/app.json');
      if (fs.existsSync(configPath)) {
        const configData = fs.readFileSync(configPath, 'utf8');
        this.appConfig = JSON.parse(configData);
        console.log('目录控制器配置加载成功:', this.appConfig);
      } else {
        console.warn('配置文件不存在，使用默认配置');
      }
    } catch (error) {
      console.error('加载应用配置失败:', error);
    }
  }

  /**
   * 获取目录列表
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async getDirectoryList(req, res) {
    try {
      const user = req.user;

      if (!user) {
        return res.status(401).json(successResponse(null, '未登录'));
      }

      let clientPath = req.query.path || 'root';

      // 解码路径
      try {
        clientPath = decodeURIComponent(clientPath);
      } catch (e) {
        return res.status(400).json(successResponse(null, '无效的路径格式'));
      }

      // 分页参数
      const page = parseInt(req.query.page) || 1;
      const pageSize = parseInt(req.query.pageSize) || 20;
      const offset = (page - 1) * pageSize;

      // 映射到服务器路径
      const dirPath = pathManager.mapClientToServer(clientPath, user);

      if (!dirPath) {
        return res.status(400).json(successResponse(null, '路径映射失败'));
      }

      // 检查目录是否存在
      if (!fs.existsSync(dirPath)) {
        return res.status(404).json(successResponse(null, '目录不存在'));
      }

      // 安全检查 - 修复版
      const normalizedPath = pathAdapter.normalizeForCompare(dirPath);
      if (!pathAdapter.isUnderRoot(normalizedPath)) {
        return res.status(403).json(successResponse(null, '无权访问该路径'));
      }

      // 检查是否为隐藏目录
      const isHiddenDirectory = this.appConfig.hiddenDirectories.some(hiddenDir =>
        dirPath.includes(hiddenDir)
      );
      if (isHiddenDirectory) {
        return res.status(403).json(successResponse(null, '无法访问该目录'));
      }

      // 检查目录浏览权限
      const permissionResult = hasPermission(user, 'browse', dirPath);
      if (!permissionResult) {
        return res.status(403).json(successResponse(null, '无权访问该目录: ' + clientPath));
      }

      // 确保是目录
      const stats = fs.statSync(dirPath);
      if (!stats.isDirectory()) {
        return res.status(400).json(successResponse(null, '不是有效的目录'));
      }

      // 读取目录内容
      let items;
      try {
        items = fs.readdirSync(dirPath, { encoding: 'utf8' });
      } catch (error) {
        return res.status(500).json(successResponse(null, '读取目录失败'));
      }

      const fileList = [];

      for (const item of items) {
        const itemPath = path.join(dirPath, item);
        try {
          const itemStats = fs.statSync(itemPath);

          // 检查是否为隐藏项目
          const isHiddenDirectory = itemStats.isDirectory() &&
            this.appConfig.hiddenDirectories.some(hiddenDir =>
              item.includes(hiddenDir) || itemPath.includes(hiddenDir)
            );

          const isHiddenFile = !itemStats.isDirectory() &&
            this.appConfig.hiddenFiles.some(hiddenFile =>
              item === hiddenFile || item.includes(hiddenFile)
            );

          // 跳过隐藏的项目和系统文件
          if (isHiddenDirectory || isHiddenFile || item.startsWith('.') || item.startsWith('$')) {
            continue;
          }

          // 构建客户端路径
          const itemServerPath = path.join(dirPath, item);
          let itemClientPath = pathManager.mapServerToClient(itemServerPath);
          if (!itemClientPath) {
            itemClientPath = clientPath === 'root' ? item : `${clientPath}/${item}`;
          }

          fileList.push({
            name: item,
            path: itemClientPath,
            serverPath: itemPath,
            type: itemStats.isDirectory() ? 'directory' : 'file',
            size: itemStats.size,
            mtime: itemStats.mtime,
            canRename: hasPermission(user, 'rename', itemPath),
            canDelete: hasPermission(user, 'delete', itemPath),
            canDownload: hasPermission(user, 'download', itemPath)
          });
        } catch (err) {
          continue;
        }
      }

      // 权限过滤 - 按权限过滤文件列表
      let filteredFileList;
      try {
        if (user.role === 'admin') {
          filteredFileList = fileList;
        } else {
          filteredFileList = filterItemsByPermission(user, fileList, dirPath, 'browse');
        }
      } catch (error) {
        return res.status(500).json(successResponse(null, '权限检查失败'));
      }

      // 排序：目录在前，文件在后，同类型按名称排序
      filteredFileList.sort((a, b) => {
        if (a.type === 'directory' && b.type !== 'directory') return -1;
        if (a.type !== 'directory' && b.type === 'directory') return 1;
        return a.name.localeCompare(b.name);
      });

      // 分页处理
      const total = filteredFileList.length;
      const totalPages = Math.ceil(total / pageSize);
      const paginatedList = filteredFileList.slice(offset, offset + pageSize);

      // 返回分页数据（使用统一的响应格式）
      res.json(successResponse({
        data: paginatedList,
        pagination: {
          page: page,
          pageSize: pageSize,
          total: total,
          totalPages: totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1
        }
      }, '获取目录列表成功'));

    } catch (error) {
      console.error('获取目录列表失败:', error);
      return handleApiError(res, error, '获取目录列表');
    }
  }

  /**
   * 获取目录树结构
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async getDirectoryTree(req, res) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json(successResponse(null, '未登录'));
      }

      console.log('开始获取目录树，用户:', user.username, '角色:', user.role);

      // 获取用户可浏览的目录
      const { getBrowsableDirectories } = require('../utils/permissions');
      const browsableDirs = getBrowsableDirectories(user);
      console.log('用户可浏览目录:', browsableDirs);

      // 导入优化工具
      const {
        generateUserFriendlyRoots,
        buildOptimizedFileTree,
        userFriendlyNames
      } = require('../utils/tree-optimization');

      // 生成用户友好的根目录列表
      const friendlyRoots = generateUserFriendlyRoots(user, browsableDirs);
      console.log('用户友好的根目录:', friendlyRoots);

      // 如果用户没有任何可浏览的目录，返回空数组
      if (friendlyRoots.length === 0) {
        console.log('用户无任何可浏览目录');
        return res.json([]);
      }

      const tree = [];

      // 为每个用户友好的根目录构建文件树
      for (const root of friendlyRoots) {
        console.log('处理根目录:', root.name, '路径:', root.path, '是否存在:', fs.existsSync(root.path));

        // 只处理存在的目录
        if (fs.existsSync(root.path)) {
          const dirTree = buildOptimizedFileTree(root.path, 3, 0, user, root.clientPath, userFriendlyNames);
          console.log('目录树结果:', dirTree);

          // 创建根节点
          const rootNode = {
            name: root.name,
            displayName: root.name,
            path: root.clientPath,
            serverPath: root.path,
            type: 'directory',
            icon: root.icon,
            color: root.color,
            isRoot: true,
            children: dirTree
          };

          tree.push(rootNode);
        }
      }

      console.log('最终目录树:', tree);
      res.json(tree);

    } catch (error) {
      console.error('获取目录树失败:', error);
      res.json([]);
    }
  }

  /**
   * 创建新文件夹
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async createFolder(req, res) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json(successResponse(null, '未登录'));
      }

      const { folderName, path: clientPath } = req.body;

      if (!folderName || !clientPath) {
        return res.status(400).json(successResponse(null, '缺少文件夹名称或路径参数'));
      }

      // 验证文件夹名称
      if (!/^[a-zA-Z0-9\u4e00-\u9fa5_\-\s]+$/.test(folderName)) {
        return res.status(400).json(successResponse(null, '文件夹名称包含非法字符'));
      }

      // 映射到服务器路径
      const targetPath = pathManager.mapClientToServer(clientPath, user);

      if (!targetPath) {
        return res.status(400).json(successResponse(null, '无效的目标路径'));
      }

      // 检查权限
      if (!hasPermission(user, 'createFolder', targetPath)) {
        return res.status(403).json(successResponse(null, '无权在该目录新建文件夹'));
      }

      const newFolderPath = path.join(targetPath, folderName);

      // 检查文件夹是否已存在
      if (fs.existsSync(newFolderPath)) {
        return res.status(400).json(successResponse(null, '文件夹已存在'));
      }

      // 创建文件夹
      fs.ensureDirSync(newFolderPath);
      
      // 验证创建是否成功
      if (!fs.existsSync(newFolderPath)) {
        return res.status(500).json(successResponse(null, '文件夹创建失败'));
      }

      // 记录操作历史
      try {
        const OperationHistoryService = require('../services/OperationHistoryService');
        const newFolderClientPath = pathManager.mapServerToClient(newFolderPath);
        
        const historyOperation = await OperationHistoryService.startOperation(
          req,
          'create_directory',
          `创建目录: ${folderName.trim()}`,
          [{
            name: folderName.trim(),
            type: 'directory',
            path: newFolderClientPath || newFolderPath,
            size: 0
          }],
          {
            targetPath: newFolderClientPath || newFolderPath
          }
        );

        await OperationHistoryService.completeOperation(historyOperation._id, {
          success: [{
            name: folderName.trim(),
            path: newFolderClientPath || newFolderPath
          }],
          failed: []
        });
      } catch (historyError) {
        console.error('记录操作历史失败:', historyError);
        // 不影响创建结果，静默处理
      }

      console.log('文件夹创建成功:', newFolderPath);
      res.json(successResponse(null, '文件夹创建成功'));

    } catch (error) {
      console.error('创建文件夹失败:', error);
      return handleApiError(res, error, '创建文件夹');
    }
  }

  /**
   * 获取用户友好的根目录列表
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async getFriendlyRoots(req, res) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json(successResponse(null, '未登录'));
      }

      const { getBrowsableDirectories } = require('../utils/permissions');
      const browsableDirs = getBrowsableDirectories(user);

      // 导入优化工具
      const { generateUserFriendlyRoots } = require('../utils/tree-optimization');

      const friendlyRoots = generateUserFriendlyRoots(user, browsableDirs);

      console.log('返回友好根目录列表:', friendlyRoots);
      res.json(friendlyRoots);

    } catch (error) {
      console.error('获取友好根目录失败:', error);
      return handleApiError(res, error, '获取友好根目录');
    }
  }

  /**
   * 获取可浏览目录的详细信息
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async getBrowsableDirectories(req, res) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json(successResponse(null, '未登录'));
      }

      const { getBrowsableDirectories } = require('../utils/permissions');
      const browsableDirs = getBrowsableDirectories(user);

      // 将服务器路径转换为客户端路径用于显示
      const clientPaths = browsableDirs.map(serverPath => {
        const clientPath = pathManager.mapServerToClient(serverPath);
        return {
          serverPath: serverPath,
          clientPath: clientPath || serverPath,
          displayName: clientPath === 'root' ? '根目录' : (clientPath || serverPath)
        };
      });

      res.json({
        browsableDirectories: clientPaths,
        isFullAccess: user.role === 'admin' || (browsableDirs.length === 1 && browsableDirs[0] === pathAdapter.PHYSICAL_ROOT)
      });

    } catch (error) {
      console.error('获取可浏览目录失败:', error);
      return handleApiError(res, error, '获取可浏览目录');
    }
  }
}

module.exports = new DirectoryController();
