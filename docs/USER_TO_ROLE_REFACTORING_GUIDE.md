# 用户管理 → 角色管理 重构指南

## 概述

本文档提供将"用户管理"重构为"角色管理"的完整指南。

**重要说明**：
- ✅ 只修改文字描述、文件命名、变量命名、方法命名
- ✅ 不改变任何代码逻辑和功能
- ✅ 不修改API路由端点（保持向后兼容）
- ✅ 所有修改为纯重命名和文本替换

---

## 文件重构映射表

| 原文件名 | 新文件名 | 说明 |
|---------|---------|------|
| `routes/admin.js` | `routes/roles.js` | 用户管理路由 → 角色管理路由 |
| `views/admin.ejs` | `views/roles.ejs` | 用户管理页面 → 角色管理页面 |
| `views/admin/components/user_table.ejs` | `views/roles/components/role_table.ejs` | 用户表格 → 角色表格 |
| `views/admin/components/modals/add_user.ejs` | `views/roles/components/modals/add_role.ejs` | 添加用户 → 添加角色 |
| `views/admin/components/modals/edit_user.ejs` | `views/roles/components/modals/edit_role.ejs` | 编辑用户 → 编辑角色 |
| `views/admin/components/modals/user_status.ejs` | `views/roles/components/modals/role_status.ejs` | 用户状态 → 角色状态 |
| `public/js/admin.js` | `public/js/roles.js` | 用户管理脚本 → 角色管理脚本 |
| `public/css/admin.css` | `public/css/roles.css` | 用户管理样式 → 角色管理样式 |

---

## 变量和方法重构映射表

### 通用变量映射

| 原变量名/方法名 | 新变量名/方法名 | 说明 |
|---------------|---------------|------|
| `user` | `role` | 用户对象 → 角色对象 |
| `users` | `roles` | 用户列表 → 角色列表 |
| `username` | `rolename` | 用户名 → 角色名 |
| `getUser()` | `getRole()` | 获取用户 → 获取角色 |
| `loadUsers()` | `loadRoles()` | 加载用户 → 加载角色 |
| `saveUsers()` | `saveRoles()` | 保存用户 → 保存角色 |
| `addUser()` | `addRole()` | 添加用户 → 添加角色 |
| `updateUser()` | `updateRole()` | 更新用户 → 更新角色 |
| `deleteUser()` | `deleteRole()` | 删除用户 → 删除角色 |
| `checkUserStatus()` | `checkRoleStatus()` | 检查用户状态 → 检查角色状态 |
| `setUserStatus()` | `setRoleStatus()` | 设置用户状态 → 设置角色状态 |
| `getUserStatusSummary()` | `getRoleStatusSummary()` | 获取用户状态摘要 → 获取角色状态摘要 |
| `updateUserPermissions()` | `updateRolePermissions()` | 更新用户权限 → 更新角色权限 |
| `userTable` | `roleTable` | 用户表格ID → 角色表格ID |
| `addUserForm` | `addRoleForm` | 添加用户表单ID → 添加角色表单ID |
| `addUserModal` | `addRoleModal` | 添加用户模态框ID → 添加角色模态框ID |
| `editUserModal` | `editRoleModal` | 编辑用户模态框ID → 编辑角色模态框ID |
| `userStatusModal` | `roleStatusModal` | 用户状态模态框ID → 角色状态模态框ID |
| `loadUsers()` | `loadRoles()` | 前端加载用户 → 前端加载角色 |
| `displayUsers()` | `displayRoles()` | 显示用户 → 显示角色 |
| `editUser()` | `editRole()` | 编辑用户 → 编辑角色 |
| `deleteUser()` | `deleteRole()` | 删除用户 → 删除角色 |
| `manageUserStatus()` | `manageRoleStatus()` | 管理用户状态 → 管理角色状态 |
| `getUserStatus()` | `getRoleStatus()` | 获取用户状态 → 获取角色状态 |
| `currentUsers` | `currentRoles` | 当前用户列表 → 当前角色列表 |

### 前端函数映射（admin.js → roles.js）

| 原函数名 | 新函数名 |
|---------|---------|
| `function loadUsers()` | `function loadRoles()` |
| `function displayUsers(users)` | `function displayRoles(roles)` |
| `function getUserStatus(user)` | `function getRoleStatus(role)` |
| `function addUser()` | `function addRole()` |
| `function editUser(username)` | `function editRole(rolename)` |
| `function deleteUser(username)` | `function deleteRole(rolename)` |
| `function manageUserStatus(username)` | `function manageRoleStatus(rolename)` |
| `function saveUser()` | `function saveRole()` |
| `function saveUserStatus()` | `function saveRoleStatus()` |

---

## 文字描述重构映射表

### 页面标题和导航

