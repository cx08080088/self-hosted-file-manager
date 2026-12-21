# 文件管理系统 API 文档

## 概述

文件管理系统提供了完整的文件和目录管理功能，包括用户认证、权限控制、文件操作等核心功能。

### 基础信息

- **版本**: 2.0.0
- **基础URL**: `http://localhost:3001`
- **认证方式**: Session-based Authentication
- **数据格式**: JSON

### 通用响应格式

#### 成功响应
```json
{
  "success": true,
  "code": "SUCCESS",
  "message": "操作成功",
  "data": {},
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

#### 错误响应
```json
{
  "success": false,
  "code": "ERROR_CODE",
  "message": "错误描述",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "requestId": "req_123456789"
}
```

### HTTP状态码说明

| 状态码 | 说明 |
|--------|------|
| 200 | 请求成功 |
| 201 | 创建成功 |
| 400 | 请求参数错误 |
| 401 | 未认证 |
| 403 | 权限不足 |
| 404 | 资源未找到 |
| 500 | 服务器内部错误 |

## 认证相关API

### 用户登录

**POST** `/login`

用户登录系统，创建会话。

#### 请求参数
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| username | string | 是 | 用户名 |
| password | string | 是 | 密码 |

#### 响应示例
```json
// 成功：重定向到 /files
// 失败：
{
  "success": false,
  "code": "PASSWORD_INCORRECT",
  "message": "密码错误，请重新输入"
}
```

#### 错误类型说明
| 错误代码 | 说明 |
|----------|------|
| INVALID_INPUT | 用户名或密码为空 |
| INVALID_USERNAME | 用户名格式错误 |
| USER_NOT_FOUND | 用户不存在 |
| USER_DISABLED | 用户已被禁用 |
| USER_LOCKED | 用户已被锁定 |
| ACCOUNT_EXPIRED | 账户已过期 |
| PASSWORD_INCORRECT | 密码错误 |

### 用户登出

**GET** `/logout`

用户登出系统，清除会话。

#### 响应
重定向到登录页面

## 文件管理API

### 获取目录树

**GET** `/files/tree`

获取用户有权限访问的目录树结构。

#### 查询参数
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| path | string | 否 | 指定起始路径，默认为根目录 |

#### 响应示例
```json
{
  "success": true,
  "data": {
    "name": "/mnt/usb-archive/",
    "path": "/mnt/usb-archive/",
    "type": "directory",
    "children": [
      {
        "name": "Downloads",
        "path": "/mnt/usb-archive/Downloads",
        "type": "directory",
        "children": []
      }
    ]
  }
}
```

### 浏览目录

**GET** `/files/browse`

浏览指定目录的内容。

#### 查询参数
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| path | string | 是 | 目录路径 |

#### 响应示例
```json
{
  "success": true,
  "data": {
    "path": "/mnt/usb-archive/Downloads",
    "files": [
      {
        "name": "document.pdf",
        "path": "/mnt/usb-archive/Downloads\\document.pdf",
        "type": "file",
        "size": 1024000,
        "modified": "2024-01-01T12:00:00.000Z"
      }
    ],
    "directories": [
      {
        "name": "Images",
        "path": "/mnt/usb-archive/Downloads\\Images",
        "type": "directory"
      }
    ]
  }
}
```

### 上传文件

**POST** `/files/upload`

上传文件到指定目录。

#### 请求参数
- Content-Type: `multipart/form-data`

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| file | File | 是 | 上传的文件 |
| path | string | 是 | 目标目录路径 |

#### 响应示例
```json
{
  "success": true,
  "message": "文件上传成功",
  "data": {
    "filename": "document.pdf",
    "originalName": "document.pdf",
    "size": 1024000,
    "path": "/mnt/usb-archive/Downloads\\document.pdf"
  }
}
```

### 下载文件

**GET** `/files/download`

下载指定文件。

#### 查询参数
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| path | string | 是 | 文件路径 |

#### 响应
直接返回文件二进制数据

### 删除文件/目录

**DELETE** `/files/delete`

删除指定的文件或目录。

#### 请求体
```json
{
  "paths": ["/mnt/usb-archive/Downloads\\file.txt", "/mnt/usb-archive/Downloads\\folder"]
}
```

#### 响应示例
```json
{
  "success": true,
  "message": "删除成功",
  "data": {
    "deletedCount": 2,
    "errors": []
  }
}
```

### 创建目录

**POST** `/files/create-folder`

创建新目录。

#### 请求体
```json
{
  "parentPath": "/mnt/usb-archive/Downloads",
  "folderName": "NewFolder"
}
```

#### 响应示例
```json
{
  "success": true,
  "message": "目录创建成功",
  "data": {
    "path": "/mnt/usb-archive/Downloads\\NewFolder",
    "created": true
  }
}
```

### 重命名文件/目录

**PUT** `/files/rename`

重命名文件或目录。

#### 请求体
```json
{
  "oldPath": "/mnt/usb-archive/Downloads\\oldname.txt",
  "newName": "newname.txt"
}
```

#### 响应示例
```json
{
  "success": true,
  "message": "重命名成功",
  "data": {
    "oldPath": "/mnt/usb-archive/Downloads\\oldname.txt",
    "newPath": "/mnt/usb-archive/Downloads\\newname.txt"
  }
}
```

## 目录管理API（管理员权限）

### 获取目录配置

**GET** `/directories`

获取所有目录配置信息。

#### 响应示例
```json
{
  "success": true,
  "data": [
    {
      "id": "downloads",
      "serverPath": "/mnt/usb-archive/Downloads",
      "displayName": "下载目录",
      "description": "用户下载文件目录",
      "enabled": true,
      "permissions": {
        "browse": ["admin", "user"],
        "upload": ["admin"],
        "download": ["admin", "user"],
        "delete": ["admin"]
      }
    }
  ]
}
```

### 创建目录配置

**POST** `/directories`

创建新的目录配置。

#### 请求体
```json
{
  "id": "new-directory",
  "serverPath": "/mnt/usb-archive/NewDirectory",
  "displayName": "新目录",
  "description": "新建的目录",
  "enabled": true,
  "permissions": {
    "browse": ["admin"],
    "upload": ["admin"],
    "download": ["admin"],
    "delete": ["admin"]
  }
}
```

### 更新目录配置

**PUT** `/directories/:id`

更新指定目录的配置。

#### 请求体
```json
{
  "displayName": "更新的目录名",
  "description": "更新的描述",
  "enabled": false
}
```

### 删除目录配置

**DELETE** `/directories/:id`

删除指定的目录配置。

#### 响应示例
```json
{
  "success": true,
  "message": "目录配置删除成功"
}
```

## 用户管理API（管理员权限）

### 获取用户列表

**GET** `/admin/users`

获取所有用户信息。

#### 响应示例
```json
{
  "success": true,
  "data": [
    {
      "username": "admin",
      "role": "admin",
      "description": "系统管理员",
      "disabled": false,
      "permissions": {
        "browse": ["/mnt/usb-archive/"],
        "upload": ["/mnt/usb-archive/"],
        "download": ["/mnt/usb-archive/"],
        "delete": ["/mnt/usb-archive/"]
      }
    }
  ]
}
```

### 创建用户

**POST** `/admin/users`

创建新用户。

#### 请求体
```json
{
  "username": "newuser",
  "password": "password123",
  "role": "user",
  "description": "新用户",
  "permissions": {
    "browse": ["/mnt/usb-archive/Downloads"],
    "download": ["/mnt/usb-archive/Downloads"]
  }
}
```

### 更新用户

**PUT** `/admin/users/:username`

更新用户信息。

#### 请求体
```json
{
  "role": "admin",
  "description": "更新的描述",
  "permissions": {
    "browse": ["/mnt/usb-archive/", "/mnt/usb-archive/Downloads"]
  }
}
```

### 删除用户

**DELETE** `/admin/users/:username`

删除指定用户。

#### 响应示例
```json
{
  "success": true,
  "message": "用户删除成功"
}
```

## 系统监控API

### 健康检查

**GET** `/health`

获取系统健康状态和性能指标。

#### 响应示例
```json
{
  "success": true,
  "data": {
    "status": "OK",
    "timestamp": "2024-01-01T00:00:00.000Z",
    "uptime": 3600,
    "memory": {
      "rss": 134217728,
      "heapUsed": 67108864,
      "heapTotal": 134217728,
      "external": 2097152
    },
    "cache": {
      "userPermissions": {
        "keys": 10,
        "hits": 100,
        "misses": 20,
        "hitrate": 0.8333
      },
      "fileTree": {
        "keys": 5,
        "hits": 50,
        "misses": 10,
        "hitrate": 0.8333
      }
    },
    "performance": {
      "activeRequests": 2,
      "slowQueriesCount": 1,
      "currentMemoryUsage": {
        "rss": 134217728,
        "heapUsed": 67108864
      }
    }
  }
}
```

## 错误代码说明

### 通用错误代码

| 错误代码 | HTTP状态码 | 说明 |
|----------|------------|------|
| SUCCESS | 200 | 操作成功 |
| VALIDATION_ERROR | 400 | 请求参数验证失败 |
| AUTHENTICATION_ERROR | 401 | 认证失败 |
| AUTHORIZATION_ERROR | 403 | 权限不足 |
| NOT_FOUND | 404 | 资源未找到 |
| SYSTEM_ERROR | 500 | 系统内部错误 |

### 文件操作错误代码

| 错误代码 | 说明 |
|----------|------|
| FILE_NOT_FOUND | 文件不存在 |
| DIRECTORY_NOT_FOUND | 目录不存在 |
| PERMISSION_DENIED | 权限不足 |
| FILE_TOO_LARGE | 文件过大 |
| UNSUPPORTED_FILE_TYPE | 不支持的文件类型 |
| DISK_FULL | 磁盘空间不足 |

### 认证相关错误代码

| 错误代码 | 说明 |
|----------|------|
| INVALID_INPUT | 输入无效 |
| INVALID_USERNAME | 用户名格式错误 |
| INVALID_PASSWORD | 密码格式错误 |
| USER_NOT_FOUND | 用户不存在 |
| USER_DISABLED | 用户已禁用 |
| USER_LOCKED | 用户已锁定 |
| ACCOUNT_EXPIRED | 账户已过期 |
| PASSWORD_INCORRECT | 密码错误 |

## 权限系统

### 用户角色

| 角色 | 权限描述 |
|------|----------|
| admin | 系统管理员，拥有所有权限 |
| user | 普通用户，有限的文件操作权限 |
| guest | 访客用户，只读权限 |

### 权限类型

| 权限类型 | 说明 |
|----------|------|
| browse | 浏览目录和文件 |
| upload | 上传文件 |
| download | 下载文件 |
| delete | 删除文件和目录 |
| createFolder | 创建目录 |
| rename | 重命名文件和目录 |

### 权限检查流程

1. **用户认证**：验证用户身份
2. **角色检查**：管理员用户跳过权限检查
3. **路径权限**：检查用户是否有特定路径的操作权限
4. **缓存优化**：使用缓存减少重复权限检查

## 性能优化

### 缓存策略

| 缓存类型 | TTL | 说明 |
|----------|-----|------|
| 用户权限 | 5分钟 | 缓存用户权限检查结果 |
| 文件树 | 1分钟 | 缓存目录树结构 |
| 路径映射 | 30分钟 | 缓存客户端到服务器的路径映射 |
| 目录列表 | 2分钟 | 缓存目录内容列表 |

### 性能监控

系统内置性能监控功能：

- 请求响应时间监控
- 内存使用情况监控
- 慢查询记录
- 缓存命中率统计

### 内存管理

- 自动垃圾回收
- 内存阈值监控
- 大文件处理优化

## 安全特性

### 输入验证

- 用户名长度限制（2-50字符）
- 路径格式验证
- 文件类型检查
- 上传文件大小限制

### 会话安全

- HttpOnly Cookie
- Secure Cookie（生产环境）
- SameSite Cookie
- 会话超时机制

### 访问控制

- 基于角色的权限控制
- 细粒度文件权限
- 路径访问限制
- 操作日志记录

## 开发指南

### 环境变量

| 变量名 | 默认值 | 说明 |
|--------|--------|------|
| PORT | 3001 | 服务端口 |
| NODE_ENV | development | 运行环境 |
| SESSION_SECRET | file-manager-secret-key | 会话密钥 |

### 本地开发

```bash
# 安装依赖
npm install

# 启动开发服务器
npm start

# 运行测试
npm test
```

### 代码规范

- 使用 ESLint 进行代码检查
- 遵循 RESTful API 设计原则
- 完善的错误处理和日志记录
- 统一的响应格式

## 更新日志

### v2.0.0

- 🆕 统一错误处理中间件
- 🆕 性能监控和缓存系统
- 🆕 完善的API文档
- ✨ 登录验证逻辑改进
- ✨ 权限系统优化
- 🔒 安全性增强

---

## 联系方式

如有问题或建议，请联系开发团队。

**文档版本**: 2.0.0  
**最后更新**: 2024-01-01