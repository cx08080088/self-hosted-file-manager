# 文件管理系统 v7 —— Linux / Docker 运行时
#
# 说明：69 服务器无法访问 npm registry（registry.npmmirror.com DNS 不可达），
# 因此依赖随构建上下文一并复制（node_modules 已在宿主机安装并验证可用），
# 镜像内不执行 npm ci，构建过程完全离线。
# 凭据类文件（.env / config / certs / logs / uploads）由 .dockerignore 排除，
# 运行时通过 Compose 的 bind mount 或环境变量注入，不进入镜像层。
FROM node:22-alpine

WORKDIR /usr/src/app

ENV TZ=Asia/Shanghai \
    LANG=C.UTF-8 \
    PORT=3001

# 依赖与应用代码（离线构建，不联网）
COPY package.json package-lock.json ./
COPY node_modules ./node_modules
COPY . .

# 运行时可写目录（Compose 会用宿主机目录覆盖挂载）
RUN mkdir -p logs uploads temp config certs note \
 && chown -R 1000:1000 logs uploads temp config certs note

# 与宿主机 mirror 用户 (uid/gid 1000) 对齐，保证能读写 NTFS USB 资料盘
USER 1000:1000

EXPOSE 3001

# start-linux.sh 会校验资料盘已挂载且可写；容器内由 sh 解释（alpine 无 bash）
CMD ["sh", "start-linux.sh"]
