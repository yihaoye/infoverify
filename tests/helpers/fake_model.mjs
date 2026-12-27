// Stands in for the on-device models: a worker that answers at once. `score` gets a pair
// of texts and returns the outputs of the model for it.
export function fakeModel(score) {
  // The worker is dropped after some minutes without work. The tests do not wait for that.
  globalThis.window = { setTimeout: (...args) => setTimeout(...args).unref(), clearTimeout };
  globalThis.caches = { open: async () => ({ match: async () => ({}), keys: async () => [] }) };
  globalThis.Worker = class {
    #listeners = {};
    addEventListener(type, listener) {
      this.#listeners[type] = listener;
    }
    postMessage({ id, input }) {
      queueMicrotask(() => this.#listeners.message({ data: { id, result: input.map(score) } }));
    }
    terminate() {}
  };
}

const wordsOf = (text) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || []);

// How many words two texts share. Enough to tell news on one event from news on another.
export function sharedWords([left, right]) {
  const known = wordsOf(left);
  return [[...wordsOf(right)].filter((word) => known.has(word)).length];
}
