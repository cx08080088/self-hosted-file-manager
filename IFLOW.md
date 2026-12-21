# 文件管理系统 v6.0.0 - 项目上下文

## 项目概述

这是一个基于 Node.js 和 Express.js 的企业级文件管理系统，专为法务部门设计，提供安全的文件存储、管理和归档功能。

## 项目根目录文件说明

### 主要文件
- `app.js`: 主应用入口文件
- `package.json`: 项目依赖和脚本配置
- `jest.config.js`: Jest 测试框架配置
- `jsconfig.json`: JavaScript 项目配置
- `.gitignore`: Git 忽略文件配置

### 配置文件
- `IFLOW.md`: 项目上下文文档（本文件）
- `README.md`: 项目说明文档
- `00-READ-ME-FIRST.txt`: 首次阅读说明

### 证书和脚本
- `generate-cert.js`: 证书生成脚本
- `generate-cert-pure-js.js`: 纯 JavaScript 证书生成
- `generate-cert-selfsigned.js`: 自签名证书生成
- `setup-https.js`: HTTPS 设置脚本
- `setup-https-nodejs.js`: Node.js HTTPS 设置

### 服务器文件
- `server-https.js`: HTTPS 服务器
- `server-dual.js`: 双协议服务器
- `app-https.js`: HTTPS 应用配置

### 启动脚本
- `start-server.js`: 启动脚本
- `start-with-monitoring.js`: 带监控的启动脚本
- `server-monitor.js`: 服务器监控脚本
- `start.bat`: Windows 启动脚本
- `stop.bat`: Windows 停止脚本
- `restart-and-test.bat`: Windows 重启测试脚本

### 工具脚本
- `generate-passwords.js`: 密码生成工具
- `check-server-code.js`: 服务器代码检查
- `check-icon-display.js`: 图标显示检查
- `analyze-console.js`: 控制台分析
- `analyze-encoding-issue.js`: 编码问题分析
- `cleanup-console.js`: 控制台清理
- `syntax-analyzer.js`: 语法分析器
- `syntax-fix.js`: 语法修复工具

### 编码修复脚本
- `encoding-fixer.js`: 编码修复工具
- `fix_encoding.js`: 编码修复
- `fix-chinese-filename-encoding.js`: 中文文件名编码修复
- `fixed-encoding.js`: 修复后的编码
- `character-mapping-fix.js`: 字符映射修复
- `chinese-filename-fix-code.js`: 中文文件名修复代码
- `chinese-filename-fixed-code.js`: 修复后的中文文件名代码
- `final-chinese-filename-fix-code.js`: 最终中文文件名修复代码
- `final-chinese-filename-fix.js`: 最终中文文件名修复

### 验证和测试脚本
- `final-verification-test.js`: 最终验证测试
- `verification-complete.js`: 验证完成
- `quick-fix-verification.js`: 快速修复验证
- `critical-fixes-verification.js`: 关键修复验证
- `QUICK_BATCH_DELETE_TEST.js`: 快速批量删除测试

### 其他文件
- `antigravity.py`: Python 脚本
- `antigravity.yml`: YAML 配置
- `bootstrap.min.css.map.bak`: Bootstrap 映射备份
- `Untitled-1.json`: 未命名 JSON 文件

### 文档和报告
- `ENTERPRISE_IMPROVEMENTS_ROADMAP.md`: 企业改进路线图
- `UPLOAD_CHANGES.md`: 上传变更文档
- `UPLOAD_PERFORMANCE_GUIDE.txt`: 上传性能指南
- `UPLOAD_QUICK_REFERENCE.txt`: 上传快速参考
- `ZIP功能完成报告.js`: ZIP 功能完成报告
- `完整实现总结.js`: 完整实现总结
- `修复总结报告.js`: 修复总结报告
- `FILES_UPDATED.txt`: 更新文件列表
- `UPDATE_MANIFEST.txt`: 更新清单
- `UPDATE_SUMMARY.txt`: 更新摘要
- `UPDATE_TOOLS_QUICK_REFERENCE.txt`: 更新工具快速参考
- `UPDATE_TOOLS_v2_SUMMARY.txt`: 更新工具 v2 摘要
- `UPDATE_SCRIPT_IMPROVEMENTS.txt`: 更新脚本改进
- `PERFORMANCE_REVIEW_SUMMARY.txt`: 性能审查摘要
- `QUICK_START_UPDATE.txt`: 快速开始更新
- `PACK_INSTRUCTION.txt`: 打包说明
- `PACKAGE_STRUCTURE_SUMMARY.txt`: 包结构摘要
- `ai-work.txt`: AI 工作记录
- `企微函数.txt`: 企业微信函数

