/**
 * 上传模态框粘贴功能模块
 * 支持在上传模态框中粘贴文件、文本和图片
 */

class UploadPasteManager {
  constructor() {
    this.pastedFiles = new DataTransfer();
    this.pastedImages = [];
    this.pastedText = '';
    this.initialized = false;
  }

  /**
   * 初始化粘贴功能
   */
  init() {
    if (this.initialized) return;

    this.setupModalPasteListener();
    this.setupClipboardListener();
    this.initialized = true;

    //console.log('[UploadPasteManager] 粘贴功能已初始化');
  }

  /**
   * 为模态框设置粘贴监听
   */
  setupModalPasteListener() {
    const uploadModal = document.getElementById('uploadModal');
    if (!uploadModal) return;

    uploadModal.addEventListener('paste', (e) => {
      e.preventDefault();
      this.handlePaste(e.clipboardData || window.clipboardData);
    });

    // 为文件输入框也添加粘贴监听
    const fileInput = document.getElementById('fileInput');
    if (fileInput) {
      // 注意：input[type="file"]不支持paste事件，但可以通过document监听
      const uploadDropZone = document.getElementById('uploadDropZone');
      if (uploadDropZone) {
        uploadDropZone.addEventListener('paste', (e) => {
          e.preventDefault();
          this.handlePaste(e.clipboardData || window.clipboardData);
        });
      }
    }
  }

  /**
   * 为document设置全局粘贴监听（仅在上传模态框打开时生效）
   */
  setupClipboardListener() {
    document.addEventListener('paste', (e) => {
      const uploadModal = document.getElementById('uploadModal');
      if (!uploadModal || !uploadModal.classList.contains('show')) {
        return;
      }

      // 检查焦点是否在模态框内
      const modalBody = uploadModal.querySelector('.modal-body');
      if (modalBody && !modalBody.contains(document.activeElement)) {
        return;
      }

      e.preventDefault();
      this.handlePaste(e.clipboardData || window.clipboardData);
    });
  }

  /**
   * 处理粘贴事件
   * @param {ClipboardData} clipboardData
   */
  handlePaste(clipboardData) {
    if (!clipboardData) return;

    console.log('[UploadPasteManager] 检测到粘贴事件');

    // 处理文件
    const files = clipboardData.files;
    if (files && files.length > 0) {
      this.handlePastedFiles(files);
      return;
    }

    // 处理文本（文件路径）
    const text = clipboardData.getData('text/plain');
    if (text) {
      this.handlePastedText(text);
      return;
    }

    // 处理HTML（用于复制的图片）
    const html = clipboardData.getData('text/html');
    if (html) {
      this.handlePastedHTML(html);
    }
  }

  /**
   * 处理粘贴的文件
   * @param {FileList} files
   */
  handlePastedFiles(files) {
    console.log(`[UploadPasteManager] 检测到 ${files.length} 个粘贴文件`);

    const fileInput = document.getElementById('fileInput');
    if (!fileInput) return;

    // 将粘贴的文件添加到DataTransfer
    for (const file of files) {
      this.pastedFiles.items.add(file);
    }

    // 更新fileInput的files
    fileInput.files = this.pastedFiles.items;

    // 更新预览
    if (typeof updateSelectedFilesPreview === 'function') {
      updateSelectedFilesPreview(fileInput.files);
    }

    this.showPastePreview();
    showToast(`已粘贴 ${files.length} 个文件`, 'success');
  }

  /**
   * 处理粘贴的文本
   * @param {string} text
   */
  handlePastedText(text) {
    if (!text.trim()) return;

    console.log(`[UploadPasteManager] 检测到粘贴文本 (${text.length} 字符)`);

    // 检测是否是文件路径
    const lines = text.trim().split('\n');
    const filePaths = lines.filter(line => {
      const trimmed = line.trim();
      // 判概是否看起一个有效的文件路径
      return trimmed && (
        trimmed.includes('/') || 
        trimmed.includes('\\') || 
        trimmed.includes(':') // Windows路径特征
      );
    });

    if (filePaths.length > 0) {
      // 是文件路径
      this.handlePastedFilePaths(filePaths);
    } else {
      // 是纳殎文本
      this.pastedText = text;
      this.showPastePreview();
      showToast('已检测到粘贴的文本', 'info');
    }
  }

  /**
   * 处理粘贴的HTML（包含图片）
   * @param {string} html
   */
  handlePastedHTML(html) {
    console.log('[UploadPasteManager] 检测到粘贴的HTML');

    // 简单的HTML解析，提取img标签
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const images = doc.querySelectorAll('img');

    if (images.length > 0) {
      images.forEach((img, idx) => {
        const src = img.src;
        if (src && src.startsWith('data:')) {
          this.addPastedImage(src, `pasted-image-${idx + 1}`);
        }
      });
    }

    if (this.pastedImages.length > 0) {
      this.showPastePreview();
      showToast(`已粘贴 ${this.pastedImages.length} 张图片`, 'success');
    }
  }

