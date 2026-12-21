/**
 * 文件控制器 - 处理文件相关的业务逻辑
 *
 * 功能概述：
 * - 文件上传、下载、删除操作
 * - 文件重命名和移动
 * - 文件详情获取
 * - 文件权限检查
 *
 * @author 文件管理系统开发团队
 * @version 1.0.0
 * @since 2024-01-01
 */

const fs = require('fs-extra');
const path = require('path');
const { exec } = require('child_process');
const { hasPermission, hasModifyPermission } = require('../utils/permissions');
const pathManager = require('../utils/path-manager');
const pathAdapter = require('../utils/path-adapter');
const { strictPermissionCheck } = require('../utils/permissions');
const { handleApiError, successResponse } = require('../middleware/error-handler');
// note: previously imported advanced filename-fix helpers; currently not referenced here
// keep the module available for future use via require call if needed
// const filenameFix = require('../final-chinese-filename-fix-code');
const { logger } = require('../utils/logger');
const OperationHistoryService = require('../services/OperationHistoryService');

// 使用改进的中文文件名修复函数（从外部模块导入）

class FileController {
  constructor() {
    const uploadConfig = require('../config/upload.config');
    this.uploadDir = uploadConfig.UPLOAD_DIR;
    this.upload = uploadConfig.upload;
    
    // 绑定方法到实例，确保this指向正确
    this.extract = this.extract.bind(this);
    this.extractArchive = this.extractArchive.bind(this);
    this.extractZip = this.extractZip.bind(this);
    this.extractRar = this.extractRar.bind(this);
    this.extractRarWithNode = this.extractRarWithNode.bind(this);
    this.extractTarGz = this.extractTarGz.bind(this);
    this.extract7z = this.extract7z.bind(this);
    this.extract7zWithNode = this.extract7zWithNode.bind(this);
    this.getUniquePath = this.getUniquePath.bind(this);
  }

