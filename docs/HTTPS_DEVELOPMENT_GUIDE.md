# 本地 HTTPS 开发环境配置指南

## 📋 概述

本文档说明如何为文件管理系统配置本地 HTTPS 开发环境，以解决 Mixed Content 错误和进行安全功能测试。

## 🔧 前置要求

### 系统要求
- Windows、macOS 或 Linux 系统
- Node.js 14.0 或更高版本
- OpenSSL（大多数系统已预装）

### 验证 OpenSSL 安装
```bash
openssl version
```

如果命令不被识别，需要安装 OpenSSL：

**Windows:**
- 下载: https://slproweb.com/products/Win32OpenSSL.html
- 选择 Win64 OpenSSL v3.x 版本
- 安装时勾选 "Add OpenSSL to PATH"

**macOS:**
```bash
brew install openssl
```

**Linux (Ubuntu/Debian):**
```bash
sudo apt-get install openssl
```

## 🚀 快速开始

### 1. 生成自签名证书

首次使用时，生成 HTTPS 证书：

```bash
npm run setup:https
```

这个命令会：
- 创建 `certs/` 目录
- 生成自签名证书 `certs/server.crt`
- 生成私钥文件 `certs/server.key`
- 证书有效期为 365 天

**输出示例:**
```
🔐 开始生成本地 HTTPS 证书...

✅ 已创建目录: d:\work\5-project\file-manager-system-v3.0.0\certs
🔄 正在生成自签名证书...

✅ 证书生成成功！

📋 证书信息:
   证书文件: d:\work\5-project\file-manager-system-v3.0.0\certs\server.crt
   私钥文件: d:\work\5-project\file-manager-system-v3.0.0\certs\server.key
   有效期: 365 天
   通用名 (CN): localhost
```

### 2. 启动 HTTPS 服务器

有三种启动方式可选：

#### 选项 A: HTTPS 专用服务器（仅支持 HTTPS）
```bash
npm run start:https
```

#### 选项 B: 双协议服务器（同时支持 HTTP 和 HTTPS）【推荐】
```bash
npm run start:dual
```

#### 选项 C: HTTP 原始服务器
```bash
npm start
```

### 3. 访问应用

根据选择的启动方式访问：

**HTTP (原始方式):**
- 本地: `http://localhost:3001`
- 网络: `http://YOUR.SERVER.IP:3001`

**HTTPS (安全方式):**
- 本地: `https://localhost:3443`
- 网络: `https://YOUR.SERVER.IP:3443`

**首次访问 HTTPS 时:**
1. 浏览器会显示 "不安全连接" 警告（正常现象）
2. 点击 "高级" 或 "继续前往"
3. 输入登录凭证即可访问

## 🔐 端口说明

| 服务 | 端口 | 协议 | 默认启用 |
|------|------|------|--------|
| HTTP | 3001 | HTTP | ✅ |
| HTTPS | 3443 | HTTPS | 需手动启动 |

## 📁 证书文件说明

生成的证书文件位于 `certs/` 目录：

```
certs/
├── server.crt    # 证书文件（公钥）
└── server.key    # 私钥文件（保密）
```

### 重要提示
- ⚠️ **不要将 `certs/` 目录提交到 Git 仓库**
- 已在 `.gitignore` 中忽略（如果存在）
- 仅供本地开发使用
- 生产环境必须使用合法证书

## 🔍 问题解决

### 问题 1: "找不到 OpenSSL 命令"

**症状:**
```
❌ 证书生成失败!
错误信息: OPENSSL: command not found
```

**解决方案:**
1. 安装 OpenSSL（见上方系统要求）
2. 重启终端使 PATH 环境变量生效
3. 重新运行 `npm run setup:https`

### 问题 2: "端口已被占用"

**症状:**
```
❌ listen EADDRINUSE: address already in use :::3443
```

**解决方案:**

