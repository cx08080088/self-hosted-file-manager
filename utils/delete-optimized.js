// 多目录删除问题的修复方案
// 问题：选中多个目录删除时服务器断开连接

const fs = require('fs-extra');
const path = require('path');
const { hasPermission } = require('./permissions');

// 异步删除函数，避免阻塞
async function asyncRemoveDir(dirPath) {
  console.log('异步删除目录:', dirPath);
  
  try {
    // 使用异步删除避免阻塞
    await fs.remove(dirPath);
    console.log('异步删除成功:', dirPath);
    return true;
  } catch (error) {
    console.log('异步删除失败:', { dirPath, error: error.message });
    return false;
  }
}

// 异步执行命令，避免阻塞
async function asyncExecCommand(command) {
  return new Promise((resolve, reject) => {
    const { exec } = require('child_process');
    const timeout = setTimeout(() => {
      reject(new Error('命令执行超时'));
    }, 10000); // 10秒超时

    exec(command, { 
      encoding: 'utf8',
      timeout: 10000,
      maxBuffer: 1024 * 1024 // 1MB缓冲区
    }, (error, stdout, stderr) => {
      clearTimeout(timeout);
      if (error) {
        reject(error);
      } else {
        resolve({ stdout, stderr });
      }
    });
  });
}

// 优化的目录删除函数
async function optimizedDeleteDirectory(dirPath) {
  console.log('开始优化删除目录:', dirPath);
  
  try {
    // 检查目录是否存在
    if (!fs.existsSync(dirPath)) {
      console.log('目录不存在:', dirPath);
      return { success: true, message: '目录不存在' };
    }

    // 检查目录权限
    try {
      await fs.access(dirPath, fs.constants.W_OK);
    } catch (accessError) {
      return { 
        success: false, 
        error: `目录无写权限: ${accessError.message}` 
      };
    }

    // 记录开始时间
    const startTime = Date.now();
    
    // 尝试多种删除方法，但都使用异步方式
    let deleteSuccess = false;
    let lastError = null;
    const methods = [];

    // 方法1: 异步 fs.remove
    try {
      console.log('尝试方法1: 异步 fs.remove');
      methods.push('fs.remove');
      await fs.remove(dirPath);
      deleteSuccess = true;
      console.log('方法1成功');
    } catch (error) {
      console.log('方法1失败:', error.message);
      lastError = error;
    }

    // 方法2: 异步 rimraf
    if (!deleteSuccess) {
      try {
        console.log('尝试方法2: 异步 rimraf');
        methods.push('rimraf');
        const rimraf = require('rimraf');
        await new Promise((resolve, reject) => {
          rimraf(dirPath, (error) => {
            if (error) reject(error);
            else resolve();
          });
        });
        deleteSuccess = true;
        console.log('方法2成功');
      } catch (error) {
        console.log('方法2失败:', error.message);
        lastError = error;
      }
    }

    // 方法3: 异步 CMD 删除
    if (!deleteSuccess) {
      try {
        console.log('尝试方法3: 异步 CMD 删除');
        methods.push('cmd');
        await asyncExecCommand(`rd /s /q "${dirPath}"`);
        deleteSuccess = true;
        console.log('方法3成功');
      } catch (error) {
        console.log('方法3失败:', error.message);
        lastError = error;
      }
    }

    // 方法4: 异步 PowerShell 删除
    if (!deleteSuccess) {
      try {
        console.log('尝试方法4: 异步 PowerShell 删除');
        methods.push('powershell');
        await asyncExecCommand(`powershell "Remove-Item -Path '${dirPath}' -Recurse -Force"`);
        deleteSuccess = true;
        console.log('方法4成功');
      } catch (error) {
        console.log('方法4失败:', error.message);
        lastError = error;
      }
    }

    const endTime = Date.now();
    const duration = endTime - startTime;

    // 验证删除结果
    const stillExists = fs.existsSync(dirPath);
    
    if (stillExists) {
      console.log('所有方法都失败，目录仍然存在:', dirPath);
      return { 
        success: false, 
        error: `所有删除方法都失败: ${lastError ? lastError.message : '未知错误'}`,
        triedMethods: methods,
        duration: duration,
        stillExists: true
      };
    } else {
      console.log('目录删除成功:', { dirPath, methods, duration });
      return { 
        success: true, 
        message: '删除成功',
        triedMethods: methods,
        duration: duration,
        stillExists: false
      };
    }

  } catch (error) {
    console.error('删除目录时发生异常:', { dirPath, error: error.message });
    return { 
      success: false, 
      error: `删除异常: ${error.message}`,
      stillExists: fs.existsSync(dirPath)
    };
  }
}

