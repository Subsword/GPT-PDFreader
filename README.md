# ChatGPT PDF阅读器（ChatGPT PDF Reader）

面向期末复习的 ChatGPT 对话内 PDF 阅读器。阅读时圈选原文、公式或图示，在 GPT 原生回答浮窗查看解释，收起后继续读。

> 私人协作仓库。V10 是现有线上阅读器；本次独立 Demo 和同步工具仅用于开发协作，不代表知识库一期已交付，也不自动更新线上插件。

## 快速开始：独立 Demo

在任何获得该私库访问授权的电脑或云端，使用 Node.js 22.12+：

```bash
git clone https://github.com/Subsword/probability-chat-plugin.git
cd probability-chat-plugin
npm ci
npm run dev
```

打开命令输出的回环地址（默认 http://127.0.0.1:4173/）。Demo 构建自动生成 18 页原创模拟 PDF、逐页预览图、文字与圈选坐标；不需要真实学习资料、OpenAI API、相邻项目或生产账号。浏览器模拟宿主加载实际 V10 前端与 Worker，支持阅读、翻页、缩放和模拟发问，**不会调用真实 GPT**。真实 ChatGPT 客户端的固定阅读、原生回答浮窗和跨设备行为仍需真机验收。

```bash
npm run build:demo    # 生成合成演示到 dist/
npm run start:demo    # 启动已有演示
npm test              # 合成页面与 MCP 协议检查
npm run test:reader   # 浏览器阅读器回归
npm run test:browser  # 模拟宿主交互测试
npm run test:sync     # Python 安全同步测试
```

浏览器回归须有受支持的 Chrome 或 Chromium；依赖和配置详见测试脚本。测试中未执行的项目要单列为未验证。已实测范围见 [独立 Demo 验证记录](docs/demo-validation.md)。

## 原私人版本与下一阶段

V10 支持 18 页 PDF、翻页、缩放、固定阅读、圈选提问及回归原阅读位置；保留三个 MCP 工具：`open_probability_reader`、`read_probability_page`、`interactive_probability_reader`。个人知识库一期尚未实现，详情见 [第一期执行文档](docs/phase1.md)，验收项 A01–A12 按实际证据逐项确认。

| 文件 | 用途 |
|---|---|
| `worker.mjs` | MCP 工具、资源协议与路由 |
| `bridge.js`, `widget.js`, `widget.html`, `widget.css` | 真实插件核心前端与宿主通信 |
| `build.mjs`, `scripts/generate-demo-assets.mjs` | 独立构建与原创模拟资料生成 |
| `demo/` | 本地模拟宿主及回环 HTTP 服务 |
| `verify.mjs`, `tests/` | MCP、浏览器和同步测试 |
| `render_pages.py`, `requirements.txt` | 私有构建时的页面渲染 |
| `AGENTS.md`, `docs/` | 协作、开发验收、同步和发版规范 |

## 私人正式构建（不自动部署）

开发 Demo 不使用生产资料。只有经授权的发布维护者可以使用真实资料和原私人站点配置。原始 V10 生产目录保留、不迁移 Git 历史。

在受控环境中（Windows PowerShell 示例）：

```powershell
python -m pip install -r requirements.txt
$env:BOOK_ASSET_DIR = '授权的本地书目目录'
$env:SITE_URL = 'https://your-private-site.example'
npm run build:private
```

指定的资料目录须包含 library.json、docs/1.json、docs/1.pdf，V10 只支持书目 ID 1（18 页）。输出到被忽略的 dist-private/；该命令不会部署 Sites。维护者须核对原项目的 hosting 配置、原账号授权、MCP 与访问权限，保持仅本人访问，按 Sites 正式发布流程重新构建并验收。不得把 Worker 部署到公开主机或 GitHub Pages。

## 本地协作与版本同步

- GitHub 为共享开发主线；在授权环境中从 main 创建独立分支／worktree，每项任务一个 PR，测试后由维护者合并。
- 原生产目录的 Git 历史含真实 PDF 和构建文件，绝不能将其直接推到 GitHub。使用 [安全多版本同步](docs/local-github-sync.md)，预演、核对来源与冲突后只导出明确授权的源码版本；本地批量收集版本标签，再按需推送和创建 Release。
- GitHub Release 只标记经过验收的源码，**不等于重新部署插件**。不要把真实课程资料、派生页面、聊天、收藏、数据库、部署配置、凭据或生成目录提交到仓库。
- 原 V10 源码基线的记录见 [v10.0.0-baseline](docs/release-v10.md)。GitHub 与 Sites 版本需单独记录，后续数据库迁移和回退不得清空用户收藏。

