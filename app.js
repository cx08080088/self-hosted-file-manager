/**
 * 文件管理系统主应用入口（app.js）
 * 主体初始化逻辑位于文件后续部分。
 */

console.log('🚀 上次启动 app.js 模块...');
console.log('1. 开始导入依赖模块...');

const express = require('express');
console.log('  ✓ express');
const path = require('path');
console.log('  ✓ path');
const fs = require('fs-extra');
console.log('  ✓ fs-extra');
const session = require('express-session');
console.log('  ✓ express-session');
const passport = require('passport');
console.log('  ✓ passport');
const LocalStrategy = require('passport-local').Strategy;
console.log('  ✓ passport-local');
const bcrypt = require('bcryptjs');
console.log('  ✓ bcryptjs');
const helmet = require('helmet');
console.log('  ✓ helmet');
const flash = require('connect-flash');
console.log('  ✓ connect-flash');
const mongoose = require('mongoose');
console.log('  ✓ mongoose');
const { EventEmitter } = require('events');
console.log('  ✓ events');

console.log('2. 导入自定义模块...');
const { getUser } = require('./utils/permissions');
console.log('  ✓ permissions');

const { logger, requestLogger } = require('./utils/logger');
console.log('  ✓ logger');

console.log('3. 导入 error-handler...');
const {
  errorHandler,
  notFoundHandler,
  requestIdMiddleware,
  successResponse
} = require('./middleware/error-handler');
console.log('  ✓ error-handler');

console.log('4. 导入 performance...');
const {
  cacheManager,
  performanceMonitor,
  performanceMiddleware,
  memoryMonitorMiddleware,
  startCleanupTasks
} = require('./middleware/performance');
console.log('  ✓ performance');

console.log('4a. 导入内存监控服务...');
const memoryMonitorService = require('./services/MemoryMonitorService');
console.log('  ✓ MemoryMonitorService');

console.log('4b. 导入Redis和Session配置...');
const { createSessionMiddleware, createSessionMiddlewareSync: createRedisSessionMiddlewareSync } = require('./config/session.config');
const redisCacheManager = require('./services/RedisCacheManager');
console.log('  ✓ Redis配置和Session管理');

// 集成服务器监控器
// const monitor = require('./server-monitor');

console.log('5. 导入路径管理器...');
// 初始化路径管理器
const pathManager = require('./utils/path-manager');
console.log('  ✓ path-manager');

console.log('6. 导入任务管理器...');
// 初始化任务管理器
const TaskManager = require('./utils/taskManager');
console.log('  ✓ TaskManager');

console.log('6a. 初始化Redis缓存管理器...');
// 初始化Redis缓存管理器（在main函数中调用）
console.log('  ✓ Redis缓存管理器');

console.log('7. 所有模块导入完成!');

// 创建Express应用
const app = express();

// 配置模板引擎
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Test-helper: when TEST_NO_EXIT=1 is set we suppress process.exit calls so
// the process doesn't exit during startup while we run smoke-tests.
if (process.env.TEST_NO_EXIT === '1') {
  const _origExit = process.exit;
  process.exit = (code) => {
    console.error(`[TEST_NO_EXIT] Suppressed process.exit(${code})`);
    // do not exit to allow testing; keep process running
  };
}

// 创建全局进度发射器
app.locals.progressEmitter = new EventEmitter();
app.locals.progressConnections = new Map(); // 存储进度连接

// 注册请求日志中间件 (尽早注册以捕获所有请求)
app.use(requestLogger);

const PORT = process.env.PORT || 3001;
const NODE_ENV = process.env.NODE_ENV || 'development';

// MongoDB连接配置
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/file-manager';