| 原文字 | 新文字 |
|-------|-------|
| `用户管理` | `角色管理` |
| `用户管理 - 档案/案卷管理系统` | `角色管理 - 档案/案卷管理系统` |
| `用户名` | `角色名` |
| `添加用户` | `添加角色` |
| `添加新用户` | `添加新角色` |
| `编辑用户` | `编辑角色` |
| `删除用户` | `删除角色` |
| `用户状态` | `角色状态` |
| `修改用户状态` | `修改角色状态` |

### 表格列标题

| 原文字 | 新文字 |
|-------|-------|
| `用户名` | `角色名` |
| `用户列表` | `角色列表` |
| `加载用户列表` | `加载角色列表` |
| `加载用户列表失败` | `加载角色列表失败` |

### 表单标签和提示

| 原文字 | 新文字 |
|-------|-------|
| `用户名和密码不能为空` | `角色名和密码不能为空` |
| `用户已存在` | `角色已存在` |
| `用户添加成功` | `角色添加成功` |
| `添加用户失败` | `添加角色失败` |
| `用户信息更新成功` | `角色信息更新成功` |
| `更新用户信息失败` | `更新角色信息失败` |
| `用户删除成功` | `角色删除成功` |
| `删除用户失败` | `删除角色失败` |
| `不能删除管理员账户` | `不能删除管理员角色` |
| `用户不存在` | `角色不存在` |
| `新密码不能为空` | `新密码不能为空` |
| `密码修改成功` | `密码修改成功` |
| `修改密码失败` | `修改密码失败` |
| `用户状态更新成功` | `角色状态更新成功` |
| `更新用户状态失败` | `更新角色状态失败` |
| `获取用户状态失败` | `获取角色状态失败` |

### 错误消息

| 原文字 | 新文字 |
|-------|-------|
| `获取用户列表失败` | `获取角色列表失败` |
| `请求体不能为空` | `请求体不能为空` |
| `没有要更新的内容` | `没有要更新的内容` |
| `请求数据格式错误` | `请求数据格式错误` |
| `用户账户已被禁用` | `角色账户已被禁用` |
| `用户账户已被锁定` | `角色账户已被锁定` |
| `用户账户已过期` | `角色账户已过期` |
| `用户名不存在` | `角色名不存在` |

### 按钮文本

| 原文字 | 新文字 |
|-------|-------|
| `添加用户` | `添加角色` |
| `编辑` | `编辑` |
| `状态` | `状态` |
| `删除` | `删除` |
| `取消` | `取消` |
| `保存` | `保存` |
| `系统管理员` | `系统角色` |

---

## 详细文件修改指南

### 1. routes/admin.js → routes/roles.js

#### 路由端点保持不变（向后兼容）

**保留原路由**（不修改）：
- `GET /admin/users`
- `POST /admin/users`
- `PUT /admin/users/:username`
- `DELETE /admin/users/:username`
- `PUT /admin/users/:username/password`
- `PUT /admin/users/:username/status`
- `GET /admin/users/:username/status`

#### 变量和函数重命名

```javascript
// 原代码
const { loadUsers, saveUsers, addUser, updateUserPermissions, updateUser, deleteUser } = require('../utils/permissions');

// 修改为
const { 
  loadRoles: loadUsers,      // 保留原函数名
  saveRoles: saveUsers,      // 保留原函数名
  addRole: addUser,          // 保留原函数名
  updateRolePermissions: updateUserPermissions,
  updateRole: updateUser,     // 保留原函数名
  deleteRole: deleteUser      // 保留原函数名
} = require('../utils/permissions');
```

**或创建新导出**（推荐）：
```javascript
// routes/roles.js 新增
const { 
  loadUsers: loadRoles,
  saveUsers: saveRoles,
  addUser: addRole,
  updateUserPermissions: updateRolePermissions,
  updateUser: updateRole,
  deleteUser: deleteRole,
  checkUserStatus: checkRoleStatus,
  getUserStatusSummary: getRoleStatusSummary
} = require('../utils/permissions');
```

#### 注释和日志修改

```javascript
// 原代码
// 获取所有用户列表
router.get('/users', requireAdmin, (req, res) => {
  const users = loadUsers();
  console.log('获取用户列表失败:', error);
  res.status(500).json({ error: '获取用户列表失败' });
});

// 修改为
// 获取所有角色列表
router.get('/users', requireAdmin, (req, res) => {
  const roles = loadRoles();
  console.log('获取角色列表失败:', error);
  res.status(500).json({ error: '获取角色列表失败' });
});
```

---

### 2. utils/permissions.js

#### 函数导出重命名（创建别名）

