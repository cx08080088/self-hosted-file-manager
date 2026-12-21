# 自托管文件盘 — 替代网盘，整拖上传 + 安全加固

> 系列第 6 集配套仓库 · 一个人的全栈军火库。
> **完整源码开源**：Express 后端 + 46 个 EJS 视图 + 权限/角色体系 + 拖拽上传 + 路径遍历防护 + Docker/systemd 双部署，脱敏后原样放出。
> 系列配套仓库 · [EP1](https://github.com/cx08080088/local-ai-smart-router) · [EP2](https://github.com/cx08080088/local-llm-tuning) · [EP3](https://github.com/cx08080088/local-comfyui-pack) · [EP4](https://github.com/cx08080088/freechat-selfhosted) · [EP5](https://github.com/cx08080088/chili-fatloss-app)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-18+-green) ![Docker](https://img.shields.io/badge/deploy-Docker-blue)

## 为什么写这个

网盘的三个痛点：容量受限、隐私不可控、目录结构一上传就散。
自己搭一套文件盘，把三件事做对：

1. **文件夹整拖上传** —— 递归上传、完整保持目录结构，文件和文件夹混合拖也行
2. **路径遍历攻击防护** —— 解压/归档时防 `../` 逃逸与 zip-slip
3. **可运维** —— Docker 部署、systemd 守护、批量更新包体系

## 核心能力

| 能力 | 说明 |
|---|---|
| 文件夹整拖 | 拖拽文件夹到上传区，自动递归上传全部文件 |
| 混合拖拽 | 文件 + 文件夹同时拖，目录结构完整保留 |
| 双区域 | 上传模态框、文件列表区都支持拖拽 |
| 路径防护 | 路径遍历攻击防护，归档解压防逃逸 |
| 批量更新 | `update.bat` 一键打包更新包（ZIP） |
| 部署 | Docker Compose + 环境变量注入，卷持久化 uploads/certs/db |

## 文档

| [docs/DEMO_ACCOUNTS.md](docs/DEMO_ACCOUNTS.md) | 演示账号说明（3 个假用户，首次部署必改密） |
| [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) | 文件/目录/权限/归档 API 全清单 |
| [docs/PERMISSION_SYSTEM_GUIDE.md](docs/PERMISSION_SYSTEM_GUIDE.md) | 用户→角色→目录权限模型与实测 |
| [docs/SECURITY_FIXES.md](docs/SECURITY_FIXES.md) | 路径遍历、zip-slip、鉴权绕过修复实录 |
| [docs/HTTPS_DEVELOPMENT_GUIDE.md](docs/HTTPS_DEVELOPMENT_GUIDE.md) | 本地 HTTPS 证书与反向代理配置 |

## 快速开始

```bash
npm install
cp .env.example .env       # 填入 SESSION_SECRET / MONGODB_URI
npm start                  # 或 docker compose up --build -d
```

> 仓库结构：`app.js` 主入口 · `routes/`(12) · `controllers/`(3) · `services/`(11) ·
> `utils/`(14) · `views/`(46 EJS) · `public/`(63) · `config/`（用户/目录/角色配置）。
> `config/users.json` 是 3 个假用户样例（真实员工数据 139 条已全部剔除），首次部署务必改密。

## 隐私与脱敏

已做全量脱敏：真实员工姓名/手机号（139 条）、客户案例文档（aikefu 整包）、
真实域名、公网/内网 IP、本机路径、账号凭据一律不入库。示例 `YOUR.SERVER.IP` /
`/mnt/usb-archive` / `CHANGE_ME_*` 请替换为自己的值。

## 系列导航（10 仓）

| 集 | 主题 | 仓库 |
|---|---|---|
| EP1 | 老显卡给大模型当前台 | [local-ai-smart-router](https://github.com/cx08080088/local-ai-smart-router) |
| EP2 | 主力机调优实录（35→71 tok/s） | [local-llm-tuning](https://github.com/cx08080088/local-llm-tuning) |
| EP3 | ComfyUI 出图不炸显存（8G 卡） | [local-comfyui-pack](https://github.com/cx08080088/local-comfyui-pack) |
| EP4 | 自建聊天 APP | [freechat-selfhosted](https://github.com/cx08080088/freechat-selfhosted) |
| EP5 | 给老婆做的减脂 APP · 一套代码跑 5 端 | [chili-fatloss-app](https://github.com/cx08080088/chili-fatloss-app) |
| **EP6** | **自托管文件盘，替代网盘（本仓库）** | 本仓库 |
| EP7 | 律所数字化 · 线索到立案全流程 | [legal-assistant-stack](https://github.com/cx08080088/legal-assistant-stack) |
| EP8 | 闲鱼运营 · 自己当老板 | [xianyu-ops-lab](https://github.com/cx08080088/xianyu-ops-lab) |
| EP9 | 自己搭建私域直播平台 | [private-live-stack](https://github.com/cx08080088/private-live-stack) |
| EP10 | 灵貂网络 · 赋能企业（企业网络底座） | [lynferret-enterprise](https://github.com/cx08080088/lynferret-enterprise) |

## License

[MIT](LICENSE) — 技术分享，合规使用。
