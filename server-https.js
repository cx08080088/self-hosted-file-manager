#!/usr/bin/env node

/**
 * HTTPS 服务器启动脚本
 * 支持本地 HTTPS 请求
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

// 检查证书是否存在
const certDir = path.join(__dirname, 'certs');
const certFile = path.join(certDir, 'server.crt');
const keyFile = path.join(certDir, 'server.key');

if (!fs.existsSync(certFile) || !fs.existsSync(keyFile)) {
  console.error('❌ 未找到 HTTPS 证书文件!');
  console.error(`   请先运行: node setup-https.js`);
  process.exit(1);
}

// 导入 Express 应用
const app = require('./app-https');

// 读取证书文件
const options = {
  cert: fs.readFileSync(certFile),
  key: fs.readFileSync(keyFile)
};

const PORT = process.env.PORT || 3001;
const HTTPS_PORT = process.env.HTTPS_PORT || 3443;

// 创建 HTTPS 服务器
const httpsServer = https.createServer(options, app);

// 启动服务器
httpsServer.listen(HTTPS_PORT, '0.0.0.0', () => {
  console.log('🔐 HTTPS 服务器已启动');
  console.log(`   端口: ${HTTPS_PORT}`);
  console.log(`   本地访问: https://localhost:${HTTPS_PORT}`);
  console.log(`   网络访问: https://YOUR.SERVER.IP:${HTTPS_PORT}`);
  console.log(`   证书文件: ${certFile}`);
});

// 错误处理
httpsServer.on('error', (err) => {
  console.error('❌ 服务器错误:', err.message);
  process.exit(1);
});

// 优雅关闭
process.on('SIGTERM', () => {
  console.log('\n📍 收到关闭信号，正在优雅关闭服务器...');
  httpsServer.close(() => {
    console.log('✅ 服务器已关闭');
    process.exit(0);
  });
});