### 目录
- `.agent/`: Agent 配置
- `.augment-guidelines/`: 增强指南
- `.claude/`: Claude 配置
- `.codebuddy/`: CodeBuddy 配置
- `.codex/`: Codex 配置
- `.comate/`: Comate 配置
- `.cursor/`: Cursor 配置
- `.gemini/`: Gemini 配置
- `.github/`: GitHub 配置
- `.kiro/`: Kiro 配置
- `.lingma/`: Lingma 配置
- `.qoder/`: Qoder 配置
- `.qwen/`: Qwen 配置
- `.roo/`: Roo 配置
- `.rules/`: 规则配置
- `.trae/`: Trae 配置
- `.windsurf/`: Windsurf 配置
- `.venv/`: Python 虚拟环境
- `.vscode/`: VS Code 配置
- `archived-test-files/`: 归档测试文件
- `certs/`: SSL 证书
- `code-mode-mcp/`: 代码模式 MCP
- `config/`: 配置文件
- `controllers/`: 控制器
- `docs/`: 文档
- `logs/`: 日志文件
- `middleware/`: 中间件
- `models/`: 数据模型
- `node_modules/`: 依赖包
- `note/`: 笔记
- `package/`: 包目录
- `public/`: 公共资源
- `routes/`: 路由
- `rules/`: 规则
- `services/`: 服务
- `temp/`: 临时文件
- `temp-check/`: 临时检查
- `test-chinese-files/`: 中文文件测试
- `tests/`: 测试
- `uploads/`: 上传文件
- `utils/`: 工具函数
- `views/`: 视图模板

### 核心功能
- 用户认证和授权系统（基于角色的访问控制）
- 文件上传、下载、删除、重命名、移动
- 目录管理和浏览
- 文件搜索功能
- 文件归档功能（支持复杂度评估和批量处理）
- 操作历史记录（支持实时监控和过滤）
- 拖拽文件夹上传（支持递归上传）
- 中文文件名支持
- 路径遍历攻击防护
- 批量操作（批量删除、批量移动、批量下载）
- 管理员控制台（系统监控和用户管理）
- 角色和权限管理
- 用户注册和个人资料管理

### 技术栈
- **后端框架**: Express.js 5.1.0
- **模板引擎**: EJS 3.1.10
- **数据库**: MongoDB (Mongoose 9.0.1)
- **认证**: Passport.js + bcryptjs
- **安全**: Helmet
- **文件处理**: Multer, archiver, fs-extra
- **日志**: Winston
- **前端**: Bootstrap 5.3.0, Bootstrap Icons
- **测试**: Jest 29.7.0
- **开发工具**: Nodemon, ESLint
- **其他**: connect-flash, express-session, node-cache, rimraf

