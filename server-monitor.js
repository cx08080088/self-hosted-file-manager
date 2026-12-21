const process = require('process');

// 服务器监控工具
class ServerMonitor {
  constructor() {
    this.startTime = Date.now();
    this.memoryHistory = [];
    this.maxHistorySize = 100;
  }

  // 记录内存使用情况
  recordMemory() {
    const usage = process.memoryUsage();
    const timestamp = Date.now();
    
    this.memoryHistory.push({
      timestamp,
      rss: usage.rss,
      heapUsed: usage.heapUsed,
      heapTotal: usage.heapTotal,
      external: usage.external
    });

    // 保持历史记录大小
    if (this.memoryHistory.length > this.maxHistorySize) {
      this.memoryHistory.shift();
    }

    return usage;
  }

  // 获取当前内存使用情况（MB）
  getCurrentMemory() {
    const usage = this.recordMemory();
    return {
      rss: Math.round(usage.rss / 1024 / 1024 * 100) / 100,
      heapUsed: Math.round(usage.heapUsed / 1024 / 1024 * 100) / 100,
      heapTotal: Math.round(usage.heapTotal / 1024 / 1024 * 100) / 100,
      external: Math.round(usage.external / 1024 / 1024 * 100) / 100
    };
  }

  // 检查内存是否过高
  isMemoryHigh() {
    const current = this.getCurrentMemory();
    return current.heapUsed > 500; // 超过500MB认为内存过高
  }

  // 获取运行时间
  getUptime() {
    return Math.round((Date.now() - this.startTime) / 1000);
  }

  // 强制垃圾回收（如果可用）
  forceGC() {
    if (global.gc) {
      global.gc();
      console.log('🗑️  手动垃圾回收完成');
      return true;
    }
    return false;
  }

  // 打印状态报告
  printStatus() {
    const memory = this.getCurrentMemory();
    const uptime = this.getUptime();
    
    console.log('📊 服务器状态报告:');
    console.log(`   运行时间: ${uptime}秒`);
    console.log(`   内存使用: ${memory.heapUsed}MB / ${memory.heapTotal}MB`);
    console.log(`   RSS: ${memory.rss}MB`);
    console.log(`   外部内存: ${memory.external}MB`);
    console.log(`   内存状态: ${this.isMemoryHigh() ? '⚠️  高' : '✅ 正常'}`);
    
    if (this.memoryHistory.length > 1) {
      const trend = this.getMemoryTrend();
      console.log(`   内存趋势: ${trend}`);
    }
  }

  // 获取内存使用趋势
  getMemoryTrend() {
    if (this.memoryHistory.length < 2) return '数据不足';
    
    const recent = this.memoryHistory.slice(-10);
    const first = recent[0];
    const last = recent[recent.length - 1];
    
    const change = last.heapUsed - first.heapUsed;
    const changePercent = Math.round(change / first.heapUsed * 100);
    
    if (changePercent > 20) return '📈 快速增长';
    if (changePercent > 5) return '📊 缓慢增长';
    if (changePercent < -5) return '📉 下降';
    return '➡️ 稳定';
  }
}

// 创建全局监控器
const monitor = new ServerMonitor();

// 定期监控和清理
setInterval(() => {
  monitor.recordMemory();
  
  // 如果内存过高，尝试清理
  if (monitor.isMemoryHigh()) {
    console.log('⚠️  内存使用过高，尝试清理...');
    monitor.forceGC();
  }
}, 30000); // 每30秒检查一次

// 进程退出时的清理
process.on('exit', () => {
  console.log('🔚 服务器进程退出');
});

process.on('SIGINT', () => {
  console.log('\n🛑 收到SIGINT信号，准备退出...');
  monitor.printStatus();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n🛑 收到SIGTERM信号，准备退出...');
  monitor.printStatus();
  process.exit(0);
});

// 导出监控器
module.exports = monitor;