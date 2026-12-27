// ---------- Worker that reads the text in images ----------
import { answerInOrder, loadFiles, ort } from "../modules/worker_models.js";
import { readImage } from "./ocr.js";
import { parseCharacters } from "./text_layout.js";

let models = null;

async function loadModels() {
  const [finder, reader] = [await loadFiles("textFinder"), await loadFiles("textReader")];
  return { finder: finder.model, reader: reader.model, characters: parseCharacters(reader.config) };
}

function getModels() {
  models ??= loadModels();
  // A failed load must not be remembered, or a retry could never succeed.
  models.catch(() => { models = null; });
  return models;
}

answerInOrder(async ({ input: { image, isPart } }) => readImage(ort, await getModels(), image, isPart));