// 优化连接池配置
const MONGODB_OPTIONS = {
  maxPoolSize: process.env.MONGODB_MAX_POOL_SIZE || 50,           // 增加连接池大小
  minPoolSize: process.env.MONGODB_MIN_POOL_SIZE || 10,           // 最小连接数
  maxIdleTimeMS: process.env.MONGODB_MAX_IDLE_TIME || 30000,       // 最大空闲时间30秒
  serverSelectionTimeoutMS: process.env.MONGODB_SERVER_TIMEOUT || 5000,
  socketTimeoutMS: process.env.MONGODB_SOCKET_TIMEOUT || 45000,
  connectTimeoutMS: process.env.MONGODB_CONNECT_TIMEOUT || 10000,
  // 启用连接监控
  monitorCommands: true,
  // 读取偏好优化
  readPreference: 'secondaryPreferred', // 优先从副本读取
  // 写入关注优化
  w: 'majority', // 大多数副本确认
  wtimeoutMS: 10000,
  // 读写分离支持
  readConcern: { level: 'local' }
};

// 连接MongoDB数据库
mongoose.connect(MONGODB_URI, MONGODB_OPTIONS)
  .then(() => {
    logger.info('MongoDB数据库连接成功，连接池已优化配置');
    // 输出连接池状态
    const db = mongoose.connection;
    console.log(`MongoDB连接池状态: 最大连接数=${MONGODB_OPTIONS.maxPoolSize}, 最小连接数=${MONGODB_OPTIONS.minPoolSize}`);
    
    // 监听连接事件
    db.on('connected', () => {
      logger.info('MongoDB连接已建立');
    });
    
    db.on('error', (error) => {
      logger.error('MongoDB连接错误:', error);
    });
    
    db.on('disconnected', () => {
      logger.warn('MongoDB连接断开');
    });
    
    db.on('reconnected', () => {
      logger.info('MongoDB重新连接成功');
    });
    
  })
  .catch((error) => {
    logger.error('MongoDB数据库连接失败:', error);
    // 即使数据库连接失败，也继续启动应用，但会禁用操作历史功能
  });

// 应用配置常数
const CONFIG = {
  SESSION_SECRET: process.env.SESSION_SECRET || 'file-manager-secret-key',
  COOKIE_MAX_AGE: 24 * 60 * 60 * 1000, // 24小时
  SERVER_TIMEOUT: 10 * 60 * 1000,      // 扩展到接10分钟（支持大文件上传）
  UPLOAD_LIMIT: '2gb',                  // 上传文件大小限制
  MEMORY_THRESHOLD: 0.8                 // 内存使用阈值
};

/**
 * 配置优化版中间件栈
 * 按功能分组，优化执行顺序和性能
 */