```javascript
// 在 module.exports 之前添加别名
module.exports = {
  // 原函数名（保持向后兼容）
  loadUsers,
  saveUsers,
  getUser,
  checkUserStatus,
  setUserStatus,
  getUserStatusSummary,
  hasPermission,
  strictPermissionCheck,
  validatePathSecurity,
  getBrowsableDirectories,
  filterItemsByPermission,
  addUser,
  updateUserPermissions,
  updateUser,
  deleteUser,
  hasArchivePermission,
  getArchiveTarget,
  hasModifyPermission,
  
  // 新函数名（别名）
  loadRoles: loadUsers,
  saveRoles: saveUsers,
  addRole: addUser,
  updateRolePermissions: updateUserPermissions,
  updateRole: updateUser,
  deleteRole: deleteUser,
  checkRoleStatus: checkUserStatus,
  setRoleStatus: setUserStatus,
  getRoleStatusSummary: getUserStatusSummary
};
```

#### 注释修改

```javascript
// 原代码
/**
 * 加载用户配置
 */
function loadUsers() {
  // ...
}

/**
 * 保存用户配置
 */
function saveUsers(users) {
  // ...
}

// 修改为
/**
 * 加载角色配置
 */
function loadUsers() {
  // ...
}

/**
 * 保存角色配置
 */
function saveUsers(users) {
  // ...
}
```

---

### 3. views/admin.ejs → views/roles.ejs

#### 页面标题和导航

```html
<!-- 原代码 -->
<title>用户管理 - 档案/案卷管理系统</title>
<a class="nav-link active" href="/admin">用户管理</a>
<%- include('admin/components/user_table') %>
<%- include('admin/components/modals/add_user') %>
<%- include('admin/components/modals/edit_user') %>
<%- include('admin/components/modals/user_status') %>

<script>
    if (typeof loadUsers === 'function') {
        loadUsers();
    }
</script>

<!-- 修改为 -->
<title>角色管理 - 档案/案卷管理系统</title>
<a class="nav-link active" href="/admin">角色管理</a>
<%- include('roles/components/role_table') %>
<%- include('roles/components/modals/add_role') %>
<%- include('roles/components/modals/edit_role') %>
<%- include('roles/components/modals/role_status') %>

<script>
    if (typeof loadRoles === 'function') {
        loadRoles();
    }
</script>
```

---

### 4. views/admin/components/user_table.ejs → views/roles/components/role_table.ejs

```html
<!-- 原代码 -->
<h5>用户管理</h5>
<button>添加用户</button>
<th>用户名</th>
<tbody id="userTable">
<div class="spinner-border">加载中...</div>

<!-- 修改为 -->
<h5>角色管理</h5>
<button>添加角色</button>
<th>角色名</th>
<tbody id="roleTable">
<div class="spinner-border">加载中...</div>
```

---

### 5. views/admin/components/modals/add_user.ejs → views/roles/components/modals/add_role.ejs

```html
<!-- 原代码 -->
<div class="modal fade" id="addUserModal">
<h5 class="modal-title">添加新用户</h5>
<form id="addUserForm">
<label for="add_username">用户名</label>
<label for="add_password">密码</label>
<label for="add_role">角色</label>
<label for="add_description">描述</label>
<button onclick="addUser()">添加</button>

<!-- 修改为 -->
<div class="modal fade" id="addRoleModal">
<h5 class="modal-title">添加新角色</h5>
<form id="addRoleForm">
<label for="add_username">角色名</label>
<label for="add_password">密码</label>
<label for="add_role">角色</label>
<label for="add_description">描述</label>
<button onclick="addRole()">添加</button>
```

---

### 6. public/js/admin.js → public/js/roles.js

#### 全局变量和函数重命名

```javascript
// 原代码
let currentUsers = [];

function loadUsers() {
    fetch('/admin/users')
        .then(response => response.json())
        .then(data => {
            currentUsers = data;
            displayUsers(data);
        })
        .catch(error => {
            console.error('加载用户列表失败:', error);
            showToast('加载用户列表失败', 'error');
        });
}

function displayUsers(users) {
    const tbody = document.getElementById('userTable');
    // ...
}

function getUserStatus(user) {
    // ...
}

function addUser() {
    // ...
}

function editUser(username) {
    // ...
}

function deleteUser(username) {
    // ...
}

// 修改为
let currentRoles = [];

function loadRoles() {
    fetch('/admin/users')  // API端点保持不变
        .then(response => response.json())
        .then(data => {
            currentRoles = data;
            displayRoles(data);
        })
        .catch(error => {
            console.error('加载角色列表失败:', error);
            showToast('加载角色列表失败', 'error');
        });
}

function displayRoles(roles) {
    const tbody = document.getElementById('roleTable');
    // ...
}

function getRoleStatus(role) {
    // ...
}

function addRole() {
    // ...
}

function editRole(rolename) {
    // ...
}

function deleteRole(rolename) {
    // ...
}
```

---

### 7. app.js 路由挂载

#### 保持原路由（向后兼容）

