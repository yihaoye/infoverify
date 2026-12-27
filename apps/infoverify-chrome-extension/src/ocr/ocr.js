// ---------- Reads the text in an image ----------
// Two models in turn: one finds the lines of text, the other reads each line.
import { decodeLine, findBoxes, toText } from "./text_layout.js";

// Larger images are scaled down for finding the lines, smaller ones up. The lines are
// always read from the original.
export const FIND_SIZE = { min: 640, max: 1280 };
const LINE_HEIGHT = 48;
const MIN_LINE_WIDTH = 320;
const MAX_LINE_WIDTH = 3200;
const MIN_CONFIDENCE = 0.6;

const MEAN = [0.406, 0.456, 0.485];
const DEVIATION = [0.225, 0.224, 0.229];

// The models were trained on blue-green-red images, one colour after the other.
function toTensor(ort, { data, width, height }, mean, deviation, paddedWidth = width) {
  const values = new Float32Array(3 * height * paddedWidth);
  for (let channel = 0; channel < 3; channel += 1) {
    const offset = channel * height * paddedWidth;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        values[offset + y * paddedWidth + x] = (data[(y * width + x) * 4 + 2 - channel] / 255 - mean[channel]) / deviation[channel];
      }
    }
  }
  return new ort.Tensor("float32", values, [1, 3, height, paddedWidth]);
}

function draw(width, height, paint) {
  const context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
  context.imageSmoothingQuality = "high";
  // Behind transparent images, as on most pages.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  paint(context);
  return context.getImageData(0, 0, width, height);
}

async function run(session, tensor) {
  const output = await session.run({ [session.inputNames[0]]: tensor });
  return output[session.outputNames[0]];
}

async function findLines(ort, finder, image) {
  const longSide = Math.max(image.width, image.height);
  const scale = Math.min(FIND_SIZE.max / longSide, Math.max(1, FIND_SIZE.min / longSide));
  const [width, height] = [image.width, image.height].map((side) => Math.max(32, Math.round((side * scale) / 32) * 32));
  const pixels = draw(width, height, (context) => context.drawImage(image, 0, 0, width, height));
  const { data } = await run(finder, toTensor(ort, pixels, MEAN, DEVIATION));
  const [scaleX, scaleY] = [image.width / width, image.height / height];
  return findBoxes(data, width, height).map((box) => ({ ...box, x: box.x * scaleX, y: box.y * scaleY, width: box.width * scaleX, height: box.height * scaleY }));
}

async function readLine(ort, reader, characters, image, box) {
  const scale = LINE_HEIGHT / box.height;
  const width = Math.min(MAX_LINE_WIDTH, Math.max(1, Math.round(box.width * scale)));
  const pixels = draw(width, LINE_HEIGHT, (context) => {
    context.translate(width / 2, LINE_HEIGHT / 2);
    context.scale(width / box.width, scale);
    context.rotate(-box.angle);
    context.drawImage(image, -box.x, -box.y);
  });
  const output = await run(reader, toTensor(ort, pixels, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5], Math.max(MIN_LINE_WIDTH, width)));
  return { ...box, ...decodeLine(output.data, output.dims[1], characters) };
}

// `image` is an ImageBitmap. Empty when it shows no readable text. With `isPart`, lines at
// the upper and lower edge are left out, because they may be cut through.
export async function readImage(ort, { finder, reader, characters }, image, isPart = false) {
  const lines = [];
  for (const box of await findLines(ort, finder, image)) {
    if (isPart && (box.y - box.height / 2 < 1 || box.y + box.height / 2 > image.height - 1)) continue;
    const line = await readLine(ort, reader, characters, image, box);
    if (line.text && line.confidence >= MIN_CONFIDENCE) lines.push(line);
  }
  return toText(lines);
}
