# infoverify
* 交叉验证（多来源，多引用、跨域相证）
  * 基石知识库（如物理、数学等现代科学文章理论，例子如通信原理）
* 可再现性、可重复性、较高概率重现
  * 过往一致性
  * 经时间验证
* 详细内容或数据证明（多细节、多证据、多量化）

## 开发及本地测试
Chrome 插件（开发者模式加载）在这里：
`apps/infoverify-chrome-extension`

在本机搜索近期新闻标题（来自 GDELT，也可以改用 Google News），并用在本机运行的小模型筛掉无关报道；只列出相关报道和规则评分（交叉验证、来源信誉、内容具体性），不判断真假。来源信誉看当前网页所属的网站和搜到的媒体：先查内置的评级列表，没有再读取网上的最新列表。

插件首发版不需要后端、不需要 API Key，也不需要额外配置。
插件设置页可选择输出语言，当前支持英文、西班牙语、日语和中文。  

打开 Chrome 浏览器扩展管理界面，点击 load unpacked，选择 `apps/infoverify-chrome-extension` 目录即可加载插件。  

## 设计文档
架构图、核查流程和数据存储结构见 [`docs/design.md`](docs/design.md)。

## 后续计划
还没做的改进记在 [`PLAN.md`](PLAN.md)。

## 测试
需要 Node 22 或更新版本，在仓库根目录先运行一次 `npm ci`（只装测试用的内存数据库），再运行 `npm test`，每个 PR 也会自动运行。

## 评测工具
在 `tools/` 下，各目录的 README 或脚本开头写了用法：
- `fact-eval`：挑事实的规则，以及写核查句的模型
- `ocr-eval`：识别图片文字的模型
- `score-check`：真实说法的得分
- `site-ratings`：更新内置的网站评级
- `stance-eval`：筛选和支持/反对标签模型

## 发布
商店说明和隐私说明在 `store/`。

## Milestone
* [ ] Article
* [ ] Audio / Video