```javascript
// 原代码（保持不变）
app.use('/admin', requireAuth, require('./routes/admin'));

// 修改后（可选，创建别名）
app.use('/admin', requireAuth, require('./routes/admin'));  // 保持原路由
// app.use('/roles', requireAuth, require('./routes/roles'));  // 新路由（可选）
```

---

## 批量替换建议

### 使用VSCode批量替换

1. **打开查找和替换** (Ctrl + H)
2. **选择文件范围**：
   - 先修改 `routes/roles.js`
   - 然后修改 `views/roles/` 目录
   - 最后修改 `public/js/roles.js`

3. **常用替换对**（按顺序执行）：

| 查找 | 替换 | 说明 |
|-----|-----|------|
| 用户管理 | 角色管理 | 页面标题 |
| 用户列表 | 角色列表 | 列表显示 |
| 用户名 | 角色名 | 表单和表格 |
| 添加用户 | 添加角色 | 按钮 |
| 用户状态 | 角色状态 | 状态管理 |
| loadUsers() | loadRoles() | 函数调用 |
| displayUsers( | displayRoles( | 函数调用 |
| getUserStatus( | getRoleStatus( | 函数调用 |
| addUser( | addRole( | 函数调用 |
| editUser( | editRole( | 函数调用 |
| deleteUser( | deleteRole( | 函数调用 |
| currentUsers | currentRoles | 变量 |
| userTable | roleTable | DOM元素ID |
| addUserForm | addRoleForm | DOM元素ID |
| addUserModal | addRoleModal | DOM元素ID |
| editUserModal | editRoleModal | DOM元素ID |
| userStatusModal | roleStatusModal | DOM元素ID |

---

## 向后兼容性保证

### API端点保持不变

所有API端点保持原路径，不修改：

- `GET /admin/users` ✅ 保持
- `POST /admin/users` ✅ 保持
- `PUT /admin/users/:username` ✅ 保持
- `DELETE /admin/users/:username` ✅ 保持
- `PUT /admin/users/:username/password` ✅ 保持
- `PUT /admin/users/:username/status` ✅ 保持
- `GET /admin/users/:username/status` ✅ 保持

### 访问路径保持不变

- `/admin` → 继续可用
- `/users` API → 继续可用

### 数据库结构保持不变

- `config/users.json` → 不修改，继续使用
- 数据结构 → 不改变

### 函数别名导出

在 `utils/permissions.js` 中同时导出新旧函数名：

```javascript
module.exports = {
  // 原函数名（保持兼容）
  loadUsers,
  saveUsers,
  addUser,
  updateUser,
  deleteUser,
  
  // 新函数名（别名）
  loadRoles: loadUsers,
  saveRoles: saveUsers,
  addRole: addUser,
  updateRole: updateUser,
  deleteRole: deleteUser
};
```

---

## 测试清单

重构完成后，请测试以下功能：

### 功能测试

- [ ] 打开角色管理页面 `/admin`
- [ ] 查看角色列表正确显示
- [ ] 点击"添加角色"按钮，模态框正确打开
- [ ] 填写角色信息并保存
- [ ] 编辑角色信息
- [ ] 修改角色状态
- [ ] 删除角色（非admin）
- [ ] 刷新页面，数据持久化

### API测试

- [ ] GET `/admin/users` 返回角色列表
- [ ] POST `/admin/users` 成功创建角色
- [ ] PUT `/admin/users/:username` 成功更新角色
- [ ] DELETE `/admin/users/:username` 成功删除角色
- [ ] PUT `/admin/users/:username/status` 成功更新状态

### 兼容性测试

- [ ] 原有API端点继续工作
- [ ] 旧代码引用（如果存在）不报错
- [ ] 浏览器控制台无错误
- [ ] 网络请求成功

---

## 注意事项

1. **不修改代码逻辑**：所有修改仅限命名和文字描述
2. **保持API兼容**：所有API端点保持原路径
3. **函数别名**：在 permissions.js 中导出新旧函数名
4. **数据不变**：users.json 文件和数据结构不改变
5. **渐进式重构**：可以分文件逐步替换
6. **充分测试**：每完成一个文件修改就进行测试

---

## 重构步骤建议

1. **第一步**：创建新的角色管理文件
   - 复制原文件并重命名
   - 批量替换文字和变量名

2. **第二步**：修改 permissions.js
   - 添加函数别名导出
   - 修改注释

3. **第三步**：更新 app.js
   - 保持原路由
   - （可选）添加新路由别名

4. **第四步**：测试
   - 功能测试
   - API测试
   - 兼容性测试

5. **第五步**：清理（可选）
   - 删除旧的"用户管理"文件（在充分测试后）

---

**版本**: 1.0.0  
**创建日期**: 2025-12-26  
**重构原则**: 只修改命名和文字，不改变逻辑
