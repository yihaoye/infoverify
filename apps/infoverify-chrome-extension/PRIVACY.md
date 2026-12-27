# InfoVerify Privacy Policy

Last updated: 2026-12-27

InfoVerify is a Chrome extension that analyzes text you explicitly select. If you turn it on, it also analyzes what you read on websites you choose.

By default InfoVerify does not read pages by itself and does not run on any website. Its verification action appears only after you select text and invoke the **Fact Check the Info** context-menu action.

### Automatic checks (off by default)

Automatic checks run only on websites you add yourself, in Settings, on the welcome page, or from the menu of the toolbar icon. Chrome asks for access to each of them. On these websites:

- The extension reads the text of the page on your device to notice which paragraphs stay in view while you read. Paragraphs that look like news are then checked without a click, and short search queries derived from them are sent to Google News, as described below. This tells Google something about what you read there.
- At most one check starts every 5 seconds and 100 in an hour.
- Results are saved in your history like other checks.
- They never run in incognito windows, in Cloud AI mode, or on other websites. Removing a website stops them and gives its access back.

The extension marks the selected text on the page with a colour, and shows the result in a small card when you click it. For this it gets temporary access to that one page when you invoke the action. While the page stays open, it looks through the page's text on your device to keep the mark in the right place; that text is not stored or sent anywhere. The page cannot read what the card shows.

### Text in images (only when you ask)

When you right-click an image and choose **Fact Check the Text in This Image**, the extension reads the text in that image on your device. The image is not uploaded or stored. The page may load the image once more from the website it came from. If that website does not allow this, the extension takes a picture of the visible part of the page at that moment, cuts the image out of it, and discards the rest. You see the text and can change it before anything is searched for; after that it is treated like text you selected. Automatic checks never read images.

## Data we process

When you use the extension, we may process:
- the text you select on a page, the text in an image you ask to check, and paragraphs you read on websites you added for automatic checks
- the current page URL and title as context for the selected text

## Where data is processed

- Google News results are compared with the selected text by a small AI model that runs in your browser. For longer English text, it also helps to choose which sentences are searched for. The selected text is not uploaded for this.
- After the extension is installed or updated, it downloads its model (about 303 MB) from Hugging Face (`huggingface.co`) without asking, unless Cloud AI mode is selected or you deleted that model in Settings. Another model (about 355 MB) is downloaded only if you turn on support / contradict labels, and the models that read images (about 31 MB) when you first check an image or download them in Settings. The files are stored on this device. The request contains no selected text, page address, cookies, or referrer; like any download, it reveals your IP address to Hugging Face.
- For text that is not in English, Chrome's built-in language detection and translation may be used on this device.
- Access to Google News is part of the installation. Chrome describes it as "read and change", but the extension only reads search results. When you check a text, short search queries derived from it are sent to Google: up to ten for one check of a longer English text, usually fewer for other text, and never more than ten. For longer English or Chinese text they can also contain the page title or words from it, but only when most of the title's key words occur in the selected text. The RSS request does not send Google account cookies or a page referrer.
- To rate the website of the page and the publishers found, their addresses are compared with lists stored in the extension. For websites not on them, the current lists are downloaded with a check from Wikimedia (`meta.wikimedia.org`), at most about once a week when that succeeds. The whole lists are downloaded and compared on this device: the request contains no selected text, page address, website name, cookies, or referrer. Like any download, it reveals your IP address to Wikimedia.
- We do not require an account for the extension itself.

### Optional Cloud AI (bring your own key)

Cloud AI is **off by default** and only runs when you select Cloud AI mode in Settings and add your own Google Gemini API key. It asks separately for permission to connect to Gemini. When you use it:

- The selected text plus the page URL and title are sent to Google's Gemini API (`generativelanguage.googleapis.com`) using your key, so Gemini can verify the claim.
- Gemini uses Google Search grounding to find independent sources for cross-validation; the search queries it issues are determined by the model.
- Your Gemini API key is stored only in local extension storage on this device (never synced) and is sent only to Google's API as the request credential.
- Data sent to Google is handled under Google's own terms and privacy policy. If you never enter a key and never select Cloud AI mode, nothing is sent to Gemini.

## What we do not do

- We do not sell personal data.
- We do not use your data for ad targeting.
- We do not intentionally collect browsing history beyond the pages you actively ask the extension to analyze and the websites you add for automatic checks.

## Storage

- Extension settings are stored in Chrome sync/local storage. The optional Gemini API key is stored in local storage only (never synced).
- Finished checks are saved in local extension storage on this device, so that you can find them again: the selected text, the page address and title, the scores, and the articles found. They are never uploaded or synced. A text that was checked on several pages is saved once, with the addresses of up to 20 of them. Only the newest 200 checks you started and the newest 200 automatic ones are kept. When you open or reload a page that was checked, and the extension has access to it, the saved results are marked on its text again; this happens on your device. You can delete one or all of them on the history page, or turn saving off in Settings. So that a check goes on after the browser is closed, its text, page address and title are saved in the same place from the start. Checks started in an incognito window are not saved; until the browser closes, they and checks made while saving is off are kept in memory.
- Downloaded website lists are kept in the browser's cache storage for the extension until you remove the extension.
- Downloaded model files are kept in the browser's cache storage for the extension until you remove the extension. You can delete each of them in Settings.

## Questions

If you have questions about this policy, contact the extension author using the project contact information provided with the Chrome Web Store listing.
