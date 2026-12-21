# Bootstrap 5.3.0 快速参考指南

## 📋 更新清单

- [x] npm 包安装：`npm install bootstrap@5.3.0 bootstrap-icons@1.13.0`
- [x] CSS 文件复制：`public/css/` 
  - bootstrap.min.css (227.5 KB)
  - bootstrap.min.css.map (575.5 KB)
  - bootstrap-icons.css (97.2 KB)
  - bootstrap-icons.json, bootstrap-icons.min.css, bootstrap-icons.scss
  
- [x] JS 文件复制：`public/js/`
  - bootstrap.bundle.min.js (78.5 KB)
  - bootstrap.bundle.min.js.map (320.9 KB)

- [x] 字体文件复制：`public/fonts/`
  - bootstrap-icons.woff (176.1 KB)
  - bootstrap-icons.woff2 (130.9 KB)

- [x] package.json 更新
  - "bootstrap": "^5.3.0"
  - "bootstrap-icons": "^1.13.0"

## ✅ 验证步骤

### 方式 1：自动验证脚本
```bash
node verify-bootstrap-update.js
```

### 方式 2：手动检查
1. 检查 package.json 版本
2. 访问 public/css/bootstrap.min.css 
3. 访问 public/js/bootstrap.bundle.min.js
4. 启动项目并在浏览器测试

## 🚀 启动项目

```bash
# 安装依赖（如果需要）
npm install

# 开发模式
npm run dev

# 生产模式
npm start

# 使用 HTTPS
npm run dev:https
```

## 📚 常用 Bootstrap 5.3.0 类

### 网格系统
```html
<div class="container">
  <div class="row">
    <div class="col-md-6">
      <!-- 内容 -->
    </div>
  </div>
</div>
```

### 按钮
```html
<button class="btn btn-primary">主按钮</button>
<button class="btn btn-secondary">次按钮</button>
<button class="btn btn-danger">危险按钮</button>
```

### 模态框
```html
<button class="btn btn-primary" data-bs-toggle="modal" data-bs-target="#myModal">
  打开模态框
</button>

<div class="modal" id="myModal">
  <div class="modal-dialog">
    <div class="modal-content">
      <!-- 模态内容 -->
    </div>
  </div>
</div>

<script>
  const modal = new bootstrap.Modal(document.getElementById('myModal'));
  modal.show();
</script>
```

### 表单
```html
<div class="mb-3">
  <label for="email" class="form-label">邮箱</label>
  <input type="email" class="form-control" id="email">
</div>
```

### 卡片
```html
<div class="card">
  <div class="card-header">
    <h5 class="card-title">标题</h5>
  </div>
  <div class="card-body">
    <!-- 内容 -->
  </div>
</div>
```

## 🎨 Bootstrap Icons 5.3.0 用法

### 基本使用
```html
<link href="/css/bootstrap-icons.css" rel="stylesheet">

<!-- 使用图标 -->
<i class="bi bi-house-fill"></i>
<i class="bi bi-pencil"></i>
<i class="bi bi-trash"></i>
<i class="bi bi-download"></i>
<i class="bi bi-upload"></i>
```

### 常用图标
```html
<i class="bi bi-home"></i>              <!-- 首页 -->
<i class="bi bi-file-text"></i>         <!-- 文件 -->
<i class="bi bi-folder"></i>            <!-- 文件夹 -->
<i class="bi bi-search"></i>            <!-- 搜索 -->
<i class="bi bi-user"></i>              <!-- 用户 -->
<i class="bi bi-gear"></i>              <!-- 设置 -->
<i class="bi bi-info-circle"></i>       <!-- 信息 -->
<i class="bi bi-exclamation-triangle"></i> <!-- 警告 -->
<i class="bi bi-check-circle"></i>      <!-- 成功 -->
<i class="bi bi-x-circle"></i>          <!-- 错误 -->
```

## 🔧 JavaScript API

### Modal (模态框)
```javascript
// 创建实例
const modal = new bootstrap.Modal(element);

// 显示
modal.show();

// 隐藏
modal.hide();

// 切换
modal.toggle();

// 获取实例
const modalInstance = bootstrap.Modal.getInstance(element);
```

### Dropdown (下拉菜单)
```javascript
// 创建实例
const dropdown = new bootstrap.Dropdown(element);

// 显示
dropdown.show();

// 隐藏
dropdown.hide();

// 切换
dropdown.toggle();
```

### Collapse (折叠)
```javascript
// 创建实例
const collapse = new bootstrap.Collapse(element);

// 显示
collapse.show();

// 隐藏
collapse.hide();

// 切换
collapse.toggle();
```

## 📊 项目结构

```
file-manager-system-v5.0.0/
├── public/
│   ├── css/
│   │   ├── bootstrap.min.css          ← Bootstrap 5.3.0 核心
│   │   ├── bootstrap.min.css.map
│   │   ├── bootstrap-icons.css        ← Bootstrap Icons
│   │   ├── bootstrap-icons.min.css
│   │   └── *.css                      ← 项目自定义样式
│   ├── js/
│   │   ├── bootstrap.bundle.min.js    ← Bootstrap 5.3.0 完整包
│   │   ├── bootstrap.bundle.min.js.map
│   │   └── *.js                       ← 项目自定义脚本
│   └── fonts/
│       ├── bootstrap-icons.woff
│       └── bootstrap-icons.woff2
├── views/
│   └── *.ejs                          ← EJS 模板
├── package.json
└── verify-bootstrap-update.js         ← 验证脚本
```

## 🆕 Bootstrap 5.3.0 新特性

### CSS 变量
```css
/* 访问 Bootstrap CSS 变量 */
:root {
  --bs-primary: #0d6efd;
  --bs-secondary: #6c757d;
  --bs-danger: #dc3545;
  /* 更多变量... */
}

/* 自定义变量 */
.custom-element {
  background-color: var(--bs-primary);
}
```

### 新增工具类
- `gap-*`: 间距工具类
- `position-relative/absolute/fixed/sticky`: 定位工具类
- `overflow-*`: 溢出处理工具类
- `border-*`: 边框工具类

## ⚠️ 常见问题

### Q: 如何更换主题色？
A: 修改 CSS 变量或在项目 CSS 中覆盖：
```css
:root {
  --bs-primary: #your-color;
}
```

### Q: 如何修改字体？
A: 在项目 CSS 中修改 body 字体：
```css
body {
  font-family: 'Your Font', sans-serif;
}
```

### Q: Icons 没有显示？
A: 确保引入了 bootstrap-icons.css 和字体文件路径正确

### Q: 模态框不工作？
A: 确保引入了 bootstrap.bundle.min.js（包含 Popper.js）

## 📞 支持和文档

- Bootstrap 官方文档：https://getbootstrap.com/docs/5.3/
- Bootstrap Icons：https://icons.getbootstrap.com/
- 本项目文档：BOOTSTRAP_UPDATE_REPORT.md

## ✨ 更新日期

- 更新时间：2025-12-26
- Bootstrap 版本：5.3.0
- Bootstrap Icons 版本：1.13.0

---

需要帮助？运行 `node verify-bootstrap-update.js` 来验证更新状态。
