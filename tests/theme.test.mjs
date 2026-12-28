// The colours can be read and told apart. The rules do not depend on the single values.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import "../apps/infoverify-chrome-extension/src/theme.js";

const SOURCE = fileURLToPath(new URL("../apps/infoverify-chrome-extension/src", import.meta.url));
const { tokens, badges, marks, onBadge, onMark } = globalThis.infoverifyTheme;

const linear = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
const multiply = (matrix, vector) => matrix.map((row) => row.reduce((sum, factor, index) => sum + factor * vector[index], 0));

// WCAG contrast ratio.
function contrast(one, other) {
  const [light, dark] = [one, other].map((hex) => multiply([[0.2126, 0.7152, 0.0722]], linear(hex))[0] + 0.05).sort((a, b) => b - a);
  return light / dark;
}

// Distance in OKLab, times 100. `view` changes the colours first.
const seen = (rgb) => rgb;
// Deuteranopia and protanopia, after Machado and others (2009).
const withoutGreen = (rgb) => multiply([[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]], rgb);
const withoutRed = (rgb) => multiply([[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]], rgb);
function lab(rgb) {
  const cones = multiply([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]], rgb).map(Math.cbrt);
  return multiply([[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.7827717662, -0.808675766]], cones);
}
const chroma = (hex) => 100 * Math.hypot(...lab(linear(hex)).slice(1));
function distance(one, other, view) {
  const [a, b] = [one, other].map((hex) => lab(view(linear(hex))));
  return 100 * Math.hypot(...a.map((value, index) => value - b[index]));
}

// { name: [light, dark] }
const colors = Object.fromEntries([...tokens.matchAll(/--(\w+): light-dark\((#\w{6}), (#\w{6})\)/g)].map(([, name, ...pair]) => [name, pair]));

test("text, buttons and switches can be seen in light and dark", () => {
  for (const mode of [0, 1]) {
    for (const name of ["text", "muted", "evidence", "covered", "disputed"]) assert.ok(contrast(colors[name][mode], colors.surface[mode]) >= 4.5, `${name}, ${mode}`);
    // On buttons and selected rows.
    for (const name of ["text", "muted", "disputed"]) assert.ok(contrast(colors[name][mode], colors.fill[mode]) >= 4.5, `${name} on a button, ${mode}`);
    // The knob shows whether a switch is on, also to those who do not see its colour.
    for (const name of ["accent", "off"]) assert.ok(contrast(colors.knob[mode], colors[name][mode]) >= 3, `knob on ${name}, ${mode}`);
    for (const name of ["unclear", "off", "accent"]) assert.ok(contrast(colors[name][mode], colors.surface[mode]) >= 3, `${name}, ${mode}`);
  }
});

test("in dark mode the results differ, also without seeing red or green", () => {
  for (const [one, other] of [["covered", "disputed"], ["covered", "unclear"], ["disputed", "unclear"]]) {
    for (const [view, least] of [[seen, 15], [withoutGreen, 6], [withoutRed, 6]]) assert.ok(distance(colors[one][1], colors[other][1], view) >= least, `${one}, ${other}, ${view.name}`);
  }
});

test("a score does not look like a green result, also without seeing red or green", () => {
  for (const mode of [0, 1]) {
    for (const view of [seen, withoutGreen, withoutRed]) assert.ok(distance(colors.evidence[mode], colors.covered[mode], view) >= 8, `${mode}, ${view.name}`);
  }
});

test("the interface has no colour but blue and the teal of the card", () => {
  for (const name of ["text", "muted", "line", "fill", "off", "surface", "knob"]) {
    for (const color of colors[name]) assert.ok(chroma(color) < 0.1, `${name} ${color}`);
  }
});

test("badges and marked text can be read", () => {
  for (const [state, color] of Object.entries(badges)) assert.ok(contrast(onBadge, color) >= 4.5, state);
  for (const [state, color] of Object.entries(marks)) assert.ok(contrast(onMark, color) >= 6.5, state);
});

test("marks are not glaring, but differ from each other and from a white page, also without seeing red or green", () => {
  const states = ["running", "covered", "disputed", "unclear"];
  for (const [index, state] of states.entries()) {
    assert.ok(chroma(marks[state]) < 13, state);
    assert.ok(distance(marks[state], "#ffffff", seen) >= 11, state);
    for (const other of states.slice(index + 1)) {
      for (const view of [seen, withoutGreen, withoutRed]) assert.ok(distance(marks[state], marks[other], view) >= (view === seen ? 10 : 6), `${state}, ${other}, ${view.name}`);
    }
  }
});

test("colours are defined in theme.js only", () => {
  const files = readdirSync(SOURCE, { recursive: true }).filter((file) => /\.(js|css|html)$/.test(file) && !/^(vendor|theme\.js$)/.test(file));
  // ocr.js paints images for the model, not for the reader.
  const own = files.filter((file) => file !== join("ocr", "ocr.js") && /#[\da-f]{6}\b|rgba?\(|light-dark\(/i.test(readFileSync(join(SOURCE, file), "utf8")));
  assert.deepEqual(own, []);
});