  /**
   * 上传文件
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async upload(req, res) {
    return this.uploadFiles(req, res);
  }

  /**
   * 上传文件
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async uploadFiles(req, res) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json(successResponse(null, '未登录'));
      }

      let clientPath = req.body.path || 'root';

      // 解码路径
      try {
        clientPath = decodeURIComponent(clientPath);
      } catch (e) {
        return res.status(400).json(successResponse(null, '无效的路径格式'));
      }

      // 映射到服务器路径
      const targetPath = pathManager.mapClientToServer(clientPath, user);

      if (!targetPath) {
        return res.status(400).json(successResponse(null, '无效的目标路径'));
      }

      // 确保目标目录存在
      if (!fs.existsSync(targetPath)) {
        fs.ensureDirSync(targetPath);
      }

      // 检查权限
      if (!hasPermission(user, 'upload', targetPath)) {
        return res.status(403).json(successResponse(null, `无权在该目录上传文件`));
      }

      if (!req.files || req.files.length === 0) {
        return res.status(400).json(successResponse(null, '没有上传文件'));
      }

      let successCount = 0;
      let errorCount = 0;
      const errors = [];
      const BATCH_SIZE = 100;  // 并发处理的批次大小 (优化: 从50提升到100)

      // 获取相对路径信息（如果存在）
      let relativePaths = [];
      if (req.body.relativePaths) {
        try {
          relativePaths = JSON.parse(req.body.relativePaths);
        } catch (e) {
          // 静默处理相对路径解析错误
        }
      }
      
      // 修复文件名编码问题
      // 某些浏览器可能以错误的编码发送文件名，需要修复
      if (req.files && req.files.length > 0) {
        for (let i = 0; i < req.files.length; i++) {
          const file = req.files[i];
          // 检查文件名是否已被错误编码为UTF-8乱码
          if (file.originalname) {
            try {
              // 如果文件名包含UTF-8编码的乱码模式，尝试修复
              // 例如：'è´¹ç¨' 是 '费用' 的UTF-8双重编码结果
              const buffer = Buffer.from(file.originalname, 'latin1');
              const decoded = buffer.toString('utf8');
              if (decoded !== file.originalname && /[\u4e00-\u9fff]/.test(decoded)) {
                file.originalname = decoded;
              }
            } catch (err) {
              // 如果修复失败，保持原始名称
            }
          }
        }
      }
      
      // 预处理所有文件的目标路径（避免重复计算）
      const fileProcessingTasks = req.files.map((file, i) => ({
        file,
        index: i,
        relativePath: relativePaths[i],
        destPath: null,
        finalDest: null,
        error: null,
        success: false
      }));

      // 第一步：并发计算所有文件的目标路径
      for (let i = 0; i < fileProcessingTasks.length; i++) {
        const task = fileProcessingTasks[i];
        const file = task.file;

        try {
          if (!file || !file.path) {
            task.error = `文件 ${i}: 无效的文件对象`;
            errorCount++;
            errors.push(task.error);
            continue;
          }

          // 确定目标路径
          let destPath;
          if (task.relativePath && task.relativePath.includes('/')) {
            const relativeDir = path.dirname(task.relativePath);
            
            if (relativeDir === '.' || relativeDir === '..' || 
                relativeDir.includes('../') || relativeDir.startsWith('../') ||
                relativeDir.includes('..\\') || relativeDir.startsWith('..\\')) {
              // 使用原始文件名或临时文件名
              const actualFilename = file.originalname || path.basename(file.path);
              destPath = path.join(targetPath, actualFilename);
            } else {
              const normalizedDir = path.normalize(relativeDir).replace(/^\\|\/+$/g, '');
              const resolvedSubDir = path.resolve(targetPath, normalizedDir);
              if (!resolvedSubDir.startsWith(path.resolve(targetPath))) {
                const actualFilename = file.originalname || path.basename(file.path);
                destPath = path.join(targetPath, actualFilename);
              } else {
                const fileName = path.basename(task.relativePath);
                destPath = path.join(resolvedSubDir, fileName);
                task.needsSubDir = resolvedSubDir;  // 记录需要创建的子目录
              }
            }
          } else {
            // 使用原始文件名而不是临时文件名
            const actualFilename = file.originalname || path.basename(file.path);
            destPath = path.join(targetPath, actualFilename);
          }

          // 处理文件名冲突
          let finalDest = destPath;
          let counter = 1;
          while (fs.existsSync(finalDest)) {
            const parsed = path.parse(destPath);
            finalDest = path.join(parsed.dir, `${parsed.name}(${counter})${parsed.ext}`);
            counter++;
          }

          task.destPath = destPath;
          task.finalDest = finalDest;
        } catch (pathError) {
          task.error = `${file.originalname}: ${pathError.message}`;
          errorCount++;
          errors.push(task.error);
        }
      }

      // 第二步：批量创建所有需要的子目录
      const subDirsToCreate = new Set();
      for (const task of fileProcessingTasks) {
        if (task.needsSubDir) {
          subDirsToCreate.add(task.needsSubDir);
        } else if (task.finalDest) {
          subDirsToCreate.add(path.dirname(task.finalDest));
        }
      }

      // 并发创建所有子目录
      try {
        await Promise.all(
          Array.from(subDirsToCreate).map(dir => fs.ensureDir(dir))
        );
      } catch (dirError) {
        // 静默处理目录创建错误
      }

      // 第三步：批并发处理文件移动
      for (let batchStart = 0; batchStart < fileProcessingTasks.length; batchStart += BATCH_SIZE) {
        const batchEnd = Math.min(batchStart + BATCH_SIZE, fileProcessingTasks.length);
        const batch = fileProcessingTasks.slice(batchStart, batchEnd);

        const movePromises = batch.map(async (task) => {
          if (task.error) return;  // 跳过已有错误的任务
          
          try {
            await fs.move(task.file.path, task.finalDest, { overwrite: true });
            task.success = true;
            successCount++;
          } catch (moveError) {
            task.error = `${task.file.originalname}: ${moveError.message}`;
            errorCount++;
            errors.push(task.error);
            
            // 清理临时文件
            try {
              if (task.file.path && fs.existsSync(task.file.path)) {
                await fs.unlink(task.file.path);
              }
            } catch (cleanupError) {
              // 静默处理清理错误
            }
          }
        });

        await Promise.all(movePromises);
      }

      // 清理失败文件的临时文件
      for (const task of fileProcessingTasks) {
        if (task.error && task.file.path && fs.existsSync(task.file.path)) {
          try {
            await fs.unlink(task.file.path);
          } catch (e) {
            // 忽略清理错误
          }
        }
      }

      // 记录操作历史
      try {
        // 获取前端发送的原始文件名列表（通过 fileNames 字段）
        // 或者如果没有，则使用修复后的文件名
        let uploadedFileNames = [];
        if (req.body.fileNames) {
          // 如果前端发送了原始文件名列表
          try {
            uploadedFileNames = JSON.parse(req.body.fileNames);
          } catch (e) {
            uploadedFileNames = req.body.fileNames.split(',').map(n => n.trim());
          }
        } else {
          // 降级方案：使用实际保存的文件名
          uploadedFileNames = req.files.map(f => f.originalname);
        }
        
        await OperationHistoryService.createOperation({
          username: user.username,
          operationType: 'upload',
          operationDescription: `上传 ${req.files.length} 个文件`,
          sourcePath: clientPath,
          itemCount: req.files.length,
          successCount: successCount,
          failedCount: errorCount,
          items: req.files.map((f, idx) => ({
            name: uploadedFileNames[idx] || f.originalname,
            type: 'file',
            size: f.size,
            path: clientPath,
            status: errorCount === 0 ? 'success' : (successCount === 0 ? 'failed' : 'failed')
          })),
          metadata: {
             fileNames: uploadedFileNames.join(', '),
             errors: errors
          }
        });
      } catch (logError) {
        // 静默处理日志记录错误
      }

      const message = `上传完成: 成功 ${successCount} 个文件`;
      if (errorCount > 0) {
        return res.json(successResponse({
          successCount,
          errorCount,
          errors: errors.slice(0, 5),
          hasErrors: true  // 标记有错误
        }, message + `, 失败 ${errorCount} 个文件`));
      }

      res.json(successResponse({ successCount, hasErrors: false }, message));

    } catch (error) {
      console.error('上传文件失败:', error);
      return handleApiError(res, error, '文件上传');
    }
  }

  /**
   * 下载文件
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async downloadFile(req, res) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json(successResponse(null, '未登录'));
      }

      let clientPath = req.query.path;
      if (!clientPath) {
        return res.status(400).json(successResponse(null, '缺少文件路径参数'));
      }

      // 解码路径
      try {
        clientPath = decodeURIComponent(clientPath);
      } catch (e) {
        return res.status(400).json(successResponse(null, '无效的路径格式'));
      }

      // 映射到服务器路径
      const filePath = pathManager.mapClientToServer(clientPath, user);

      if (!filePath) {
        return res.status(400).json(successResponse(null, '无效的文件路径'));
      }

      // 检查权限
      if (!hasPermission(user, 'download', filePath)) {
        return res.status(403).json(successResponse(null, '无权下载该文件'));
      }

      if (!fs.existsSync(filePath)) {
        return res.status(404).json(successResponse(null, '文件不存在'));
      }

      const stats = fs.statSync(filePath);

      // 检查是否为目录
      if (stats.isDirectory()) {
        // 目录不支持直接下载，建议使用批量下载功能
        return res.status(400).json(successResponse(null, '暂不支持直接下载目录，请使用批量下载功能'));
      }

      // 记录下载操作历史（异步）
      const OperationHistoryService = require('../services/OperationHistoryService');
      setImmediate(async () => {
        try {
          await OperationHistoryService.createOperation({
            username: user.username,
            operationType: 'download',
            operationDescription: `下载文件: ${path.basename(filePath)}`,
            sourcePath: clientPath,
            itemCount: 1,
            successCount: 1,
            failedCount: 0,
            items: [{
              name: path.basename(filePath),
              type: 'file',
              path: clientPath,
              size: stats.size,
              status: 'success'
            }]
          });
        } catch (historyError) {
          console.error('记录下载操作历史失败:', historyError);
        }
      });

      // 【原逻辑】单文件下载
      const basename = path.basename(filePath);
      const asciiFallback = basename.replace(/[^\x20-\x7E]/g, '_');
      res.setHeader('Content-Disposition', `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(basename)}`);
      res.setHeader('Content-Type', 'application/octet-stream');

      // 发送文件
      res.sendFile(filePath);

    } catch (error) {
      console.error('下载文件失败:', error);
      return handleApiError(res, error, '文件下载');
    }
  }

  /**
   * 预览文件（与 downloadFile 同链路，仅响应方式分叉）
   *
   * 复用：req.user 校验 / decodeURIComponent / mapClientToServer /
   *       hasPermission('download') / existsSync / statSync / isDirectory 拒绝
   * 分叉：原生类型 inline + sendFile（浏览器原生渲染，sendFile 自带 Range）
   *       docx -> mammoth 转 HTML；xlsx -> SheetJS 转 HTML（返回内联预览页）
   * 安全（按内部系统约定，等同下载暴露面，不新增鉴权）：
   *   - 复用 download 权限：能下载即可预览
   *   - 文本/转换类设体积上限，避免大文件占内存
   *
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async previewFile(req, res) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json(successResponse(null, '未登录'));
      }

      let clientPath = req.query.path;
      if (!clientPath) {
        return res.status(400).json(successResponse(null, '缺少文件路径参数'));
      }

      try {
        clientPath = decodeURIComponent(clientPath);
      } catch (e) {
        return res.status(400).json(successResponse(null, '无效的路径格式'));
      }

      const filePath = pathManager.mapClientToServer(clientPath, user);
      if (!filePath) {
        return res.status(400).json(successResponse(null, '无效的文件路径'));
      }

      // 复用下载权限：能下载即能预览（不新增权限维度）
      if (!hasPermission(user, 'download', filePath)) {
        return res.status(403).json(successResponse(null, '无权预览该文件'));
      }

      if (!fs.existsSync(filePath)) {
        return res.status(404).json(successResponse(null, '文件不存在'));
      }

      const stats = fs.statSync(filePath);
      if (stats.isDirectory()) {
        return res.status(400).json(successResponse(null, '目录不支持预览'));
      }

      const basename = path.basename(filePath);
      const meta = require('../utils/preview-classifier').classifyPreview(basename);
      if (meta.kind === 'none') {
        return res.status(415).json(successResponse(null, '该文件类型不支持预览，请下载后打开'));
      }

      // 体积上限（内部系统，防大文本/转换类占内存；默认 50MB，可由 .env 覆盖）
      const maxBytes = (parseInt(process.env.PREVIEW_MAX_BYTES_MB, 10) || 50) * 1024 * 1024;
      if (stats.size > maxBytes) {
        return res.status(413).json(successResponse(null, `文件过大（>${Math.round(maxBytes / 1024 / 1024)}MB），不支持在线预览，请下载后打开`));
      }

      // 记录预览操作历史（异步，复用 OperationHistoryService）
      setImmediate(async () => {
        try {
          await OperationHistoryService.createOperation({
            username: user.username,
            operationType: 'preview',
            operationDescription: `预览文件: ${basename}`,
            sourcePath: clientPath,
            itemCount: 1,
            successCount: 1,
            failedCount: 0,
            items: [{ name: basename, type: 'file', path: clientPath, size: stats.size, status: 'success' }]
          });
        } catch (historyError) {
          console.error('记录预览操作历史失败:', historyError);
        }
      });

      // —— 原生类型：inline 发送，浏览器原生渲染（sendFile 自带 Range，音视频 seek 可用）——
      if (meta.kind === 'image' || meta.kind === 'pdf' || meta.kind === 'text' ||
          meta.kind === 'audio' || meta.kind === 'video') {
        const charset = meta.kind === 'text' ? '; charset=utf-8' : '';
        res.setHeader('Content-Type', meta.mime + charset);
        res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(basename)}`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        // sendFile 自带 Range 与 Last-Modified
        return res.sendFile(filePath);
      }

      // —— docx：mammoth 转 HTML ——
      if (meta.kind === 'docx') {
        const mammoth = require('mammoth');
        const result = await mammoth.convertToHtml({ path: filePath });
        const html = this._renderPreviewHtml(basename, 'docx', result.value || '<p>（文档为空）</p>');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.send(html);
      }

      // —— xlsx：SheetJS 转 HTML（多 sheet）——
      if (meta.kind === 'xlsx') {
        const XLSX = require('xlsx');
        const wb = XLSX.readFile(filePath);
        let body = '';
        if (!wb.SheetNames || wb.SheetNames.length === 0) {
          body = '<p>（工作簿为空）</p>';
        } else {
          for (const sheetName of wb.SheetNames) {
            const ws = wb.Sheets[sheetName];
            // 跳过空 sheet（无 !ref 范围时 sheet_to_html 会在 decode_range 处崩溃）
            if (!ws || !ws['!ref']) {
              body += `<h3>${this._escapeHtml(sheetName)}</h3><p>（空工作表）</p>`;
              continue;
            }
            let inner = '';
            try {
              inner = this._extractSheetHtml(XLSX.utils.sheet_to_html(ws));
            } catch (e) {
              inner = '<p>（该工作表内容无法渲染）</p>';
            }
            body += `<h3>${this._escapeHtml(sheetName)}</h3>${inner}`;
          }
        }
        const html = this._renderPreviewHtml(basename, 'xlsx', body);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.send(html);
      }

      return res.status(415).json(successResponse(null, '该文件类型不支持预览'));

    } catch (error) {
      console.error('预览文件失败:', error);
      return handleApiError(res, error, '文件预览');
    }
  }

  /**
   * 从 SheetJS sheet_to_html 返回的完整文档中提取 <body> 内容
   * @param {string} fullHtml
   * @returns {string}
   */
  _extractSheetHtml(fullHtml) {
    const m = /<body[^>]*>([\s\S]*)<\/body>/i.exec(fullHtml || '');
    return m ? m[1] : (fullHtml || '');
  }

