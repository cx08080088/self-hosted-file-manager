const winston = require('winston');
require('winston-daily-rotate-file');
const path = require('path');
const fs = require('fs-extra');

// 确保日志目录存在
const logDir = path.join(__dirname, '../logs');
fs.ensureDirSync(logDir);

// 定义日志格式
const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.json()
);

// 定义控制台输出格式（更易读）
const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
    const metaStr = Object.keys(meta).length ? `\n${JSON.stringify(meta, null, 2)}` : '';
    return `[${timestamp}] ${level}: ${message}${stack ? `\n${stack}` : ''}${metaStr}`;
  })
);

// 配置每日轮放文件传输
const dailyRotateFileTransport = (filename, level) => new winston.transports.DailyRotateFile({
  filename: path.join(logDir, `${filename}-%DATE%.log`),
  datePattern: 'YYYY-MM-DD',
  zippedArchive: true,
  maxSize: '20m',
  maxFiles: '14d',
  level: level || 'info'
});

// 创建记录器实例
const logger = winston.createLogger({
  level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
  format: logFormat,
  defaultMeta: { service: 'file-manager' },
  transports: [
    // 错误日志
    dailyRotateFileTransport('error', 'error'),
    // 合并日志
    dailyRotateFileTransport('combined', 'info')
  ],
  // 捕获未处理的异常和拒绝的 Promise
  exceptionHandlers: [
    dailyRotateFileTransport('exceptions', 'error')
  ],
  rejectionHandlers: [
    dailyRotateFileTransport('rejections', 'error')
  ]
});

// 开发环境下输出到控制台
if (process.env.NODE_ENV !== 'production') {
  logger.add(new winston.transports.Console({
    format: consoleFormat
  }));
}

// 导出记录器和中间件
module.exports = {
  logger,
  /**
   * HTTP 请求日志中间件
   */
  requestLogger: (req, res, next) => {
    const startTime = Date.now();
    
    // 原始渲染函数
    const originalRender = res.render;
    res.render = function(view, _options, _callback) {
      res._viewname = view;
      return originalRender.apply(this, arguments);
    };

    res.on('finish', () => {
      const duration = Date.now() - startTime;
      const logData = {
        method: req.method,
        url: req.url,
        status: res.statusCode,
        duration: `${duration}ms`,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        user: req.user ? req.user.username : 'guest'
      };

      if (res.statusCode >= 500) {
        logger.error(`HTTP ${req.method} ${req.url} ${res.statusCode} (${duration}ms)`, logData);
      } else if (res.statusCode >= 400) {
        logger.warn(`HTTP ${req.method} ${req.url} ${res.statusCode} (${duration}ms)`, logData);
      } else {
        logger.info(`HTTP ${req.method} ${req.url} ${res.statusCode} (${duration}ms)`, logData);
      }
    });

    next();
  }
};
