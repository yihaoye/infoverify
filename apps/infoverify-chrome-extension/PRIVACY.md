# InfoVerify Privacy Policy

Last updated: 2026-12-25

InfoVerify is a Chrome extension that analyzes only text you explicitly select.

InfoVerify does not automatically read page content or run on every website. Its verification action appears only after you select text and invoke the **Fact Check the Info** context-menu action.

The result appears in a small card next to the selected text. To place it, the extension gets temporary access to that one page when you invoke the action. It reads only the position of the selection there, and the page cannot read what the card shows.

## Data we process

When you use the extension, we may process:
- the text you select on a page
- the current page URL and title as context for the selected text

## Where data is processed

- Google News results are compared with the selected text by small AI models that run in your browser. The selected text is not uploaded for this.
- When you click the download button, the model files are fetched from Hugging Face (`huggingface.co`) and stored on this device. The request contains no selected text, page address, cookies, or referrer; like any download, it reveals your IP address to Hugging Face.
- For text that is not in English, Chrome's built-in language detection and translation may be used on this device.
- Google News RSS access is requested only when you first use the verification action. If you grant it, up to five short search queries derived from the selected text may be sent to Google. The RSS request does not send Google account cookies or a page referrer.
- We do not require an account for the extension itself.

### Optional Cloud AI (bring your own key)

Cloud AI is **off by default** and only runs when you click the "Cloud AI" button after adding your own Google Gemini API key in Settings. It asks separately for permission to connect to Gemini. When you use it:

- The selected text plus the page URL and title are sent to Google's Gemini API (`generativelanguage.googleapis.com`) using your key, so Gemini can verify the claim.
- Gemini uses Google Search grounding to find independent sources for cross-validation; the search queries it issues are determined by the model.
- Your Gemini API key is stored only in local extension storage on this device (never synced) and is sent only to Google's API as the request credential.
- Data sent to Google is handled under Google's own terms and privacy policy. If you never enter a key and never click "Cloud AI", nothing is sent to Google.

## What we do not do

- We do not sell personal data.
- We do not use your data for ad targeting.
- We do not intentionally collect browsing history beyond the page you actively ask the extension to analyze.

## Storage

- Extension settings are stored in Chrome sync/local storage. The optional Gemini API key is stored in local storage only (never synced).

- Downloaded model files are kept in the browser's cache storage for the extension until you remove the extension. Turning off support / contradict labels in Settings deletes the model used for them.

## Questions

If you have questions about this policy, contact the extension author using the project contact information provided with the Chrome Web Store listing.
