部署说明 - Docker (示例)

1. 生成并注入环境变量

   - 在生产环境中请设置环境变量 `SESSION_SECRET`、`MONGODB_URI`、`REDIS_URL` 等。

2. 构建与启动

   - 构建镜像并启动服务（在项目根目录）：
     docker compose up --build -d

3. HTTPS

   - 若要启用 HTTPS，请挂载 `certs/` 目录并确保证书文件 `server.crt` 和 `server.key` 可用。

4. 持久化

   - `uploads/`、`certs/`、以及 mongo/redis 数据目录在 compose 中都配置为卷（volumes）。

5. 日志与监控

   - 建议在生产环境中使用外部日志收集（Filebeat/Fluentd）或使用 `winston` 将日志写入文件，然后采集。

6. 注意事项

   - 在升级依赖（如 `tar`）前，务必在测试环境对归档/解压功能做回归测试。
