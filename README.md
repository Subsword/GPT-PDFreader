# ChatGPT PDF Reader

在 ChatGPT 对话中阅读 PDF、圈选提问、手写批注，并将值得保留的解答整理为可检索、可回到原文的知识库。

[安装指南](INSTALL.md) · [使用方法](#使用方法) · [架构与数据流](#架构与数据流) · [更新记录](CHANGELOG.md) · [v2.2.0 协作与验收](docs/release-2.2.0.md) · [MIT 许可证](LICENSE)

## 宣传片画面

**GPT-PDFreader 开源宣传片 · 2 分 30 秒**

https://github.com/user-attachments/assets/206bc057-8454-4c97-a139-c5ce8f0ed462

![GPT-PDFreader v2.0.0：下一道题，直接圈起来问。](docs/media/promo/trailer-cover.webp)

以下 21 张功能截图直接截自 v2.0.0 宣传片（2 分 30 秒），按使用流程分组；当前版变化见下方 v2.2.0 说明。点开相应功能组查看完整画面。

<details>
<summary><strong>书架、阅读与批注（6 张）</strong></summary>

**00:13 · 新建书架分类**

![新建书架分类](docs/media/promo/course-bookshelf.webp)

**00:18 · 导入 PDF**

![导入 PDF](docs/media/promo/import-pdf.webp)

**00:25 · 三端共享书架**

![三端共享书架](docs/media/promo/sync-bookshelf.webp)

**00:35 · 手写批注**

![手写批注](docs/media/promo/handwritten-notes.webp)

**00:39 · 原件与笔记副本**

![原件与笔记副本](docs/media/promo/notes-copy.webp)

**00:41 · 原版 PDF 阅读**

![原版 PDF 阅读](docs/media/promo/pdf-reading.webp)

</details>

<details>
<summary><strong>圈选提问与连续追问（4 张）</strong></summary>

**00:45 · 圈划原文选区**

![圈划原文选区](docs/media/promo/circle-selection.webp)

**00:49 · 发送带选区和页码的问题**

![发送带选区和页码的问题](docs/media/promo/selection-question.webp)

**00:53 · 上滑查看原生回答**

![上滑查看原生回答](docs/media/promo/swipe-answer.webp)

**00:56 · 在当前对话追问**

![在当前对话追问](docs/media/promo/follow-up-question.webp)

</details>

<details>
<summary><strong>知识库与分类复习（5 张）</strong></summary>

**01:05 · 按需收藏问答**

![按需收藏问答](docs/media/promo/knowledge-collection.webp)

**01:15 · 定位原文**

![定位原文](docs/media/promo/source-location.webp)

**01:24 · 公式搜索**

![公式搜索](docs/media/promo/formula-search.webp)

**01:31 · 多级分类复习**

![多级分类复习](docs/media/promo/category-review.webp)

**01:33 · 回顾已存原文、公式与解答**

![回顾已存原文、公式与解答](docs/media/promo/saved-knowledge.webp)

</details>

<details>
<summary><strong>智能整理与导出（4 张）</strong></summary>

**01:43 · 填写整理要求**

![填写整理要求](docs/media/promo/organization-instructions.webp)

**01:45 · 预览并选择建议**

![预览并选择建议](docs/media/promo/organization-preview.webp)

**01:53 · 可选自动应用整理建议**

![可选自动应用整理建议](docs/media/promo/auto-approval.webp)

**02:05 · 导出 Markdown**

![导出 Markdown](docs/media/promo/markdown-export.webp)

</details>

<details>
<summary><strong>数据存储与安装（2 张）</strong></summary>

**02:12 · 架构与数据存储示意**

![架构与数据存储示意](docs/media/promo/data-storage.webp)

**02:17 · 用 Codex 按 GitHub 安装说明部署**

![用 Codex 按 GitHub 安装说明部署](docs/media/promo/install-codex.webp)

</details>

每个部署实例从空书架开始，使用部署账号自己的 ChatGPT Sites 存储。阅读器通过 MCP（Model Context Protocol）与 ChatGPT 交互，无需单独配置模型 API 密钥。提问、收藏和智能整理使用当前对话，受账号权限、对话额度和站点资源限制。

## v2.2.0 · 手写笔、草稿区与最近阅读

| 场景 | 怎么用 |
| --- | --- |
| 握笔做批注，手掌会碰到屏幕 | 支持的笔尖信号会自动切到仅笔书写；手指仍可滚动、滑动翻页和双指缩放。书架「设置」能调整这些手势；批注悬浮球可拖动或复位。 |
| 问到一半，想在纸上推两步 | 点「草稿区」打开米黄色纸面，换颜色、擦除或撤销都不影响提问框。再次点击会清空草稿；正式笔记请写在 PDF 批注层。 |
| 新对话想从上次位置接着看 | 在同一账号、同一实例的书架查看「继续阅读」。每科保留最近一份资料和位置，最多四科。资料被替换或移走后会过滤失效进度。 |

[下载空书架安装包](https://github.com/Subsword/GPT-PDFreader/releases/download/v2.2.0/PDFReader-v2.2.0-Sites.zip) · [版本说明](docs/release-notes-v2.2.0.md) · [协作与验收范围](docs/release-2.2.0.md)

## v2.1.1 · PDF 后台管理修复与书架同步

- 修复 Codex 后台导入、删除和替换 PDF 时发生的错误。已连接实例可直接更新书架，不用改源码或重新部署。删除可在回收站恢复；替换先核验新版，旧批注不会自动迁移。
- 同一学科内，指引和复习清单排在前面，随后按模块号的数值排序（模块 2 在模块 10 前），未编号资料排在其后。
- 网页书架改用独立同步接口。Codex 更新资料后，在网页刷新即可看到；它不是后台推送。
- 第一次仍须安装并配置 D1、R2 和可信身份入口。空书架先在网页创建大类，再导入该类资料。[后台维护步骤与边界](INSTALL.md#用-codex-维护资料) · [本版变更和验证](docs/release-2.1.1.md)

## v2.1.0 新变化

- **手机阅读工具栏**：手机使用紧凑单行工具栏，保留圈选、知识库和固定阅读。独立翻页、页码选择与缩放按钮收起，滑动翻页和双指缩放保留，全屏右侧留出宿主关闭按钮空间；平板和桌面不会仅因对话栏较窄而切换成手机版。
- **按需收藏追问**：点「存为知识点」只存本轮；点「含追问收藏」可将同一话题下已回答的相关追问一并收藏。已收藏的条目点「补存追问」，按顺序追加新轮次，保留公式、Markdown 与原文定位，不覆盖原答。须有可见且已完成的对话，工具回执确认后才算收藏；有歧义或超过 8 条附加轮次时先确认。

## 使用 Codex 安装

需要可使用 ChatGPT Sites、可创建托管 MCP 插件的账号，以及已启用 Sites 的 Codex 环境。工作区策略可能限制这些功能，参见 [OpenAI 托管说明](https://help.openai.com/en/articles/20001547-hosting-a-plugin-with-chatgpt-sites)。

在 Codex 中打开一个空工作目录，发送以下指令。

> 请从 https://github.com/Subsword/GPT-PDFreader 获取 main 分支，阅读 INSTALL.md，使用 Sites 在我的账号下新建并发布仅本人可访问的「PDF阅读器」MCP 插件，只部署导出的空书架项目，不覆盖现有站点或上传其他文件，完成后核对访问权限、数据库迁移和空书架，并提供安装入口。

按 ChatGPT 提示完成安装和连接，在新对话输入 `@PDF阅读器 打开书架`。首次安装应显示空书架。Codex 可以准备和部署项目，账号授权和安装确认需由用户完成。

- **指定版本安装**　从 [Releases](https://github.com/Subsword/GPT-PDFreader/releases) 下载名称以 `-Sites.zip` 结尾的附件，解压后在 Codex 中打开该目录，按包内的 `INSTALL.md` 操作。
- **升级现有实例**　使用[升级流程](INSTALL.md#升级现有实例)，保留原站点和存储绑定。更新 GitHub 源码不会自动更新已安装的插件。

## 使用方法

### 1. 导入并阅读 PDF

在「我的书架」选择「添加大类」，进入分类后选择「添加 PDF」。单份文件最大 **24 MiB、300 页**，使用未加密的 PDF。导入时保持阅读器打开，等待页面处理完毕。文档和分类可移入书架回收站并恢复。

打开文档后可输入页码跳转、滑动翻页、双指缩放，或使用工具栏在 60% 至 260% 之间调整比例。点击书名可切换同类文档。「固定阅读」向 ChatGPT 请求合适的显示模式，具体布局取决于客户端。

### 2. 圈选提问

选择「圈选提问」，框选一段文字、一个公式或图表。核对选区缩略图，在自动聚焦的输入框中填写问题，例如「这里为什么能交换积分次序？请逐一说明所需条件」。

| 操作 | 快捷键 |
| --- | --- |
| 发送问题 | Enter 或 Ctrl+Enter |
| 插入换行 | Shift+Enter |
| 输入法选字 | 确认候选词时不触发发送 |

提问会将选区和问题发送至当前 ChatGPT 对话。翻页、缩放和查看已保存解答不会自动请求模型。扫描件可能缺少可提取文字，发送前应检查图像范围。

### 3. 收藏、检索和回到原文

- **保存**　在知识库的最近提问中选择「存为知识点」。需要保留推导过程时，可继续追加相关追问。收藏由 ChatGPT 根据可见上下文整理，内容可能与原回复逐字有别。
- **查找**　阅读时可按本页、本书或本学科筛选。跨书检索从书架进入「全局知识库」，按标题、标签、问题、回答、公式或页码查找，选择命中轮次查看原文。
- **回顾**　在知识点中查看已保存的问答、公式和来源。切换至原文核对页码或选区后，可返回原阅读位置。
- **管理**　支持多级目录、主分类与关联分类、置顶、锁定、编辑、回收站、跨页多选、批量调整和 Markdown 导出。

### 4. 智能整理

在全局知识库打开「智能整理」，选择学科、目录或增量范围，确认数量后启动任务。可以分别配置全局要求、学科要求和本次要求。例如，为数学类资料设置「列出公式成立的条件，区分充分条件与必要条件，缺少依据的内容标记待核对」。

默认先预览和勾选建议。开启「自动批准」后，新任务的所有批次完成时会尝试应用全部可写建议，**包括标记为需核对的建议**。锁定项和版本冲突会限制写入。整理保留原始问答，支持撤销，撤销时跳过已另行修改的记录。自动批准不会代替 ChatGPT 的工具授权。

### 5. 手写批注与导出

拖动右下角笔尖按钮可调整位置。点击展开工具栏，再次点击当前画笔可设置颜色、粗细和收藏。支持鼠标、触摸和触控笔，压感效果取决于设备与客户端。

| 工具 | 用途 |
| --- | --- |
| 圆珠笔、钢笔、铅笔、荧光笔 | 等宽书写、压感书写、草稿和高亮 |
| 橡皮、套索 | 擦除笔迹，选取后移动或删除 |
| 撤销、重做 | 调整当前编辑操作 |

书写期间暂停滚动翻页和圈选提问。点击「完成」后等待保存成功，在更多菜单中选择「打开笔记 PDF」。副本名为 `原文件名-笔记.pdf`，原件和可编辑笔迹分别保存。网络异常时保留当前页面，检查保存提示并重试。

## 架构与数据流

```mermaid
flowchart TB
    U[ChatGPT 中的阅读器] <-->|宿主消息| H[ChatGPT 当前对话]
    U <-->|组件工具调用| M[Sites Worker · MCP]
    H <-->|读取来源与提交建议| M
    M <-->|按用户和版本读写| D[(D1)]
    M <-->|文件与笔迹| R[(R2)]
    M -->|界面与按需组件| U
```

| 层次 | 主要源码 | 设计要点 |
| --- | --- | --- |
| 阅读界面 | [widget.js](widget.js)、[bridge.js](bridge.js)、[bootstrap.js](bootstrap.js) | 原生 HTML、CSS 和 JavaScript。宿主桥接负责初始化、显示模式、消息与工具请求 |
| PDF 处理 | [pdf-import.js](pdf-import.js)、[library.mjs](library.mjs)、[source.js](source.js) | PDF.js 提取页图和文本位置，分片上传。文档指纹、页码和归一化矩形共同标识来源 |
| 手写 | [ink.js](ink.js)、[ink-sync.js](ink-sync.js)、[ink-pdf.mjs](ink-pdf.mjs) | 独立 Canvas 捕获笔迹，按页归一化存储。导出时将坐标映射到原 PDF 页面，使用 pdf-lib 生成副本 |
| 知识库 | [knowledge.mjs](knowledge.mjs)、[lookup.js](lookup.js)、[directory.mjs](directory.mjs)、[bulk.mjs](bulk.mjs) | 主记录与问答轮次分离。客户端按版本增量更新检索索引，使用文本和公式匹配，无需向量数据库 |
| 整理 | [rules.js](rules.js)、[organize.mjs](organize.mjs)、[study.js](study.js) | 创建任务时记录范围、偏好与条目版本，分批生成建议并校验来源，应用和撤销均检查并发修改 |
| 服务端 | [worker.mjs](worker.mjs)、[数据模型](db/schema.ts)、[迁移](drizzle/) | Worker 通过 `/mcp` 提供工具及界面资源，网页书架使用同源 `/api/reader` 调用，按宿主身份隔离用户，迁移在部署阶段执行 |

### 数据存放位置

| 位置 | 内容 |
| --- | --- |
| D1 关系数据库 | 分类、书目、回收站、收藏、问答轮次、目录、整理任务与条目、偏好和批量编辑回执 |
| R2 对象存储 | 上传的 PDF、页面预览和文本资料、可编辑笔迹、笔记 PDF |
| 客户端与宿主状态 | 阅读位置、部分界面偏好、画笔设置、未同步草稿和临时缓存 |
| ChatGPT 对话 | 用户提交的问题、选区、收藏请求及整理所需的上下文 |

公开仓库只提供程序源码和合成测试数据。部署时请选择仅本人访问，避免将站点配置、导出笔记、凭据、数据库或 PDF 提交到 Git。站点依赖平台提供的身份信息，不应在允许外部自行指定身份请求头的环境中直接运行。

## 开发与验证

推荐 Node.js 24 和 npm。构建独立安装包还需要 Python 3.9 或更高版本。

```bash
git clone https://github.com/Subsword/GPT-PDFreader.git
cd GPT-PDFreader
npm ci
npm run prepare:site -- ../pdf-reader-site
cd ../pdf-reader-site
npm ci
npm run build
npm test
```

导出目录必须尚不存在，且位于仓库外。导出脚本只复制允许分发的文件。独立项目用 esbuild 生成 Worker 与阅读器，压缩首屏资源并按需加载 PDF 导入组件。初始 HTML 构建上限为 90,000 字节。

| 在源码根目录执行 | 用途 |
| --- | --- |
| `npm run package:site` | 生成独立部署 ZIP 至 `outputs/` |
| `npm test` | 使用合成数据验证源码构建和 MCP 协议 |
| `npm run test:release211` | 回归 Codex 后台维护与网页同步；需 Python、PyMuPDF 和 Pillow |
| `npm run test:global`、`npm run test:organize` | 验证全局知识库与整理流程 |
| `npm run test:knowledge19` | 验证知识库行为和数据库升级 |
| `npm run test:ink` | 验证笔迹和 PDF 导出，Python 依赖见 [requirements.txt](requirements.txt) |

源码根目录的默认构建使用合成资料。部署请使用导出的独立目录。测试覆盖范围和真实 ChatGPT 客户端的安装、触控笔压感及跨设备同步需分别评估。

## 常见问题

**为什么整理或收藏时会出现对话面板？** 这些操作需要当前对话处理。面板的展开与收起由 ChatGPT 客户端控制，部分设备需要手动下滑收起。

**为什么协议显示为 19.9.2？** 这是 GitHub v2.2.0 使用的 MCP 兼容标识。历史版本与发布编号见[更新记录](CHANGELOG.md)。

**为什么安装后看不到原来的文档？** 新站点使用独立存储。确认当前账号、站点和连接是否正确。「未连接」表示读取失败，不能据此判断数据已删除。

## 许可证

项目代码使用 [MIT 许可证](LICENSE)。第三方依赖保留各自的许可证。用户导入的 PDF 和个人资料不属于项目代码。
