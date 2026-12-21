const fs = require('fs-extra');
const path = require('path');
const pathManager = require('./path-manager');
const pathAdapter = require('./path-adapter');

// 注意：middleware/performance 的 permissionCache.getPermission() 是 async，
// 返回 Promise；而 hasPermission() 是同步函数，直接返回 Promise 会使所有
// 非管理员权限判断恒为 true（越权）。这里改用进程内同步缓存，保证语义正确。
const syncPermissionCache = new Map();
const SYNC_PERMISSION_TTL = 5 * 60 * 1000;

function getSyncCachedPermission(key) {
  const entry = syncPermissionCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expireAt) {
    syncPermissionCache.delete(key);
    return null;
  }
  return entry.value;
}

function setSyncCachedPermission(key, value) {
  syncPermissionCache.set(key, { value, expireAt: Date.now() + SYNC_PERMISSION_TTL });
  if (syncPermissionCache.size > 5000) {
    const now = Date.now();
    for (const [k, v] of syncPermissionCache) {
      if (now > v.expireAt) syncPermissionCache.delete(k);
    }
    // 兜底：若全部为未过期热数据，Map 会突破上限。按插入顺序淘汰最早的一批，
    // 保证缓存容量有硬上限，避免长期运行内存无界增长。
    if (syncPermissionCache.size > 5000) {
      let toEvict = syncPermissionCache.size - 5000;
      for (const k of syncPermissionCache.keys()) {
        if (toEvict-- <= 0) break;
        syncPermissionCache.delete(k);
      }
    }
  }
}

// 用户配置文件路径
const USERS_CONFIG_PATH = path.join(__dirname, '../config/users.json');

/**
 * 加载用户配置
 */
function loadUsers() {
  try {
    if (fs.existsSync(USERS_CONFIG_PATH)) {
      const data = fs.readFileSync(USERS_CONFIG_PATH, 'utf8');
      return JSON.parse(data);
    }
    return {};
  } catch (error) {
    console.error('加载用户配置失败:', error);
    return {};
  }
}

/**
 * 保存用户配置
 */
function saveUsers(users) {
  try {
    fs.writeFileSync(USERS_CONFIG_PATH, JSON.stringify(users, null, 2), 'utf8');
    return true;
  } catch (error) {
    console.error('保存用户配置失败:', error);
    return false;
  }
}

/**
 * 根据用户名获取用户信息
 */
function getUser(username) {
  const users = loadUsers();
  return users[username];
}

/**
 * 检查用户状态
 * @param {Object} user - 用户对象
 * @returns {Object} 包含状态检查结果的对象
 */
function checkUserStatus(user) {
  if (!user) {
    return {
      isValid: false,
      error: {
        type: 'USER_NOT_FOUND',
        message: '用户名不存在'
      }
    };
  }

  // 检查用户是否被禁用
  if (user.disabled === true) {
    return {
      isValid: false,
      error: {
        type: 'USER_DISABLED',
        message: '用户账户已被禁用，请联系管理员'
      }
    };
  }

  // 检查用户是否被锁定
  if (user.locked === true) {
    return {
      isValid: false,
      error: {
        type: 'USER_LOCKED',
        message: '用户账户已被锁定，请联系管理员'
      }
    };
  }

  // 检查账户是否过期
  if (user.expiresAt && new Date(user.expiresAt) < new Date()) {
    return {
      isValid: false,
      error: {
        type: 'ACCOUNT_EXPIRED',
        message: '用户账户已过期，请联系管理员'
      }
    };
  }

  return {
    isValid: true,
    error: null
  };
}

/**
 * 设置用户状态
 * @param {string} username - 用户名
 * @param {Object} statusUpdates - 状态更新对象
 * @returns {boolean} 更新是否成功
 */