### 项目结构
```
file-manager-system-v6.0.0/
├── app.js                    # 主应用入口
├── config/                   # 配置文件
│   ├── app.json             # 应用配置（隐藏目录/文件）
│   ├── directories.json     # 目录映射配置
│   └── users.json           # 用户数据
├── controllers/              # 控制器
│   ├── FileController.js    # 文件操作控制器
│   ├── DirectoryController.js # 目录管理控制器
│   └── SearchController.js  # 搜索控制器
├── middleware/               # 中间件
│   ├── error-handler.js     # 错误处理
│   ├── performance.js       # 性能监控
│   ├── permissionMiddleware.js # 权限中间件
│   └── enhancedPermissionMiddleware.js # 增强权限中间件
├── models/                   # 数据模型
│   └── OperationHistory.js  # 操作历史模型
├── routes/                   # 路由
│   ├── files.js             # 文件路由
│   ├── directories.js       # 目录路由
│   ├── roles.js             # 角色管理路由
│   ├── roleManagement.js    # 角色管理路由（增强版）
│   ├── userManagement.js    # 用户管理路由
│   ├── userApi.js           # 用户 API 路由
│   ├── operation-history.js # 操作历史路由
│   ├── admin.js             # 管理员路由
│   ├── adminConsole.js      # 管理员控制台路由
│   ├── register.js          # 用户注册路由
│   └── profile.js           # 个人资料路由
├── services/                 # 业务逻辑服务
│   ├── FileService.js       # 文件服务
│   ├── ArchiveService.js    # 归档服务
│   ├── CacheService.js      # 缓存服务
│   ├── OperationHistoryService.js # 操作历史服务
│   ├── TaskService.js       # 任务服务
│   ├── permissionService.js # 权限服务
│   ├── roleService.js       # 角色服务
│   └── userDirectoryService.js # 用户目录服务
├── utils/                    # 工具函数
│   ├── permissions.js       # 权限管理
│   ├── permissions-optimized.js # 优化权限管理
│   ├── path-manager.js      # 路径管理
│   ├── taskManager.js       # 任务管理
│   ├── logger.js            # 日志工具
│   ├── operationTypes.js    # 操作类型配置
│   ├── asyncFileOperations.js # 异步文件操作
│   ├── delete-optimized.js  # 优化删除操作
│   └── tree-optimization.js # 树形结构优化
├── views/                    # EJS 模板
│   ├── login.ejs            # 登录页面
│   ├── register.ejs         # 注册页面
│   ├── profile.ejs          # 个人资料页面
│   ├── files.ejs            # 文件管理页面
│   ├── directory-management.ejs # 目录管理页面
│   ├── operation-history.ejs # 操作历史页面
│   ├── roles.ejs            # 角色管理页面
│   ├── role-management.ejs  # 角色管理页面（增强版）
│   ├── user-management.ejs  # 用户管理页面
│   ├── admin.ejs            # 管理员页面
│   ├── admin-console.ejs    # 管理员控制台页面
│   └── ssl-test.ejs         # SSL 测试页面
├── public/                   # 静态资源
│   ├── css/                 # 样式文件
│   ├── js/                  # JavaScript 文件
│   ├── fonts/               # 字体文件
│   ├── favicon/             # 网站图标
│   ├── batch-operations-enhanced.js # 增强批量操作
│   ├── batch-operations-enhanced-v2.js # 批量操作 v2
│   ├── ui-enhancements.js   # UI 增强
│   └── check-login.html     # 登录检查页面
├── tests/                    # 测试文件
│   ├── unit/                # 单元测试
│   │   └── FileService.test.js
│   └── setup.js             # 测试设置
├── logs/                     # 日志文件
├── certs/                    # SSL 证书目录
├── docs/                     # 文档目录
├── archived-test-files/      # 归档测试文件
└── node_modules/             # 依赖包
```

## 构建和运行

### 环境要求
- Node.js 14+
- MongoDB 4.4+
- Windows 7+ 或 Linux/macOS

### 安装依赖
```bash
npm install
```

### 启动开发服务器
```bash
npm run dev
```
或
```bash
nodemon app.js
```

### 启动生产服务器
```bash
npm start
```
或
```bash
node app.js
```

### 其他启动方式
- `start-server.js`: 自定义启动脚本
- `start-with-monitoring.js`: 带监控的启动脚本
- `server-monitor.js`: 服务器监控脚本

### 批处理脚本（Windows）
- `start.bat`: 启动服务器
- `stop.bat`: 停止服务器
- `restart-and-test.bat`: 重启并测试

### Shell 脚本（Linux/Mac）
- `refactor-script-generated.sh`: 重构脚本

### HTTPS 支持
生成自签名证书：
```bash
npm run setup:https
```

以 HTTPS 模式启动：
```bash
npm run start:https
```

开发模式 HTTPS：
```bash
npm run dev:https
```

### 双协议支持（HTTP + HTTPS）
```bash
npm run start:dual
```

开发模式双协议：
```bash
npm run dev:dual
```

### SSL/TLS 证书
- 证书存储位置：`certs/` 目录
- 支持自签名证书（开发环境）
- 支持正式证书（生产环境）
- 使用 PEM 格式证书
- 证书生成脚本：
  - `generate-cert.js`: 基础证书生成
  - `generate-cert-pure-js.js`: 纯 JavaScript 证书生成
  - `generate-cert-selfsigned.js`: 自签名证书生成

### HTTPS 配置
- 服务器文件：
  - `server-https.js`: HTTPS 服务器
  - `server-dual.js`: 双协议服务器
  - `app-https.js`: HTTPS 应用配置
