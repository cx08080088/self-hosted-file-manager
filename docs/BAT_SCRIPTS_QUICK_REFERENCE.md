# Start.bat / Stop.bat 快速参考指南

## 🚀 快速开始

### 启动服务
```batch
start.bat
```
然后选择启动模式：
- **1** - HTTP模式（默认，端口3001）
- **2** - HTTPS模式（端口3443）
- **3** - 双协议模式（HTTP+HTTPS）
- **4** - 开发模式（带热重载）

### 停止服务
```batch
stop.bat
```
然后选择停止模式：
- **1** - 仅停止文件管理系统（推荐）
- **2** - 停止所有Node进程
- **3** - 强制终止

---

## 📋 默认账号

| 用户 | 密码 | 角色 | 权限 |
|------|------|------|------|
| admin | admin123 | 管理员 | 所有权限 |
| guest | 123456 | 访客 | 只读（浏览） |

---

## 🌐 访问地址

### 本地访问
- HTTP: http://localhost:3001
- HTTPS: https://localhost:3443

### 网络访问
- HTTP: http://[你的IP地址]:3001
- HTTPS: https://[你的IP地址]:3443

**提示**: 脚本会自动显示你的本地IP地址

---

## ⚠️ 常见问题

### 问题1: 端口已被占用
**现象**: 启动失败，提示端口被占用

**解决**: 脚本会自动检测并询问是否要杀死占用端口的进程
```
[Warning] Port 3001 is already in use
Process node.exe (PID: 1234) is using port 3001
Do you want to kill the process? (Y/N):
```

### 问题2: HTTPS证书不存在
**现象**: 启动HTTPS模式时报错找不到证书文件

**解决**: 先运行证书生成
```batch
npm run setup:https
```

### 问题3: 依赖未安装
**现象**: 启动时找不到模块

**解决**: 脚本会自动安装，或手动运行
```batch
npm install
```

### 问题4: 进程无法停止
**现象**: stop.bat无法停止进程

**解决**: 使用模式3（强制终止），或通过任务管理器手动结束

---

## 🔧 高级配置

### 修改端口
编辑 `start.bat`:
```batch
set DEFAULT_PORT_HTTP=3001      # 修改HTTP端口
set DEFAULT_PORT_HTTPS=3443    # 修改HTTPS端口
```

### 修改应用名称
```batch
set APP_NAME=My Application
```

### 修改日志保留天数
```batch
forfiles /p "%LOG_DIR%" /m *.log /c "cmd /c del @path" /d -7
# 将 -7 改为其他天数
```

---

## 📁 日志文件

### 启动日志
```
logs/startup_2025-12-25_09-30-45.log
```

### 停止日志
```
logs/stop_2025-12-25_09-30-45.log
```

### 错误日志
```
logs/error_2025-12-25_09-30-45.log
```

**注意**: 日志文件保留7天后自动删除

---

## 💡 使用技巧

### 技巧1: PowerShell运行
从PowerShell运行时，脚本默认使用HTTP模式。要选择其他模式，请在CMD中运行：
```batch
cmd /c start.bat
```

### 技巧2: 快速重启
```batch
stop.bat
start.bat
```

### 技巧3: 查看实时日志
```batch
start.bat
# 在另一个窗口中运行
tail -f logs/startup_*.log  # 需要git bash或wsl
# 或使用记事本实时查看
notepad logs\startup_*.log
```

### 技巧4: 仅启动HTTP模式
```batch
npm start
```

### 技巧5: 仅启动HTTPS模式
```batch
npm run start:https
```

### 技巧6: 开发模式（热重载）
```batch
npm run dev
```

---

## 🔍 故障排查

### 检查服务是否运行
```batch
netstat -ano | findstr "3001"
```
如果有输出说明服务正在运行。

### 检查进程
```batch
tasklist | findstr node
```
查看所有Node.js进程。

### 查看日志
```batch
type logs\startup_*.log
type logs\stop_*.log
type logs\error_*.log
```

### 测试HTTP连接
```batch
curl http://localhost:3001
```

### 测试HTTPS连接
```batch
curl -k https://localhost:3443
# -k 参数忽略自签名证书警告
```

---

## 📊 启动模式对比

| 模式 | 命令 | 端口 | 特点 | 适用场景 |
|------|--------|------|------|----------|
| HTTP | npm start | 3001 | 最简单 | 生产环境、快速测试 |
| HTTPS | npm run start:https | 3443 | 安全 | 生产环境需要SSL |
| 双协议 | npm run start:dual | 3001+3443 | 灵活 | 同时支持HTTP和HTTPS |
| 开发 | npm run dev | 3001 | 热重载 | 开发调试 |

---

## 🎯 最佳实践

### 开发环境
1. 使用开发模式（模式4）获得热重载
2. 查看日志了解详细信息
3. 保存密码避免重复输入

### 生产环境
1. 使用HTTPS模式确保安全
2. 配置有效的SSL证书
3. 监控日志文件
4. 定期清理旧日志

### 调试
1. 检查日志文件查看错误
2. 使用netstat检查端口状态
3. 检查进程是否正确启动
4. 测试HTTP/HTTPS连接

---

## 📞 获取帮助

如果遇到问题：
1. 查看详细日志：`logs/startup_*.log`
2. 查看错误日志：`logs/error_*.log`
3. 查看优化报告：`BAT_SCRIPTS_OPTIMIZATION_REPORT.md`
4. 检查端口占用：`netstat -ano | findstr "3001"`
5. 重启服务：先运行`stop.bat`再运行`start.bat`

---

## 📄 相关文档

- `BAT_SCRIPTS_OPTIMIZATION_REPORT.md` - 详细优化说明
- `GUEST_LOGIN_FIX_COMPLETE.md` - 登录问题修复报告
- `package.json` - NPM脚本定义

---

**更新日期**: 2025-12-25  
**版本**: v1.0.0
