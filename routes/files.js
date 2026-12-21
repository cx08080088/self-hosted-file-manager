const express = require('express');
const router = express.Router();
// path and fs not used directly in this router; keep router lean

// 导入控制器
const fileController = require('../controllers/FileController');
const directoryController = require('../controllers/DirectoryController');
const searchController = require('../controllers/SearchController');

// 配置统一的上传中间件
const uploadMiddleware = fileController.upload.array('files', 2000);

// 文件管理主页
router.get('/', (req, res) => {
  const user = req.user || { username: 'guest', role: 'guest' };
  res.render('files', { user: user });
});

// 目录操作
router.get('/tree', (req, res) => directoryController.getDirectoryTree(req, res));
router.get('/list', (req, res) => directoryController.getDirectoryList(req, res));
router.post('/create-folder', (req, res) => directoryController.createFolder(req, res));
router.get('/friendly-roots', (req, res) => directoryController.getFriendlyRoots(req, res));
router.get('/browsable-directories', (req, res) => directoryController.getBrowsableDirectories(req, res));

// 搜索操作
router.get('/quick-search', (req, res) => searchController.quickSearch(req, res));
router.get('/search', (req, res) => searchController.searchFiles(req, res));
router.get('/search-stream', (req, res) => searchController.streamSearch(req, res));

// 文件操作
router.post('/upload', (req, res) => {
  uploadMiddleware(req, res, (err) => {
    if (err) {
      const { successResponse } = require('../middleware/error-handler');
      return res.status(400).json(successResponse(null, '文件上传失败: ' + err.message));
    }
    return fileController.uploadFiles(req, res);
  });
});
router.get('/download', (req, res) => fileController.downloadFile(req, res));
router.get('/preview', (req, res) => fileController.previewFile(req, res));  // 预览（与下载同鉴权，inline/转换渲染）
router.post('/delete', (req, res) => fileController.deleteItems(req, res));
router.post('/delete-items', (req, res) => fileController.deleteItems(req, res));  // 批量删除（别名）
router.post('/rename', (req, res) => fileController.renameItem(req, res));
router.get('/details', (req, res) => fileController.getFileDetails(req, res));

// 批量操作
router.post('/batch-copy', (req, res) => fileController.batchCopy(req, res));
router.post('/batch-move', (req, res) => fileController.batchMove(req, res));
router.post('/batch-download-zip-info', (req, res) => fileController.getBatchDownloadZipInfo(req, res));
router.post('/batch-download-zip', (req, res) => fileController.batchDownloadZip(req, res));

// 解压缩操作
router.post('/check-extract-conflict', (req, res) => fileController.checkExtractConflict(req, res));
router.post('/extract', (req, res) => fileController.extract(req, res));

// 归档操作
router.post('/evaluate-archive', (req, res) => fileController.evaluateArchive(req, res));
router.post('/archive', (req, res) => fileController.archive(req, res));
router.get('/archive-permissions', (req, res) => fileController.getArchivePermissions(req, res));

// 任务管理
router.get('/tasks', (req, res) => fileController.getTasks(req, res));
// 注意：以下具体路径必须放在 :taskId 通配路由之前，避免被通配吞掉
router.get('/tasks/matching', (req, res) => fileController.findMatchingTask(req, res));
router.get('/tasks/:taskId', (req, res) => fileController.getTaskDetails(req, res));
router.get('/tasks/:taskId/results', (req, res) => fileController.getSearchTaskResults(req, res));
router.post('/tasks/search', (req, res) => fileController.createSearchTask(req, res));
router.post('/tasks/archive', (req, res) => fileController.createArchiveTask(req, res));
router.delete('/tasks/:taskId', (req, res) => fileController.deleteTask(req, res));

// 系统信息
router.get('/permissions', (req, res) => {
  const { getBrowsableDirectories } = require('../utils/permissions');
  const user = req.user;
  if (!user) return res.status(401).json({ error: '未登录' });
  
  // 转换权限对象为前端所需的格式
  const canUpload = user.role === 'admin' || (user.permissions && user.permissions.upload && user.permissions.upload.length > 0);
  const canDownload = user.role === 'admin' || (user.permissions && user.permissions.download && user.permissions.download.length > 0);
  const canDelete = user.role === 'admin' || (user.permissions && user.permissions.delete && user.permissions.delete.length > 0);
  const canCreateFolder = user.role === 'admin' || (user.permissions && user.permissions.createFolder && user.permissions.createFolder.length > 0);
  const canRename = user.role === 'admin' || (user.permissions && user.permissions.rename && user.permissions.rename.length > 0);
  const canModify = user.role === 'admin' || (user.permissions && user.permissions.modify && user.permissions.modify.length > 0);
  const canArchive = user.role === 'admin' || (user.permissions && user.permissions.archive && user.permissions.archive.length > 0);
  
  res.json({
    user: user.username,
    role: user.role,
    permissions: user.permissions,
    rootPath: user.rootPath,
    browsableDirectories: getBrowsableDirectories(user),
    // 前端所需的转换后的权限字段
    canUpload: canUpload,
    canDownload: canDownload,
    canDelete: canDelete,
    canCreateFolder: canCreateFolder,
    canRename: canRename,
    canModify: canModify,
    canArchive: canArchive,
    // 具体的权限路径列表
    uploadPaths: user.permissions && user.permissions.upload ? user.permissions.upload : [],
    downloadPaths: user.permissions && user.permissions.download ? user.permissions.download : [],
    deletePaths: user.permissions && user.permissions.delete ? user.permissions.delete : [],
    createFolderPaths: user.permissions && user.permissions.createFolder ? user.permissions.createFolder : [],
    renamePaths: user.permissions && user.permissions.rename ? user.permissions.rename : [],
    modifyPaths: user.permissions && user.permissions.modify ? user.permissions.modify : [],
    archivePaths: user.permissions && user.permissions.archive ? user.permissions.archive : []
  });
});

router.get('/config', (req, res) => fileController.getConfig(req, res));
router.get('/space-stats', (req, res) => fileController.getSpaceStats(req, res));
router.post('/clear-cache', (req, res) => fileController.clearCache(req, res));

module.exports = router;
