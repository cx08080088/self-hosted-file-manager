/**
 * 文件统计功能模块
 * 计算并显示目录的统计信息：目录数、文件数、文件总大小
 */

class FileStatsManager {
  constructor() {
    this.statsContainer = null;
    this.currentStats = {
      directoryCount: 0,
      fileCount: 0,
      totalSize: 0
    };
  }

  /**
   * 初始化统计容器
   */
  init() {
    // 在文件列表底部插入统计容器
    const fileListContainer = document.getElementById('fileListContainer');
    if (!fileListContainer) {
      console.warn('[FileStatsManager] 无法找到文件列表容器');
      return;
    }

    // 移除已存在的统计容器（如果有）
    const existingStats = document.getElementById('fileStatsContainer');
    if (existingStats) {
      existingStats.remove();
    }

    // 创建统计容器
    this.statsContainer = document.createElement('div');
    this.statsContainer.id = 'fileStatsContainer';
    this.statsContainer.className = 'file-stats-empty';
    this.statsContainer.textContent = '正在计算统计信息...';

    // 插入到文件列表之后
    const fileList = document.getElementById('fileList');
    if (fileList && fileList.parentElement) {
      // 如果有搜索状态容器，插入到其后
      const cardFooter = document.querySelector('.card-footer');
      if (cardFooter) {
        cardFooter.parentElement.insertBefore(this.statsContainer, cardFooter);
      } else {
        fileList.parentElement.appendChild(this.statsContainer);
      }
    }
  }

  /**
   * 从当前文件列表计算统计信息
   * @param {Array} fileData - 文件列表数据
   */
  calculateStats(fileData) {
    if (!Array.isArray(fileData) || fileData.length === 0) {
      this.currentStats = {
        directoryCount: 0,
        fileCount: 0,
        totalSize: 0
      };
      return;
    }

    let directoryCount = 0;
    let fileCount = 0;
    let totalSize = 0;

    fileData.forEach(item => {
      if (item.type === 'directory') {
        directoryCount++;
      } else if (item.type === 'file') {
        fileCount++;
        totalSize += item.size || 0;
      }
    });

    this.currentStats = {
      directoryCount,
      fileCount,
      totalSize
    };
  }

  /**
   * 格式化文件大小
   * @param {number} bytes - 字节数
   * @returns {string} 格式化后的大小
   */
  formatFileSize(bytes) {
    if (bytes === 0) return '0 B';

    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const k = 1024;
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    if (i === 0) return bytes + ' B';

    return (bytes / Math.pow(k, i)).toFixed(2) + ' ' + units[i];
  }

  /**
   * 更新统计显示
   * @param {Array} fileData - 文件列表数据
   */
  update(fileData) {
    if (!this.statsContainer) {
      this.init();
    }

    // 如果没有文件数据，显示空状态
    if (!Array.isArray(fileData) || fileData.length === 0) {
      this.statsContainer.innerHTML = '';
      this.statsContainer.className = 'file-stats-empty';
      this.statsContainer.textContent = '目录为空';
      return;
    }

    // 计算统计信息
    this.calculateStats(fileData);

    // 生成 HTML
    const html = this.generateStatsHTML();
    this.statsContainer.innerHTML = html;
    this.statsContainer.className = 'file-stats-container';
  }

  /**
   * 生成统计信息的 HTML
   * @returns {string} HTML 字符串
   */
  generateStatsHTML() {
    const { directoryCount, fileCount, totalSize } = this.currentStats;
    const formattedSize = this.formatFileSize(totalSize);

    return `
      <div class="file-stats-group">
        <div class="stat-item">
          <i class="bi bi-folder-fill"></i>
          <span class="stat-item-label">目录:</span>
          <span class="stat-item-value">${directoryCount}</span>
        </div>
        <div class="stat-divider"></div>
        <div class="stat-item">
          <i class="bi bi-file-earmark"></i>
          <span class="stat-item-label">文件:</span>
          <span class="stat-item-value">${fileCount}</span>
        </div>
        <div class="stat-divider"></div>
        <div class="stat-item">
          <i class="bi bi-hdd"></i>
          <span class="stat-item-label">总大小:</span>
          <span class="stat-item-value">${formattedSize}</span>
        </div>
      </div>
    `;
  }

  /**
   * 显示加载状态
   */
  showLoading() {
    if (!this.statsContainer) {
      this.init();
    }
    this.statsContainer.innerHTML = '';
    this.statsContainer.className = 'file-stats-loading';
    this.statsContainer.innerHTML = '<i class="bi bi-hourglass-split"></i> 正在计算统计信息...';
  }

  /**
   * 清空统计显示
   */
  clear() {
    if (this.statsContainer) {
      this.statsContainer.innerHTML = '';
      this.statsContainer.className = 'file-stats-empty';
    }
    this.currentStats = {
      directoryCount: 0,
      fileCount: 0,
      totalSize: 0
    };
  }
}

// 创建全局实例
window.fileStatsManager = new FileStatsManager();

// 等待页面加载完成后初始化
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    window.fileStatsManager.init();
  }, 100);
});
