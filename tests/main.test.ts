import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  resetRequestUrlHandler,
  setRequestUrlHandler,
  testState,
  type MockRequestUrlOptions,
} from "./mocks/obsidian";
import AISpellCheckerPlugin from "../src/main";

interface Cursor {
  line: number;
  ch: number;
}

interface Replacement {
  text: string;
  from: Cursor;
  to: Cursor;
}

interface FakeMenuItem {
  title: string;
  icon: string;
  click: (() => unknown) | null;
  setTitle(value: string): FakeMenuItem;
  setIcon(value: string): FakeMenuItem;
  onClick(callback: () => unknown): FakeMenuItem;
}

interface FakeMenu {
  items: FakeMenuItem[];
  addItem(build: (item: FakeMenuItem) => unknown): void;
}

interface FakeEditor {
  selection: string;
  replacements: Replacement[];
  getSelection(): string;
  getCursor(which: "from" | "to"): Cursor;
  replaceRange(text: string, from: Cursor, to: Cursor): void;
}

interface FakeApp {
  events: Array<{
    name: string;
    callback: (...args: any[]) => unknown;
  }>;
  workspace: {
    on(name: string, callback: (...args: any[]) => unknown): unknown;
  };
}

function createMenu(): FakeMenu {
  const items: FakeMenuItem[] = [];
  return {
    items,
    addItem(build: (item: FakeMenuItem) => unknown) {
      const item: FakeMenuItem = {
        title: "",
        icon: "",
        click: null,
        setTitle(value) {
          this.title = value;
          return this;
        },
        setIcon(value) {
          this.icon = value;
          return this;
        },
        onClick(callback) {
          this.click = callback;
          return this;
        },
      };
      build(item);
      items.push(item);
    },
  };
}

function createEditor(selection: string): FakeEditor {
  const replacements: Replacement[] = [];
  return {
    selection,
    replacements,
    getSelection() {
      return this.selection;
    },
    getCursor(which) {
      return which === "from"
        ? { line: 0, ch: 0 }
        : { line: 0, ch: this.selection.length };
    },
    replaceRange(text, from, to) {
      this.replacements.push({ text, from, to });
    },
  };
}

function createApp(): FakeApp {
  const events: FakeApp["events"] = [];
  return {
    events,
    workspace: {
      on(name, callback) {
        const ref = { name, callback };
        events.push(ref);
        return ref;
      },
    },
  };
}

async function waitFor(
  predicate: () => boolean,
  timeoutMs = 2000
): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error("condition was not met in time");
}

function persistedSettings() {
  return {
    uiLanguage: "en",
    textLanguage: "auto",
    provider: "openai",
    baseUrl: "https://api.example.com/v1",
    apiKey: "secret",
    proxyUrl: "",
    model: "test-model",
    prompt: "fix",
    availableModels: ["test-model"],
    verified: true,
  };
}

beforeEach(() => {
  resetRequestUrlHandler();
  testState.notices.length = 0;
  testState.events.length = 0;
  testState.commands.length = 0;
  testState.settingsTabs.length = 0;
});

test("editor menu adds the fix item only when text is selected", async () => {
  const app = createApp();
  const plugin = new AISpellCheckerPlugin(app as any, {} as any);
  (plugin as any).__data = persistedSettings();
  await plugin.onload();

  const editorMenu = app.events.find((event) => event.name === "editor-menu");
  assert.ok(editorMenu);

  const emptyMenu = createMenu();
  editorMenu!.callback(emptyMenu, createEditor(""));
  assert.equal(emptyMenu.items.length, 0);

  const whitespaceMenu = createMenu();
  editorMenu!.callback(whitespaceMenu, createEditor("   "));
  assert.equal(whitespaceMenu.items.length, 0);

  const selectedMenu = createMenu();
  editorMenu!.callback(selectedMenu, createEditor("ашибка"));
  assert.equal(selectedMenu.items.length, 1);
  assert.match(selectedMenu.items[0].title, /Fix spelling/);
  assert.equal(selectedMenu.items[0].icon, "wand-2");
});

test("clicking the menu item sends the selection and replaces it", async () => {
  const requests: MockRequestUrlOptions[] = [];
  setRequestUrlHandler((options) => {
    requests.push(options);
    return {
      status: 200,
      text: JSON.stringify({ choices: [{ message: { content: "исправка" } }] }),
    };
  });

  const app = createApp();
  const plugin = new AISpellCheckerPlugin(app as any, {} as any);
  (plugin as any).__data = persistedSettings();
  await plugin.onload();

  const editorMenu = app.events.find((event) => event.name === "editor-menu");
  assert.ok(editorMenu);

  const editor = createEditor("  ашибка  ");
  const menu = createMenu();
  editorMenu!.callback(menu, editor);

  const item = menu.items[0];
  assert.ok(item.click);
  item.click!();

  await waitFor(() => editor.replacements.length === 1);

  assert.equal(editor.replacements[0].text, "исправка");
  assert.deepEqual(editor.replacements[0].from, { line: 0, ch: 0 });
  assert.deepEqual(editor.replacements[0].to, {
    line: 0,
    ch: editor.selection.length,
  });

  assert.equal(requests.length, 1);
  const body = JSON.parse(requests[0].body ?? "{}");
  assert.equal(body.messages[1].content, "  ашибка  ");
  assert.match(body.messages[0].content, /^fix/);
  assert.match(body.messages[0].content, /Detect the language/);
  assert.ok(
    testState.notices.some((notice) => notice.message.includes("Text fixed"))
  );
});

test("selected text language is passed to the model prompt", async () => {
  const requests: MockRequestUrlOptions[] = [];
  setRequestUrlHandler((options) => {
    requests.push(options);
    return {
      status: 200,
      text: JSON.stringify({ choices: [{ message: { content: "fixed" } }] }),
    };
  });

  const app = createApp();
  const plugin = new AISpellCheckerPlugin(app as any, {} as any);
  (plugin as any).__data = { ...persistedSettings(), textLanguage: "ru" };
  await plugin.onload();

  const editorMenu = app.events.find((event) => event.name === "editor-menu");
  assert.ok(editorMenu);

  const editor = createEditor("ашибка");
  const menu = createMenu();
  editorMenu!.callback(menu, editor);
  menu.items[0].click!();

  await waitFor(() => editor.replacements.length === 1);

  const body = JSON.parse(requests[0].body ?? "{}");
  assert.match(body.messages[0].content, /Russian/);
  assert.match(body.messages[0].content, /do not translate/);
});

test("command is registered and warns when nothing is selected", async () => {
  const app = createApp();
  const plugin = new AISpellCheckerPlugin(app as any, {} as any);
  (plugin as any).__data = persistedSettings();
  await plugin.onload();

  const command = testState.commands.find(
    (entry) => entry.id === "correct-selection"
  );
  assert.ok(command);

  command.editorCallback(createEditor(""));

  assert.ok(
    testState.notices.some((notice) =>
      notice.message.includes("Select some text")
    )
  );
});