  /**
   * 生成内联预览页（docx/xlsx 共用骨架，含表格样式）
   * @param {string} title
   * @param {string} kind
   * @param {string} bodyHtml
   * @returns {string}
   */
  _renderPreviewHtml(title, kind, bodyHtml) {
    const safeTitle = this._escapeHtml(title);
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>预览 - ${safeTitle}</title>
<style>
  body{margin:0;background:#f6f8fb;color:#1f2733;
    font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif;line-height:1.7}
  .hd{position:sticky;top:0;background:#1E3A5F;color:#fff;padding:10px 18px;font-size:14px;z-index:10;
    display:flex;align-items:center;gap:10px}
  .hd .t{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .hd .badge{background:rgba(255,255,255,.22);border-radius:12px;padding:1px 9px;font-size:12px}
  .ct{padding:24px 28px 64px;max-width:1180px;margin:0 auto;background:#fff;min-height:60vh}
  .ct table{border-collapse:collapse;font-size:13px;margin:8px 0 24px;width:auto;max-width:100%;
    border:1px solid #e3e8ef}
  .ct table td,.ct table th{border:1px solid #e3e8ef;padding:6px 10px;min-width:48px;
    white-space:pre-wrap;word-break:break-word}
  .ct h3{color:#1E3A5F;border-left:4px solid #1E3A5F;padding-left:8px;margin:18px 0 10px;font-size:15px}
  .ct img{max-width:100%}
  .ct p{margin:8px 0}
</style>
</head>
<body>
<div class="hd"><span class="t">${safeTitle}</span><span class="badge">${this._escapeHtml(kind)} 预览</span></div>
<div class="ct">${bodyHtml}</div>
</body>
</html>`;
  }

  /**
   * HTML 转义（标题/sheet 名）
   * @param {string} s
   * @returns {string}
   */
  _escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /**
   * 删除文件或目录
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  /**
   * 删除文件或目录 (优化版本)
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async deleteItems(req, res) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json({ success: false, message: '未登录' });
      }

      const { items, path: clientBasePath } = req.body;

      if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, message: '没有指定要删除的项目' });
      }

      // 【新增】验证items数据完整性
      for (const item of items) {
        if (!item.name || !item.type) {
          return res.status(400).json({ success: false, message: '项目数据不完整（需要name和type字段）' });
        }
      }

      // 【修复】强化权限验证 - 防止权限绕过
      console.log('[DEBUG deleteItems] 收到的删除请求:', JSON.stringify({ items, clientBasePath }));
      try {
        if (user.role !== 'admin') {
          // 对每个项目都要严格验证权限
          for (const item of items) {
            // 使用 item.path（客户端路径），让 mapClientToServer 统一处理
            const serverPath = pathManager.mapClientToServer(item.path, user);
            console.log('[DEBUG deleteItems] 路径映射:', item.path, '->', serverPath);
            strictPermissionCheck(user, 'delete', serverPath);
          }
        }
      } catch (error) {
        console.log('[DEBUG deleteItems] 权限验证失败:', error.message);
        return res.status(403).json({ success: false, message: error.message || '权限验证失败' });
      }

      // 映射基础路径
      const basePath = pathManager.mapClientToServer(clientBasePath, user);
      if (!basePath || !pathAdapter.isUnderRoot(basePath)) {
        return res.status(400).json({ success: false, message: '无效或不安全的基础路径' });
      }

      // 准备操作历史记录
      const historyItems = items.map(item => ({
        name: item.name,
        type: item.type,
        path: clientBasePath === 'root' ? item.name : `${clientBasePath}/${item.name}`,
        size: item.size || 0
      }));

      // 执行优化批量删除
      const deleteResult = await this.batchDeleteOptimized(items, user, basePath, clientBasePath);
      const { successItems = [], failedItems = [] } = deleteResult || {};

      // 记录操作历史 (异步)
      setImmediate(async () => {
        try {
          const OperationHistoryService = require('../services/OperationHistoryService');
          const historyOperation = await OperationHistoryService.startOperation(
            req,
            'delete',
            `批量删除 ${items.length} 个项目`,
            historyItems,
            {
              sourcePath: clientBasePath  // 源路径：删除操作的发生目录
            }
          );

          await OperationHistoryService.completeOperation(historyOperation._id, {
            success: successItems,
            failed: failedItems
          });
        } catch (historyError) {
          console.error('记录操作历史失败:', historyError);
        }
      });

      const successCount = successItems.length;
      const failedCount = failedItems.length;
      const totalItems = items.length;

      if (failedCount > 0) {
        const message = failedCount === totalItems 
          ? `删除失败: ${failedItems[0]?.reason || '未知原因'}` 
          : `批量删除完成：成功删除 ${successCount} 个项目，失败 ${failedCount} 个项目`;
        
        return res.json({
          success: true,
          code: "PARTIAL_SUCCESS",
          message,
          data: {
            successItems,
            failedItems,
            successCount,
            failedCount
          }
        });
      }

      res.json({
        success: true,
        code: "SUCCESS",
        message: `批量删除成功：已删除 ${successCount} 个项目`,
        data: {
          successItems,
          failedItems,
          successCount,
          failedCount: 0
        }
      });

    } catch (error) {
      console.error('删除文件出错:', error);
      return res.status(500).json({ success: false, message: '删除失败: ' + error.message });
    }
  }

  /**
   * 重命名文件或目录
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async renameItem(req, res) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json(successResponse(null, '未登录'));
      }

      const { path: clientPath, newName } = req.body;

      if (!clientPath || !newName) {
        return res.status(400).json(successResponse(null, '缺少路径或新名称参数'));
      }

      if (!newName || newName.trim() === '') {
        return res.status(400).json(successResponse(null, '新名称不能为空'));
      }

      if (/[\\/:*?"<>|\r\n\t]/.test(newName)) {
        return res.status(400).json(successResponse(null, '文件名包含非法字符'));
      }

      // 解码路径
      let decodedPath;
      try {
        decodedPath = decodeURIComponent(clientPath);
      } catch (e) {
        return res.status(400).json(successResponse(null, '无效的路径格式'));
      }

      // 映射到服务器路径
      const oldPath = pathManager.mapClientToServer(decodedPath, user);

      if (!oldPath) {
        return res.status(400).json(successResponse(null, '无效的文件路径'));
      }

      // 检查权限
      if (!hasPermission(user, 'rename', oldPath)) {
        return res.status(403).json(successResponse(null, '无权重命名该文件'));
      }

      if (!await fs.pathExists(oldPath)) {
        return res.status(404).json(successResponse(null, '文件不存在'));
      }

      const stats = await fs.stat(oldPath);
      const oldParsed = path.parse(oldPath);
      const newNameParsed = path.parse(newName);

      // 保留原扩展名
      let finalNewName = newName;
      if (!newNameParsed.ext && oldParsed.ext && !stats.isDirectory()) {
        finalNewName = newNameParsed.name + oldParsed.ext;
      }

      const newPath = path.join(oldParsed.dir, finalNewName);

      // 检查新路径是否已存在
      if (await fs.pathExists(newPath)) {
        return res.status(400).json(successResponse(null, '目标名称已存在'));
      }

      // 执行重命名 - 使用异步操作避免阻塞
      try {
        await fs.rename(oldPath, newPath);
      } catch (error) {
        if (error.code === 'EXDEV') {
          // 跨设备移动，需要复制后删除
          await fs.copy(oldPath, newPath);
          await fs.remove(oldPath);
        } else {
          throw error;
        }
      }
      
      // 验证重命名是否成功
      if (await fs.pathExists(oldPath) || !await fs.pathExists(newPath)) {
        return res.status(500).json(successResponse(null, '重命名操作验证失败'));
      }

      // 返回新的客户端路径
      const newClientPath = pathManager.mapServerToClient(newPath);

      // 记录操作历史
      try {
        const OperationHistoryService = require('../services/OperationHistoryService');
        const OperationHistory = require('../models/OperationHistory');
        const itemType = stats.isDirectory() ? 'directory' : 'file';
        const itemSize = stats.isDirectory() ? 0 : stats.size;
        const oldName = oldParsed.name + (oldParsed.ext || '');
        
        const historyOperation = await OperationHistoryService.startOperation(
          req,
          'rename',
          `重命名${itemType === 'directory' ? '目录' : '文件'}: ${oldName} -> ${finalNewName}`,
          [{
            name: oldName,
            type: itemType,
            path: clientPath,
            size: itemSize
          }],
          {
            sourcePath: clientPath,
            targetPath: newClientPath || newPath
          }
        );

        // 更新操作历史的元数据，包含重命名的详细信息
        // 审计被降级（_id 为 null）时跳过查询，避免无认证报错
        const operation = historyOperation && historyOperation._id
          ? await OperationHistory.findById(historyOperation._id)
          : null;
        if (operation) {
          operation.metadata = operation.metadata || {};
          operation.metadata.oldPath = clientPath;
          operation.metadata.newPath = newClientPath || newPath;
          operation.metadata.oldName = oldName;
          operation.metadata.newName = finalNewName;
          await operation.save();
        }

        await OperationHistoryService.completeOperation(historyOperation._id, {
          success: [{
            name: finalNewName,
            path: newClientPath || newPath
          }],
          failed: []
        });
      } catch (historyError) {
        console.error('记录操作历史失败:', historyError);
        // 不影响重命名结果，静默处理
      }

      res.json(successResponse({
        oldPath: clientPath,
        newPath: newClientPath || clientPath,
        newName: finalNewName
      }, '重命名成功'));

    } catch (error) {
      console.error('重命名文件失败:', error);
      return handleApiError(res, error, '文件重命名');
    }
  }

  /**
   * 获取文件详情
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async getFileDetails(req, res) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json(successResponse(null, '未登录'));
      }

      let clientPath = req.query.path;
      if (!clientPath) {
        return res.status(400).json(successResponse(null, '缺少文件路径参数'));
      }

      // 解码路径
      try {
        clientPath = decodeURIComponent(clientPath);
      } catch (e) {
        return res.status(400).json(successResponse(null, '无效的路径格式'));
      }

      // 映射到服务器路径
      const filePath = pathManager.mapClientToServer(clientPath, user);

      if (!filePath) {
        return res.status(400).json(successResponse(null, '无效的文件路径'));
      }

      // 检查权限
      if (!hasPermission(user, 'browse', filePath)) {
        return res.status(403).json(successResponse(null, '无权访问该文件'));
      }

      if (!fs.existsSync(filePath)) {
        return res.status(404).json(successResponse(null, '文件不存在'));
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
        modifiedAt: stats.mtime,
        accessedAt: stats.atime,
        extension: ext,
        baseName: path.basename(filePath, ext),
        downloadUrl: `/files/download?path=${encodeURIComponent(clientPath)}`,
        fullDownloadUrl: `${req.protocol}://${req.get('host')}/files/download?path=${encodeURIComponent(clientPath)}`,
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

      res.json(successResponse(details));

    } catch (error) {
      console.error('获取文件详情失败:', error);
      return handleApiError(res, error, '获取文件详情');
    }
  }

  /**
   * 归档目录或文件
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async archive(req, res) {
    try {
      const { sourcePath, targetPath } = req.body;
      const user = req.user;

      // 记录操作历史
      let historyOperation = null;
      try {
        const OperationHistoryService = require('../services/OperationHistoryService');
        const sourceServerPath = pathManager.mapClientToServer(sourcePath, user);
  // targetServerPath not used in current implementation
        const stats = await fs.stat(sourceServerPath);
        const itemType = stats.isDirectory() ? 'directory' : 'file';

        historyOperation = await OperationHistoryService.startOperation(
          req,
          'archive',
          `归档${itemType === 'directory' ? '目录' : '文件'}: ${path.basename(sourceServerPath)}`,
          [{
            name: path.basename(sourceServerPath),
            type: itemType,
            path: sourcePath,
            size: stats.size || 0
          }],
          {
            sourcePath: sourcePath,
            targetPath: targetPath
          }
        );
      } catch (historyError) {
        console.error('记录归档操作历史失败:', historyError);
      }

      const ArchiveService = require('../services/ArchiveService');
      const result = await ArchiveService.archive(sourcePath, targetPath, user);

      // 完成操作历史
      if (historyOperation) {
        try {
          const OperationHistoryService = require('../services/OperationHistoryService');
          await OperationHistoryService.completeOperation(historyOperation._id, {
            success: [{
              name: path.basename(sourcePath),
              path: result.targetPath
            }],
            failed: []
          });
        } catch (completeError) {
          console.error('完成归档操作历史失败:', completeError);
        }
      }

      res.json(successResponse(result, result.message));
    } catch (error) {
      console.error('归档失败:', error);
      return handleApiError(res, error, '归档操作');
    }
  }

  /**
   * 评估归档复杂度
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async evaluateArchive(req, res) {
    try {
      const { sourcePath } = req.body;
      const user = req.user;
      
      const ArchiveService = require('../services/ArchiveService');
      const data = await ArchiveService.evaluateArchive(sourcePath, user);
      
      res.json(successResponse(data));
    } catch (error) {
      console.error('评估归档失败:', error);
      return handleApiError(res, error, '评估归档');
    }
  }

  /**
   * 获取归档权限
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async getArchivePermissions(req, res) {
    try {
      const user = req.user;
      const ArchiveService = require('../services/ArchiveService');
      const data = ArchiveService.getArchivePermissions(user);
      
      res.json(successResponse(data));
    } catch (error) {
      console.error('获取归档权限失败:', error);
      return handleApiError(res, error, '获取归档权限');
    }
  }

  /**
   * 获取任务列表
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async getTasks(req, res) {
    try {
      const user = req.user;
      const TaskService = require('../services/TaskService');
      const tasks = await TaskService.getTasks(user, req.app.locals);
      
      res.json(successResponse(tasks));
    } catch (error) {
      console.error('获取任务列表失败:', error);
      return handleApiError(res, error, '获取任务列表');
    }
  }

  /**
   * 获取任务详情
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async getTaskDetails(req, res) {
    try {
      const { taskId } = req.params;
      const user = req.user;
      const TaskService = require('../services/TaskService');
      const task = await TaskService.getTaskDetails(taskId, user, req.app.locals);
      
      res.json(successResponse(task));
    } catch (error) {
      console.error('获取任务详情失败:', error);
      return handleApiError(res, error, '获取任务详情');
    }
  }

  /**
   * 创建搜索任务
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async createSearchTask(req, res) {
    try {
      const user = req.user;
      const TaskService = require('../services/TaskService');
      const taskId = await TaskService.createSearchTask(req.body, user, req.app.locals);

      res.json(successResponse({ taskId }, '搜索任务已创建'));
    } catch (error) {
      console.error('创建搜索任务失败:', error);
      return handleApiError(res, error, '创建搜索任务');
    }
  }

  /**
   * 查找与指定搜索参数匹配的任务
   * 用于「重复搜索时优先复用历史任务结果」，避免再次占用搜索资源
   * GET /files/tasks/matching?keyword=X&path=Y&type=all&includeRunning=true
   *
   * 返回的状态字段 status 用于前端区分：
   *  - 'completed' → 直接调用 viewSearchTaskResults 跳转到结果视图
   *  - 'running'   → 前端启动轮询（复用 monitorSearchTask），完成后跳转结果视图
   */
  async findMatchingTask(req, res) {
    try {
      const user = req.user;
      const keyword = req.query.keyword;
      const path = req.query.path || 'root';
      const type = req.query.type || 'all';
      const includeRunning = req.query.includeRunning !== 'false'; // 默认开启

      if (!keyword) {
        return res.status(400).json(successResponse(null, '缺少搜索关键词'));
      }

      const TaskService = require('../services/TaskService');
      const task = await TaskService.findMatchingTask(
        { searchPattern: keyword, searchPath: path, searchType: type },
        user,
        req.app.locals,
        { includeRunning }
      );

      if (!task) {
        return res.json(successResponse(null, '未找到匹配的任务'));
      }

      return res.json(successResponse({
        taskId: task.id,
        status: task.status, // completed | running | failed
        startedAt: task.startedAt || task.createdAt || null,
        completedAt: task.completedAt || null,
        totalCount: (task.result && task.result.totalCount) || 0,
        truncated: !!(task.result && task.result.truncated)
      }));
    } catch (error) {
      console.error('查找匹配任务失败:', error);
      return handleApiError(res, error, '查找匹配任务');
    }
  }

  /**
   * 分页获取搜索任务的结果列表
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async getSearchTaskResults(req, res) {
    try {
      const { taskId } = req.params;
      const user = req.user;
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const pageSize = Math.min(200, Math.max(1, parseInt(req.query.pageSize, 10) || 50));

      const TaskService = require('../services/TaskService');
      const data = await TaskService.getSearchTaskResults(taskId, user, page, pageSize, req.app.locals);

      res.json(successResponse(data));
    } catch (error) {
      console.error('获取搜索任务结果失败:', error);
      return handleApiError(res, error, '获取搜索任务结果');
    }
  }

  /**
   * 创建归档任务
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async createArchiveTask(req, res) {
    try {
      const user = req.user;
      const TaskService = require('../services/TaskService');
      const taskId = await TaskService.createArchiveTask(req.body, user, req.app.locals);
      
      res.json(successResponse({ taskId }, '归档任务已创建'));
    } catch (error) {
      console.error('创建归档任务失败:', error);
      return handleApiError(res, error, '创建归档任务');
    }
  }

  /**
   * 删除任务
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async deleteTask(req, res) {
    try {
      const { taskId } = req.params;
      const user = req.user;
      const TaskService = require('../services/TaskService');
      await TaskService.deleteTask(taskId, user, req.app.locals);
      
      res.json(successResponse(null, '任务已删除'));
    } catch (error) {
      console.error('删除任务失败:', error);
      return handleApiError(res, error, '删除任务');
    }
  }
  /**
   * 批量复制文件或目录
   */
  async batchCopy(req, res) {
    try {
      const user = req.user;
      if (!user) return res.status(401).json({ success: false, message: '未登录' });

      const { items, targetPath: clientTargetPath } = req.body;
      if (!items || !Array.isArray(items)) return res.status(400).json({ success: false, message: '无效的项目参数' });
      if (!clientTargetPath) return res.status(400).json({ success: false, message: '目标路径不能为空' });

      const serverTargetPath = pathManager.mapClientToServer(clientTargetPath, user);
      if (!serverTargetPath) return res.status(400).json({ success: false, message: '目标路径无效' });

      await fs.ensureDir(serverTargetPath);

      // 准备操作历史记录
      const historyItems = items.map(item => ({
        name: item.name,
        type: item.type,
        path: item.path,
        size: item.size || 0
      }));

      const results = { success: [], failed: [] };
      for (const item of items) {
        try {
          // 验证item数据完整性
          if (!item.path || !item.name || !item.type) {
            results.failed.push({ item: item.name || 'unknown', reason: '项目数据不完整' });
            continue;
          }

          const serverSourcePath = pathManager.mapClientToServer(item.path, user);
          if (!serverSourcePath || !await fs.pathExists(serverSourcePath)) {
            results.failed.push({ item: item.name, reason: '源路径不存在' });
            continue;
          }

          // 严格检查modify权限（源路径和目标路径都需要）
          const permissionCheck = hasModifyPermission(user, item.path, clientTargetPath, 'copy');
          if (!permissionCheck.canModify) {
            results.failed.push({ item: item.name, reason: `无权限: ${permissionCheck.reason}` });
            continue;
          }

          const targetFile = path.join(serverTargetPath, path.basename(serverSourcePath));

          // 检查目标是否已存在
          if (await fs.pathExists(targetFile)) {
            throw new Error('目标位置已存在同名文件/目录');
          }

          await this.recursiveCopy(serverSourcePath, targetFile);
          results.success.push({ item: item.name });
        } catch (err) {
          // 提供详细的错误信息
          let errorMessage = err.message || '未知错误';

          // 记录完整的错误信息用于调试
          console.error(`[复制失败] ${item.name}:`, {
            code: err.code,
            message: err.message,
            syscall: err.syscall,
            path: err.path,
            errno: err.errno,
            stack: err.stack
          });

          // 根据错误类型提供更友好的错误提示
          if (err.code === 'EEXIST') {
            errorMessage = '目标位置已存在同名文件/目录';
          } else if (err.code === 'ENOENT') {
            errorMessage = '源文件/目录不存在';
          } else if (err.code === 'EACCES' || err.code === 'EPERM') {
            errorMessage = '权限不足，无法访问文件';
          } else if (err.code === 'ENOSPC') {
            errorMessage = '磁盘空间不足';
          } else if (err.code === 'EISDIR' || err.code === 'ENOTDIR') {
            errorMessage = '源和目标类型不匹配（文件/目录）';
          } else if (err.code === 'BUSY') {
            errorMessage = '文件/目录被占用，无法复制';
          } else if (err.message && err.message.includes('EEXIST')) {
            errorMessage = '目标位置已存在同名文件/目录';
          } else if (err.message && err.message.includes('ENOENT')) {
            errorMessage = '源文件/目录不存在';
          }

          // 如果仍然是"未知错误"，使用原始错误消息
          if (errorMessage === '未知错误' && err.message) {
            errorMessage = err.message.substring(0, 100); // 限制长度
          }

          results.failed.push({
            item: item.name,
            reason: errorMessage
          });
        }
      }

      // 记录操作历史 (异步)
      setImmediate(async () => {
        try {
          const OperationHistoryService = require('../services/OperationHistoryService');
          const historyOperation = await OperationHistoryService.startOperation(
            req,
            'copy',
            `批量复制 ${items.length} 个项目`,
            historyItems,
            {
              targetPath: clientTargetPath
            }
          );

          await OperationHistoryService.completeOperation(historyOperation._id, {
            success: results.success,
            failed: results.failed
          });
        } catch (historyError) {
          console.error('记录复制操作历史失败:', historyError);
        }
      });

      res.json({ success: true, results });
    } catch (error) {
      handleApiError(res, error, '批量复制');
    }
  }

  /**
   * 批量移动文件或目录
   */
  async batchMove(req, res) {
    try {
      const user = req.user;
      if (!user) return res.status(401).json({ success: false, message: '未登录' });

      const { items, targetPath: clientTargetPath } = req.body;
      if (!items || !Array.isArray(items)) return res.status(400).json({ success: false, message: '无效的项目参数' });
      if (!clientTargetPath) return res.status(400).json({ success: false, message: '目标路径不能为空' });

      const serverTargetPath = pathManager.mapClientToServer(clientTargetPath, user);
      if (!serverTargetPath) return res.status(400).json({ success: false, message: '目标路径无效' });

      await fs.ensureDir(serverTargetPath);

      // 准备操作历史记录
      const historyItems = items.map(item => ({
        name: item.name,
        type: item.type,
        path: item.path,
        size: item.size || 0
      }));

      const results = { success: [], failed: [] };
      for (const item of items) {
        try {
          // 验证item数据完整性
          if (!item.path || !item.name || !item.type) {
            results.failed.push({ item: item.name || 'unknown', reason: '项目数据不完整' });
            continue;
          }

          const serverSourcePath = pathManager.mapClientToServer(item.path, user);
          if (!serverSourcePath || !await fs.pathExists(serverSourcePath)) {
            results.failed.push({ item: item.name, reason: '源路径不存在' });
            continue;
          }

          // 严格检查modify权限（源路径和目标路径都需要，且需要delete权限）
          const permissionCheck = hasModifyPermission(user, item.path, clientTargetPath, 'move');
          if (!permissionCheck.canModify) {
            results.failed.push({ item: item.name, reason: `无权限: ${permissionCheck.reason}` });
            continue;
          }

          const targetFile = path.join(serverTargetPath, path.basename(serverSourcePath));

          // 检查目标是否已存在
          if (await fs.pathExists(targetFile)) {
            throw new Error('目标位置已存在同名文件/目录');
          }

          // 判断是文件还是目录，使用不同的移动策略
          const stats = await fs.stat(serverSourcePath);
          if (stats.isDirectory()) {
            // 目录需要递归移动
            await this.recursiveMove(serverSourcePath, targetFile);
          } else {
            // 文件直接移动
            await fs.move(serverSourcePath, targetFile, { overwrite: false });
          }
          results.success.push({ item: item.name });
        } catch (err) {
          // 提供详细的错误信息
          let errorMessage = err.message || '未知错误';

          // 记录完整的错误信息用于调试
          console.error(`[移动失败] ${item.name}:`, {
            code: err.code,
            message: err.message,
            syscall: err.syscall,
            path: err.path,
            errno: err.errno,
            stack: err.stack
          });

          // 根据错误类型提供更友好的错误提示
          if (err.code === 'EEXIST') {
            errorMessage = '目标位置已存在同名文件/目录';
          } else if (err.code === 'ENOENT') {
            errorMessage = '源文件/目录不存在';
          } else if (err.code === 'EACCES' || err.code === 'EPERM') {
            errorMessage = '权限不足，无法访问文件';
          } else if (err.code === 'ENOSPC') {
            errorMessage = '磁盘空间不足';
          } else if (err.code === 'EISDIR' || err.code === 'ENOTDIR') {
            errorMessage = '源和目标类型不匹配（文件/目录）';
          } else if (err.code === 'BUSY') {
            errorMessage = '文件/目录被占用，无法移动';
          } else if (err.code === 'NOTEMPTY') {
            errorMessage = '源目录不为空，无法直接移动';
          } else if (err.message && err.message.includes('EEXIST')) {
            errorMessage = '目标位置已存在同名文件/目录';
          } else if (err.message && err.message.includes('ENOENT')) {
            errorMessage = '源文件/目录不存在';
          } else if (err.message && err.message.includes('NOTEMPTY')) {
            errorMessage = '源目录不为空，无法直接移动';
          }

          // 如果仍然是"未知错误"，使用原始错误消息
          if (errorMessage === '未知错误' && err.message) {
            errorMessage = err.message.substring(0, 100); // 限制长度
          }

          results.failed.push({
            item: item.name,
            reason: errorMessage
          });
        }
      }

      // 记录操作历史 (异步)
      setImmediate(async () => {
        try {
          const OperationHistoryService = require('../services/OperationHistoryService');
          const historyOperation = await OperationHistoryService.startOperation(
            req,
            'move',
            `批量移动 ${items.length} 个项目`,
            historyItems,
            {
              targetPath: clientTargetPath
            }
          );

          await OperationHistoryService.completeOperation(historyOperation._id, {
            success: results.success,
            failed: results.failed
          });
        } catch (historyError) {
          console.error('记录移动操作历史失败:', historyError);
        }
      });

      res.json({ success: true, results });
    } catch (error) {
      handleApiError(res, error, '批量移动');
    }
  }

  /**
   * 递归复制 (支持跨驱动器)
   */
  async recursiveCopy(src, dest) {
    const stats = await fs.stat(src);
    if (stats.isDirectory()) {
      await fs.ensureDir(dest);
      const items = await fs.readdir(src);
      for (const item of items) {
        await this.recursiveCopy(path.join(src, item), path.join(dest, item));
      }
    } else {
      await fs.copy(src, dest);
    }
  }

  /**
   * 递归移动目录 (支持跨驱动器)
   * @param {string} src - 源路径
   * @param {string} dest - 目标路径
   */
  async recursiveMove(src, dest) {
    const stats = await fs.stat(src);
    
    if (stats.isDirectory()) {
      // 如果是目录，先创建目标目录
      await fs.ensureDir(dest);
      
      // 递归移动所有内容
      const items = await fs.readdir(src);
      for (const item of items) {
        const srcItem = path.join(src, item);
        const destItem = path.join(dest, item);
        
        // 递归移动子项
        await this.recursiveMove(srcItem, destItem);
      }
      
      // 删除空的原目录
      await fs.rmdir(src);
    } else {
      // 如果是文件，直接移动
      await fs.move(src, dest, { overwrite: false });
    }
  }

  /**
   * 优化版批量删除实现
   */
  async batchDeleteOptimized(items, user, basePath, clientBasePath) {
    const successItems = [];
    const failedItems = [];
    const MAX_CONCURRENT = 5;

    for (let i = 0; i < items.length; i += MAX_CONCURRENT) {
      const batch = items.slice(i, i + MAX_CONCURRENT);
      const promises = batch.map(async (item) => {
        const itemPath = path.join(basePath, item.name);
        try {
          // 【改进】严格检查该项目的删除权限
          if (!hasPermission(user, 'delete', itemPath)) {
            throw new Error('无删除权限');
          }

          // 【新增】验证路径安全性
          if (!itemPath.startsWith(basePath)) {
            throw new Error('路径超出范围');
          }

          if (item.type === 'directory') {
            await this.optimizedDeleteDirectory(itemPath);
          } else {
            await fs.unlink(itemPath);
          }
          successItems.push({ ...item, path: path.join(clientBasePath, item.name) });
        } catch (err) {
          // 【改进】更详细的错误信息
          failedItems.push({ 
            name: item.name, 
            type: item.type,
            reason: err.message || '删除失败' 
          });
        }
      });
      await Promise.allSettled(promises);
    }
    return { successItems, failedItems };
  }

  /**
   * 优化删除目录 (使用系统命令加速)
   */
  optimizedDeleteDirectory(dirPath) {
    return new Promise((resolve, reject) => {
      const cmd = process.platform === 'win32' 
        ? `rd /s /q "${dirPath}"` 
        : `rm -rf "${dirPath}"`;
      
      exec(cmd, (error) => {
        if (error) {
          // 如果系统命令失败，回退到 fs-extra
          fs.remove(dirPath).then(resolve).catch(reject);
        } else {
          resolve();
        }
      });
    });
  }

  /**
   * 获取磁盘空间统计
   */
  async getSpaceStats(req, res) {
    try {
      const user = req.user;
      if (!user || user.role !== 'admin') return res.status(403).json({ error: '权限不足' });

      // 简单模拟，实际可使用 diskusage 等库
      res.json(successResponse({
        total: 1024 * 1024 * 1024 * 500, // 500GB
        used: 1024 * 1024 * 1024 * 200,  // 200GB
        free: 1024 * 1024 * 1024 * 300   // 300GB
      }));
    } catch (error) {
      handleApiError(res, error, '磁盘统计');
    }
  }

  /**
   * 清除系统缓存
   */
  async clearCache(req, res) {
    try {
      const user = req.user;
      if (!user || user.role !== 'admin') return res.status(403).json({ error: '权限不足' });

      const { cacheManager, permissionCache } = require('../middleware/performance');
      cacheManager.flushAll();
      permissionCache.cache.flushAll();

      res.json(successResponse(null, '系统缓存已成功清除'));
    } catch (error) {
      handleApiError(res, error, '清除缓存');
    }
  }

  /**
   * 获取应用配置
   */
  async getConfig(req, res) {
    try {
      const user = req.user;
      if (!user || user.role !== 'admin') return res.status(403).json({ error: '权限不足' });

      const configPath = path.join(__dirname, '../config/app.json');
      const config = await fs.readJson(configPath);
      res.json(successResponse(config));
    } catch (error) {
      handleApiError(res, error, '获取配置');
    }
  }

  /**
   * 获取批量下载ZIP信息
   */
  async getBatchDownloadZipInfo(req, res) {
    try {
      // 安全修复（2026-11-12）：此前该路由可匿名调用，且会递归统计整盘目录大小
      // （信息泄露 + IO DoS）。现在要求登录，并逐项校验 download 权限。
      const user = req.user;
      if (!user) {
        return res.status(401).json(successResponse(null, '未登录'));
      }
      const { items } = req.body || {};
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json(successResponse(null, '没有要评估的项目'));
      }

      let totalSize = 0;
      for (const item of items) {
        let serverPath;
        try {
          serverPath = pathManager.mapClientToServer(item.path, user);
        } catch (error) {
          continue;
        }
        if (!hasPermission(user, 'download', serverPath)) {
          continue;
        }
        if (await fs.pathExists(serverPath)) {
          const stats = await fs.stat(serverPath);
          totalSize += stats.isDirectory() ? await this.calculateDirectorySize(serverPath) : stats.size;
        }
      }

      const estimatedSize = Math.floor(totalSize * 0.75);
      res.json(successResponse({ totalSize: estimatedSize, originalSize: totalSize }));
    } catch (error) {
      handleApiError(res, error, '下载信息评估');
    }
  }

  /**
   * 批量下载ZIP
   *
   * 2026-11-12 修复（超大目录下载 net::ERR_FAILED）：
   * - 旧实现在「发送响应头之后」才递归遍历目录。资料盘上存在 54 万文件的目录，
   *   实测 75 秒响应仍未结束；浏览器 fetch 报 TypeError: Failed to fetch /
   *   net::ERR_FAILED，且因日志中间件挂在 res.on('finish')，服务端日志完全无记录。
   * - 现在把遍历、权限校验、总量预检全部前置到写响应头之前；超限返回明确 413，
   *   客户端断开时主动 abort，所有异常分支都保证响应收尾，不再悬挂。
   */
  async batchDownloadZip(req, res) {
    const user = req.user;
    if (!user) {
      return res.status(401).json(successResponse(null, '未登录'));
    }

    // 2026-11-26：兼容前端「隐藏 form + iframe」流式下载。
    // form 只能提交字符串字段，前端把 JSON 放在 payload 字段里；这里解析回对象。
    // 原 fetch(application/json) 调用方不受影响（body 无 payload 字段时走原逻辑）。
    let body = req.body || {};
    if (typeof body.payload === 'string') {
      try {
        body = JSON.parse(body.payload);
      } catch (parseError) {
        return res.status(400).json(successResponse(null, '下载参数格式错误'));
      }
    }
    const { items = [], currentPath = 'root', compressionLevel: _compressionLevel = 6 } = body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json(successResponse(null, '没有要下载的项目'));
    }
    const MAX_ITEMS = 1000;
    if (items.length > MAX_ITEMS) {
      return res.status(400).json(successResponse(null, `一次最多下载 ${MAX_ITEMS} 个项目`));
    }
    for (const item of items) {
      if (!item || !item.name) {
        return res.status(400).json(successResponse(null, '项目数据不完整（需要name字段）'));
      }
    }

    // ---------- 阶段一：预检（此阶段不写任何响应头） ----------
    let collected;
    try {
      collected = await this.collectArchiveEntries(items, user, currentPath);
    } catch (error) {
      console.error('[批量下载] 预检失败:', error);
      return res.status(500).json(successResponse(null, '下载预检失败: ' + error.message));
    }

    if (collected.limitHit) {
      return res.status(413).json(successResponse(null,
        `目录过大，无法一次性打包：${collected.limitHit}。请进入子目录分批下载。`));
    }
    if (collected.entries.length === 0) {
      return res.status(403).json(successResponse(null,
        `没有可下载的文件（${collected.skipped} 个项目因无权限或不存在被跳过）`));
    }

    // ---------- 阶段二：流式打包（此时才发响应头） ----------
    const validCompressionLevel = Math.max(1, Math.min(parseInt(_compressionLevel) || 3, 3));
    const archiver = require('archiver');
    const archive = archiver('zip', { zlib: { level: validCompressionLevel } });

    let settled = false;
    const endResponse = () => {
      if (settled || res.writableEnded || res.destroyed) return;
      settled = true;
      try { res.end(); } catch (_) { /* noop */ }
    };

    archive.on('error', err => {
      console.error('[批量下载] ZIP创建失败:', err);
      if (!res.headersSent) {
        settled = true;
        res.status(500).json(successResponse(null, 'ZIP文件创建失败'));
      } else {
        endResponse();
      }
    });
    archive.on('warning', err => {
      console.warn('[批量下载] 跳过文件:', err && err.message);
    });

    const timestamp = new Date().toISOString().replace(/[:-]/g, '').substring(0, 15);
    const dirName = currentPath === 'root' ? 'root' : currentPath.split('/').pop();
    const zipFileName = `${timestamp}_${dirName}.zip`;

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(zipFileName)}"`);
    // 不再手写 Transfer-Encoding，交给 Node 自行处理 chunked 与结束标记
    res.setHeader('X-Archive-Entries', String(collected.entries.length));

    // 客户端提前断开时立即停止打包，避免服务端继续空转消耗 USB 盘 IO
    res.on('close', () => {
      if (!res.writableFinished) {
        try { archive.abort(); } catch (_) { /* noop */ }
      }
    });

    archive.pipe(res);
    for (const entry of collected.entries) {
      archive.file(entry.serverPath, { name: entry.archivePath });
    }

    console.log(`[批量下载] 文件数=${collected.entries.length}, 总大小=${(collected.totalBytes / 1024 / 1024).toFixed(2)}MB, 跳过=${collected.skipped}`);

    try {
      await archive.finalize();
    } catch (error) {
      console.error('[批量下载] finalize失败:', error);
      if (!res.headersSent) {
        return res.status(500).json(successResponse(null, '批量下载失败: ' + error.message));
      }
      endResponse();
    }
  }