  /**
   * 添加粘贴的图片
   * @param {string} dataUrl 图片的Base64 URL
   * @param {string} name 图片名称
   */
  addPastedImage(dataUrl, name) {
    this.pastedImages.push({
      dataUrl,
      name,
      timestamp: Date.now()
    });
  }

  /**
   * 处理粘贴的文件路径
   * @param {Array<string>} filePaths 文件路径数组
   */
  handlePastedFilePaths(filePaths) {
    console.log(`[UploadPasteManager] 检测到 ${filePaths.length} 个文件路径`);

    // 显示文件路径信息
    this.pastedText = filePaths.join('\n');
    this.showPastePreview();
    
    // 罢示用户
    const message = `检测到 ${filePaths.length} 个文件路径。打开文件对话框进行选择`;
    showToast(message, 'info');
    
    // 打开文件选择对话框
    this.triggerFileSelection();
  }

  /**
   * 触发文件选择对话框
   */
  triggerFileSelection() {
    const fileInput = document.getElementById('fileInput');
    if (fileInput) {
      // 清空之前的选择，使用户可以重新选择相同的文件
      fileInput.value = '';
      fileInput.click();
    }
  }

  /**
   * 显示粘贴预览容器
   */
  showPastePreview() {
    let previewContainer = document.getElementById('pastePreviewContainer');

    if (!previewContainer) {
      // 创建预览容器
      const uploadDropZone = document.getElementById('uploadDropZone');
      if (!uploadDropZone) return;

      previewContainer = document.createElement('div');
      previewContainer.id = 'pastePreviewContainer';
      previewContainer.className = 'paste-preview-container show';
      uploadDropZone.parentElement.insertBefore(previewContainer, uploadDropZone.nextElementSibling);
    }

    previewContainer.classList.add('show');
    this.updatePastePreviewContent(previewContainer);
  }

  /**
   * 更新粘贴预览内容
   * @param {HTMLElement} container
   */
  updatePastePreviewContent(container) {
    let html = `
      <div class="paste-preview-header">
        <div class="paste-preview-title">
          <i class="bi bi-clipboard"></i>
          粘贴内容预览
        </div>
        <button class="paste-preview-clear" onclick="window.uploadPasteManager.clearPastedContent()">
          <i class="bi bi-x-circle"></i>
        </button>
      </div>
    `;

    // 统计信息
    const fileInput = document.getElementById('fileInput');
    const fileCount = fileInput && fileInput.files ? fileInput.files.length : 0;
    const hasText = this.pastedText.trim().length > 0;
    const imageCount = this.pastedImages.length;

    if (fileCount > 0 || hasText || imageCount > 0) {
      html += '<div class="paste-stats">';
      if (fileCount > 0) {
        html += `<div class="paste-stats-item"><i class="bi bi-file"></i><span>文件: <span class="paste-stats-value">${fileCount}</span></span></div>`;
      }
      if (hasText) {
        const textLength = this.pastedText.length;
        html += `<div class="paste-stats-item"><i class="bi bi-type"></i><span>文本: <span class="paste-stats-value">${textLength}</span>字</span></div>`;
      }
      if (imageCount > 0) {
        html += `<div class="paste-stats-item"><i class="bi bi-image"></i><span>图片: <span class="paste-stats-value">${imageCount}</span></span></div>`;
      }
      html += '</div>';
    }

    // 粘贴的文本
    if (hasText) {
      // 检测是否是文件路径
      const lines = this.pastedText.trim().split('\n');
      const isFilePaths = lines.some(line => {
        const trimmed = line.trim();
        return trimmed && (trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes(':'));
      });

      if (isFilePaths) {
        // 显示文件路径
        const pathsList = lines.filter(line => line.trim()).map(line => this.escapeHtml(line.trim()));
        html += `
          <div class="paste-file-paths">
            <div class="paste-file-paths-title">
              <i class="bi bi-files"></i>
              粘贴文件路径 (${pathsList.length} 个)
            </div>
            <ul class="paste-file-paths-list">
              ${pathsList.map(path => `<li>${path}</li>`).join('')}
            </ul>
            <div class="paste-file-paths-hint">
              <i class="bi bi-lightbulb-fill" style="color: #ffc107;"></i>
              <span>
                <strong>💡 提示：</strong>浏览器安全限制，无法直接访问复制的文件。<br>
                请点击下方<strong>"选择文件"</strong>按钮，在文件对话框中选择相应的文件。
              </span>
            </div>
            <div class="paste-action-buttons" style="margin-top: 12px;">
              <button class="btn btn-sm btn-primary" onclick="window.uploadPasteManager.triggerFileSelection()">
                <i class="bi bi-folder2-open me-1"></i>现在选择文件
              </button>
            </div>
          </div>
        `;
      } else {
        // 显示纳殎文本
        const textPreview = this.pastedText.substring(0, 200);
        const isLongText = this.pastedText.length > 200;
        html += `
          <div>
            <div style="font-size: 0.85rem; font-weight: 500; margin-bottom: 6px; color: #495057;">
              <i class="bi bi-type"></i> 文本内容
            </div>
            <div class="paste-text-content" title="${this.pastedText}">${this.escapeHtml(textPreview)}${isLongText ? '...' : ''}</div>
          </div>
        `;
      }
    }

    // 粘贴的图片
    if (imageCount > 0) {
      html += `
        <div style="margin-top: 10px;">
          <div style="font-size: 0.85rem; font-weight: 500; margin-bottom: 6px; color: #495057;">
            <i class="bi bi-image"></i> 图片内容
          </div>
          <div class="paste-images-grid">
      `;

      this.pastedImages.forEach((img, idx) => {
        html += `
          <div class="paste-image-item" title="${img.name}">
            <img src="${img.dataUrl}" alt="${img.name}">
            <button class="paste-image-remove" onclick="window.uploadPasteManager.removePastedImage(${idx})" title="移除">
              <i class="bi bi-x"></i>
            </button>
          </div>
        `;
      });

      html += `
          </div>
        </div>
      `;
    }

    // 操作按钮
    if (fileCount === 0 && imageCount > 0) {
      html += `
        <div class="paste-action-buttons">
          <button class="btn btn-sm btn-primary" onclick="window.uploadPasteManager.savePastedImagesToFiles()">
            <i class="bi bi-download me-1"></i>保存为文件
          </button>
        </div>
      `;
    }

    container.innerHTML = html;
  }

