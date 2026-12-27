// ---------- One change of the stored state after another ----------
// Each reads what the last one stored.

// Changes are applied one after another; each reads what the last one stored.
let queue = Promise.resolve();

export function inOrder(change) {
  queue = queue.then(change).catch((err) => console.error("[InfoVerify] update failed", err));
  return queue;
}
