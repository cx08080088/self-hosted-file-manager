# 目录管理系统使用指南

## 概述

本系统已成功解决了硬编码目录路径问题，实现了完全配置化的目录管理功能。管理员可以通过Web界面动态添加、编辑和删除目录配置，无需修改代码。

## 新增功能

### 1. 配置文件系统

#### 主要配置文件
- **`config/directories.json`**: 目录映射配置
- **`config/users.json`**: 用户和权限配置（原有）
- **`config/app.json`**: 应用配置（原有）

#### 目录配置结构
```json
{
  "directoryMappings": {
    "root": {
      "path": "/mnt/usb-archive/",
      "displayName": "系统根目录",
      "icon": "🖥️",
      "color": "#dc3545",
      "description": "完整的文件系统访问权限",
      "type": "system"
    },
    "downloads": {
      "path": "/mnt/usb-archive/Downloads",
      "displayName": "下载目录",
      "icon": "⬇️",
      "color": "#0d6efd",
      "description": "用户文件下载存储区",
      "type": "user"
    }
  },
  "settings": {
    "autoCreateMissing": true,
    "validatePaths": true,
    "allowCustomDirectories": true,
    "maxDirectoryDepth": 5,
    "allowedDriveLetters": ["E"]
  }
}
```

### 2. 路径管理器 (`utils/path-manager.js`)

#### 核心功能
- **动态路径映射**: 从配置文件读取映射关系
- **双向转换**: 客户端路径 ↔ 服务器路径
- **权限集成**: 支持用户权限目录映射
- **自动创建**: 自动创建缺失的目录
- **配置验证**: 验证配置文件的正确性

#### 主要方法
```javascript
// 获取所有目录映射
pathManager.getAllDirectoryMappings()

// 客户端路径映射到服务器路径
pathManager.mapClientToServer(clientPath, user)

// 服务器路径映射到客户端路径
pathManager.mapServerToClient(serverPath)

// 获取目录信息
pathManager.getDirectoryInfo(clientKey)

// 验证路径有效性
pathManager.isValidPath(testPath)
```

### 3. 目录管理API (`routes/directories.js`)

#### 管理员专用API端点
- `GET /directories/config` - 获取所有目录配置
- `POST /directories/config` - 添加新目录
- `PUT /directories/config/:key` - 更新目录配置
- `DELETE /directories/config/:key` - 删除目录配置
- `POST /directories/validate` - 验证配置
- `POST /directories/reload` - 重载配置
- `GET /directories/stats` - 获取统计信息

### 4. Web管理界面 (`views/directory-management.ejs`)

#### 功能特性
- **目录列表展示**: 显示所有配置的目录
- **添加新目录**: 通过表单添加目录配置
- **编辑目录**: 修改现有目录配置
- **删除目录**: 删除目录配置（root目录除外）
- **统计信息**: 查看目录使用统计
- **配置重载**: 重新加载配置文件

## 使用方法

### 1. 访问管理界面

1. 使用管理员账户登录系统
2. 点击导航栏中的"目录管理"链接
3. 或者直接访问 `/directories/manage`

### 2. 添加新目录

1. 在目录管理页面，点击侧边栏的"添加目录"
2. 填写目录信息：
   - **目录标识**: 唯一标识符，只能包含字母、数字、下划线和连字符
   - **目录路径**: 实际的文件系统路径
   - **显示名称**: 在界面中显示的友好名称
   - **图标**: 使用emoji图标
   - **颜色**: 十六进制颜色值
   - **类型**: 目录类型（自定义/用户/公共/个人）
   - **描述**: 目录描述信息
3. 点击"添加目录"按钮

### 3. 编辑目录

1. 在目录列表中找到要编辑的目录
2. 点击"编辑"按钮
3. 修改目录信息（root目录不可编辑）
4. 点击"保存更改"

### 4. 删除目录

1. 在目录列表中找到要删除的目录
2. 点击"删除"按钮
3. 确认删除操作
4. （root目录不可删除）

### 5. 查看统计信息

1. 点击侧边栏的"统计信息"
2. 查看目录总数、存在数量、文件统计等
3. 详细信息以表格形式展示

## 配置说明

### 目录类型
- **system**: 系统目录（如根目录）
- **user**: 用户目录（如下载、文档目录）
- **public**: 公共目录（共享文件夹）
- **public**: 个人目录（用户个人文件夹）
- **custom**: 自定义目录

### 系统设置
- **autoCreateMissing**: 自动创建不存在的目录
- **validatePaths**: 验证路径格式和有效性
- **allowCustomDirectories**: 允许添加自定义目录
- **maxDirectoryDepth**: 最大目录深度限制
- **allowedDriveLetters**: 允许的驱动器字母

## 安全考虑

### 权限控制
- 只有管理员可以访问目录管理功能
- 根目录不可编辑和删除
- 路径验证防止目录穿越攻击

### 路径安全
- 只允许配置的驱动器（默认为E盘）
- 限制目录深度防止过深的嵌套
- 自动转义特殊字符

## 向后兼容性

### 保持兼容
- 原有的用户权限配置继续有效
- API接口保持不变
- 前端路径映射逻辑无缝迁移

### 迁移路径
1. 原有硬编码路径已迁移到配置文件
2. 路径映射函数统一使用路径管理器
3. 用户友好的目录显示保持不变

## 测试验证

### 测试脚本
运行测试脚本验证功能：
```bash
node test-path-manager.js
```

### 测试内容
- 目录映射功能
- 路径双向转换
- 配置验证
- 用户权限集成

## 故障排除

### 常见问题

1. **配置文件格式错误**
   - 检查JSON格式是否正确
   - 使用验证功能检查配置

2. **目录不存在**
   - 启用自动创建功能
   - 手动创建缺失的目录

3. **权限不足**
   - 确保使用管理员账户
   - 检查用户角色配置

4. **路径映射失败**
   - 验证路径格式
   - 检查驱动器权限设置

### 日志信息
系统会在控制台输出详细的调试信息：
- 配置加载状态
- 路径映射过程
- 权限检查结果

## 开发扩展

### 添加新功能
1. 修改 `config/directories.json` 添加新配置
2. 在 `utils/path-manager.js` 中实现新逻辑
3. 更新API端点（如需要）
4. 修改Web界面（如需要）

### 自定义验证
在 `utils/path-manager.js` 的 `validateConfig` 方法中添加自定义验证逻辑。

## 总结

通过本次改造，系统成功解决了硬编码目录路径的问题，实现了：

✅ **完全配置化** - 所有目录路径通过配置文件管理
✅ **动态管理** - 管理员可通过Web界面管理目录
✅ **权限集成** - 与现有权限系统无缝集成
✅ **向后兼容** - 保持现有功能和API不变
✅ **安全增强** - 路径验证和权限控制
✅ **易于维护** - 清晰的代码结构和文档

系统现在具备了更好的可维护性、扩展性和安全性，管理员可以灵活地管理目录配置而无需修改代码。