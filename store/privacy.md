# 隐私说明

发布时填进 Chrome 开发者后台的「Privacy」。英文部分可以直接粘贴。隐私政策全文是 [PRIVACY.md](../apps/infoverify-chrome-extension/PRIVACY.md)，公开网页是 `docs/index.html`。

## Single purpose

```text
InfoVerify shows whether other sources report a claim: it looks up text the user selects, or reads on websites they chose, in news headlines and Wikipedia and shows the matching articles next to the text.
```

## Permission justification

**contextMenus**

```text
Adds the right-click items that start a check: one for selected text and one for the text in an image. The menu of the toolbar icon also turns automatic checks on or off for the current website.
```

**storage**

```text
Saves the user's settings, the websites they added for automatic checks, and the checks in progress, so that they go on when the browser is restarted. Finished checks are kept in the extension's own database, so that they can be found again. This history stays on the device, is deleted after 30 days unless the user chooses otherwise, and can be deleted or turned off at any time.
```

**activeTab**

```text
Gives access only to the page on which the user starts a check from the right-click menu or clicks the toolbar icon, to list the checks of that page, mark the text they selected, show the result next to it, and read the image they right-clicked. No access to other pages is needed for this.
```

**scripting**

```text
Adds the extension's own packaged scripts to the page: those that mark the checked text and show the result card, only on websites the user added, the one that notices which paragraph is being read, and, only if the user turned it on, the one that shows a "Check" button next to selected text.
```

**sidePanel**

```text
Lists the checks of the current page in the side panel when the user clicks the toolbar icon, so that they can find them on the page.
```

**offscreen**

```text
Runs the packaged WebAssembly runtime for the on-device models that compare articles with the text and read text in images. It also parses the search results. A service worker has no DOM and may be stopped during a check.
```

**Optional host permission: \*://\*/\***

```text
*://*/* is optional and not granted at installation. It is requested in three cases, each after a click of the user.

1. The "Check" button next to selected text, off by default. When the user turns it on, Chrome asks for access to all websites, because the button has to appear wherever the user selects text. The script looks at the selection only and sends nothing until the user clicks the button. The access is also used to mark the user's earlier checks on a page again.

2. Automatic checks while reading are off by default. When the user adds a website for them, Chrome asks for access to that website only. The pattern is broad because the user can choose any website. Removing the website gives the access back.

3. Google News in place of the headlines that the extension downloads, off by default. When the user chooses it in Settings, Chrome asks for access to news.google.com only, to read the search results (RSS). Nothing on the site is changed.
```

## Remote code

选 **No, I am not using remote code**。运行的代码都在安装包里，包括 `src/vendor/` 的 JavaScript 和 WebAssembly。从 Hugging Face 下载的是模型数据，从 Wikimedia 下载的是网站评级列表，从 GitHub Pages 下载的是新闻标题，都不是代码。如果审核问起：

```text
All JavaScript and WebAssembly is in the package. The extension downloads model weights and tokenizer data from Hugging Face, a list of website ratings from Wikimedia, and news headlines from GitHub Pages. These are data files that the packaged runtime reads; none of them is executed as code.
```

## Data usage

商店规定，只在用户设备上处理或保存的数据也要申报，所以比现在（只勾了 Website content）多勾一项：

| 类别 | 勾选 | 原因 |
|---|---|---|
| Website content | 是 | 选中的文字、图片里的文字、自动核查读到的段落；由它们生成的搜索词会发给维基百科；用户选用 Google News 时也发给它；查旧新闻时，向 GitHub Pages 要哪几个文件会透露大概在查什么 |
| Web history | 是 | 历史记录里保存核查过的网页地址和标题，只存在本机，默认 30 天后删除 |
| 其他各项 | 否 | 不收集身份、健康、财务、登录、通讯、位置信息。自动核查会看页面有没有滚动、鼠标有没有动，只用来判断用户是否在读；“Check”按钮会看用户什么时候选完文字。都不记录 |

三项声明都勾选：不出售或转让给无关的第三方；不用于和单一用途无关的目的；不用于判断信用或放贷。

Chrome 宣布 2027 年 1 月起这一页会多一类「Other user data」，用于发送到设备以外、其他类别没有包括的数据。搜索词来自网页文字，已经算在 Website content 里。

## Privacy policy URL

```text
https://yihaoye.github.io/infoverify/
```

## 依据

2026-12-28 查阅：[隐私页怎么填](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy)、[用户数据问答](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)、[Limited Use](https://developer.chrome.com/docs/webstore/program-policies/limited-use)、[2026 年 8 月起的新规定](https://developer.chrome.com/blog/cws-policy-updates-2026)、[2027 年 1 月的改动](https://developer.chrome.com/blog/cws-updates-dec-2026)。
