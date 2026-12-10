import {
  App,
  Notice,
  PluginSettingTab,
  Setting,
  apiVersion,
  type ButtonComponent,
  type SettingDefinitionItem,
  type SettingGroupItem,
} from "obsidian";
import type AISpellCheckerPlugin from "./main";
import {
  PROXY_TEST_URL,
  formatErrorForNotice,
  testConnection,
  testProxy,
  type ProviderType,
} from "./ai";
import {
  getLanguage,
  setLanguage,
  t,
  type Language,
  type UiLanguage,
} from "./i18n";

export function compareVersions(a: string, b: string): number {
  const parse = (value: string): number[] =>
    value
      .split(/[^0-9]+/)
      .filter((part) => part.length > 0)
      .map((part) => Number.parseInt(part, 10));
  const left = parse(a);
  const right = parse(b);
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

export function obsidianVersionAtLeast(required: string): boolean {
  return compareVersions(apiVersion || "0", required) >= 0;
}

export function supportsDeclarativeSettings(): boolean {
  return obsidianVersionAtLeast("1.13.0");
}

export function supportsSecretControl(): boolean {
  return obsidianVersionAtLeast("1.13.2");
}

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
  private testingProxy = false;
  private testButton: ButtonComponent | null = null;
  private proxyTestButton: ButtonComponent | null = null;
  private modelContainer: HTMLElement | null = null;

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
    this.refreshUi();
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    if (!supportsDeclarativeSettings()) {
      return [];
    }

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

    const apiKeyControl = supportsSecretControl()
      ? { type: "secret" as const, key: "apiKey" }
      : { type: "text" as const, key: "apiKey" };
    items.push({
      name: t("apiKeyName"),
      desc: t("apiKeyDesc"),
      control: apiKeyControl,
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
      name: t("proxyTestName"),
      desc: t("proxyTestDesc"),
      action: () => {
        void this.runProxyTest();
      },
      disabled: () => this.testingProxy || !settings.proxyUrl.trim(),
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

  display(): void {
    if (supportsDeclarativeSettings()) {
      return;
    }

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
            this.refreshUi();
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
            this.refreshUi();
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
            this.refreshBusyState();
          })
      );

    new Setting(containerEl)
      .setName(t("proxyTestName"))
      .setDesc(t("proxyTestDesc"))
      .addButton((button) => {
        this.proxyTestButton = button;
        button
          .setButtonText(t("proxyTestName"))
          .onClick(() => {
            void this.runProxyTest();
          });
      });

    new Setting(containerEl)
      .setName(t("testName"))
      .setDesc(t("testDesc"))
      .addButton((button) => {
        this.testButton = button;
        button
          .setButtonText(t("testButton"))
          .setCta()
          .onClick(() => {
            void this.runConnectionTest();
          });
      });

    this.modelContainer = containerEl.createDiv();
    this.renderModelSection();

    containerEl.createEl("p", {
      cls: "setting-item-description",
      text: t("footer"),
    });
  }

  private refreshUi(): void {
    if (supportsDeclarativeSettings()) {
      this.update();
    } else {
      this.display();
    }
  }

  private refreshBusyState(): void {
    if (supportsDeclarativeSettings()) {
      this.update();
      return;
    }
    if (this.testButton) {
      this.testButton.buttonEl.disabled = this.testing;
      this.testButton.setButtonText(
        this.testing ? t("testRunning") : t("testButton")
      );
    }
    if (this.proxyTestButton) {
      this.proxyTestButton.buttonEl.disabled =
        this.testingProxy || !this.plugin.settings.proxyUrl.trim();
    }
  }

  private afterDataChange(): void {
    if (supportsDeclarativeSettings()) {
      this.update();
      return;
    }
    this.renderModelSection();
    this.refreshBusyState();
  }

  private resetVerification(): void {
    this.plugin.settings.verified = false;
    this.plugin.settings.availableModels = [];
  }

  private async resetPrompt(): Promise<void> {
    this.plugin.settings.prompt = defaultPrompt(getLanguage());
    await this.plugin.saveSettings();
    this.refreshUi();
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
    this.refreshBusyState();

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
      this.resetVerification();
      await this.plugin.saveSettings();
      new Notice(
        t("testFailed", {
          message: formatErrorForNotice(error, t("errorCode")),
        }),
        15000
      );
    } finally {
      this.testing = false;
      this.afterDataChange();
    }
  }

  private async runProxyTest(): Promise<void> {
    if (!this.plugin.settings.proxyUrl.trim()) {
      new Notice(t("errorProxyUrl"));
      return;
    }

    this.testingProxy = true;
    this.refreshBusyState();

    try {
      const result = await testProxy(this.plugin.settings, PROXY_TEST_URL);
      new Notice(
        t("proxyTestSuccess", {
          url: result.url,
          status: result.status,
        }),
        5000
      );
    } catch (error) {
      new Notice(
        t("proxyTestFailed", {
          message: formatErrorForNotice(error, t("errorCode")),
        }),
        15000
      );
    } finally {
      this.testingProxy = false;
      this.afterDataChange();
    }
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
      button.setButtonText(t("resetPrompt")).onClick(() => {
        void this.resetPrompt();
      })
    );
  }
}
