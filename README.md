# ChatGPT PDF阅读器（ChatGPT PDF Reader） · V15.5

在 ChatGPT 对话里读 PDF：圈选公式或段落向 GPT 提问，决定要不要收藏；也可以直接在原页上手写，得到一份**不覆盖原件**的笔记 PDF。

[本版 Release](https://github.com/Subsword/probability-chat-plugin/releases/tag/v15.5.0) · [安装说明](INSTALL.md) · [V15.5 协作与验收报告](docs/release-v15.5.md) · [逐版变更](CHANGELOG.md)

## 怎样开始用

- **已装原私人插件**：在 ChatGPT **新对话**里选择 `@PDF阅读器`，发送「打开书架」。已有书架不用重建。旧对话里已经显示的卡片不一定会变成新版。
- **在自己的账号安装**：从本版 Release 获取空书架安装包，或从本标签执行 `node scripts/prepare-site.mjs ../pdf-reader-starter` 导出干净源码，再按 [INSTALL.md](INSTALL.md) 用自己的 Sites、D1 和 R2 安装。新实例**不含**原作者的书、收藏或笔迹。
- **参与开发**：使用本页下方的合成样本开发流程。运行本地预览、合并代码或创建 GitHub Release 都**不会**修改已上线的私人插件。

## V15.5：从书写到打开笔记

1. 打开某本 PDF，点右下角可拖动吸边的笔尖，选择圆珠笔、钢笔、铅笔或荧光笔；再次点当前画笔可调粗细与颜色。各笔偏好保留在当前设备。
2. 在页上书写。书写模式会暂时锁定滚动、翻页和圈选，避免一落笔就移走页面。用橡皮整笔擦除，或用套索移动、删除选中笔迹；撤销与重做针对本次打开的当前页。
3. 点「完成」或收起工具。笔迹有改动时，保存可编辑的数据，并从原件生成独立 PDF；在「••• → 打开笔记 PDF」查看副本。出现失败或版本冲突提示时保留草稿，按提示重试或合并，不要把提示消失当作已保存。
4. 继续用原来的书架、缩放、翻页、圈选提问与知识库。知识点的收藏仍需明确操作；手写笔迹的保存不会把问答自动收藏。

本版修正宿主连接尚未就绪就请求页图、以及启动时过早显示兜底书架的问题，保留原阅读工具、旧卡片资源入口与缓存协议。**这不是“三端打不开”的统一根因结论**：已有电脑 Chrome 与荣耀平板的真机记录；手机、物理笔压感和跨设备笔迹同步仍未实测。

## 给协作者：不用私人教材也能开工

从本版本创建自己的工作分支；使用 Node.js 24、npm、Python 3.9+ 和 Chrome/Chromium。下列操作只在本地进行：

```bash
git clone --branch v15.5.0 https://github.com/Subsword/probability-chat-plugin.git
cd probability-chat-plugin
git switch -c feature/my-change
npm ci
npm test               # 构建合成书目，检查 Worker/MCP 与知识库
npm run dev            # 按终端显示的本机地址进入模拟阅读器
```

笔迹与 PDF 导出回归（建议在 Python 虚拟环境里安装渲染依赖；运行前先完成上面的 `npm test`）：

```bash
python -m pip install -r requirements.txt
npm run test:ink       # 独立笔迹存储、草稿/冲突、回读并比较 PDF 页图
```

常用检查：`npm run test:browser`（本地浏览器写一笔、保存并打开笔记副本）、`npm run test:reader`（阅读器）、`npm run test:shelf`（书架/导入）、`npm run test:controls`（手势/导航）、`npm run test:sync`（脱敏版本同步）。本版笔迹与导出检查的命令、结果和未测项见[协作报告](docs/release-v15.5.md)。

| 从哪里改 | 负责什么 |
| --- | --- |
| `widget.*`、`bridge.js` | 启动、翻页与缩放、圈选、宿主通信 |
| `ink.js`、`ink.html`、`ink.css`、`ink-geometry.js` | 悬浮工具栏、书写/擦除/套索、坐标与笔宽 |
| `ink-sync.js`、`ink-store.mjs`、`ink-pdf.mjs` | 草稿与冲突、服务端隔离、生成笔记 PDF |
| `worker.mjs`、`knowledge.mjs`、`library.mjs`、`pdf-import.js` | MCP 与资源、知识库、书架及导入 |
| `demo/`、`tests/`、`deploy/` | 合成宿主、隔离回归、空书架安装包 |

模拟宿主不调用真实 GPT，不能据此宣称原生浮窗、物理手写笔、账号云端持久化或跨设备同步通过。新任务先看 [AGENTS.md](AGENTS.md)；详细的快照筛选规则见[安全同步说明](docs/local-github-sync.md)。不要复制原仓库历史、私人 PDF/页图、聊天、笔迹、数据库、凭据、站点身份、截图、构建目录。仓库使用合成数据；生产发布使用单独授权的原私人站点流程。回退代码不等于回滚或清空用户数据。
