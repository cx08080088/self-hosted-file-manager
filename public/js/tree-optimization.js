// 前端目录树优化脚本
// 提升用户体验，解决权限指定根目录不符合用户体验的问题

// 用户友好的图标映射
const directoryIcons = {
  '系统根目录': '🖥️',
  '案件归档目录': '📄',
  '公共目录': '🌐',
  '法务工作目录': '👤',
  '律师工作目录': '👤',
  '销售工作目录': '👤',
  '售后工作目录': '👤',
  'default': '📁'
};

// 角色信息映射
const roleInfo = {
  'admin': {
    name: '系统管理员',
    icon: '👑',
    color: '#dc3545',
    description: '拥有完整的系统访问权限'
  },
  'user': {
    name: '普通用户',
    icon: '👤',
    color: '#0d6efd',
    description: '具有受限的文件访问权限'
  },
  'guest': {
    name: '访客',
    icon: '👥',
    color: '#6c757d',
    description: '仅具有只读权限'
  }
};

// 优化的权限显示函数
function displayOptimizedPermissions(permissions) {
  console.log('显示优化权限信息:', permissions);
  
  const permissionInfo = document.getElementById('permissionInfo');
  if (!permissionInfo) return;
  
  const role = roleInfo[permissions.role] || roleInfo['guest'];
  
  // 创建权限概览HTML
  let html = `
    <div class="permission-overview-optimized">
      <!-- 角色信息 -->
      <div class="role-card mb-3 p-3 rounded-3" style="background: linear-gradient(135deg, ${role.color}15 0%, ${role.color}05 100%); border: 1px solid ${role.color}30;">
        <div class="d-flex align-items-center mb-2">
          <span class="role-icon me-2" style="font-size: 1.5rem;">${role.icon}</span>
          <div>
            <div class="role-name fw-bold" style="color: ${role.color};">${role.name}</div>
            <div class="role-description small text-muted">${role.description}</div>
          </div>
        </div>
      </div>
      
      <!-- 可访问目录 -->
      <div class="accessible-dirs mb-3">
        <h6 class="text-muted mb-2">
          <i class="bi bi-folder-open me-1"></i>可访问目录
        </h6>
        <div class="directory-cards">
  `;
  
  if (permissions.directorySummary && permissions.directorySummary.rootDirectories) {
    permissions.directorySummary.rootDirectories.forEach(dir => {
      const icon = directoryIcons[dir.name] || directoryIcons['default'];
      const statusClass = dir.accessible ? 'accessible' : 'inaccessible';
      const statusIcon = dir.accessible ? '✅' : '❌';
      
      html += `
        <div class="directory-card ${statusClass} p-2 mb-2 rounded-2 border">
          <div class="d-flex align-items-center">
            <span class="directory-icon me-2">${icon}</span>
            <div class="flex-grow-1">
              <div class="directory-name fw-medium">${dir.name}</div>
              <small class="text-muted">${dir.path}</small>
            </div>
            <span class="status-icon">${statusIcon}</span>
          </div>
        </div>
      `;
    });
  } else {
    html += '<div class="text-muted text-center p-3">无权限访问任何目录</div>';
  }
  
  html += `
        </div>
      </div>
      
      <!-- 操作权限 -->
      <div class="operation-permissions">
        <h6 class="text-muted mb-2">
          <i class="bi bi-key me-1"></i>操作权限
        </h6>
        <div class="permission-grid row g-2">
  `;
  
  const permissionItems = [
    { key: 'canUpload', icon: '📤', label: '上传文件' },
    { key: 'canDownload', icon: '📥', label: '下载文件' },
    { key: 'canDelete', icon: '🗑️', label: '删除文件' },
    { key: 'canCreateFolder', icon: '📁', label: '新建文件夹' }
  ];
  
  permissionItems.forEach(perm => {
    const isAllowed = permissions[perm.key];
    const statusClass = isAllowed ? 'allowed' : 'denied';
    const statusIcon = isAllowed ? '✓' : '✗';
    
    html += `
      <div class="col-6">
        <div class="permission-item ${statusClass} p-2 rounded-2 border text-center">
          <div class="permission-icon mb-1">${perm.icon}</div>
          <div class="permission-label small">${perm.label}</div>
          <div class="permission-status">${statusIcon}</div>
        </div>
      </div>
    `;
  });
  
  html += `
        </div>
      </div>
    </div>
    
    <!-- 添加CSS样式 -->
    <style>
      .permission-overview-optimized .role-card {
        transition: all 0.3s ease;
      }
      .permission-overview-optimized .role-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 12px rgba(0,0,0,0.1);
      }
      .permission-overview-optimized .directory-card {
        transition: all 0.2s ease;
        cursor: pointer;
      }
      .permission-overview-optimized .directory-card:hover {
        transform: translateX(2px);
        box-shadow: 0 2px 8px rgba(0,0,0,0.1);
      }
      .permission-overview-optimized .directory-card.accessible {
        background: linear-gradient(135deg, #d1e7dd 0%, #f8f9fa 100%);
        border-color: #198754 !important;
      }
      .permission-overview-optimized .directory-card.inaccessible {
        background: linear-gradient(135deg, #f8d7da 0%, #f8f9fa 100%);
        border-color: #dc3545 !important;
        opacity: 0.7;
      }
      .permission-overview-optimized .permission-item {
        transition: all 0.2s ease;
        min-height: 80px;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
      }
      .permission-overview-optimized .permission-item.allowed {
        background: linear-gradient(135deg, #d1e7dd 0%, #f8f9fa 100%);
        border-color: #198754 !important;
      }
      .permission-overview-optimized .permission-item.denied {
        background: linear-gradient(135deg, #f8d7da 0%, #f8f9fa 100%);
        border-color: #dc3545 !important;
        opacity: 0.6;
      }
      .permission-overview-optimized .permission-icon {
        font-size: 1.2rem;
      }
      .permission-overview-optimized .permission-status {
        font-weight: bold;
        margin-top: 4px;
      }
      .permission-overview-optimized .directory-icon {
        font-size: 1.1rem;
      }
    </style>
  `;
  
  permissionInfo.innerHTML = html;
  
  // 添加点击事件：点击目录卡片可以快速导航
  const directoryCards = permissionInfo.querySelectorAll('.directory-card.accessible');
  directoryCards.forEach(card => {
    card.addEventListener('click', function() {
      const path = this.querySelector('.text-muted').textContent;
      console.log('点击目录卡片:', path);
      
      // 触发路径导航
      if (window.openDirectory && typeof openDirectory === 'function') {
        openDirectory(path);
      }
    });
  });
}

