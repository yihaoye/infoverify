# InfoVerify — Chrome 扩展骨架

## 功能
- 在网页上右键 -> `核实选中文本或当前页面`
- 默认使用 Chrome 内置本地 AI，并结合 Google News 最近新闻做交叉验证
- 本地 AI 会按可重复性、交叉验证、内容具体性三原则评分并给出结论
- 可重复性会结合打包在插件里的 MBFC 静态数据与 Google News 时间线
- 可选的云端 AI 使用用户自己的 Gemini API key；默认关闭，key 仅保存在本机本地存储中
- 自动打开 Side Panel 展示核验结果
- 设置页可选择模型输出语言；当前支持英文、西班牙语、日语和中文输出（中文会在本地翻译层生成）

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
- Google News RSS 检索会自动在本地 AI 分析前执行，不需要 API Key
- MBFC 数据文件预留在 `src/data/mbfc.json`，后续只需把静态域名信誉表打包进去即可
- 本地 AI 需要 Chrome 138+ 和满足[硬件要求](https://developer.chrome.com/docs/ai/get-started)的设备，首次使用前需在侧边栏点击「Download local AI」下载模型
- 设备不支持、模型未下载或下载失败时，仍会给出规则评分和 Google News 结果，侧边栏会说明原因
- 不配置 Gemini API key 时，云端 AI 不会运行；Google News RSS 和本地 AI 仍可独立使用
- 本地 AI 的提示词和模型输入统一使用英文；中文输出由本地翻译层补齐
