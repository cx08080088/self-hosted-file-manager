# 角色权限流程指南

## 📋 概述

本文档详细描述了档案/案卷管理系统的角色权限流程，包括权限验证、角色管理和用户管理的完整实现。

## 🎯 核心特性

### 1. 权限验证
- **用户根目录权限**：用户对自己的根目录拥有完全权限（browse, upload, download, modify, delete, createFolder, rename, archive, archiveTarget）
- **基于角色的权限控制**：非当前用户根目录，严格按照绑定的角色权限设置的目录进行操作
- **严格权限验证**：所有文件操作都经过严格的权限检查

### 2. 角色管理
- **角色信息**：包含roleid、role、permissions等完整信息
- **角色ID**：从10000开始自增的唯一标识
- **权限配置**：支持细粒度的权限设置，包括浏览、上传、下载、删除、创建文件夹、重命名、修改、归档、归档目标

### 3. 用户管理
- **用户创建**：管理员可以创建新用户并绑定角色
- **目录自动创建**：用户注册成功后自动创建用户根目录
- **权限自动设置**：根据角色自动设置用户权限

## 🏗️ 系统架构

### 文件结构
```
├── services/
│   ├── roleService.js          # 角色管理服务
│   ├── permissionService.js     # 权限管理服务
│   └── userDirectoryService.js # 用户目录服务
├── middleware/
│   └── enhancedPermissionMiddleware.js # 增强权限中间件
├── routes/
│   ├── roleManagement.js       # 角色管理路由
│   └── userManagement.js      # 用户管理路由
├── views/
│   ├── role-management.ejs     # 角色管理页面
│   └── user-management.ejs    # 用户管理页面
├── public/js/
│   ├── role-management.js      # 角色管理前端逻辑
│   └── user-management.js     # 用户管理前端逻辑
└── config/
    ├── roles.json            # 角色配置文件
    └── users.json           # 用户配置文件
```

### 角色权限结构

```json
{
  "roleid": "10001",
  "role": "user",
  "name": "普通用户",
  "description": "基础用户权限，可以操作自己的文件和公共文件",
  "permissions": {
    "browse": [
      "/mnt/usb-archive/Public",
      "/mnt/usb-archive/案件归档目录"
    ],
    "upload": [
      "/mnt/usb-archive/Public"
    ],
    "download": [
      "/mnt/usb-archive/Public",
      "/mnt/usb-archive/案件归档目录"
    ],
    "delete": [],
    "createFolder": [
      "/mnt/usb-archive/Public"
    ],
    "rename": [],
    "modify": [],
    "archive": [],
    "archiveTarget": []
  },
  "createdAt": "2025-01-01T00:00:00.000Z",
  "updatedAt": "2025-01-01T00:00:00.000Z"
}
```

## 🔐 权限验证流程

### 1. 用户根目录权限
- **命名规则**：`用户名_部门_真实姓名`
- **完整权限**：browse, upload, download, modify, delete, createFolder, rename, archive, archiveTarget
- **自动创建**：用户注册时自动创建用户根目录

### 2. 基于角色的权限控制
- **严格检查**：对非用户根目录的访问，严格按照角色权限进行验证
- **权限继承**：目录权限包含其下所有子目录和文件
- **管理员特权**：admin角色拥有所有目录的所有权限

### 3. 权限验证中间件

```javascript
// 单个权限验证
app.use('/api/files', requirePermission('browse'));
app.use('/api/upload', requirePermission('upload'));
app.use('/api/delete', requireBatchPermission('delete'));

// 批量操作权限验证
app.use('/api/batch-delete', requireBatchPermission('delete'));
app.use('/api/batch-move', requireBatchPermission('rename'));
```

## 👥 角色管理

### 1. 默认角色

#### 访客 (guest)
- **角色ID**：10001
- **权限**：只读访问，可以浏览和下载公共文件
- **适用场景**：临时访客，只查看文件

#### 普通用户 (user)
- **角色ID**：10002
- **权限**：基础用户权限，可以操作自己的文件和公共文件
- **适用场景**：日常使用人员

#### 管理员 (admin)
- **角色ID**：10003
- **权限**：系统管理员，拥有所有权限
- **适用场景**：系统管理员

### 2. 角色管理功能

- **创建角色**：管理员可以创建自定义角色
- **编辑角色**：修改角色名称、描述和权限配置
- **删除角色**：删除未使用的自定义角色
- **复制角色**：基于现有角色创建新角色
- **权限配置**：细粒度的权限设置界面

### 3. 角色管理界面

访问路径：`/role-management`

功能包括：
- 角色列表展示
- 角色统计信息
- 角色创建表单
- 权限配置界面
- 角色操作按钮（查看、编辑、删除、复制）

