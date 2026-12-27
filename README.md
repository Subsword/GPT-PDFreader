# ChatGPT PDF阅读器（ChatGPT PDF Reader） · V17.0.1

在 ChatGPT 里读 PDF、收藏解释并定位原文。V17 新增智能整理：让当前对话先对收藏提出建议，由你选择采用哪些。

[下载 V17.0.1](https://github.com/Subsword/probability-chat-plugin/releases/tag/v17.0.1) · [安装说明](INSTALL.md) · [本版协作与验收报告](docs/release-v17.md) · [历史版本](CHANGELOG.md)

## V17.0.1：整理几十条收藏，不必一次改完

1. 从「我的书架 → 全局知识库 → 智能整理」开始。选新增及修改过的收藏、全部、学科或目录，先看预计条数。选择想整理的字段，再点「开始整理」；**这一步会把请求发给当前 ChatGPT 对话**，不是本地静默整理。
2. 回到任务点「刷新进度」看草稿。收藏多时分批处理；中断后打开原任务点「继续整理」，不必新建。逐条核对标题、标签、分类或疑似重复项；不确定项默认不勾选。
3. 决定不用就点「取消任务」；草稿不改原收藏。要采用则浏览完全部草稿，点「应用勾选项」。应用后可在历史任务撤销；有后续编辑的条目会报告冲突，不强行覆盖。**查重只提示，不删问答；分类合并不删除原目录。**
4. 本版修正了两个容易误导人的显示：取消后的明细不再写成待确认；目标分类与现有分类相同时，不再显示为分类变更。

**V16 功能仍在**：在全局知识库搜标题、标签、问题、回答或公式原文；从命中的追问跳到对应书和页，再返回此前的位置。读 [V16 协作报告](docs/release-v16.md) 了解分类、锁定和范围。

### 开始使用

- **已安装**：在 ChatGPT 新对话中选 `@PDF阅读器`，发送「打开书架」。继续用原书架，不用重新导入。旧卡片可能仍显示旧界面。
- **首次安装**：下载本版 Release 中的 `PDFReader-v17.0.1-Sites.zip`，按 [INSTALL.md](INSTALL.md) 安装到**自己的私人 Sites 实例**。新书架没有预置资料；使用需要相应的 Sites/MCP 权限。
- **阅读与记录**：打开自己的 PDF；圈选后向 GPT 提问，需要留存时再明确收藏。右下角笔尖可直接手写，保存后从「••• → 打开笔记 PDF」查看单独副本，不覆盖原件。

## 开发和验收

需有本私人仓库的访问权限。使用 Node.js 24 与 npm；做 PDF 逐页比对另需 Python 和 requirements.txt，浏览器回归需 Chrome/Chromium。从对应标签开工作分支：

```bash
git clone --branch v17.0.1 https://github.com/Subsword/probability-chat-plugin.git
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
| 整理草稿、应用与撤销 | `organize.html`、`organize.js`、`organize.mjs`、`tests/organize.mjs` |
| 原页手写与 PDF 副本 | `ink.js`、`ink-sync.js`、`ink-store.mjs`、`ink-pdf.mjs` |
| 宿主、存储及数据迁移 | `bridge.js`、`worker.mjs`、`db/schema.ts`、`drizzle/` |

协作从 [AGENTS.md](AGENTS.md) 和 [安全同步说明](docs/local-github-sync.md) 开始。仓库和安装包不含生产教材、页图、收藏、笔迹、聊天、凭据或站点绑定；测试只用合成样本。
