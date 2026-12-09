import { requestUrl } from "obsidian";
import { t } from "./i18n";

export type ProviderType = "openai" | "openrouter";

export interface AIConfig {
  provider: ProviderType;
  baseUrl: string;
  apiKey: string;
  proxyUrl: string;
  model: string;
  prompt: string;
  language?: string;
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  ru: "Russian",
  uk: "Ukrainian",
  de: "German",
  fr: "French",
  es: "Spanish",
  it: "Italian",
  pt: "Portuguese",
  pl: "Polish",
  nl: "Dutch",
  tr: "Turkish",
  ar: "Arabic",
  zh: "Chinese",
  ja: "Japanese",
  ko: "Korean",
};

function languageInstruction(language?: string): string {
  const code = (language || "auto").trim();
  if (!code || code === "auto") {
    return (
      "Detect the language of the input text and keep the text in the same " +
      "language. Do not translate it."
    );
  }
  const name = LANGUAGE_NAMES[code] ?? code;
  return `The text is written in ${name}. Correct it in ${name} and do not translate it.`;
}

export function buildSystemPrompt(
  prompt: string,
  language?: string
): string {
  return `${prompt.trim()}\n\n${languageInstruction(language)}`;
}

interface SimpleResponse {
  status: number;
  text: string;
}

interface RequestOptions {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
  proxyUrl?: string;
  timeoutMs: number;
}

export class AIError extends Error {}

export function normalizeBaseUrl(url: string): string {
  let result = (url || "").trim();
  result = result.replace(/\/+$/, "");
  result = result.replace(/\/chat\/completions$/i, "");
  result = result.replace(/\/models$/i, "");
  result = result.replace(/\/+$/, "");
  return result;
}

export function chatCompletionsUrl(url: string): string {
  return normalizeBaseUrl(url) + "/chat/completions";
}

export function modelsUrl(url: string): string {
  return normalizeBaseUrl(url) + "/models";
}

