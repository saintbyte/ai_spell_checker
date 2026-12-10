import {
  App,
  Notice,
  PluginSettingTab,
  type SettingDefinitionItem,
  type SettingGroupItem,
} from "obsidian";
import type AISpellCheckerPlugin from "./main";
import { formatErrorForNotice, testConnection, type ProviderType } from "./ai";
import {
  getLanguage,
  setLanguage,
  t,
  type Language,
  type UiLanguage,
} from "./i18n";

export function defaultPrompt(language: Language): string {
  if (language === "ru") {
    return (
      "Ты — профессиональный корректор. Исправь орфографические, " +
      "пунктуационные, грамматические и смысловые ошибки в тексте " +
      "пользователя. Сохрани исходный смысл, стиль и форматирование " +
      "(переносы строк, Markdown). Не добавляй пояснений и комментариев — " +
      "верни только исправленный текст."
    );
  }
  return (
    "You are a professional proofreader. Fix spelling, punctuation, grammar " +
    "and wording errors in the user's text. Keep the original meaning, style " +
    "and formatting (line breaks, Markdown). Do not add explanations or " +
    "comments — return only the corrected text."
  );
}

export const DEFAULT_PROMPT = defaultPrompt("en");

export function defaultBaseUrl(provider: ProviderType): string {
  return provider === "openrouter"
    ? "https://openrouter.ai/api/v1"
    : "https://api.openai.com/v1";
}

export function defaultModel(provider: ProviderType): string {
  return provider === "openrouter" ? "openai/gpt-4o-mini" : "gpt-4o-mini";
}

export interface TextLanguageOption {
  code: string;
  label: string;
}

export const TEXT_LANGUAGES: TextLanguageOption[] = [
  { code: "en", label: "English" },
  { code: "ru", label: "Русский" },
  { code: "uk", label: "Українська" },
  { code: "de", label: "Deutsch" },
  { code: "fr", label: "Français" },
  { code: "es", label: "Español" },
  { code: "it", label: "Italiano" },
  { code: "pt", label: "Português" },
  { code: "pl", label: "Polski" },
  { code: "nl", label: "Nederlands" },
  { code: "tr", label: "Türkçe" },
  { code: "ar", label: "العربية" },
  { code: "zh", label: "中文" },
  { code: "ja", label: "日本語" },
  { code: "ko", label: "한국어" },
];

export interface AISpellCheckerSettings {
  uiLanguage: UiLanguage;
  textLanguage: string;
  provider: ProviderType;
  baseUrl: string;
  apiKey: string;
  proxyUrl: string;
  model: string;
  prompt: string;
  availableModels: string[];
  verified: boolean;
}

export const DEFAULT_SETTINGS: AISpellCheckerSettings = {
  uiLanguage: "auto",
  textLanguage: "auto",
  provider: "openai",
  baseUrl: defaultBaseUrl("openai"),
  apiKey: "",
  proxyUrl: "",
  model: defaultModel("openai"),
  prompt: DEFAULT_PROMPT,
  availableModels: [],
  verified: false,
};

export class AISpellCheckerSettingTab extends PluginSettingTab {
  plugin: AISpellCheckerPlugin;
  private testing = false;

