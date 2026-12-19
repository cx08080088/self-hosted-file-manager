# 自托管文件盘 — 替代网盘，整拖上传 + 安全加固

> 系列第 6 集配套仓库 · 一个人的全栈军火库。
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

> 待补充：部署 SOP、安全清单、update.bat 打包体系说明（源项目文档整理中）。

## 快速开始

```bash
# 参见 docs/ 下的部署/架构文档（整理中）
# 本仓库为技术配套包，聚焦架构思路与配置清单，不放完整业务源码。
```

## 隐私与脱敏

已做全量脱敏：真实域名、公网 IP、本机路径、账号凭据一律不入库。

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
