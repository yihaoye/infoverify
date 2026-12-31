// ---------- Lines about a text instead of the text itself ----------
// "Posted by Jane on Tuesday, December 29" has a name, figures and a date, so to the rules in
// choose.js it looks like news. The model that compares articles tells them apart; every
// check needs it anyway. Runs in the offscreen document.
import { toEnglish } from "../modules/language.js";
import { reportError } from "../modules/logging.js";
import { scorePairs } from "../modules/local_models.js";
import { BYLINE_THRESHOLD } from "../modules/weights.js";
import { worthySentences } from "./choose.js";

const DESCRIPTION = "social media post header: name, @handle, time";

// Whether nothing else in `text` is worth a check. False when the model fails.
export async function isByline(text) {
  try {
    for (const sentence of worthySentences(await toEnglish(text))) {
      const [[byline]] = await scorePairs("relevance", [[DESCRIPTION, sentence]]);
      if (byline <= BYLINE_THRESHOLD) return false;
    }
    return true;
  } catch (err) {
    reportError("byline", err);
    return false;
  }
}