function buildHeaders(config: AIConfig): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${config.apiKey}`,
  };
  if (config.provider === "openrouter") {
    headers["HTTP-Referer"] = "https://obsidian.md";
    headers["X-Title"] = "AI Spell Checker";
  }
  return headers;
}

function formatHttpError(response: SimpleResponse): string {
  let detail = (response.text || "").trim();
  if (detail) {
    try {
      const parsed = JSON.parse(detail);
      detail =
        parsed?.error?.message ??
        parsed?.error?.error?.message ??
        parsed?.message ??
        detail;
    } catch {
    }
  }
  if (detail.length > 500) {
    detail = detail.slice(0, 500) + "…";
  }
  return `HTTP ${response.status}${detail ? `: ${detail}` : ""}`;
}

function nodeProxyRequest(options: RequestOptions): Promise<SimpleResponse> {
  return new Promise<SimpleResponse>((resolve, reject) => {
    let http: typeof import("http");
    let https: typeof import("https");
    let HttpsProxyAgent: new (proxy: string | URL) => unknown;
    let HttpProxyAgent: new (proxy: string | URL) => unknown;

    try {
      http = require("http");
      https = require("https");
      ({ HttpsProxyAgent } = require("https-proxy-agent"));
      ({ HttpProxyAgent } = require("http-proxy-agent"));
    } catch {
      reject(new AIError(t("proxyDesktopOnly")));
      return;
    }

    let target: URL;
    try {
      target = new URL(options.url);
    } catch {
      reject(new AIError(t("invalidUrl", { url: options.url })));
      return;
    }

    const isHttps = target.protocol === "https:";
    const proxyUrl = (options.proxyUrl || "").trim();
    let agent: unknown;
    try {
      agent = isHttps
        ? new HttpsProxyAgent(proxyUrl)
        : new HttpProxyAgent(proxyUrl);
    } catch (error) {
      reject(
        new AIError(
          t("proxySetupFailed", { message: (error as Error).message })
        )
      );
      return;
    }

    const transport = isHttps ? https : http;
    const request = transport.request(
      {
        hostname: target.hostname,
        port: target.port || (isHttps ? 443 : 80),
        path: target.pathname + target.search,
        method: options.method,
        headers: options.headers,
        agent: agent as never,
        timeout: options.timeoutMs,
      },
      (response: import("http").IncomingMessage) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) =>
          chunks.push(Buffer.from(chunk))
        );
        response.on("end", () =>
          resolve({
            status: response.statusCode ?? 0,
            text: Buffer.concat(chunks).toString("utf8"),
          })
        );
        response.on("error", (error: Error) =>
          reject(new AIError(error.message))
        );
      }
    );

    request.on("timeout", () =>
      request.destroy(new AIError(t("requestTimeout")))
    );
    request.on("error", (error: Error) => reject(new AIError(error.message)));

    if (options.body) {
      request.write(options.body);
    }
    request.end();
  });
}

async function request(options: RequestOptions): Promise<SimpleResponse> {
  if (options.proxyUrl && options.proxyUrl.trim()) {
    return nodeProxyRequest(options);
  }

  try {
    const response = await requestUrl({
      url: options.url,
      method: options.method,
      headers: options.headers,
      body: options.body,
      throw: false,
    });
    return { status: response.status, text: response.text };
  } catch (error) {
    throw new AIError(t("networkError", { message: (error as Error).message }));
  }
}

export async function fetchModels(config: AIConfig): Promise<string[]> {
  const response = await request({
    url: modelsUrl(config.baseUrl),
    method: "GET",
    headers: buildHeaders(config),
    proxyUrl: config.proxyUrl,
    timeoutMs: 30000,
  });

  if (response.status < 200 || response.status >= 300) {
    throw new AIError(formatHttpError(response));
  }

  let payload: unknown;
  try {
    payload = JSON.parse(response.text);
  } catch {
    throw new AIError(t("modelsParseError"));
  }

  const record = payload as {
    data?: unknown;
    models?: unknown;
  };
  const rawList = Array.isArray(record.data)
    ? record.data
    : Array.isArray(record.models)
    ? record.models
    : [];

  const ids = rawList
    .map((entry) => {
      if (typeof entry === "string") return entry;
      if (entry && typeof entry === "object") {
        const model = entry as { id?: unknown; name?: unknown };
        if (typeof model.id === "string") return model.id;
        if (typeof model.name === "string") return model.name;
      }
      return undefined;
    })
    .filter((id): id is string => typeof id === "string" && id.length > 0);

  return Array.from(new Set(ids)).sort((a, b) => a.localeCompare(b));
}

async function testChatCompletion(config: AIConfig): Promise<void> {
  if (!config.model) {
    throw new AIError(t("modelNotSelectedForTest"));
  }
  const body = JSON.stringify({
    model: config.model,
    messages: [{ role: "user", content: "ping" }],
    max_tokens: 1,
    temperature: 0,
  });
  const response = await request({
    url: chatCompletionsUrl(config.baseUrl),
    method: "POST",
    headers: buildHeaders(config),
    body,
    proxyUrl: config.proxyUrl,
    timeoutMs: 60000,
  });
  if (response.status < 200 || response.status >= 300) {
    throw new AIError(formatHttpError(response));
  }
}

export async function testConnection(config: AIConfig): Promise<string[]> {
  try {
    return await fetchModels(config);
  } catch (error) {
    const message = (error as Error).message;
    if (/HTTP (404|405|501)\b/.test(message)) {
      await testChatCompletion(config);
      return [];
    }
    throw error;
  }
}

export async function correctText(
  config: AIConfig,
  text: string
): Promise<string> {
  if (!config.model) {
    throw new AIError(t("modelNotSelected"));
  }
  if (!config.prompt || !config.prompt.trim()) {
    throw new AIError(t("promptNotSet"));
  }

  const body = JSON.stringify({
    model: config.model,
    messages: [
      {
        role: "system",
        content: buildSystemPrompt(config.prompt, config.language),
      },
      { role: "user", content: text },
    ],
    temperature: 0,
  });

  const response = await request({
    url: chatCompletionsUrl(config.baseUrl),
    method: "POST",
    headers: buildHeaders(config),
    body,
    proxyUrl: config.proxyUrl,
    timeoutMs: 120000,
  });

  if (response.status < 200 || response.status >= 300) {
    throw new AIError(formatHttpError(response));
  }

  let payload: unknown;
  try {
    payload = JSON.parse(response.text);
  } catch {
    throw new AIError(t("responseParseError"));
  }

  const choices = (payload as {
    choices?: Array<{ message?: { content?: unknown } }>;
  }).choices;
  const content = choices?.[0]?.message?.content;

  let result = "";
  if (typeof content === "string") {
    result = content;
  } else if (Array.isArray(content)) {
    result = content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object") {
          const typed = part as { text?: unknown };
          if (typeof typed.text === "string") return typed.text;
        }
        return "";
      })
      .join("");
  }

  result = result.trim();
  if (!result) {
    throw new AIError(t("emptyResponse"));
  }
  return result;
}
