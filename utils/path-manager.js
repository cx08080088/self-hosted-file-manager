/**
 * 路径管理器 - 统一管理目录路径映射
 * 解决硬编码路径问题，实现配置化管理
 */

const fs = require('fs-extra');
const path = require('path');
const pathAdapter = require('./path-adapter');

// 路径映射在后台搜索中会被逐文件调用，逐条 console.log 会显著放大日志量与 I/O。
// 默认静默；排障时在环境变量设置 PATH_DEBUG=1 即可恢复详细输出。
const PATH_DEBUG = process.env.PATH_DEBUG === '1';
const pathDebug = (...args) => { if (PATH_DEBUG) console.log(...args); };

class PathManager {
  constructor() {
    this.configPath = path.join(__dirname, '../config/directories.json');
    this.config = this.loadConfig();
    this.clientToServerMap = new Map();
    this.serverToClientMap = new Map();
    this.initializeMappings();
  }

  /**
   * 加载目录配置
   */
  loadConfig() {
    try {
      if (fs.existsSync(this.configPath)) {
        const configData = fs.readFileSync(this.configPath, 'utf8');
        const config = JSON.parse(configData);
        pathDebug('目录配置加载成功:', config);
        return config;
      } else {
        console.error('目录配置文件不存在:', this.configPath);
        return this.getDefaultConfig();
      }
    } catch (error) {
      console.error('加载目录配置失败:', error);
      return this.getDefaultConfig();
    }
  }

  /**
   * 获取默认配置
   */
  getDefaultConfig() {
    return {
      directoryMappings: {
        root: {
          path: pathAdapter.PHYSICAL_ROOT,
          displayName: '系统根目录',
          icon: '🖥️',
          color: '#dc3545',
          description: '完整的文件系统访问权限',
          type: 'system'
        }
      },
      defaultDirectories: [path.join(pathAdapter.PHYSICAL_ROOT, 'Public')],
      systemDirectories: [pathAdapter.PHYSICAL_ROOT],
      autoCreateDirectories: [],
      settings: {
        autoCreateMissing: true,
        validatePaths: true,
        allowCustomDirectories: true,
        maxDirectoryDepth: 12,
        allowedDriveLetters: ['E'],
        allowedRoot: pathAdapter.PHYSICAL_ROOT
      }
    };
  }

  /**
   * 初始化路径映射
   */
  initializeMappings() {
    this.clientToServerMap.clear();
    this.serverToClientMap.clear();

    // 从配置文件构建映射关系
    for (const [clientKey, directoryInfo] of Object.entries(this.config.directoryMappings)) {
      const serverPath = pathAdapter.toPhysical(directoryInfo.path);

      // 客户端到服务器映射（统一为物理路径）
      this.clientToServerMap.set(clientKey, serverPath);

      // 服务器到客户端映射
      this.serverToClientMap.set(this.normalizePath(serverPath), clientKey);

      pathDebug(`路径映射初始化: ${clientKey} -> ${serverPath}`);
    }
  }

  /**
   * 标准化路径
   * 注意：Linux 大小写敏感且资料目录含中文，不能做 toLowerCase()
   */
  normalizePath(filePath) {
    return path.resolve(pathAdapter.toPhysical(filePath));
  }

