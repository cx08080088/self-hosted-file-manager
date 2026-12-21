#!/usr/bin/env node

/**
 * 双协议服务器启动脚本
 * 同时支持 HTTP 和 HTTPS 请求
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

// 导入 Express 应用
const app = require('./app');

const HTTP_PORT = process.env.HTTP_PORT || 3001;
const HTTPS_PORT = process.env.HTTPS_PORT || 3443;

// 创建 HTTP 服务器
const httpServer = http.createServer(app);

httpServer.listen(HTTP_PORT, '0.0.0.0', () => {
  console.log('✅ HTTP 服务器已启动');
  console.log(`   端口: ${HTTP_PORT}`);
  console.log(`   本地访问: http://localhost:${HTTP_PORT}`);
  console.log(`   网络访问: http://YOUR.SERVER.IP:${HTTP_PORT}`);
});

// 检查 HTTPS 证书
const certDir = path.join(__dirname, 'certs');
const certFile = path.join(certDir, 'server.crt');
const keyFile = path.join(certDir, 'server.key');

if (fs.existsSync(certFile) && fs.existsSync(keyFile)) {
  // 读取证书文件
  const options = {
    cert: fs.readFileSync(certFile),
    key: fs.readFileSync(keyFile),
    rejectUnauthorized: false
  };

  // 创建 HTTPS 服务器
  const httpsServer = https.createServer(options, app);

  httpsServer.listen(HTTPS_PORT, '0.0.0.0', () => {
    console.log('🔐 HTTPS 服务器已启动');
    console.log(`   端口: ${HTTPS_PORT}`);
    console.log(`   本地访问: https://localhost:${HTTPS_PORT}`);
    console.log(`   网络访问: https://YOUR.SERVER.IP:${HTTPS_PORT}`);
    console.log(`   证书文件: ${certFile}`);
  });

  // HTTPS 错误处理
  httpsServer.on('error', (err) => {
    console.error('❌ HTTPS 服务器错误:', err.message);
  });

  // HTTPS 优雅关闭
  process.on('SIGTERM', () => {
    console.log('\n📍 收到关闭信号，正在优雅关闭服务器...');
    httpServer.close(() => {
      console.log('✅ HTTP 服务器已关闭');
    });
    httpsServer.close(() => {
      console.log('✅ HTTPS 服务器已关闭');
      process.exit(0);
    });
  });
} else {
  console.log('⚠️  未找到 HTTPS 证书文件');
  console.log(`   如需启用 HTTPS，请运行: node setup-https.js`);
  
  process.on('SIGTERM', () => {
    console.log('\n📍 收到关闭信号，正在优雅关闭服务器...');
    httpServer.close(() => {
      console.log('✅ HTTP 服务器已关闭');
      process.exit(0);
    });
  });
}

// HTTP 错误处理
httpServer.on('error', (err) => {
  console.error('❌ HTTP 服务器错误:', err.message);
  process.exit(1);
});

console.log('\n🎯 服务器启动完成!');
console.log('💡 提示: 使用 Ctrl+C 停止服务器\n');
