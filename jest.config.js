/**
 * Jest 测试配置文件
 *
 * 配置单元测试和集成测试的环境
 *
 * @author 文件管理系统开发团队
 * @version 1.0.0
 * @since 2024-01-01
 */

module.exports = {
  // 测试环境
  testEnvironment: 'node',

  // 测试文件匹配模式
  testMatch: [
    '<rootDir>/tests/**/*.test.js',
    '<rootDir>/tests/**/*.spec.js'
  ],

  // 覆盖率收集
  collectCoverageFrom: [
    'controllers/**/*.js',
    'services/**/*.js',
    'utils/**/*.js',
    'middleware/**/*.js',
    'routes/**/*.js',
    '!**/node_modules/**',
    '!**/tests/**',
    '!**/coverage/**'
  ],

  // 覆盖率报告
  coverageReporters: [
    'text',
    'lcov',
    'html'
  ],

  // 覆盖率阈值
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 75,
      lines: 80,
      statements: 80
    }
  },

  // 测试超时时间
  testTimeout: 10000,

  // 设置文件
  setupFilesAfterEnv: ['<rootDir>/tests/setup.js'],

  // Mock 配置
  clearMocks: true,
  restoreMocks: true,

  // 错误处理
  bail: false,

  // 详细输出
  verbose: true,

  // 忽略文件
  testPathIgnorePatterns: [
    '/node_modules/',
    '/coverage/'
  ],

  // 模块映射
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1'
  }
};