**Windows:**
```bash
# 查找占用 3443 端口的进程
netstat -ano | findstr :3443

# 杀死进程 (替换 PID)
taskkill /PID <PID> /F

# 或更改端口
set HTTPS_PORT=3444
npm run start:https
```

**macOS/Linux:**
```bash
# 查找占用 3443 端口的进程
lsof -i :3443

# 杀死进程
kill -9 <PID>

# 或更改端口
export HTTPS_PORT=3444
npm run start:https
```

### 问题 3: "浏览器显示证书错误"

**说明:** 这是自签名证书的正常行为

**处理方法:**
1. Chrome/Firefox: 点击 "继续前往不安全网站"
2. Safari: 点击 "访问网站"
3. Edge: 点击 "继续前往"

### 问题 4: "Mixed Content 错误仍然出现"

**症状:**
```
Mixed Content: 已将不安全的显示请求"http://..."升级为"https"
```

**解决方案:**
1. 确保所有资源使用相对路径，如 `/css/style.css`
2. 不要混合使用 HTTP 和 HTTPS 资源
3. 查看 app.js 中的 CSP 配置

## 🧪 测试脚本

### 测试 HTTPS 连接

使用内置测试脚本验证 HTTPS 设置：

```bash
node test-https-connection.js
```

### 手动测试

**使用 curl 测试：**
```bash
# 忽略证书验证
curl -k https://YOUR.SERVER.IP:3443/login

# 显示证书信息
curl -k -v https://YOUR.SERVER.IP:3443/login
```

**使用 openssl 测试：**
```bash
# 查看证书信息
openssl x509 -in certs/server.crt -text -noout

# 测试连接
openssl s_client -connect localhost:3443
```

## 🔄 开发工作流

### 热重载开发模式

使用 nodemon 实现代码自动重启：

```bash
# HTTPS 热重载开发
npm run dev:https

# 双协议热重载开发
npm run dev:dual
```

## 📚 环境变量配置

可以通过环境变量自定义端口：

```bash
# 自定义 HTTP 端口
set HTTP_PORT=8080
npm run start:dual

# 自定义 HTTPS 端口
set HTTPS_PORT=8443
npm run start:https

# 同时自定义两个端口
set HTTP_PORT=8080 & set HTTPS_PORT=8443
npm run start:dual
```

## 🎯 最佳实践

### 1. 生产环境迁移
- 不要将自签名证书用于生产环境
- 购买正式 SSL 证书（如 Let's Encrypt）
- 使用反向代理（Nginx）处理 SSL/TLS 终止

### 2. 开发最佳实践
- 优先使用 HTTPS 进行开发
- 定期更新证书（可设置提醒）
- 在 `.gitignore` 中排除 `certs/` 目录

### 3. 安全建议
- 设置强 CSP（Content Security Policy）头
- 启用 HSTS（HTTP Strict Transport Security）
- 定期检查依赖包的安全更新

## 📞 常见问题 (FAQ)

**Q: 自签名证书在生产环境安全吗？**
A: 否。自签名证书仅用于本地开发测试，生产环境必须使用合法证书。

**Q: 证书过期了怎么办？**
A: 删除 `certs/` 目录，重新运行 `npm run setup:https` 生成新证书。

**Q: 如何导出证书供其他工具使用？**
A: 证书文件已在 `certs/` 目录中，可直接使用。

**Q: 支持多域名吗？**
A: 当前配置仅支持 localhost。需要多域名支持请使用正式证书。

## 🔗 相关资源

- [OpenSSL 官网](https://www.openssl.org/)
- [Node.js HTTPS 模块](https://nodejs.org/api/https.html)
- [Let's Encrypt 免费证书](https://letsencrypt.org/)
- [CSP 安全策略指南](https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP)

## 📝 更新日志

| 版本 | 日期 | 说明 |
|------|------|------|
| 1.0 | 2025-12-13 | 初始版本，支持自签名证书和双协议服务器 |
