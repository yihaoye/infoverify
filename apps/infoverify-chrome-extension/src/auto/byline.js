// ---------- Lines about a text instead of the text itself ----------
// "Posted by Jane on Tuesday, December 29" has a name, figures and a date, so to the rules in
// choose.js it looks like news. The model that compares articles tells them apart; every
// check needs it anyway. Runs in the offscreen document.
import { toEnglish } from "../modules/language.js";
import { reportError } from "../modules/logging.js";
import { scorePairs } from "../modules/local_models.js";
import { BYLINE_LIMITS } from "../modules/weights.js";
import { worthySentences } from "./choose.js";

const DESCRIPTION = "byline: author name, date and time of the post";
const NEWS_QUESTION = "What happened this week?";

// Whether nothing else in `text` is worth a check. False when the model fails.
export async function isByline(text) {
  try {
    for (const sentence of worthySentences(await toEnglish(text))) {
      const [[byline], [news]] = await scorePairs("relevance", [[DESCRIPTION, sentence], [NEWS_QUESTION, sentence]]);
      if (byline - BYLINE_LIMITS.newsShare * news <= BYLINE_LIMITS.min) return false;
    }
    return true;
  } catch (err) {
    reportError("byline", err);
    return false;
  }
}
