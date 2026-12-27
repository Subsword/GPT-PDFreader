# 原插件 → 私有 GitHub：多轮开发、分版记录、集中发布

**日常改原插件；把审过的源码快照放进协作库。** 两边不是同一个 Git 历史。原库包含学习资料及构建结果；不要给原库添加指向 GitHub 的 remote，不要从那里 push，也不要把原库的 .git、dist 或部署配置拷到这里。GitHub 私库的所有协作者仍可能看到历史，私有并不等于应上传资料。

## 1. 哪个目录做什么

| 地方 | 用途 |
| --- | --- |
| probability-chat-plugin（原目录） | 私人开发、按轮本地提交、原私人 Sites 项目。同步器只从此处读取已提交的源文件。 |
| probability-chat-plugin-github（本仓库） | 独立构建合成 Demo、agent 协作、保存脱敏版本与标签。远端应为私有的 Subsword/probability-chat-plugin。 |
| 本地分支 export/source-snapshots | 每个指定版本一个脱敏提交；同步器不切换分支，不改工作目录、暂存区或原库，不推送。 |
| GitHub 标签 / Release | 标签指向对应代码；Release 是另建的版本说明。二者都**不会**更新 ChatGPT 中的插件。 |

运行环境：Git、Python 3.9+。首次使用最好从已授权的私有 GitHub clone 开始；已配置的本地协作副本不需要再 clone。克隆、fetch、push 需要本机 Git 已授权访问私库；浏览器登录/连接 ChatGPT GitHub 并不自动把凭据装入本地 Git。**不要把私钥或令牌交给 agent、粘到 remote URL 或 Git 文件中，不要关闭 TLS 证书校验。**

## 2. 给每个想保留的版本留一个提交

在原目录按正常方式开发，每轮达到你想保留的状态就做一个**本地**提交。用 git log --oneline 看先后，用 git rev-parse 完整提交号。没有留存的中间状态不能从最终文件自动拆成几版。先决定版本名，例如 v10.1.0、v10.2.0，再从旧到新列出两个完整提交号。这里只读取 git 已提交的内容，不读取原目录当前未提交的修改。

## 3. 预演：可以离线，先看变化

下面均在**协作库根目录**使用 PowerShell，把两个占位符换成真实的 40 位小写 SHA：

~~~powershell
$src = (Resolve-Path ..\probability-chat-plugin).Path
git status --short
git remote -v
# 在线时先刷新；只有离线时才跳过，离线检查不代表远端仍未变化。
git fetch origin --tags
$versions = @('--version', 'v10.1.0=<第一轮完整SHA>', '--version', 'v10.2.0=<第二轮完整SHA>')
python scripts/sync-source-versions.py --source "$src" @versions --show-diff
~~~

默认仅同步逐项审核的 UTF-8 文本白名单（见 scripts/sync-source-versions.py 的 CORE 和 OPTIONAL）：基础阅读器、知识库/整理、已审核的迁移和测试。新增文件必须在白名单内，未知路径会阻止同步；删除已审核组件或双方同时改动时需人工移植。构建、依赖清单、协作版测试与 Demo 定制不能被生产版覆盖，必须逐项合并、独立验证；不要用 --ack-manual 静默漏掉实际运行所需的源码。它不从原仓库拿 Git 对象历史、真实 PDF、页面图片/JSON、dist、.openai、个人数据、部署身份或凭据。常见敏感字符串会触发中止；**自动扫描不是人工审阅的替代品**。题目资料、个人身份或生产标识如果直接写进源码，审阅人员也必须拦住，即使它没匹配扫描规则。

