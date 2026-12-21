# 权限系统说明文档

## 权限系统概述

本系统的权限验证基于 **目录白名单机制**，严格遵循"只有在用户权限配置中明确指定的目录及其子目录才允许操作"的原则。

## 权限配置格式

### 用户权限配置结构

```json
{
  "username": {
    "username": "用户名",
    "role": "user",
    "permissions": {
      "browse": ["/mnt/usb-archive/Public"],
      "upload": ["/mnt/usb-archive/Public"],
      "download": ["/mnt/usb-archive/Public"],
      "delete": [],
      "createFolder": [],
      "rename": [],
      "modify": [],
      "archive": [],
      "archiveTarget": []
    }
  }
}
```

### 权限类型

| 权限类型 | 说明 | 用途 |
|---------|------|------|
| `browse` | 浏览权限 | 查看目录和文件列表 |
| `upload` | 上传权限 | 上传文件到目录 |
| `download` | 下载权限 | 下载文件 |
| `delete` | 删除权限 | 删除文件和目录 |
| `createFolder` | 创建目录权限 | 在目录中创建子目录 |
| `rename` | 重命名权限 | 重命名文件和目录 |
| `modify` | 修改权限 | 复制/移动文件和目录 |
| `archive` | 归档权限 | 归档文件到指定目录 |
| `archiveTarget` | 归档目标 | 归档操作的目标目录 |

## 权限继承规则

### 核心原则

**子目录自动继承父目录权限**

### 示例说明

配置：用户有 `E:\Public` 的 `browse` 权限

```
E:\Public/                    ✅ 有权限
├── E:\Public\subdir1/        ✅ 继承权限
│   ├── E:\Public\subdir1\file.txt    ✅ 继承权限
│   └── E:\Public\subdir1\subdir2/    ✅ 继承权限
│       └── E:\Public\subdir1\subdir2\file.pdf   ✅ 继承权限
└── E:\Public\file2.txt      ✅ 继承权限
```

### 边界检查

系统会严格检查路径边界，防止误匹配：

```
E:\Public         ✅ 允许
E:\Public\        ✅ 允许
E:\Public\subdir  ✅ 允许

E:\PublicOther    ❌ 拒绝（不是 E:\Public 的子目录）
E:\P              ❌ 拒绝（不是 E:\Public 的子目录）
E:\Public1        ❌ 拒绝（不是 E:\Public 的子目录）
```

## 路径格式说明

系统支持两种路径格式：

### 1. 客户端路径

前端传递给后端的路径，用于显示和简化：

```
public                      -> E:\Public
root/Public                 -> E:\Public
root案件归档目录           -> E:\案件归档目录
root法务工作目录\演示用户A    -> E:\法务工作目录\演示用户A
```

### 2. 服务器路径

实际的文件系统路径：

```
E:\Public
E:\案件归档目录
E:\法务工作目录\演示用户A
```

### 路径映射规则

系统会自动将客户端路径映射到服务器路径：

1. **预定义目录**：`public` -> `E:\Public`
2. **根目录相对路径**：`root/Public` -> `E:\Public`
3. **特殊路径**：`root案件归档目录` -> `E:\案件归档目录`

## 权限验证流程

### 验证步骤

```
1. 参数验证
   ↓
2. 检查用户角色（admin 直接通过）
   ↓
3. 获取用户权限配置
   ↓
4. 路径映射（客户端路径 -> 服务器路径）
   ↓
5. 安全检查（验证路径安全性）
   ↓
6. 权限匹配（遍历权限路径列表）
   ↓
7. 返回结果（允许/拒绝）
```

### 验证逻辑

```javascript
// 对每个权限路径进行检查
for (const allowedPath of permissionPaths) {
  // 1. 规范化权限路径
  const normalizedAllowedPath = normalize(allowedPath);
  
  // 2. 规范化目标路径
  const normalizedTargetPath = normalize(targetPath);
  
  // 3. 检查是否为子目录
  if (normalizedTargetPath.startsWith(normalizedAllowedPath)) {
    // 4. 验证路径边界
    if (isValidSubPath(normalizedTargetPath, normalizedAllowedPath)) {
      return true;  // 允许访问
    }
  }
}

return false;  // 拒绝访问
```

