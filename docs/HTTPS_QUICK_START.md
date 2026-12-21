# 🔐 HTTPS 快速启动指南

## ✅ 证书已生成

您的本地 HTTPS 证书已成功生成！

```
位置: d:\work\5-project\file-manager-system-v3.0.0\certs\
├── server.crt (证书文件)
└── server.key (私钥文件)
```

## 🚀 立即开始

### 方式 1: 同时运行 HTTP 和 HTTPS（推荐）

```bash
npm run start:dual
```

然后访问:
- HTTP: `http://YOUR.SERVER.IP:3001`
- HTTPS: `https://YOUR.SERVER.IP:3443`

### 方式 2: 仅运行 HTTPS

```bash
npm run start:https
```

然后访问:
- HTTPS: `https://YOUR.SERVER.IP:3443`

### 方式 3: 原始 HTTP

```bash
npm start
```

然后访问:
- HTTP: `http://YOUR.SERVER.IP:3001`

## 📝 开发模式（自动重启）

### HTTPS 开发模式

```bash
npm run dev:https
```

### 双协议开发模式

```bash
npm run dev:dual
```

## 🔍 验证 HTTPS 连接

运行测试脚本：

```bash
node test-https-connection.js
```

## 🌐 浏览器访问

首次访问 HTTPS 时，浏览器会显示 "不安全连接" 警告：

### Chrome/Chromium:
1. 点击 "高级"
2. 点击 "继续前往 YOUR.SERVER.IP（不安全）"

### Firefox:
1. 点击 "接受风险并继续"

### Safari:
1. 点击 "访问网站"

### Edge:
1. 点击 "继续前往 (不安全)"

⚠️ 这是自签名证书的正常行为，不表示实际有安全问题。

## 📚 完整文档

详见: `HTTPS_DEVELOPMENT_GUIDE.md`

## 🔧 环境变量配置

自定义端口（可选）：

```bash
# Windows
set HTTP_PORT=8080
set HTTPS_PORT=8443
npm run start:dual

# macOS/Linux
export HTTP_PORT=8080
export HTTPS_PORT=8443
npm run start:dual
```

## 🎯 故障排除

### 问题 1: "端口已被占用"

```bash
# 查找占用的进程
# Windows: netstat -ano | findstr :3443
# macOS/Linux: lsof -i :3443

# 杀死进程后重试
```

### 问题 2: "证书错误仍然存在"

确保使用 HTTPS 端口访问（默认 3443）：
```
✅ https://YOUR.SERVER.IP:3443
❌ http://YOUR.SERVER.IP:3443
```

### 问题 3: "Mixed Content 错误"

确保所有资源使用相对路径：
```html
✅ <link href="/css/style.css" rel="stylesheet">
❌ <link href="http://YOUR.SERVER.IP:3001/css/style.css" rel="stylesheet">
```

## 📦 生产部署

⚠️ **重要：** 不要在生产环境使用自签名证书！

请使用合法证书：
- Let's Encrypt (免费)
- AWS Certificate Manager
- 其他商业证书提供商

## 💡 额外资源

- [Node.js HTTPS 模块](https://nodejs.org/api/https.html)
- [Mozilla SSL 配置生成器](https://ssl-config.mozilla.org/)
- [Let's Encrypt 指南](https://letsencrypt.org/docs/)

---

**有问题？** 查看 `HTTPS_DEVELOPMENT_GUIDE.md` 获取更多帮助。
