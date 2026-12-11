import { Editor, Notice, Plugin, type EditorPosition } from "obsidian";
import {
  correctText,
  formatErrorForNotice,
  type AIConfig,
} from "./ai";
import { getLanguage, setLanguage, t } from "./i18n";
import {
  type AISpellCheckerSettings,
  AISpellCheckerSettingTab,
  DEFAULT_SETTINGS,
  defaultPrompt,
} from "./settings";
import { resolveApiKey, type SecretStore } from "./secrets";

export default class AISpellCheckerPlugin extends Plugin {
  settings: AISpellCheckerSettings;
  private busy = false;

  async onload(): Promise<void> {
    await this.loadSettings();

    this.addSettingTab(new AISpellCheckerSettingTab(this.app, this));

    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor) => {
        const selection = editor.getSelection();
        if (!selection || !selection.trim()) {
          return;
        }
        const from = editor.getCursor("from");
        const to = editor.getCursor("to");
        menu.addItem((item) =>
          item
            .setTitle(t("menuFix"))
            .setIcon("wand-2")
            .onClick(() => {
              void this.correctSelection(editor, selection, from, to);
            })
        );
      })
    );

    this.addCommand({
      id: "correct-selection",
      name: t("commandFix"),
      editorCallback: (editor: Editor) => {
        const selection = editor.getSelection();
        if (!selection || !selection.trim()) {
          new Notice(t("noticeSelectFirst"));
          return;
        }
        void this.correctSelection(
          editor,
          selection,
          editor.getCursor("from"),
          editor.getCursor("to")
        );
      },
    });
  }

  async loadSettings(): Promise<void> {
    const stored = (await this.loadData()) as Partial<AISpellCheckerSettings> | null;
    this.settings = Object.assign({}, DEFAULT_SETTINGS, stored ?? {});
    if (!Array.isArray(this.settings.availableModels)) {
      this.settings.availableModels = [];
    }
    setLanguage(this.settings.uiLanguage);
    const storedPrompt = stored?.prompt;
    if (!storedPrompt || !storedPrompt.trim()) {
      this.settings.prompt = defaultPrompt(getLanguage());
    }
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  private validateSettings(): string | null {
    if (!this.settings.baseUrl || !this.settings.baseUrl.trim()) {
      return t("errorBaseUrl");
    }
    if (!this.settings.apiKey || !this.settings.apiKey.trim()) {
      return t("errorApiKey");
    }
    if (!this.settings.model || !this.settings.model.trim()) {
      return t("errorModel");
    }
    return null;
  }

  getAIConfig(): AIConfig {
    const secretStorage = (this.app as unknown as {
      secretStorage?: SecretStore;
    }).secretStorage;
    return {
      provider: this.settings.provider,
      baseUrl: this.settings.baseUrl,
      apiKey: resolveApiKey(this.settings.apiKey, secretStorage),
      proxyUrl: this.settings.proxyUrl,
      model: this.settings.model,
      prompt: this.settings.prompt,
      language: this.settings.textLanguage,
    };
  }

  private async correctSelection(
    editor: Editor,
    selection: string,
    from: EditorPosition,
    to: EditorPosition
  ): Promise<void> {
    if (this.busy) {
      new Notice(t("noticeBusy"));
      return;
    }

    const validationError = this.validateSettings();
    if (validationError) {
      new Notice(validationError);
      return;
    }

    this.busy = true;
    const progress = new Notice(t("noticeChecking"), 0);

    try {
      const corrected = await correctText(this.getAIConfig(), selection);
      editor.replaceRange(corrected, from, to);
      progress.hide();
      new Notice(t("noticeFixed"));
    } catch (error) {
      progress.hide();
      const details = formatErrorForNotice(error, t("errorCode"));
      new Notice(t("noticeFixFailed", { message: details }), 15000);
      console.error("AI Spell Checker:", error);
    } finally {
      this.busy = false;
    }
  }
}
