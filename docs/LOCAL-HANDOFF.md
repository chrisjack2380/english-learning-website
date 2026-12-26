# 本机与其他智能体接手指南

更新于 2026-12-26（Asia/Shanghai）。当前开发在 Windows 本机，GitHub Pages 继续使用原地址。本轮从 `2b0d7b6` 升级复习、词典和书本课程。先看 [本轮交接](../HANDOFF.md) 和 [量化验收](TESTING.md)。

**本轮预览** 使用 `http://127.0.0.1:5191/`。重启可在项目目录运行 `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5191 --strictPort`。此前 5173、当前 5191 与线上地址各自保存数据，切换地址不会自动迁移。生产回归使用 4173，线上测试不启动本地服务。测试前清除当前终端遗留的 SITE_URL 环境设置，避免把本地图片放入线上目录。

**本轮补充** 第 3 版分句只用于新书。第 1、2 版课程继续使用旧规则，避免已练原句的偏移量错位。课程备份在「书本课程 → 导入书本课程备份」打开，有书架时先点「导入新书」。若只想看识别结果，点「选择书籍或图片」，逐页核对后再生成。课程和校对备份分开，普通学习备份不能替它们恢复。

**数据保护** 普通学习备份最多读取 24 MiB，实际写入受设备剩余空间限制。确认后先核对原始存档再落盘，成功才切换页面状态和清除临时对话草稿。读文件时离开设置页会取消替换。遇到浏览器空间不足，先导出当前备份再处理。多标签冲突先导出每个页面，重新打开最新记录后再决定是否导入。开发验证只用独立浏览器和测试资料。

**本机试学材料** 本次生成的 `output/local/books/report.html` 和 `station-chapter.pdf`、`station-chapter.txt`、`station-chapter.json` 存放在同一目录，均未随 Git 提交。若为新克隆，可直接试用「书本课程 → 用两页示例试学」。三页原创样书的 JSON 只含校对后的课程和零进度，导入会新开临时副本。

**恢复与回退** 先导出学习备份。读取失败时保留原始副本和临时学习备份，不清空或覆盖。多标签冲突先导出各自记录。仅在独立浏览器核对导入结果，确认后才替换需要恢复的档案。书架和未完成校对另行导出，按 [书本课程指南](BOOKS.md) 恢复。版本回退可参照 `2b0d7b6` 做普通修复或反向提交，保留新增记录的兼容读取和书本导出入口，再执行生产回归和快进发布。旧站不显示书架，旧版重存可能丢弃新提示字段。不要清空站点数据或强行回退分支。

**安装与验收** 在项目根目录运行 `npm ci`。运行 `npm run format:check`、`npm test` 和 `$env:VITE_BASE_PATH='/english-learning-website/'; npm run test:production`。发布后运行 `$env:SITE_URL='https://chrisjack2380.github.io/english-learning-website/'; npm run test:online`。备份和测试截图存放在仓库忽略的 `output/local/` 或 `output/online/`，避免把个人资料作为测试素材。

**本机素材检查** 2026-12-26 再次只读检查 `E:\Blender`，存在 `4.0` 目录和 `blender-4.0.2-windows-x64.msi`，目录内未找到 `blender.exe`。未安装、更新或删除。现有办公室模型随网站分发，可直接用于学习。本次没有重新建模。

本机接手已建立 `E:\appdevelop\english-learning-website`，分支仍为 `feat/english-learning-mvp`，起点 `3b10287`。本机 Node 24.15.0 / npm 11.12.1 可安装并启动项目，最初开发地址 `http://127.0.0.1:5173/`；仓库 CI 继续使用 `.node-version` 指定的版本。本机实测与后续发布结果见 HANDOFF / TESTING 顶部，不能沿用历史云结果。

仓库新增 `.gitattributes` 统一文本 LF（bat/cmd 为 CRLF），解决本机 Git `core.autocrlf=true` 检出后格式检查失败；不需要修改全局 Git 配置。浏览器安装或启动被当前执行沙箱阻止时应按本机权限机制执行并报告真实错误，不关闭网站 TLS 校验或减少测试。不要同时运行会清理共享报告目录的多套 Playwright 测试，也不要在生产测试过程中重建 dist。

## 必须选对分支

