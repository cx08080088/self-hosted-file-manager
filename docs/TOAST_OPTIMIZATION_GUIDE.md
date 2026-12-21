# Toast提示优化指南

## 概述

本指南介绍了如何使用新增的优化Toast提示功能，为用户提供更好的操作反馈体验。

## 新增功能

### 1. showOperationToast - 智能操作提示

根据操作类型和结果自动显示合适的提示消息。

#### 函数签名

```javascript
showOperationToast(operationType, result, options)
```

#### 参数说明

| 参数 | 类型 | 必需 | 说明 |
|-----|------|------|------|
| `operationType` | string | 是 | 操作类型 |
| `result` | object | 是 | 操作结果对象 |
| `options` | object | 否 | 配置选项 |

#### 支持的操作类型

```javascript
const operationTypes = [
  'upload',           // 上传
  'download',         // 下载
  'delete',           // 删除
  'copy',             // 复制
  'move',             // 移动
  'rename',           // 重命名
  'create_directory', // 创建文件夹
  'archive',          // 归档
  'extract'           // 解压
];
```

#### result 对象结构

```javascript
{
  successCount: number,  // 成功数量（可选，默认0）
  failedCount: number,   // 失败数量（可选，默认0）
  errors: Array,        // 错误信息数组（可选）
  hasErrors: boolean     // 是否有错误标记（可选）
}
```

#### options 对象结构

```javascript
{
  defaultMessage: string  // 默认消息（可选）
}
```

#### 使用示例

##### 完全成功

```javascript
showOperationToast('upload', { successCount: 5, failedCount: 0 });
// 显示: "上传完成：成功 5 个项目" (绿色)
```

##### 完全失败

```javascript
showOperationToast('delete', {
  successCount: 0,
  failedCount: 2,
  errors: ['权限不足']
});
// 显示: "删除失败：2 个项目失败\n权限不足" (红色)
```

##### 部分成功

```javascript
showOperationToast('copy', {
  successCount: 3,
  failedCount: 1,
  errors: ['文件不存在']
});
// 显示: "复制完成：成功 3 个，失败 1 个\n错误：文件不存在" (黄色)
```

##### 使用自定义默认消息

```javascript
showOperationToast('rename', {
  successCount: 1,
  failedCount: 0
}, {
  defaultMessage: '文件重命名操作完成'
});
// 显示: "重命名成功" (绿色)
```

### 2. showProgressToast - 进度提示

显示操作的当前进度。

#### 函数签名

```javascript
showProgressToast(operationType, current, total, itemName)
```

#### 参数说明

| 参数 | 类型 | 必需 | 说明 |
|-----|------|------|------|
| `operationType` | string | 是 | 操作类型 |
| `current` | number | 是 | 当前进度 |
| `total` | number | 是 | 总数 |
| `itemName` | string | 否 | 正在处理的项目名称 |

#### 使用示例

```javascript
// 显示上传进度
showProgressToast('upload', 3, 10, 'file.txt');
// 显示: "上传中 (3/10): file.txt"

// 显示移动进度（不显示文件名）
showProgressToast('move', 5, 15);
// 显示: "移动中 (5/15)"
```

## 实际应用场景

### 场景1: 文件上传

```javascript
async function uploadFiles(files, targetPath) {
  const formData = new FormData();
  formData.append('path', targetPath);
  files.forEach(file => formData.append('files', file));

  try {
    const response = await fetch('/api/files/upload', {
      method: 'POST',
      body: formData
    });
    const data = await response.json();

    // 使用增强的toast提示
    showOperationToast('upload', {
      successCount: data.successCount || 0,
      failedCount: data.errorCount || 0,
      errors: data.errors || [],
      hasErrors: data.hasErrors || false
    });

    // 刷新文件列表
    loadFileList(targetPath);
  } catch (error) {
    showToast('上传失败：' + error.message, 'error');
  }
}
```

### 场景2: 批量删除

```javascript
async function deleteItems(items) {
  try {
    const response = await fetch('/api/files/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: items,
        path: currentPath
      })
    });
    const data = await response.json();

    // 使用增强的toast提示
    showOperationToast('delete', {
      successCount: data.data?.successCount || 0,
      failedCount: data.data?.failedCount || 0,
      errors: data.data?.failedItems?.map(f => f.reason) || []
    });

    // 刷新文件列表
    loadFileList(currentPath);
  } catch (error) {
    showToast('删除失败：' + error.message, 'error');
  }
}
```

### 场景3: 批量复制/移动

