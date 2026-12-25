# 立场判断对比：NLI 小模型 vs Gemini Nano

比较“新闻标题支持、反对、还是与说法无关”这一步，换模型后准不准、快不快。只用于测试，不会打包进上架的插件。

## 数据

`dataset.json`：22 条说法（英文 11，中文 11），94 条标题。支持 20，反对 33，无关 41。

- 标题是真实网页标题，2026-12-25 通过网页搜索收集，附原链接；不是从 Google News RSS 抓的。
- 说法是 Claude 写的，有真有假。
- 标注是 Claude 只看标题、在运行任何模型之前写的，**还没有人工复核**。带 `note` 的 9 条是有争议的。
- 中文内容的英文版也是 Claude 翻译的，不是 Chrome Translator 的输出。

## NLI 结果

浏览器内实测（Chromium 159，4 核 CPU，2 个 WASM 线程，无 GPU，q8 压缩版）。全部猜“无关”的准确率是 43.6%。

| 模型 | 输入 | 准确率 | 找出支持 | 找出反对 | 无关误当证据 | 支持/反对弄反 | 每条说法耗时 | 模型文件 + 词表 | 许可证 |
|---|---|---|---|---|---|---|---|---|---|
| multilingual-MiniLMv2-L6 | 原文 | 43.6% | 0% | 9% | 3 | 0 | 69 ms | 107 + 17 MB | MIT |
| multilingual-MiniLMv2-L6 | 英文 | 44.7% | 0% | 9% | 2 | 0 | 60 ms | 同上 | MIT |
| mDeBERTa-v3-base-2mil7 | 原文 | 53.2% | 15% | 21% | 1 | 0 | 524 ms | 339 + 16 MB | MIT |
| mDeBERTa-v3-base-2mil7 | 英文 | 50.0% | 15% | 15% | 2 | 0 | 531 ms | 同上 | MIT |
| nli-deberta-v3-xsmall | 英文 | 47.9% | 30% | 73% | 26 | 1 | 159 ms | 87 + 9 MB | Apache-2.0 |
| DeBERTa-v3-base-mnli-fever-anli | 英文 | 54.3% | 50% | 55% | 18 | 3 | 561 ms | 244 + 9 MB | MIT |

耗时是一条说法的全部标题（2–5 条）一起算的中位数。许可证是原模型页面写的；MiniLM 的 ONNX 转换版页面没有写。

不压缩（fp32，Node 里逐条运行）的准确率：MiniLM 48.9% / 52.1%（原文 / 英文），mDeBERTa 58.5% / 59.6%，xsmall 51.1%（英文），fever-anli 64.9%（英文，739 MB）。前三个模型用 Python 的 onnxruntime + tokenizers 复算，结果一致。

## 重新运行

```sh
npm install
npm run eval   # 需要能找到 playwright；结果写入 results-nli.json
```

## 在自己的 Chrome 里跑 Gemini Nano

1. `npm run build`
2. 打开 `chrome://extensions`，开启开发者模式，点“加载已解压的扩展程序”，选 `dist/`
3. 在自动打开的页面点“运行 Gemini Nano”，完成后点“复制结果”

页面直接使用插件现有的 `prompt.js` 和输出格式。与真实插件的区别：没有新闻日期和网页来源评级，也不经过 Chrome 的翻译。
