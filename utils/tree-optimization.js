// 目录树优化方案 - 提升用户体验
// 解决权限指定根目录不符合用户体验的问题

const path = require('path');
const fs = require('fs-extra');
const pathManager = require('./path-manager');
const pathAdapter = require('./path-adapter');

// 获取用户友好的目录名称映射 - 从路径管理器获取
function getUserFriendlyNames() {
  const directoryMappings = pathManager.getAllDirectoryMappings();
  const friendlyNames = {};
  
  for (const [key, info] of Object.entries(directoryMappings)) {
    friendlyNames[key] = {
      displayName: info.displayName,
      description: info.description,
      icon: info.icon,
      color: info.color
    };
  }
  
  return friendlyNames;
}

// 获取用户友好的目录名称映射（保持向后兼容）
const userFriendlyNames = getUserFriendlyNames();

// 动态生成用户友好的根目录列表 - 使用新的路径管理器
function generateUserFriendlyRoots(user, browsableDirectories) {
  // 生成用户友好的根目录
  
  const friendlyRoots = [];
  const directoryMappings = pathManager.getAllDirectoryMappings();
  
  if (user.role === 'admin') {
    // 管理员看到所有预定义目录
    for (const [key, info] of Object.entries(directoryMappings)) {
      const serverPath = info.path;
      if (serverPath && fs.existsSync(serverPath)) {
        friendlyRoots.push({
          id: key,
          name: info.displayName,
          description: info.description,
          path: serverPath,
          clientPath: key,
          icon: info.icon,
          color: info.color,
          type: 'directory',
          isRoot: true,
          accessible: true
        });
      }
    }
  } else {
    // 普通用户只能看到有权限的目录
  browsableDirectories.forEach((originalServerPath, _index) => {
      // 确保serverPath是字符串
      let serverPath = originalServerPath;
      if (typeof originalServerPath === 'object') {
        serverPath = originalServerPath.serverPath || originalServerPath.path;
      }
      
  // 处理原始服务器路径
      
      // 从服务器路径推断客户端路径 - 使用路径管理器
      const clientPath = pathManager.mapServerToClient(serverPath);
  // 映射到的客户端路径
      
      // 获取目录信息
      const directoryInfo = pathManager.getDirectoryInfo(clientPath) || {
        displayName: clientPath,
        description: '用户自定义目录',
        icon: '📁',
        color: '#6c757d'
      };
      
      // 如果没有预定义信息，尝试从路径中提取显示名称
      let displayName = directoryInfo.displayName;
      if (!displayName || displayName === clientPath) {
        const pathParts = serverPath.split('\\');
        const lastPart = pathParts[pathParts.length - 1];
        displayName = lastPart || clientPath;
      }
      
      // 处理根目录信息
      
      // 确保显示名称不包含路径前缀
      if (displayName.includes('/')) {
        const parts = displayName.split('/');
        displayName = parts[parts.length - 1];
      }
      
      // 最终根目录信息已确定
      
      // 只有当客户端路径映射成功时才添加到结果中
      if (clientPath && serverPath) {
        friendlyRoots.push({
          id: clientPath,
          name: displayName,
          description: directoryInfo.description,
          path: serverPath,
          clientPath: clientPath,
          icon: directoryInfo.icon,
          color: directoryInfo.color,
          type: 'directory',
          isRoot: true,
          accessible: true
        });
      } else {
        console.warn('跳过无效的路径映射:', { clientPath, serverPath });
      }
    });
  }
  
  // 返回生成的友好根目录
  return friendlyRoots;
}

// 从key获取服务器路径 - 使用新的路径管理器
function _getServerPathFromKey(key) {
  const directoryInfo = pathManager.getDirectoryInfo(key);
  return directoryInfo ? directoryInfo.path : null;
}

// 从服务器路径推断客户端路径 - 使用新的路径管理器
function _getClientPathFromServerPath(serverPath) {
  return pathManager.mapServerToClient(serverPath);
}

