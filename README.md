# ChatGPT PDF 阅读器 · V19.6.0

在 ChatGPT 里阅读自己的 PDF：圈选提问，听懂后再收藏。复习时可以搜到具体问答轮次、跳回原页，也可以回顾手写笔记。GitHub 只提供源码和空书架安装包，没有预置教材或笔记。

[下载 V19.6.0](https://github.com/Subsword/probability-chat-plugin/releases/tag/v19.6.0) · [安装与升级](INSTALL.md) · [本版协作与验收报告](docs/release-v19.6.0.md) · [全部版本](CHANGELOG.md)

## V19.6.0：弱网时少重发，换设备后能发现收藏有更新

1. **回到刚才的位置**：收藏列表快取和稳定排序减少重载跳动；跨书定位后保留先前的阅读位置。

2. **回顾与整理**：检索可显示数学摘要，长回答分段更易读；整理建议聚焦真正的疑点，任务进度和完成提示更清楚。

3. **弱网和多设备**：增加请求防重和版本核对。若界面提示送达未确认，先核对当前对话再决定是否继续，不要重复点发送。旧卡片仍保留兼容路径。

## 开始使用

- **已有私人实例**：按 [INSTALL.md](INSTALL.md) 的升级说明更新原实例，保留原来的书架和存储。GitHub 发版不会自动升级已安装的插件。
- **首次安装**：在本版 Release 下载 `PDFReader-v19.6.0-Sites.zip`，安装到自己的私人 Sites 实例，需要相应权限。安装并连接后，在 ChatGPT 新对话中用 `@PDF阅读器` 打开书架，自行添加有权使用的 PDF。
- **回顾和整理**：打开「我的书架 → 全局知识库」查找已保存的内容。检索不会读取未收藏的聊天；从原文回到笔记不会重新生成回答。手写笔记 PDF 是单独副本，不覆盖原件。

## 给协作者：如何在本地运行

需要仓库访问权限、Node.js 24 和 npm。浏览器回归另需 Chrome/Chromium；做 PDF 逐页比对另需 Python 及 requirements.txt 中的依赖。

```bash
git clone --branch v19.6.0 https://github.com/Subsword/probability-chat-plugin.git
cd probability-chat-plugin
git switch -c feature/my-change
npm ci
npm test
npm run dev
```

本地 Demo 使用合成资料和模拟宿主，不等于真实 ChatGPT 客户端。按 [本版报告](docs/release-v19.6.0.md) 区分源码核对、自动化和仍需真机检验的项目。生成干净空实例包用 `python scripts/package-site.py`，取 `outputs/` 内的 ZIP。

| 要改哪里 | 先看哪里 |
| --- | --- |
| 目录、搜索、批量编辑 | directory.js、lookup.js、batch.js、directory.mjs |
| 整理草稿、批准与撤销 | organize.html、organize.js、organize.mjs |
| 圈选、手写、回到原页 | widget.js、ink.js、ink-sync.js、ink-pdf.mjs |
| 宿主消息与存储 | bridge.js、worker.mjs、db/schema.ts、drizzle/ |

先读 [AGENTS.md](AGENTS.md) 和 [安全同步说明](docs/local-github-sync.md)。不要从私人生产目录整体复制，也不要把真实 PDF、页图、对话、收藏、笔迹、密钥或站点绑定提交到仓库。
