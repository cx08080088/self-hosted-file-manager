#!/usr/bin/env node

// 启用垃圾回收（需要 --expose-gc 参数）
if (typeof global.gc !== 'function') {
  console.log('⚠️  警告: 垃圾回收未启用，请使用 --expose-gc 参数启动');
  console.log('启动命令: node --expose-gc app.js');
}

// 导入监控器
const monitor = require('./server-monitor');

console.log('🚀 启动文件管理系统（带监控）');
console.log('📊 初始状态:');
monitor.printStatus();

// 启动主应用
require('./app.js');

// 定期打印状态
setInterval(() => {
  console.log('\n' + '='.repeat(50));
  monitor.printStatus();
  console.log('='.repeat(50) + '\n');
}, 60000); // 每分钟打印一次状态

// 处理未捕获的异常
process.on('uncaughtException', (error) => {
  console.error('💥 未捕获的异常:', error);
  console.log('📊 异常发生时状态:');
  monitor.printStatus();
  
  // 尝试优雅退出
  setTimeout(() => {
    process.exit(1);
  }, 1000);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('💥 未处理的Promise拒绝:', reason);
  console.log('📊 拒绝发生时状态:');
  monitor.printStatus();
});