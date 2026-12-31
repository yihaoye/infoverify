let current;

// Stands in for the on-device models: a worker that answers at once. `score` gets a pair
// of texts and the name of the model, and returns its outputs for the pair.
export function fakeModel(score) {
  // A worker of an earlier test may still be there.
  current = score;
  // The worker is dropped after some minutes without work. The tests do not wait for that.
  globalThis.window = { setTimeout: (...args) => setTimeout(...args).unref(), clearTimeout };
  globalThis.caches = { open: async () => ({ match: async () => ({}), keys: async () => [] }) };
  globalThis.Worker = class {
    #listeners = {};
    addEventListener(type, listener) {
      this.#listeners[type] = listener;
    }
    postMessage({ id, name, input }) {
      queueMicrotask(() => this.#listeners.message({ data: { id, result: input.map((pair) => current(pair, name)) } }));
    }
    terminate() {}
  };
}

const wordsOf = (text) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || []);

// How many words two texts share, or below zero, as the real model, for none. Enough to tell news on one event from news on another.
export function sharedWords([left, right]) {
  const known = wordsOf(left);
  return [[...wordsOf(right)].filter((word) => known.has(word)).length || -1];
}
