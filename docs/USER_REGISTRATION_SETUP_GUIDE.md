# 用户注册功能部署指南

## 概述

本次更新实现了完整的用户注册功能，包含以下新增文件：

### 新增文件列表

1. **视图文件**
   - `views/register.ejs` - 注册页面视图

2. **样式文件**
   - `public/css/register.css` - 注册页面样式

3. **脚本文件**
   - `public/js/register.js` - 注册页面前端逻辑

4. **路由文件**
   - `routes/register.js` - 注册路由和业务逻辑

---

## 手动配置步骤

### 步骤1: 在 app.js 中挂载注册路由

在 `app.js` 文件中，找到管理员路由挂载部分（约第728-733行），在其后添加注册路由：

```javascript
// 管理员路由
try {
  app.use('/admin', requireAuth, require('./routes/admin'));
  console.log('  ✓ admin路由');
} catch (adminError) {
  console.warn('⚠️  admin路由导入失败:', adminError.message);
}

// 【新增】注册路由
try {
  app.use('/', require('./routes/register'));
  console.log('  ✓ register路由');
} catch (registerError) {
  console.warn('⚠️  register路由导入失败:', registerError.message);
}
```

**注意**：注册路由放在根路径 `/`，因为它包含 `/register` 的GET和POST端点。

### 步骤2: 在登录页面添加注册链接（可选）

在 `views/login.ejs` 或 `views/login/components/login_form.ejs` 中添加注册按钮。

**方式1：在 login_form.ejs 表单底部添加**

```html
<!-- 在 form 标签结束后添加 -->
</form>

<div class="register-link mt-3 text-center">
    还没有账户？<a href="/register" class="text-decoration-none">立即注册</a>
</div>

<div class="footer-decoration">
    <i class="bi bi-shield-check-fill text-success me-1"></i>
    安全通信 · 会话加密保护
</div>
```

**方式2：在 login.ejs 中添加**

```html
<!-- 在 </div class="card-body"> 之前添加 -->
<%- include('login/components/login_form') %>

<div class="register-link mt-3 text-center">
    还没有账户？<a href="/register" class="text-decoration-none">立即注册</a>
</div>
```

---

## 功能说明

### 注册页面特性

1. **工业实用主义设计风格**
   - 非对称布局（左65%信息区，右35%表单区）
   - 工业网格背景
   - 斜角分隔线装饰

2. **表单字段**
   - 基本信息：用户名、真实姓名、部门、手机号
   - 账户信息：密码、确认密码
   - 角色选择：访客（只读）、普通用户（基础权限）

3. **表单验证**
   - 用户名：3-20字符，字母数字下划线
   - 手机号：11位有效手机号
   - 密码：至少6字符
   - 确认密码：必须一致
   - 部门：必选

4. **交互功能**
   - 密码显示/隐藏切换
   - 实时输入验证
   - 角色卡片点击选择
   - 表单重置功能

### 注册逻辑

1. **用户信息存储**
   - 用户名（唯一标识）
   - 真实姓名
   - 部门
   - 手机号
   - 密码（bcrypt加密）
   - 角色（guest/user）
   - 状态（active）
   - 权限（根据角色分配默认值）
   - 描述
   - 创建时间
   - 更新时间

2. **默认权限分配**
   
   **访客（guest）**：
   - 浏览：E:\Public
   - 下载：E:\Public
   - 其他权限：无
   
   **普通用户（user）**：
   - 浏览：E:\Public
   - 上传：E:\Public
   - 下载：E:\Public
   - 删除：E:\Public
   - 创建文件夹：E:\Public
   - 重命名：E:\Public

3. **注册后状态**
   - 账户自动激活（active）
   - 分配基础权限
   - 需要管理员分配更多目录权限

---

## 访问方式

### 启动服务器后

访问注册页面：
```
http://localhost:3001/register
```

### 使用流程

1. 访问注册页面
2. 填写用户信息
3. 选择角色（访客/普通用户）
4. 点击"立即注册"
5. 注册成功后自动跳转到登录页面
6. 使用注册的用户名和密码登录

---

## 安全说明

1. **密码加密**：使用 bcrypt 进行密码哈希存储
2. **输入验证**：前后端双重验证
3. **SQL注入防护**：使用 JSON 文件存储，无 SQL 注入风险
4. **XSS防护**：使用 Helmet 安全头和 CSP 策略
5. **CSRF防护**：建议在生产环境添加 CSRF token

---

## 后期扩展

根据您的需求，后期可以将现有用户信息实现改为角色系统：

### 建议的实现方向

1. **创建角色管理模块**
   - `config/roles.json` - 角色配置文件
   - 定义各种角色及其默认权限

2. **修改用户注册逻辑**
   - 注册时选择角色（而不是固定角色）
   - 根据角色自动分配权限

3. **动态菜单和功能**
   - 根据用户角色动态加载菜单
   - 根据权限显示/隐藏功能按钮
   - 前端权限控制

4. **管理后台**
   - 角色管理界面
   - 用户-角色关联管理
   - 权限批量分配

---

## 测试建议

1. **正常流程测试**
   - 填写完整信息，成功注册
   - 使用注册账户登录

2. **异常情况测试**
   - 重复用户名注册
   - 手机号格式错误
   - 密码不一致
   - 必填字段缺失

3. **权限测试**
   - 访客账户只能浏览和下载
   - 普通用户可以上传和删除
   - 管理员分配新权限后生效

---

## 注意事项

1. **不修改原有文件**：本次更新未修改任何现有文件，所有功能都是新增的
2. **手动配置**：请按照上述步骤手动在 app.js 中挂载注册路由
3. **数据库备份**：修改前建议备份 `config/users.json`
4. **权限管理**：注册后的用户需要管理员分配更多目录权限
5. **生产环境**：建议添加邮箱验证、手机验证码等安全措施

---

## 技术栈

- **后端**: Express.js + EJS
- **前端**: Bootstrap 5 + Bootstrap Icons
- **密码加密**: bcryptjs
- **样式**: 自定义 CSS + Google Fonts
- **表单验证**: HTML5 + JavaScript

---

## 文件结构

```
file-manager-system-v5.0.0/
├── views/
│   └── register.ejs              [新增] 注册页面视图
├── public/
│   ├── css/
│   │   └── register.css          [新增] 注册页面样式
│   └── js/
│       └── register.js           [新增] 注册页面脚本
├── routes/
│   └── register.js               [新增] 注册路由
├── config/
│   └── users.json                [现有] 用户数据存储
├── app.js                        [需要手动修改]
├── views/login.ejs               [可选修改]
└── views/login/components/login_form.ejs  [可选修改]
```

---

## 联系与支持

如有问题，请检查：
1. app.js 中注册路由是否正确挂载
2. 控制台是否有错误日志
3. users.json 文件是否有写入权限
4. 端口是否正确（默认3001）

---

**版本**: 1.0.0  
**创建日期**: 2025-12-26  
**状态**: 待部署