// 批量删除函数 - 限制并发数避免资源耗尽
async function batchDelete(items, user, basePath, _clientBasePath) {
  console.log('开始批量删除:', { itemCount: items.length, basePath });
  
  const failedItems = [];
  const successItems = [];
  const MAX_CONCURRENT = 3; // 最大并发数
  const BATCH_DELAY = 1000; // 批次间延迟（毫秒）

  // 分批处理，避免同时删除太多目录
  for (let i = 0; i < items.length; i += MAX_CONCURRENT) {
    const batch = items.slice(i, i + MAX_CONCURRENT);
    console.log(`处理第 ${Math.floor(i/MAX_CONCURRENT) + 1} 批，共 ${batch.length} 个项目`);

    // 并发处理当前批次
    const batchPromises = batch.map(async (item) => {
      const itemPath = path.join(basePath, item.name);
      
      console.log('处理删除项目:', { item, basePath, itemPath });

      // 权限检查
      const hasDeletePermission = hasPermission(user, 'delete', itemPath);
      if (!hasDeletePermission) {
        console.log('用户无删除权限:', { username: user.username, itemPath });
        return { 
          item, 
          success: false, 
          reason: '无删除权限' 
        };
      }

      try {
        let result;
        if (item.type === 'directory') {
          // 使用优化的异步目录删除
          result = await optimizedDeleteDirectory(itemPath);
        } else {
          // 文件删除
          try {
            await fs.unlink(itemPath);
            const stillExists = fs.existsSync(itemPath);
            result = { 
              success: !stillExists, 
              error: stillExists ? '文件删除失败' : null,
              stillExists: stillExists
            };
          } catch (error) {
            result = { 
              success: false, 
              error: `删除文件失败: ${error.message}`,
              stillExists: true
            };
          }
        }

        if (result.success) {
          console.log('删除成功:', itemPath);
          return { 
            item, 
            success: true,
            type: item.type
          };
        } else {
          console.log('删除失败:', { itemPath, error: result.error });
          return { 
            item, 
            success: false, 
            reason: result.error,
            triedMethods: result.triedMethods,
            duration: result.duration
          };
        }

      } catch (error) {
        console.error('删除项目时发生异常:', { itemPath, error: error.message });
        return { 
          item, 
          success: false, 
          reason: `删除异常: ${error.message}` 
        };
      }
    });

    // 等待当前批次完成
    const batchResults = await Promise.allSettled(batchPromises);
    
    // 处理批次结果
    batchResults.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        const deleteResult = result.value;
        if (deleteResult.success) {
          successItems.push({ 
            name: deleteResult.item.name, 
            type: deleteResult.type 
          });
        } else {
          failedItems.push({ 
            name: deleteResult.item.name, 
            reason: deleteResult.reason,
            triedMethods: deleteResult.triedMethods,
            duration: deleteResult.duration
          });
        }
      } else {
        console.error('批次中的项目处理失败:', result.reason);
        failedItems.push({ 
          name: batch[index].name, 
          reason: `处理异常: ${result.reason.message}` 
        });
      }
    });

    // 如果不是最后一批，添加延迟避免资源过度使用
    if (i + MAX_CONCURRENT < items.length) {
      console.log(`第 ${Math.floor(i/MAX_CONCURRENT) + 1} 批完成，等待 ${BATCH_DELAY}ms 后处理下一批`);
      await new Promise(resolve => setTimeout(resolve, BATCH_DELAY));
    }
  }

  console.log('批量删除完成:', { 
    successCount: successItems.length, 
    failedCount: failedItems.length 
  });

  return { successItems, failedItems };
}

module.exports = {
  optimizedDeleteDirectory,
  batchDelete,
  asyncRemoveDir,
  asyncExecCommand
};

// 使用示例：
/*
const { batchDelete } = require('./delete-optimized');

// 在路由中使用：
router.post('/delete', async (req, res) => {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ success: false, message: '未登录' });
    }

    const { items, path: clientBasePath } = req.body;
    
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: '没有指定要删除的项目' });
    }

    const basePath = mapClientPathToServerPath(clientBasePath);
    
    // 使用优化的批量删除
    const { successItems, failedItems } = await batchDelete(items, user, basePath, clientBasePath);

    // 返回结果
    if (failedItems.length > 0) {
      if (failedItems.length === items.length) {
        return res.status(400).json({ 
          success: false, 
          message: `删除失败: ${failedItems[0].reason}`, 
          failedItems: failedItems,
          successItems: successItems
        });
      } else {
        return res.json({ 
          success: true, 
          message: `部分删除成功，${successItems.length} 个项目删除成功，${failedItems.length} 个项目删除失败`, 
          failedItems: failedItems,
          successItems: successItems
        });
      }
    }

    res.json({ success: true, message: '删除成功', successItems: successItems });

  } catch (error) {
    console.error('删除文件失败:', error);
    res.status(500).json({ success: false, message: '删除文件失败: ' + error.message });
  }
});
*/