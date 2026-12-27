# GitHub 公开版本号与源码对照

找下载请使用**正式编号**。代码里看到 V15、V19 或 R3，通常是生产开发版本，不是另一个产品。编号按项目约定原样展示（例如 `v1.192`），不额外补零。

| 开发版本 / 原标签 | 新正式编号 | 定位 |
| --- | --- | --- |
| `v10.0.0-baseline` | [v0.100](https://github.com/Subsword/probability-chat-plugin/tree/v0.100) | 早期基线 |
| `v10.1.0-demo` | [v0.101](https://github.com/Subsword/probability-chat-plugin/tree/v0.101) | 独立合成 Demo |
| `v11.0.0-preview` | [v0.110](https://github.com/Subsword/probability-chat-plugin/tree/v0.110) | 预览版 |
| `v12.0.0-preview` | [v0.120](https://github.com/Subsword/probability-chat-plugin/tree/v0.120) | 预览版 |
| `v13.0.0-preview` | [v0.130](https://github.com/Subsword/probability-chat-plugin/tree/v0.130) | 预览版 |
| `v14.0.0-preview` | [v0.140](https://github.com/Subsword/probability-chat-plugin/tree/v0.140) | 预览版 |
| `v15.0.0` | [v1.0.0](https://github.com/Subsword/probability-chat-plugin/tree/v1.0.0) | 首个正式版 |
| `v15.1.0` | [v1.151](https://github.com/Subsword/probability-chat-plugin/tree/v1.151) | 功能或修订版本 |
| `v15.5.0` | [v1.155](https://github.com/Subsword/probability-chat-plugin/tree/v1.155) | 功能或修订版本 |
| `v16.0.0` | [v1.160](https://github.com/Subsword/probability-chat-plugin/tree/v1.160) | 功能或修订版本 |
| `v17.0.1` | [v1.170.1](https://github.com/Subsword/probability-chat-plugin/tree/v1.170.1) | 功能或修订版本 |
| `v19.2.0` | [v1.192](https://github.com/Subsword/probability-chat-plugin/tree/v1.192) | 功能或修订版本 |
| `v19.2.1` | [v1.192.1](https://github.com/Subsword/probability-chat-plugin/tree/v1.192.1) | 功能或修订版本 |
| `v19.2.2` | [v1.192.2](https://github.com/Subsword/probability-chat-plugin/tree/v1.192.2) | 功能或修订版本 |
| `v19.6.0` | [v1.196](https://github.com/Subsword/probability-chat-plugin/tree/v1.196) | 功能或修订版本 |
| V19.6.1 R3（源码快照 `9f354ec`） | [v2.0.0](https://github.com/Subsword/probability-chat-plugin/releases/tag/v2.0.0) | 第二个大版本；仅发最终 R3 |

## 为何标签、包名和插件里显示的版本不同？

- **旧标签**仍用于兼容已有检出、链接与源码快照。历史提交不改写；这次统一的是发布编号，不是重新开发这些版本。需要下载附件时，应进入新编号的 Release 页面，旧标签下的 Release 页面不一定继续存在。
- **原有附件保留字节和文件名**。例如 v1.192 从源码 V19.2.0 打包，下载项仍叫 PDFReader-v19.2.0-Sites.zip；v1.196 对应 PDFReader-v19.6.0-Sites.zip。不要为匹配新标签重打旧 ZIP。
- **v2.0.0** 例外之处是它首次发布就叫 PDFReader-v2.0.0-Sites.zip。底层兼容标识仍为 19.6.1+rev3；独立对话试验、R1、R2 均不单列 Release。
- 发布编号与 Sites 部署是两件事。给 GitHub Release 标注新编号不意味着已重新部署某人的私人站点，也不会修改原书架、收藏、MCP 工具或数据迁移。

**要复核附件哈希**：直接下载对应 Release 的原附件；如需重现，检出该发布标签并按当时的锁文件和打包说明重建。不要从当前主分支重打后与旧 SHA-256 比较，主分支的 README、INSTALL、工具或依赖版本可能已经改变。