- 支持 HTTP/2
- 支持会话恢复
- 支持证书自动更新

### 运行测试
```bash
# 运行所有测试
npm test

# 监听模式
npm run test:watch

# 生成覆盖率报告
npm run test:coverage

# 仅运行单元测试
npm run test:unit

# 仅运行集成测试
npm run test:integration
```

### 测试框架
- 使用 Jest 29.7.0 作为测试框架
- 使用 Supertest 进行 HTTP 测试
- 测试文件位于 `tests/` 目录
- 单元测试位于 `tests/unit/` 目录
- 集成测试位于 `tests/integration/` 目录

### 测试配置
- Jest 配置文件：`jest.config.js`
- 测试设置文件：`tests/setup.js`
- 支持测试覆盖率报告
- 支持监听模式
- 支持并行测试

### 代码检查
```bash
# 运行 ESLint
npm run lint

# 自动修复问题
npm run lint:fix
```

## 开发约定

### 代码风格
- 使用 ESLint 进行代码检查
- 遵循 JavaScript Standard Style
- 使用 2 空格缩进
- 使用单引号
- 每行最大长度 100 字符

### 命名约定
- **文件名**: 小写，使用连字符分隔（如 `file-controller.js`）
- **类名**: 大驼峰（如 `TaskManager`）
- **函数/变量**: 小驼峰（如 `getUser`）
- **常量**: 大写，下划线分隔（如 `MAX_FILE_SIZE`）
- **路由**: 小写，连字符分隔（如 `/operation-history`）

### 权限系统
项目使用基于角色的访问控制（RBAC），支持以下角色：
- **admin**: 管理员，拥有所有权限
- **user**: 普通用户，有特定目录的读写权限
- **guest**: 访客，只有只读权限

权限类型包括：
- `browse`: 浏览目录
- `upload`: 上传文件
- `download`: 下载文件
- `delete`: 删除文件
- `createFolder`: 创建文件夹
- `rename`: 重命名
- `modify`: 修改
- `archive`: 归档
- `archiveTarget`: 归档目标

权限检查流程：
1. 用户请求访问某个目录或文件
2. 系统检查用户是否已认证
3. 系统获取用户的角色和权限配置
4. 系统检查用户是否有请求操作的权限
5. 如果有权限，允许操作；否则拒绝

权限中间件：
- `permissionMiddleware.js`: 基础权限中间件
- `enhancedPermissionMiddleware.js`: 增强权限中间件，支持更复杂的权限检查

权限服务：
- `permissionService.js`: 权限服务封装
- `roleService.js`: 角色管理服务
- `userDirectoryService.js`: 用户目录服务

权限工具：
- `permissions.js`: 基础权限工具
- `permissions-optimized.js`: 优化权限工具

### 操作类型系统
系统使用统一的操作类型配置，确保所有页面和服务的一致性。

操作类型分类：
- **文件操作**: upload, download, copy, move, delete, rename
- **目录操作**: create_directory
- **归档操作**: archive, extract

操作类型配置（`utils/operationTypes.js`）：
```javascript
const OPERATION_TYPES = {
    upload: {
        label: '上传',
        icon: 'bi-upload',
        color: '#4CAF50',
        category: 'file'
    },
    download: {
        label: '下载',
        icon: 'bi-download',
        color: '#2196F3',
        category: 'file'
    },
    // ... 更多操作类型
};
```

可用函数：
- `getAllOperationTypes()`: 获取所有操作类型
- `getOperationTypeConfig(type)`: 获取操作类型配置
- `getOperationTypeLabel(type)`: 获取操作类型标签
- `getOperationTypeIcon(type)`: 获取操作类型图标
- `getOperationTypeColor(type)`: 获取操作类型颜色
- `getOperationTypeCategory(type)`: 获取操作类型分类
- `getOperationsByCategory(category)`: 按分类获取操作类型
- `getCategories()`: 获取分类列表
- `isValidOperationType(type)`: 验证操作类型是否有效
- `exportConfig()`: 导出配置（用于前端）

### 错误处理
- 使用统一的错误处理中间件（`middleware/error-handler.js`）
- 所有异步路由使用 `asyncHandler` 包装
- 错误响应格式统一为：
```json
{
  "success": false,
  "message": "错误描述",
  "error": "详细错误信息"
}
```