  /**
   * 打包前的条目收集：带文件数 / 总大小硬上限，达到上限立即停止遍历。
   * 返回 { entries, totalBytes, skipped, limitHit }，全过程不接触响应对象。
   */
  async collectArchiveEntries(items, user, currentPath) {
    // 上限可通过 compose 环境变量调整（见 docker-compose.yml / .env.example）
    const MAX_FILES = Math.max(1, parseInt(process.env.ZIP_MAX_FILES, 10) || 3000);
    const MAX_BYTES = Math.max(1, parseInt(process.env.ZIP_MAX_BYTES_MB, 10) || 1024) * 1024 * 1024;

    const entries = [];
    let totalBytes = 0;
    let skipped = 0;
    let limitHit = null;

    const addFile = (serverPath, archivePath, size) => {
      if (entries.length >= MAX_FILES) {
        limitHit = `文件数超过 ${MAX_FILES} 个`;
        return false;
      }
      if (totalBytes + size > MAX_BYTES) {
        limitHit = `总大小超过 ${Math.round(MAX_BYTES / 1024 / 1024)} MB`;
        return false;
      }
      entries.push({ serverPath, archivePath });
      totalBytes += size;
      return true;
    };

    const walk = async (serverPath, relPath) => {
      if (limitHit) return;
      let dirents;
      try {
        dirents = await fs.readdir(serverPath, { withFileTypes: true });
      } catch (error) {
        skipped++;
        return;
      }
      for (const dirent of dirents) {
        if (limitHit) return;
        const fullPath = path.join(serverPath, dirent.name);
        const rel = relPath ? `${relPath}/${dirent.name}` : dirent.name;
        if (!hasPermission(user, 'download', fullPath)) {
          skipped++;
          continue;
        }
        let stats;
        try {
          stats = await fs.stat(fullPath);
        } catch (error) {
          skipped++;
          continue;
        }
        if (stats.isDirectory()) {
          await walk(fullPath, rel);
        } else if (!addFile(fullPath, rel, stats.size)) {
          return;
        }
      }
    };

    for (const item of items) {
      if (limitHit) break;
      const clientPath = item.path || `${currentPath}/${item.name}`;
      let serverPath;
      try {
        serverPath = pathManager.mapClientToServer(clientPath, user);
      } catch (error) {
        skipped++;
        continue;
      }
      if (!hasPermission(user, 'download', serverPath)) {
        skipped++;
        continue;
      }
      let stats;
      try {
        stats = await fs.stat(serverPath);
      } catch (error) {
        skipped++;
        continue;
      }
      const archivePath = item.name || path.basename(serverPath);
      if (stats.isDirectory()) {
        await walk(serverPath, archivePath);
      } else if (!addFile(serverPath, archivePath, stats.size)) {
        break;
      }
    }

    return { entries, totalBytes, skipped, limitHit };
  }

