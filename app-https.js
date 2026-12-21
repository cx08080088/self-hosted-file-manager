#!/usr/bin/env node

/**
 * HTTPS 版本的应用文件
 * 导出 Express 应用而不启动服务器
 */

const express = require('express');
const path = require('path');
const fs = require('fs-extra');
const session = require('express-session');
const passport = require('passport');
const LocalStrategy = require('passport-local').Strategy;
const bcrypt = require('bcryptjs');
const helmet = require('helmet');
const flash = require('connect-flash');

// 导入自定义模块
const { getUser, loadUsers } = require('./utils/permissions');
const {
  errorHandler,
  notFoundHandler,
  requestIdMiddleware,
  asyncHandler,
  successResponse
} = require('./middleware/error-handler');
const {
  cacheManager,
  performanceMonitor,
  performanceMiddleware,
  memoryMonitorMiddleware,
  startCleanupTasks
} = require('./middleware/performance');

// 集成服务器监控器
const monitor = require('./server-monitor');

// 初始化路径管理器
const pathManager = require('./utils/path-manager');

// 初始化任务管理器
const TaskManager = require('./utils/taskManager');

// 创建Express应用
const app = express();
const PORT = process.env.PORT || 3001;
const NODE_ENV = process.env.NODE_ENV || 'development';

// 应用配置常量
const CONFIG = {
  SESSION_SECRET: process.env.SESSION_SECRET || 'file-manager-secret-key',
  COOKIE_MAX_AGE: 24 * 60 * 60 * 1000, // 24小时
  SERVER_TIMEOUT: 30 * 60 * 1000,      // 30分钟
  UPLOAD_LIMIT: '2gb',                  // 上传文件大小限制
  MEMORY_THRESHOLD: 0.8                 // 内存使用阈值
};

/**
 * 安全配置中间件
 * 使用Helmet增强应用安全性
 */
