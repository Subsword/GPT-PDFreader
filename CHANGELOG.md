# PDF 阅读器 · 版本记录

**如何查版本**：标题使用新的 GitHub 发布编号，括号保留原源码版本。v1.0.0 对应首个正式版 V15.0.0；v2.0.0 来自 V19.6.1 R3。旧标签、提交与原发布附件不改写。[查看全部新旧编号对照](docs/version-number-map.md)。

## [V2.0.0 · 在当前对话整理，按需自动批准；圈选后直接输入](https://github.com/Subsword/probability-chat-plugin/releases/tag/v2.0.0)

初版尝试独立对话，R1 恢复当前对话。最终版不能描述成“单独创建整理会话”，也不承诺宿主不显示浮窗。 R2 引入任务级自动批准与发送快捷键；R3 修复选区完成后的输入焦点，明确输入区底色、文字、占位与光标颜色。 本次正式版 2.0.0 只发布生产 V19.6.1 的最终 R3 代码，不单发初版、R1 或 R2。未新增数据库迁移。 [本版报告](docs/release-v2.0.0.md)

## [v1.196（原 V19.6.0） · 弱网时少重发，换设备后能发现收藏有更新](https://github.com/Subsword/probability-chat-plugin/releases/tag/v1.196)

V19.3：收藏快取、稳定列表、原书位置恢复；V19.4：疑点、数学搜索摘要、长回答与回顾模式记忆。 V19.5：整理进度与完成提示、建议去噪，区分提问与收藏的发送方式；V19.6：弱网恢复、跨设备版本核对、防止请求重放。 版本核对不代表离线编辑可以无条件合并；宿主连接中断时不把未知状态当成成功。无新增数据库迁移。 [本版报告](docs/release-v19.6.0.md)

## [v1.192.2（原 V19.2.2） · 草稿里直接看公式，整理完成时显示正确进度](https://github.com/Subsword/probability-chat-plugin/releases/tag/v1.192.2)

草稿预览和阅读器渲染配合标示轮次、显示公式；不要求用户从 TeX 字符串推断预览效果。 整理端修正完成时的异步状态竞态，处理中以读取进度提示替代过早的结论。无新增数据库迁移。 [本版报告](docs/release-v19.2.2.md)

## [v1.192.1（原 V19.2.1） · 跨页多选计数、单次整理要求和公式高亮](https://github.com/Subsword/probability-chat-plugin/releases/tag/v1.192.1)

批处理前端与页面桥接更新了多选状态；检索界面修正了 TeX 命中位置。 整理请求区分临时要求和已存偏好。本次未新增数据库迁移。 [本版报告](docs/release-v19.2.1.md)

## [v1.192（原 V19.2.0） · 从一批收藏里找到某轮问答，整理后还能撤销](https://github.com/Subsword/probability-chat-plugin/releases/tag/v1.192)

V18.0–18.3：精简目录、增加偏好及整理笔记；整理时考虑来源、锁定、拒绝记录和学科边界。 V19.0–19.2：增量建立检索索引，支持问答轮次、公式、页码；增加相关收藏、目录排序、跨页选择、可撤销批量编辑和 Markdown 导出。 此快照额外调整了目录恢复及窄屏菜单。旧库升级路径从 0004 到 0007；迁移代码不包含任何原书架数据。 [本版报告](docs/release-v19.2.0.md)

## [v1.170.1（原 V17.0.1） · 智能整理与取消状态修正](https://github.com/Subsword/probability-chat-plugin/releases/tag/v1.170.1)

17.0.0 引入分批整理、草稿预览、增量续做、逐项确认与可撤销应用，新增迁移 `0004_organize_jobs`。17.0.1 修正取消后的明细状态，隐藏未改变的分类建议；没有再增加数据库迁移。GitHub 的 V17 发布包直接包含该修正。[协作与验收](docs/release-v17.md)

## [v1.160（原 V16） · 全局知识库](https://github.com/Subsword/probability-chat-plugin/releases/tag/v1.160)

新增多级目录、主分类与关联分类、跨书查询和按命中轮次回原文。旧收藏按原学科和主题映射，无需复制原问答。新增迁移 `0003_knowledge_tree`。[协作与验收](docs/release-v16.md)

## [v1.155（原 V15.5） · 可编辑手写笔记](https://github.com/Subsword/probability-chat-plugin/releases/tag/v1.155)

新增四种画笔、橡皮、套索、撤销/重做，支持草稿与独立笔记 PDF，不覆盖原文件。修正宿主连接与打开目标页的时序；原有书架、知识库和旧阅读工具保留。[协作与验收报告](docs/release-v15.5.md) 区分私人原站真机结果、协作库验证与未测项。

## [v1.151（原 V15.1） · 独立部署版](https://github.com/Subsword/probability-chat-plugin/releases/tag/v1.151)

新增空书架、独立部署包和 [安装说明](INSTALL.md)。按 ChatGPT Sites 的 Worker、D1、R2 与 MCP 约定配置新实例，沿用 V15 阅读与收藏功能。

## [v1.0.0（原 V15） · PDF阅读器首个正式版](https://github.com/Subsword/probability-chat-plugin/releases/tag/v1.0.0)

首个正式版，整合多学科书架、圈选提问、知识库浮窗回顾与手势阅读。根据平板使用反馈，将删除入口移到添加按钮右侧，进入删除模式后才显示卡片删除按钮，点「完成」收起。

## [v0.140（原 V14） · 双指缩放、滑动翻页与快速切书](https://github.com/Subsword/probability-chat-plugin/releases/tag/v0.140)

新增双指缩放、左右滑动翻页、前后各两页预取和书架回收站，首页标题改为「我的PDF」。参考项目方提供的菜单示意图，点书名即可切换同一大类下的 PDF。

## [v0.130（原 V13） · 统一 PDF阅读器名称](https://github.com/Subsword/probability-chat-plugin/releases/tag/v0.130)

将阅读器标题、工具显示名和入口提示统一为「PDF阅读器」。保留原有工具名和历史卡片入口，已有收藏继续可用。

## [v0.120（原 V12） · 多学科书架与 PDF 导入](https://github.com/Subsword/probability-chat-plugin/releases/tag/v0.120)

新增多学科书架，可添加大类、导入 PDF、切书和继续阅读，收藏按书目区分。使用 Mozilla [PDF.js](https://github.com/mozilla/pdf.js) 生成页面预览和文字层。

## [v0.110（原 V11） · 个人知识库与浮窗回顾](https://github.com/Subsword/probability-chat-plugin/releases/tag/v0.110)

右侧互动实验换成个人知识库，可以先提问再收藏，点开已存解答就能回到原文。按[知识库一期方案](https://github.com/Subsword/probability-chat-plugin/blob/v0.110/docs/phase1.md)实现，使用 [Marked](https://github.com/markedjs/marked) 和 [KaTeX](https://github.com/KaTeX/KaTeX) 展示文字与公式，用 [Drizzle](https://github.com/drizzle-team/drizzle-orm) 管理数据结构。

## 协作基线：v0.100 和 v0.101

[V10.1 独立演示](docs/demo-validation.md) · [V10 源码基线](docs/release-v10.md)
