# 复习、查词与书本课程交接 · 2026-12-26

本轮从 `2b0d7b6` 继续，在 Windows 本机开发。保留 [GitHub Pages 原地址](https://chrisjack2380.github.io/english-learning-website/) 和 `feat/english-learning-mvp`，不合并 [PR #1](https://github.com/chrisjack2380/english-learning-website/pull/1)，不强推。后续旧记录只描述各自版本。

## 三个可以直接试的入口

1. 首页 → 通勤 → 准备出门。观察并学词后先回想，点「辨析易混项」比较 wake up 和 get up。借用句框发出请求，完成后可换个情境再练。「温故知新」分别记录独立回忆、借助答对、需要重练和主回应再练。
2. 知识与词库 → 搜索 ordered，或在私人资料里输入 Check before you check in.，分别点两处 check。常用义、原形、搭配和课程释义分层，个人笔记可以更新，满额不自动删除旧笔记。
3. 书本课程 → 用两页示例试学 → 开始读取。逐页核对后生成课程，打开第二句回应书中提问。真实扫描可先导入一章，比较原页、校对稿和生成的练习。见 [书本课程及备份](docs/BOOKS.md)。

## 变更与交接边界

- 395 个原单元保留 ID。新增 1,185 条对比项、1,653 条常用中文释义和 315 个显式词形，词典详情与书本按需载入。错选匹配时只保留题库序号，后续独立答对后清除。原形和例句词形均可手写。选择、提示、重试不能获得独立成功记录。
- 50 条主回应设有编写好的句框。长句回忆和其他输出可从原句截取片段。七条生活路线 35 段与三维办公室 1 段均可选练。新增的 35 段复用本段已有语音与示范，未新增图片、录音或自动语义评分。必修课、旧档、三维场景和模型服务保留。
- PDF.js 文字层优先，Tesseract.js 本机识别扫描页，可选英语或英中双语。书内摘录、关键词、原句和拼句来自确认稿。书本、校对和普通进度分别备份。切换来源或清理存储前先导出。不要提交备份、私人书稿、实际个人资料或模型密钥。
- 本机 100 项单元、117 项生产浏览器测试、格式和安全扫描均通过。验证、发布记录和可量化对照见 [TESTING](docs/TESTING.md)。安装、回退与本机路径见 [LOCAL-HANDOFF](docs/LOCAL-HANDOFF.md)。扩展练习前看 [EXTENDING](docs/EXTENDING.md) 和 [TEACHING-ENGINE](docs/TEACHING-ENGINE.md)。
- 尚缺个人扫描书样本、真实跨天保持率、真人语音、真实模型及多浏览器实测。OCR 有误读，章节与分句有局限。选择题只核对课内目标，其他语境的可行表达不宜一概判错。后续优先核对真实书页误差、受助后下一次独立回忆和不同程度的弃答率。

# 本机升级交接 · 2026-12-25

从 `8039755` 继续开发。原网址和 `feat/english-learning-mvp` 分支保持不变，PR #1 留待审核。下方 10 月记录为历史。当前验证和测量方法见 [测试记录](docs/TESTING.md)，本机启动和恢复见 [接手指南](docs/LOCAL-HANDOFF.md)。

- **先观察再表达。** 欢迎页预览同一堂首课。先看图、点词、学例句，再回忆、听懂、跟读并回应。手机练习收起大图并聚焦当前标题，提示可逐层展开。生活、词库、系统课和四轮训练分别调整选项排序。引导和自主沟通分开显示。
- **保护旧进度。** 重练的最新尝试独立于历史完成记录。保存前检查另一标签页是否改写，读失败先停写，允许导出原始记录。学习时用过提示、选项、自评和明确答错分别处理。提前练习不提前延长间隔。学习设置里仍可导出、导入白名单备份。
- **体验试点。** 今日学习 → 上班通勤一天 → 准备出门。输入 “Could you give me two more minutes?” 后看反馈，再到街道回应 “Should I go ahead?”。换境仅此一段、可跳过、可恢复、不发放额外完成。生活和办公室自评约十分钟后在首页出现「再练一句」。定制和模型场景不保存四轮草稿。
- **验证范围。** 本机全套 84 项单元、98 项生产浏览器、格式、类型、构建及安全扫描通过。另实走前两段 → 重练第一段 → 跳第三段 → 刷新 → 导出再导入 → 刷新，通勤记录逐字段相同。测试用隔离浏览器，未访问用户日常学习档或真实模型密钥。应用提交 [23e47b6](https://github.com/chrisjack2380/english-learning-website/commit/23e47b602fb98695c66489ef979a17abcbe9c56e) 已发布到 [原网址](https://chrisjack2380.github.io/english-learning-website/)，实测通勤、提示、换境和草稿恢复。后续提交修正导入测试中两次确认的等待顺序，应用文件保持一致。[Pages 发布后验收](https://github.com/chrisjack2380/english-learning-website/actions/runs/51635609712/job/159609868176) 和本机访问实际 HTTPS 网站均为 98/98。更新测试后的 [641b30c 检查](https://github.com/chrisjack2380/english-learning-website/actions/runs/51637524665/job/159611790589) 已通过。
- **尚待观察。** 主入口和按需加载的 3D 模块仍超过 Vite 的 500 kB 提示线。未验证其他浏览器、实体手机、真人发音、真实模型与学习效果。换境试点推广前，保持相同起点和时长，次日两组均先看同样的词句，再比较无额外提示且说清请求和时长的人数、返学率、完成率和误判数。样本少只报人数。本轮未加入追踪。

---

# 本机接手与连续学习修复（2026-10-27）

已在 Windows 本机 `E:\appdevelop\english-learning-website` 从 `feat/english-learning-mvp` 克隆，起点 `3b10287`，初始工作区干净。已依次阅读五份交接文件，使用 Node 24.15.0 / npm 11.12.1 安装锁定依赖并启动 `http://127.0.0.1:5173/`，不使用原 Codex 云开发环境；Pages、分支与 PR #1 保留。

用户选择继续优化现有学习体验。本轮还修复首页图片将平板文字与学习按钮挤成窄条的问题：限制网格最小宽度并在较窄屏幕上下排列，增加三端文字区与按钮尺寸检查。本轮连续学习修复：提示使用按词语持久化，收起或刷新后仍记支架及短期复习；切换阶段/答题方式恢复回应草稿，同时重新确认反馈与自评。新增提示字段可选并经学习备份白名单校验，原记录与完成证据保留。`.gitattributes` 解决 Windows CRLF 检出导致格式检查失败，不变更全局 Git 设置。

本机验证：60 项单元测试与安全扫描通过；最终固定源码完整生产子路径 81 项浏览器通过（1.9 分钟），包含七流程、旧课程、备用音频、3D 点击/动画、回退与桌面/平板/手机。提示隐藏/刷新与草稿切换的 4 项定向回归也通过。早期沙箱阻止浏览器启动、浏览器尚未安装及共享报告目录冲突的运行均不计为通过；最终套件已独立重跑。当前仅本机证据，推送后的 Pages 与实际 HTTPS 结果另行补录。

修复分两次快进推送：`6d42138` 保存提示/草稿与本机接手，`803975508bff0cd4fd4fd50f2ce9ee30d9198760` 补齐平板首页与可读性检查，远程文件树均与本机一致。最终源码的 [GitHub CI 40525339354](https://github.com/chrisjack2380/english-learning-website/actions/runs/40525339354) 已成功；[Pages 40525324721](https://github.com/chrisjack2380/english-learning-website/actions/runs/40525324721) 当时仍在运行。后续核实构建与部署完成，线上浏览器 80/81，confirm 备用音频一次返回 503，复查 HTTP 200。

`E:\Blender` 已实际检查：4.0.2 MSI（333684736 字节）、`4.0\python` / `4.0\scripts` 内 211 个 `.pyc`，目录递归未找到 `blender.exe` 或 `.blend`，PATH 未解析到 Blender。默认检查助手已运行；没有执行下载/安装/更新/删除。网站自带 GLB 可用，不需要本机建模软件才能启动。详情见 docs/BLENDER.md。

本机新截图与报告为本轮证据，历史线上截图不自动替换或混用。未验证真人发音、真实私人模型、真机触屏与跨浏览器；不合并 PR、不强推。

---

# 交接更新：转为本机或其他开发环境（2026-10-27）

用户希望由其他项目智能体接手，不再依赖当前 Codex 云环境。接手步骤、启动命令和可直接转发的任务说明见 [本地接手指南](docs/LOCAL-HANDOFF.md)。开发环境迁移与 GitHub Pages 托管分开，现有网站无需迁移。

本次通过 GitHub API 和原生 Git 重新核实：完整实现已推送至 `feat/english-learning-mvp`，源码提交 `13a5c146fc276b072728c9c32e2dda60ed461e9b`。`main` 仍为初始提交 `b172417`，只有 README；克隆后必须切换开发分支。[PR #1](https://github.com/chrisjack2380/english-learning-website/pull/1) 仍 OPEN、未合并。

[Pages run 38422813178](https://github.com/chrisjack2380/english-learning-website/actions/runs/38422813178) 的 build、deploy、verify-online 三个作业均成功；[CI run 38422825649](https://github.com/chrisjack2380/english-learning-website/actions/runs/38422825649) 的 validate 成功，二者对应上述源码。公开网站本次访问 HTTP 200。本次仅核实已有运行结果，没有重新执行浏览器验收或复查该次线上截图；需要截图时从该 Pages run 的 `pages-online-evidence` 获取，不把下面历史截图当作新版本证据。

本次只补交接文档，不变更产品代码或重新部署应用。下文保留实现与历史记录；其中上一阶段的 SHA、数量和截图不是最新版本证据。迁移后优先核对现状、安装本地依赖、启动网站，再根据用户反馈继续；Windows `E:\Blender` 检查/更新仍待在本机执行，不能声称已经完成。

---

# 当前实现：情境学习体验与 Blender 办公室（2026-10-13）

最高优先级：REQUIREMENTS.md首节。已实现情境回忆替代逐词翻译；35段的表达选择有明确意图和同领域合理对比；车站真实延误广播要求理解行动；半开放非预设表达通过自评可继续，保存自评来源并短复习，不给自动语义满分；只记录实际检查的3个关键词语，其余探索不是掌握。原ID、旧完成和高级课程保留。

过程动态在stage-visuals：家/街道/站内/站台/列车/办公室；其他7个过程阶段使用两个共享原创照片图集、轻量角色动作、状态和暂停。没有批量新页面。

3D实验：scripts/build-office.py→public/models/office.glb（402172字节，81网格，1段人物动画）；src/office-lab.ts与OfficeWorld提供相同词典/回忆/听力/回应流程；真实Raycaster点击、OrbitControls视角、AnimationMixer动画，六键盘入口，模型失败/无WebGL回退和减少动画。Three.js0.186.1 MIT许可附完整副本，3D按需加载。新增备用音频，当前1480段，旧URL保留。详见docs/BLENDER.md。

Windows E:\Blender没有挂载，无本机版本/安装操作。scripts/windows-blender.ps1默认只查版本，-Download解析官网最新x64便携版并SHA256验证，保留旧文件，不执行远程脚本。未在Windows执行测试，官网下载查询在云端403，不能声称已下载/安装最新。候选Skills/MCP仅调研未安装。

当前验证：59项单元与安全扫描通过；最终78项完整生产子路径浏览器全部通过（5.6分钟），含1480段真实音频及三端实际GLB/网格点击、动画、减弱动画、回退、提示证据、非预设输出与草稿重载；类型构建、格式、diff检查通过。此前复习fixture时序已修复；一次产物基础路径混用复测被中止，不作为通过证据。源码最终固定后全量重跑通过。发布与线上验收作业已于2026-10-27核实成功，见顶部交接更新。

本阶段代码已提交、推送和部署，源码13a5c14；下面保留上一阶段验收和发布历史，不能当作本轮结果。分支feat/english-learning-mvp、PR1保持待合并，在线发布仍用现有GitHub Pages；不强推或擅自合并。

---

# 项目交接状态

更新：2026-10-13（Asia/Shanghai）。当前最高优先级是 REQUIREMENTS 的输入先行教学引擎重构。入口：[教学引擎](docs/TEACHING-ENGINE.md) → RULES → AGENTS。用户授权自主实现、测试、推送与GitHub Pages发布，不授权合并PR、强推、删除重要分支。

## 本阶段实现

- 七个生活过程（通勤、超市、餐厅、机场、酒店、看病、办公室），每个五阶段/30词语/10表达，共35阶段与280个场景教学元素。数据/引擎/播放器分离，新增过程不开发独立页面。
- 所有场景默认观察→词汇/表达输入→辨认→听力→填空→跟读/简单回应→反馈复习。复杂自由表达显式可选；原11成人场景、22B2/C1课程、6入门、3基础场景和先修保留。
- 388原创单元与1154合法WordNet英文补充；词/短语/整句词典、个人收藏/摘词、今日新增与学习证据。check-in名词与check in动词分ID，不冒用词义/音标。
- 看过/收藏不授予掌握。含义辨认与自主实践分离；首次正确1天，到期正确3/7/14天，同日未到期重复不延长；错误10分钟，立即改正不擦除短复习。
- 当前过程/步骤与练习证据本地保存、刷新恢复、下一段和下一过程推荐；10/20/30分钟1/2/3小段。旧v1数据和核心32个ID保留，备份剥离未知/私人模型字段。
- 简单审核同义回应可用，不要求目标词；未知自由句不自动判错。join/attend按语境解释。首次辨认/听力/回应表现分别记录，不把改正后结果算首次满分。跟读只记尝试，有支架输出明确标注，不算独立口语。咖啡等短回应依据完整审核同义句认可；保留的基础文字模式遇未覆盖表达时不判语义错误。
- 自动语音/字幕、关闭/重播/0.7倍/中文，1394段固定备用MP3，旧URL保留。虚拟照片九环境共用2.6MB原创AI图集，Pages同源CDN缓存，懒加载/失败文字回退/暂停/减少动画。不是录像、嘴形同步或3D。
- 无AI完整可学，本地需求生成可用默认引导流程；个人模型的安全内存/加密保险箱与高级模式保留，未调用私人Key或付费服务。私人资料不是前提。

## 当前验证状态

54项单元与安全扫描通过；本地70项完整生产子路径浏览器通过（2.5分钟），最终受影响的25项复测（1.3分钟）、咖啡修复4项及图片修复5项复测通过。最终GitHub生产70项（4.2分钟）与实际公开HTTPS同一70项（4.3分钟）全部通过，包含1394段音频。类型构建、格式、diff检查通过。

已部署源码 `1edff3901b64ee71ed76207373cea9c581a815ef`：[Pages run38409978927](https://github.com/chrisjack2380/english-learning-website/actions/runs/38409978927) build/deploy/verify-online全成功；[CI38409991470](https://github.com/chrisjack2380/english-learning-website/actions/runs/38409991470)成功。部署2026-10-13 14:07:56–14:08:02 UTC，线上验收14:08:44–14:13:01 UTC（北京时间22:08–22:13）。公开页面、index-Bt8x02ik.js、index-BO43nWgD.css、life-atlas.png及WordNet JSON均200且字节与验收构建一致。

实际HTTPS证据 pages-online-evidence artifact11822155872（62114007字节，96张截图）已下载并复查；生产证据11820747976，发布产物11820707941。本轮全量语音未发生临时错误重试。上一修复run的1次HTTP503曾按现有有界重试成功，未删检查/绕过TLS。六张文档精选图已替换为该run真实线上截图，不能误标为仅本地。

代码已提交并推送（9644641主重构、4d5e2db咖啡语义修复、1edff39图片优先/加载提示/完整截图修复）；最终文档/证据提交不重发应用，部署源码以以上sha为准。PR仍OPEN待用户合并。

Git仅保留文档引用的六张真实线上精选图（目录output/playwright，来源为上述HTTPS run）；完整96张截图、报告和三端状态保留Actions产物。新生成截图默认忽略，已有历史图不自动替换；新增精选图用git add -f。

## 操作与下一步

Node24/npm、现有React19/TypeScript/Vite/Vitest/Playwright/Lucide，无新增框架或付费依赖。唯一采用Skill为cloud-environment-onboarding:setup。npm test、npm run format:check、VITE_BASE_PATH=/english-learning-website/ npm run test:production；发布后实际公开HTTPS同一套npm run test:online。

临时经核验的eSpeak NG在/tmp/english-voice/run-espeak；新增固定内容运行ESPEAK_BIN=该路径 npm run audio:generate，仅开发需要。Debian官方InRelease/Packages/SHA256已核验，无未知脚本、sudo、TLS绕过或全局修改。重置环境可能需重新取工具；网站运行不需要它。

分支feat/english-learning-mvp，PR #1 https://github.com/chrisjack2380/english-learning-website/pull/1 OPEN，等待用户合并。网站固定 https://chrisjack2380.github.io/english-learning-website/ 。仓库公开，Pages Source=Actions，github-pages允许main与feat分支，无需重问设置/Token。原生Git及无显式Authorization的受支持HTTPS使用平台注入身份；旧CLI显式凭据401不代表全部权限丢失。合并后移除临时feat部署触发。

本阶段核心与线上验收已完成，后续入口是下面列出的扩展。PR由用户决定合并；不得自动合并或强推。

后续：更多原创/合法领域知识、多义词中文覆盖与上下文消歧、真人多口音音频、更多动画、真实麦克风和跨浏览器、可信后端与个性化长期能力路线。当前开放全文语义、发音、模型质量与实机触屏未认证；具体限制见TESTING与AI文档。

## 上一阶段发布历史（不是本轮验收）

## 验证与发布记录

47项单元与安全扫描通过；最终GitHub生产子路径53项（2.3分钟）及实际公开HTTPS同一53项（2.2分钟）全部成功，包含全部604段音频与完整知识学习闭环。类型、格式、diff检查通过。本机保留75张含历史截图，本轮线上73张/HTML报告独立保存在Actions产物；已复查三端效果。

已部署源码93ea6ab62c12ae49d8550fe6a82ee6148b5986b0：[Pages run38315384715](https://github.com/chrisjack2380/english-learning-website/actions/runs/38315384715)的build/deploy/verify-online全成功，常规CI38315391237成功。部署步骤2026-10-12 22:18:27–22:18:33 UTC；实际HTTPS53项步骤22:19:13–22:21:27 UTC（北京时间10月13日06:19–06:21）。页面/JS/CSS均200，index-Y2N-MzLM.js与index-DR5_7zpz.css字节匹配本机dist；WordNet JSON、原创图片和失败过的音频均200且字节匹配。

线上证据pages-online-evidence artifact11776790691（44680916字节）；生产证据11776598301，发布产物11776543511。后续文档/截图提交不会重发应用。

已修复：译文按钮误提交、原生文件框因系统字体变化溢出、直接应用后下一知识衔接、生成场景人物身份一致、动词变形/派生名词的释义边界。早期在线音频检查的503由trace确认来自Varnish/CDN；资源完整，验收保留604段并加入2次临时状态重试及节流，最终完整通过。Codex对话文件加载503经用户重试恢复，未取得具体下载服务日志，不能归因TUN；没有重置代理或索取私人令牌。

分支feat/english-learning-mvp；PR #1 https://github.com/chrisjack2380/english-learning-website/pull/1 OPEN，标题/说明已围绕知识驱动平台更新，等待用户合并；不能擅自合并、强推或删重要分支。

用户已将仓库公开、Pages Source=GitHub Actions，github-pages环境允许main/feat分支，无需重问设置或私人Token。原生Git及不显式加Authorization的受支持HTTPS使用平台注入身份；CLI旧显式GH_TOKEN401不能判定所有权限失效。

网站固定 https://chrisjack2380.github.io/english-learning-website/ 。Pages工作流生产测试、发布、真实HTTPS同一套在线验收；文档/截图单独提交不会重发应用。合并后移除临时feat发布触发。不能用本机通过替代实际线上证据。