  /**
   * 【改进】流式添加目录到档案 - 避免一次性加载所有文件，包含权限检查
   */
  async addDirectoryToArchiveStream(archive, dirPath, archivePath, user, maxFiles = 10000) {
    let fileCount = 0;

    const processDir = async (dir, relPath) => {
      if (fileCount >= maxFiles) return; // 防止无限添加

      try {
        const items = await fs.readdir(dir);
        
        for (const item of items) {
          if (fileCount >= maxFiles) break;

          const fullPath = path.join(dir, item);
          const archiveItemPath = relPath ? `${relPath}/${item}` : item;
          
          try {
            // 【改进】检查用户是否有权限访问该项目
            if (!hasPermission(user, 'download', fullPath)) {
              console.warn(`无权下载目录内文件: ${fullPath}, user: ${user.username}`);
              continue; // 跳过该文件
            }

            const stats = await fs.stat(fullPath);
            
            if (stats.isDirectory()) {
              // 递归处理子目录
              await processDir(fullPath, archiveItemPath);
            } else {
              // 添加文件
              archive.file(fullPath, { name: archiveItemPath });
              fileCount++;
            }
          } catch (e) {
            console.warn(`跳过无法访问的项目: ${fullPath}`);
          }
        }
      } catch (error) {
        console.error(`读取目录失败: ${dir}`, error.message);
      }
    };

    await processDir(dirPath, archivePath);
  }

