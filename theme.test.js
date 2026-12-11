"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(require("node:path").join(__dirname, "theme.js"), "utf8");

function setup({ stored = null, dark = false } = {}) {
  const handlers = {};
  const media = {
    matches: dark,
    addEventListener: (name, callback) => { handlers[`media:${name}`] = callback; }
  };
  const button = {
    setAttribute: (name, value) => { button[name] = value; },
    addEventListener: (name, callback) => { handlers[`button:${name}`] = callback; }
  };
  const meta = {};
  const document = {
    documentElement: { dataset: {} },
    querySelector: () => meta,
    getElementById: () => button,
    addEventListener: (name, callback) => { handlers[`document:${name}`] = callback; }
  };
  const localStorage = {
    getItem: () => stored,
    setItem: (key, value) => { stored = value; }
  };
  const window = {
    matchMedia: () => media,
    addEventListener: (name, callback) => { handlers[`window:${name}`] = callback; }
  };
  vm.runInNewContext(source, { document, window, localStorage, console });
  handlers["document:DOMContentLoaded"]();
  return { document, button, media, handlers, getStored: () => stored };
}

test("follows device appearance until a theme is selected", () => {
  const page = setup({ dark: true });
  assert.equal(page.document.documentElement.dataset.theme, "dark");
  assert.equal(page.button["aria-pressed"], "true");
  page.media.matches = false;
  page.handlers["media:change"]();
  assert.equal(page.document.documentElement.dataset.theme, "light");
  page.handlers["button:click"]();
  assert.equal(page.getStored(), "dark");
  assert.equal(page.button["aria-pressed"], "true");
  page.handlers["media:change"]();
  assert.equal(page.document.documentElement.dataset.theme, "dark");
});

test("restores and synchronizes a saved theme", () => {
  const page = setup({ stored: "light", dark: true });
  assert.equal(page.document.documentElement.dataset.theme, "light");
  page.handlers["window:storage"]({ key: "daily-water-theme", newValue: "dark" });
  assert.equal(page.document.documentElement.dataset.theme, "dark");
  assert.equal(page.button["aria-pressed"], "true");
  page.handlers["window:storage"]({ key: "daily-water-theme", newValue: null });
  page.media.matches = false;
  page.handlers["media:change"]();
  assert.equal(page.document.documentElement.dataset.theme, "light");
});
