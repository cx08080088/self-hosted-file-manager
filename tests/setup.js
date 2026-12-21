/**
 * Jest 测试设置文件
 *
 * 配置测试环境的全局设置和工具
 *
 * @author 文件管理系统开发团队
 * @version 1.0.0
 * @since 2024-01-01
 */

// 设置测试环境变量
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-session-secret';

// 全局测试工具
global.testUtils = {
  // 创建模拟用户
  createMockUser: (overrides = {}) => ({
    username: 'testuser',
    role: 'user',
    permissions: {
      browse: ['/mnt/usb-archive/'],
      upload: ['/mnt/usb-archive/'],
      delete: ['/mnt/usb-archive/'],
      download: ['/mnt/usb-archive/']
    },
    ...overrides
  }),

  // 创建模拟文件
  createMockFile: (overrides = {}) => ({
    originalname: 'test.txt',
    filename: 'test.txt',
    path: '/tmp/test.txt',
    size: 1024,
    mimetype: 'text/plain',
    ...overrides
  }),

  // 创建模拟请求对象
  createMockReq: (overrides = {}) => ({
    user: global.testUtils.createMockUser(),
    body: {},
    query: {},
    params: {},
    headers: {},
    ...overrides
  }),

  // 创建模拟响应对象
  createMockRes: () => {
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      send: jest.fn().mockReturnThis(),
      sendFile: jest.fn().mockReturnThis(),
      render: jest.fn().mockReturnThis(),
      redirect: jest.fn().mockReturnThis(),
      setHeader: jest.fn().mockReturnThis(),
      writeHead: jest.fn().mockReturnThis(),
      write: jest.fn().mockReturnThis(),
      end: jest.fn().mockReturnThis(),
      headersSent: false
    };
    return res;
  },

  // 等待异步操作完成
  waitFor: (ms) => new Promise(resolve => setTimeout(resolve, ms)),

  // 清理测试文件
  cleanupTestFiles: async (files) => {
    const fs = require('fs-extra');
    for (const file of files) {
      try {
        if (await fs.pathExists(file)) {
          await fs.unlink(file);
        }
      } catch (error) {
        console.warn(`清理测试文件失败: ${file}`, error.message);
      }
    }
  }
};

// 扩展Jest匹配器
expect.extend({
  // 检查响应是否成功
  toBeSuccessResponse(received) {
    const pass = received &&
                typeof received === 'object' &&
                received.success === true &&
                received.data !== undefined;

    return {
      message: () => `期望响应是成功的，但${pass ? '确实是' : '不是'}`,
      pass
    };
  },

  // 检查响应是否包含错误
  toBeErrorResponse(received) {
    const pass = received &&
                typeof received === 'object' &&
                received.success === false &&
                received.message !== undefined;

    return {
      message: () => `期望响应包含错误，但${pass ? '确实包含' : '不包含'}`,
      pass
    };
  },

  // 检查数组是否按名称排序
  toBeSortedByName(received) {
    if (!Array.isArray(received)) {
      return {
        message: () => '期望参数是数组',
        pass: false
      };
    }

    const sorted = [...received].sort((a, b) => a.name.localeCompare(b.name));
    const pass = JSON.stringify(received) === JSON.stringify(sorted);

    return {
      message: () => `期望数组按名称排序，但${pass ? '确实是' : '不是'}`,
      pass
    };
  }
});

// 控制台输出控制（测试时减少不必要的输出）
const originalConsoleLog = console.log;
const originalConsoleWarn = console.warn;
const originalConsoleError = console.error;

beforeAll(() => {
  // 在测试中只显示错误信息
  console.log = jest.fn();
  console.warn = jest.fn();
  console.error = originalConsoleError; // 保留错误输出用于调试
});

afterAll(() => {
  // 恢复原始控制台方法
  console.log = originalConsoleLog;
  console.warn = originalConsoleWarn;
  console.error = originalConsoleError;
});

// 设置全局超时
jest.setTimeout(10000);
