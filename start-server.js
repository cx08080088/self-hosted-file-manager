/**
 * 简化的服务器启动脚本
 */

console.log('🚀 启动文件管理系统...');

try {
  // 直接导入app模块
  const app = require('./app');
  
  console.log('✅ 应用模块加载成功');
  
  // 检查应用是否已配置
  if (!app || !app.listen) {
    console.error('❌ 应用模块加载失败或无效');
    process.exit(1);
  }
  
  const PORT = process.env.PORT || 3001;
  
  console.log(`🌐 准备启动服务器，端口: ${PORT}`);
  
  // 启动服务器
  const server = app.listen(PORT, () => {
    console.log(`🚀 服务器已启动成功！`);
    console.log(`📍 访问地址: http://localhost:${PORT}`);
    console.log(`🔐 登录页面: http://localhost:${PORT}/login`);
    console.log(`📁 主页: http://localhost:${PORT}/`);
    console.log(`⚠️  按 Ctrl+C 停止服务器`);
  });
  
  // 错误处理
  server.on('error', (error) => {
    console.error('❌ 服务器启动失败:', error.message);
    if (error.code === 'EADDRINUSE') {
      console.error(`端口 ${PORT} 已被占用，请尝试其他端口`);
    }
    process.exit(1);
  });
  
  // 优雅关闭
  process.on('SIGINT', () => {
    console.log('\n🛑 收到停止信号，正在关闭服务器...');
    server.close(() => {
      console.log('✅ 服务器已关闭');
      process.exit(0);
    });
  });
  
} catch (error) {
  console.error('❌ 启动失败:', error.message);
  console.error('堆栈:', error.stack);
  process.exit(1);
}