- 仓库：https://github.com/chrisjack2380/english-learning-website
- 完整代码分支：`feat/english-learning-mvp`。
- 部署来源请核对 [Pages 发布记录](https://github.com/chrisjack2380/english-learning-website/actions/workflows/pages.yml) 中成功部署的应用提交。仅修改交接文档不会重发网站。
- `main` 目前只有初始 README；直接下载默认分支会拿不到网站代码。
- [PR #1](https://github.com/chrisjack2380/english-learning-website/pull/1) 尚未合并。接手不需要先合并；不得自动合并、强推或删除重要分支。
- 网站：https://chrisjack2380.github.io/english-learning-website/

## 在本机建立项目

在自己选择的开发目录执行，Git 和 Node.js 24 需在本机可用：

```sh
git clone --branch feat/english-learning-mvp https://github.com/chrisjack2380/english-learning-website.git
cd english-learning-website
npm ci
npm run dev
```

以终端实际输出的网址为准，默认 `http://localhost:5173/`。在本地智能体应用中打开这个项目文件夹，并选择本地执行环境。已有同名 checkout 时先检查 `git status`、保存个人修改，再获取开发分支；不要覆盖已有目录。

仓库公开，克隆不需要云环境凭据；推送时在本机使用自己的 GitHub 登录。不要复制云端 Token、私人模型配置或缓存。无需提供 Vercel 凭据、网站模型 Key 或其他付费服务才能运行基础教学功能。

本轮用已连接的 GitHub 通道，以当前分支提交为父提交、按本地测试后的暂存内容创建版本，核对文件树后快进原分支，再取回提交核对本机分支。原生 Git 非交互推送检查未找到可用登录。没有提取或保存登录凭据。后续按通道分别检查读写权限。

网站学习进度存在浏览器本地，同一个线上网址与本地开发网址的存储不共享。需要转移学习进度时，使用网站学习数据导出/导入；个人模型配置不包含在学习备份中，也不要放进 Git。

## 接手阅读与测试

依次读 `AGENTS.md`、`REQUIREMENTS.md`、`RULES.md`、`HANDOFF.md`，再查 `README.md`、`docs/TEACHING-ENGINE.md`、`docs/EXTENDING.md`、`docs/TESTING.md`、`docs/BLENDER.md`。需求文件首节为当前优先级，后面的历史范围不能覆盖最新输入先行流程。

日常修改验证：

```sh
npm test
npm run format:check
npm run build
npx playwright install chromium
```

Windows PowerShell 的生产子路径与线上验收命令：

```powershell
$env:VITE_BASE_PATH = '/english-learning-website/'
npm run test:production
Remove-Item Env:VITE_BASE_PATH
$env:SITE_URL = 'https://chrisjack2380.github.io/english-learning-website/'
npm run test:online
Remove-Item Env:SITE_URL
```

macOS/Linux shell：

```sh
VITE_BASE_PATH=/english-learning-website/ npm run test:production
SITE_URL=https://chrisjack2380.github.io/english-learning-website/ npm run test:online
```

生产浏览器测试使用 `dist` 和 4173 端口，测试期间不要同时执行其他构建覆盖产物。新环境的实际测试结果需自行核实；历史云端通过不代表 Windows 已验收。

## 历史发布与交接边界（2026-10-27）

2026-10-27 核实 [Pages run 38422813178](https://github.com/chrisjack2380/english-learning-website/actions/runs/38422813178) 的 build、deploy、verify-online 均成功，[CI run 38422825649](https://github.com/chrisjack2380/english-learning-website/actions/runs/38422825649) 成功，来源均为 `13a5c14`；公开网站返回 HTTP 200。此次交接没有重跑浏览器或下载复查最新线上截图。线上截图/报告在 Pages run 的 `pages-online-evidence`，历史文档截图有独立来源，不要混用。

代码已包含七个生活过程、情境练习、个人词库/复习、自动语音、可选半开放输出和原创 Blender 办公室 Demo。办公室入口在场景探索中的“进入 3D 办公室”。无需重新从零开发或把未覆盖的自由表达改为关键词通关。

普通网站启动无需安装 Blender：`public/models/office.glb` 已随仓库提供。需要改资产时使用 `scripts/build-office.py`，具体流程见 `docs/BLENDER.md`。当前云端验证使用 Blender 4.3.2，不代表用户 Windows 安装版本。

用户曾授权检查 `E:\Blender`，并在旧版本不适用时更新到该文件夹。云端无法访问它，检查、删除、下载、安装均未执行。接手本机智能体应先读版本、确认实际目录和个人资产，再决定是否需要更新；不得删除个人 `.blend`、资产、插件或设置。`scripts/windows-blender.ps1` 提供默认只检查和可选下载逻辑，但尚未经 Windows 实机验证，执行前需审阅；不要把它当作已验证的安装器。

生成新增固定语音所需的临时 eSpeak 路径可能不存在于本机；已提交的 1480 段 MP3 可直接使用，新增语音工具步骤见项目文档。云端 `/tmp`、依赖目录和进程不属于迁移前提。

开发与发布继续沿用当前分支和 PR，验证后普通提交/推送；现有 Actions 会负责代码变更的 Pages 发布和线上验收。仅文档变更不触发 Pages 重发。后续用户明确同意合并时，再处理 PR 与临时开发分支的发布规则。

## 可直接转发给接手智能体

> 请接手本地 `english-learning-website` 项目，不使用原 Codex 云开发环境。仓库为 `chrisjack2380/english-learning-website`，完整代码在 `feat/english-learning-mvp`，不要使用目前只有 README 的 `main`。先读取 AGENTS.md、REQUIREMENTS.md、RULES.md、HANDOFF.md 和 docs/LOCAL-HANDOFF.md，检查 Git 状态并保留个人修改。使用 Node.js 24 安装依赖、启动网站并验证本机环境。保持当前输入先行的教学流程、旧学习记录、词库与复习，继续按我的需求迭代。需要处理 Blender 时先检查本机 E:\Blender 的真实版本与文件，不把云端记录当作本机安装结果。保持 GitHub Pages 原网址，测试后提交推送并更新 PR #1，未经我确认不得合并、强推或删除重要分支。明确区分实际验证、历史结果和未完成事项。