  /**
   * 计算目录总大小 - 超优化版本（极低内存占用）
   */
  async calculateDirectorySize(dirPath, maxConcurrent = 5) {
    let size = 0;
    const visited = new Set(); // 防止符号链接循环
    const pendingDirs = [dirPath]; // 待处理目录队列
    
    // 限制同时处理的任务数，防止内存爆炸
    const semaphore = {
      count: 0,
      limit: maxConcurrent,
      async acquire() {
        while (this.count >= this.limit) {
          await new Promise(resolve => setImmediate(resolve));
        }
        this.count++;
      },
      release() {
        this.count--;
      }
    };

    // 处理单个目录
    const processSingleDir = async (dir) => {
      await semaphore.acquire();
      
      try {
        // 深度限制，防止无限递归
        const depth = dir.split(path.sep).length - dirPath.split(path.sep).length;
        if (depth > 15) {
          console.warn(`[目录大小计算] 深度超过限制: ${dir}`);
          return { dirSize: 0, subDirs: [] };
        }
        
        // 处理符号链接，防止循环
        try {
          const realPath = await fs.realpath(dir);
          if (visited.has(realPath)) {
            return { dirSize: 0, subDirs: [] };
          }
          visited.add(realPath);
        } catch (e) {
          return { dirSize: 0, subDirs: [] };
        }

        let dirSize = 0;
        const subDirs = [];
        
        try {
          const items = await fs.readdir(dir, { withFileTypes: true });
          
          // 分批处理，避免一次性加载所有文件信息
          const batchSize = 100;
          for (let i = 0; i < items.length; i += batchSize) {
            const batch = items.slice(i, i + batchSize);
            
            for (const item of batch) {
              const itemPath = path.join(dir, item.name);
              
              try {
                if (item.isDirectory()) {
                  subDirs.push(itemPath);
                } else {
                  // 对于文件，获取大小
                  const stats = await fs.stat(itemPath);
                  dirSize += stats.size;
                }
              } catch (e) {
                // 忽略单个文件的错误
              }
            }
            
            // 批次之间让出控制权，处理其他事件
            if (i + batchSize < items.length) {
              await new Promise(resolve => setImmediate(resolve));
            }
          }
        } catch (error) {
          console.warn(`[目录大小计算] 读取目录失败: ${dir}`, error.message);
        }
        
        return { dirSize, subDirs };
      } finally {
        semaphore.release();
      }
    };

    // 主循环：处理所有目录
    while (pendingDirs.length > 0) {
      // 取出一批目录进行处理
      const batchSize = Math.min(maxConcurrent, pendingDirs.length);
      const currentBatch = pendingDirs.splice(0, batchSize);
      
      // 并行处理当前批次
      const results = await Promise.all(
        currentBatch.map(dir => processSingleDir(dir))
      );
      
      // 累加大小，收集子目录
      for (const result of results) {
        size += result.dirSize;
        pendingDirs.push(...result.subDirs);
      }
      
      // 让出控制权，防止阻塞事件循环
      if (pendingDirs.length > 0) {
        await new Promise(resolve => setImmediate(resolve));
      }
    }

    return size;
  }

