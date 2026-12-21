/**
 * 目录管理路由 - 管理员专用
 * 提供目录配置的动态管理功能
 */

const express = require('express');
const router = express.Router();
const fs = require('fs-extra');
const path = require('path');
const pathManager = require('../utils/path-manager');

// 管理员权限检查中间件
const requireAdmin = (req, res, next) => {
  console.log(`[权限检查] 认证状态: ${req.isAuthenticated()}, 用户角色: ${req.user?.role}, 请求方法: ${req.method}, 路径: ${req.path}`);
  
  if (req.isAuthenticated() && req.user.role === 'admin') {
    console.log('[权限检查] ✅ 权限验证通过');
    return next();
  }
  
  console.log('[权限检查] ❌ 权限验证失败');
  res.status(403).json({ error: '权限不足' });
};

// 目录管理页面
router.get('/manage', requireAdmin, (req, res) => {
  res.render('directory-management', { user: req.user });
});

// 获取所有目录配置
router.get('/config', requireAdmin, (req, res) => {
  try {
    const config = {
      directoryMappings: pathManager.getAllDirectoryMappings(),
      settings: pathManager.config.settings || {}
    };
    res.json(config);
  } catch (error) {
    console.error('获取目录配置失败:', error);
    res.status(500).json({ error: '获取目录配置失败' });
  }
});

// 添加新的目录映射
router.post('/config', requireAdmin, (req, res) => {
  try {
    const { key, path: dirPath, displayName, icon, color, description, type } = req.body;
    
    if (!key || !dirPath) {
      return res.status(400).json({ error: '目录标识和路径不能为空' });
    }

    // 验证路径格式
    if (!pathManager.isValidPath(dirPath)) {
      return res.status(400).json({ error: '目录路径格式无效' });
    }

    // 验证标识符格式
    if (!/^[a-zA-Z0-9_-]+$/.test(key)) {
      return res.status(400).json({ error: '目录标识符只能包含字母、数字、下划线和连字符' });
    }

    // 检查标识符是否已存在
    const existingMappings = pathManager.getAllDirectoryMappings();
    if (existingMappings[key]) {
      return res.status(400).json({ error: '目录标识符已存在' });
    }

    // 添加新的目录映射
    const newMapping = {
      path: dirPath,
      displayName: displayName || key,
      icon: icon || '📁',
      color: color || '#6c757d',
      description: description || '自定义目录',
      type: type || 'custom'
    };

    // 更新配置文件
    const configPath = path.join(__dirname, '../config/directories.json');
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    config.directoryMappings[key] = newMapping;
    
    // 验证配置
    const validation = pathManager.validateConfig(config);
    if (!validation.valid) {
      return res.status(400).json({ 
        error: '配置验证失败', 
        details: validation.errors 
      });
    }

    // 保存配置
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
    
    // 重新加载路径管理器
    pathManager.reloadConfig();
    
    // 自动创建目录（如果启用）
    if (pathManager.config.settings.autoCreateMissing) {
      fs.ensureDir(dirPath);
    }

    res.json({ 
      success: true, 
      message: '目录配置添加成功',
      mapping: { key, ...newMapping }
    });
    
  } catch (error) {
    console.error('添加目录配置失败:', error);
    res.status(500).json({ error: '添加目录配置失败' });
  }
});

// 更新目录映射
router.put('/config/:key', requireAdmin, (req, res) => {
  try {
    console.log(`[PUT] 更新目录配置请求: key=${req.params.key}`, {
      body: req.body,
      params: req.params,
      query: req.query
    });
    
    const { key } = req.params;
    const { path: dirPath, displayName, icon, color, description, type } = req.body;

    // 不能修改root目录
    if (key === 'root') {
      return res.status(400).json({ error: '不能修改根目录配置' });
    }

    // 验证路径格式（如果提供）
    if (dirPath && !pathManager.isValidPath(dirPath)) {
      return res.status(400).json({ error: '目录路径格式无效' });
    }

    // 获取现有配置
    const configPath = path.join(__dirname, '../config/directories.json');
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    
    if (!config.directoryMappings[key]) {
      return res.status(404).json({ error: '目录配置不存在' });
    }

    // 更新配置
    const existing = config.directoryMappings[key];
    config.directoryMappings[key] = {
      path: dirPath || existing.path,
      displayName: displayName || existing.displayName,
      icon: icon || existing.icon,
      color: color || existing.color,
      description: description || existing.description,
      type: type || existing.type
    };

    // 验证配置
    const validation = pathManager.validateConfig(config);
    if (!validation.valid) {
      return res.status(400).json({ 
        error: '配置验证失败', 
        details: validation.errors 
      });
    }

    // 保存配置
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
    
    // 重新加载路径管理器
    pathManager.reloadConfig();

    res.json({ 
      success: true, 
      message: '目录配置更新成功',
      mapping: config.directoryMappings[key]
    });
    
  } catch (error) {
    console.error('更新目录配置失败:', error);
    res.status(500).json({ error: '更新目录配置失败' });
  }
});

