# ChatGPT PDF阅读器（ChatGPT PDF Reader） · V16

在 ChatGPT 里读 PDF、圈选提问，把值得复习的解释保存到知识库。V16 把散落在不同书里的收藏放进一个可搜索的目录，并保留回到原文的路。

[下载 V16](https://github.com/Subsword/probability-chat-plugin/releases/tag/v16.0.0) · [安装说明](INSTALL.md) · [本版协作与验收报告](docs/release-v16.md) · [历史版本](CHANGELOG.md)

## V16：收藏多了，怎么找到当时那一页？

1. 在书架点「全局知识库」，可按分类浏览，或输入当时的问题、答案中的词、标签或公式原文。搜索针对**已收藏的问答**，不是 PDF 全文搜索，也不是语义搜索。
2. 点结果先看已存答案，再点「查看原文」。命中的是追问，就定位到那一轮对应的页面和选区；换书也可以。点「返回刚才位置」恢复原书的页码、缩放与滚动位置。原书在回收站或版次不符时会提示，不会跳到另一份相似 PDF。
3. 在目录中创建、重命名、移动或锁定分类；在收藏的「管理 → 分类」分配一个主分类与关联分类。同一条收藏可从多个分类找到，不复制问答，也不移动 PDF。阅读时能将范围收窄到本页、本书或本学科。

### 开始使用

- **已安装**：在 ChatGPT 新对话中选 `@PDF阅读器`，发送「打开书架」。继续用原书架，不用重新导入。旧卡片可能仍显示旧界面。
- **首次安装**：下载本版 Release 中的 `PDFReader-v16.0.0-Sites.zip`，按 [INSTALL.md](INSTALL.md) 安装到**自己的私人 Sites 实例**。新书架没有预置资料；使用需要相应的 Sites/MCP 权限。
- **阅读与记录**：打开自己的 PDF；圈选后向 GPT 提问，需要留存时再明确收藏。右下角笔尖可直接手写，保存后从「••• → 打开笔记 PDF」查看单独副本，不覆盖原件。

## 开发和验收

需有本私人仓库的访问权限。使用 Node.js 24 与 npm；做 PDF 逐页比对另需 Python 和 requirements.txt，浏览器回归需 Chrome/Chromium。从对应标签开工作分支：

```bash
git clone --branch v16.0.0 https://github.com/Subsword/probability-chat-plugin.git
cd probability-chat-plugin
git switch -c feature/my-change
npm ci
npm test
npm run dev
```

`npm test` 使用合成资料；`npm run dev` 打开本地模拟宿主，不调用真实 ChatGPT。领域测试与未测项见协作报告。需要生成空实例包时，从干净检出执行 `python scripts/package-site.py`，在 `outputs/` 取 ZIP。**GitHub Release 不是 Sites 部署**，不会升级任何已经安装的插件。

| 要改哪里 | 先看哪些文件 |
| --- | --- |
| 目录、查找与回到原文 | `directory.{js,html,css,mjs}`、`knowledge.mjs`、`widget.js` |
| 原页手写与 PDF 副本 | `ink.js`、`ink-sync.js`、`ink-store.mjs`、`ink-pdf.mjs` |
| 宿主、存储及数据迁移 | `bridge.js`、`worker.mjs`、`db/schema.ts`、`drizzle/` |

协作从 [AGENTS.md](AGENTS.md) 和 [安全同步说明](docs/local-github-sync.md) 开始。仓库和安装包不含生产教材、页图、收藏、笔迹、聊天、凭据或站点绑定；测试只用合成样本。
