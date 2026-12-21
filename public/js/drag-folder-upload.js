/**
 * 拖拽文件夹上传管理器
 * 支持批量拖拽文件夹上传，保持目录结构
 */
class DragFolderUploadManager {
  constructor(dropZoneId, fileInputId, selectedFilesListId) {
    this.dropZone = document.getElementById(dropZoneId);
    this.fileInput = document.getElementById(fileInputId);
    this.selectedFilesList = document.getElementById(selectedFilesListId);
    
    this.files = [];
    this.folders = [];
    this.isProcessing = false;
    
    this.init();
  }
  
  init() {
    this.setupEventListeners();
  }
  
  setupEventListeners() {
    // 拖拽事件监听
    this.dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.handleDragOver(e);
    });
    
    this.dropZone.addEventListener('dragleave', (e) => {
      e.preventDefault();
      this.handleDragLeave(e);
    });
    
    this.dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      this.handleDrop(e);
    });
    
    // 文件输入变化事件 - 同时处理fileInput和folderInput
    const fileInput = document.getElementById('fileInput');
    const folderInput = document.getElementById('folderInput');
    
    if (fileInput) {
      fileInput.addEventListener('change', (e) => {
        this.handleFileInputChange(e);
      });
    }
    
    if (folderInput) {
      folderInput.addEventListener('change', (e) => {
        this.handleFileInputChange(e);
      });
    }
    
    // 点击选择文件
    this.dropZone.addEventListener('click', (e) => {
      if (e.target.tagName !== 'LABEL' && e.target.tagName !== 'INPUT') {
        // 点击区域但不是标签或输入，则不触发
        return;
      }
    });
  }
  
  handleDragOver(e) {
    e.preventDefault();
    const items = e.dataTransfer.items;
    const hasFolders = this.hasFolders(items);
    
    if (hasFolders) {
      this.dropZone.classList.add('drag-folder');
      this.dropZone.classList.remove('drag-over');
    } else {
      this.dropZone.classList.add('drag-over');
      this.dropZone.classList.remove('drag-folder');
    }
  }
  
  handleDragLeave(e) {
    this.dropZone.classList.remove('drag-over', 'drag-folder');
  }
  
  handleDrop(e) {
    e.preventDefault();
    this.dropZone.classList.remove('drag-over', 'drag-folder');
    
    const items = e.dataTransfer.items;
    const files = [];
    const folders = [];
    
    // 处理混合的文件和文件夹
    this.processMixedItems(items, files, folders)
      .then(() => {
        // 合并普通文件和新处理的文件
        this.files = [...this.files, ...files];
        // 合并文件夹
        this.folders = [...this.folders, ...folders];
        this.updateSelectedFilesList();
      })
      .catch(error => {
        console.error('处理文件/文件夹时出错:', error);
        this.showNotification('处理文件/文件夹时出错: ' + error.message, 'error');
      });
  }
  
  hasFolders(items) {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file' && item.webkitGetAsEntry) {
        const entry = item.webkitGetAsEntry();
        if (entry && entry.isDirectory) {
          return true;
        }
      }
    }
    return false;
  }
  
  async processMixedItems(items, files, folders) {
    this.showProcessingIndicator('正在处理文件和文件夹...');
    
    // 分离文件和文件夹
    const fileItems = [];
    const folderItems = [];
    
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file') {
        const entry = item.webkitGetAsEntry();
        if (entry) {
          if (entry.isDirectory) {
            folderItems.push(entry);
          } else {
            fileItems.push(item);
          }
        }
      }
    }
    
    // 处理普通文件
    for (const item of fileItems) {
      const file = item.getAsFile();
      if (file) {
        files.push(file);
      }
    }
    
    // 处理文件夹
    for (const folderEntry of folderItems) {
      const folderStructure = await this.processDirectoryEntry(folderEntry, folderEntry.name);
      folders.push(folderStructure);
    }
    
    this.hideProcessingIndicator();
  }
  
  processFiles(fileList, files) {
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      files.push(file);
    }
  }
  
  async processDirectoryEntry(entry, path) {
    const folderStructure = {
      name: entry.name,
      path: path,
      isDirectory: true,
      children: []
    };
    
    const reader = entry.createReader();
    const entries = await this.readDirectory(reader);
    
    for (const childEntry of entries) {
      if (childEntry.isDirectory) {
        // 递归处理子目录
        const childFolder = await this.processDirectoryEntry(childEntry, `${path}/${childEntry.name}`);
        folderStructure.children.push(childFolder);
      } else {
        // 处理文件
        const file = await this.getFileFromEntry(childEntry);
        if (file) {
          folderStructure.children.push({
            name: childEntry.name,
            path: `${path}/${childEntry.name}`,
            isDirectory: false,
            file: file
          });
        }
      }
    }
    
    return folderStructure;
  }
  
  readDirectory(reader) {
    return new Promise((resolve, reject) => {
      const entries = [];
      const readEntries = () => {
        reader.readEntries((results) => {
          if (results.length === 0) {
            resolve(entries);
          } else {
            entries.push(...results);
            readEntries();
          }
        }, reject);
      };
      readEntries();
    });
  }
  
  getFileFromEntry(entry) {
    return new Promise((resolve) => {
      entry.file(resolve);
    });
  }
  
  handleFileInputChange(e) {
    // 处理来自不同输入源的文件
    const inputId = e.target.id;
    const files = Array.from(e.target.files);
    
    // 如果是文件夹输入，直接处理文件夹结构
    if (inputId === 'folderInput') {
      // 通过webkitRelativePath处理文件夹
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        // webkitRelativePath 包含了完整的相对路径
        if (!file.webkitRelativePath) {
          file.webkitRelativePath = file.name;
        }
      }
    }
    
    // 添加文件到列表
    this.files = [...this.files, ...files];
    this.updateSelectedFilesList();
    
    // 清空输入，以便用户可以重新选择相同的文件
    e.target.value = '';
  }
  
  updateSelectedFilesList() {
    if (!this.selectedFilesList) return;
    
    // 清空列表
    this.selectedFilesList.innerHTML = '';
    
    // 显示文件夹
    this.folders.forEach(folder => {
      this.selectedFilesList.appendChild(this.createFolderPreview(folder));
    });
    
    // 显示文件
    this.files.forEach(file => {
      this.selectedFilesList.appendChild(this.createFilePreview(file));
    });
    
    // 显示或隐藏列表
    if (this.folders.length > 0 || this.files.length > 0) {
      this.selectedFilesList.classList.remove('d-none');
      this.updateUploadStats();
    } else {
      this.selectedFilesList.classList.add('d-none');
    }
  }
  
  createFolderPreview(folder) {
    const folderItem = document.createElement('div');
    folderItem.className = 'folder-preview-item';
    folderItem.innerHTML = `
      <i class="bi bi-folder folder-icon"></i>
      <div class="folder-info">
        <div class="folder-name fw-bold">${folder.name}</div>
        <div class="folder-structure">
          ${this.renderFolderStructure(folder.children, 0)}
        </div>
      </div>
      <span class="file-count">${this.countFilesInFolder(folder.children)} 个文件</span>
    `;
    
    return folderItem;
  }
  
  renderFolderStructure(children, depth) {
    let html = '';
    const maxDepthToShow = 2; // 只显示前两层结构
    
    children.forEach(child => {
      if (depth > maxDepthToShow) return;
      
      if (child.isDirectory) {
        html += `
          <div class="folder-item">
            <i class="bi bi-folder text-warning"></i> ${child.name}
            ${depth < maxDepthToShow ? this.renderFolderStructure(child.children, depth + 1) : ''}
          </div>
        `;
      } else {
        html += `<div class="file-item">${child.name}</div>`;
      }
    });
    
    return html;
  }
  
  countFilesInFolder(children) {
    let count = 0;
    children.forEach(child => {
      if (child.isDirectory) {
        count += this.countFilesInFolder(child.children);
      } else {
        count++;
      }
    });
    return count;
  }
  
  createFilePreview(file) {
    const fileItem = document.createElement('div');
    fileItem.className = 'list-group-item d-flex justify-content-between align-items-center';
    fileItem.innerHTML = `
      <div class="d-flex align-items-center">
        <i class="bi bi-file-earmark me-2 text-muted"></i>
        <div>
          <div class="fw-medium">${file.name}</div>
          <small class="text-muted">${this.formatFileSize(file.size)}</small>
        </div>
      </div>
      <button type="button" class="btn btn-sm btn-outline-danger remove-file" data-file-name="${file.name}">
        <i class="bi bi-x"></i>
      </button>
    `;
    
    // 添加移除事件
    const removeBtn = fileItem.querySelector('.remove-file');
    removeBtn.addEventListener('click', () => {
      this.removeFile(file.name);
    });
    
    return fileItem;
  }
  
  removeFile(fileName) {
    this.files = this.files.filter(file => file.name !== fileName);
    this.updateSelectedFilesList();
  }
  
  updateUploadStats() {
    const totalFiles = this.files.length + this.countAllFilesInFolders(this.folders);
    const totalSize = this.calculateTotalSize();
    
    const statsElement = document.getElementById('uploadStats');
    if (statsElement) {
      statsElement.textContent = `${totalFiles} 个文件, ${this.formatFileSize(totalSize)}`;
    }
  }
  
  countAllFilesInFolders(folders) {
    let count = 0;
    folders.forEach(folder => {
      count += this.countFilesInFolder(folder.children);
    });
    return count;
  }
  
  calculateTotalSize() {
    let totalSize = 0;
    
    // 计算普通文件大小
    this.files.forEach(file => {
      totalSize += file.size;
    });
    
    // 计算文件夹内文件大小
    this.folders.forEach(folder => {
      totalSize += this.calculateFolderSize(folder.children);
    });
    
    return totalSize;
  }
  
  calculateFolderSize(children) {
    let size = 0;
    children.forEach(child => {
      if (child.isDirectory) {
        size += this.calculateFolderSize(child.children);
      } else {
        size += child.file.size;
      }
    });
    return size;
  }
  
  formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
  
  getFilesForUpload() {
    const allFiles = [];
    
    // 添加普通文件
    this.files.forEach(file => {
      allFiles.push({
        file: file,
        relativePath: null
      });
    });
    
    // 递归获取文件夹中的所有文件
    this.folders.forEach(folder => {
      this.extractFilesFromFolder(folder, allFiles, folder.name);
    });
    
    // 返回一个特殊的数据结构，包含文件和相对路径信息
    return {
      files: allFiles.map(item => item.file),
      relativePaths: allFiles.map(item => item.relativePath)
    };
  }
  
  extractFilesFromFolder(folder, files, basePath) {
    folder.children.forEach(child => {
      if (child.isDirectory) {
        // 递归处理子文件夹
        this.extractFilesFromFolder(child, files, `${basePath}/${child.name}`);
      } else {
        // 添加文件到列表，并保留路径信息
        // 由于webkitRelativePath是只读属性，我们使用自定义属性来存储路径
        files.push({
          file: child.file,
          name: child.name,
          relativePath: `${basePath}/${child.name}`
        });
      }
    });
  }
  
  clearAll() {
    this.files = [];
    this.folders = [];
    this.updateSelectedFilesList();
  }
  
  showProcessingIndicator(message) {
    let indicator = document.querySelector('.drag-status-indicator');
    if (!indicator) {
      indicator = document.createElement('div');
      indicator.className = 'drag-status-indicator';
      document.body.appendChild(indicator);
    }
    indicator.textContent = message;
    indicator.classList.add('show');
  }
  
  hideProcessingIndicator() {
    const indicator = document.querySelector('.drag-status-indicator');
    if (indicator) {
      indicator.classList.remove('show');
    }
  }
  
  showNotification(message, type = 'info') {
    // 创建通知元素
    const notification = document.createElement('div');
    notification.className = `alert alert-${type === 'error' ? 'danger' : 'info'} alert-dismissible fade show position-fixed`;
    notification.style.cssText = 'top: 20px; right: 20px; z-index: 9999; min-width: 300px;';
    notification.innerHTML = `
      ${message}
      <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
    `;
    
    document.body.appendChild(notification);
    
    // 自动移除通知
    setTimeout(() => {
      if (notification.parentNode) {
        notification.parentNode.removeChild(notification);
      }
    }, 5000);
  }
}

// 初始化拖拽上传管理器
document.addEventListener('DOMContentLoaded', function() {
  const dragFolderUploadManager = new DragFolderUploadManager(
    'uploadDropZone',
    'fileInput',
    'selectedFilesList'
  );
  
  // 将管理器实例存储在全局变量中，以便其他脚本可以访问
  window.dragFolderUploadManager = dragFolderUploadManager;
  
  // 上传按钮的事件监听器由files.js处理，此处不重复添加
  // 保持拖拽上传管理器的实例化即可
  //console.log('DragFolderUploadManager 已初始化');
});