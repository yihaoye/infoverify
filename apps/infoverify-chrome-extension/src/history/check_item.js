// ---------- One check in a list ----------
// The same on the history page and in the side panel.
import { toPoints } from "../card/card_view.js";
import { getPreferredOutputLanguage } from "../modules/language.js";
import { outcomeOf } from "../modules/outcome.js";
import { HISTORY_COPY } from "./history_copy.js";

export const language = await getPreferredOutputLanguage();
export const copy = HISTORY_COPY[language];
const times = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" });

export const isDone = (check) => check?.state === "done";
export const formatTime = (time) => times.format(time);

export function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function describeState({ state, stage, result }, showScore) {
  if (state !== "done") return { text: stage === "waiting" ? copy.waiting : copy.running };
  if (result.failed) return { text: copy.failed };
  const { coverage: { publishers }, overall_score: overall } = result;
  if (showScore && overall != null) return { text: toPoints(overall), isCount: true };
  return { text: copy.publishers(publishers), isCount: true };
}

// `showScore`: the number that the mark on the page has, instead of the publishers.
export function checkItem(check, onClick, showScore = false) {
  const { runId, input, result, startedAt } = check;
  const { text, isCount } = describeState(check, showScore);
  // The same colours as on the page.
  const outcome = isDone(check) ? outcomeOf(result) : "";
  const button = element("button", `check ${outcome}`, "");
  button.type = "button";
  button.dataset.id = runId;
  const byline = element("span", "byline", "");
  if (outcome) byline.append(element("span", `sign ${outcome}`, copy.outcomes[outcome]), " · ");
  byline.append(formatTime(startedAt));
  button.append(element("span", "text", input.selectionText), element("span", isCount ? "value" : "value none", text), byline);
  button.addEventListener("click", () => onClick(check));
  const item = document.createElement("li");
  item.append(button);
  return item;
}