```javascript
async function batchMove(items, targetPath) {
  try {
    const response = await fetch('/api/files/move', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: items,
        targetPath: targetPath
      })
    });
    const data = await response.json();

    // 使用增强的toast提示
    showOperationToast('move', {
      successCount: data.results?.success?.length || 0,
      failedCount: data.results?.failed?.length || 0,
      errors: data.results?.failed?.map(f => f.reason) || []
    });

    // 刷新文件列表
    loadFileList(currentPath);
    loadFileList(targetPath);
  } catch (error) {
    showToast('移动失败：' + error.message, 'error');
  }
}
```

### 场景4: 创建文件夹

```javascript
async function createFolder(folderName) {
  try {
    const response = await fetch('/api/directories/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        folderName: folderName,
        path: currentPath
      })
    });
    const data = await response.json();

    // 使用增强的toast提示
    showOperationToast('create_directory', {
      successCount: data.success ? 1 : 0,
      failedCount: data.success ? 0 : 1,
      hasErrors: !data.success
    }, {
      defaultMessage: data.message || '文件夹创建操作完成'
    });

    // 刷新文件列表
    if (data.success) {
      loadFileList(currentPath);
    }
  } catch (error) {
    showToast('创建文件夹失败：' + error.message, 'error');
  }
}
```

### 场景5: 显示操作进度

```javascript
async function processBatch(items, operation) {
  const total = items.length;
  for (let i = 0; i < items.length; i++) {
    // 显示当前进度
    showProgressToast(operation, i + 1, total, items[i].name);

    // 处理当前项目
    await processItem(items[i]);

    // 避免过于频繁的提示
    await sleep(100);
  }
}
```

## Toast类型说明

| 类型 | 颜色 | 使用场景 |
|-----|------|---------|
| **success** | 绿色 | 操作完全成功 |
| **error** | 红色 | 操作完全失败或严重错误 |
| **warning** | 黄色 | 部分成功或有警告 |
| **info** | 蓝色 | 一般信息或进度提示 |

## 旧API兼容

原有的 `showToast` 函数仍然可用：

```javascript
// 简单消息提示
showToast('操作成功', 'success');
showToast('操作失败', 'error');
showToast('请注意', 'warning');
showToast('提示信息', 'info');
```

## 最佳实践

### 1. 优先使用 showOperationToast

对于标准的文件操作，优先使用 `showOperationToast`，它会自动选择合适的提示类型和消息格式。

### 2. 提供详细的错误信息

在 `result.errors` 中提供具体的错误原因，帮助用户理解问题。

```javascript
showOperationToast('delete', {
  successCount: 0,
  failedCount: 3,
  errors: [
    '文件1.txt: 权限不足',
    '文件2.pdf: 文件被占用',
    '文件夹: 目录不为空'
  ]
});
```

### 3. 合理使用进度提示

对于耗时较长的操作，使用 `showProgressToast` 提供进度反馈，但避免过于频繁的提示。

```javascript
// 每5个文件显示一次进度
if ((i + 1) % 5 === 0) {
  showProgressToast('upload', i + 1, total);
}
```

### 4. 避免提示过载

不要同时显示太多toast提示，避免影响用户体验。

### 5. 异步处理

使用 `setImmediate` 或 `setTimeout` 延迟显示toast，避免阻塞UI。

```javascript
setTimeout(() => {
  showOperationToast('upload', { successCount: 10, failedCount: 0 });
}, 100);
```

## 常见问题

### Q: 如何隐藏所有提示？

A: 可以清除toast容器：

```javascript
const toastContainer = document.getElementById('toastContainer');
if (toastContainer) {
  toastContainer.remove();
}
```

### Q: 如何自定义toast显示时间？

A: Bootstrap Toast 默认显示时间为5秒，可以在创建toast时配置：

```javascript
const toast = new bootstrap.Toast(toastElement, {
  delay: 10000  // 10秒
});
```

### Q: 如何在操作失败时显示更多细节？

A: 在 `errors` 数组中提供多个错误信息：

```javascript
showOperationToast('copy', {
  successCount: 5,
  failedCount: 3,
  errors: [
    'file1.txt: 权限不足',
    'file2.pdf: 文件不存在',
    'file3.jpg: 磁盘空间不足'
  ]
});
```

## 总结

新的Toast提示功能提供了：

1. ✅ 智能的消息类型选择（success/error/warning/info）
2. ✅ 统一的操作反馈格式
3. ✅ 详细的错误信息展示
4. ✅ 进度提示功能
5. ✅ 与原有API的兼容性
6. ✅ 更好的用户体验

建议在所有文件操作中使用 `showOperationToast` 来提供一致的用户反馈。