// 根据环境配置不同的安全策略
const cspConfig = NODE_ENV === 'development' ? {
  directives: {
    defaultSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net"],
    scriptSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net", "https://static.cloudflareinsights.com"],
    scriptSrcAttr: ["'unsafe-inline'"], // 允许内联事件处理器
    imgSrc: ["'self'", "data:"],
    fontSrc: ["'self'", "https://cdn.jsdelivr.net"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'self'"],
    objectSrc: ["'none'"],
    connectSrc: ["'self'", "https://cdn.jsdelivr.net", "https://cloudflareinsights.com"], // CDN + Cloudflare Insights 上报
    // 开发环境完全禁用upgradeInsecureRequests，避免HTTP/HTTPS冲突
    upgradeInsecureRequests: null
  }
} : {
  directives: {
    defaultSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net"],
    scriptSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net", "https://static.cloudflareinsights.com"],
    scriptSrcAttr: ["'unsafe-inline'"],
    imgSrc: ["'self'", "data:"],
    fontSrc: ["'self'", "https://cdn.jsdelivr.net"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'self'"],
    objectSrc: ["'none'"],
    connectSrc: ["'self'", "https://cdn.jsdelivr.net", "https://cloudflareinsights.com"], // CDN + Cloudflare Insights 上报
    // 生产环境可以启用HTTPS升级
    upgradeInsecureRequests: []
  }
};

app.use(helmet({
  contentSecurityPolicy: cspConfig,
  crossOriginOpenerPolicy: false,
  crossOriginEmbedderPolicy: false,
  originAgentCluster: false,
  hsts: NODE_ENV === 'production', // 仅生产环境启用HSTS
  forceHTTPSRedirect: NODE_ENV === 'production' // 仅生产环境强制HTTPS
}));

// 配置视图引擎
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

/**
 * 请求体解析中间件
 * 设置大文件上传支持
 */
app.use(express.urlencoded({ extended: true, limit: CONFIG.UPLOAD_LIMIT }));
app.use(express.json({ limit: CONFIG.UPLOAD_LIMIT }));

/**
 * 请求ID中间件
 * 为每个请求生成唯一标识符，便于日志追踪
 */
app.use(requestIdMiddleware);

/**
 * 性能监控中间件
 * 监控请求性能和内存使用
 */
app.use(performanceMiddleware());
app.use(memoryMonitorMiddleware());

// 设置CORS和响应头
app.use((req, res, next) => {
  const origin = req.headers.origin;

  // 在开发环境允许所有来源，生产环境需要配置具体的允许域名
  if (origin) {
    // 如果请求带有Origin头（跨域请求），返回具体的origin
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else if (NODE_ENV === 'development') {
    // 开发环境中，如果没有Origin头的请求也允许（如同源请求）
    res.setHeader('Access-Control-Allow-Origin', '*');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS, PATCH');
  res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, Cookie');
  res.setHeader('Access-Control-Max-Age', '86400');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length');

  if (req.method === 'OPTIONS') {
    return res.status(200).send();
  }
  next();
});

// 静态文件服务
app.use(express.static(path.join(__dirname, 'public'), {
  maxAge: '1d',
  etag: true,
  lastModified: true
}));

// 静态文件 - 添加协议修复
app.use((req, res, next) => {
  // 确保静态资源请求使用HTTP协议
  if (req.url.startsWith('/css/') || req.url.startsWith('/js/') || req.url.startsWith('/favicon.ico')) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
  }
  next();
});

/**
 * Session配置中间件
 * 配置用户会话存储和安全性选项
 */
app.use(session({
  secret: CONFIG.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false,                        // 开发环境不强制HTTPS
    httpOnly: true,                       // 防止XSS攻击
    maxAge: CONFIG.COOKIE_MAX_AGE,
    sameSite: 'lax'                      // 支持跨域请求
  },
  name: 'file-manager-session',          // 自定义cookie名称
  proxy: false                            // 开发环境禁用代理
}));

// Flash消息配置
app.use(flash());
app.use((req, res, next) => {
  res.locals.success_msg = req.flash('success_msg');
  res.locals.error_msg = req.flash('error_msg');
  res.locals.error = req.flash('error');
  next();
});

// 开发环境协议修复中间件 - 防止HTTPS跳转
app.use((req, res, next) => {
  // 记录协议信息
  console.log(`[协议检查] ${req.method} ${req.url} - 协议: ${req.protocol}, 主机: ${req.get('host')}`);

  // 强制设置为HTTP协议，修复SSL协议错误
  const host = req.get('host');
  if (req.protocol === 'https' || req.url.startsWith('https://')) {
    console.log('[协议修复] 检测到HTTPS请求，重定向到HTTP版本');
    const httpUrl = req.url.startsWith('https://')
      ? req.url.replace('https://', 'http://')
      : `http://${host}${req.url}`;
    return res.redirect(httpUrl);
  }

  // 确保所有静态资源链接使用HTTP协议
  res.locals.protocol = 'http';
  res.locals.host = host;

  // 清除可能存在的HTTPS相关头部
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  next();
});

// Passport初始化
app.use(passport.initialize());
app.use(passport.session());

// Passport配置 - 增强版登录验证
passport.use(new LocalStrategy(
  async (username, password, done) => {
    try {
      // 输入验证
      if (!username || !password) {
        return done(null, false, {
          type: 'INVALID_INPUT',
          message: '用户名和密码不能为空'
        });
      }

      // 用户名格式验证
      if (username.length < 2 || username.length > 50) {
        return done(null, false, {
          type: 'INVALID_USERNAME',
          message: '用户名长度应在2-50个字符之间'
        });
      }

      // 密码长度验证
      if (password.length < 1) {
        return done(null, false, {
          type: 'INVALID_PASSWORD',
          message: '密码不能为空'
        });
      }

      // 获取用户信息
      const user = getUser(username);
      if (!user) {
        // 记录用户不存在的登录尝试
        console.warn(`[登录失败] 用户不存在: ${username}`);
        return done(null, false, {
          type: 'USER_NOT_FOUND',
          message: '用户名不存在'
        });
      }

      // 检查用户状态 - 使用统一的状态检查函数
      const { checkUserStatus } = require('./utils/permissions');
      const statusCheck = checkUserStatus(user);

      if (!statusCheck.isValid) {
        console.warn(`[登录失败] ${statusCheck.error.message}: ${username}`);
        return done(null, false, statusCheck.error);
      }

      // 密码验证
      if (!user.password) {
        console.error(`[登录失败] 用户密码未配置: ${username}`);
        return done(null, false, {
          type: 'PASSWORD_NOT_CONFIGURED',
          message: '用户密码未配置，请联系管理员'
        });
      }

      let isMatch;
      try {
        isMatch = await bcrypt.compare(password, user.password);
      } catch (bcryptError) {
        console.error(`[登录失败] 密码验证错误: ${username}`, bcryptError);
        return done(null, false, {
          type: 'PASSWORD_VERIFY_ERROR',
          message: '密码验证失败，请联系管理员'
        });
      }

      if (!isMatch) {
        console.warn(`[登录失败] 密码错误: ${username}`);
        return done(null, false, {
          type: 'PASSWORD_INCORRECT',
          message: '密码错误'
        });
      }

      // 登录成功（IP信息将在路由处理中记录）
      console.log(`[登录成功] 用户: ${username} (角色: ${user.role || 'unknown'})`);

      // 更新最后登录时间（可选）
      try {
        user.lastLoginAt = new Date().toISOString();
        // 这里可以添加更新用户信息的逻辑
      } catch (updateError) {
        console.warn(`更新用户最后登录时间失败: ${username}`, updateError);
      }

      return done(null, user);
    } catch (err) {
      console.error('Passport验证系统错误:', err);
      return done(err);
    }
  }
));

passport.serializeUser((user, done) => {
  done(null, user.username);
});

passport.deserializeUser((username, done) => {
  try {
    const user = getUser(username);
    done(null, user);
  } catch (err) {
    console.error('用户反序列化错误:', err);
    done(err);
  }
});

/**
 * 权限检查中间件
 * 
 * requireAuth: 检查用户是否已登录
 * requireAdmin: 检查用户是否为管理员
 */

/**
 * 要求用户登录的中间件
 * @param {Express.Request} req - Express请求对象
 * @param {Express.Response} res - Express响应对象
 * @param {Express.NextFunction} next - Express下一个中间件函数
 */
const requireAuth = (req, res, next) => {
  if (req.isAuthenticated()) {
    return next();
  }

  // API请求返回JSON错误
  if (req.xhr || req.headers['x-requested-with'] === 'XMLHttpRequest') {
    return res.status(401).json(successResponse(null, '未登录或会话已过期'));
  }

  // 重定向到登录页面，并保存原始URL
  req.session.returnTo = req.originalUrl;
  res.redirect('/login');
};

/**
 * 要求管理员权限的中间件
 * @param {Express.Request} req - Express请求对象
 * @param {Express.Response} res - Express响应对象
 * @param {Express.NextFunction} next - Express下一个中间件函数
 */
const requireAdmin = asyncHandler(async (req, res, next) => {
  if (req.isAuthenticated() && req.user.role === 'admin') {
    return next();
  }

  // 记录未授权访问尝试
  console.warn(`[未授权访问] 用户: ${req.user?.username || 'anonymous'} 尝试访问管理员资源: ${req.originalUrl}`);

  // 根据请求类型返回不同的响应
  if (req.xhr || req.headers['x-requested-with'] === 'XMLHttpRequest') {
    return res.status(403).json(successResponse(null, '权限不足'));
  }

  res.status(403).render('error', {
    message: '权限不足',
    statusCode: 403,
    user: req.user
  });
});

// 路由
app.get('/', (req, res) => {
  if (req.isAuthenticated()) {
    res.redirect('/files');
  } else {
    res.redirect('/login');
  }
});

// 登录页面
app.get('/login', (req, res) => {
  // flash 已由全局中间件消费到 res.locals，不能重复 req.flash（读后即清）
  res.render('login', {
    error: res.locals.error,
    success_msg: res.locals.success_msg
  });
});

// 登录处理
app.post('/login', passport.authenticate('local', {
  successRedirect: '/files',
  failureRedirect: '/login',
  // 对象形式固定 flash 键名 'error'（true 会被 info.type 覆盖，字符串会覆盖消息内容）
  failureFlash: { type: 'error' }
}));

// 登出
app.post('/logout', (req, res, next) => {
  // 记录登出操作
  console.log(`[登出] 用户: ${req.user?.username || 'anonymous'}`);
  
  req.logout((err) => {
    if (err) {
      return next(err);
    }
    
    // 销毁会话
    req.session.destroy((err) => {
      if (err) {
        console.error('会话销毁失败:', err);
      }
      
      // 清除客户端cookie
      res.clearCookie('file-manager-session');
      
      // 重定向到登录页面
      res.redirect('/login');
    });
  });
});

// 文件管理路由
app.use('/files', require('./routes/files'));

// 目录管理路由
app.use('/directories', require('./routes/directories'));

// 操作历史路由
app.use('/operation-history', require('./routes/operation-history'));

// 管理员路由
app.use('/admin', require('./routes/admin'));

// 搜索路由 - 需要使用控制器中間件处理，不是路由文件

// 测试上传页面
app.get('/test-upload', (req, res) => {
  res.sendFile(path.join(__dirname, 'test-upload.html'));
});

// 登录测试页面
app.get('/test-login-simple', (req, res) => {
  res.sendFile(path.join(__dirname, 'test-login-simple.html'));
});

// SSL协议修复测试页面
app.get('/ssl-test', (req, res) => {
  res.render('ssl-test', {
    protocol: req.protocol,
    host: req.get('host'),
    req: req
  });
});

// 内存监控中间件
app.use('/files', (req, res, next) => {
  // 记录内存使用情况
  monitor.recordMemory();

  // 如果内存过高，尝试清理
  if (monitor.isMemoryHigh()) {
    console.log('🧹 文件操作前内存清理');
    monitor.forceGC();
  }

  next();
});

// 错误处理中间件 - 必须在所有路由之后
// app.use(notFoundHandler);
// app.use(errorHandler);

// API文档路由
app.use('/api-docs', express.static(path.join(__dirname, 'API_DOCUMENTATION.md')));

// 错误处理中间件 - 必须在所有路由之后
app.use(notFoundHandler);
app.use(errorHandler);

// 导出应用供HTTPS服务器使用
module.exports = app;