function setupOptimizedMiddleware(app) {
  console.log('🔧 配置优化版中间件栈...');
  
  // 第一层：核心中间件（必须最先执行）
  app.use(requestLogger);  // 请求日志记录
  app.use(requestIdMiddleware);  // 请求ID生成
  
  // 第二层：安全中间件
  app.use(helmet({
    contentSecurityPolicy: cspConfig,
    crossOriginOpenerPolicy: false,
    crossOriginEmbedderPolicy: false,
    originAgentCluster: false,
    hsts: NODE_ENV === 'production',
    forceHTTPSRedirect: NODE_ENV === 'production'
  }));
  
  // 第三层：请求解析和预处理中间件
  app.use(express.urlencoded({ 
    extended: true, 
    limit: CONFIG.UPLOAD_LIMIT, 
    charset: 'utf-8',
    parameterLimit: 10000  // 增加参数数量限制
  }));
  app.use(express.json({ 
    limit: CONFIG.UPLOAD_LIMIT, 
    charset: 'utf-8',
    parameterLimit: 10000
  }));
  
  // 第四层：CORS和响应头优化
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const host = req.headers.host;

    // 在开发环境允许所有来源，生产环境需要配置具体的允许域名
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    } else if (NODE_ENV === 'development') {
      const allowedOrigin = host ? `http://${host}` : '*';
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }

    // 优化响应头，添加性能相关头
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS, PATCH');
    res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, Cookie, X-Request-ID');
    res.setHeader('Access-Control-Max-Age', '86400');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length, X-Response-Time');
    
    // 添加性能响应头
    res.setHeader('X-Application-Name', 'File-Manager-System');
    res.setHeader('X-Powered-By', 'Express.js + MongoDB');
    
    // 处理预检请求
    if (req.method === 'OPTIONS') {
      return res.status(200).send();
    }
    
    // 记录请求开始时间用于性能监控
    req.startTime = Date.now();
    next();
  });
  
  // 第五层：静态文件服务（优化配置）
  app.use(express.static(path.join(__dirname, 'public'), {
    maxAge: '1d',
    etag: true,
    lastModified: true,
    setHeaders: (res, path) => {
      // 针对不同类型的文件设置不同的缓存策略
      if (path.endsWith('.ico')) {
        res.setHeader('Cache-Control', 'public, max-age=604800'); // 7天
      } else if (path.match(/\.(js|css)$/)) {
        // JS/CSS 使用协商缓存（带ETag/Last-Modified），文件未变更时返回304，
        // 变更后立即可见，避免强缓存导致更新不生效
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      } else if (path.match(/\.(png|jpg|jpeg|gif|svg)$/)) {
        res.setHeader('Cache-Control', 'public, max-age=604800'); // 7天
      } else if (path.match(/\.(html|htm)$/)) {
        res.setHeader('Cache-Control', 'public, max-age=0'); // HTML不缓存
      }
    }
  }));
  
  // 专门favicon处理中间件
  const faviconPath = path.join(__dirname, 'public', 'favicon.ico');
  if (fs.existsSync(faviconPath)) {
    app.get('/favicon.ico', (req, res) => {
      res.type('image/x-icon');
      res.setHeader('Cache-Control', 'public, max-age=604800'); // 7天缓存
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.sendFile(faviconPath);
    });
  }
  
  // 第六层：Session中间件（必须在路由之前）
  setupSession(); // 确保session中间件已配置
  
  // 第七层：Flash消息和本地变量
  app.use(flash());
  app.use((req, res, next) => {
    res.locals.success_msg = req.flash('success_msg');
    res.locals.error_msg = req.flash('error_msg');
    res.locals.error = req.flash('error');
    res.locals.currentUser = req.user;
    res.locals.NODE_ENV = NODE_ENV;
    res.locals.requestId = req.requestId;
    next();
  });
  
  // 第八层：认证中间件
  app.use(passport.initialize());
  app.use(passport.session());
  
  // 第八层：性能监控中间件（放在路由之前）
  app.use(performanceMiddleware());
  app.use(memoryMonitorMiddleware());
  
  console.log('✅ 优化版中间件栈配置完成');
}
// 根据环境配置不同的安全策略
const cspConfig = NODE_ENV === 'development' ? {
  directives: {
    defaultSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net"],
    scriptSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net", "https://static.cloudflareinsights.com"],
    scriptSrcAttr: ["'unsafe-inline'"], // 允许内联事件处理器
    imgSrc: ["'self'", "data:", "blob:"],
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
    imgSrc: ["'self'", "data:", "blob:"],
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

/**
 * Session配置中间件
 * 使用Redis存储会话数据（同步初始化）
 */

// 声明sessionSetupDone变量 - 必须在使用前声明
let sessionSetupDone = false;

function setupSession() {
  if (!sessionSetupDone) {
    try {
      // 先尝试同步创建Redis session
      const sessionMiddleware = createSessionMiddlewareSync({
        name: 'file-manager-session',
        secret: CONFIG.SESSION_SECRET,
        maxAge: CONFIG.COOKIE_MAX_AGE,
        secure: NODE_ENV === 'production',
        sameSite: NODE_ENV === 'production' ? 'strict' : 'lax'
      });
      app.use(sessionMiddleware);
      sessionSetupDone = true;
      logger.info('[App] Session配置完成（Redis模式）');
    } catch (error) {
      logger.error('[App] Session配置失败，使用内存Session:', error.message);
      // 降级到内存Session
      app.use(session({
        name: 'file-manager-session',
        secret: CONFIG.SESSION_SECRET,
        resave: false,
        saveUninitialized: false,
        cookie: {
          secure: false,
          httpOnly: true,
          maxAge: CONFIG.COOKIE_MAX_AGE,
          sameSite: 'lax'
        }
      }));
      sessionSetupDone = true;
    }
  }
}

/**
 * 同步创建Session中间件
 */
function createSessionMiddlewareSync(options = {}) {
  // 2026-11-25：session 迁到 Redis（弹性降级内存）。config 模块内部已处理
  // REDIS_DISABLED / 连接失败降级；此处 try/catch 作为最后的二次兜底。
  try {
    return createRedisSessionMiddlewareSync(options);
  } catch (error) {
    logger.error('[App] Redis session 中间件创建失败，二次降级内存:', error.message);
    return session({
      name: options.name || 'file-manager-session',
      secret: options.secret || process.env.SESSION_SECRET || 'file-manager-secret-key',
      resave: false,
      saveUninitialized: false,
      cookie: {
        secure: false,
        httpOnly: true,
        maxAge: options.maxAge || 24 * 60 * 60 * 1000,
        sameSite: 'lax'
      }
    });
  }
}

// 调用优化版中间件配置
setupOptimizedMiddleware(app);

/**
 * 配置Passport中间件
 * Flash消息已在中间件栈中配置
 */
function setupFlashAndPassport() {
  console.log('🔐 配置Passport中间件...');
  
  // Passport配置 - 必须在Session之后
  app.use(passport.initialize());
  app.use(passport.session());

  // 【会话即时失效】每个已登录请求校验会话是否仍然有效：
  //   1) 用户被删除 / 禁用 / 锁定 / 过期 —— deserializeUser 拿到的是最新 users.json
  //      用户对象，这里用 checkUserStatus 统一判定；
  //   2) 密码被重置 —— session.authStamp（登录时记录）与当前 user.password 不一致。
  // 两条任一命中即销毁 session 并要求重新登录。对 API 请求返回 401 JSON，
  // 对页面请求重定向 /login。未登录 / 公共端点不受影响。
  app.use((req, res, next) => {
    try {
      // 仅校验已建立认证的会话；未登录请求直接放行
      if (!req.isAuthenticated || !req.isAuthenticated()) {
        return next();
      }
      const user = req.user;
      // isAuthenticated() 为真但 req.user 缺失（异常会话）→ 销毁
      if (!user || !user.username) {
        return destroySessionAndReject(req, res, next, '会话用户不存在');
      }
      const { checkUserStatus } = require('./utils/permissions');
      // 用最新用户对象做状态校验（禁用/锁定/过期）
      const statusCheck = checkUserStatus(user);
      // 兜底：部分管理路由只改 enabled 不写 disabled，checkUserStatus 不认 enabled
      const explicitlyDisabled = user.enabled === false;
      if (!statusCheck.isValid || explicitlyDisabled) {
        const reason = explicitlyDisabled && statusCheck.isValid
          ? '用户账户已被禁用，请联系管理员'
          : (statusCheck.error.message || '用户状态已变更');
        return destroySessionAndReject(req, res, next, reason);
      }
      // 凭据指纹比对：仅当会话记录过 authStamp 时才校验（兼容升级前已登录的旧会话）
      if (req.session.authStamp && user.password && req.session.authStamp !== user.password) {
        return destroySessionAndReject(req, res, next, '密码已变更，请重新登录');
      }
    } catch (err) {
      console.error('[会话校验] 异常:', err && err.message);
      // 校验逻辑自身异常不应把用户踢下线，放行避免影响现有功能
    }
    next();
  });
  console.log('✅ Passport中间件配置完成');
}

// 销毁会话并拒绝请求：API 返回 401 JSON，页面重定向 /login
function destroySessionAndReject(req, res, next, reason) {
  console.warn(`[会话即时失效] ${reason} - 强制登出用户:`, req.user && req.user.username);
  const wantsJson = req.path.startsWith('/api/') ||
    (req.headers.accept || '').includes('application/json') ||
    (req.xhr === true);
  const session = req.session;
  const finish = () => {
    if (wantsJson) {
      return res.status(401).json(successResponse(null, reason || '登录状态已失效，请重新登录'));
    }
    return res.redirect('/login');
  };
  if (!session || typeof session.destroy !== 'function') return finish();
  session.destroy((err) => {
    res.clearCookie('file-manager-session');
    if (err) console.error('[会话即时失效] 销毁 session 失败:', err.message);
    finish();
  });
}

// 注册应用路由
function registerRoutes() {
  console.log('📝 加载路由模块...');
  
  // 加载所有路由
  const routes = {
    files: require('./routes/files'),
    directories: require('./routes/directories'),
    register: require('./routes/register'),
    roles: require('./routes/roles'),
    userManagement: require('./routes/userManagement'),
    operationHistory: require('./routes/operation-history'),
    profile: require('./routes/profile'),
    userApi: require('./routes/userApi'),
    admin: require('./routes/admin'),
    adminConsole: require('./routes/adminConsole'),
    roleManagement: require('./routes/roleManagement')
  };

  console.log('📝 挂载路由...');

  // 登录页面（使用 passport）
  app.get('/login', (req, res) => {
    // flash 已由全局中间件统一消费到 res.locals（error/success_msg），
    // 此处不能再 req.flash 重复消费（读后即清，会拿到空数组覆盖 res.locals）
    res.render('login');
  });

  // 处理登录（使用 passport）
  app.post('/login', (req, res, next) => {
    console.log('[登录调试] 收到登录请求, body:', JSON.stringify(req.body));

    // 【记住登录状态】根据 rememberMe 设置不同的 session cookie 过期时间
    const rememberMe = req.body.rememberMe === 'on' || req.body.rememberMe === true;
    const cookieMaxAge = rememberMe ? 30 * 24 * 60 * 60 * 1000 : null; // 30天 或 浏览器关闭

    console.log('[记住登录] rememberMe:', rememberMe, 'cookieMaxAge:', cookieMaxAge ? '30天' : '会话');

    // 自定义回调：passport 的 req.logIn() 内部会调用 session.regenerate()，
    // 而 regenerate 会用 session 中间件的默认配置重建 cookie（24h），
    // 把登录前设置的 maxAge 覆盖掉（已本地最小复现确认）。
    // 因此必须在 logIn 成功（regenerate 完成）之后再设置 cookie 过期时间。
    passport.authenticate('local', (authErr, user, info) => {
      if (authErr) return next(authErr);

      if (!user) {
        // 等价 passport failureFlash:{type:'error'} 的语义：
        // msg = flash.message || challenge.message（见 authenticate.js L124-135）
        // strategy 的 challenge 形如 { type, message }，取 message 供 login.ejs 显示。
        const msg = (info && info.message) || (typeof info === 'string' ? info : '登录失败');
        req.flash('error', msg);
        return res.redirect('/login');
      }

      req.logIn(user, (loginErr) => {
        if (loginErr) return next(loginErr);

        // regenerate 已完成，此时设置才不会被覆盖；响应结束前 cookies 会按此序列化。
        if (req.session && req.session.cookie) {
          req.session.cookie.maxAge = cookieMaxAge;
        }
        // 【会话即时失效】记录登录时的凭据指纹（当前密码 hash）。
        // 管理员重置密码 / 用户改密码后 users.json 的 password 变化，
        // 全局校验中间件比对不一致即销毁旧会话，强制重新登录。
        if (req.session) {
          req.session.authStamp = user.password;
        }
        console.log('[记住登录] logIn 后 cookie.maxAge 已设为:', cookieMaxAge ? '30天' : '会话');
        return res.redirect('/files');
      });
    })(req, res, next);
  });

  // 登录后调试
  app.use((req, res, next) => {
    if (req.isAuthenticated && req.isAuthenticated()) {
      console.log('[请求调试] 用户已认证:', req.user ? req.user.username : 'unknown');
    }
    next();
  });

  // 登出
  app.get('/logout', (req, res, next) => {
    req.logout((err) => {
      if (err) { return next(err); }
      req.flash('success_msg', '您已成功登出');
      res.redirect('/login');
    });
  });

  // 管理员控制台首页
  app.get('/home', requireAdmin, (req, res) => {
    res.render('admin-dashboard', { user: req.user });
  });

  // 管理页面路由（渲染 EJS 视图）
  app.get('/user-management', (req, res) => res.render('user-management', { user: req.user }));
  app.get('/role-management', (req, res) => res.render('role-management', { user: req.user }));

  // 挂载所有路由
  app.use('/files', (req, res, next) => {
    // HTML 页面不缓存，确保按钮文字与结构更新及时生效
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  }, routes.files);
  app.use('/directories', routes.directories);
  app.use('/register', routes.register);
  app.use('/roles', routes.roles);
  app.use('/users', routes.userManagement);
  app.use('/operation-history', routes.operationHistory);
  app.use('/profile', routes.profile);
  app.use('/api/user', routes.profile);
  app.use('/api/users', routes.userManagement);
  // userApi 保留用于 /api/user 路径下的权限和目录查询（如有需要）
  // app.use('/api/users', routes.userApi);
  app.use('/api/roles', routes.roleManagement);
  app.use('/admin', routes.admin);
  app.use('/admin/console', routes.adminConsole);


  console.log('✅ 路由注册完成');
}

// Session和Flash消息中间件将在main函数中设置

/**
 * 主启动函数 - 负责完整的初始化流程
 */
async function main() {
  try {
    console.log('🚀 启动文件管理系统...');
    console.log(`📍 环境: ${NODE_ENV}`);
    console.log(`🌐 端口: ${PORT}`);

    // 初始化路径管理器
    try {
      console.log('📁 初始化路径管理器...');
      await pathManager.autoCreateDirectories();
      console.log('✅ 目录自动创建完成');
    } catch (pathError) {
      console.error('❌ 路径管理器初始化失败:', pathError.message);
      if (pathError.stack) console.error('堆栈:', pathError.stack);
      throw pathError;
    }

    // 初始化任务管理器
    try {
      console.log('📋 初始化任务管理器...');
      const taskManager = new TaskManager();
      await taskManager.initialize();
      app.locals.taskManager = taskManager;
      console.log('✅ 任务管理器初始化完成');
    } catch (taskError) {
      console.error('❌ 任务管理器初始化失败:', taskError.message);
      if (taskError.stack) console.error('堆栈:', taskError.stack);
      console.log('⚠️  继续启动服务器（任务管理器不可用）');
    }

    // 启动清理任务
    try {
      console.log('🧹 启动后台清理任务...');
      startCleanupTasks();
    } catch (cleanupError) {
      console.error('❌ 清理任务启动失败:', cleanupError.message);
    }

    // 初始化Redis缓存管理器
    try {
      console.log('🔧 初始化Redis缓存管理器...');
      await redisCacheManager.initialize(); // 确保初始化完成
      console.log('✅ Redis缓存管理器初始化完成');
    } catch (cacheError) {
      console.error('❌ Redis缓存管理器初始化失败:', cacheError.message);
      // 继续启动，缓存可能降级到内存模式
    }

    // 启动内存监控服务
    try {
      console.log('📊 启动内存监控服务...');
      memoryMonitorService.start();
      app.locals.memoryMonitor = memoryMonitorService;
      console.log('✅ 内存监控服务已启动');
    } catch (memoryMonitorError) {
      console.warn('⚠️  内存监控服务启动失败:', memoryMonitorError.message);
    }

    // Session和Flash消息中间件已在中间件栈中配置
    console.log('🔐 Session和Flash消息中间件已在中间件栈中配置...');
    
    // 只配置Passport中间件（Flash已在中间件栈中配置）
    console.log('🔐 配置Passport中间件...');
    setupFlashAndPassport();
    // 注册所有路由（确保 session/flash/passport 已就绪）
    try {
      registerRoutes();
      console.log('✅ routes 已注册');
    } catch (e) {
      console.error('注册路由失败:', e);
      throw e;
    }
    console.log('✅ Passport中间件配置完成');
    
    // 开发环境协议修复中间件
    console.log('🔧 注册协议修复中间件...');
    app.use((req, res, next) => {
      try {
        console.log(`[协议检查] ${req.method} ${req.url} - 协议: ${req.protocol}, 主机: ${req.get('host')}`);
        const host = req.get('host');
        if (req.protocol === 'https' || req.url.startsWith('https://')) {
          console.log('[协议修复] 检测到HTTPS请求, 重定向到HTTP版本');
          const httpUrl = req.url.startsWith('https://')
            ? req.url.replace('https://', 'http://')
            : `http://${host}${req.url}`;
          return res.redirect(httpUrl);
        }
        // 设置静态资源URL为HTTP
        if (req.url.startsWith('/css/') || req.url.startsWith('/js/') || req.url.startsWith('/images/')) {
          res.locals.staticUrl = 'http://' + host;
        }
        
        res.locals.protocol = 'http';
        res.locals.host = host;

        // 清除可能存在的HTTPS相关头部
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');

        next();
      } catch (error) {
        logger.error('协议修复中间件错误:', error);
        next(error);
      }
    });

    // 主页路由 - 根据登录状态重定向（在Passport配置后定义）
    console.log('🔧 注册主页路由...');
    app.get('/', (req, res) => {
      console.log('[主页路由] 请求到达，isAuthenticated:', req.isAuthenticated ? typeof req.isAuthenticated : 'undefined');
      if (req.isAuthenticated && req.isAuthenticated()) {
        res.redirect('/files');
      } else {
        res.redirect('/login');
      }
    });
    console.log('✅ 主页路由注册完成');

    // 注册错误处理器 - 必须在所有路由之后
    console.log('🔧 注册错误处理器...');
    app.use(notFoundHandler);
    app.use(errorHandler);
    console.log('✅ 错误处理器注册完成');

    // 初始化完成，等待服务器启动
    console.log('✅ main() 函数初始化完成');
  } catch (error) {
    console.error('❌ 主启动函数失败:', error);
    if (error.stack) console.error('堆栈:', error.stack);
    process.exit(1);
  }
}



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

      // 登录成功处理：路由的完整挂载已由顶层 registerRoutes() 负责。
      // 为保持简单与可维护性，此处不再定义内嵌的 registerRoutes()。
      // 大型路由集合会在项目的路由文件中按需挂载（避免在Passport策略内部进行路由注册）。

      // 在所有验证通过后返回成功的 user 对象
      return done(null, user);
    } catch (err) {
      console.error('Passport验证系统错误:', err);
      return done(err);
    }
  }
));