// 从路径获取显示名称（备用实现，保持向后兼容）
function _getDisplayNameFromPath(clientPath) {
  const friendlyInfo = userFriendlyNames[clientPath];
  if (friendlyInfo) {
    return friendlyInfo.displayName;
  }
  const parts = clientPath.split('/');
  const lastPart = parts[parts.length - 1];
  const nameMap = { '昌旭': '昌旭目录', '谨其': '谨其目录' };
  return nameMap[lastPart] || lastPart || '用户目录';
}

// 辅助函数：检查用户权限
function hasPermission(user, permissionType, path) {
  if (!user) return false;
  
  // 管理员有所有权限
  if (user.role === 'admin') return true;
  
  // 检查用户的具体权限
  if (user.permissions && user.permissions[permissionType]) {
    const permissionPaths = user.permissions[permissionType];
    
    // 如果权限列表为空，返回false
    if (!permissionPaths || permissionPaths.length === 0) return false;
    
    // 检查路径是否在权限范围内
    for (const permPath of permissionPaths) {
      if (path.startsWith(permPath)) {
        return true;
      }
    }
  }
  
  return false;
}

// 辅助函数：将服务器路径映射到客户端路径 - 使用新的路径管理器
function mapServerPathToClientPath(serverPath) {
  return pathManager.mapServerToClient(serverPath);
}

// 优化的文件树构建函数
function buildOptimizedFileTree(dirPath, maxDepth, currentDepth = 0, user = null, clientPathPrefix = '', friendlyNames = {}) {
  console.log('构建优化文件树:', { dirPath, maxDepth, currentDepth, clientPathPrefix });
  
  if (currentDepth >= maxDepth) {
    console.log('达到最大深度，返回空数组');
    return [];
  }
  
  try {
    // 安全检查：确保路径在E盘内
    const normalizedPath = pathAdapter.normalizeForCompare(dirPath);
    if (!pathAdapter.isUnderRoot(normalizedPath)) {
      console.log('路径不在资料盘内:', normalizedPath);
      return [];
    }
    
    if (!fs.existsSync(dirPath)) {
      console.log('目录不存在:', dirPath);
      return [];
    }
    
    const stats = fs.statSync(dirPath);
    if (!stats.isDirectory()) {
      console.log('路径不是目录:', dirPath);
      return [];
    }
    
    // 读取目录内容
    let items;
    try {
      items = fs.readdirSync(dirPath, { encoding: 'utf8' });
    } catch (error) {
      console.log('读取目录失败:', error.message);
      return [];
    }
    
    const tree = [];
    
    // 限制显示的项目数量以提高性能
    const limitedItems = items.slice(0, 50);
    console.log('目录中的项目:', limitedItems);
    
    for (const item of limitedItems) {
      const itemPath = path.join(dirPath, item);
      try {
        const itemStats = fs.statSync(itemPath);
        
        // 只处理目录，跳过文件
        if (!itemStats.isDirectory()) {
          continue;
        }
        
        // 检查用户是否有权限浏览此项目
        if (user && !hasPermission(user, 'browse', itemPath)) {
          continue;
        }
        
        // 跳过隐藏目录和系统目录
        if (item.startsWith('.') || item.startsWith('$') || item.startsWith('System Volume Information')) {
          continue;
        }
        
        // 构建客户端路径
        let clientPath;
        if (clientPathPrefix && clientPathPrefix !== dirPath) {
          const cleanPrefix = clientPathPrefix.endsWith('/') ? clientPathPrefix.slice(0, -1) : clientPathPrefix;
          clientPath = `${cleanPrefix}/${item}`;
        } else {
          // 使用路径映射系统
          const mappedPath = mapServerPathToClientPath(itemPath);
          if (mappedPath) {
            clientPath = mappedPath;
          } else {
            const relativePath = path.relative(pathAdapter.PHYSICAL_ROOT, itemPath).replace(/\\/g, '/');
            clientPath = `root/${relativePath}`;
          }
        }
        
        // 获取友好的显示名称 - 使用路径管理器
        const directoryInfo = pathManager.getDirectoryInfo(clientPath);
        const friendlyInfo = directoryInfo || {
          icon: '📁',
          color: '#6c757d',
          displayName: item
        };
        const displayName = friendlyInfo.displayName || item;
        
        console.log('构建优化节点:', { 
          displayName: item, 
          friendlyName: displayName,
          clientPath, 
          itemPath,
          icon: friendlyInfo.icon,
          color: friendlyInfo.color
        });
        
        const node = {
          name: item,
          displayName: displayName,
          path: clientPath,
          serverPath: itemPath,
          type: 'directory',
          icon: friendlyInfo.icon,
          color: friendlyInfo.color,
          isRoot: false
        };
        
        if (currentDepth < maxDepth - 1) {
          node.children = buildOptimizedFileTree(
            itemPath, 
            maxDepth, 
            currentDepth + 1, 
            user, 
            clientPath,
            friendlyNames
          );
        }
        
        tree.push(node);
      } catch (err) {
        console.warn(`构建文件树时跳过: ${itemPath}`, err.message);
        continue;
      }
    }
    
    console.log('返回优化文件树:', tree);
    return tree;
  } catch (error) {
    console.error('构建优化文件树时出错:', error);
    return [];
  }
}

