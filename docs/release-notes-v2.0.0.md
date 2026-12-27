### V2.0.0 · 在当前对话整理，按需自动批准；圈选后直接输入

- **仍在当前对话整理**，不要求另开新聊天。想先看草稿就保持手动确认；要批量应用时再开启「自动批准」。这个偏好会记住，并在创建新任务时固定。
- **自动批准的范围**：所有批次提交后可以应用全部建议，包括标为需核对的建议；锁定项、手动设置和冲突项受保护，变更可撤销。它只控制知识库整理，不代替 ChatGPT 的操作授权。
- **圈选后写问题**：输入框自动获得焦点；裸 Enter 发送，Shift+Enter 换行，输入法正在选字时不发送。修正暗色环境下输入区域发黑、文字看不清。

**版本对应**：正式版 2.0.0 来自 V19.6.1 R3；MCP 兼容标识保留 `19.6.1+rev3`。上一正式版的项目编号为 1.0.0，不更改已有 GitHub 标签。

### 安装和升级

下载 **PDFReader-v2.0.0-Sites.zip**。首次安装为未绑定的空实例，需要自己的 Sites/MCP 权限。升级请保留原站点身份、D1/R2 和已应用的迁移；当前迁移序列至 `0007_edit_receipts.sql`。GitHub 标签本身不部署到 ChatGPT。

本标签对应 V19.6.1 最终 R3；不单独提供初版、R1 或 R2。

[协作与验收报告](https://github.com/Subsword/probability-chat-plugin/blob/v2.0.0/docs/release-v2.0.0.md) · [安装说明](https://github.com/Subsword/probability-chat-plugin/blob/v2.0.0/INSTALL.md)