  /**
   * 将客户端路径映射到服务器路径
   * @param {string} clientPath - 客户端路径
   * @param {Object} user - 用户对象（用于权限目录映射）
   * @returns {string} 服务器路径
   */
  mapClientToServer(clientPath, user = null) {
    if (!clientPath) {
      pathDebug('路径映射: 客户端路径为空，返回根目录');
      return this.getRootPath();
    }

    pathDebug('客户端到服务器路径映射输入:', clientPath);

    // 逻辑路径（E:\、E:/、E:Users\...）统一转换为资料盘上的物理路径
    if (pathAdapter.isLogicalWindows(clientPath)) {
      const physicalPath = pathAdapter.toPhysical(clientPath);
      pathDebug('逻辑路径 -> 物理路径:', clientPath, '->', physicalPath);
      return physicalPath;
    }

    // 已经是物理路径且位于资料根之内（控制器之间传递时使用）
    if (pathAdapter.isUnderRoot(clientPath)) {
      return path.normalize(clientPath);
    }

    // 如果有用户信息，优先处理用户权限目录
    if (user && user.permissions && user.permissions.browse) {
      const userMappedPath = this.mapUserPermissionPath(clientPath, user);
      if (userMappedPath) {
        pathDebug('用户权限目录映射成功:', clientPath, '->', userMappedPath);
        return userMappedPath;
      }
    }

    // 直接匹配预定义目录
    if (this.clientToServerMap.has(clientPath)) {
      const serverPath = this.clientToServerMap.get(clientPath);
      pathDebug('直接匹配预定义目录:', clientPath, '->', serverPath);
      return serverPath;
    }

    // 处理相对路径（如 root/subdirectory）
    if (clientPath.startsWith('root/')) {
      const relativePath = clientPath.substring(5);
      // 使用 normalize 而不是 join，避免路径解析问题
      const serverPath = path.normalize(path.join(this.getRootPath(), relativePath));
      pathDebug('根目录相对路径映射:', clientPath, '->', serverPath);
      return serverPath;
    }

    // 处理其他预定义目录的子路径
    for (const [clientKey, basePath] of this.clientToServerMap.entries()) {
      const prefix = clientKey + '/';
      if (clientPath.startsWith(prefix)) {
        const relativePath = clientPath.substring(prefix.length);
        const serverPath = path.normalize(path.join(basePath, relativePath));
        pathDebug('预定义目录子路径映射:', clientPath, '->', serverPath);
        return serverPath;
      }
    }

    // 默认处理：如果是 root 开头，需要特殊处理
    if (clientPath.startsWith('root')) {
      const relativePath = clientPath.substring(4); // 去掉 'root'
      const serverPath = path.normalize(path.join(this.getRootPath(), relativePath.replace(/^\//, '')));
      pathDebug('默认映射处理（root路径）:', clientPath, '->', serverPath);
      return serverPath;
    }

    // 默认处理：认为是根目录的相对路径
    const defaultPath = path.normalize(path.join(this.getRootPath(), clientPath));
    pathDebug('默认映射处理:', clientPath, '->', defaultPath);
    return defaultPath;
  }

  /**
   * 将服务器路径映射到客户端路径
   * @param {string} serverPath - 服务器路径
   * @returns {string} 客户端路径
   */
  mapServerToClient(serverPath) {
    if (!serverPath) {
      pathDebug('服务端路径为空，返回null');
      return null;
    }

    pathDebug('服务器到客户端路径映射输入:', serverPath);
    const normalizedServerPath = this.normalizePath(serverPath);

    // 精确匹配预定义目录
    if (this.serverToClientMap.has(normalizedServerPath)) {
      const clientPath = this.serverToClientMap.get(normalizedServerPath);
      pathDebug('精确匹配预定义目录:', serverPath, '->', clientPath);
      return clientPath;
    }

    // 前缀匹配预定义目录的子路径
    for (const [serverBase, clientKey] of this.serverToClientMap.entries()) {
      if (normalizedServerPath.startsWith(serverBase)) {
        const normalizedBase = path.normalize(serverBase);
        if (serverPath.startsWith(normalizedBase)) {
          const relativePath = path.relative(normalizedBase, serverPath);
          const clientPath = relativePath ? `${clientKey}/${relativePath.replace(/\\/g, '/')}` : clientKey;
          pathDebug('前缀匹配预定义目录:', serverPath, '->', clientPath);
          return clientPath;
        }
      }
    }

    // 如果都不匹配，但仍位于E盘根目录下，构造根目录相对路径
    const rootPath = this.getRootPath();
    if (serverPath.startsWith(rootPath)) {
      const relativePath = path.relative(rootPath, serverPath);
      const clientPath = relativePath ? `root/${relativePath.replace(/\\/g, '/')}` : 'root';
      pathDebug('根目录相对路径映射:', serverPath, '->', clientPath);
      return clientPath;
    }

    pathDebug('映射失败，路径不在允许范围内:', serverPath);
    return null;
  }

  /**
   * 映射用户权限目录路径
   * @param {string} clientPath - 客户端路径
   * @param {Object} user - 用户对象
   * @returns {string|null} 映射后的服务器路径
   */
  mapUserPermissionPath(clientPath, user) {
    if (!user || !user.permissions || !user.permissions.browse) {
      return null;
    }

    // 创建用户权限目录的反向映射
    // 权限配置中的 E:\ 逻辑路径统一转成物理路径（真实 IO 使用），
    // 同时保留原有的客户端标识生成规则，避免改动前端与 140 个用户配置。
    const userPathMappings = {};
    for (const logicalPath of user.permissions.browse) {
      const serverPath = pathAdapter.toPhysical(logicalPath);
      let clientPathFromServer = null;

      // 首先尝试在预定义目录中查找
      const normalizedServerPath = this.normalizePath(serverPath);
      if (this.serverToClientMap.has(normalizedServerPath)) {
        clientPathFromServer = this.serverToClientMap.get(normalizedServerPath);
      } else {
        // 如果不是预定义目录，沿用历史客户端路径标识
        const normalizedLogical = pathAdapter.toLogical(serverPath);
        if (normalizedLogical === '/mnt/usb-archive/案件归档目录') {
          clientPathFromServer = 'root案件归档目录';
        } else if (normalizedLogical === '/mnt/usb-archive/法务工作目录\\演示用户A') {
          clientPathFromServer = 'legal_work_demo_a';
        } else if (normalizedLogical === '/mnt/usb-archive/法务工作目录\\演示用户B') {
          clientPathFromServer = 'legal_work_demo_b';
        } else {
          clientPathFromServer = normalizedLogical.replace(/^\/mnt\/usb-archive\//, 'root').replace(/\\/g, '/');
        }
      }

      if (clientPathFromServer) {
        userPathMappings[clientPathFromServer] = serverPath;
        pathDebug('用户权限映射:', clientPathFromServer, '->', serverPath);
      }
    }

    // 精确匹配用户权限目录
    if (userPathMappings[clientPath]) {
      return userPathMappings[clientPath];
    }

    // 前缀匹配用户权限目录的子目录
    for (const [clientPrefix, serverBase] of Object.entries(userPathMappings)) {
      // 统一处理不同的分隔符
      const separators = ['\\', '/'];
      for (const sep of separators) {
        const expectedPrefix = clientPrefix + sep;
        if (clientPath.startsWith(expectedPrefix)) {
          const relativePath = clientPath.substring(expectedPrefix.length);
          const result = path.join(serverBase, relativePath);
          pathDebug('匹配用户权限子目录:', clientPath, '->', result);
          return result;
        }
      }
    }

    return null;
  }

  /**
   * 获取根目录路径
   * @returns {string} 根目录路径
   */
  getRootPath() {
    const rootMapping = this.config.directoryMappings.root;
    const configured = rootMapping && rootMapping.path;
    if (!configured) return pathAdapter.PHYSICAL_ROOT;
    // 兼容配置中残留的 E:\ 逻辑路径
    return pathAdapter.toPhysical(configured);
  }

  /**
   * 获取目录信息
   * @param {string} clientKey - 客户端路径标识
   * @returns {Object|null} 目录信息
   */
  getDirectoryInfo(clientKey) {
    return this.config.directoryMappings[clientKey] || null;
  }

  /**
   * 获取所有目录映射
   * @returns {Object} 目录映射对象
   */
  getAllDirectoryMappings() {
    return { ...this.config.directoryMappings };
  }

  /**
   * 获取可用的根目录列表
   * @returns {Array} 根目录列表
   */
  getAvailableRootDirectories() {
    const roots = [];
    for (const [key, directoryInfo] of Object.entries(this.config.directoryMappings)) {
      const physicalPath = pathAdapter.toPhysical(directoryInfo.path);
      if (fs.existsSync(physicalPath)) {
        roots.push({
          id: key,
          name: directoryInfo.displayName,
          path: physicalPath,
          type: 'directory',
          icon: directoryInfo.icon,
          color: directoryInfo.color,
          description: directoryInfo.description
        });
      }
    }
    return roots;
  }

  /**
   * 验证路径是否在允许的范围内
   * @param {string} testPath - 要测试的路径
   * @returns {boolean} 是否有效
   */
  isValidPath(testPath) {
    if (!testPath) return false;

    // 安全边界统一由 path-adapter 判断：必须落在资料盘物理根之内
    if (!pathAdapter.isUnderRoot(testPath)) {
      pathDebug('路径不在资料根目录范围内:', testPath);
      return false;
    }

    // 禁止路径遍历
    if (String(testPath).includes('..')) {
      pathDebug('路径包含遍历序列:', testPath);
      return false;
    }

    return true;
  }

  /**
   * 自动创建缺失的目录
   */
  async autoCreateDirectories() {
    if (!this.config.settings.autoCreateMissing) {
      return;
    }

    const directoriesToCreate = this.config.autoCreateDirectories || [];

    for (const configuredPath of directoriesToCreate) {
      const dirPath = pathAdapter.toPhysical(configuredPath);
      try {
        if (!fs.existsSync(dirPath)) {
          await fs.ensureDir(dirPath);
          pathDebug('自动创建目录:', dirPath);
        }
      } catch (error) {
        console.error('创建目录失败:', dirPath, error);
      }
    }
  }

  /**
   * 重新加载配置
   */
  reloadConfig() {
    pathDebug('重新加载目录配置...');
    this.config = this.loadConfig();
    this.initializeMappings();
  }

  /**
   * 验证配置文件
   * @param {Object} config - 配置对象
   * @returns {Object} 验证结果
   */
  validateConfig(config) {
    const errors = [];
    const warnings = [];

    if (!config.directoryMappings) {
      errors.push('缺少 directoryMappings 配置');
    } else {
      // 验证每个目录映射
      for (const [key, mapping] of Object.entries(config.directoryMappings)) {
        if (!mapping.path) {
          errors.push(`目录 ${key} 缺少 path 配置`);
        } else if (!this.isValidPath(mapping.path)) {
          errors.push(`目录 ${key} 路径无效: ${mapping.path}`);
        }

        if (!mapping.displayName) {
          warnings.push(`目录 ${key} 缺少 displayName 配置`);
        }
      }
    }

    // 验证必需的根目录
    if (!config.directoryMappings.root) {
      errors.push('缺少必需的 root 目录配置');
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings
    };
  }
}

// 创建全局实例
const pathManager = new PathManager();

module.exports = pathManager;