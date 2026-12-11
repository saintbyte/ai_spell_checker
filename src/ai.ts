import { Platform, apiVersion, requestUrl } from "obsidian";
import { t } from "./i18n";
import {
  openRouterListModels,
  openRouterChat,
  OPENROUTER_MODELS_TIMEOUT_MS,
  OPENROUTER_CHAT_TIMEOUT_MS,
  OpenRouterApiError,
} from "./openrouter";

type Fetcher = (
  input: RequestInfo | URL,
  init?: RequestInit
) => Promise<Response>;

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

export class AIError extends Error {
  statusCode?: number;
  responseBody?: string;
  errorCode?: string;

  constructor(
    message: string,
    options?: { statusCode?: number; responseBody?: string; errorCode?: string }
  ) {
    super(message);
    this.name = "AIError";
    this.statusCode = options?.statusCode;
    this.responseBody = options?.responseBody;
    this.errorCode = options?.errorCode;
  }
}

export function formatErrorForNotice(
  error: unknown,
  errorCodeLabel: string
): string {
  if (!(error instanceof AIError)) {
    return (error as Error)?.message ?? String(error);
  }
  const lines: string[] = [error.message];
  if (error.errorCode && !error.message.includes(`(${error.errorCode})`)) {
    lines.push(`${errorCodeLabel}: ${error.errorCode}`);
  }
  const body = (error.responseBody || "").trim();
  if (body) {
    lines.push(truncateText(prettyJson(body), 1500));
  }
  return lines.join("\n");
}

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
    Authorization: `Bearer ${config.apiKey.trim()}`,
  };
  if (config.provider === "openrouter") {
    headers["HTTP-Referer"] = "https://obsidian.md";
    headers["X-Title"] = "AI Spell Checker";
  }
  return headers;
}

function extractErrorCode(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") {
    return undefined;
  }
  const record = payload as {
    code?: unknown;
    error?: { code?: unknown; type?: unknown };
  };
  const code =
    record.code ?? record.error?.code ?? record.error?.type ?? undefined;
  if (typeof code === "string" || typeof code === "number") {
    return String(code);
  }
  return undefined;
}

function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  return text.slice(0, maxLength) + "…";
}

function prettyJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

function formatHttpError(response: SimpleResponse): AIError {
  const raw = (response.text || "").trim();
  let detail = raw;
  let errorCode: string | undefined;

  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      errorCode = extractErrorCode(parsed);
      const parsedDetail =
        (parsed as { error?: { message?: unknown; error?: { message?: unknown } }; message?: unknown })
          ?.error?.message ??
        (parsed as { error?: { error?: { message?: unknown } } })?.error?.error
          ?.message ??
        (parsed as { message?: unknown })?.message;
      if (typeof parsedDetail === "string" && parsedDetail.trim()) {
        detail = parsedDetail;
      }
    } catch {
      // Keep the raw response body when it is not valid JSON.
    }
  }

  detail = truncateText(detail, 500);
  const codePart = errorCode ? ` (${errorCode})` : "";
  const message = `HTTP ${response.status}${codePart}${detail ? `: ${detail}` : ""}`;
  return new AIError(message, {
    statusCode: response.status,
    responseBody: raw || undefined,
    errorCode,
  });
}

function toOpenRouterAIError(error: unknown): AIError {
  if (error instanceof OpenRouterApiError) {
    return new AIError(error.message, {
      statusCode: error.statusCode,
      responseBody: error.responseBody,
    });
  }
  return new AIError(
    error instanceof Error ? error.message : String(error)
  );
}

function resolveNodeRequire(): NodeJS.Require | undefined {
  const windowRequire = (window as unknown as { require?: NodeJS.Require })
    .require;
  const globalRequire = (globalThis as unknown as { require?: NodeJS.Require })
    .require;
  const localRequire =
    typeof require !== "undefined" ? require : undefined;
  return windowRequire ?? globalRequire ?? localRequire;
}

