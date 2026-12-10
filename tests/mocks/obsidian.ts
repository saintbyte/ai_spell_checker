export interface MockRequestUrlOptions {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  throw?: boolean;
}

export interface MockRequestUrlResponse {
  status: number;
  text: string;
}

export type MockRequestUrlHandler = (
  options: MockRequestUrlOptions
) => Promise<MockRequestUrlResponse> | MockRequestUrlResponse;

export interface TestState {
  notices: Array<{ message: string; timeout?: number }>;
  events: Array<{ name: string; callback: (...args: any[]) => unknown }>;
  commands: any[];
  settingsTabs: any[];
}

export const testState: TestState = {
  notices: [],
  events: [],
  commands: [],
  settingsTabs: [],
};

let handler: MockRequestUrlHandler | null = null;

export function setRequestUrlHandler(next: MockRequestUrlHandler): void {
  handler = next;
}

export function resetRequestUrlHandler(): void {
  handler = null;
}

export async function requestUrl(
  options: MockRequestUrlOptions
): Promise<MockRequestUrlResponse> {
  if (!handler) {
    throw new Error("requestUrl handler is not configured");
  }
  return handler(options);
}

export class Notice {
  message: string;
  timeout?: number;

  constructor(message = "", timeout?: number) {
    this.message = message;
    this.timeout = timeout;
    testState.notices.push({ message, timeout });
  }

  hide(): void {}

  setMessage(message: string): this {
    this.message = message;
    return this;
  }
}

export class Plugin {
  app: any;
  manifest: any;
  __data: unknown = null;

  constructor(app: any, manifest: any) {
    this.app = app;
    this.manifest = manifest;
  }

  async loadData(): Promise<unknown> {
    return this.__data;
  }

  async saveData(data: unknown): Promise<void> {
    this.__data = data;
  }

  addSettingTab(tab: any): void {
    testState.settingsTabs.push(tab);
  }

  registerEvent(ref: any): any {
    testState.events.push(ref);
    return ref;
  }

  addCommand(command: any): any {
    testState.commands.push(command);
    return command;
  }
}

export class PluginSettingTab {
  app: any;
  plugin: any;
  containerEl: any;

  constructor(app: any, plugin: any) {
    this.app = app;
    this.plugin = plugin;
    this.containerEl = {};
  }
}

export class Setting {
  constructor(public containerEl: any) {}
}

export let apiVersion = "1.16.0";

export function setApiVersion(value: string): void {
  apiVersion = value;
}

export const Platform = {
  isDesktop: true,
  isDesktopApp: true,
  isMobile: false,
  isMobileApp: false,
};

if (typeof window === "undefined") {
  (globalThis as unknown as { window: { require: NodeJS.Require } }).window = {
    require,
  };
}

export class App {}
