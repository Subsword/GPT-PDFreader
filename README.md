# PDF阅读器

**V15.1 · 独立部署版**　[逐版改动和参考](CHANGELOG.md) · [GitHub Releases](https://github.com/Subsword/probability-chat-plugin/releases)

阅读时圈选原文，把问题发给当前 ChatGPT 对话。确认有用后再收藏，回顾时读取已保存的解答和原文位置。书架按大类管理多个 PDF，支持导入和继续阅读。支持双指缩放、左右滑动翻页、前后页预取和书名下拉切换。点击「删除大类」或「删除 PDF」才显示卡片右下角的删除入口，点「完成」即可收起。

## 安装到自己的 ChatGPT

下载 [PDFReader-v15.1.0-Sites.zip](https://github.com/Subsword/probability-chat-plugin/releases/download/v15.1.0/PDFReader-v15.1.0-Sites.zip)，解压后用自己的 Codex 打开，发送「按照 INSTALL.md 安装到我的 GPT」。需要创建 Sites 和托管插件的权限。详见[安装说明](INSTALL.md)。

部署包使用空书架和独立存储。开发者可执行 `node scripts/prepare-site.mjs ../pdf-reader-starter` 导出同样的干净工程，目标目录须尚不存在。以下命令仅用于开发仓库的合成演示与回归。

## 快速验证

建议 Node.js 24、npm、Python 3.9+ 和 Chrome。Node 的内置 SQLite 用于隔离测试，可能显示实验性特性提示。所有验证使用生成的样册和测试数据。

```bash
npm ci
npm test             # 自动构建合成资料，验证 MCP 和收藏读写
npm run test:reader  # 无头 Chrome 检查交互与回顾
npm run test:shelf   # 书架、切书、模拟上传和断点续传
npm run test:controls # 手势、预取、导航与删除恢复
npm run test:sync    # 版本同步工具的隔离测试
```

可选的 `npm run dev` 只向本机提供合成阅读和发问预览。模拟宿主仅接收本地消息，不调用 GPT，不提供生产写入能力。知识库写入和 PDF 上传通过隔离测试验证。浏览器回归不代表原生 ChatGPT 客户端验收。

## 源码结构

- `widget.js`、`widget.html`、`widget.css`、`bridge.js` 负责页面与宿主通信。
- `worker.mjs` 提供 MCP 工具与资源。部署时必须由受信任的宿主提供认证身份，禁止在公开主机直接信任外部请求头。
- `knowledge.mjs`、`source.js`、`format.mjs` 负责保存、定位及问答渲染。
- `db/schema.ts` 与 `drizzle/` 维护迁移，先迁移再提供请求。回退时保留已有记录和迁移历史。
- `library.mjs` 与 `pdf-import.js` 负责书架及 PDF 导入。模拟环境只使用合成样册和内存存储。

## 版本与资料边界

协作版采用独立合成构建，基础样册 18 页。私有构建命令 `npm run build:private` 需要授权的 `BOOK_ASSET_DIR` 和 HTTPS 来源 `SITE_URL`，仅处理一份指定样册，目录需提供 library.json、docs/1.json、docs/1.pdf 和渲染依赖。它不会连接或部署生产站点。完整私人书目生成流程不随库分发。

[最初知识库设计](docs/phase1.md)和 [V10 验证记录](docs/demo-validation.md) 为历史材料。后续版本以变更记录和对应测试为准。按[版本同步说明](docs/local-github-sync.md)维护独立协作历史。禁止提交实际课程、收藏、构建物、站点配置或令牌。

V11 起除五个核心文件外，还需独立审查知识库模块、数据库迁移、测试以及后续书架组件。五文件同步器不会自动处理这些文件。版本映射见 [source-snapshots.json](docs/source-snapshots.json)。回退以先前版本标签为参照，保留数据库、原件、收藏和迁移。
