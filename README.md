# ChatGPT PDF 阅读器 · V19.2.0

在 ChatGPT 里阅读自己的 PDF：圈选提问，听懂后再收藏。复习时可以搜到具体问答轮次、跳回原页，也可以回顾手写笔记。GitHub 只提供源码和空书架安装包，没有预置教材或笔记。

[下载 V19.2.0](https://github.com/Subsword/probability-chat-plugin/releases/tag/v19.2.0) · [安装与升级](INSTALL.md) · [本版协作与验收报告](docs/release-v19.2.0.md) · [全部版本](CHANGELOG.md)

## V19.2.0：从一批收藏里找到某轮问答，整理后还能撤销

1. **找回原文**：可以按问题、某轮追问、公式原文或页码查找；从命中结果定位原文。全局回顾里的相关收藏可以打开、逐层返回或隐藏。

2. **整理笔记**：按学科保存整理要求，创建任务时固定本次规则。建议可以带原文定位和问答轮次；没有足够分类依据时保留原分类。锁定项、已拒绝的建议与疑似重复项不会被当成可以随意重写或删除的内容。

3. **批量管理**：同级目录可排序；跨页选择收藏后可以批量编辑、撤销或导出 Markdown。导出的是选中内容，不是整库备份。最近、置顶和稳定排序方便下次接着读。

## 开始使用

- **已有私人实例**：按 [INSTALL.md](INSTALL.md) 的升级说明更新原实例，保留原来的书架和存储。GitHub 发版不会自动升级已安装的插件。
- **首次安装**：在本版 Release 下载 `PDFReader-v19.2.0-Sites.zip`，安装到自己的私人 Sites 实例，需要相应权限。安装并连接后，在 ChatGPT 新对话中用 `@PDF阅读器` 打开书架，自行添加有权使用的 PDF。
- **回顾和整理**：打开「我的书架 → 全局知识库」查找已保存的内容。检索不会读取未收藏的聊天；从原文回到笔记不会重新生成回答。手写笔记 PDF 是单独副本，不覆盖原件。

## 给协作者：如何在本地运行

需要仓库访问权限、Node.js 24 和 npm。浏览器回归另需 Chrome/Chromium；做 PDF 逐页比对另需 Python 及 requirements.txt 中的依赖。

```bash
git clone --branch v19.2.0 https://github.com/Subsword/probability-chat-plugin.git
cd probability-chat-plugin
git switch -c feature/my-change
npm ci
npm test
npm run dev
```

本地 Demo 使用合成资料和模拟宿主，不等于真实 ChatGPT 客户端。按 [本版报告](docs/release-v19.2.0.md) 区分源码核对、自动化和仍需真机检验的项目。生成干净空实例包用 `python scripts/package-site.py`，取 `outputs/` 内的 ZIP。

| 要改哪里 | 先看哪里 |
| --- | --- |
| 目录、搜索、批量编辑 | directory.js、lookup.js、batch.js、directory.mjs |
| 整理草稿、批准与撤销 | organize.html、organize.js、organize.mjs |
| 圈选、手写、回到原页 | widget.js、ink.js、ink-sync.js、ink-pdf.mjs |
| 宿主消息与存储 | bridge.js、worker.mjs、db/schema.ts、drizzle/ |

先读 [AGENTS.md](AGENTS.md) 和 [安全同步说明](docs/local-github-sync.md)。不要从私人生产目录整体复制，也不要把真实 PDF、页图、对话、收藏、笔迹、密钥或站点绑定提交到仓库。
