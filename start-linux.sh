#!/usr/bin/env bash
# 文件管理系统 —— Linux / 容器启动入口
#
# 用法：
#   ./start-linux.sh                 # 前台启动（默认端口 3001）
#   PORT=8080 ./start-linux.sh       # 指定端口
#   FILE_MANAGER_ROOT=/mnt/other ./start-linux.sh
#   DOTENV_LOAD=0 ./start-linux.sh  # 不加载 .env，完全使用已注入的环境变量（Docker 用）
#
# 前置条件：USB 资料盘已挂载到 FILE_MANAGER_ROOT（默认 /mnt/usb-archive），
# 且当前用户对该目录有读写权限。挂载配置见 /etc/fstab。
set -eu

cd "$(dirname "$0")"

# systemd 部署读取项目根的 .env；容器内环境变量已由 Compose 注入，
# 必须避免 .env 覆盖容器内的数据库地址与凭据。
if [ "${DOTENV_LOAD:-1}" = "1" ] && [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

export FILE_MANAGER_ROOT="${FILE_MANAGER_ROOT:-/mnt/usb-archive}"
export PORT="${PORT:-3001}"

if [ ! -d "$FILE_MANAGER_ROOT" ]; then
  echo "[ERROR] 资料盘未挂载: $FILE_MANAGER_ROOT" >&2
  echo "        请先执行: sudo mount -a  或检查 /etc/fstab" >&2
  exit 1
fi

if [ ! -w "$FILE_MANAGER_ROOT" ]; then
  echo "[ERROR] 资料盘不可写: $FILE_MANAGER_ROOT" >&2
  exit 1
fi

# 挂载时序保护：fstab 使用 nofail，开机时容器可能先于 USB 挂载启动，
# 此时 /mnt/usb-archive 只是宿主机上的一个空目录，bind mount 后同样可写。
# 识别为空则退出，由容器的 restart 策略在挂载完成后自动重试。
if [ -z "$(ls -A "$FILE_MANAGER_ROOT" 2>/dev/null | head -1)" ]; then
  echo "[ERROR] 资料盘挂载点为空，USB 硬盘可能尚未挂载: $FILE_MANAGER_ROOT" >&2
  echo "        请检查: findmnt /mnt/usb-archive; sudo mount -a" >&2
  exit 1
fi

if [ -z "${SESSION_SECRET:-}" ]; then
  echo "[WARN] SESSION_SECRET 未设置，将使用代码内置默认值（不建议用于生产）" >&2
fi

mkdir -p logs uploads temp
echo "[INFO] 资料根目录: $FILE_MANAGER_ROOT"
echo "[INFO] 监听端口: $PORT"
exec node app.js