// 优化的目录树渲染函数
function renderOptimizedTree(nodes, container) {
  if (!nodes || nodes.length === 0) {
    container.innerHTML = `
      <div class="empty-tree text-center p-4">
        <i class="bi bi-folder-x" style="font-size: 3rem; color: #6c757d;"></i>
        <div class="mt-2 text-muted">无可访问的目录</div>
      </div>
    `;
    return;
  }
  
  let html = '<div class="optimized-tree">';
  
  nodes.forEach((node, index) => {
    const hasChildren = node.children && node.children.length > 0;
    const nodeId = `tree-node-${index}`;
    
    // 根节点特殊样式
    const nodeClass = node.isRoot ? 'root-node' : 'sub-node';
    const rootBadge = node.isRoot ? '<span class="root-badge">根目录</span>' : '';
    
    html += `
      <div class="tree-node-wrapper ${nodeClass}" data-path="${node.path}" data-level="0">
        <div class="tree-node d-flex align-items-center p-2 rounded-2 mb-1 border">
          ${hasChildren ? 
            `<span class="toggle-icon me-2 cursor-pointer" data-target="${nodeId}">
              <i class="bi bi-chevron-right text-muted"></i>
            </span>` : 
            '<span class="me-2" style="width: 16px; display: inline-block;"></span>'
          }
          <span class="node-icon me-2">${node.icon || '📁'}</span>
          <span class="node-name flex-grow-1">${node.displayName || node.name}</span>
          ${rootBadge}
        </div>`;
    
    if (hasChildren) {
      html += `<div id="${nodeId}" class="sub-tree ms-4" style="display: none;">`;
      node.children.forEach((child, childIndex) => {
        const childHasChildren = child.children && child.children.length > 0;
        const childNodeId = `${nodeId}-child-${childIndex}`;
        
        html += `
          <div class="tree-node-wrapper sub-node" data-path="${child.path}" data-level="1">
            <div class="tree-node d-flex align-items-center p-2 rounded-2 mb-1 border">
              ${childHasChildren ? 
                `<span class="toggle-icon me-2 cursor-pointer" data-target="${childNodeId}">
                  <i class="bi bi-chevron-right text-muted"></i>
                </span>` : 
                '<span class="me-2" style="width: 16px; display: inline-block;"></span>'
              }
              <span class="node-icon me-2">${child.icon || '📁'}</span>
              <span class="node-name flex-grow-1">${child.displayName || child.name}</span>
            </div>`;
        
        if (childHasChildren) {
          html += `<div id="${childNodeId}" class="sub-tree ms-4" style="display: none;">`;
          // 递归渲染子节点（这里简化处理，实际可以递归）
          html += '</div>';
        }
        
        html += '</div>';
      });
      html += '</div>';
    }
    
    html += '</div>';
  });
  
  html += '</div>';
  
  // 添加样式
  html += `
    <style>
      .optimized-tree .tree-node-wrapper {
        transition: all 0.2s ease;
      }
      .optimized-tree .tree-node-wrapper:hover .tree-node {
        background: linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%);
        transform: translateX(2px);
      }
      .optimized-tree .tree-node-wrapper.root-node .tree-node {
        background: linear-gradient(135deg, #0d6efd10 0%, #0d6efd05 100%);
        border-color: #0d6efd30;
        font-weight: 600;
      }
      .optimized-tree .tree-node-wrapper.active-node .tree-node {
        background: linear-gradient(135deg, #0d6efd 0%, #0b5ed7 100%);
        color: white;
        border-color: #0d6efd;
      }
      .optimized-tree .root-badge {
        background: #0d6efd;
        color: white;
        padding: 2px 6px;
        border-radius: 12px;
        font-size: 0.7rem;
        font-weight: 600;
      }
      .optimized-tree .toggle-icon {
        transition: transform 0.3s ease;
      }
      .optimized-tree .toggle-icon.expanded i {
        transform: rotate(90deg);
      }
      .empty-tree {
        color: #6c757d;
      }
    </style>
  `;
  
  container.innerHTML = html;
  
  // 绑定事件
  bindOptimizedTreeEvents(container);
}