// Passport 会话序列化配置 - 必须在 passport.initialize() 之前
passport.serializeUser((user, done) => {
  // 将用户对象序列化到会话中
  // 只保存 username，因为用户数据可以从 permissions.js 重新加载
  done(null, user.username);
});

passport.deserializeUser(async (username, done) => {
  try {
    // 从会话中反序列化用户
    const user = getUser(username);
    if (!user) {
      return done(null, false);
    }
    done(null, user);
  } catch (err) {
    done(err);
  }
});

// 其余页面路由（由 registerRoutes 管理）

/**
 * 主页路由已在 main() 函数中定义，此处已删除以避免重复
 */

/**
 * API健康检查端点
 */
app.get('/health', (req, res) => {
  const stats = {
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    cache: cacheManager.getStats(),
    performance: performanceMonitor.getStats()
  };

  res.json(successResponse(stats));
});

/**
 * 认证中间件
 */
function requireAuth(req, res, next) {
  if (!req.isAuthenticated || !req.isAuthenticated()) {
    return res.status(401).json(successResponse(null, '未授权访问'));
  }
  next();
}

/**
 * 管理员权限中间件
 */
function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') {
      return res.status(403).json(successResponse(null, '权限不足'));
    }
    next();
  });
}

/**
 * 内存监控端点
 */
