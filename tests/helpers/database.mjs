// An IndexedDB in memory, which Node does not have.
import "fake-indexeddb/auto";
import { listSaved, removeSaved } from "../../apps/infoverify-chrome-extension/src/modules/saved_checks.js";

export const emptyDatabase = async () => removeSaved((await listSaved()).map(({ runId }) => runId));