  /**
   * 检查解压冲突
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async checkExtractConflict(req, res) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json(successResponse(null, '未登录'));
      }

      const { archivePath, targetPath, createNewDir } = req.body;

      if (!archivePath) {
        return res.status(400).json(successResponse(null, '压缩包路径不能为空'));
      }

      // 解码路径
      let decodedArchivePath;
      try {
        decodedArchivePath = decodeURIComponent(archivePath);
      } catch (e) {
        return res.status(400).json(successResponse(null, '无效的压缩包路径格式'));
      }

      // 映射到服务器路径
      const serverArchivePath = pathManager.mapClientToServer(decodedArchivePath, user);

      if (!serverArchivePath) {
        return res.status(400).json(successResponse(null, '无效的压缩包路径'));
      }

      // 确定目标目录
      const currentDirPath = path.dirname(serverArchivePath);
      let targetDirPath = currentDirPath;

      if (createNewDir && targetPath) {
        targetDirPath = path.join(currentDirPath, targetPath);
      }

      // 检查目标目录是否存在
      const hasConflict = await fs.pathExists(targetDirPath);

      if (hasConflict) {
        // 获取已存在的文件列表
        let existingFiles = [];
        try {
          const items = await fs.readdir(targetDirPath);
          existingFiles = items.slice(0, 20); // 只返回前20个
        } catch (error) {
          logger.warn('读取目标目录失败:', error);
        }

        return res.json(successResponse({
          hasConflict: true,
          targetDir: path.basename(targetDirPath),
          existingFiles: existingFiles
        }, '检测到冲突'));
      }

      res.json(successResponse({
        hasConflict: false,
        targetDir: path.basename(targetDirPath)
      }, '无冲突'));
    } catch (error) {
      logger.error('检查解压冲突失败:', error);
      return handleApiError(res, error, '检查解压冲突');
    }
  }

  /**
   * 解压缩文件
   * @param {Object} req - 请求对象
   * @param {Object} res - 响应对象
   */
  async extract(req, res) {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json(successResponse(null, '未登录'));
      }

      const { archivePath, targetPath, createNewDir, mode, newDirName, progressId: clientProgressId } = req.body;

      if (!archivePath) {
        return res.status(400).json(successResponse(null, '压缩包路径不能为空'));
      }

      // 解码路径
      let decodedArchivePath;
      try {
        decodedArchivePath = decodeURIComponent(archivePath);
      } catch (e) {
        return res.status(400).json(successResponse(null, '无效的压缩包路径格式'));
      }

      // 映射到服务器路径
      const serverArchivePath = pathManager.mapClientToServer(decodedArchivePath, user);

      if (!serverArchivePath) {
        return res.status(400).json(successResponse(null, '无效的压缩包路径'));
      }

      // 检查文件是否存在
      if (!await fs.pathExists(serverArchivePath)) {
        return res.status(404).json(successResponse(null, '压缩包文件不存在'));
      }

      // 检查文件权限
      if (!hasPermission(user, 'download', serverArchivePath)) {
        return res.status(403).json(successResponse(null, '无权访问该压缩包'));
      }

      // 检查压缩格式
      const archiveName = path.basename(serverArchivePath);
      const supportedFormats = ['.zip', '.rar', '.tar.gz', '.tgz', '.7z'];
      const isSupported = supportedFormats.some(ext => archiveName.toLowerCase().endsWith(ext));

      if (!isSupported) {
        return res.status(400).json(successResponse(null, '不支持的压缩格式'));
      }

      // 确定解压目标路径
      const currentDirPath = path.dirname(serverArchivePath);
      let targetDirPath = currentDirPath;

      if (createNewDir && targetPath) {
        // 如果是重命名模式，使用新的目录名
        if (mode === 'rename' && newDirName) {
          targetDirPath = path.join(currentDirPath, newDirName);
        } else {
          // 覆盖模式，使用原始目录名
          targetDirPath = path.join(currentDirPath, targetPath);
        }
      }

      // 处理目录名冲突（重命名模式）
      if (mode === 'rename' && await fs.pathExists(targetDirPath)) {
        let counter = 1;
        const baseDir = targetDirPath;
        while (await fs.pathExists(targetDirPath)) {
          targetDirPath = `${baseDir}-${counter}`;
          counter++;
        }
      }

      // 确保目标目录存在
      await fs.ensureDir(targetDirPath);

      // 检查写入权限
      if (!hasPermission(user, 'upload', targetDirPath)) {
        return res.status(403).json(successResponse(null, '无权在目标目录解压'));
      }

      // 解压缩文件
      logger.info(`[解压缩] 开始解压: ${serverArchivePath} -> ${targetDirPath}`);

