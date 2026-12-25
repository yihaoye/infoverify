# InfoVerify — Chrome 扩展骨架

## 功能
- 在网页上右键 -> `核实选中文本或当前页面`
- 默认搜索 Google News，并用在本机运行的小模型筛掉与说法无关的报道
- 本地模式只列出找到了哪些报道，不判断说法真假；按可重复性、交叉验证、内容具体性三原则给出规则评分
- 可选：给看起来支持或反对说法的标题加标签（默认关闭，需另外下载模型）
- 可重复性会结合打包在插件里的 MBFC 静态数据与 Google News 时间线
- 可选的云端 AI 使用用户自己的 Gemini API key；默认关闭，key 仅保存在本机本地存储中
- 自动打开 Side Panel 展示核验结果
- 设置页可选择输出语言；当前支持英文、西班牙语、日语和中文

## 安装（开发者模式）
1. 打开 Chrome -> `chrome://extensions`
2. 右上角开启「开发者模式」
3. 点击「加载已解压的扩展程序」
4. 选择本目录：
   - `./apps/infoverify-chrome-extension`

## 使用
1. 打开任意网页
2. 右键 -> `核实选中文本或当前页面`
3. 如果你已选中文本：会核实选中文本；否则会使用当前页面正文
4. 在右侧 Side Panel 查看“结论/三原则评分/Google News 交叉验证/AI 评估”

## 说明
- 首发版无需后端，也不需要配置 API Key
- Google News RSS 检索不需要 API Key
- MBFC 数据文件预留在 `src/data/mbfc.json`，后续只需把静态域名信誉表打包进去即可
- 需要 Chrome 138+，不需要独立显卡。相关性筛选模型约 303 MB，支持/反对标签模型约 355 MB，都在侧边栏点击「Download model」从 Hugging Face 下载一次，保存在本机
- 模型未下载或下载失败时，直接显示未筛选的 Google News 结果，侧边栏会说明原因
- 模型版本固定在 `src/panel/modules/model_files.js`，阈值在 `judgement.js`；换模型后要用 `tools/stance-eval/run-extension.mjs` 重新定阈值
- 推理组件（ONNX Runtime Web 等）在 `src/vendor/`，随插件打包
- 不配置 Gemini API key 时，云端 AI 不会运行；本地模式不受影响
- 非英文的说法会用 Chrome 内置翻译译成英文，用来搜索英文新闻并与英文标题比较；翻译不可用时只用原文
