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

## 第二轮：不用云端也不用 Nano 的办法

`dataset-news.json`：16 条说法，101 条真实 Google News RSS 标题（2026-12-25 抓取）。支持 28，反对 18，无关 55，其中 12 条是同名干扰（如 Bytes Technology Group 对字节跳动，小米手机对小米粮食）。标注同样由 Claude 在跑模型之前写好，没有人工复核。

所有阈值只在旧的 `dataset.json` 上定，下面的成绩都来自新集。101 条样本下，几个百分点的差别说明不了什么。

### 只分“相关 / 无关”（全部猜“无关”是 54.5%）

| 模型 | 准确率 | 保留相关 | 排除无关 | 排除同名 | 模型文件（q8） | 许可证 |
|---|---|---|---|---|---|---|
| **multilingual-reranker-small** | **84.2%** | 37/46 | 48/55 | 12/12 | 268 MB | Apache-2.0 |
| embeddinggemma-300m | 80.2% | 42/46 | 39/55 | 12/12 | 309 MB | Gemma |
| multilingual-e5-small | 64.4% | 19/46 | 46/55 | 12/12 | 118 MB | MIT |
| bge-reranker-v2-m3 | 59.4% | 37/46 | 23/55 | 7/12 | 571 MB | Apache-2.0 |

重排模型在浏览器里每条说法约 0.5 秒（4 核 CPU，2 个 WASM 线程，5–8 条标题）。词表另需 34 MB。

### 分“支持 / 反对 / 无关”（全部猜“无关”是 54.5%）

| 方案 | 准确率 | 调阈值后 | 支持/反对弄反（调后） | 下载 | 许可证 |
|---|---|---|---|---|---|
| 重排 + mDeBERTa NLI（浏览器，CPU） | – | 78.2% | 6 | 约 660 MB | Apache-2.0 + MIT |
| Qwen3.5 0.8B | 31.7% | 70.3% | 4 | 约 600 MB | Apache-2.0 |
| LFM2.5 1.2B | 24.8% | 47.5% | 8 | 约 760 MB | LFM 1.0 |
| LFM3 1.7B | 41.6% | 80.2% | 1 | 约 1.1 GB | LFM 1.0 |
| Qwen3.5 2B | 80.2% | 74.3% | 7 | 约 1.4 GB | Apache-2.0 |
| Gemma 4 E2B | 86.1% | 88.1% | 1 | 约 3.1 GB | Apache-2.0 |

生成模型不生成文字，只在一次前向计算后比较 A / B / C 三个字母的分数。准确率在 Node 里用 q4 权重测得（`results-generators.json`）；下载大小是显卡用的 q4f16 文件。没有显卡，所以没有可用的耗时。

## 重新运行

```sh
npm install
npm run eval   # 需要能找到 playwright；结果写入 results-nli.json
node run-local.mjs   # 重排 + NLI；结果写入 results-local.json
```

## 在自己的 Chrome 里跑

1. `npm run build`
2. 打开 `chrome://extensions`，开启开发者模式，点“加载已解压的扩展程序”，选 `dist/`
3. 自动打开的页面用来测重排、NLI 和生成模型（生成模型需要显卡）。跑完点“复制结果”

Gemini Nano 的测试在同一扩展的 `eval.html`。

它直接使用插件现有的 `prompt.js` 和输出格式。与真实插件的区别：没有新闻日期和网页来源评级，也不经过 Chrome 的翻译。