// 获取用户目录摘要信息 - 使用路径管理器
function getUserDirectorySummary(user, browsableDirectories) {
  const summary = {
    totalDirectories: 0,
    accessibleDirectories: 0,
    rootDirectories: [],
    permissions: {
      canUpload: user?.permissions?.upload && user.permissions.upload.length > 0,
      canDownload: user?.permissions?.download && user.permissions.download.length > 0,
      canDelete: user?.permissions?.delete && user.permissions.delete.length > 0,
      canCreateFolder: user?.permissions?.createFolder && user.permissions.createFolder.length > 0
    },
    role: user?.role || 'guest'
  };
  
  browsableDirectories.forEach(dir => {
    summary.totalDirectories++;
    
    // 处理目录路径
    let serverPath = dir;
    if (typeof dir === 'object') {
      serverPath = dir.serverPath || dir.path;
    }
    
    if (fs.existsSync(serverPath)) {
      summary.accessibleDirectories++;
    }
    
    // 获取客户端路径和目录信息
    const clientPath = pathManager.mapServerToClient(serverPath);
    const directoryInfo = pathManager.getDirectoryInfo(clientPath);
    
    // 添加到根目录列表
    summary.rootDirectories.push({
      name: directoryInfo?.displayName || clientPath || serverPath,
      path: clientPath || serverPath,
      icon: directoryInfo?.icon || '📁',
      color: directoryInfo?.color || '#6c757d',
      accessible: fs.existsSync(serverPath)
    });
  });
  
  return summary;
}

// 生成目录树HTML模板
function generateDirectoryTreeHTML(nodes, level = 0, showIcons = true, showColors = true) {
  if (!nodes || nodes.length === 0) {
    return '<div class="text-muted text-center p-3">无可访问的目录</div>';
  }
  
  let html = '<ul class="directory-tree">';
  
  nodes.forEach((node, index) => {
    const hasChildren = node.children && node.children.length > 0;
    const nodeId = `dir-node-${level}-${index}`;
    const isAccessible = node.accessible !== false;
    
    // 节点样式
    const nodeStyle = showColors && node.color ? `style="border-left: 3px solid ${node.color};"` : '';
    const iconHtml = showIcons ? `<span class="directory-icon me-2">${node.icon || '📁'}</span>` : '';
    
    html += `
      <li class="directory-item ${isAccessible ? 'accessible' : 'inaccessible'}" ${nodeStyle}>
        <div class="directory-node d-flex align-items-center p-2 rounded hover-bg" 
             data-path="${node.path || node.clientPath}" 
             data-server-path="${node.serverPath}"
             data-level="${level}">
          ${hasChildren ? 
            `<span class="toggle-icon me-1 cursor-pointer" data-target="${nodeId}">
              <i class="bi bi-chevron-right text-muted"></i>
            </span>` : 
            '<span class="me-1" style="width: 16px; display: inline-block;"></span>'
          }
          ${iconHtml}
          <span class="directory-name">${node.displayName || node.name}</span>
          ${node.isRoot ? '<span class="badge bg-primary ms-2">根目录</span>' : ''}
          ${!isAccessible ? '<span class="badge bg-secondary ms-2">无权限</span>' : ''}
        </div>`;
    
    if (hasChildren) {
      html += `<ul id="${nodeId}" class="sub-directory ms-3" style="display: none;">`;
      html += generateDirectoryTreeHTML(node.children, level + 1, showIcons, showColors);
      html += '</ul>';
    }
    
    html += '</li>';
  });
  
  html += '</ul>';
  return html;
}