- 本仓库特有的 demo、测试、锁文件、脚本和说明不被覆盖。原库新出现的源码和其他非白名单改动（例如 build.mjs / package.json）会停下来提示。看清楚后，若本版本明确不导出该文件，可给同一命令追加 --ack-manual 文件名；此参数只表示**不导出**，不提升权限。新文件确实属于公共源码，应先在协作库单独审查，调整白名单与基线迁移策略；不要用通配符复制。源码被删除/改名，或变成链接/可执行文件，也要人工处理。
- 两边同时改了同一个核心文件，工具会停，不会自动覆盖 agent 的工作。若只有协作库修改，保留协作版；只有原库修改，采用原库新版本；若双方内容已经一致，不重复写入。冲突由维护者比较两侧并形成一致的核心版本，或以 PR 单独移植；不能用强推或重写原历史处理。
- 首次以已审查 V10 原提交 f74e7097e714c1fd8f65ff9d1db89ef7cdf2f892 为比较起点，之后以队列/主线中 docs/source-snapshots.json 的最近一条为起点。若原库历史已变，或远端分叉、标签重名、旧标签仍指向其他内容，先处理差异。不要在正式库随意设置 --source-base。
- 预演不写文件、不创建提交、不发网络请求。工作区未提交时仅可预演，读的是协作库**已提交**的版本。打印的 PLAN_SHA256 绑定原提交、协作基线、缓存的远端分支、标签与待导出的内容。检查 --show-diff 的每一项后，才用该值执行。不要把带敏感内容的 diff 发到公开平台。

## 4. 在本机排队，然后独立测试

~~~powershell
python scripts/sync-source-versions.py --source "$src" @versions --apply <上一步PLAN_SHA256>
git log --oneline --decorate main..export/source-snapshots
git show v10.1.0:docs/source-snapshots.json
git show --stat v10.2.0
~~~

有 --ack-manual 时，两次命令使用**相同参数**。每个版本分别产生一个本地提交、一个轻量标签和一条来源映射，映射只含源提交号、标签、导出文件名和核心快照校验值。整个批次的分支与标签引用一次性更新。队列和标签以外的分支不会改动。Git 的姓名/提交邮箱需已在协作库或常规 Git 配置中设置；不要使用开发者不愿写入提交的个人邮箱。

要验证每个版本，可用新目录签出待检标签，逐个运行 Demo 和自动测试。例如：

~~~powershell
git worktree add --detach ..\reader-check-v10.2.0 v10.2.0
Set-Location ..\reader-check-v10.2.0
npm ci
npm run build:demo
npm run test:browser
python tests/demo-sync.py
~~~

其中 Chrome 测试使用独立临时浏览器配置。默认会寻找 Chrome/Chromium 或 Edge，如找不到，设 BROWSER_PATH 为可执行文件路径。它验证本地模拟环境中的真实阅读器交互，不代表已验证 ChatGPT 原生浮窗、手机、平板或生产部署。

## 5. 有网时一次推送，保留多个版本

先回到**协作库**。核实 origin 所有者、仓库可见性、GitHub 登录账号和即将包含的所有提交，确认团队愿意接收这几版。推前刷新远端，**只推指定分支与逐一列出的标签**，不使用 --force、--mirror、--all 或不加区分的 --tags：

~~~powershell
git fetch origin --tags
git merge-base --is-ancestor origin/main export/source-snapshots
if ($LASTEXITCODE -ne 0) { throw "远端有新改动或已分叉；停止，先整合再审查。" }
git log --oneline --decorate origin/main..export/source-snapshots
git diff --stat origin/main...export/source-snapshots
git push --atomic origin refs/heads/export/source-snapshots:refs/heads/export/source-snapshots refs/tags/v10.1.0 refs/tags/v10.2.0
~~~

推送队列分支后可向 main 开 PR。**若希望 main 与每个版本标签共享精确的提交历史，使用保留源提交的合并方式，不要 squash/rebase 整条队列。** 如远端出新提交、标签冲突或原子推送失败，先检查实际 refs，再继续；不要自行覆盖远端标签。GitHub 的 Release 页中按每个标签分别撰写/发布说明；批量推送两个标签不等于已创建两条 Release。也可以对指定的已推送标签逐个使用 gh release create TAG --verify-tag，提供各自真实、已验证的改动与测试记录。不开启自动部署。

本机 Git 暂时未获授权时，仍可离线预演、排队和测试；随后由已获该私库写权限的 GitHub 连接器或维护者逐版本发布**经审过的协作库快照**。若使用连接器重建提交，逐版本核对父提交、文件树和标签/目标 commit，不能仅凭相同文件夹名称宣布已链接。本机对不上远端历史时，保留本地备份分支并重新对齐，或使用新的干净 clone。不要推原库来“修复”鉴权。

**更新原私人 Sites 或 ChatGPT 插件是另一件事**：它需要原项目、单独授权和实际宿主/设备验收。仅发布此仓库里的 Demo 源码不会改变你当前的阅读体验。