app.get('/admin/api/memory', requireAdmin, (req, res) => {
  const memoryStats = memoryMonitorService.getCurrentMemory();
  const monitorStats = memoryMonitorService.getStats();
  
  res.json(successResponse({
    current: memoryStats,
    stats: monitorStats,
    cache: cacheManager.getSize(),
    performance: performanceMonitor.getStats()
  }));
});

/**
 * 触发内存清理端点
 */
app.post('/admin/api/memory/cleanup', requireAdmin, (req, res) => {
  logger.info('[API] 手动触发内存清理', { user: req.user.username });
  
  // 执行清理
  memoryMonitorService.performCleanup('manual');
  
  // 返回清理后的内存状态
  setTimeout(() => {
    const memoryStats = memoryMonitorService.getCurrentMemory();
    res.json(successResponse({
      message: '内存清理已执行',
      memory: memoryStats
    }));
  }, 2000);
});

/**
 * 错误处理中间件
 * 按照Express错误处理中间件的规范顺序配置
 */
// 404错误处理 - 必须在所有路由之后
// Defensive root route: ensure '/' always handled even if earlier registrations miss it.
// This is a conservative, low-risk handler that mirrors the intended behavior
// (redirect authenticated users to /files, otherwise to /login).
app.get('/', (req, res) => {
  try {
    if (req.isAuthenticated && req.isAuthenticated()) {
      return res.redirect('/files');
    }
  } catch (e) {
    // swallow any unexpected errors from auth check to avoid breaking the request
  }
  res.redirect('/login');
});