      // 使用客户端提供的progressId，如果没有则生成新的
      const progressId = clientProgressId || `extract_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const progressCallback = (progress) => {
        // 通过 EventEmitter 发送进度（如果存在）
        if (req.app.locals.progressEmitter) {
          req.app.locals.progressEmitter.emit('extract-progress', {
            progressId,
            ...progress
          });
        }
      };

      const extractResult = await this.extractArchive(serverArchivePath, targetDirPath, progressCallback);

      logger.info(`[解压缩] 解压完成: ${extractResult.extractedCount} 个文件`);

      // 记录操作历史
      try {
        await OperationHistoryService.createOperation({
          username: user.username,
          operationType: 'extract',
          operationDescription: `解压缩: ${archiveName}`,
          sourcePath: decodedArchivePath,
          targetPath: createNewDir ? `${path.dirname(decodedArchivePath)}/${path.basename(targetDirPath)}` : path.dirname(decodedArchivePath),
          itemCount: extractResult.extractedCount,
          successCount: extractResult.extractedCount,
          failedCount: 0,
          items: [{
            name: archiveName,
            type: 'file',
            path: decodedArchivePath,
            size: extractResult.totalSize
          }],
          metadata: {
            extractedCount: extractResult.extractedCount,
            totalSize: extractResult.totalSize,
            targetPath: createNewDir ? path.basename(targetDirPath) : '当前目录',
            mode: mode || 'overwrite'
          }
        });
      } catch (historyError) {
        logger.error('记录解压缩操作历史失败:', historyError);
      }

      // 发送完成事件
      if (req.app.locals.progressEmitter) {
        req.app.locals.progressEmitter.emit('extract-complete', {
          progressId,
          progress: 100,
          status: '解压缩完成！',
          extractedCount: extractResult.extractedCount,
          totalSize: extractResult.totalSize
        });
      }
      
      res.json(successResponse({
        extractedCount: extractResult.extractedCount,
        totalSize: extractResult.totalSize,
        targetPath: createNewDir ? path.basename(targetDirPath) : '当前目录',
        progressId  // 返回进度ID用于前端监听
      }, '解压缩成功'));
    } catch (error) {
      logger.error('解压缩失败:', error);
      return handleApiError(res, error, '解压缩');
    }
  }

  /**
   * 执行解压缩操作
   * @param {string} archivePath - 压缩包路径
   * @param {string} targetDir - 目标目录
   * @param {Function} progressCallback - 进度回调函数
   * @returns {Promise<Object>} 解压缩结果
   */
  async extractArchive(archivePath, targetDir, progressCallback) {
    const ext = path.extname(archivePath).toLowerCase();
    const basename = path.basename(archivePath);

    // 处理 .tar.gz 双重扩展名
    if (basename.toLowerCase().endsWith('.tar.gz')) {
      return await this.extractTarGz(archivePath, targetDir, progressCallback);
    }

    switch (ext) {
      case '.zip':
        return await this.extractZip(archivePath, targetDir, progressCallback);
      case '.rar':
        return await this.extractRar(archivePath, targetDir, progressCallback);
      case '.tgz':
        return await this.extractTarGz(archivePath, targetDir, progressCallback);
      case '.gz':
        return await this.extractTarGz(archivePath, targetDir, progressCallback);
      case '.7z':
        return await this.extract7z(archivePath, targetDir, progressCallback);
      default:
        throw new Error('不支持的压缩格式');
    }
  }

  /**
   * 解压缩ZIP文件（带进度回调）
   */
  async extractZip(zipPath, targetDir, progressCallback) {
    const AdmZip = require('adm-zip');
    const fs = require('fs-extra');
    const path = require('path');

    console.log(`[解压缩] 开始解压ZIP: ${zipPath}`);

    try {
      // 确保目标目录存在
      fs.ensureDirSync(targetDir);

      // 使用 adm-zip 解压
      const zip = new AdmZip(zipPath);
      
      // 获取所有条目
      const entries = zip.getEntries();
      const fileEntries = entries.filter(entry => !entry.isDirectory);
      
      console.log(`[解压缩] ZIP包含 ${entries.length} 个条目，其中 ${fileEntries.length} 个文件`);

      let extractedCount = 0;
      let totalSize = 0;
      const totalFiles = fileEntries.length;

      // 批量提取文件（提高性能）
      const batchSize = 50; // 每批处理50个文件
      for (let i = 0; i < totalFiles; i += batchSize) {
        const batch = fileEntries.slice(i, i + batchSize);
        
        // 批量创建所有需要的目录
        const dirsToCreate = new Set();
        for (const entry of batch) {
          const _entryPath = path.join(targetDir, entry.entryName);
          dirsToCreate.add(path.dirname(_entryPath));
        }
        
        // 并发创建目录
        await Promise.all(Array.from(dirsToCreate).map(dir => fs.ensureDir(dir)));

        // 批量提取文件
        for (const entry of batch) {
          // 提取文件 - 修复参数顺序，第一个参数是entry，第二个是目标目录，第三个是覆盖选项
          zip.extractEntryTo(entry, targetDir, true, true);
          
          extractedCount++;
          totalSize += entry.header.size || 0;
          
          // 调用进度回调
          if (progressCallback && typeof progressCallback === 'function') {
            const progress = Math.round((extractedCount / totalFiles) * 100);
            progressCallback({
              progress,
              extractedCount,
              totalFiles,
              currentFile: entry.entryName,
              totalSize
            });
          }
        }
      }

      console.log(`[解压缩] ZIP解压完成: ${extractedCount} 个文件, 总大小: ${totalSize} 字节`);
      
      return { extractedCount, totalSize };
    } catch (error) {
      console.error('[解压缩] ZIP解压失败:', error);
      throw error;
    }
  }

  /**
   * 解压缩RAR文件
   */
  async extractRar(rarPath, targetDir, progressCallback) {
    const { exec } = require('child_process');
    return new Promise((resolve, reject) => {
      let extractedCount = 0;
      let totalSize = 0;

      // Windows: 使用 unrar
      // Linux: 使用 unrar-free 或 unrar
      const cmd = process.platform === 'win32'
        ? `"/mnt/usb-archive/Program Files\\WinRAR\\UnRAR.exe" x -y "${rarPath}" "${targetDir}"`
        : `unrar x -y "${rarPath}" "${targetDir}"`;

      exec(cmd, (error, stdout, stderr) => {
        if (error) {
          // 如果unrar不可用，尝试使用node-unrarjs
          this.extractRarWithNode(rarPath, targetDir, progressCallback)
            .then(resolve)
            .catch(reject);
        } else {
          // 解析输出获取文件数量
          const output = stdout + stderr;
          extractedCount = (output.match(/Extracting/gi) || []).length;

          resolve({ extractedCount, totalSize });
        }
      });
    });
  }

  /**
   * 使用node-unrar-js解压缩RAR
   */
  async extractRarWithNode(rarPath, targetDir, progressCallback) {
    const { logger } = require('../utils/logger');
    try {
      const unrarjs = require('node-unrar-js');
  await unrarjs.createExtractorFromFile({ file: rarPath, targetPath: targetDir });

      let extractedCount = 0;
      let totalSize = 0;

      // 统计解压的文件
      const files = await fs.readdir(targetDir, { recursive: true });
      extractedCount = files.filter(f => f && !f.includes('.DS_Store')).length;

      if (progressCallback) {
        progressCallback({ progress: 100, extractedCount, totalFiles: extractedCount });
      }

      return { extractedCount, totalSize };
    } catch (error) {
      logger.warn('node-unrar-js解压失败，尝试其他方式:', error.message);

      // 最后的降级方案：尝试使用7zip
      return await this.extract7z(rarPath, targetDir, progressCallback);
    }
  }

  /**
   * 解压缩TAR.GZ文件
   */
  async extractTarGz(tgzPath, targetDir, _progressCallback) {
    const zlib = require('zlib');
    const tar = require('tar');

    const gzip = zlib.createGunzip();
    const extract = tar.extract({ cwd: targetDir });

    await new Promise((resolve, reject) => {
      fs.createReadStream(tgzPath)
        .pipe(gzip)
        .pipe(extract)
        .on('finish', resolve)
        .on('error', reject);
    });

    // 统计解压的文件
    const files = await fs.readdir(targetDir);
    const extractedCount = files.length;
    let totalSize = 0;

    for (const file of files) {
      try {
        const stat = await fs.stat(path.join(targetDir, file));
        if (stat.isFile()) {
          totalSize += stat.size;
        }
      } catch (e) {
        // 忽略错误
      }
    }

    return { extractedCount, totalSize };
  }

  /**
   * 解压缩7Z文件
   */
  async extract7z(sevenzPath, targetDir, progressCallback) {
    const { exec } = require('child_process');
    return new Promise((resolve, reject) => {
      let extractedCount = 0;
      let totalSize = 0;

      // Windows: 使用 7-Zip
      // Linux: 使用 7z
      const cmd = process.platform === 'win32'
        ? `"/mnt/usb-archive/Program Files\\7-Zip\\7z.exe" x -y "${sevenzPath}" "-o${targetDir}"`
        : `7z x -y "${sevenzPath}" "-o${targetDir}"`;

      exec(cmd, (error, stdout, stderr) => {
        if (error) {
          // 如果7z不可用，尝试使用node-7z
          this.extract7zWithNode(sevenzPath, targetDir, progressCallback)
            .then(resolve)
            .catch(reject);
        } else {
          // 解析输出获取文件数量
          const output = stdout + stderr;
          extractedCount = (output.match(/Extracting/gi) || []).length;

          resolve({ extractedCount, totalSize });
        }
      });
    });
  }

  /**
   * 使用7zip-min解压缩
   */
  async extract7zWithNode(sevenzPath, targetDir, progressCallback) {
    const { logger } = require('../utils/logger');
    try {
      const sevenZip = require('7zip-min');
      await new Promise((resolve, reject) => {
        sevenZip.unpack(sevenzPath, targetDir, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });

      // 统计解压的文件
      const files = await fs.readdir(targetDir, { recursive: true });
      const extractedCount = files.filter(f => f && !f.includes('.DS_Store')).length;
      let totalSize = 0;

      if (progressCallback) {
        progressCallback({ progress: 100, extractedCount, totalFiles: extractedCount });
      }

      return { extractedCount, totalSize };
    } catch (error) {
      logger.warn('7zip-min解压失败:', error.message);
      throw new Error('需要安装7-Zip才能解压.7z文件');
    }
  }

  /**
   * 获取唯一的文件路径（处理冲突）
   */
  async getUniquePath(filePath) {
    if (!await fs.pathExists(filePath)) {
      return filePath;
    }

    const parsed = path.parse(filePath);
    let counter = 1;

    while (await fs.pathExists(filePath)) {
      const newPath = path.join(parsed.dir, `${parsed.name}(${counter})${parsed.ext}`);
      if (!await fs.pathExists(newPath)) {
        filePath = newPath;
        break;
      }
      counter++;
    }

    return filePath;
  }
}

module.exports = new FileController();