function setUserStatus(username, statusUpdates) {
  try {
    const users = loadUsers();
    if (!users[username]) {
      return false;
    }

    // 更新状态字段
    if (Object.prototype.hasOwnProperty.call(statusUpdates, 'disabled')) {
      users[username].disabled = statusUpdates.disabled;
    }
    if (Object.prototype.hasOwnProperty.call(statusUpdates, 'locked')) {
      users[username].locked = statusUpdates.locked;
    }
    if (Object.prototype.hasOwnProperty.call(statusUpdates, 'expiresAt')) {
      users[username].expiresAt = statusUpdates.expiresAt;
    }
    if (Object.prototype.hasOwnProperty.call(statusUpdates, 'status')) {
      users[username].status = statusUpdates.status;
    }

    // 更新时间戳
    users[username].updatedAt = new Date().toISOString();

    return saveUsers(users);
  } catch (error) {
    console.error('设置用户状态失败:', error);
    return false;
  }
}

/**
 * 获取用户状态摘要
 * @param {Object} user - 用户对象
 * @returns {Object} 用户状态摘要
 */
function getUserStatusSummary(user) {
  if (!user) {
    return null;
  }

  const now = new Date();
  const expiresAt = user.expiresAt ? new Date(user.expiresAt) : null;
  const isExpired = expiresAt && expiresAt < now;
  const daysUntilExpiry = expiresAt ? Math.ceil((expiresAt - now) / (1000 * 60 * 60 * 24)) : null;

  return {
    status: user.status || 'active',
    enabled: user.enabled !== false,
    disabled: user.disabled === true,
    locked: user.locked === true,
    expired: isExpired,
    expiresAt: user.expiresAt,
    daysUntilExpiry: daysUntilExpiry,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

/**
 * 强化权限验证 - 防止权限绕过攻击
 * 严格执行：只有在用户权限配置中明确指定的目录及其子目录才允许操作
 */
function strictPermissionCheck(user, operation, targetPath) {
  // 1. 检查基本权限
  if (!user || !user.permissions) {
    throw new Error('用户信息无效');
  }
  
  // 管理员直接通过
  if (user.role === 'admin') {
    return true;
  }
  
  // 2. 检查操作权限
  const operationPermissions = user.permissions[operation];
  if (!operationPermissions || operationPermissions.length === 0) {
    throw new Error(`无${operation}权限`);
  }
  
  // 3. 检查路径权限 - 支持客户端路径映射
  console.log('[DEBUG strictPermissionCheck] user:', user.username, 'operation:', operation, 'targetPath:', targetPath);
  const hasPathPermission = operationPermissions.some(permPath => {
    try {
      // 统一转换为服务器路径进行比较
      let normalizedPermPath;
      if (permPath.startsWith('root/') || permPath === 'root' || !permPath.includes(':')) {
        // 客户端路径，转换为服务器路径
        normalizedPermPath = pathAdapter.normalizeForCompare(pathManager.mapClientToServer(permPath, user));
      } else {
        // 逻辑路径 / 物理路径统一规范化
        normalizedPermPath = pathAdapter.normalizeForCompare(permPath);
      }
      
      let normalizedTargetPath;
      if (targetPath.startsWith('root/') || targetPath === 'root' || !targetPath.includes(':')) {
        // 客户端路径，转换为服务器路径
        normalizedTargetPath = pathAdapter.normalizeForCompare(pathManager.mapClientToServer(targetPath, user));
      } else {
        // 逻辑路径 / 物理路径统一规范化
        normalizedTargetPath = pathAdapter.normalizeForCompare(targetPath);
      }
      
      console.log('[DEBUG strictPermissionCheck] permPath:', permPath, '-> normalizedPermPath:', normalizedPermPath);
      console.log('[DEBUG strictPermissionCheck] targetPath:', targetPath, '-> normalizedTargetPath:', normalizedTargetPath);
      
      // 严格检查路径是否在权限范围内
      // 确保路径边界正确：目标路径必须是权限路径本身或其直接子目录
      const targetAfterPerm = normalizedTargetPath.substring(normalizedPermPath.length);
      console.log('[DEBUG strictPermissionCheck] targetAfterPerm:', JSON.stringify(targetAfterPerm));
      
      const check1 = normalizedTargetPath.startsWith(normalizedPermPath);
      const check2 = targetAfterPerm === '';
      const check3 = targetAfterPerm.startsWith('\\');
      const check4 = targetAfterPerm.startsWith('/');
      console.log('[DEBUG strictPermissionCheck] checks: startsWith=', check1, 'empty=', check2, 'backslash=', check3, 'slash=', check4);
      
      const permissionOk = check1 && (check2 || check3 || check4);
      console.log('[DEBUG strictPermissionCheck] permissionOk:', permissionOk);
      
      return permissionOk;
    } catch (error) {
      console.warn(`权限路径检查错误: ${permPath} -> ${targetPath}`, error);
      return false;
    }
  });
  
  if (!hasPathPermission) {
    throw new Error(`无${operation}该路径的权限`);
  }
  
  return true;
}

/**
 * 检查用户是否有指定路径的权限
 * 严格执行：只有在用户权限配置中明确指定的目录及其子目录才允许操作
 * 权限继承严格性：确保子目录权限严格继承自父目录权限配置
 */
function hasPermission(user, permission, targetPath) {
  // 参数验证
  if (!user || !permission || !targetPath) {
    return false;
  }
  
  // 管理员拥有所有权限
  if (user.role === 'admin') {
    return true;
  }
  
  // 如果用户没有权限配置，拒绝访问
  if (!user.permissions) {
    return false;
  }
  
  // 获取用户的该类型权限路径列表
  const permissionPaths = user.permissions[permission] || [];
  
  // 如果权限路径列表为空，明确拒绝
  if (permissionPaths.length === 0) {
    return false;
  }
  
  // 使用进程内同步缓存减少重复计算（缓存键基于规范化后的物理路径）
  const cacheKey = `${user.username}|${permission}|${pathAdapter.normalizeForCompare(targetPath)}`;
  const cachedResult = getSyncCachedPermission(cacheKey);
  if (cachedResult !== null) {
    return cachedResult;
  }
  
  // 统一把目标路径转换为资料盘物理路径后再比较
  let normalizedTargetPath;
  try {
    if (pathAdapter.isLogicalWindows(targetPath) || pathAdapter.isUnderRoot(targetPath)) {
      normalizedTargetPath = pathAdapter.normalizeForCompare(targetPath);
    } else {
      // 客户端标识（root/... 等）先由 path-manager 映射
      try {
        normalizedTargetPath = pathAdapter.normalizeForCompare(
          pathManager.mapClientToServer(targetPath, user)
        );
      } catch (error) {
        return false;
      }
    }

    // 安全边界：必须位于资料盘物理根之内
    if (!pathAdapter.isUnderRoot(normalizedTargetPath)) {
      return false;
    }

    // 路径安全性检查（对映射后的物理路径进行）
    try {
      validatePathSecurity({ rootPath: pathAdapter.PHYSICAL_ROOT }, normalizedTargetPath);
    } catch (error) {
      return false;
    }
  } catch (error) {
    return false;
  }

  // 权限检查 - 严格匹配和子目录继承
  for (const allowedPath of permissionPaths) {
    try {
      let normalizedAllowedPath;

      if (pathAdapter.isLogicalWindows(allowedPath) || pathAdapter.isUnderRoot(allowedPath)) {
        normalizedAllowedPath = pathAdapter.normalizeForCompare(allowedPath);
      } else {
        try {
          normalizedAllowedPath = pathAdapter.normalizeForCompare(
            pathManager.mapClientToServer(allowedPath, user)
          );
        } catch (mapError) {
          continue;
        }
      }

      if (!pathAdapter.isUnderRoot(normalizedAllowedPath)) {
        continue;
      }
      
      // 检查目标路径是否在允许路径内（子目录继承）
      if (normalizedTargetPath.startsWith(normalizedAllowedPath)) {
        // 确保路径边界正确（避免 "E:\P" 匹配 "E:\Public" 的情况）
        const isExactMatch = normalizedTargetPath === normalizedAllowedPath;
        const allowedPathLength = normalizedAllowedPath.length;

        // ✅ 简化逻辑：如果是精确匹配，直接允许
        if (isExactMatch) {
          setSyncCachedPermission(cacheKey, true);
          return true;
        }

        // ✅ 修复：检查是否是子目录
        // 如果目标路径比允许路径长，则检查是否是合法的子目录
        if (normalizedTargetPath.length > allowedPathLength) {
          // 检查允许路径的最后一个字符是否是路径分隔符
          const lastChar = normalizedAllowedPath.charAt(normalizedAllowedPath.length - 1);
          const allowedPathEndsWithSep = lastChar === '\\' || lastChar === '/';

          if (allowedPathEndsWithSep) {
            // 允许路径以分隔符结尾，如 "E:\"
            setSyncCachedPermission(cacheKey, true);
            return true;
          } else {
            // 允许路径不以分隔符结尾，如 "E:\"
            // 检查目标路径在允许路径之后是否以分隔符开头
            const nextChar = normalizedTargetPath.charAt(allowedPathLength);
            const targetPathStartsWithSep = nextChar === '\\' || nextChar === '/';

            if (targetPathStartsWithSep) {
              setSyncCachedPermission(cacheKey, true);
              return true;
            }
          }
        }
      }
    } catch (error) {
      continue;
    }
  }
  
  // 缓存拒绝的结果
  setSyncCachedPermission(cacheKey, false);
  return false;
}

/**
 * 检查目标路径是否在允许路径的子路径下
 * 增强版本：防止路径遍历攻击，确保路径安全性
 */
// eslint-disable-next-line no-unused-vars
function _isSubPath(targetPath, allowedPath) {
  try {
    // 解析并规范化路径
    // 注意：对于 Windows 路径，不要使用 toLowerCase()，因为它可能破坏中文字符处理
    const normalizedTarget = pathAdapter.normalizeForCompare(targetPath);
    const normalizedAllowed = pathAdapter.normalizeForCompare(allowedPath);
    
    console.log(`[isSubPath 检查] target="${normalizedTarget}", allowed="${normalizedAllowed}"`);
    
    // 检查路径是否存在遍历攻击
    if (targetPath.includes('..') || targetPath.includes('~') ||
        targetPath.includes('$') || !pathAdapter.isUnderRoot(normalizedTarget)) {
      console.warn(`[安全警告] 检测到可疑路径: ${targetPath}`);
      return false;
    }
    
    // 确保目标路径确实以允许路径开头
    // Windows 路径比较应该不区分大小写，但在比较前不要破坏中文
    const result = normalizedTarget.startsWith(normalizedAllowed) && 
             (normalizedTarget === normalizedAllowed || 
              normalizedTarget.charAt(normalizedAllowed.length) === '\\' || 
              normalizedAllowed === normalizedTarget);
    
    console.log(`[isSubPath 结果] ${result}`);
    return result;
  } catch (error) {
    console.error(`[路径检查错误]`, { targetPath, allowedPath, error: error.message });
    return false;
  }
}

/**
 * 验证路径安全性 - 强化版本
 * 严格的路径验证，防止路径遍历、符号链接攻击等各种路径攻击
 */
function validatePathSecurity(user, targetPath) {
  // 1. 基本参数验证
  if (!targetPath || typeof targetPath !== 'string') {
    throw new Error('路径参数无效');
  }
  
  if (targetPath.length > 1024) {
    throw new Error('路径长度超过限制');
  }
  
  // 2. 检查危险字符和序列（使用明确的字符串检测与简单正则，避免复杂转义）
  // - 路径遍历
  // - Windows 非法字符 <>|?*
  // - 空字节
  // - 连续双斜杠或混合分隔符
  // - 以分隔符结尾或分隔符+~（用户目录引用）
  // - 控制字符
  if (
    targetPath.includes('..') ||
    /[<>|?*]/.test(targetPath) ||
    targetPath.indexOf('\0') !== -1 ||
    targetPath.includes('//') ||
    targetPath.includes('\\/') ||
    targetPath.includes('/\\') ||
    targetPath.endsWith('/') ||
    targetPath.endsWith('\\') ||
    targetPath.includes('/~') ||
    targetPath.includes('\\~') ||
    /[\r\n\t]/.test(targetPath)
  ) {
    throw new Error(`路径包含危险字符: ${targetPath}`);
  }

  // 额外检查：冒号应该只出现在驱动器位置（第二个字符）
  const colonMatch = targetPath.match(/:/g);
  if (colonMatch) {
    if (colonMatch.length > 1) {
      throw new Error(`路径包含多个冒号: ${targetPath}`);
    }
    const colonIndex = targetPath.indexOf(':');
    if (colonIndex !== 1) {
      throw new Error(`冒号位置不正确: ${targetPath}`);
    }
  }
  
  // 3. 规范化为资料盘物理路径并严格验证（不做 toLowerCase，Linux 大小写敏感）
  const normalizedPath = pathAdapter.normalizeForCompare(targetPath);
  const userRoot = pathAdapter.normalizeForCompare(user.rootPath || pathAdapter.PHYSICAL_ROOT);
  
  // 4. 严格检查路径是否在用户根目录内
  if (!normalizedPath.startsWith(userRoot)) {
    throw new Error(`路径超出允许范围: ${targetPath} -> ${normalizedPath}`);
  }
  
  // 5. 防止符号链接攻击
  try {
    const stats = fs.lstatSync(targetPath);
    if (stats.isSymbolicLink()) {
      throw new Error('不允许访问符号链接');
    }
  } catch (error) {
    // 文件不存在等其他错误会在后续处理
    if (error.message.includes('符号链接')) {
      throw error;
    }
  }
  
  // 6. 验证路径必须落在资料盘物理根之内
  if (!pathAdapter.isUnderRoot(normalizedPath)) {
    throw new Error(`路径超出资料盘范围: ${targetPath}`);
  }
  
  // 7. 检查是否为系统敏感目录
  const systemDirectories = [
    '/mnt/usb-archive/windows',
    '/mnt/usb-archive/program files',
    '/mnt/usb-archive/program files (x86)',
    '/mnt/usb-archive/programdata',
    '/mnt/usb-archive/users\\default',
    '/mnt/usb-archive/users\\public',
  ];
  
  for (const sysDir of systemDirectories) {
    if (normalizedPath.startsWith(sysDir)) {
      throw new Error(`禁止访问系统目录: ${targetPath}`);
    }
  }
  
  return true;
}

/**
 * 验证路径安全性
 * 检查路径是否包含危险的字符或模式
 */
// eslint-disable-next-line no-unused-vars
function _isPathSafe(targetPath) {
  if (!targetPath || typeof targetPath !== 'string') {
    return false;
  }
  
  try {
    // 使用强化验证
    validatePathSecurity({ rootPath: pathAdapter.PHYSICAL_ROOT }, targetPath);
    return true;
  } catch (error) {
    console.warn(`[路径安全检查] ${error.message}`);
    return false;
  }
}

/**
 * 获取用户有权限浏览的目录列表（已映射为服务器路径）
 * 确保返回的都是服务器路径，方便搜索功能使用
 */
function getBrowsableDirectories(user) {
  if (!user || !user.permissions) {
    return [];
  }

  // 管理员可以浏览整个资料盘（物理路径，供搜索/遍历直接使用）
  if (user.role === 'admin') {
    return [pathAdapter.PHYSICAL_ROOT];
  }

  // 将用户权限配置中的路径统一映射为服务器路径
  const browsePaths = user.permissions.browse || [];
  const mappedPaths = [];

  for (const browsePath of browsePaths) {
    try {
      let serverPath;

      // 逻辑路径 E:\... 与物理路径统一规范化；客户端标识交给 path-manager
      if (pathAdapter.isLogicalWindows(browsePath) || pathAdapter.isUnderRoot(browsePath)) {
        serverPath = pathAdapter.normalizeForCompare(browsePath);
      } else {
        serverPath = pathAdapter.normalizeForCompare(
          pathManager.mapClientToServer(browsePath, user)
        );
      }

      // 验证服务器路径确实落在资料盘内
      if (serverPath && pathAdapter.isUnderRoot(serverPath)) {
        mappedPaths.push(serverPath);
        console.log(`[getBrowsableDirectories] 映射: ${browsePath} -> ${serverPath}`);
      }
    } catch (error) {
      console.warn(`[getBrowsableDirectories] 路径映射失败: ${browsePath}`, error.message);
    }
  }

  console.log(`[getBrowsableDirectories] 用户 ${user.username} 可浏览目录:`, mappedPaths);
  return mappedPaths;
}

/**
 * 过滤用户无权限的文件/目录
 */
function filterItemsByPermission(user, items, basePath, permission = 'browse') {
  if (!user || user.role === 'admin') {
    return items; // 管理员可以看到所有项目
  }
  
  console.log(`[\u6743限过滤] 开始过滤, 用户: ${user.username}, 权限: ${permission}, 基础路径: ${basePath}, 项目总数: ${items.length}`);
  
  const filtered = items.filter(item => {
    const itemPath = path.join(basePath, item.name);
    const hasAuth = hasPermission(user, permission, itemPath);
    
    if (!hasAuth) {
        console.log(`[\u6743限过滤] 违\u62d2: "${item.name}" (\u4e00\u5168路\u5f84: ${itemPath})`);
    } else {
        console.log(`[\u6743限过滤] \u5141\u8bb8: "${item.name}" (\u5b8c\u6574\u8def\u5f84: ${itemPath})`);
    }
    
    return hasAuth;
  });
  
  console.log(`[\u6743\u9650\u8fc7\u6ee4] \u5b8c\u6210: \u539f\u59cb ${items.length} \u4e2a, \u8fc7\u6ee4\u540e ${filtered.length} \u4e2a`);
  return filtered;
}

/**
 * 添加新用户
 */
function addUser(userData) {
  const users = loadUsers();
  users[userData.username] = userData;
  return saveUsers(users);
}

/**
 * 更新用户权限
 */
function updateUserPermissions(username, permissions) {
  const users = loadUsers();
  if (users[username]) {
    users[username].permissions = permissions;
    return saveUsers(users);
  }
  return false;
}

/**
 * 更新用户基本信息（角色、描述、权限、状态）
 */
function updateUser(username, data) {
  const users = loadUsers();
  if (!users[username]) return false;

  if (data.role) users[username].role = data.role;
  if (typeof data.description !== 'undefined') users[username].description = data.description;
  if (data.permissions) users[username].permissions = data.permissions;
  
  // 更新状态字段
  if (typeof data.status !== 'undefined') users[username].status = data.status;
  if (typeof data.enabled !== 'undefined') users[username].enabled = data.enabled;
  if (typeof data.disabled !== 'undefined') users[username].disabled = data.disabled;
  if (typeof data.locked !== 'undefined') users[username].locked = data.locked;
  if (typeof data.expiresAt !== 'undefined') users[username].expiresAt = data.expiresAt;
  
  // 自动更新状态描述
  if (users[username].disabled === true) {
    users[username].status = 'disabled';
  } else if (users[username].locked === true) {
    users[username].status = 'locked';
  } else if (users[username].expiresAt && new Date(users[username].expiresAt) < new Date()) {
    users[username].status = 'expired';
  } else {
    users[username].status = 'active';
  }
  
  // 更新时间戳
  if (data.updatedAt) {
    users[username].updatedAt = data.updatedAt;
  }

  return saveUsers(users);
}

/**
 * 删除用户
 */
function deleteUser(username) {
  const users = loadUsers();
  if (users[username] && username !== 'admin') {
    delete users[username];
    return saveUsers(users);
  }
  return false;
}

/**
 * 检查用户是否有归档权限
 * @param {Object} user - 用户对象
 * @param {string} sourcePath - 源路径
 * @param {string} targetPath - 目标路径
 * @returns {Object} 包含归档权限检查结果的对象
 */
function hasArchivePermission(user, sourcePath, targetPath = null) {
  if (!user || !user.permissions || !sourcePath) {
    return {
      canArchive: false,
      reason: '参数无效'
    };
  }

  // 管理员拥有所有归档权限
  if (user.role === 'admin') {
    return {
      canArchive: true,
      reason: '管理员权限'
    };
  }

  // 检查源路径是否有归档权限
  const archivePaths = user.permissions.archive || [];
  if (archivePaths.length === 0) {
    return {
      canArchive: false,
      reason: '未配置归档权限'
    };
  }

  // 将客户端路径转换为服务器路径进行权限检查
  let serverSourcePath;
  try {
    serverSourcePath = pathManager.mapClientToServer(sourcePath, user);
  } catch (error) {
    return {
      canArchive: false,
      reason: '源路径映射失败: ' + error.message
    };
  }

  const hasSourcePermission = hasPermission(user, 'archive', serverSourcePath);
  if (!hasSourcePermission) {
    return {
      canArchive: false,
      reason: '对源路径无归档权限'
    };
  }

  // 如果指定了目标路径，检查是否有访问目标路径的权限
  if (targetPath) {
    let serverTargetPath;
    try {
      serverTargetPath = pathManager.mapClientToServer(targetPath, user);
    } catch (error) {
      return {
        canArchive: false,
        reason: '目标路径映射失败: ' + error.message
      };
    }

    const hasTargetPermission = hasPermission(user, 'browse', serverTargetPath);
    if (!hasTargetPermission) {
      return {
        canArchive: false,
        reason: '对目标路径无访问权限'
      };
    }
  }

  return {
    canArchive: true,
    reason: '归档权限检查通过'
  };
}

/**
 * 检查用户是否有批量修改权限（复制和移动）
 * @param {Object} user - 用户对象
 * @param {string} sourcePath - 源路径
 * @param {string} targetPath - 目标路径
 * @param {string} operation - 操作类型：'copy' 或 'move'
 * @returns {Object} 包含权限检查结果的对象
 */
function hasModifyPermission(user, sourcePath, targetPath, operation = 'copy') {
  if (!user || !user.permissions || !sourcePath || !targetPath) {
    return {
      canModify: false,
      reason: '参数无效'
    };
  }

  // 管理员拥有所有修改权限
  if (user.role === 'admin') {
    return {
      canModify: true,
      reason: '管理员权限'
    };
  }

  // 检查是否有modify权限配置
  const modifyPaths = user.permissions.modify || [];
  if (modifyPaths.length === 0) {
    return {
      canModify: false,
      reason: '未配置modify权限'
    };
  }

  // 将客户端路径转换为服务器路径进行权限检查
  let serverSourcePath, serverTargetPath;
  try {
    serverSourcePath = pathManager.mapClientToServer(sourcePath, user);
    serverTargetPath = pathManager.mapClientToServer(targetPath, user);
  } catch (error) {
    return {
      canModify: false,
      reason: '路径映射失败: ' + error.message
    };
  }

  // 检查源路径是否有modify权限
  const hasSourceModifyPermission = hasPermission(user, 'modify', serverSourcePath);
  if (!hasSourceModifyPermission) {
    return {
      canModify: false,
      reason: '对源路径无modify权限'
    };
  }

  // 检查目标路径是否有写入权限（对于复制和移动都需要）
  const hasTargetUploadPermission = hasPermission(user, 'upload', serverTargetPath);
  if (!hasTargetUploadPermission) {
    return {
      canModify: false,
      reason: '对目标路径无写入权限'
    };
  }

  // 对于移动操作，还需要检查源路径是否有删除权限
  if (operation === 'move') {
    const hasSourceDeletePermission = hasPermission(user, 'delete', serverSourcePath);
    if (!hasSourceDeletePermission) {
      return {
        canModify: false,
        reason: '对源路径无删除权限，无法执行移动操作'
      };
    }
  }

  // 对于复制操作，还需要检查源路径是否有读取权限
  if (operation === 'copy') {
    const hasSourceDownloadPermission = hasPermission(user, 'download', serverSourcePath);
    if (!hasSourceDownloadPermission) {
      return {
        canModify: false,
        reason: '对源路径无读取权限，无法执行复制操作'
      };
    }
  }

  return {
    canModify: true,
    reason: 'modify权限检查通过'
  };
}

/**
 * 获取用户的归档目标目录
 * @param {Object} user - 用户对象
 * @returns {string|null} 归档目标目录路径
 */
function getArchiveTarget(user) {
  if (!user || !user.permissions) {
    return null;
  }

  // 获取 archiveTarget 数组
  const archiveTargets = user.permissions.archiveTarget || [];
  
  // 如果有多个归档目标，返回第一个；如果没有，管理员默认返回案件归档目录
  if (archiveTargets.length > 0) {
    return archiveTargets[0];
  }

  // 管理员默认归档到案件归档目录
  if (user.role === 'admin') {
    return '/mnt/usb-archive/案件归档目录';
  }

  return null;
}

module.exports = {
  loadUsers,
  saveUsers,
  getUser,
  checkUserStatus,
  setUserStatus,
  getUserStatusSummary,
  hasPermission,
  strictPermissionCheck,
  validatePathSecurity,
  getBrowsableDirectories,
  filterItemsByPermission,
  addUser,
  updateUserPermissions,
  updateUser,
  deleteUser,
  hasArchivePermission,
  getArchiveTarget,
  hasModifyPermission
};