/**
 * 临时注释掉：notFoundHandler 和 errorHandler 将在 main() 中注册
 * 原因：必须确保路由在错误处理器之前注册
 */
// app.use(notFoundHandler);
// app.use(errorHandler);

/**
 * 服务器启动和优雅关闭处理
 */



/**
 * 全局错误处理
 */
process.on('uncaughtException', (error) => {
  console.error('💥 未捕获的异常:', error);
  console.error('堆栈跟踪:', error.stack);

  // 记录到性能监控
  performanceMonitor.recordMemoryUsage();

  // 优雅关闭
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('💥 未处理的Promise拒绝:', reason);
  logger.error('Promise:', promise);

  // 在开发环境显示完整堆栈
  if (NODE_ENV === 'development') {
    console.error('堆栈跟踪:', reason.stack);
  }
  
  // 记录到文件
  logger.error('未处理的Promise拒绝详情', {
    reason: reason,
    promise: promise,
    stack: reason.stack
  });
});

// 启动应用
if (require.main === module) {
  console.log('🚀 作为主模块直接启动...');
  
  main().then(() => {
    // main() 函数完成初始化后启动服务器
    // 此时所有路由（包括主页路由）都已注册完成
    
    // 输出所有注册的路由（调试用）
    console.log('📋 已注册的路由:');
    if (app._router && app._router.stack && Array.isArray(app._router.stack)) {
      app._router.stack.forEach((middleware, index) => {
        if (middleware && middleware.route) {
          // 路由对象
          console.log(`  ${index}: ${Object.keys(middleware.route.methods).join('|').toUpperCase()} ${middleware.route.path}`);
        } else if (middleware && (middleware.name === 'router' || middleware.regexp)) {
          // 路由器中间件
          const router = middleware.handle;
          if (router && router.stack && Array.isArray(router.stack)) {
            router.stack.forEach((route) => {
              if (route && route.route) {
                console.log(`  ${index}: ${Object.keys(route.route.methods).join('|').toUpperCase()} ${route.route.path}`);
              }
            });
          }
        }
      });
    } else {
      console.log('  路由信息不可用');
    }
    
    const server = app.listen(PORT, () => {
      console.log(`🚀 服务器已启动，监听端口 ${PORT}`);
      logger.info(`服务器启动成功，端口: ${PORT}`);
    });

    // 优雅关闭处理
    process.on('SIGTERM', () => {
      logger.info('收到 SIGTERM 信号，开始优雅关闭...');
      server.close(() => {
        logger.info('服务器已关闭');
        process.exit(0);
      });
    });

    process.on('SIGINT', () => {
      logger.info('收到 SIGINT 信号，开始优雅关闭...');
      server.close(() => {
        logger.info('服务器已关闭');
        process.exit(0);
      });
    });
  }).catch(error => {
    console.error('❌ 启动失败:', error);
    if (error.stack) console.error('堆栈:', error.stack);
    process.exit(1);
  });
} else {
  console.log('ℹ️  app.js 被作为模块导入');
}

module.exports = app;
