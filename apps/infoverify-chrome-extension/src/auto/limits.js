// ---------- When automatic checks wait, and why ----------
// Google News may block someone who searches a lot. Read by the background script, which
// keeps to the limits, and by the side panel, which says why nothing is checked.
import { isModelReady } from "../modules/local_models.js";
import { isFilterDeleted } from "../modules/settings.js";

// One check needs up to ten searches, or sixteen in two languages. 158 checks in 21 minutes were not blocked, see
// tools/auto-check/README.md.
export const MIN_GAP_MS = 5000;
export const MAX_PER_HOUR = 100;
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
// After the first, second and any further check of an hour with a refused search. Often it
// is a single one of many, and the next are answered. If every check met one, there would
// be 6 an hour, and 4 with the longest pause every time.
const PAUSES_MS = [2, 5, 15].map((minutes) => minutes * MINUTE_MS);
// Run ids of the texts that were checked since the browser started, so that one that the
// user deleted is not checked again.
const MAX_KNOWN = 300;

const STATE_KEY = "autoState";

// { started: times of the last hour, refused: the same for checks with a refused search,
// pausedUntil, known: run ids }
export async function readState() {
  const { [STATE_KEY]: state } = await chrome.storage.session.get({ [STATE_KEY]: { started: [], refused: [], pausedUntil: 0, known: [] } });
  return state;
}

const writeState = (state) => chrome.storage.session.set({ [STATE_KEY]: state });
const lastHour = (times, now) => times.filter((time) => now - time < HOUR_MS);

// Several pages can ask at once. One that hangs must not hold up the others for good.
const MAX_ANSWER_MS = 30 * 1000;
let queue = Promise.resolve();
export function inOrder(work) {
  const result = queue.then(() => {
    let timer = 0;
    const late = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("No answer in time.")), MAX_ANSWER_MS);
    });
    return Promise.race([work(), late]).finally(() => clearTimeout(timer));
  });
  queue = result.catch(() => {});
  return result;
}

// { name, until }: "on", or why nothing is checked now, and until when if that is known.
// Without the models every result would be grey.
export async function readStatus(state, now = Date.now()) {
  if (!await isModelReady("news")) return { name: await isFilterDeleted() ? "deleted" : "download", until: 0 };
  const { started, pausedUntil } = state ?? await readState();
  if (pausedUntil > now) return { name: "paused", until: pausedUntil };
  const recent = lastHour(started, now);
  if (recent.length >= MAX_PER_HOUR) return { name: "limit", until: recent.at(-MAX_PER_HOUR) + HOUR_MS };
  return { name: "on", until: 0 };
}

// Until when the last check keeps the next one waiting.
export const gapEnd = ({ started }) => (started.at(-1) ?? -Infinity) + MIN_GAP_MS;

export function noteStarted(state, runId, now) {
  return writeState({ ...state, started: [...lastHour(state.started, now), now], known: [...state.known.filter((id) => id !== runId), runId].slice(-MAX_KNOWN) });
}

// Of any check, because the user's own ones search from the same address. When nothing at
// all was answered, the longest pause comes at once.
export async function noteFinished({ coverage }) {
  const isRefused = coverage?.reason === "newsFailed";
  if (!isRefused && !coverage?.incomplete) return;
  await inOrder(async () => {
    const state = await readState();
    const now = Date.now();
    const refused = [...lastHour(state.refused, now), now];
    const pause = isRefused ? PAUSES_MS.at(-1) : PAUSES_MS[Math.min(refused.length, PAUSES_MS.length) - 1];
    await writeState({ ...state, refused, pausedUntil: Math.max(state.pausedUntil, now + pause) });
  });
}

export const clockTime = (time) => new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