## 常见问题

### Q1: 为什么用户无法访问子目录？

**A**: 请检查用户的权限配置，确保父目录已被授权。权限只向下继承，不会向上扩展。

**错误配置**：
```json
{
  "permissions": {
    "browse": ["/mnt/usb-archive/Public\\subdir"]  // 只能访问 subdir
  }
}
```

**正确配置**：
```json
{
  "permissions": {
    "browse": ["/mnt/usb-archive/Public"]  // 可以访问 Public 及其所有子目录
  }
}
```

### Q2: 用户有 upload 权限但无法上传？

**A**: 请确保用户同时有 `upload` 和 `createFolder` 权限（如果需要创建目录）。

```json
{
  "permissions": {
    "browse": ["/mnt/usb-archive/Public"],
    "upload": ["/mnt/usb-archive/Public"],
    "createFolder": ["/mnt/usb-archive/Public"]
  }
}
```

### Q3: 如何限制用户只能访问特定子目录？

**A**: 直接配置子目录路径，而不是父目录。

```json
{
  "permissions": {
    "browse": ["/mnt/usb-archive/Public\\subdir1"],
    "upload": ["/mnt/usb-archive/Public\\subdir1"],
    "download": ["/mnt/usb-archive/Public\\subdir1"]
  }
}
```

### Q4: guest 用户为什么可以访问所有目录？

**A**: 请检查 `guest` 用户的权限配置。guest 用户默认可能有 `E:\` 的浏览权限。

如果需要限制：
```json
{
  "guest": {
    "permissions": {
      "browse": ["/mnt/usb-archive/Public"],  // 只能访问 Public
      "download": ["/mnt/usb-archive/Public"]
    }
  }
}
```

### Q5: 权限不生效怎么办？

**A**: 请检查以下几点：

1. **路径格式**：确保权限路径是服务器路径格式（如 `E:\Public`）
2. **路径大小写**：Windows 路径不区分大小写，但建议保持一致
3. **路径分隔符**：使用反斜杠 `\` 或正斜杠 `/` 都可以
4. **重启服务**：修改权限配置后需要重启服务器
5. **检查日志**：查看服务器日志了解权限检查详情

## 安全机制

### 1. 路径遍历防护

防止使用 `..` 访问上级目录：
```
E:\Public\..\Windows  ❌ 拒绝
```

### 2. 符号链接防护

禁止访问符号链接：
```
E:\Public\symlink  ❌ 拒绝（如果是符号链接）
```

### 3. 系统目录保护

禁止访问系统敏感目录：
```
C:\Windows          ❌ 拒绝
C:\Program Files    ❌ 拒绝
```

### 4. 路径长度限制

路径长度不能超过 1024 字符。

## 最佳实践

### 1. 按最小权限原则配置

只授予用户必要的最小权限：
```json
{
  "permissions": {
    "browse": ["/mnt/usb-archive/Public"],
    "download": ["/mnt/usb-archive/Public"]
    // 不授予 upload、delete 等权限
  }
}
```

### 2. 使用专用目录

为不同用户或角色创建专用目录：
```
E:\Public              - 公共共享目录
E:\法务工作目录\演示用户A   - 演示用户A专用目录
E:\法务工作目录\演示用户B   - 演示用户B专用目录
```

### 3. 定期审计权限

定期检查用户权限配置，移除不必要的权限。

### 4. 使用描述性用户名

在用户配置中添加描述信息：
```json
{
  "username": "liulibing",
  "description": "法务 - 演示用户A",
  "permissions": { ... }
}
```

## 相关文档

- `PERMISSION_LOGIC_FIX_REPORT.md` - 权限逻辑修复报告
- `README_PERMISSIONS.md` - 权限配置快速参考
