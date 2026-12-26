# InfoVerify — Chrome 扩展骨架

## 功能
- 选中网页文字后右键 -> `Fact Check the Info`，结果以小卡片显示在选中文字旁边：找到几篇相关报道、总评分和三项评分；点开每一项可以看得分原因，交叉验证里还有前 3 条报道
- 默认搜索 Google News，并用在本机运行的小模型筛掉与说法无关的报道
- 本地模式只列出找到了哪些报道，不判断说法真假；按可重复性、交叉验证、内容具体性三原则给出规则评分
- 可选：给看起来支持或反对说法的标题加标签（默认关闭，打开后另外下载模型）
- 可重复性会结合打包在插件里的 MBFC 静态数据与 Google News 时间线
- 可选的云端 AI 使用用户自己的 Gemini API key；默认关闭，key 仅保存在本机本地存储中
- 点开卡片上的「全部报道」可以看所有结果，包括被筛掉的
- 点击插件图标打开设置页：输出语言、分析模式、模型下载状态、翻译
- 设置页可选择输出语言；当前支持英文、西班牙语、日语和中文

## 安装（开发者模式）
1. 打开 Chrome -> `chrome://extensions`
2. 右上角开启「开发者模式」
3. 点击「加载已解压的扩展程序」
4. 选择本目录：
   - `./apps/infoverify-chrome-extension`

## 使用
1. 打开任意网页
2. 选中一段文字，右键 -> `Fact Check the Info`（首次使用时允许访问 Google News）
3. 在文字旁边的小卡片里看结果；按 Esc、点 × 或点卡片外面即可关闭
4. 点开评分或「全部报道」看细节

## 说明
- 总评分（依据评分）= 交叉验证 50% + 可重复性 30% + 具体性 20%，权重在 `src/modules/weights.js`。它衡量报道和细节是否充分，不是“为真的概率”。相关报道来自不足 2 家媒体，或结果未经筛选时，不评分
- 标题里有“辟谣”“fact check”等字样的报道按反对计分（`src/modules/judgement.js`）。只是报道了相反事实的文章识别不出来，除非打开支持/反对标签
- 改计分后运行 `node tools/score-check/run.mjs`（仓库根目录），看真实说法的得分变化
- 小卡片不需要“读取所有网站数据”的权限：右键时 Chrome 只临时授予当前页面的访问权（`activeTab` + `scripting`）。Chrome 自带页面和 Chrome 商店不能插入卡片，会用一个小窗口显示同样的内容；在 PDF 里卡片显示在右上角
- 核查在后台的 offscreen document（`src/offscreen/`）里运行，状态存在 `chrome.storage.session`；卡片（`src/card/`）只负责显示
- 首发版无需后端，也不需要配置 API Key
- Google News RSS 检索不需要 API Key
- MBFC 数据文件预留在 `src/data/mbfc.json`，后续只需把静态域名信誉表打包进去即可
- 需要 Chrome 138+，不需要独立显卡。相关性筛选模型约 303 MB，支持/反对标签模型约 355 MB，都从 Hugging Face 下载一次，保存在本机。前者在安装或更新插件后自动下载，后者在设置里打开标签后下载
- 模型还没下载好或下载失败时，直接显示未筛选的 Google News 结果，卡片会说明原因；浏览器启动、核查和打开设置页时会自动重试
- 模型版本固定在 `src/modules/model_files.js`，阈值在 `judgement.js`；换模型后要用 `tools/stance-eval/run-extension.mjs` 重新定阈值
- 推理组件（ONNX Runtime Web 等）在 `src/vendor/`，随插件打包
- 不配置 Gemini API key 时，云端 AI 不会运行；本地模式不受影响
- 非英文的说法会用 Chrome 内置翻译译成英文，用来搜索英文新闻并与英文标题比较；翻译不可用时只用原文。语言包通常要在设置页点一次「Download」才会下载
