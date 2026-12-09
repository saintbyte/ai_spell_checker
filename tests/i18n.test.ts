import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  getLanguage,
  resolveLanguage,
  setLanguage,
  t,
} from "../src/i18n";

afterEach(() => {
  setLanguage("en");
});

test("translates strings for both languages", () => {
  setLanguage("en");
  assert.equal(t("noticeFixed"), "Text fixed.");

  setLanguage("ru");
  assert.equal(t("noticeFixed"), "Текст исправлен.");
});

test("interpolates template variables", () => {
  setLanguage("en");
  assert.equal(
    t("noticeFixFailed", { message: "boom" }),
    "Could not check the text: boom"
  );
});

test("resolveLanguage honors explicit preferences", () => {
  assert.equal(resolveLanguage("ru"), "ru");
  assert.equal(resolveLanguage("en"), "en");
});

test("resolveLanguage auto-detect returns a supported language", () => {
  assert.ok(["en", "ru"].includes(resolveLanguage("auto")));
});

test("setLanguage updates the active language", () => {
  assert.equal(setLanguage("ru"), "ru");
  assert.equal(getLanguage(), "ru");
});
