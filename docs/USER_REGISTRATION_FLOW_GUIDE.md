# 用户注册与权限管理流程指南

## 📋 概述

本文档详细描述了用户注册流程、目录创建和权限管理的完整实现。系统支持用户自注册，自动创建用户目录，并根据角色分配相应权限。

---

## 🔄 用户注册流程

### 流程图

```
用户填写注册表单
       ↓
   服务器验证数据
       ↓
   创建用户记录
       ↓
   创建用户根目录
       ↓
   设置用户权限
       ↓
   注册成功
```

### 详细步骤

1. **用户访问注册页面**
   - URL: `/register`
   - 填写用户名、真实姓名、部门、手机号、密码等信息
   - 选择用户角色（访客/普通用户）

2. **服务器验证输入**
   - 检查必填字段
   - 验证用户名格式（3-20字符，字母数字下划线）
   - 验证手机号格式（11位手机号）
   - 验证密码长度（至少6字符）
   - 检查用户名是否已存在

3. **创建用户记录**
   - 加密密码（bcrypt）
   - 保存用户信息到 `config/users.json`
   - 设置用户状态为 active

4. **创建用户根目录**
   - 目录命名规则：`用户名_部门_真实姓名`
   - 基础路径：`E:\Users\`
   - 创建子目录：
     - Documents/（文档）
     - Images/（图片）
     - Videos/（视频）
     - Downloads/（下载）
     - Archives/（归档）
   - 生成 README.txt 说明文件

5. **设置用户权限**
   - 根据角色分配权限
   - 普通用户对自己目录的完整权限
   - 访客对公共目录的只读权限

---

## 📁 目录结构

### 用户根目录

```
E:\Users\用户名_部门_真实姓名\
├── Documents\          # 文档目录
├── Images\             # 图片目录
├── Videos\             # 视频目录
├── Downloads\          # 下载目录
├── Archives\           # 归档目录
└── README.txt          # 说明文件
```

### 示例

用户名为 `zhangsan`，部门为 `技术部`，真实姓名为 `张三` 的用户目录：

```
E:\Users\zhangsan_技术部_张三\
├── Documents\
├── Images\
├── Videos\
├── Downloads\
├── Archives\
└── README.txt
```

---

## 🔐 权限体系

### 角色定义

1. **访客 (guest)**
   - 只能浏览和下载公共目录 (`E:\Public`)
   - 不能上传、修改、删除文件

2. **普通用户 (user)**
   - 对自己的根目录及子目录有完整权限：
     - 浏览 (browse)
     - 上传 (upload)
     - 下载 (download)
     - 修改 (modify)
     - 删除 (delete)
     - 创建文件夹 (createFolder)
     - 重命名 (rename)
     - 归档 (archive)
     - 归档目标 (archiveTarget)
   - 可以浏览和下载公共目录

3. **管理员 (admin)**
   - 对整个系统有完整权限
   - 可以管理所有用户和文件

### 权限验证流程

```
用户请求操作
       ↓
   检查用户认证状态
       ↓
   获取用户角色和权限
       ↓
   验证操作路径权限
       ↓
   检查目录所有者（普通用户）
       ↓
   允许或拒绝操作
