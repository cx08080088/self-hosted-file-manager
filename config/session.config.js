/**
 * Session配置模块
 * 提供Redis-based session中间件，支持降级到内存session
 *
 * 2026-11-25：修复两处导致 Redis session 从未真正启用的缺陷：
 *   1) createClient 未传 REDIS_PASSWORD —— 容器内 Redis 开启 requirepass，
 *      未认证会 NOAUTH 反复重连，最终走内存降级；
 *   2) reconnectStrategy 返回 false —— node-redis v5 只接受数字毫秒或 Error，
 *      返回 false 会抛错。
 * 并新增同步版 createSessionMiddlewareSync：express-session 的 store 在请求时
 * 才执行命令，client 的 connect() 可后台异步完成（connect-redis 官方模式），
 * 因此无需 await 即可在中间件栈同步挂载。带弹性 store，Redis 故障时按请求
 * 降级到内存，避免全站登录不可用。
 */

const session = require('express-session');
const { RedisStore } = require('connect-redis');
const redis = require('redis');
const { logger } = require('../utils/logger');

// 弹性 Store：优先 Redis，Redis 命令失败时按 session 降级到进程内存。
// 目的：Redis 短暂不可用时登录态不丢（仍可用），Redis 恢复后自动回到 Redis。
class ResilientStore extends session.Store {
  constructor(redisClient, options = {}) {
    super();
    this.prefix = options.prefix || 'file-manager:session:';
    this.redisStore = new RedisStore({
      client: redisClient,
      prefix: this.prefix,
      disableTouch: true
    });
    this.memory = new Map(); // sid -> { sess, expireAt }
    this.redisOK = true;
    redisClient.on('error', () => { this.redisOK = false; });
    redisClient.on('ready', () => { this.redisOK = true; });
  }

  _expireAt(sess) {
    if (sess && sess.cookie && sess.cookie.expires) {
      const t = new Date(sess.cookie.expires).getTime();
      if (Number.isFinite(t)) return t;
    }
    return Date.now() + 24 * 60 * 60 * 1000;
  }

  _memGet(sid) {
    const entry = this.memory.get(sid);
    if (!entry) return null;
    if (Date.now() > entry.expireAt) {
      this.memory.delete(sid);
      return null;
    }
    return entry.sess;
  }

  _memSet(sid, sess) {
    this.memory.set(sid, { sess, expireAt: this._expireAt(sess) });
    // 惰性清理：仅在超过阈值时扫描过期项，避免无界增长
    if (this.memory.size > 20000) {
      const now = Date.now();
      for (const [k, v] of this.memory) {
        if (now > v.expireAt) this.memory.delete(k);
      }
    }
  }

  get(sid, cb) {
    if (this.redisOK) {
      this.redisStore.get(sid, (err, sess) => {
        if (!err) return cb(null, sess);
        // Redis 读失败 → 内存降级
        cb(null, this._memGet(sid));
      });
    } else {
      cb(null, this._memGet(sid));
    }
  }

  set(sid, sess, cb) {
    // 总是写一份内存兜底（登录态体积很小，且带 TTL 与上限清理）
    this._memSet(sid, sess);
    if (this.redisOK) {
      this.redisStore.set(sid, sess, (err) => cb(err ? null : null));
    } else {
      cb(null);
    }
  }

  destroy(sid, cb) {
    this.memory.delete(sid);
    if (this.redisOK) {
      this.redisStore.destroy(sid, (err) => cb(err ? null : null));
    } else {
      cb(null);
    }
  }

  touch(sid, sess, cb) {
    // disableTouch: true，无需续期；保留接口避免 express-session 报错
    if (cb) cb(null);
  }

  length(cb) {
    if (this.redisOK) {
      this.redisStore.length((err, n) => cb(err ? this.memory.size : n));
    } else {
      cb(null, this.memory.size);
    }
  }

  clear(cb) {
    this.memory.clear();
    if (this.redisOK) {
      this.redisStore.clear((err) => cb(err ? null : null));
    } else {
      cb(null);
    }
  }
}

function cookieOptions(options) {
  return {
    secure: options.secure !== undefined ? options.secure : (process.env.NODE_ENV === 'production'),
    httpOnly: true,
    maxAge: options.maxAge || 24 * 60 * 60 * 1000,
    sameSite: options.sameSite || (process.env.NODE_ENV === 'production' ? 'strict' : 'lax')
  };
}

function baseOptions(options) {
  return {
    name: options.name || 'file-manager-session',
    secret: options.secret || process.env.SESSION_SECRET || 'file-manager-secret-key',
    resave: false,
    saveUninitialized: false
  };
}

/**
 * 创建 Redis 客户端（node-redis v5），带认证与稳健重连策略。
 */
function createRedisClient() {
  return redis.createClient({
    socket: {
      host: process.env.REDIS_HOST || 'localhost',
      port: Number(process.env.REDIS_PORT) || 6379,
      connectTimeout: 5000,
      reconnectStrategy: (retries) => {
        if (retries > 20) return new Error('Redis 重连次数超限，session 降级内存');
        return Math.min(retries * 200, 3000);
      }
    },
    password: process.env.REDIS_PASSWORD || undefined,
    name: 'file-manager-session'
  });
}

/**
 * 同步创建 session 中间件（供中间件栈同步挂载）。
 * Redis 连接后台异步完成；REDIS_DISABLED=1 或 client 创建失败时降级内存。
 */
function createSessionMiddlewareSync(options = {}) {
  const common = { ...baseOptions(options), cookie: cookieOptions(options) };

  if (process.env.REDIS_DISABLED === '1') {
    logger.warn('[Session] REDIS_DISABLED=1，session 使用内存存储');
    return session(common);
  }

  try {
    const redisClient = createRedisClient();
    // node-redis v5 的 connect() 返回 Promise；不 await，命令会在连接就绪后自动执行。
    redisClient.connect().catch((err) => {
      logger.warn('[Session] Redis 连接失败，session 将按请求降级内存:', err.message);
    });
    redisClient.on('error', (err) => {
      logger.warn('[Session] Redis 客户端错误:', err.message);
    });

    const store = new ResilientStore(redisClient, {
      prefix: options.prefix || 'file-manager:session:'
    });
    logger.info('[Session] Redis session 存储已启用（弹性降级内存）');
    return session({ ...common, store });
  } catch (error) {
    logger.error('[Session] Redis session 初始化失败，降级内存:', error.message);
    return session(common);
  }
}

/**
 * 异步创建 session 中间件（保留给需要等待连接就绪的调用方）。
 */
async function createSessionMiddleware(options = {}) {
  if (process.env.REDIS_DISABLED === '1') {
    return session({ ...baseOptions(options), cookie: cookieOptions(options) });
  }
  try {
    const redisClient = createRedisClient();
    await redisClient.connect();
    await redisClient.ping();
    const redisStore = new RedisStore({
      client: redisClient,
      prefix: options.prefix || 'file-manager:session:',
      disableTouch: true
    });
    logger.info('[Session] Redis session 存储配置成功（已 ping 验证）');
    return session({
      ...baseOptions(options),
      store: redisStore,
      cookie: cookieOptions(options)
    });
  } catch (error) {
    logger.error('[Session] Redis session 配置失败，使用内存 session:', error.message);
    return session({ ...baseOptions(options), cookie: cookieOptions(options) });
  }
}

module.exports = {
  createSessionMiddleware,
  createSessionMiddlewareSync,
  ResilientStore
};
