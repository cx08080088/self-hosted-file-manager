/**
 * Multer 上传配置中心
 */
const multer = require('multer');
const path = require('path');
const fs = require('fs-extra');
const { smartFixFilename } = require('../final-chinese-filename-fix-code');

// 统一上传目录
const UPLOAD_DIR = path.join(__dirname, '../uploads');

// 确保目录存在
fs.ensureDirSync(UPLOAD_DIR);

// 配置存储引擎
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    try {
      // 使用智能修复功能处理中文文件名
      let fixed = smartFixFilename(file.originalname);
      console.log(`[Multer] 文件名修复: ${file.originalname} -> ${fixed}`);
      cb(null, fixed);
    } catch (error) {
      console.error('[Multer] 文件名处理失败:', error);
      // 降级处理
      const ext = path.extname(file.originalname) || '';
      const baseName = path.basename(file.originalname, ext);
      cb(null, (baseName || 'upload') + '_' + Date.now() + ext);
    }
  }
});

// 统一上传限制
const uploadConfig = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    // 可以在此添加文件类型过滤逻辑
    cb(null, true);
  },
  limits: {
    fileSize: 2048 * 1024 * 1024, // 2GB
    files: 1000,                // 最多同时上传1000个文件
    fields: 1000,               // 表单字段数
    fieldNameSize: 100,         // 字段名大小
    fieldSize: 512 * 1024,      // 字段值大小 512KB
    buffer_size: 64 * 1024      // 缓冲区大小
  }
});

module.exports = {
  upload: uploadConfig,
  UPLOAD_DIR: UPLOAD_DIR
};
