/**
 * 统一错误处理中间件
 * 提供标准化的错误响应格式和日志记录
 */

const { logger } = require('../utils/logger');

/**
 * 标准错误响应格式
 * @typedef {Object} ErrorResponse
 * @property {boolean} success - 操作是否成功，固定为false
 * @property {string} code - 错误代码
 * @property {string} message - 错误消息（对用户友好）
 * @property {string} [details] - 错误详细信息（开发环境）
 * @property {string} [timestamp] - 错误发生时间
 * @property {string} [requestId] - 请求ID，用于追踪
 */

/**
 * 自定义错误类
 */
class AppError extends Error {
  /**
   * 创建应用错误
   * @param {string} message - 错误消息
   * @param {string} code - 错误代码
   * @param {number} statusCode - HTTP状态码
   * @param {Object} [details] - 错误详情
   */
  constructor(message, code = 'APP_ERROR', statusCode = 500, details = null) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
    
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * 验证错误类
 */
class ValidationError extends AppError {
  constructor(message, details = null) {
    super(message, 'VALIDATION_ERROR', 400, details);
    this.name = 'ValidationError';
  }
}

/**
 * 认证错误类
 */
class AuthenticationError extends AppError {
  constructor(message = '认证失败') {
    super(message, 'AUTHENTICATION_ERROR', 401);
    this.name = 'AuthenticationError';
  }
}

/**
 * 授权错误类
 */
class AuthorizationError extends AppError {
  constructor(message = '权限不足') {
    super(message, 'AUTHORIZATION_ERROR', 403);
    this.name = 'AuthorizationError';
  }
}

/**
 * 资源未找到错误类
 */
class NotFoundError extends AppError {
  constructor(message = '资源未找到') {
    super(message, 'NOT_FOUND', 404);
    this.name = 'NotFoundError';
  }
}

/**
 * 系统错误类
 */
class SystemError extends AppError {
  constructor(message, details = null) {
    super(message, 'SYSTEM_ERROR', 500, details);
    this.name = 'SystemError';
  }
}

/**
 * 创建标准错误响应
 * @param {Error} error - 错误对象
 * @param {Express.Request} req - Express请求对象
 * @returns {ErrorResponse} 标准错误响应
 */
function createErrorResponse(error, req = null) {
  const response = {
    success: false,
    code: error.code || 'UNKNOWN_ERROR',
    message: error.message || '未知错误',
    timestamp: new Date().toISOString()
  };

  // 添加请求ID（如果存在）
  if (req && req.requestId) {
    response.requestId = req.requestId;
  }

  // 开发环境添加详细信息
  if (process.env.NODE_ENV === 'development') {
    response.details = error.details || error.stack;
  }

  return response;
}

/**
 * 记录错误日志
 * @param {Error} error - 错误对象
 * @param {Express.Request} req - Express请求对象
 */
function logError(error, req = null) {
  const logData = {
    timestamp: new Date().toISOString(),
    level: 'ERROR',
    code: error.code || 'UNKNOWN_ERROR',
    message: error.message,
    stack: error.stack
  };

  // 添加请求信息
  if (req) {
    logData.request = {
      method: req.method,
      url: req.url,
      ip: req.ip || req.connection.remoteAddress,
      userAgent: req.get('User-Agent'),
      requestId: req.requestId
    };

    // 添加用户信息（如果已认证）
    if (req.user) {
      logData.user = {
        username: req.user.username,
        role: req.user.role
      };
    }
  }

  // 根据错误级别选择日志输出
  if (error.statusCode >= 500 || !error.statusCode) {
    logger.error(`[SERVER_ERROR] ${error.message}`, logData);
  } else if (error.statusCode >= 400) {
    logger.warn(`[CLIENT_ERROR] ${error.message}`, logData);
  } else {
    logger.info(`[APP_ERROR] ${error.message}`, logData);
  }
}

/**
 * 统一错误处理中间件
 * @param {Error} error - 错误对象
 * @param {Express.Request} req - Express请求对象
 * @param {Express.Response} res - Express响应对象
 * @param {Express.NextFunction} next - Express下一个中间件函数
 */
function errorHandler(error, req, res, next) {
  // 记录错误日志
  logError(error, req);

  // 如果响应已经发送，交给默认错误处理器
  if (res.headersSent) {
    return next(error);
  }

  // 确定状态码
  const statusCode = error.statusCode || error.status || 500;

  // 创建错误响应
  const errorResponse = createErrorResponse(error, req);

  // 根据请求类型返回响应
  if (req.xhr || req.headers['x-requested-with'] === 'XMLHttpRequest') {
    // AJAX请求返回JSON
    res.status(statusCode).json(errorResponse);
  } else if (req.accepts('json')) {
    // 接受JSON的请求
    res.status(statusCode).json(errorResponse);
  } else {
    // 普通网页请求，渲染错误页面或发送简单文本
    if (req.app.get('env') === 'development') {
      res.status(statusCode).send(`
        <h1>错误 ${statusCode}</h1>
        <h2>${error.message}</h2>
        <pre>${error.stack}</pre>
      `);
    } else {
      res.status(statusCode).send(`
        <h1>错误 ${statusCode}</h1>
        <p>${errorResponse.message}</p>
      `);
    }
  }
}

/**
 * 异步错误捕获包装器
 * 用于包装异步路由函数，自动捕获Promise rejection
 * @param {Function} fn - 异步函数
 * @returns {Function} 包装后的函数
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * 404错误处理中间件
 * @param {Express.Request} req - Express请求对象
 * @param {Express.Response} res - Express响应对象
 * @param {Express.NextFunction} next - Express下一个中间件函数
 */
function notFoundHandler(req, res, next) {
  const error = new NotFoundError(`路径 ${req.originalUrl} 未找到`);
  next(error);
}

/**
 * 请求ID中间件
 * 为每个请求生成唯一ID
 * @param {Express.Request} req - Express请求对象
 * @param {Express.Response} res - Express响应对象
 * @param {Express.NextFunction} next - Express下一个中间件函数
 */
function requestIdMiddleware(req, res, next) {
  req.requestId = generateRequestId();
  res.setHeader('X-Request-ID', req.requestId);
  next();
}

/**
 * 生成请求ID
 * @returns {string} 请求ID
 */
function generateRequestId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

/**
 * 操作结果包装器
 * 用于统一API响应格式
 * @param {*} data - 响应数据
 * @param {string} [message] - 成功消息
 * @returns {Object} 标准成功响应
 */
function successResponse(data = null, message = '操作成功') {
  return {
    success: true,
    code: 'SUCCESS',
    message,
    data,
    timestamp: new Date().toISOString()
  };
}

/**
 * API错误处理函数
 * 用于在控制器中统一处理错误响应
 * @param {Express.Response} res - Express响应对象
 * @param {Error} error - 错误对象
 * @param {string} operation - 操作名称
 * @param {Object} [options] - 可选配置
 */
function handleApiError(res, error, operation, options = {}) {
  const { statusCode = 500, includeDetails = false } = options;
  
  // 记录错误
  logger.error(`[${operation}] 操作失败: ${error.message}`, { 
    operation, 
    stack: error.stack,
    code: error.code 
  });
  
  // 确定状态码
  let responseStatusCode = statusCode;
  if (error.statusCode) {
    responseStatusCode = error.statusCode;
  } else if (error.status) {
    responseStatusCode = error.status;
  } else if (error.code === 'ENOENT') {
    responseStatusCode = 404;
  } else if (error.code === 'EACCES' || error.code === 'EPERM') {
    responseStatusCode = 403;
  }
  
  // 创建错误响应
  const errorResponse = {
    success: false,
    code: error.code || 'OPERATION_ERROR',
    message: error.message || `${operation}失败`,
    timestamp: new Date().toISOString()
  };
  
  // 开发环境添加详细信息
  if (process.env.NODE_ENV === 'development' && includeDetails) {
    errorResponse.details = error.stack;
  }
  
  // 发送响应
  if (!res.headersSent) {
    res.status(responseStatusCode).json(errorResponse);
  } else {
    logger.warn('响应已发送，无法发送错误响应: %j', errorResponse);
  }
}

module.exports = {
  // 错误类
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  SystemError,
  
  // 中间件
  errorHandler,
  notFoundHandler,
  requestIdMiddleware,
  asyncHandler,
  
  // 工具函数
  createErrorResponse,
  logError,
  successResponse,
  handleApiError,
  generateRequestId
};