  /**
   * 移除粘贴的图片
   * @param {number} index
   */
  removePastedImage(index) {
    if (index >= 0 && index < this.pastedImages.length) {
      this.pastedImages.splice(index, 1);
      const container = document.getElementById('pastePreviewContainer');
      if (container) {
        if (this.pastedImages.length === 0) {
          container.classList.remove('show');
        } else {
          this.updatePastePreviewContent(container);
        }
      }
    }
  }

  /**
   * 将粘贴的图片保存为文件
   */
  savePastedImagesToFiles() {
    if (this.pastedImages.length === 0) {
      showToast('没有要保存的图片', 'warning');
      return;
    }

    console.log(`[UploadPasteManager] 正在将 ${this.pastedImages.length} 张图片转换为文件...`);

    // 将Base64转换为File对象
    const promises = this.pastedImages.map((img, idx) => {
      return this.dataUrlToFile(img.dataUrl, `粘贴图片-${idx + 1}.png`);
    });

    Promise.all(promises)
      .then((files) => {
        const fileInput = document.getElementById('fileInput');
        if (fileInput) {
          // 添加图片文件到已有文件
          for (const file of files) {
            this.pastedFiles.items.add(file);
          }
          fileInput.files = this.pastedFiles.items;
        }

        if (typeof updateSelectedFilesPreview === 'function') {
          updateSelectedFilesPreview(fileInput.files);
        }

        showToast(`已保存 ${files.length} 张图片`, 'success');
      })
      .catch((error) => {
        console.error('[UploadPasteManager] 图片转换失败:', error);
        showToast('图片转换失败', 'error');
      });
  }

  /**
   * 将Base64转换为File对象
   * @param {string} dataUrl
   * @param {string} filename
   * @returns {Promise<File>}
   */
  dataUrlToFile(dataUrl, filename) {
    return fetch(dataUrl)
      .then(res => res.blob())
      .then(blob => {
        return new File([blob], filename, { type: 'image/png' });
      });
  }

  /**
   * 清空粘贴内容
   */
  clearPastedContent() {
    this.pastedFiles = new DataTransfer();
    this.pastedImages = [];
    this.pastedText = '';

    const previewContainer = document.getElementById('pastePreviewContainer');
    if (previewContainer) {
      previewContainer.classList.remove('show');
    }

    showToast('已清空粘贴内容', 'info');
  }

  /**
   * HTML转义函数
   * @param {string} text
   * @returns {string}
   */
  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}

// 创建全局实例
window.uploadPasteManager = new UploadPasteManager();

// 在document.readyState检查后初始化
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    window.uploadPasteManager.init();
  });
} else {
  window.uploadPasteManager.init();
}

// 监听上传模态框打开事件
document.addEventListener('shown.bs.modal', (e) => {
  if (e.target?.id === 'uploadModal') {
    // 初始化粘贴功能
  }
});