function platformDetails(): string {
  const processPlatform =
    typeof process !== "undefined" ? process.platform : "unknown";
  const windowRequire = (window as unknown as { require?: unknown }).require;
  const globalRequire = (globalThis as unknown as { require?: unknown })
    .require;
  return [
    `platform=${processPlatform}`,
    `isDesktop=${String(Platform.isDesktop)}`,
    `isDesktopApp=${String(Platform.isDesktopApp)}`,
    `isMobile=${String(Platform.isMobile)}`,
    `isMobileApp=${String(Platform.isMobileApp)}`,
    `apiVersion=${apiVersion}`,
    `window.require=${typeof windowRequire}`,
    `require=${typeof globalRequire}`,
  ].join(", ");
}

async function nodeProxyRequest(
  options: RequestOptions
): Promise<SimpleResponse> {
  if (Platform.isMobileApp) {
    throw new AIError(
      `${t("proxyDesktopOnly")} ${t("detectedPlatform", {
        details: platformDetails(),
      })}`
    );
  }

  const details = (): string =>
    t("detectedPlatform", { details: platformDetails() });

  const nodeRequire = resolveNodeRequire();
  if (!nodeRequire) {
    throw new AIError(`${t("proxyDesktopOnly")} ${details()}`);
  }

  let http: typeof import("http");
  let https: typeof import("https");
  let HttpsProxyAgent: (typeof import("https-proxy-agent"))["HttpsProxyAgent"];
  let HttpProxyAgent: (typeof import("http-proxy-agent"))["HttpProxyAgent"];

  try {
    http = nodeRequire("http") as typeof import("http");
    https = nodeRequire("https") as typeof import("https");
    ({ HttpsProxyAgent } = await import("https-proxy-agent"));
    ({ HttpProxyAgent } = await import("http-proxy-agent"));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new AIError(
      `${t("proxyDesktopOnly")} ${details()} (${reason})`
    );
  }

  let target: URL;
  try {
    target = new URL(options.url);
  } catch {
    throw new AIError(t("invalidUrl", { url: options.url }));
  }

  const isHttps = target.protocol === "https:";
  const proxyUrl = (options.proxyUrl || "").trim();
  let agent: unknown;
  try {
    agent = isHttps
      ? new HttpsProxyAgent(proxyUrl)
      : new HttpProxyAgent(proxyUrl);
  } catch (error) {
    throw new AIError(
      t("proxySetupFailed", { message: (error as Error).message })
    );
  }

  const transport = isHttps ? https : http;
  return new Promise<SimpleResponse>((resolve, reject) => {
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

export const PROXY_TEST_URL = "http://kernel.org";

export interface ProxyTestResult {
  url: string;
  status: number;
}

const PROXY_TEST_FALLBACK_URL = PROXY_TEST_URL;

function proxyTestTarget(
  config: Pick<AIConfig, "proxyUrl"> & { baseUrl?: string }
): string {
  const baseUrl = (config.baseUrl || "").trim();
  return baseUrl ? modelsUrl(baseUrl) : PROXY_TEST_FALLBACK_URL;
}

export async function testProxy(
  config: Pick<AIConfig, "proxyUrl"> & { baseUrl?: string },
  targetUrl: string = proxyTestTarget(config)
): Promise<ProxyTestResult> {
  const proxyUrl = (config.proxyUrl || "").trim();
  if (!proxyUrl) {
    throw new AIError(t("errorProxyUrl"));
  }

  const response = await request({
    url: targetUrl,
    method: "GET",
    headers: { "User-Agent": "AI Spell Checker (Obsidian)" },
    proxyUrl,
    timeoutMs: 15000,
  });

  const isProxyError = response.status === 407 || response.status >= 500;
  if (isProxyError) {
    throw formatHttpError(response);
  }

  return { url: targetUrl, status: response.status };
}

function requireApiKey(config: AIConfig): void {
  if (!config.apiKey || !config.apiKey.trim()) {
    throw new AIError(t("errorApiKey"));
  }
}

export async function fetchModels(
  config: AIConfig,
  fetchImpl?: Fetcher
): Promise<string[]> {
  requireApiKey(config);
  if (config.provider === "openrouter") {
    try {
      return await openRouterListModels(
        {
          baseUrl: normalizeBaseUrl(config.baseUrl),
          apiKey: config.apiKey,
          proxyUrl: config.proxyUrl,
          timeoutMs: OPENROUTER_MODELS_TIMEOUT_MS,
        },
        fetchImpl
      );
    } catch (error) {
      throw toOpenRouterAIError(error);
    }
  }

  const response = await request({
    url: modelsUrl(config.baseUrl),
    method: "GET",
    headers: buildHeaders(config),
    proxyUrl: config.proxyUrl,
    timeoutMs: 30000,
  });

  if (response.status < 200 || response.status >= 300) {
    throw formatHttpError(response);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(response.text);
  } catch {
    throw new AIError(t("modelsParseError"), {
      statusCode: response.status,
      responseBody: (response.text || "").trim() || undefined,
    });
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

async function testChatCompletion(
  config: AIConfig,
  fetchImpl?: Fetcher
): Promise<void> {
  requireApiKey(config);
  if (!config.model) {
    throw new AIError(t("modelNotSelectedForTest"));
  }
  const body = JSON.stringify({
    model: config.model,
    messages: [{ role: "user", content: "ping" }],
    max_tokens: 1,
    temperature: 0,
  });
  if (config.provider === "openrouter") {
    await correctText(config, "ping", fetchImpl);
    return;
  }
  const response = await request({
    url: chatCompletionsUrl(config.baseUrl),
    method: "POST",
    headers: buildHeaders(config),
    body,
    proxyUrl: config.proxyUrl,
    timeoutMs: 60000,
  });
  if (response.status < 200 || response.status >= 300) {
    throw formatHttpError(response);
  }
}

export async function testConnection(
  config: AIConfig,
  fetchImpl?: Fetcher
): Promise<string[]> {
  try {
    return await fetchModels(config, fetchImpl);
  } catch (error) {
    const message = (error as Error).message;
    if (/HTTP (404|405|501)\b/.test(message)) {
      await testChatCompletion(config, fetchImpl);
      return [];
    }
    throw error;
  }
}

export async function correctText(
  config: AIConfig,
  text: string,
  fetchImpl?: Fetcher
): Promise<string> {
  requireApiKey(config);
  if (!config.model) {
    throw new AIError(t("modelNotSelected"));
  }
  if (!config.prompt || !config.prompt.trim()) {
    throw new AIError(t("promptNotSet"));
  }

  const systemPrompt = buildSystemPrompt(config.prompt, config.language);
  const messages = [
    { role: "system" as const, content: systemPrompt },
    { role: "user" as const, content: text },
  ];

  if (config.provider === "openrouter") {
    try {
      const completion = await openRouterChat(
        {
          baseUrl: normalizeBaseUrl(config.baseUrl),
          apiKey: config.apiKey,
          proxyUrl: config.proxyUrl,
          timeoutMs: OPENROUTER_CHAT_TIMEOUT_MS,
        },
        config.model,
        messages,
        0,
        fetchImpl
      );
      const result = completion.trim();
      if (!result) {
        throw new AIError(t("emptyResponse"));
      }
      return result;
    } catch (error) {
      if (error instanceof AIError) throw error;
      throw toOpenRouterAIError(error);
    }
  }

  const body = JSON.stringify({
    model: config.model,
    messages,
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
    throw formatHttpError(response);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(response.text);
  } catch {
    throw new AIError(t("responseParseError"), {
      statusCode: response.status,
      responseBody: (response.text || "").trim() || undefined,
    });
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
    throw new AIError(t("emptyResponse"), {
      statusCode: response.status,
      responseBody: (response.text || "").trim() || undefined,
    });
  }
  return result;
}