错误处理功能：
- `errorHandler`: 统一错误处理中间件
- `notFoundHandler`: 404 错误处理
- `requestIdMiddleware`: 请求 ID 中间件
- `asyncHandler`: 异步处理器包装器
- `successResponse`: 成功响应格式化

### 日志记录
- 使用 Winston 进行日志记录
- 日志级别：error, warn, info, debug
- 日志文件按日期轮转存储在 `logs/` 目录
- 所有请求都记录请求日志

日志功能：
- `logger`: 主日志记录器
- `requestLogger`: 请求日志记录器
- 日志文件按日期自动轮转
- 支持多种日志格式
- 支持日志级别过滤

日志文件位置：
- `logs/error-YYYY-MM-DD.log`: 错误日志
- `logs/combined-YYYY-MM-DD.log`: 综合日志
- `logs/exceptions-YYYY-MM-DD.log`: 异常日志

### 性能优化
- 使用内存缓存（node-cache）
- 性能监控中间件记录请求耗时
- 内存使用监控，超过阈值自动清理
- 文件操作使用异步方法

性能优化功能：
- `cacheManager`: 缓存管理器
- `performanceMonitor`: 性能监控器
- `performanceMiddleware`: 性能监控中间件
- `memoryMonitorMiddleware`: 内存监控中间件
- `startCleanupTasks`: 启动清理任务

优化策略：
- 缓存常用数据
- 使用异步操作
- 优化数据库查询
- 批量操作优化
- 文件流式处理
- 内存自动清理
- 任务队列管理

## 配置文件

### config/app.json
定义隐藏的目录和文件列表，用于过滤系统敏感路径。

```json
{
  "hiddenDirectories": [
    "$RECYCLE.BIN",
    "System Volume Information",
    "Recovery",
    "Windows",
    "Program Files",
    "Program Files (x86)",
    "ProgramData",
    "System32"
  ],
  "hiddenFiles": [
    "hiberfil.sys",
    "pagefile.sys",
    "swapfile.sys",
    "desktop.ini",
    "thumbs.db",
    ".DS_Store"
  ]
}
```

