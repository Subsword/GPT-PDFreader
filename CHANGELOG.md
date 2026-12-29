# 更新记录

发布编号对应 GitHub Release。历史版本沿用原有安装包名称，插件 v2.0.0 的 MCP 兼容标识为 `19.6.1+rev3`。

## [v2.1.1](https://github.com/Subsword/GPT-PDFreader/releases/tag/v2.1.1) · PDF 后台管理修复与书架同步

- 修复 Codex 后台导入、删除和替换 PDF 时发生的错误。已有站点连接并完成本次升级后，可以让 Codex 直接维护书架，无需为每次资料增删重新部署。
- 指引和复习清单在学科内置顶；带“模块”编号的资料按数字排序。网页书架使用独立同步接口，刷新可看到当前账号下的变更。
- 分片支持续传。重复提交不会覆盖已接收的不同内容；导入结束时核验完整原件。替换前核对同科新版与原文件指纹，防止因错误目标移除旧书。
- 删除是移入回收站，不是物理擦除；替换不迁移旧批注或收藏。资料和笔记仍按当前登录账号隔离。

**安装与兼容：** 发布包是空书架源码，不含课程资料、用户数据、密钥或站点标识。首次安装需要可信的 Sites 身份入口及 D1/R2。已有实例沿用原有绑定，无新增数据库迁移；旧 MCP 工具和资源入口保留。详见 [安装指南](https://github.com/Subsword/GPT-PDFreader/blob/v2.1.1/INSTALL.md)。

## [v2.1.0](https://github.com/Subsword/GPT-PDFreader/releases/tag/v2.1.0) · 多轮问答收藏与移动端阅读优化

### 问答收藏

- **存为知识点**只收藏当前选中提问的首轮问答。使用 **含追问收藏**，可将首轮和同一话题下已完成的相关追问按顺序存为一条。
- 已有收藏使用 **补存追问**，向同一个知识点追加未存轮次，不覆盖原答。保留问答顺序、公式、Markdown 和原文定位。不要把模型从当前可见对话提取内容理解为逐字回放。
- 支持收集原生输入框中的相关追问。通过本次请求对应的保存回执核对结果，避免将首次收藏误报成补存成功。相同请求重试返回已有回执；追加按当前版本核查，对同页重复问答拒绝整次写入。

### 手机阅读

- 手机使用紧凑单行工具栏，收起独立翻页、页码选择和缩放按钮，保留滑动翻页与双指缩放；全屏在右侧留出空间避开宿主关闭按钮。
- 手机识别参考设备类型与屏幕短边，不以当前卡片宽度单独判断。桌面与平板保持原布局。

### 安装与兼容

- 安装附件为无站点绑定的**空书架源码包**。新实例不附带书籍、问答或笔记。已有实例按安装指南升级，不需要新增数据库迁移或模型 API Key。
- 本版对应内部兼容版本 `19.6.1+rev4`，保留原 MCP 工具和旧版阅读卡片资源入口。
- 开源版修复了书架摘要不带目录时无法补存追问的问题。可收藏内容仍限当前对话中可见且已完成的问答；无法确定时应先询问，不补写内容。

## [v2.0.0](https://github.com/Subsword/GPT-PDFreader/releases/tag/v2.0.0) · 当前对话内整理与输入优化

开发版本 19.6.1 R3。新增任务级自动批准，保留手动预览和撤销。圈选完成后自动聚焦提问框，修复深色环境下的输入框对比度，支持 Enter 发送和 Shift+Enter 换行。

## [v1.196](https://github.com/Subsword/GPT-PDFreader/releases/tag/v1.196) · 同步与恢复

开发版本 19.6.0。改进弱网重试、跨设备版本核对和收藏列表缓存。优化公式检索摘要、长回答回顾及整理进度显示。

## [v1.192.2](https://github.com/Subsword/GPT-PDFreader/releases/tag/v1.192.2) · 整理预览

开发版本 19.2.2。修复整理结束时的进度状态，支持在草稿中预览数学公式并定位问答轮次。

## [v1.192.1](https://github.com/Subsword/GPT-PDFreader/releases/tag/v1.192.1) · 检索与选择

开发版本 19.2.1。修正跨页勾选数量、公式高亮和单次整理要求的作用范围。

## [v1.192](https://github.com/Subsword/GPT-PDFreader/releases/tag/v1.192) · 全局知识库

开发版本 19.2.0。支持按问答轮次检索、增量索引、个性化整理要求、来源核对、跨页批量操作和 Markdown 导出。数据库迁移扩展至 0007。

## [v1.170.1](https://github.com/Subsword/GPT-PDFreader/releases/tag/v1.170.1) · 智能整理

开发版本 17.0.1。增加分批整理、预览、应用和撤销，修正任务取消后的状态。

## [v1.160](https://github.com/Subsword/GPT-PDFreader/releases/tag/v1.160) · 跨文档目录

开发版本 16.0.0。引入全局知识库，支持多级目录、关联分类、锁定和跨书检索。

## [v1.155](https://github.com/Subsword/GPT-PDFreader/releases/tag/v1.155) · 手写批注

开发版本 15.5.0。支持四种画笔、橡皮、套索、撤销与重做，保留可编辑笔迹并生成独立笔记 PDF。

## [v1.151](https://github.com/Subsword/GPT-PDFreader/releases/tag/v1.151) · 独立部署

开发版本 15.1.0。提供空书架安装包，支持创建独立的 ChatGPT Sites 实例。

## [v1.0.0](https://github.com/Subsword/GPT-PDFreader/releases/tag/v1.0.0) · 首个稳定版本

开发版本 15.0.0。整合分类书架、阅读手势、圈选问答和知识库回顾，增加独立删除模式。

## [v0.140](https://github.com/Subsword/GPT-PDFreader/releases/tag/v0.140) · 阅读手势

开发版本 14.0.0。支持双指缩放、滑动翻页、相邻页预取、快速切书和书架回收站。

## [v0.130](https://github.com/Subsword/GPT-PDFreader/releases/tag/v0.130) · 入口统一

开发版本 13.0.0。统一阅读器名称与入口，保留已有工具名和资源 URI。

## [v0.120](https://github.com/Subsword/GPT-PDFreader/releases/tag/v0.120) · 书架与导入

开发版本 12.0.0。引入多学科书架、PDF 分片上传、逐页预览和文本提取。

## [v0.110](https://github.com/Subsword/GPT-PDFreader/releases/tag/v0.110) · 个人知识库

开发版本 11.0.0。支持主动收藏、追加追问、标签、置顶、回顾和原文定位。

## [v0.101](https://github.com/Subsword/GPT-PDFreader/releases/tag/v0.101) · 本地开发环境

开发版本 10.1.0。提供合成文档、模拟宿主以及浏览器回归脚本。

## [v0.100](https://github.com/Subsword/GPT-PDFreader/releases/tag/v0.100) · 初始版本

开发版本 10.0.0。提供嵌入式 PDF 阅读、固定阅读、翻页、缩放和圈选提问。