```

---

## 🛠️ 技术实现

### 核心服务

1. **userDirectoryService.js**
   - 用户目录创建和管理
   - 目录命名规则处理
   - 目录信息查询

2. **permissionService.js**
   - 角色权限配置
   - 权限验证逻辑
   - 权限设置和更新

3. **permissionMiddleware.js**
   - HTTP请求权限验证中间件
   - 目录所有者检查
   - 综合权限验证

### API接口

1. **用户注册**
   - `GET /register` - 注册页面
   - `POST /register` - 提交注册表单

2. **用户权限API**
   - `GET /api/user/permissions` - 获取用户权限摘要
   - `GET /api/user/directory` - 获取用户目录信息
   - `POST /api/user/check-permission` - 检查特定路径权限
   - `GET /api/user/roles` - 获取角色配置（管理员）
   - `GET /api/user/profile` - 获取用户详细信息

---

## 📊 数据结构

### 用户记录

```json
{
  "username": "用户名",
  "password": "加密后的密码",
  "realName": "真实姓名",
  "department": "部门",
  "phone": "手机号",
  "role": "guest|user|admin",
  "status": "active|inactive",
  "enabled": true,
  "disabled": false,
  "locked": false,
  "expiresAt": null,
  "permissions": {
    "browse": ["用户目录路径", "/mnt/usb-archive/Public"],
    "upload": ["用户目录路径"],
    "download": ["用户目录路径", "/mnt/usb-archive/Public"],
    "modify": ["用户目录路径"],
    "delete": ["用户目录路径"],
    "createFolder": ["用户目录路径"],
    "rename": ["用户目录路径"],
    "archive": ["用户目录路径"],
    "archiveTarget": ["用户目录路径"]
  },
  "description": "用户描述",
  "createdAt": "创建时间",
  "updatedAt": "更新时间"
}
```

### 权限摘要

```json
{
  "username": "用户名",
  "role": "user",
  "roleName": "普通用户",
  "roleDescription": "标准用户权限，可以在自己的目录中执行所有操作",
  "permissions": {
    "browse": true,
    "upload": true,
    "download": true,
    "modify": true,
    "delete": true,
    "createFolder": true,
    "rename": true,
    "archive": true,
    "archiveTarget": true
  },
  "permissionPaths": {
    "browse": ["/mnt/usb-archive/Users\\zhangsan_技术部_张三", "/mnt/usb-archive/Public"],
    "upload": ["/mnt/usb-archive/Users\\zhangsan_技术部_张三"],
    // ... 其他权限路径
  }
}
```

---

## 🧪 测试

### 自动化测试

运行完整的注册流程测试：

```bash
node test-user-registration-flow.js
```

测试内容包括：
1. 用户注册
2. 用户登录
3. 权限API测试
4. 目录API测试
5. 权限检查测试
6. 公共目录访问测试
7. 测试数据清理

### 手动测试

1. **注册测试**
   - 访问 `http://localhost:3001/register`
   - 填写完整信息并提交
   - 检查是否创建用户目录

2. **登录测试**
   - 使用新注册的用户登录
   - 检查是否可以正常访问

3. **权限测试**
   - 在用户目录中上传文件
   - 尝试访问其他用户目录（应该失败）
   - 检查公共目录访问权限

---

## 🔧 故障排除

### 常见问题

1. **目录创建失败**
   - 检查 `E:\Users` 目录是否存在
   - 确保磁盘空间充足
   - 检查目录权限

2. **权限设置失败**
   - 检查 `config/users.json` 是否可写
   - 确保权限服务正常导入

3. **登录失败**
   - 检查密码是否正确加密
   - 确认用户状态为 active

4. **权限验证失败**
   - 检查权限中间件是否正确配置
   - 确认权限路径格式正确

### 调试技巧

1. **查看服务器日志**
   ```bash
   # 使用调试模式启动
   DEBUG=* node app.js
   ```

2. **检查用户配置**
   ```bash
   node -e "console.log(JSON.stringify(require('./utils/permissions').loadUsers(), null, 2))"
   ```

3. **验证目录创建**
   ```bash
   ls E:\Users
   ```

---

## 📚 相关文档

- `USER_REGISTRATION_IMPLEMENTATION_SUMMARY.md` - 用户注册功能实现总结
- `ROLE_MANAGEMENT_TEST_GUIDE.md` - 角色管理测试指南
- `test-user-registration-flow.js` - 注册流程测试脚本

---

## 🚀 部署注意事项

1. **目录权限**
   - 确保 `E:\Users` 目录存在且有创建子目录的权限
   - 定期清理无效的用户目录

2. **备份策略**
   - 定期备份 `config/users.json`
   - 备份用户数据目录

3. **安全考虑**
   - 定期检查用户权限配置
   - 监控异常访问行为
   - 考虑添加密码强度验证

---

**文档版本**: 1.0  
**最后更新**: 2025-12-26  
**维护者**: 系统开发团队