  constructor(app: App, plugin: AISpellCheckerPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  getControlValue(key: string): unknown {
    return (this.plugin.settings as unknown as Record<string, unknown>)[key];
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    const settings = this.plugin.settings;

    if (key === "provider") {
      const previousProvider = settings.provider;
      const urlWasDefault =
        settings.baseUrl.trim() === defaultBaseUrl(previousProvider);
      const modelWasDefault =
        settings.model === defaultModel(previousProvider);
      const provider = value as ProviderType;
      settings.provider = provider;
      if (urlWasDefault || !settings.baseUrl.trim()) {
        settings.baseUrl = defaultBaseUrl(provider);
      }
      if (modelWasDefault || !settings.model) {
        settings.model = defaultModel(provider);
      }
      this.resetVerification();
    } else {
      (settings as unknown as Record<string, unknown>)[key] = value;
      if (key === "baseUrl" || key === "apiKey" || key === "proxyUrl") {
        this.resetVerification();
      }
      if (key === "uiLanguage") {
        setLanguage(settings.uiLanguage);
      }
    }

    await this.plugin.saveSettings();
    this.update();
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    const settings = this.plugin.settings;
    const items: SettingGroupItem[] = [];

    items.push({
      name: t("interfaceLanguageName"),
      desc: t("interfaceLanguageDesc"),
      control: {
        type: "dropdown",
        key: "uiLanguage",
        options: {
          auto: t("autoDetect"),
          ru: "Русский",
          en: "English",
        },
      },
    });

    items.push({
      name: t("providerTypeName"),
      desc: t("providerTypeDesc"),
      control: {
        type: "dropdown",
        key: "provider",
        options: {
          openai: t("providerOpenAI"),
          openrouter: t("providerOpenRouter"),
        },
      },
    });

    const textLanguageOptions: Record<string, string> = {
      auto: t("autoDetect"),
    };
    TEXT_LANGUAGES.forEach((language) => {
      textLanguageOptions[language.code] = language.label;
    });
    const currentTextLanguage = settings.textLanguage || "auto";
    if (!textLanguageOptions[currentTextLanguage]) {
      textLanguageOptions[currentTextLanguage] = currentTextLanguage;
    }

    items.push({
      name: t("textLanguageName"),
      desc: t("textLanguageDesc"),
      control: {
        type: "dropdown",
        key: "textLanguage",
        options: textLanguageOptions,
      },
    });

    items.push({
      name: t("urlName"),
      desc: t("urlDesc"),
      control: {
        type: "text",
        key: "baseUrl",
        placeholder: defaultBaseUrl(settings.provider),
      },
    });

    items.push({
      name: t("apiKeyName"),
      desc: t("apiKeyDesc"),
      control: { type: "secret", key: "apiKey" },
    });

    items.push({
      name: t("proxyName"),
      desc: t("proxyDesc"),
      control: {
        type: "text",
        key: "proxyUrl",
        placeholder: "http://127.0.0.1:8080",
      },
    });

    items.push({
      name: t("testName"),
      desc: t("testDesc"),
      action: () => {
        void this.runConnectionTest();
      },
      disabled: () => this.testing,
    });

    if (settings.verified) {
      if (settings.availableModels.length > 0) {
        const modelOptions: Record<string, string> = {};
        Array.from(
          new Set(
            [settings.model, ...settings.availableModels].filter(
              (id): id is string => Boolean(id)
            )
          )
        ).forEach((id) => {
          modelOptions[id] = id;
        });
        items.push({
          name: t("modelName"),
          desc: t("modelDescList"),
          control: {
            type: "dropdown",
            key: "model",
            options: modelOptions,
          },
        });
      } else {
        items.push({
          name: t("modelName"),
          desc: t("modelDescManual"),
          control: {
            type: "text",
            key: "model",
            placeholder: defaultModel(settings.provider),
          },
        });
      }
    } else {
      items.push({
        name: t("modelName"),
        desc: t("modelSectionHint"),
      });
    }

    items.push({
      name: t("promptName"),
      desc: t("promptDesc"),
      control: { type: "textarea", key: "prompt", rows: 10 },
    });

    items.push({
      name: t("resetPrompt"),
      action: () => {
        void this.resetPrompt();
      },
    });

    items.push({ name: "", desc: t("footer") });

    return [
      {
        type: "group",
        heading: t("settingsTitle"),
        items,
      },
    ];
  }

  private resetVerification(): void {
    this.plugin.settings.verified = false;
    this.plugin.settings.availableModels = [];
  }

  private async resetPrompt(): Promise<void> {
    this.plugin.settings.prompt = defaultPrompt(getLanguage());
    await this.plugin.saveSettings();
    this.update();
  }

  private async runConnectionTest(): Promise<void> {
    if (!this.plugin.settings.baseUrl.trim()) {
      new Notice(t("errorBaseUrl"));
      return;
    }
    if (!this.plugin.settings.apiKey.trim()) {
      new Notice(t("errorApiKey"));
      return;
    }

    this.testing = true;
    this.update();

    try {
      const models = await testConnection(this.plugin.settings);
      this.plugin.settings.availableModels = models;
      this.plugin.settings.verified = true;

      const current = this.plugin.settings.model;
      if (models.length > 0 && !models.includes(current)) {
        const fallback = defaultModel(this.plugin.settings.provider);
        this.plugin.settings.model = models.includes(fallback)
          ? fallback
          : models[0];
      }

      await this.plugin.saveSettings();
      new Notice(
        models.length > 0
          ? t("testSuccessModels", { count: models.length })
          : t("testSuccessManual"),
        5000
      );
    } catch (error) {
      this.plugin.settings.verified = false;
      this.plugin.settings.availableModels = [];
      await this.plugin.saveSettings();
      new Notice(
        t("testFailed", {
          message: formatErrorForNotice(error, t("errorCode")),
        }),
        15000
      );
    } finally {
      this.testing = false;
      this.update();
    }
  }
}
