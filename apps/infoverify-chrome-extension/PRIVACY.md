# InfoVerify Privacy Policy

Last updated: 2026-12-31

InfoVerify is a Chrome extension that analyzes text you explicitly select. If you turn it on, it also analyzes what you read on websites you choose.

By default InfoVerify does not read pages by itself and does not run on any website. Its verification action appears only after you select text and invoke the **Check with InfoVerify** context-menu action, or click a button that you can turn on.

### The button next to selected text (off by default)

If you turn it on, on the welcome page or in Settings, a small **Check** button appears when you select text on a web page. Chrome then asks for access to all websites, because the button has to appear there. On every page you open, a small part of the extension then notices on your device when you finish selecting and counts the words. It sends nothing until you click the button; the click starts the same check as the context-menu action. The button does not appear in fields where you write. Turning it on does not turn on automatic checks.

With this access the extension can also see the address of the pages you open. It compares it with your saved checks on your device, to mark them on the page again; it is not stored or sent anywhere for this. Turning the button off in Settings removes it from all pages. The access stays until you take it back in the details of InfoVerify on Chrome's extensions page.

### Automatic checks (off by default)

Automatic checks run only on websites you add yourself, in the side panel, in Settings, on the welcome page, or from the menu of the toolbar icon. Chrome asks for access to each of them, unless you already allowed all websites. On these websites:

- The extension reads the text of the page on your device to notice which paragraphs stay in view while you read. Paragraphs that look like news are then checked without a click, in the same way as text you select, but without Wikipedia. News is searched for on your device, as described below; if you chose Google News instead, short search queries derived from what you read there are sent to Google.
- At most one check starts every 5 seconds and 100 in an hour.
- Results are saved in your history like other checks.
- They never run in incognito windows or on other websites. Removing a website stops them and gives its own access back.

The extension marks the selected text on the page with a colour, and shows the result when you point at it, with more in a small card when you click it. If you point at marked text and choose **Ignore**, its mark is removed, and automatic checks skip that text while its result is in the history. For this it gets temporary access to that one page when you invoke the action, unless it has access already. While the page stays open, it looks through the page's text on your device to keep the mark in the right place; that text is not stored or sent anywhere. The page cannot read what the card shows. Clicking the toolbar icon gives the same temporary access, to list the checks of that page in the side panel and mark them again. The page address is compared with your saved checks on your device; it is not stored or sent anywhere for this.

### Text in images (only when you ask)

When you right-click an image and choose **Check Image Text with InfoVerify**, the extension reads the text in that image on your device. The image is not uploaded or stored. The page may load the image once more from the website it came from. If that website does not allow this, the extension takes a picture of the visible part of the page at that moment, cuts the image out of it, and discards the rest. You see the text and can change it before anything is searched for; after that it is treated like text you selected. Automatic checks never read images.

## Data we process

When you use the extension, we may process:
- the text you select on a page, the text in an image you ask to check, and paragraphs you read on websites you added for automatic checks
- the current page URL and title as context for the selected text

## Where data is processed

