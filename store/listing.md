# 商店说明

发布时填进 Chrome 开发者后台的「Store listing」。英文部分可以直接粘贴。功能、下载大小或发送的数据变了，要一起改这里、[privacy.md](privacy.md) 和 [PRIVACY.md](../apps/infoverify-chrome-extension/PRIVACY.md)。

## 要填的内容

| 栏目 | 填什么 |
|---|---|
| 名称、简介 | 不用填，取自 `manifest.json` 的 `name` 和 `description` |
| Description | 见下一节 |
| Category | News & Weather（和现在一样） |
| Language | English |
| Homepage URL | `https://github.com/yihaoye/infoverify` |
| Support URL | `https://github.com/yihaoye/infoverify/issues` |

## Description

```text
See who else reports a claim before you believe or share it.

Select any text on a web page, right-click it and choose "Fact Check the Info". InfoVerify searches Google News and English Wikipedia, removes articles that are not about the claim, and shows the result right next to the text.

WHAT THE COLOURS MEAN
• Green: several sources report it and at least one clearly says the same, or Wikipedia clearly says the same.
• Red: sources deny it or report the opposite.
• Grey: too few reports, a mixed picture, or no headline that clearly says the same.

Click the mark to see the articles, which of them support or contradict the text, and an evidence score out of 100. The score is based on how many independent sources report it, how reliable those sources usually are, and how concrete the text is.

InfoVerify helps you compare sources. It can be wrong, green is not proof, and the score is not the chance that something is true. Open the articles before you decide.

MORE WAYS TO CHECK
• Text in images: right-click an image, correct the text that was read if needed, then check it.
• While you read (optional, off by default): on websites you add yourself, paragraphs that look like news are checked after they have been on your screen for about 3 seconds.
• History: find, repeat or delete earlier checks. They are saved on your device only, and you can turn saving off.

PRIVACY
• The AI models that compare and read run on your device. No account and no API key needed.
• To find articles, short search queries made from the text are sent to Google News. When you start a check yourself, up to five key words also go to English Wikipedia.
• With automatic checks on, this happens without a click on the websites you added.
• No ads, and your data is not sold.

GOOD TO KNOW
• Needs Chrome 138 or later on a computer.
• After the installation or an update it downloads AI models once (about 577 MB). Until then, results are not filtered. Reading images needs another 31 MB, downloaded when you first use it.
• Works best with English text. Other languages are translated on your device where Chrome's built-in translation is available. The extension itself is in English, Spanish, Japanese and Chinese.
• Chrome asks for access to news.google.com. InfoVerify only reads search results there.

Website reliability ratings come from source lists kept by Wikipedia editors (CC BY-SA 4.0).
```

## 图片

后台现在的截图是旧版侧边栏的，要换掉。至少 1 张，最多 5 张，1280×800 或 640×400。建议依次是：

1. 网页上的绿色标记和展开的小卡片
2. 红色标记和否认它的报道
3. 图片文字识别
4. 历史页
5. 设置页的自动核查

图标 128×128 用 `assets/icon128.png`。小宣传图 440×280 可以不放。

## 发布步骤

1. 运行 `npm test`。
2. 确认 `manifest.json` 的 `version` 比商店里的大。商店里是 0.2.8（2026-12-28 查），现在是 0.3.0，可以直接用。
3. 打包：`git archive --format=zip -o infoverify.zip HEAD:apps/infoverify-chrome-extension`。
4. 上传后填好本页和 [privacy.md](privacy.md) 的内容，再提交审核。
