# InfoVerify 设计文档

按 1.1.0 版的代码写成。功能和评分细则见[插件 README](../apps/infoverify-chrome-extension/README.md)，对外发送的数据见[隐私说明](../apps/infoverify-chrome-extension/PRIVACY.md)，这里不重复。文中的路径都在 `apps/infoverify-chrome-extension/` 下。

- [1. 总体架构](#1-总体架构)
- [2. 系统设计](#2-系统设计)
- [3. 数据存储设计](#3-数据存储设计)
- [4. 已知限制](#4-已知限制)

改动模块分工、消息或存储结构时，请同时更新本文。

## 1. 总体架构

InfoVerify 是一个 Chrome 插件（Manifest V3），没有自己的服务器，也没有账号。新闻标题由 GitHub Actions 定时收集，放在 GitHub Pages 上，插件下载到用户的电脑里搜索（见 [2.8](#28-新闻标题从哪里来)）；比较和评分也在用户的电脑上完成。用户可以在设置里改用 Google News。

```mermaid
flowchart TB
  subgraph pages["网页（用户正在看的）"]
    marks["标记和小卡片<br/>src/page/ · src/card/"]
    reader["自动核查的阅读计时<br/>src/auto/reader.js"]
    select["选中文字后的按钮<br/>src/select/select_button.js"]
  end

  subgraph own["插件自己的页面"]
    ui["侧边栏 · 历史页 · 设置页 · 欢迎页<br/>src/panel/ · src/history/ · src/options/ · src/welcome/"]
  end

  subgraph bg["后台脚本（service worker）"]
    events["background.js<br/>什么事件启动什么"]
    work["src/background/<br/>核查状态、标记、菜单、模型、恢复"]
    events --> work
  end

  subgraph off["offscreen document（隐藏页面）"]
    jobs["任务队列<br/>src/offscreen/"]
    analysis["核查流程<br/>src/modules/analysis.js"]
    workers["Web Worker<br/>运行本机模型和图片识别"]
    jobs --> analysis --> workers
    jobs -- "读图片" --> workers
  end

  storage[("chrome.storage<br/>设置、进行中的状态")]
  database[("IndexedDB<br/>核查历史")]
  cache[("Cache Storage<br/>模型文件、网站评级、近期标题")]

  subgraph net["外部服务"]
    news["GitHub Pages<br/>近期和旧的新闻标题"]
    google["Google News RSS<br/>只在用户选用时"]
    wiki["维基百科<br/>英文和文字的语言"]
    meta["Wikimedia<br/>网站评级列表"]
    hf["Hugging Face<br/>模型文件"]
  end

  marks <-- "消息" --> events
  reader <-- "消息" --> events
  select -- "消息" --> events
  ui <-- "消息" --> events
  work <-- "消息" --> jobs
  work <--> storage
  work <--> database
  ui <--> storage
  database --> ui
  off <--> cache
  off <--> net
```

### 各部分的分工

| 部分 | 负责什么 | 为什么放在这里 |
|---|---|---|
| 后台脚本 | 接收右键菜单、消息和安装等事件，保存核查状态，通知网页更新 | 只有它能收到这些事件。Chrome 会在它空闲时关掉它，所以状态都写进存储，不放在内存里 |
| offscreen document | 排队执行核查，下载模型，读图片 | 核查和下载的时间比后台脚本能存活的时间长；解析 RSS 需要 `DOMParser`，后台脚本里没有 |
| Web Worker | 运行 ONNX 模型 | 计算量大，不能卡住排队和消息。每个模型一个，图片识别的两个模型共用一个 |
| 网页里的脚本 | 画标记和卡片，记录阅读时间 | 只负责显示，不做判断。卡片放在封闭的 shadow root 里，网页读不到结果 |
| 插件页面 | 侧边栏、历史、设置、欢迎 | 直接读存储来显示；启动或删除核查仍然通过后台脚本 |

offscreen document 里只能用 `chrome.runtime`，不能用 `chrome.storage`。所以设置随任务一起发过去（`getCheckSettings`），进度和结果用消息发回来，由后台脚本保存。

## 2. 系统设计

### 2.1 一次手动核查

从右键菜单开始，或点选中文字后出现的“Check”按钮（`CHECK_SELECTION`），之后的流程一样。

```mermaid
sequenceDiagram
  actor user as 用户
  participant page as 网页（标记和卡片）
  participant bg as 后台脚本
  participant store as chrome.storage
  participant osd as offscreen document
  participant net as 标题网站、维基百科

  user->>bg: 选中文字，右键核查
  bg->>bg: 用文字算出编号 runId
  bg->>page: 注入脚本，标成黄色
  bg->>store: 查这个编号
  alt 已有结果，而且还在有效期内
    store-->>bg: 已有结果
    bg->>page: CARD_VIEW（直接显示）
  else 没有，或已经过期
    bg->>store: 写入进行中的状态
    bg->>osd: RUN_CHECK（文字和设置）
    osd->>osd: 排队，用户自己的排在自动核查前面
    osd->>net: 取还没有的标题，查维基百科
    net-->>osd: 标题、维基百科词条
    osd->>osd: 在本机搜索标题
    loop 每进入一个阶段
      osd->>bg: CHECK_UPDATE（stage）
      bg->>store: 更新状态
      bg->>page: CARD_VIEW（进度）
    end
    osd->>bg: CHECK_UPDATE（done 和结果）
    bg->>store: 移到历史
    bg->>page: CARD_VIEW（变成绿、红或灰）
  end
  user->>page: 点标记，看卡片
```

### 2.2 核查流程

入口是 `src/modules/analysis.js` 的 `runAnalysis`。

```mermaid
flowchart TB
  input["选中的文字"] --> lang["识别语言，非英文时逐句译成英文<br/>language.js"]
  lang --> facts["挑出能查证的事实<br/>facts.js · dates.js"]
  facts --> search["用事实搜索近两周的标题<br/>news_search.js · keywords.js · src/headlines/"]
  facts --> point["长文：分别搜索几句，<br/>选报道最多的那一句<br/>statement.js"]
  facts --> wiki["右键核查：找维基百科里<br/>最接近的一句<br/>wikipedia.js"]
  search --> filter["模型筛掉无关的报道<br/>judgement.js"]
  point --> filter
  point -. "长文用选出的那句" .-> wiki
  filter -. "说同一件事的不到 3 家媒体：<br/>再搜旧标题" .-> older["旧标题<br/>archive.js"] -.-> filter
  filter --> stance["模型判断标题支持还是反对<br/>judgement.js"]
  wiki --> stance
  stance --> rate["给网站评级<br/>site_rating.js"]
  rate --> score["三项评分和总评分<br/>scoring.js · weights.js"]
  score --> result["结果 result"]
  result --> back["引用的内容译成用户的语言<br/>language.js"]
  back --> outcome["显示时算出颜色<br/>outcome.js"]
```

- **所有语言走同一条流程。** 只在进和出两处翻译，中间只处理英文。唯一的不同是也搜文字本身语言的新闻和维基百科，找到的标题译成英文后和英文标题一样处理。不能翻译的文字不搜索，结果写明原因（`untranslated`）。
- **缺少模型时也能用。** 手动核查的结果会在模型下载完后自动补查。筛选模型没有下载好时，直接列出搜索的结果，不评分，显示灰色。支持/反对模型没有下载好时，能评分，但不会变绿或变红。
- **部分搜索失败时说明不完整。** 只要有一次搜索失败（例如下载不到标题，或被 Google News 限流），结果就带 `incomplete`：颜色按已找到的报道算，卡片写明可能漏掉报道，再次核查时重新搜索，不沿用这个结果。
- **不影响结果的计算不做。** 长文先选句子，只有选出的句子找到的媒体不足以评分时，才再按规则筛一遍来比较；标题已经能判断支持或反对时，不再反方向比较。2026-12-30 用 22 段文字、同样的搜索结果比较，改前改后的结果完全相同。
- **语言识别有两种。** 优先用 Chrome 的 `LanguageDetector`。它还没下载时，由后台脚本用 `chrome.i18n.detectLanguage` 猜（offscreen document 里没有这个接口），只认它有把握的西班牙文、法文、德文、葡萄牙文和意大利文，因为它会把名字多的英文短句认成别的语言。
- **颜色不存进结果。** 保存的是报道和评分，颜色和有效期每次由 `outcomeOf`、`expiryOf` 现算。改了颜色规则后，旧记录会按新规则显示，不用迁移数据。
- **阈值和权重只写在一处。** 权重和颜色的界限在 `weights.js`，模型的阈值在 `judgement.js`。

### 2.3 核查的状态

```mermaid
stateDiagram-v2
  state "loading · waiting（排队）" as waiting
  state "loading · 执行中" as running
  state "done · 有结果" as done
  state "done · failed" as failed

  [*] --> waiting: 前面还有别的核查
  [*] --> running: 没有别的核查
  waiting --> running
  running --> done: 查完
  running --> failed: 出错，或超过 3 分钟
  running --> waiting: 意外中断，重新排队
  waiting --> failed: 执行中第二次意外中断
  waiting --> [*]: 用户停止
  running --> [*]: 用户停止
  done --> waiting: 重新核查
  failed --> waiting: 重新核查
```

执行中的 `stage` 依次是 `prepare`、`news`、`refining`（只有长文：找出要核查的句子）、`filtering`、`labeling`。没有内容要处理的阶段会跳过。

**中断后恢复**（`src/background/recovery.js`）：offscreen document 工作时和后台脚本保持一条连接。连接断开或后台脚本重新启动时，后台脚本问它手上还有哪些核查，存储里有而它没有的就重新排队。只是在排队的核查不算中断次数。

### 2.4 自动核查

默认关闭，只在用户添加的网站上运行。

1. `reader.js` 在网页里计时。一段文字在屏幕上停留 3 秒后，把它发给后台脚本（`AUTO_READ`）。
2. offscreen document 先把其他语言的段落译成英文（和核查时同一段代码，`prepareEnglishAnalysisInput`），`choose.js` 再按内容打分，不像新闻的不搜索（`CHOOSE`）。标记和记录仍用原文。Chrome 的翻译没下载时，直接给原文打分，但不跳过，下载后再查。
3. `auto_check.js` 先看有没有可以沿用的结果，再检查频率限制（`limits.js`）：两次至少间隔 5 秒，每小时最多 100 次，最多 3 个没查完的。一小时内第 1、2 次搜索失败（下载不到标题，或被 Google News 拒绝）时暂停 2、5 分钟，之后每次 15 分钟；一次都没回应时直接 15 分钟。用户自己发起的核查被拒绝也算。没在查时，图标和侧边栏的开关下面写明原因和恢复时间（`readStatus`）。
4. `byline.js` 用筛选相关报道的模型（offscreen 里，`IS_BYLINE`）认出署名、发布时间这类不是正文的文字，跳过，不搜索也不标记，也不占次数。模型出错时照常核查。
5. 通过后走同一套核查流程，但不查维基百科，也不带网页标题。

### 2.5 图片文字

右键图片后，`src/page/image.js` 取得图片，offscreen document 里的两个模型先找出文字行，再逐行识别（`src/ocr/`）。用户确认或修改文字后，才作为一次普通核查开始。图片本身不保存。

### 2.6 消息

全部用 `chrome.runtime.sendMessage` 或 `chrome.tabs.sendMessage`，`type` 如下。

| 方向 | 消息 |
|---|---|
| 网页、卡片 → 后台 | `CARD_READY`、`CHECK_AGAIN`、`IGNORE_CHECK`、`CHECK_IMAGE_TEXT`、`OPEN_SETTINGS`；选中文字后的按钮和欢迎页：`CHECK_SELECTION`；自动核查：`AUTO_START`、`AUTO_READ`（这两个有回答） |
| 侧边栏 → 网页 | `READER_STATUS`：阅读计时有没有在运行，跳过了几段 |
| 插件页面 → 后台 | `CHECK_AGAIN`、`DELETE_CHECKS`、`ADD_MODEL`、`REMOVE_MODEL`、`DOWNLOAD_MISSING_MODELS` |
| 后台 → 网页、卡片 | `CARD_VIEW`、`CHECKS_GONE`、`SELECT_BUTTON_OFF`；只发给欢迎页：`MARK_SELECTION` |
| 后台 → offscreen | `RUN_CHECK`、`STOP_CHECKS`、`READ_IMAGE`、`DOWNLOAD_MODEL`、`DELETE_MODEL`、`LIST_CHECKS`、`LIST_DOWNLOADS`；有回答的：`CHOOSE`、`IS_BYLINE` |
| offscreen → 后台 | `CHECK_UPDATE`、`IMAGE_UPDATE`、`MODEL_DOWNLOAD` |

### 2.7 权限

| 权限 | 用途 |
|---|---|
| `contextMenus` | 右键菜单 |
| `storage` | 设置和进行中的状态 |
| `activeTab`、`scripting` | 右键或点图标后，读取当前网页的网址，画标记和卡片 |
| `sidePanel` | 点图标后在侧边栏列出本页的核查 |
| `offscreen` | 在后台执行核查 |
| 可选：`https://news.google.com/*` | 用户在设置里选用 Google News 时才申请 |
| 可选：`*://*/*` | 自动核查：用户添加一个网站时，只申请那一个网站。“Check”按钮：用户开启时，申请所有网站 |

### 2.8 新闻标题从哪里来

```mermaid
flowchart LR
  gdelt["GDELT Article List<br/>公开的静态文件，每分钟一份"]
  subgraph actions["GitHub Actions（tools/headline-index/）"]
    recent["recent.mjs<br/>每 3 小时"]
    archive["archive.mjs<br/>每周"]
  end
  subgraph sites["GitHub Pages，两个网站"]
    lists["infoverify-headlines<br/>近 14 天，10 种语言，每 3 小时一个文件"]
    old["infoverify-headlines-archive<br/>英文：近 60 天全部网站，<br/>近 440 天有评级的网站"]
  end
  subgraph browser["用户的浏览器"]
    store["store.js<br/>整份下载，存在本机"]
    find["search.js<br/>在本机搜索"]
    piece["archive.js<br/>只取需要的几块"]
    store --> find
  end
  gdelt --> recent --> lists -- "核查时，只下载没有的" --> store
  gdelt --> archive --> old -- "近期说同一件事的不到 3 家媒体时" --> piece
```

- **为什么这样做。** 直接搜 Google News 需要安装时的权限提示，会被限流，条款也不允许。换来源前后的准确率、速度和下载量见 `tools/headline-index/README.md`。
- **近期标题在本机搜。** 只在核查时下载，不用就不下载；只下载英文和文字本身的语言。每个文件写好后不再改，所以每次只补新的。索引 `index.json` 每 3 小时最多看一次。搜索用 BM25，不建索引，读进内存后空闲 2 分钟就放掉。
- **旧标题留在网站上。** 约 660 MB（GitHub Pages 最多 1 GB，所以更早的只留有评级的网站），不可能整份下载。每个词记着哪些标题含有它，按词分成 2048 个文件；标题每 256 条一块。一次查找先取几个词的文件，算出最相关的几条，再用 HTTP Range 只取那几块。每次更新都放进新的文件夹，正在进行的查找不会读到两个版本混在一起的数据。
- **收集程序不需要数据库。** 它先读网站上已有的文件，只向 GDELT 要缺的那几段。漏跑几次，下一次会自动补上；网站清空了，也会从 GDELT 重新收集。
- **为什么是两个网站。** 近期标题每天更新 8 次，只有约 130 MB；旧标题一周一次，约 660 MB。分开后不用每次重新上传旧标题，其中一个出问题也不影响另一个。每个网站是一个仓库，里面只有一个定时任务，调用本仓库的 `.github/workflows/headlines.yml`。
- **GDELT 停更时。** 12 小时没有新标题，定时任务就报错，GitHub 会发邮件；标题停在一天以前时，卡片写明最新的新闻到哪一天。
- **两种来源的接口相同。** `headlines.js` 和 `google_news.js` 都回答 `{ items, errorMessage }`，`news_search.js` 按设置选一个，后面的流程不知道用的是哪一个。

## 3. 数据存储设计

插件没有服务器端的数据。数据放在浏览器提供的几个地方。历史用 IndexedDB，其他都是键值形式：

| 位置 | 放什么 | 保留多久 |
|---|---|---|
| `chrome.storage.sync` | 语言设置 | 一直保留，随 Chrome 账号同步 |
| `chrome.storage.local` | 其他设置、没查完的核查 | 直到查完或卸载插件 |
| IndexedDB | 历史 | 默认 30 天，或者到删除、超过上限、卸载插件为止 |
| `chrome.storage.session` | 进行中的状态、不保存的结果 | 关闭浏览器就清空。Chrome 把它放在内存里，不写入硬盘 |
| Cache Storage | 模型文件、网站评级列表、近期标题 | 模型可以在设置里删除；标题过了 14 天就删除；卸载插件时全部清除 |
| 内存（offscreen document） | 搜索结果、模型输出的缓存 | 搜索结果 15 分钟；offscreen document 空闲 15 分钟后关闭，全部清空 |

### 3.1 结构图

图里的“表”是同一类记录，线表示它们用同一个 `runId`，不是数据库外键。

```mermaid
erDiagram
  CHECK ||--|| INPUT : "input"
  CHECK ||--o| RESULT : "result，查完才有"
  RESULT ||--|| COVERAGE : "coverage"
  RESULT ||--o{ EVIDENCE : "evidence"
  PENDING |o--o| CHECK : "同一个 runId"
  PENDING ||--|| INPUT : "input"
  IMAGE |o--o| CHECK : "确认文字后变成核查"

  CHECK {
    string runId PK "session 里的键是 check:runId"
    string state "loading 或 done"
    number startedAt "毫秒时间戳"
    boolean isAuto "是否自动核查"
    boolean isIgnored "用户忽略了：不标记，也不自动再查"
    string_array pages "还在哪些网页读到，最多 20 个"
    string pageTitle "网页标题，只给历史页用。自动核查才有，因为它的 input.title 特意留空"
  }
  INPUT {
    string selectionText "被核查的文字"
    string url "所在网页"
    string title "网页标题"
    boolean edited "用户改写过，或来自图片"
    string original "改写前选中的文字"
  }
  RESULT {
    number overall_score "0 到 1，不评分时为 null"
    object rule_scores "三项评分"
    object score_details "每项的得分原因"
    object reputation "来源信誉的依据"
    string checked "长文实际核查的句子"
    string_array excerpts "页面上标深色的部分"
    string_array facts "挑出的事实"
    string news_query "用过的搜索词"
  }
  COVERAGE {
    number related "相关报道数"
    number publishers "媒体数"
    number supportingPublishers "支持的媒体数"
    number denyingPublishers "否认的媒体数"
    boolean inWikipedia "维基百科有同样的说法"
    boolean filtered "是否经过模型筛选"
    boolean labeled "是否判断过支持或反对"
    string reason "没搜成或没筛选的原因"
    string translationPending "还要下载的语言包"
    boolean opinion "主要是观点"
    boolean incomplete "有的搜索失败，可能漏掉报道"
    string newsUntil "标题停更时，最新的新闻到什么时候"
  }
  EVIDENCE {
    string title "报道标题"
    string url "链接"
    string byline "媒体和日期"
    string stance "support、contradict、related、irrelevant"
  }
  PENDING {
    string runId PK "键是 pending:runId"
    number startedAt
  }
  IMAGE {
    string runId PK "键是 image:runId"
    string state "reading、ready、failed"
    string text "认出的文字"
    boolean isPart "是否只读到一部分"
    object input "只有 url 和 title"
  }
```

没查成时，`result` 只有 `{ failed: true, summary }`。

### 3.2 键一览

**`chrome.storage.sync`**

| 键 | 类型和默认值 | 说明 |
|---|---|---|
| `outputLanguage` | 字符串，`"auto"` | `auto`、`en`、`es`、`ja`、`zh` |

**`chrome.storage.local`**

| 键 | 类型和默认值 | 说明 |
|---|---|---|
| `keepHistory` | 布尔，`true` | 是否保存历史 |
| `historyDays` | 数字，`30` | 核查保留几天：7、30、90，0 是不按时间删除 |
| `filterDeleted` | 布尔，`false` | 用户删除了新闻模型，不再自动下载 |
| `googleNews` | 布尔，`false` | 改为搜索 Google News。还要有它的权限才生效 |
| `selectButton` | 布尔，`false` | 是否显示选中文字后的按钮。还要有所有网站的权限才生效 |
| `selectUsed` | 数字，`0` | 点过几次选中文字后的按钮。3 次以后按钮只显示图标 |
| `autoSites` | 字符串数组，`[]` | 开了自动核查的网站，例如 `bbc.com`，包含子域名 |
| `pending:<runId>` | 对象 | 手动核查没查完时的简短记录，重启浏览器后据此继续；查完就删除 |

**IndexedDB**，数据库 `infoverify`，表 `checks`（`src/modules/saved_checks.js`）

| 字段 | 索引 | 说明 |
|---|---|---|
| `runId` | 主键 | |
| `pages` | `page`，每个网址一项 | 读到这段文字的网址，去掉 `#` 后面的部分。查一个网页的核查时不用读全部 |
| `startedAt` | `time` | 开始核查的时间 |
| `kind`、`startedAt` | `kindAndTime` | `own`（手动）或 `auto`。各最多 1000 条，超过时删最旧的 |
| `check` | | 查完的核查 |

不放在 `chrome.storage.local`，因为它最多 10 MB。一条核查平均约 8 KB（9 条真实核查），放到 1304 条就满了，而且找一个网页的核查要读出全部：1000 条约 210 毫秒，IndexedDB 用索引约 1 毫秒（在 Chromium 里测的，2026-12-28）。IndexedDB 不需要新权限。改动后用 `BroadcastChannel` 通知历史页和侧边栏。

**`chrome.storage.session`**

| 键 | 类型 | 说明 |
|---|---|---|
| `check:<runId>` | 对象 | 进行中的核查，以及不保存进历史的结果（最多 50 条） |
| `image:<runId>` | 对象 | 正在读或等用户确认的图片文字，最多 20 条 |
| `modelDownloads` | 对象，按模型 | `{ state, percent }`，`state` 是 `running`、`done`、`failed` 或 `deleted` |
| `autoState` | 对象 | 自动核查的限制：`started`（一小时内的开始时间）、`refused`（一小时内有搜索被拒绝的时间）、`pausedUntil`、`known`（查过的编号，最多 300 个，用户删除后不再自动查） |
| `translationPending` | 字符串 | 设置页要提示下载的语言包 |

进行中的核查另外有 `stage`、`tabId`、`otherTabs`、`isPrivate`、`restarts`。这些只在进行中有用，写进历史前会去掉。

**Cache Storage**

| 缓存名 | 内容 | 更新和清理 |
|---|---|---|
| `infoverify-models` | 模型文件，键是固定了版本的 Hugging Face 地址 | 完整下载后才保存。插件更新时删除不再使用的版本 |
| `infoverify-headlines` | 近 14 天的标题（英文约 37 MB）和索引 | 核查时更新，索引不再提到的文件马上删除 |
| `infoverify-site-lists` | 解析过的网站评级列表和 `savedAt` | 超过 7 天重新下载，失败时继续用旧的 |

另外，`src/data/site_ratings.json` 是随插件打包的评级列表，只读。先查它，没有找到才用在线列表。

### 3.3 编号 `runId`

| 来源 | 编号 |
|---|---|
| 选中的文字、自动核查 | `t-` 加上文字去掉空白后 SHA-256 的前 16 字节（十六进制） |
| 无痕窗口里选中的文字 | `p-` 加上同样的哈希，和普通窗口分开 |
| 图片里的文字 | 随机 UUID |

同一段文字因此只有一条记录，换个网页也能找到。再次读到时只在 `pages` 里加上网址。

### 3.4 一条核查存在哪里

```mermaid
flowchart LR
  start["开始核查"] --> live[("session<br/>check:")]
  start -- "手动，而且允许保存" --> pending[("local<br/>pending:")]
  live -- "查完，而且允许保存" --> saved[("IndexedDB<br/>checks")]
  live -- "无痕窗口，或关闭了历史" --> stay["留在 session，<br/>关闭浏览器就清空"]
  pending -- "查完" --> gone["删除"]
  pending -- "重启浏览器" --> live
  saved -- "到期、超过 1000 条，或用户删除" --> gone
```

- **读取**：先看 session，再看 IndexedDB。重新核查时两边都有，以 session 为准。
- **写入**：核查记录由后台脚本写，通过 `src/background/order.js` 一个接一个执行，避免两次更新互相覆盖。设置由设置页、欢迎页或后台脚本直接写。
- **空间不足**：写入 IndexedDB 失败时，结果留在 session，卡片仍能显示，关闭浏览器后丢失。
- **到期删除**：`removeOldChecks`（`src/background/checks.js`）在后台脚本每次启动时执行。它空闲时会被 Chrome 停掉，打开下一个网页时又启动，所以没有用定时器，也不用申请 `alarms` 权限。按 `startedAt` 算，重新核查会重新计时；没查完的也一样到期删除。在设置里改短时马上执行，如果会删掉记录，设置页先说明条数并让用户确认。
- **关闭历史**：只是不再保存新的，已有的记录照样到期删除，也可以在历史页删除。
- **删除**：同时删除 session、local 和 IndexedDB 里的记录，停止还在进行的核查，并去掉已打开网页上的标记。

### 3.5 版本升级

记录里没有版本号。升级时由 `background.js` 的 `onInstalled` 处理旧数据，每一步重复执行也没有问题：

| 函数 | 做什么 |
|---|---|
| `moveSavedChecks` | 把 0.3.0 存在 `chrome.storage.local` 的历史搬进 IndexedDB。最先执行，后面几步才找得到 |
| `removeCloudMode` | 删除云端模式的密钥和设置，把当时的结果改成“可以重新核查” |
| `giveTextIds` | 把旧的随机编号改成文字的哈希，相同文字只留最新一条 |
| `removeOldSettings` | 删除不再使用的设置 |
| `removeOutdatedFiles` | 删除旧版本的模型文件 |

结果里新增的字段，旧记录可能没有。读取时要有默认算法，例如 `outcome.js` 的 `denyingCount` 和 `supportingCount`。

## 4. 已知限制

- **只看标题。** 核查不读报道正文，标题没写的细节无法印证。
- **标题没有收全。** 没有路透社、美联社、CNN、纽约时报、华盛顿邮报、彭博社和《华尔街日报》自己网站上的标题，多数辟谣网站也没有。刚发生的新闻常要 2 小时以上才会出现。
- **旧新闻找得少一些。** 两周到两个月前的真新闻，变绿的约为 Google News 的三分之二；日语新闻差得更多（`tools/headline-index/README.md`）。
- **旧新闻只有英文。** 两周以前的事，其他语言只能靠英文报道。
- **没有备用的来源。** 下载不到标题时用本机已有的；一点都没有时，核查显示没查成。
- **一次只查一条。** 核查共用本机模型，排队时后面的要等。
- **历史只在本机。** 不同步，也不能导出，卸载插件后就没有了。
- **记录没有版本号。** 目前靠判断字段是否存在来兼容旧记录。以后要改已有字段的含义时，应先加上版本号。