- News headlines are compared with the selected text by small AI models that run in your browser. For longer text, they also help to choose which sentences are searched for. The selected text is not uploaded for this.
- After the extension is installed or updated, it downloads its models (about 577 MB) from Hugging Face (`huggingface.co`) without asking, unless you deleted them in Settings. The models that read images (about 31 MB) are downloaded when you first check an image or download them in Settings. The files are stored on this device. The request contains no selected text, page address, cookies, or referrer; like any download, it reveals your IP address to Hugging Face.
- Text that is not in English, and the title of its page, are translated into English by Chrome's built-in translation on this device before they are checked. What the card quotes is translated into your language in the same way. What is searched for is then in English, and for some languages also in the language of the text.
- News is searched for on this device. When you check a text, the extension downloads lists with the headlines of about the last 14 days from a website of this project on GitHub Pages (`yihaoye.github.io`): in English (about 37 MB at first, then about 2.6 MB for each day) and, for text in some other languages, in that language. The requests are the same whatever you check, apart from the language; they contain no selected text, page address, cookies, or referrer. Like any download, they reveal your IP address to GitHub. The headlines come from the [GDELT Project](https://www.gdeltproject.org/).
- When fewer than three publishers in these lists clearly report on the same event, older headlines are searched too. They stay on the website, and only the parts that are needed are downloaded: files that each list many words, among them the key words of the text (at most twelve for one search), and blocks of headlines. The words themselves are not sent, but which files and blocks are asked for gives GitHub a hint of what the text is about.
- You can choose in Settings to search Google News instead. Chrome then asks for access to it and describes it as "read and change", but the extension only reads search results. Short search queries derived from the text are then sent to Google: up to ten for one check of a longer text, usually fewer for a short one, and never more than ten. For longer text in another language, which is searched for in English and in that language, it is up to sixteen. When the text is about a past event, a query can also contain the dates to search between. For longer text they can also contain the page title or words from it, but only when most of the title's key words occur in the selected text. The RSS request does not send Google account cookies or a page referrer.
- When you start a check yourself, a few key words of the text (at most five) are also sent to English Wikipedia (`en.wikipedia.org`) and, for text in some other languages, to the Wikipedia in that language (for example `es.wikipedia.org`). Up to three articles are read from each, to find the sentence closest to the text and compare the two on this device. The requests contain no page address, cookies, or referrer; they reveal your IP address to Wikimedia. Automatic checks do not do this, and neither do checks of text that is recognised as another language and could not be translated.
- To rate the website of the page and the publishers found, their addresses are compared with lists stored in the extension. For websites not on them, the current lists are downloaded with a check from Wikimedia (`meta.wikimedia.org`), at most about once a week when that succeeds. The whole lists are downloaded and compared on this device: the request contains no selected text, page address, website name, cookies, or referrer. Like any download, it reveals your IP address to Wikimedia.
- We do not require an account for the extension itself.

## What we do not do

- We do not sell personal data.
- We do not use your data for ad targeting.
- We do not intentionally collect browsing history beyond the pages you actively ask the extension to analyze and the websites you add for automatic checks.

## Limited Use

The use of information received from Google APIs will adhere to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/policies), including the Limited Use requirements. InfoVerify uses the data described here only to check the text you select or read on websites you chose. It transfers data only as described above, and the developer cannot see it.

## Storage

- Extension settings are stored in Chrome sync/local storage.
- Earlier versions offered an optional Cloud AI mode, which sent the selected text and the page URL and title to Google's Gemini API with your own key. It was removed. The update deletes the stored key.
- Finished checks are saved in the extension's own database on this device, so that you can find them again: the selected text, the page address and title, the scores, and the articles found. They are never uploaded or synced. A text that was checked on several pages is saved once, with the addresses of up to 20 of them. They are deleted 30 days after the check, or after 7 or 90 days or never if you choose so in Settings; the extension does this when the browser is next used. In any case, only the newest 1,000 checks you started and the newest 1,000 automatic ones are kept. When you open or reload a page that was checked, and the extension has access to it, the saved results are marked on its text again; this happens on your device. You can delete one or all of them on the history page, or turn saving off in Settings. So that a check goes on after the browser is closed, its text, page address and title are saved on this device from the start. Checks started in an incognito window are not saved; until the browser closes, they and checks made while saving is off are kept in memory.
- Downloaded headlines are kept in the browser's cache storage for the extension. Those older than about 14 days are deleted with the next check, all of them when you remove the extension.
- Downloaded website lists are kept in the browser's cache storage for the extension until you remove the extension.
- Downloaded model files are kept in the browser's cache storage for the extension until you remove the extension. You can delete each of them in Settings.

## Questions

If you have questions about this policy, contact the extension author using the project contact information provided with the Chrome Web Store listing.
