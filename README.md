# 概率论随读｜Probability Reader

面向个人期末复习的 ChatGPT 对话内互动阅读器。在阅读 PDF 时圈选公式、文字或图示，让 GPT 在原生回答浮窗讲解，不切换外部网页。

> 当前仓库：V10 源码基线（独立、脱敏的 GitHub 归档）。既有线上插件不因创建 GitHub 仓库或 Release 而改变。个人学习知识库功能属于下一阶段计划，尚未实现。

## V10 已有功能

- 对话内阅读器：翻页、缩放、固定阅读与返回对话，按页加载预览。
- 圈选 PDF 区域，并将截图/问题交给当前 GPT 对话。
- 当前样本为《事件与条件概率》，共 18 页；右栏仍有旧骰子实验和问答界面。
- MCP 暴露三个读取/展示工具：`open_probability_reader`、`read_probability_page`、`interactive_probability_reader`。
- 原私人 Sites 托管环境负责认证，Worker 本身不提供独立登录；V10 没有持久知识库或跨对话收藏同步。

## 下一阶段

第一期在不破坏原生浮窗、固定阅读、选区和位置恢复的前提下，将右栏替换为个人知识库。目标是先阅读提问、听懂后才选择收藏，自动归类；之后可以搜索、追加、定位原文和跨对话、设备读取。详见 [第一期执行文档](docs/phase1.md)，验收项目 A01–A12 均须以实际测试作证。

## 源码结构

| 文件 | 用途 |
|---|---|
| `worker.mjs` | MCP 工具、界面资源与页面资源路由 |
| `bridge.js`, `widget.js` | 宿主通信、阅读交互、选区、提问 |
| `widget.html`, `widget.css` | 阅读器布局和样式 |
| `build.mjs` | 读取资料、构建单页界面与 Worker |
| `render_pages.py` | 从同一 PDF 渲染页面预览、提取文字坐标 |
| `verify.mjs` | Worker 协议和页面交互测试 |
| `package.json`, `requirements.txt` | npm 脚本、Python 运行依赖 |
| `AGENTS.md` | 开发协作约定 |

## 环境与现有构建的依赖

V10 本来就在一个多项目工作区内工作。为保留基线行为，当前源归档**并非下载即用的完整部署包**。它不带原 PDF、生成页面、文档文本、网站实际配置或任何私人收藏。

现有构建前置条件（相对本仓库）：

- Node.js，本机原环境为 v24.14.0；Python 原环境 3.9.12。
- esbuild 0.27.7，当前构建从 `../probability-chat-demo/node_modules/esbuild/lib/main.js` 导入。
- Playwright Core 1.66.1，当前验证脚本从 `../probability-tools/node_modules/playwright-core` 导入；本机可运行的 Chrome 浏览器。
- Python 依赖为 PyMuPDF 1.26.5、Pillow 11.3.0（见 `requirements.txt`）。
- 相邻私有资料目录 `../probability-notes/dist/client/` 须由维护者在受控环境中提供 `library.json`、`docs/1.json`、`docs/1.pdf`。V10 目前选取 ID 为 1 的文档，多处限制为 18 页。不可随意替换为真实课程资料进行共享测试。
- 构建会生成 `dist/client/`、`dist/server/` 中的文件；V10 脚本假定两个目录已存在。
- 唯一配置变量 `SITE_URL` 需要由维护者在本地设置为其合法的 HTTPS 私人站点根地址，已移除写死的真实端点。

已准备好上述环境时，在仓库根目录执行：

```powershell
python -m pip install -r requirements.txt
New-Item -ItemType Directory -Force dist/client, dist/server | Out-Null
$env:SITE_URL = 'https://your-private-site.example'
npm run build
npm test
```

使用维护者授权的真实私人地址替换示例。当前 `npm install` **不会**自动下载上述相邻项目依赖；若构建依赖和资料未准备好，不要把语法检查或脚本启动当成构建通过。后续可重构为独立依赖和虚构测试夹具。

无需私人资料的语法检查：

```powershell
'bridge.js','build.mjs','verify.mjs','widget.js','worker.mjs' | ForEach-Object { node --check $_; if ($LASTEXITCODE -ne 0) { throw "Syntax check failed" } }
python -c "import ast,pathlib; ast.parse(pathlib.Path('render_pages.py').read_text(encoding='utf-8'))"
```

## 隐私和发版

- 本仓库必须保持私有。不是授权许可或公开分发版本。
- 不得提交 PDF、真实页面截图/JSON、生成的 dist、数据库、历史聊天、个人数据、凭据、私人站点地址、绑定标识。不要把原工作区的 `.git`、原版本的部署包或托管配置导入此仓库。
- 使用独立分支、提交、PR、审阅及 tag 管理版本。记录实际改动、验收结果与失败项。
- **GitHub Release 不是线上部署。** 只有明确授权并通过验证后，才在原私人 Sites 项目进行更新；必须确保仍仅本人访问。Worker 依赖原托管层的认证，不能直接部署到开放主机或 GitHub Pages。
- 版本更新前保留回退版本；未来数据库迁移应兼容旧数据，回退代码不能以清空数据库为代价。

V10 归档详情与测试边界见 [发版记录](docs/release-v10.md)；下一步以 [第一期执行文档](docs/phase1.md) 为准。