### config/directories.json
定义目录映射配置，包括：
- 系统根目录
- 公共目录
- 案件归档目录
- 法务工作目录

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
    "public": {
      "path": "/mnt/usb-archive/Public",
      "displayName": "公共目录",
      "icon": "🌐",
      "color": "#6f42c1",
      "description": "公共文件共享区",
      "type": "public"
    },
    "legal_archive": {
      "path": "/mnt/usb-archive/案件归档目录",
      "displayName": "案件归档目录",
      "icon": "📋",
      "color": "#0dcaf0",
      "description": "法务案件归档存储区",
      "type": "legal"
    },
    "legal_work_directory": {
      "path": "/mnt/usb-archive/法务工作目录",
      "displayName": "法务工作目录",
      "icon": "⚖️",
      "color": "#6f42c1",
      "description": "法务工作目录",
      "type": "legal"
    }
  },
  "defaultDirectories": ["/mnt/usb-archive/Public"],
  "systemDirectories": ["/mnt/usb-archive/"],
  "autoCreateDirectories": ["/mnt/usb-archive/Public"],
  "settings": {
    "autoCreateMissing": true,
    "validatePaths": true,
    "allowCustomDirectories": true,
    "maxDirectoryDepth": 5,
    "allowedDriveLetters": ["E"]
  }
}
```

### config/users.json
存储用户信息和权限配置，包括：
- 用户基本信息（用户名、密码、角色等）
- 权限配置（每个用户对不同目录的访问权限）
- 用户状态（启用/禁用/锁定）

用户配置示例：
```json
{
  "users": [
    {
      "username": "admin",
      "password": "$2a$10$...",
      "role": "admin",
      "status": "active",
      "permissions": {
        "root": ["browse", "upload", "download", "delete", "createFolder", "rename", "modify", "archive", "archiveTarget"],
        "public": ["browse", "upload", "download", "delete", "createFolder", "rename", "modify", "archive", "archiveTarget"],
        "legal_archive": ["browse", "upload", "download", "delete", "createFolder", "rename", "modify", "archive", "archiveTarget"],
        "legal_work_directory": ["browse", "upload", "download", "delete", "createFolder", "rename", "modify", "archive", "archiveTarget"]
      }
    }
  ]
}
```

## 服务层架构

### FileService.js
文件操作业务逻辑层，负责：
- 文件上传处理
- 文件下载处理
- 文件删除处理
- 文件重命名处理
- 文件详情获取

### ArchiveService.js
归档业务逻辑层，负责：
- 归档复杂度评估
- 归档操作执行
- 归档历史记录
- 归档目标管理

### CacheService.js
缓存服务，负责：
- 缓存数据存储
- 缓存数据获取
- 缓存数据清理
- 缓存性能监控

### OperationHistoryService.js
操作历史服务，负责：
- 操作记录创建
- 操作记录查询
- 操作记录过滤
- 操作记录统计

### TaskService.js
任务管理服务，负责：
- 任务创建
- 任务状态更新
- 任务进度跟踪
- 任务队列管理

### permissionService.js
权限服务，负责：
- 权限检查
- 权限验证
- 权限配置管理

### roleService.js
角色管理服务，负责：
- 角色创建
- 角色更新
- 角色删除
- 角色权限管理

### userDirectoryService.js
用户目录服务，负责：
- 用户目录映射
- 用户目录权限
- 用户目录管理

## 重要提示

### 安全注意事项
- 所有用户密码使用 bcrypt 加密存储
- 实施路径遍历攻击防护
- 使用 Helmet 增强 HTTP 安全性
- Session 使用 httpOnly 和 secure cookie
- 所有上传文件都经过验证
- 启用 CSP（Content Security Policy）
- 使用 HTTPS 加密传输
- 实施输入验证和输出编码

### 中文文件名支持
- 使用 iconv-lite 处理字符编码
- 支持中文文件名和目录名
- 上传和下载时正确处理编码
- 自动检测和修复编码问题

### 文件上传限制
- 单文件最大 2GB
- 支持大文件上传（服务器超时设置为 10 分钟）
- 支持拖拽文件夹上传（递归上传所有文件）
- 支持批量文件上传
- 文件类型验证
- 文件大小验证

### 数据库
- MongoDB 用于存储操作历史
- 用户数据存储在 JSON 文件中（config/users.json）
- 即使数据库连接失败，应用仍可运行（禁用操作历史功能）
- 使用 Mongoose 进行数据库操作
- 支持数据库连接池

## 默认账户

系统预置以下账户（密码已加密）：

| 用户名 | 角色 | 描述 |
|--------|------|------|
| admin | admin | 系统管理员，拥有所有权限 |
| user | user | 普通用户，有限权限 |
| guest | guest | 访客用户，只读权限 |

**注意**: 生产环境部署前请修改默认密码。

## 常见问题

### 端口被占用
修改 `app.js` 中的 PORT 常量或设置环境变量：
```bash
set PORT=3002
npm start
```

### MongoDB 连接失败
检查 MongoDB 服务是否运行，或修改 `MONGODB_URI` 环境变量。

### 环境变量配置
支持以下环境变量：
- `PORT`: 服务器端口（默认：3000）
- `MONGODB_URI`: MongoDB 连接字符串
- `HTTPS_PORT`: HTTPS 端口（默认：3443）
- `SESSION_SECRET`: Session 密钥
- `NODE_ENV`: 运行环境（development/production）

设置环境变量：
```bash
# Windows
set PORT=3000
set MONGODB_URI=mongodb://localhost:27017/file-manager

