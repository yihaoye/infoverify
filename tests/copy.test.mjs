// Every language must have the same texts.
import test from "node:test";
import assert from "node:assert/strict";
import { HISTORY_COPY } from "../apps/infoverify-chrome-extension/src/history/history_copy.js";
import { SCORE_COPY } from "../apps/infoverify-chrome-extension/src/card/score_copy.js";
import { CARD_COPY } from "../apps/infoverify-chrome-extension/src/card/card_view.js";
import { OPTIONS_COPY } from "../apps/infoverify-chrome-extension/src/options/options_copy.js";
import { PANEL_COPY } from "../apps/infoverify-chrome-extension/src/panel/panel_copy.js";
import { SELECT_COPY } from "../apps/infoverify-chrome-extension/src/select/select_copy.js";
import { WELCOME_COPY } from "../apps/infoverify-chrome-extension/src/welcome/welcome_copy.js";

const keysOf = (value, path = "") => (value && typeof value === "object" && !Array.isArray(value)
  ? Object.entries(value).flatMap(([key, inner]) => keysOf(inner, `${path}.${key}`))
  : [path]).sort();

for (const [name, copy] of Object.entries({ HISTORY_COPY, SCORE_COPY, CARD_COPY, OPTIONS_COPY, PANEL_COPY, SELECT_COPY, WELCOME_COPY })) {
  for (const language of ["es", "ja", "zh"]) {
    test(`${name} ${language}`, () => assert.deepEqual(keysOf(copy[language]), keysOf(copy.en)));
  }
}
