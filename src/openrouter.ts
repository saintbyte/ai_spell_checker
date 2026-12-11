import { OpenRouter, HTTPClient, type Fetcher } from "@openrouter/sdk";

export const OPENROUTER_HTTP_REFERER = "https://obsidian.md";
export const OPENROUTER_APP_TITLE = "AI Spell Checker";

export const OPENROUTER_MODELS_TIMEOUT_MS = 30000;
export const OPENROUTER_CHAT_TIMEOUT_MS = 120000;

export class OpenRouterApiError extends Error {
  statusCode?: number;
  responseBody?: string;

  constructor(
    message: string,
    opts?: { statusCode?: number; responseBody?: string }
  ) {
    super(message);
    this.name = "OpenRouterApiError";
    this.statusCode = opts?.statusCode;
    this.responseBody = opts?.responseBody;
  }
}

type NodeHttp = typeof import("http");
type NodeHttps = typeof import("https");

function resolveNodeRequire(): NodeJS.Require | undefined {
  const windowRequire =
    typeof window !== "undefined"
      ? (window as unknown as { require?: NodeJS.Require }).require
      : undefined;
  const globalRequire = (globalThis as unknown as { require?: NodeJS.Require })
    .require;
  const localRequire = typeof require !== "undefined" ? require : undefined;
  return windowRequire ?? globalRequire ?? localRequire;
}

async function loadNodeModules(): Promise<{
  http: NodeHttp;
  https: NodeHttps;
  HttpsProxyAgent: (typeof import("https-proxy-agent"))["HttpsProxyAgent"];
  HttpProxyAgent: (typeof import("http-proxy-agent"))["HttpProxyAgent"];
}> {
  const nodeRequire = resolveNodeRequire();
  if (!nodeRequire) {
    throw new OpenRouterApiError(
      "Node networking modules are unavailable in this environment."
    );
  }
  const http = nodeRequire("http") as NodeHttp;
  const https = nodeRequire("https") as NodeHttps;
  const { HttpsProxyAgent } = await import("https-proxy-agent");
  const { HttpProxyAgent } = await import("http-proxy-agent");
  return { http, https, HttpsProxyAgent, HttpProxyAgent };
}

function headerPairs(
  headers: RequestInit["headers"] | undefined
): [string, string][] {
  if (!headers) return [];
  if (Array.isArray(headers)) return headers as [string, string][];
  return Object.entries(headers as Record<string, string>);
}

export function createNodeFetch(
  proxyUrl: string | undefined,
  timeoutMs: number
): (input: RequestInfo | URL, init?: RequestInit) => Promise<Response> {
  return async (input, init) => {
    const { http, https, HttpsProxyAgent, HttpProxyAgent } =
      await loadNodeModules();

    let url: URL;
    let method: string;
    const headers: Record<string, string> = {};
    let body: string | undefined;

    if (input instanceof Request) {
      url = new URL(input.url);
      method = input.method.toUpperCase();
      input.headers.forEach((value, key) => {
        headers[key] = value;
      });
      if (input.body !== null) {
        body = await input.text();
      }
      if (init) {
        if (init.method) method = init.method.toUpperCase();
        for (const [key, value] of headerPairs(init.headers)) {
          headers[key] = String(value);
        }
      }
    } else {
      url = new URL(typeof input === "string" ? input : input.toString());
      method = (init?.method ?? "GET").toUpperCase();
      for (const [key, value] of headerPairs(init?.headers)) {
        headers[key] = String(value);
      }
      if (init?.body !== undefined && init?.body !== null) {
        body =
          typeof init.body === "string" ? init.body : String(init.body);
      }
    }

    const isHttps = url.protocol === "https:";
    const transport = isHttps ? https : http;
    let agent: unknown;
    const trimmedProxy = (proxyUrl || "").trim();
    if (trimmedProxy) {
      try {
        agent = isHttps
          ? new HttpsProxyAgent(trimmedProxy)
          : new HttpProxyAgent(trimmedProxy);
      } catch (error) {
        throw new OpenRouterApiError(
          `Proxy setup failed: ${(error as Error).message}`
        );
      }
    }

    return new Promise<Response>((resolve, reject) => {
      const request = transport.request(
        {
          hostname: url.hostname,
          port: url.port || (isHttps ? 443 : 80),
          path: url.pathname + url.search,
          method,
          headers,
          agent: agent as never,
          timeout: timeoutMs,
        },
        (response) => {
          const chunks: Buffer[] = [];
          response.on("data", (chunk: Buffer) =>
            chunks.push(Buffer.from(chunk))
          );
          response.on("end", () => {
            const text = Buffer.concat(chunks).toString("utf8");
            const responseHeaders: Record<string, string> = {};
            if (response.headers) {
              for (const [key, value] of Object.entries(
                response.headers as unknown as Record<string, string>
              )) {
                responseHeaders[key] = String(value);
              }
            }
            resolve(
              new Response(text, {
                status: response.statusCode ?? 0,
                statusText: response.statusMessage ?? "",
                headers: responseHeaders,
              })
            );
          });
          response.on("error", (error: Error) =>
            reject(new OpenRouterApiError(error.message))
          );
        }
      );

      request.on("timeout", () =>
        request.destroy(new OpenRouterApiError("Request timed out"))
      );
      request.on("error", (error: Error) =>
        reject(new OpenRouterApiError(error.message))
      );

      if (body) {
        request.write(body);
      }
      request.end();
    });
  };
}