## 👤 用户管理

### 1. 用户信息

```json
{
  "username": "testuser",
  "realName": "测试用户",
  "department": "技术部",
  "phone": "13800000000",
  "role": "user",
  "status": "active",
  "enabled": true,
  "disabled": false,
  "locked": false,
  "expiresAt": null,
  "permissions": {},
  "description": "测试用户 (技术部)",
  "createdAt": "2025-01-01T00:00:00.000Z",
  "updatedAt": "2025-01-01T00:00:00.000Z"
}
```

### 2. 用户管理功能

- **创建用户**：管理员可以创建新用户并绑定角色
- **编辑用户**：修改用户基本信息和角色
- **删除用户**：删除用户及其相关目录
- **密码重置**：重置用户密码
- **状态切换**：启用/禁用用户
- **用户统计**：显示用户数量和状态统计

### 3. 用户管理界面

访问路径：`/user-management`

功能包括：
- 用户列表展示
- 用户统计信息
- 用户创建表单
- 用户编辑表单
- 密码重置功能
- 状态切换按钮

## 🚀 使用指南

### 1. 系统启动

```bash
# 启动服务器
node app.js

# 访问系统
http://localhost:3001
```

### 2. 默认账户

- **管理员**：admin / admin123
- **访客**：guest / 123456

### 3. 角色管理

1. 使用admin账户登录
2. 访问 `/role-management`
3. 创建、编辑或删除角色
4. 配置角色权限

### 4. 用户管理

1. 使用admin账户登录
2. 访问 `/user-management`
3. 创建、编辑或删除用户
4. 为用户分配角色

### 5. 权限验证

系统会自动验证以下权限：
- 文件浏览权限
- 文件上传权限
- 文件下载权限
- 文件删除权限
- 文件夹创建权限
- 文件重命名权限
- 文件修改权限
- 文件归档权限

## 🧪 测试

### 1. 运行测试

```bash
# 角色权限流程测试
node test-role-permission-flow.js

# 用户注册系统测试
node test-user-registration-flow.js

# 完整系统验证
node verify-user-registration-system.js
```

### 2. 测试覆盖

- ✅ 角色文件创建和验证
- ✅ 用户注册与角色绑定
- ✅ 权限验证逻辑
- ✅ 角色管理API
- ✅ 用户管理API
- ✅ 前端页面集成
- ✅ 权限中间件集成

## 📊 API接口

### 角色管理API

- `GET /api/roles` - 获取角色列表
- `GET /api/roles/:roleName` - 获取角色详情
- `POST /api/roles` - 创建角色
- `PUT /api/roles/:roleName` - 更新角色
- `DELETE /api/roles/:roleName` - 删除角色
- `POST /api/roles/:roleName/copy` - 复制角色

### 用户管理API

- `GET /api/users` - 获取用户列表
- `GET /api/users/:username` - 获取用户详情
- `POST /api/users` - 创建用户
- `PUT /api/users/:username` - 更新用户
- `DELETE /api/users/:username` - 删除用户
- `PUT /api/users/:username/reset-password` - 重置密码
- `PUT /api/users/:username/toggle-status` - 切换用户状态

### 权限验证API

- `POST /api/roles/check-permission` - 检查权限
- `GET /api/user/permissions` - 获取用户权限
- `GET /api/user/directory` - 获取用户目录

## 🔧 配置说明

### 角色配置文件

位置：`config/roles.json`

```json
{
  "guest": {
    "roleid": "10001",
    "role": "guest",
    "name": "访客",
    "permissions": {
      "browse": ["/mnt/usb-archive/Public"],
      "download": ["/mnt/usb-archive/Public"],
      "upload": [],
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

### 用户配置文件

位置：`config/users.json`

```json
{
  "admin": {
    "username": "admin",
    "realName": "系统管理员",
    "department": "系统部",
    "role": "admin",
    "status": "active",
    "enabled": true
  }
}
```

## 📋 注意事项

1. **角色ID**：必须从10000开始自增，确保唯一性
2. **用户目录**：命名规则为 `用户名_部门_真实姓名`
3. **权限继承**：目录权限包含其下所有子目录和文件
4. **管理员特权**：admin角色拥有所有目录的所有权限
5. **安全考虑**：所有密码都经过bcrypt加密存储

## 🔄 更新日志

### v1.0.0 (2025-01-01)
- ✅ 完成角色权限流程实现
- ✅ 完成角色管理功能
- ✅ 完成用户管理功能
- ✅ 完成权限验证中间件
- ✅ 完成前端页面集成
- ✅ 完成测试覆盖

---

**文档版本**：1.0.0  
**最后更新**：2025-01-01  
**维护者**：档案/案卷管理系统开发团队