// 删除目录映射
router.delete('/config/:key', requireAdmin, (req, res) => {
  try {
    console.log(`[DELETE] 删除目录配置请求: key=${req.params.key}`, {
      params: req.params,
      body: req.body
    });
    
    const { key } = req.params;

    // 不能删除root目录
    if (key === 'root') {
      return res.status(400).json({ error: '不能删除根目录配置' });
    }

    // 获取配置
    const configPath = path.join(__dirname, '../config/directories.json');
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    
    if (!config.directoryMappings[key]) {
      return res.status(404).json({ error: '目录配置不存在' });
    }

    // 删除配置
    delete config.directoryMappings[key];

    // 验证配置
    const validation = pathManager.validateConfig(config);
    if (!validation.valid) {
      return res.status(400).json({ 
        error: '配置验证失败', 
        details: validation.errors 
      });
    }

    // 保存配置
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
    
    // 重新加载路径管理器
    pathManager.reloadConfig();

    res.json({ 
      success: true, 
      message: '目录配置删除成功'
    });
    
  } catch (error) {
    console.error('删除目录配置失败:', error);
    res.status(500).json({ error: '删除目录配置失败' });
  }
});

// 验证目录配置
router.post('/validate', requireAdmin, (req, res) => {
  try {
    const { config } = req.body;
    
    if (!config) {
      return res.status(400).json({ error: '配置数据不能为空' });
    }

    const validation = pathManager.validateConfig(config);
    
    res.json({
      valid: validation.valid,
      errors: validation.errors || [],
      warnings: validation.warnings || []
    });
    
  } catch (error) {
    console.error('验证目录配置失败:', error);
    res.status(500).json({ error: '验证目录配置失败' });
  }
});

// 重载目录配置
router.post('/reload', requireAdmin, (req, res) => {
  try {
    pathManager.reloadConfig();
    res.json({ 
      success: true, 
      message: '目录配置重载成功' 
    });
  } catch (error) {
    console.error('重载目录配置失败:', error);
    res.status(500).json({ error: '重载目录配置失败' });
  }
});

// 获取目录统计信息
router.get('/stats', requireAdmin, (req, res) => {
  try {
    const directoryMappings = pathManager.getAllDirectoryMappings();
    const stats = {
      totalDirectories: Object.keys(directoryMappings).length,
      existingDirectories: 0,
      totalSize: 0,
      directoryDetails: []
    };

    for (const [key, info] of Object.entries(directoryMappings)) {
      const dirPath = info.path;
      const exists = fs.existsSync(dirPath);
      
      let size = 0;
      let fileCount = 0;
      let folderCount = 0;
      
      if (exists) {
        try {
          const files = fs.readdirSync(dirPath);
          files.forEach(file => {
            const filePath = path.join(dirPath, file);
            const stats = fs.statSync(filePath);
            if (stats.isFile()) {
              size += stats.size;
              fileCount++;
            } else if (stats.isDirectory()) {
              folderCount++;
            }
          });
          stats.existingDirectories++;
          stats.totalSize += size;
        } catch (error) {
          console.warn(`无法读取目录 ${dirPath}:`, error.message);
        }
      }
      
      stats.directoryDetails.push({
        key,
        path: dirPath,
        displayName: info.displayName,
        exists,
        size,
        fileCount,
        folderCount,
        type: info.type
      });
    }

    res.json(stats);
    
  } catch (error) {
    console.error('获取目录统计失败:', error);
    res.status(500).json({ error: '获取目录统计失败' });
  }
});

module.exports = router;