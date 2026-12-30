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
InfoVerify helps you fact-check what you read: see who else reports a claim before you believe or share it.

Select a sentence on a web page and click the "Check" button next to it (turn it on once, on the welcome page), or right-click and choose "Check with InfoVerify". InfoVerify searches recent news headlines and Wikipedia, removes articles that are not about the claim, and shows the result right next to the text.

WHAT THE COLOURS MEAN
• Green: several sources report it and at least one clearly says the same, or Wikipedia clearly says the same.
• Red: sources deny it or report the opposite.
• Grey: too few reports, a mixed picture, or no headline that clearly says the same.

Point at the marked text for the result in one sentence and the most telling headline. Click it to see the articles, which of them support or contradict the text, and an evidence score out of 100. The score is based on how many independent sources report it, how reliable those sources usually are, and how concrete the text is.

InfoVerify helps you compare sources. It can be wrong, green is not proof, and the score is not the chance that something is true. Open the articles before you decide.

MORE WAYS TO CHECK
• Text in images: right-click an image, correct the text that was read if needed, then check it.
• While you read (optional, off by default): on websites you add yourself, paragraphs that look like news are checked after they have been on your screen for about 3 seconds.
• The side panel, opened with the InfoVerify icon, lists the checks of the page and turns automatic checks on or off for its website.
• Ignore: remove a mark you do not need, and that text is left alone.
• History: find, repeat or delete earlier checks. They are saved on your device only and deleted after 30 days, or when you choose. You can turn saving off.

PRIVACY
• The AI models that compare and read run on your device. No account and no API key needed.
• News is searched for on your device, in lists of headlines that the extension downloads. For older news it fetches only the parts it needs, which can give the website a hint of what the text is about. You can choose Google News in Settings instead; short search queries are then sent to Google. When you start a check yourself, up to five key words also go to English Wikipedia and, for text in some other languages, to the Wikipedia in that language.
• The "Check" button is optional. Chrome asks for access to all websites when you turn it on, because it has to appear there. It sends nothing until you click it.
• With automatic checks on, this happens without a click on the websites you added.
• No ads, and your data is not sold.

GOOD TO KNOW
• Needs Chrome 138 or later on a computer.
• After the installation or an update it downloads AI models once (about 577 MB). Until then, results are not filtered. Reading images needs another 31 MB, downloaded when you first use it.
• Works best with English text. Text in other languages is first translated on your device, so it can only be checked where Chrome's built-in translation is available. The extension itself is in English, Spanish, Japanese and Chinese.
• With the first check it downloads the headlines of about the last 14 days (about 37 MB), then about 2.6 MB for each day, only when you use it.
• The headlines come from the GDELT Project (www.gdeltproject.org). They do not include every publisher, and very recent news can be missing for some hours.

Website reliability ratings come from source lists kept by Wikipedia editors (CC BY-SA 4.0).
```

## 图片

都在 [images/](images/)，尺寸已经合乎要求。后台现在的截图是旧版侧边栏的，先删掉，再按编号上传：

| 文件 | 放在哪里 |
|---|---|
| `1-widely-reported.png` 到 `5-history.png` | Screenshots，1280×800 |
| `promo-small-440x280.png` | Small promo tile |
| `promo-marquee-1400x560.png` | Marquee promo tile，可以不放 |

图标用 `assets/icon128.png`，已经在安装包里。

画面是 2026-12-28 到 30 日真实核查得到的，前两张用 1.0.0，其他用 0.3.0，来源数和分数没有改过；网页文字是 Claude 写的示例。小宣传图上的句子和分数是照真实结果重新画的。界面改了要重拍。

## 发布步骤

1. 运行 `npm test`。
2. 确认 `manifest.json` 的 `version` 比商店里的大。0.3.0 已在 2026-12-29 提交审核，下一版是 1.0.0（0.3.1 没有发布），再下一版 1.1.0 改用自己的标题库，发布前先确认两个标题网站（见 `docs/design.md` 2.8）打得开、标题是新的。
3. 这一版如果改变了保存或发送的数据，把 `background.js` 的 `DATA_USE_CHANGED_IN` 改成这一版的版本号，并检查欢迎页写清楚了。
4. 打包：`git archive --format=zip -o infoverify.zip HEAD:apps/infoverify-chrome-extension`。
5. 上传后填好本页和 [privacy.md](privacy.md) 的内容，再提交审核。