# Linux/Mac
export PORT=3000
export MONGODB_URI=mongodb://localhost:27017/file-manager
```

创建 `.env` 文件（推荐）：
```env
PORT=3000
MONGODB_URI=mongodb://localhost:27017/file-manager
HTTPS_PORT=3443
SESSION_SECRET=your-secret-key
NODE_ENV=production
```

### 文件上传失败
检查：
1. 上传目录是否有写入权限
2. 文件大小是否超过限制
3. 磁盘空间是否充足

### 中文文件名乱码
系统已内置中文文件名支持，如仍有问题请检查：
1. 文件系统编码设置
2. 浏览器编码设置
3. 系统区域设置

## 视图模板

### 主要页面
- `login.ejs`: 登录页面，支持用户名/密码登录
- `register.ejs`: 用户注册页面
- `profile.ejs`: 个人资料管理页面
- `files.ejs`: 文件管理主页面，支持文件浏览、上传、下载、删除等操作
- `directory-management.ejs`: 目录管理页面
- `operation-history.ejs`: 操作历史页面，支持实时监控和过滤
- `roles.ejs`: 角色管理页面
- `role-management.ejs`: 角色管理页面（增强版）
- `user-management.ejs`: 用户管理页面
- `admin.ejs`: 管理员页面
- `admin-console.ejs`: 管理员控制台页面，支持实时系统监控
- `ssl-test.ejs`: SSL 测试页面

### 组件
- `views/components/`: 可复用组件目录
- `views/login/`: 登录相关组件
- `views/admin/`: 管理员相关组件
- `views/directories/`: 目录相关组件
- `views/files/`: 文件相关组件
- `views/roles/`: 角色相关组件

## 前端资源

### CSS 文件
- `public/css/`: 样式文件目录
- 使用 Bootstrap 5.3.0 作为基础框架
- 使用 Bootstrap Icons 作为图标库
- 自定义样式覆盖和增强

### JavaScript 文件
- `public/js/`: JavaScript 文件目录
- `batch-operations-enhanced.js`: 增强批量操作功能
- `batch-operations-enhanced-v2.js`: 批量操作功能 v2 版本
- `ui-enhancements.js`: UI 增强功能
- 使用 Bootstrap 5.3.0 JavaScript 组件
- 使用 Bootstrap Icons
- 使用 Chart.js 进行数据可视化

### 字体文件
- `public/fonts/`: 字体文件目录
- 支持自定义字体

### 网站图标
- `public/favicon/`: 网站图标目录
- `public/favicon.ico`: 主图标文件

## 开发建议

### 添加新功能
1. 在 `services/` 中创建或修改服务层
2. 在 `controllers/` 中创建或修改控制器
3. 在 `routes/` 中定义路由
4. 在 `middleware/` 中添加中间件（如需要）
5. 在 `utils/` 中添加工具函数（如需要）
6. 在 `views/` 中创建前端模板（如需要）
7. 在 `public/js/` 中添加前端逻辑（如需要）
8. 在 `public/css/` 中添加样式（如需要）
9. 编写单元测试和集成测试
10. 更新文档

### 调试技巧
- 使用 `npm run dev` 启动开发服务器（自动重启）
- 查看浏览器控制台和服务器日志
- 使用 `console.log` 进行调试（生产环境会自动移除）
- 使用 Chrome DevTools 进行前端调试

### 性能优化建议
- 使用缓存减少重复计算
- 优化数据库查询
- 使用异步操作避免阻塞
- 定期清理日志文件
- 监控内存使用情况

## 更新日志

### v6.0.0
- 支持拖拽文件夹上传
- 优化文件上传性能
- 增强安全性（路径遍历防护）
- 改进中文文件名支持
- 优化用户权限系统
- 添加操作历史记录
- 改进错误处理和日志记录
- 添加管理员控制台（实时系统监控）
- 实现批量操作功能（批量删除、批量移动、批量下载）
- 添加角色和权限管理系统
- 实现用户注册功能
- 添加个人资料管理
- 优化归档功能（支持复杂度评估）
- 添加操作类型统一配置
- 实现任务管理系统
- 添加缓存服务
- 优化性能监控和内存管理
- 添加 HTTPS 支持
- 实现双协议支持（HTTP + HTTPS）
- 添加 SSE（Server-Sent Events）支持
- 优化文件树生成
- 改进权限中间件
- 添加用户目录服务
- 实现异步文件操作
- 优化删除操作性能
- 添加 UI 增强功能
- 实现批量操作增强版
- 添加 Chart.js 数据可视化
- 优化错误处理和日志记录
- 添加测试支持（Jest）
- 添加 ESLint 代码检查
- 优化中文文件名编码处理
- 添加文件选择和批量操作 UI
- 实现操作历史过滤功能
- 添加管理员侧边栏组件
- 优化归档历史功能
- 改进 403 错误处理
- 添加 CSP（Content Security Policy）支持
- 优化按钮和图标显示
- 添加表情符号图标支持
- 实现 ZIP 下载功能
- 优化批量下载性能
- 添加批量删除模态框
- 改进批量操作权限检查
- 添加批量操作诊断功能
- 优化批量操作性能
- 添加 Bootstrap Icons 统一支持
- 优化图表显示
- 修复各种已知问题

## 新增功能详解

### 管理员控制台
- 实时系统监控（CPU、内存、磁盘使用率）
- 用户活动监控
- 操作历史实时查看
- 系统性能指标可视化
- 使用 Chart.js 进行数据展示
- SSE 实时数据推送

### 批量操作
- 批量删除文件和文件夹
- 批量移动文件和文件夹
- 批量下载（打包为 ZIP）
- 批量操作进度显示
- 批量操作错误处理
- 批量操作权限验证

### 归档系统
- 归档复杂度评估
- 归档目标自动选择
- 归档历史记录
- 归档操作优化
- 支持大文件和大量文件归档

### 权限系统
- 基于角色的访问控制（RBAC）
- 细粒度权限配置
- 权限中间件（基础版和增强版）
- 权限服务
- 角色管理
- 用户目录服务

### 任务管理
- 异步任务处理
- 任务状态跟踪
- 任务进度监控
- 任务队列管理
- 任务历史记录

### 缓存系统
- 内存缓存（node-cache）
- 缓存服务封装
- 自动缓存清理
- 缓存性能监控

## 开发指南

### 添加新功能
1. 在 `services/` 中创建或修改服务层
2. 在 `controllers/` 中创建或修改控制器
3. 在 `routes/` 中定义路由
4. 在 `utils/` 中添加工具函数（如需要）
5. 在 `middleware/` 中添加中间件（如需要）
6. 在 `views/` 中创建前端模板（如需要）
7. 在 `public/js/` 中添加前端逻辑（如需要）
8. 编写单元测试和集成测试
9. 更新文档

### 代码规范
- 使用 ESLint 进行代码检查
- 遵循 JavaScript Standard Style
- 使用 2 空格缩进
- 使用单引号
- 每行最大长度 100 字符
- 添加适当的注释说明复杂逻辑

### 调试技巧
- 使用 `npm run dev` 启动开发服务器（自动重启）
- 查看浏览器控制台和服务器日志
- 使用 `console.log` 进行调试（生产环境会自动移除）
- 使用 Chrome DevTools 进行前端调试
- 使用管理员控制台监控系统状态
- 查看操作历史了解系统行为

### 性能优化建议
- 使用缓存减少重复计算
- 优化数据库查询
- 使用异步操作避免阻塞
- 定期清理日志文件
- 监控内存使用情况
- 使用批量操作提高效率
- 优化大文件处理
- 使用流式处理大文件

## 部署指南

### 环境准备
- 安装 Node.js 14+
- 安装 MongoDB 4.4+
- 配置环境变量（如需要）
- 准备 SSL 证书（生产环境）

### 生产环境部署
1. 安装依赖：`npm install --production`
2. 配置环境变量
3. 修改默认密码
4. 配置 MongoDB 连接
5. 配置 SSL 证书
6. 启动服务：`npm start` 或使用 HTTPS 模式
7. 配置反向代理（如 Nginx）
8. 配置防火墙规则
9. 设置日志轮转
10. 配置监控和告警

### 安全建议
- 修改默认管理员密码
- 使用强密码策略
- 启用 HTTPS
- 配置防火墙
- 定期更新依赖包
- 启用日志审计
- 限制文件上传大小
- 定期备份数据
- 使用环境变量存储敏感信息
- 启用 CSP（Content Security Policy）

## 故障排除

### 常见问题

#### 端口被占用
修改 `app.js` 中的 PORT 常量或设置环境变量：
```bash
set PORT=3002
npm start
```

#### MongoDB 连接失败
检查 MongoDB 服务是否运行，或修改 `MONGODB_URI` 环境变量。

#### 文件上传失败
检查：
1. 上传目录是否有写入权限
2. 文件大小是否超过限制
3. 磁盘空间是否充足
4. 用户是否有上传权限

#### 中文文件名乱码
系统已内置中文文件名支持，如仍有问题请检查：
1. 文件系统编码设置
2. 浏览器编码设置
3. 系统区域设置

#### 批量操作失败
检查：
1. 用户是否有相应权限
2. 文件路径是否正确
3. 磁盘空间是否充足
4. 查看操作历史了解详细错误

#### 内存使用过高
检查：
1. 是否有内存泄漏
2. 缓存是否正常清理
3. 大文件处理是否优化
4. 任务队列是否正常

#### HTTPS 证书问题
检查：
1. 证书文件是否存在
2. 证书是否过期
3. 证书路径是否正确
4. 使用 `npm run setup:https` 重新生成证书

## 联系方式

如有问题或建议，请联系开发团队。

## 许可证

ISC License