// 创建权限概览卡片HTML
function generatePermissionOverviewHTML(userPermissions, directorySummary) {
  const roleColors = {
    'admin': '#dc3545',
    'user': '#0d6efd',
    'guest': '#6c757d'
  };
  
  const roleIcons = {
    'admin': '👑',
    'user': '👤',
    'guest': '👥'
  };
  
  return `
    <div class="permission-overview">
      <div class="d-flex align-items-center mb-3">
        <div class="role-badge me-2" style="background-color: ${roleColors[userPermissions.role]};">
          <span class="role-icon">${roleIcons[userPermissions.role]}</span>
          <span class="role-name">${userPermissions.role === 'admin' ? '管理员' : 
                                     userPermissions.role === 'user' ? '普通用户' : '访客'}</span>
        </div>
      </div>
      
      <div class="directory-access mb-3">
        <h6 class="text-muted">可访问目录</h6>
        <div class="directory-badges">
          ${directorySummary.rootDirectories.map(dir => `
            <div class="directory-badge ${dir.accessible ? 'accessible' : 'inaccessible'}" 
                 title="${dir.name}">
              <span class="badge-icon">${dir.icon}</span>
              <span class="badge-name">${dir.name}</span>
              ${!dir.accessible ? '<i class="bi bi-x-circle text-danger ms-1"></i>' : 
                                 '<i class="bi bi-check-circle text-success ms-1"></i>'}
            </div>
          `).join('')}
        </div>
      </div>
      
      <div class="permission-badges">
        <h6 class="text-muted">操作权限</h6>
        <div class="permission-grid">
          ${directorySummary.permissions.canUpload ? 
            '<div class="permission-item allowed"><i class="bi bi-cloud-upload"></i> 上传</div>' :
            '<div class="permission-item denied"><i class="bi bi-cloud-upload"></i> 上传</div>'
          }
          ${directorySummary.permissions.canDownload ? 
            '<div class="permission-item allowed"><i class="bi bi-download"></i> 下载</div>' :
            '<div class="permission-item denied"><i class="bi bi-download"></i> 下载</div>'
          }
          ${directorySummary.permissions.canDelete ? 
            '<div class="permission-item allowed"><i class="bi bi-trash"></i> 删除</div>' :
            '<div class="permission-item denied"><i class="bi bi-trash"></i> 删除</div>'
          }
          ${directorySummary.permissions.canCreateFolder ? 
            '<div class="permission-item allowed"><i class="bi bi-folder-plus"></i> 新建</div>' :
            '<div class="permission-item denied"><i class="bi bi-folder-plus"></i> 新建</div>'
          }
        </div>
      </div>
    </div>
  `;
}

module.exports = {
  userFriendlyNames,
  generateUserFriendlyRoots,
  buildOptimizedFileTree,
  getUserDirectorySummary,
  generateDirectoryTreeHTML,
  generatePermissionOverviewHTML,
  getServerPathFromKey: _getServerPathFromKey,
  getUserFriendlyNames,
  getClientPathFromServerPath: _getClientPathFromServerPath,
  getDisplayNameFromPath: _getDisplayNameFromPath
};