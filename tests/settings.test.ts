import { test } from "node:test";
import assert from "node:assert/strict";
import { setApiVersion } from "./mocks/obsidian";
import {
  DEFAULT_PROMPT,
  DEFAULT_SETTINGS,
  TEXT_LANGUAGES,
  defaultBaseUrl,
  defaultModel,
  defaultPrompt,
  compareVersions,
  obsidianVersionAtLeast,
  supportsDeclarativeSettings,
  supportsSecretControl,
  AISpellCheckerSettingTab,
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

test("compareVersions compares dotted versions numerically", () => {
  assert.ok(compareVersions("1.13.2", "1.13.0") > 0);
  assert.ok(compareVersions("1.13.0", "1.13.2") < 0);
  assert.equal(compareVersions("1.13.2", "1.13.2"), 0);
  assert.ok(compareVersions("1.9.0", "1.13.0") < 0);
  assert.ok(compareVersions("2.0", "1.99.99") > 0);
  assert.equal(compareVersions("1.13", "1.13.0"), 0);
});

test("version gates select the supported settings APIs", () => {
  try {
    setApiVersion("1.12.7");
    assert.equal(obsidianVersionAtLeast("1.13.0"), false);
    assert.equal(supportsDeclarativeSettings(), false);
    assert.equal(supportsSecretControl(), false);

    setApiVersion("1.13.0");
    assert.equal(supportsDeclarativeSettings(), true);
    assert.equal(supportsSecretControl(), false);

    setApiVersion("1.13.2");
    assert.equal(supportsSecretControl(), true);

    setApiVersion("1.16.0");
    assert.equal(supportsDeclarativeSettings(), true);
    assert.equal(supportsSecretControl(), true);
  } finally {
    setApiVersion("1.16.0");
  }
});

test("declarative settings are only exposed on supported versions", () => {
  const plugin = {
    settings: { ...DEFAULT_SETTINGS },
    saveSettings: async () => {},
  } as any;
  const tab = new AISpellCheckerSettingTab({} as any, plugin);

  try {
    setApiVersion("1.12.7");
    assert.deepEqual(tab.getSettingDefinitions(), []);

    setApiVersion("1.16.0");
    const definitions = tab.getSettingDefinitions();
    assert.ok(definitions.length > 0);
  } finally {
    setApiVersion("1.16.0");
  }
});
