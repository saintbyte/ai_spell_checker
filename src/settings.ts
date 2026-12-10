import { App, Notice, PluginSettingTab, Setting } from "obsidian";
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
  private modelContainer: HTMLElement | null = null;

  constructor(app: App, plugin: AISpellCheckerPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl).setName(t("settingsTitle")).setHeading();

    new Setting(containerEl)
      .setName(t("interfaceLanguageName"))
      .setDesc(t("interfaceLanguageDesc"))
      .addDropdown((dropdown) =>
        dropdown
          .addOption("auto", t("autoDetect"))
          .addOption("ru", "Русский")
          .addOption("en", "English")
          .setValue(this.plugin.settings.uiLanguage)
          .onChange(async (value) => {
            this.plugin.settings.uiLanguage = value as UiLanguage;
            setLanguage(this.plugin.settings.uiLanguage);
            await this.plugin.saveSettings();
            this.display();
          })
      );

    new Setting(containerEl)
      .setName(t("providerTypeName"))
      .setDesc(t("providerTypeDesc"))
      .addDropdown((dropdown) =>
        dropdown
          .addOption("openai", t("providerOpenAI"))
          .addOption("openrouter", t("providerOpenRouter"))
          .setValue(this.plugin.settings.provider)
          .onChange(async (value) => {
            const provider = value as ProviderType;
            const previousProvider = this.plugin.settings.provider;
            const urlWasDefault =
              this.plugin.settings.baseUrl.trim() ===
              defaultBaseUrl(previousProvider);
            const modelWasDefault =
              this.plugin.settings.model === defaultModel(previousProvider);

            this.plugin.settings.provider = provider;
            if (urlWasDefault || !this.plugin.settings.baseUrl.trim()) {
              this.plugin.settings.baseUrl = defaultBaseUrl(provider);
            }
            if (modelWasDefault || !this.plugin.settings.model) {
              this.plugin.settings.model = defaultModel(provider);
            }

            this.resetVerification();
            await this.plugin.saveSettings();
            this.display();
          })
      );

    new Setting(containerEl)
      .setName(t("textLanguageName"))
      .setDesc(t("textLanguageDesc"))
      .addDropdown((dropdown) => {
        dropdown.addOption("auto", t("autoDetect"));
        TEXT_LANGUAGES.forEach((language) => {
          dropdown.addOption(language.code, language.label);
        });
        const current = this.plugin.settings.textLanguage || "auto";
        const known = ["auto", ...TEXT_LANGUAGES.map((entry) => entry.code)];
        if (!known.includes(current)) {
          dropdown.addOption(current, current);
        }
        dropdown.setValue(current).onChange(async (value) => {
          this.plugin.settings.textLanguage = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName(t("urlName"))
      .setDesc(t("urlDesc"))
      .addText((text) =>
        text
          .setPlaceholder(defaultBaseUrl(this.plugin.settings.provider))
          .setValue(this.plugin.settings.baseUrl)
          .onChange(async (value) => {
            this.plugin.settings.baseUrl = value;
            this.resetVerification();
            await this.plugin.saveSettings();
            this.renderModelSection();
          })
      );

    new Setting(containerEl)
      .setName(t("apiKeyName"))
      .setDesc(t("apiKeyDesc"))
      .addText((text) => {
        text.inputEl.type = "password";
        text
          .setPlaceholder("sk-…")
          .setValue(this.plugin.settings.apiKey)
          .onChange(async (value) => {
            this.plugin.settings.apiKey = value.trim();
            this.resetVerification();
            await this.plugin.saveSettings();
            this.renderModelSection();
          });
      });

    new Setting(containerEl)
      .setName(t("proxyName"))
      .setDesc(t("proxyDesc"))
      .addText((text) =>
        text
          .setPlaceholder("http://127.0.0.1:8080")
          .setValue(this.plugin.settings.proxyUrl)
          .onChange(async (value) => {
            this.plugin.settings.proxyUrl = value.trim();
            this.resetVerification();
            await this.plugin.saveSettings();
            this.renderModelSection();
          })
      );

    new Setting(containerEl)
      .setName(t("testName"))
      .setDesc(t("testDesc"))
      .addButton((button) =>
        button
          .setButtonText(t("testButton"))
          .setCta()
          .onClick(async () => {
            if (!this.plugin.settings.baseUrl.trim()) {
              new Notice(t("errorBaseUrl"));
              return;
            }
            if (!this.plugin.settings.apiKey.trim()) {
              new Notice(t("errorApiKey"));
              return;
            }

            button.buttonEl.disabled = true;
            button.setButtonText(t("testRunning"));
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
              this.renderModelSection();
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
              this.renderModelSection();
              new Notice(
                t("testFailed", {
                  message: formatErrorForNotice(error, t("errorCode")),
                }),
                15000
              );
            } finally {
              button.buttonEl.disabled = false;
              button.setButtonText(t("testButton"));
            }
          })
      );

    this.modelContainer = containerEl.createDiv();
    this.renderModelSection();

    containerEl.createEl("p", {
      cls: "setting-item-description",
      text: t("footer"),
    });
  }

  private resetVerification(): void {
    this.plugin.settings.verified = false;
    this.plugin.settings.availableModels = [];
  }

  private renderModelSection(): void {
    const container = this.modelContainer;
    if (!container) return;
    container.empty();

    if (!this.plugin.settings.verified) {
      container.createEl("p", {
        cls: "setting-item-description",
        text: t("modelSectionHint"),
      });
      return;
    }

    const models = this.plugin.settings.availableModels;
    const modelSetting = new Setting(container)
      .setName(t("modelName"))
      .setDesc(models.length > 0 ? t("modelDescList") : t("modelDescManual"));

    if (models.length > 0) {
      modelSetting.addDropdown((dropdown) => {
        const unique = Array.from(
          new Set(
            [this.plugin.settings.model, ...models].filter(
              (id): id is string => Boolean(id)
            )
          )
        );
        unique.forEach((id) => {
          dropdown.addOption(id, id);
        });
        dropdown
          .setValue(this.plugin.settings.model || unique[0] || "")
          .onChange(async (value) => {
            this.plugin.settings.model = value;
            await this.plugin.saveSettings();
          });
      });
    } else {
      modelSetting.addText((text) =>
        text
          .setPlaceholder(defaultModel(this.plugin.settings.provider))
          .setValue(this.plugin.settings.model)
          .onChange(async (value) => {
            this.plugin.settings.model = value.trim();
            await this.plugin.saveSettings();
          })
      );
    }

    new Setting(container)
      .setName(t("promptName"))
      .setDesc(t("promptDesc"))
      .addTextArea((textarea) => {
        textarea
          .setValue(this.plugin.settings.prompt)
          .onChange(async (value) => {
            this.plugin.settings.prompt = value;
            await this.plugin.saveSettings();
          });
        textarea.inputEl.rows = 10;
        textarea.inputEl.addClass("ai-spell-checker-prompt");
      });

    new Setting(container).addButton((button) =>
      button.setButtonText(t("resetPrompt")).onClick(async () => {
        this.plugin.settings.prompt = defaultPrompt(getLanguage());
        await this.plugin.saveSettings();
        this.display();
      })
    );
  }
}