// 绑定优化目录树事件
function bindOptimizedTreeEvents(container) {
  // 展开/收拢事件
  const toggleIcons = container.querySelectorAll('.toggle-icon');
  toggleIcons.forEach(toggle => {
    toggle.addEventListener('click', function(e) {
      e.stopPropagation();
      const targetId = this.getAttribute('data-target');
      const targetSubtree = document.getElementById(targetId);
      const icon = this.querySelector('i');
      
      if (targetSubtree) {
        if (targetSubtree.style.display === 'none') {
          targetSubtree.style.display = 'block';
          icon.className = 'bi bi-chevron-down text-muted';
          this.classList.add('expanded');
        } else {
          targetSubtree.style.display = 'none';
          icon.className = 'bi bi-chevron-right text-muted';
          this.classList.remove('expanded');
        }
      }
    });
  });
  
  // 节点点击事件
  const treeNodes = container.querySelectorAll('.tree-node');
  treeNodes.forEach(node => {
    node.addEventListener('click', function(e) {
      e.stopPropagation();
      
      // 移除所有活动状态
      container.querySelectorAll('.tree-node-wrapper').forEach(n => n.classList.remove('active-node'));
      
      // 添加当前活动状态
      const wrapper = this.closest('.tree-node-wrapper');
      wrapper.classList.add('active-node');
      
      // 获取路径
      const path = wrapper.getAttribute('data-path');
      console.log('点击目录树节点:', path);
      
      // 触发路径导航
      if (window.navigateToPath && typeof navigateToPath === 'function') {
        navigateToPath(path, true);
      }
    });
    
    // 双击事件 - 展开并导航
    node.addEventListener('dblclick', function(e) {
      e.stopPropagation();
      
      const wrapper = this.closest('.tree-node-wrapper');
      const path = wrapper.getAttribute('data-path');
      console.log('双击目录树节点:', path);
      
      // 展开节点
      const toggleIcon = wrapper.querySelector('.toggle-icon');
      if (toggleIcon) {
        toggleIcon.click();
      }
      
      // 导航到路径
      if (window.navigateToPath && typeof navigateToPath === 'function') {
        navigateToPath(path, true);
      }
    });
  });
}

// 优化的初始路径设置
function setOptimizedInitialPath(permissions) {
  console.log('设置优化初始路径:', permissions);
  
  if (!permissions) return;
  
  // 检查是否为管理员
  if (permissions.role === 'admin') {
    // 管理员默认显示系统根目录
    return {
      path: 'root',
      displayName: '系统根目录',
      description: '完整的文件系统访问权限'
    };
  }
  
  // 普通用户选择第一个可访问的目录
  if (permissions.directorySummary && permissions.directorySummary.rootDirectories.length > 0) {
    const firstDir = permissions.directorySummary.rootDirectories[0];
    return {
      path: firstDir.path,
      displayName: firstDir.name,
      description: firstDir.accessible ? '可以访问此目录' : '无权访问此目录'
    };
  }
  
  // 默认返回根目录
  return {
    path: 'root',
    displayName: '根目录',
    description: '默认根目录'
  };
}

// 导出函数
window.TreeOptimization = {
  displayOptimizedPermissions,
  renderOptimizedTree,
  setOptimizedInitialPath,
  directoryIcons,
  roleInfo
};