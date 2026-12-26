# 版本记录

## V11 · 个人知识库与浮窗回顾

预发布　·　`v11.0.0-preview`　·　对应原工程提交 `f92c0118e16b`

### 本版变化

- 右侧互动实验换成知识库。先提问，再决定是否收藏。阅读器在本次会话中暂存最近 5 条提问，只有明确收藏的问答才进入知识库。
- 新增本页与本书筛选、主题与标签、置顶、编辑、选择性追加追问、回收站与恢复。回顾浮窗直接展示已存解答，能定位原文选区，再回到原来的阅读位置。
- 服务端按用户隔离数据，校验文档指纹、页码、选区与记录版本。用提问标识防止重试产生重复收藏。数据库新增 notes 和 turns。

### 参考与依赖

源自仓库内的[第一期执行文档](https://github.com/Subsword/probability-chat-plugin/blob/v11.0.0-preview/docs/phase1.md)。用 [Marked](https://github.com/markedjs/marked) 解析 Markdown，用 [KaTeX](https://github.com/KaTeX/KaTeX) 输出数学公式，用 [Drizzle](https://github.com/drizzle-team/drizzle-orm) 管理表结构与迁移。

### 验证范围

合成 18 页的 MCP、知识库读写与权限测试，Chrome 下的圈选、发送重试、回顾与原位返回。原插件有安卓平板跨对话读回记录，未验证第二台实体设备。

GitHub 提供脱敏源码、迁移与合成测试。未附带真实书目、PDF、部署配置或用户记录。发布此版本不会部署私人插件。

## 更早的协作版本

- [V10.1 · 合成 Demo 及版本同步](docs/demo-validation.md)
- [V10 · 源码基线](docs/release-v10.md)
