import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PROMPT,
  DEFAULT_SETTINGS,
  TEXT_LANGUAGES,
  defaultBaseUrl,
  defaultModel,
  defaultPrompt,
} from "../src/settings";

test("defaultBaseUrl returns provider specific URLs", () => {
  assert.equal(defaultBaseUrl("openai"), "https://api.openai.com/v1");
  assert.equal(defaultBaseUrl("openrouter"), "https://openrouter.ai/api/v1");
});

test("defaultModel returns provider specific models", () => {
  assert.equal(defaultModel("openai"), "gpt-4o-mini");
  assert.equal(defaultModel("openrouter"), "openai/gpt-4o-mini");
});

test("defaultPrompt is localized", () => {
  assert.equal(defaultPrompt("en"), DEFAULT_PROMPT);
  assert.match(defaultPrompt("en"), /professional proofreader/);
  assert.match(defaultPrompt("ru"), /профессиональный корректор/);
});

test("TEXT_LANGUAGES contains unique language codes", () => {
  const codes = TEXT_LANGUAGES.map((language) => language.code);
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(codes.includes("en"));
  assert.ok(codes.includes("ru"));
});

test("DEFAULT_SETTINGS is consistent with provider defaults", () => {
  assert.equal(DEFAULT_SETTINGS.provider, "openai");
  assert.equal(DEFAULT_SETTINGS.baseUrl, defaultBaseUrl("openai"));
  assert.equal(DEFAULT_SETTINGS.model, defaultModel("openai"));
  assert.equal(DEFAULT_SETTINGS.prompt, DEFAULT_PROMPT);
  assert.equal(DEFAULT_SETTINGS.apiKey, "");
  assert.equal(DEFAULT_SETTINGS.proxyUrl, "");
  assert.equal(DEFAULT_SETTINGS.verified, false);
  assert.equal(DEFAULT_SETTINGS.uiLanguage, "auto");
  assert.equal(DEFAULT_SETTINGS.textLanguage, "auto");
  assert.deepEqual(DEFAULT_SETTINGS.availableModels, []);
  assert.ok(DEFAULT_PROMPT.trim().length > 0);
});