export interface OpenRouterClientConfig {
  baseUrl: string;
  apiKey: string;
  proxyUrl?: string;
  timeoutMs: number;
}

export function createOpenRouterClient(
  config: OpenRouterClientConfig,
  fetchImpl?: Fetcher
) {
  const fetch = fetchImpl ?? createNodeFetch(config.proxyUrl, config.timeoutMs);
  const httpClient = new HTTPClient({ fetcher: fetch });
  return new OpenRouter({
    apiKey: config.apiKey.trim(),
    serverURL: config.baseUrl || undefined,
    httpReferer: OPENROUTER_HTTP_REFERER,
    appTitle: OPENROUTER_APP_TITLE,
    timeoutMs: config.timeoutMs,
    httpClient,
  });
}

function mapSdkError(error: unknown): OpenRouterApiError {
  if (error instanceof OpenRouterApiError) return error;
  const raw = error as {
    statusCode?: number;
    response?: { status?: number; body?: unknown };
    body?: unknown;
  };
  const statusCode = raw.statusCode ?? raw.response?.status;
  let responseBody: string | undefined;
  try {
    responseBody = (raw.body ?? raw.response?.body) as string | undefined;
    if (typeof responseBody === "object" && responseBody !== null) {
      responseBody = JSON.stringify(responseBody);
    }
  } catch {
    responseBody = undefined;
  }
  const message = error instanceof Error ? error.message : String(error);
  return new OpenRouterApiError(message, { statusCode, responseBody });
}

export type ChatMessage = { role: "system" | "user"; content: string };

export async function openRouterListModels(
  config: OpenRouterClientConfig,
  fetchImpl?: Fetcher
): Promise<string[]> {
  const sdk = createOpenRouterClient(config, fetchImpl);
  try {
    const iterator = await sdk.models.list();
    const page = (iterator as unknown as { result?: { data?: unknown[] } }).result ?? iterator;
    const data = (page as { data?: unknown[] } | undefined)?.data ?? [];
    return data
      .map((entry) => {
        const record = entry as { id?: unknown; slug?: unknown };
        if (typeof record.id === "string") return record.id;
        if (typeof record.slug === "string") return record.slug;
        return undefined;
      })
      .filter((id): id is string => Boolean(id))
      .sort((a, b) => a.localeCompare(b));
  } catch (error) {
    throw mapSdkError(error);
  }
}

export async function openRouterChat(
  config: OpenRouterClientConfig,
  model: string,
  messages: ChatMessage[],
  temperature?: number,
  fetchImpl?: Fetcher
): Promise<string> {
  const sdk = createOpenRouterClient(config, fetchImpl);
  try {
    const result = await sdk.chat.send({
      chatRequest: { model, messages, temperature, stream: false },
    });
    const content = result.choices?.[0]?.message?.content;
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
      return content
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
    return "";
  } catch (error) {
    throw mapSdkError(error);
  }
}
