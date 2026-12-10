import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  createServer,
  request as httpRequest,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import {
  Platform,
  resetRequestUrlHandler,
  setRequestUrlHandler,
  type MockRequestUrlOptions,
} from "./mocks/obsidian";
import {
  AIError,
  buildSystemPrompt,
  chatCompletionsUrl,
  correctText,
  fetchModels,
  formatErrorForNotice,
  modelsUrl,
  normalizeBaseUrl,
  testConnection,
  testProxy,
  PROXY_TEST_URL,
  type AIConfig,
} from "../src/ai";
import { createNodeFetch } from "../src/openrouter";

const baseConfig: AIConfig = {
  provider: "openai",
  baseUrl: "https://api.example.com/v1",
  apiKey: "secret-key",
  proxyUrl: "",
  model: "test-model",
  prompt: "fix the text",
};

function jsonResponse(status: number, payload: unknown) {
  return { status, text: JSON.stringify(payload) };
}

async function startServer(server: Server): Promise<number> {
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve())
  );
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("failed to determine test server port");
  }
  return address.port;
}

async function stopServer(server: Server): Promise<void> {
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

function createApiServer(seen: string[]): Server {
  return createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      const url = request.url ?? "";
      seen.push(`${request.method} ${url}`);

      if (request.method === "GET" && url.endsWith("/models")) {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ data: [{ id: "proxy-model" }] }));
        return;
      }
      if (request.method === "POST" && url.endsWith("/chat/completions")) {
        const parsed = JSON.parse(body || "{}");
        const userText = parsed.messages?.[1]?.content ?? "";
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(
          JSON.stringify({
            choices: [{ message: { content: `fixed: ${userText}` } }],
          })
        );
        return;
      }
      response.writeHead(404);
      response.end("not found");
    });
  });
}

function createForwardProxy(seen: string[]): Server {
  return createServer((request, response) => {
    seen.push(`${request.method} ${request.url}`);

    let target: URL;
    try {
      target = new URL(request.url ?? "");
    } catch {
      response.writeHead(400);
      response.end("invalid proxy target");
      return;
    }

    const upstream = httpRequest(
      {
        hostname: target.hostname,
        port: target.port,
        path: target.pathname + target.search,
        method: request.method,
        headers: request.headers,
      },
      (upstreamResponse) => {
        response.writeHead(
          upstreamResponse.statusCode ?? 502,
          upstreamResponse.headers
        );
        upstreamResponse.pipe(response);
      }
    );
    upstream.on("error", (error) => {
      response.writeHead(502);
      response.end(String(error));
    });
    request.pipe(upstream);
  });
}

beforeEach(() => {
  resetRequestUrlHandler();
});

test("normalizeBaseUrl handles trailing slashes and known suffixes", () => {
  assert.equal(
    normalizeBaseUrl(" https://api.openai.com/v1/ "),
    "https://api.openai.com/v1"
  );
  assert.equal(
    normalizeBaseUrl("https://api.example.com/v1/chat/completions"),
    "https://api.example.com/v1"
  );
  assert.equal(
    normalizeBaseUrl("https://api.example.com/v1/models/"),
    "https://api.example.com/v1"
  );
  assert.equal(normalizeBaseUrl(""), "");
});

test("endpoint helpers build the right URLs", () => {
  assert.equal(
    chatCompletionsUrl("https://api.example.com/v1"),
    "https://api.example.com/v1/chat/completions"
  );
  assert.equal(
    modelsUrl("https://api.example.com/v1/chat/completions"),
    "https://api.example.com/v1/models"
  );
});

test("buildSystemPrompt adds language instructions", () => {
  const autoPrompt = buildSystemPrompt("fix", "auto");
  assert.match(autoPrompt, /^fix/);
  assert.match(autoPrompt, /Detect the language/);

  const russianPrompt = buildSystemPrompt("fix", "ru");
  assert.match(russianPrompt, /Russian/);
  assert.match(russianPrompt, /do not translate/);
});

test("fetchModels parses, deduplicates and sorts model ids", async () => {
  const seen: MockRequestUrlOptions[] = [];
  setRequestUrlHandler((options) => {
    seen.push(options);
    return jsonResponse(200, {
      data: [
        { id: "model-b" },
        { id: "model-a" },
        { id: "model-a" },
        { name: "model-c" },
        "model-d",
        { foo: "bar" },
      ],
    });
  });

  const models = await fetchModels(baseConfig);

  assert.deepEqual(models, ["model-a", "model-b", "model-c", "model-d"]);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, "https://api.example.com/v1/models");
  assert.equal(seen[0].method, "GET");
  assert.equal(seen[0].headers?.Authorization, "Bearer secret-key");
  assert.equal(seen[0].headers?.["HTTP-Referer"], undefined);
});

test("node fetch forwards a Request method, headers and body", async () => {
  let seen: {
    method?: string;
    url?: string;
    headers?: Record<string, string | string[] | undefined>;
    body?: string;
  } = {};
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      seen = {
        method: request.method,
        url: request.url,
        headers: request.headers,
        body,
      };
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ ok: true }));
    });
  });
  const port = await startServer(server);

  try {
    const fetcher = createNodeFetch(undefined, 5000);
    const request = new Request(
      `http://127.0.0.1:${port}/v1/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer secret-key",
          "HTTP-Referer": "https://obsidian.md",
        },
        body: JSON.stringify({ model: "test-model" }),
      }
    );

    const response = await fetcher(request);

    assert.equal(response.status, 200);
    assert.equal(seen.method, "POST");
    assert.equal(seen.url, "/v1/chat/completions");
    assert.equal(seen.headers?.authorization, "Bearer secret-key");
    assert.equal(seen.headers?.["http-referer"], "https://obsidian.md");
    assert.equal(seen.body, JSON.stringify({ model: "test-model" }));
  } finally {
    await stopServer(server);
  }
});

test("openrouter requests go through the OpenRouter SDK", async () => {
  let seenUrl = "";
  const seenHeaders: Record<string, string> = {};
  const fetchImpl = async (input: RequestInfo | URL) => {
    assert.ok(input instanceof Request);
    seenUrl = input.url;
    input.headers.forEach((value, key) => {
      seenHeaders[key.toLowerCase()] = value;
    });
    return new Response(
      JSON.stringify({ error: { message: "unauthorized" } }),
      { status: 401, headers: { "content-type": "application/json" } }
    );
  };

  await assert.rejects(
    fetchModels({ ...baseConfig, provider: "openrouter" }, fetchImpl)
  );

  assert.ok(seenUrl.endsWith("/models"), seenUrl);
  assert.equal(seenHeaders["authorization"], "Bearer secret-key");
  assert.equal(seenHeaders["http-referer"], "https://obsidian.md");
  assert.equal(seenHeaders["x-openrouter-title"], "AI Spell Checker");
});

test("node fetch routes through an HTTP proxy", async () => {
  const proxySeen: string[] = [];
  const targetSeen: string[] = [];
  const target = createServer((request, response) => {
    targetSeen.push(`${request.method} ${request.url}`);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ ok: true }));
  });
  const proxy = createForwardProxy(proxySeen);
  const targetPort = await startServer(target);
  const proxyPort = await startServer(proxy);

  try {
    const fetcher = createNodeFetch(`http://127.0.0.1:${proxyPort}`, 5000);
    const request = new Request(
      `http://127.0.0.1:${targetPort}/v1/models`,
      { headers: { Authorization: "Bearer secret-key" } }
    );

    const response = await fetcher(request);

    assert.equal(response.status, 200);
    assert.deepEqual(targetSeen, ["GET /v1/models"]);
    assert.ok(proxySeen[0].includes("://"));
    assert.ok(proxySeen[0].endsWith("/v1/models"));
  } finally {
    await stopServer(proxy);
    await stopServer(target);
  }
});

test("fetchModels reports HTTP errors with the server message", async () => {
  setRequestUrlHandler(() =>
    jsonResponse(401, { error: { message: "invalid key" } })
  );

  await assert.rejects(fetchModels(baseConfig), (error) => {
    assert.ok(error instanceof AIError);
    assert.match(error.message, /HTTP 401: invalid key/);
    return true;
  });
});

test("fetchModels rejects malformed JSON", async () => {
  setRequestUrlHandler(() => ({ status: 200, text: "<html>not json</html>" }));

  await assert.rejects(fetchModels(baseConfig), /Could not parse/);
});

test("testConnection falls back to a chat request when /models is missing", async () => {
  const seen: MockRequestUrlOptions[] = [];
  setRequestUrlHandler((options) => {
    seen.push(options);
    if (options.url.endsWith("/models")) {
      return { status: 404, text: "not found" };
    }
    return jsonResponse(200, { choices: [{ message: { content: "pong" } }] });
  });

  const models = await testConnection(baseConfig);

  assert.deepEqual(models, []);
  assert.equal(seen.length, 2);
  assert.ok(seen[1].url.endsWith("/chat/completions"));
  const body = JSON.parse(seen[1].body ?? "{}");
  assert.equal(body.model, "test-model");
  assert.equal(body.max_tokens, 1);
  assert.equal(body.temperature, 0);
});

test("testConnection does not fall back on authentication errors", async () => {
  let calls = 0;
  setRequestUrlHandler(() => {
    calls += 1;
    return jsonResponse(401, { error: { message: "no access" } });
  });

  await assert.rejects(testConnection(baseConfig), /HTTP 401: no access/);
  assert.equal(calls, 1);
});

test("correctText sends the prompt and returns the corrected string", async () => {
  const seen: MockRequestUrlOptions[] = [];
  setRequestUrlHandler((options) => {
    seen.push(options);
    return jsonResponse(200, {
      choices: [{ message: { content: "  исправленный текст  " } }],
    });
  });

  const result = await correctText(baseConfig, "  исходный текст  ");

  assert.equal(result, "исправленный текст");
  const body = JSON.parse(seen[0].body ?? "{}");
  assert.equal(body.model, "test-model");
  assert.equal(body.temperature, 0);
  assert.deepEqual(body.messages, [
    { role: "system", content: buildSystemPrompt("fix the text", undefined) },
    { role: "user", content: "  исходный текст  " },
  ]);
  assert.match(body.messages[0].content, /Detect the language/);
});

test("correctText supports array content responses", async () => {
  setRequestUrlHandler(() =>
    jsonResponse(200, {
      choices: [
        {
          message: {
            content: [{ text: "a" }, { text: "b" }, "c"],
          },
        },
      ],
    })
  );

  const result = await correctText(baseConfig, "text");
  assert.equal(result, "abc");
});

test("correctText rejects empty model output", async () => {
  setRequestUrlHandler(() =>
    jsonResponse(200, { choices: [{ message: { content: "   " } }] })
  );

  await assert.rejects(correctText(baseConfig, "text"), /empty response/);
});

test("correctText reports HTTP errors", async () => {
  setRequestUrlHandler(() =>
    jsonResponse(400, { error: { message: "bad request" } })
  );

  await assert.rejects(
    correctText(baseConfig, "text"),
    /HTTP 400: bad request/
  );
});

test("formatErrorForNotice includes code and JSON body", () => {
  const error = new AIError("HTTP 429 (rate_limit_exceeded): Too many requests", {
    statusCode: 429,
    errorCode: "rate_limit_exceeded",
    responseBody:
      '{"error":{"message":"Too many requests","type":"rate_limit_exceeded","code":"rate_limit_exceeded"}}',
  });

  const formatted = formatErrorForNotice(error, "Code");
  assert.match(formatted, /HTTP 429/);
  assert.match(formatted, /rate_limit_exceeded/);
  assert.match(formatted, /"message": "Too many requests"/);
});

test("requests are routed through a forwarding HTTP proxy", async () => {
  const proxySeen: string[] = [];
  const targetSeen: string[] = [];
  const target = createApiServer(targetSeen);
  const proxy = createForwardProxy(proxySeen);
  const targetPort = await startServer(target);
  const proxyPort = await startServer(proxy);

  try {
    setRequestUrlHandler(() => {
      throw new Error("requestUrl must not be used when a proxy is configured");
    });

    const config: AIConfig = {
      ...baseConfig,
      baseUrl: `http://127.0.0.1:${targetPort}/v1`,
      proxyUrl: `http://127.0.0.1:${proxyPort}`,
    };

    const models = await testConnection(config);
    assert.deepEqual(models, ["proxy-model"]);

    const corrected = await correctText(config, "текст");
    assert.equal(corrected, "fixed: текст");

    assert.ok(
      proxySeen.every((entry) => entry.includes("://")),
      `proxy must receive absolute URLs, got: ${proxySeen.join(", ")}`
    );
    assert.ok(proxySeen.some((entry) => entry.endsWith("/v1/models")));
    assert.ok(
      proxySeen.some((entry) => entry.endsWith("/v1/chat/completions"))
    );
    assert.deepEqual(targetSeen, [
      "GET /v1/models",
      "POST /v1/chat/completions",
    ]);
  } finally {
    await stopServer(proxy);
    await stopServer(target);
  }
});

test("proxy URL credentials are sent as Proxy-Authorization", async () => {
  const authorization: Array<string | undefined> = [];
  const proxy = createServer((request, response) => {
    authorization.push(request.headers["proxy-authorization"]);
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ data: [{ id: "auth-model" }] }));
  });
  const proxyPort = await startServer(proxy);

  try {
    const config: AIConfig = {
      ...baseConfig,
      baseUrl: "http://api.invalid/v1",
      proxyUrl: `http://user:pa%24%24@127.0.0.1:${proxyPort}`,
    };

    const models = await fetchModels(config);
    assert.deepEqual(models, ["auth-model"]);
    assert.equal(
      authorization[0],
      `Basic ${Buffer.from("user:pa$$").toString("base64")}`
    );
  } finally {
    await stopServer(proxy);
  }
});

test("HTTPS targets use a CONNECT tunnel through the proxy", async () => {
  const connects: string[] = [];
  const proxy = createServer();
  proxy.on(
    "connect",
    (request: IncomingMessage, socket, head) => {
      connects.push(request.url ?? "");
      socket.write("HTTP/1.1 502 Bad Gateway\r\n\r\n");
      socket.destroy();
    }
  );
  const proxyPort = await startServer(proxy);

  try {
    const config: AIConfig = {
      ...baseConfig,
      baseUrl: "https://api.invalid/v1",
      proxyUrl: `http://127.0.0.1:${proxyPort}`,
    };

    await assert.rejects(fetchModels(config), AIError);
    assert.deepEqual(connects, ["api.invalid:443"]);
  } finally {
    await stopServer(proxy);
  }
});

test("proxy is rejected on mobile platforms and reports details", async () => {
  const originalMobile = Platform.isMobileApp;
  const originalDesktopApp = Platform.isDesktopApp;
  Platform.isMobileApp = true;
  Platform.isDesktopApp = false;

  try {
    const config: AIConfig = {
      ...baseConfig,
      baseUrl: "http://api.invalid/v1",
      proxyUrl: "http://127.0.0.1:1",
    };

    await assert.rejects(fetchModels(config), (error: unknown) => {
      const message = (error as Error).message;
      assert.match(message, /desktop version/);
      assert.match(message, /Detected:/);
      assert.match(message, /isMobileApp=true/);
      return true;
    });
  } finally {
    Platform.isMobileApp = originalMobile;
    Platform.isDesktopApp = originalDesktopApp;
  }
});

test("without a proxy requests use requestUrl", async () => {
  let usedUrl = "";
  setRequestUrlHandler((options: MockRequestUrlOptions) => {
    usedUrl = options.url;
    return jsonResponse(200, { data: [{ id: "direct-model" }] });
  });

  const models = await testConnection({ ...baseConfig, proxyUrl: "" });
  assert.deepEqual(models, ["direct-model"]);
  assert.equal(usedUrl, "https://api.example.com/v1/models");
});

test("proxy test targets http://kernel.org by default", () => {
  assert.equal(PROXY_TEST_URL, "http://kernel.org");
});

test("testProxy checks reachability through the configured proxy", async () => {
  const proxySeen: string[] = [];
  const targetSeen: string[] = [];
  const target = createServer((request, response) => {
    targetSeen.push(`${request.method} ${request.url}`);
    response.writeHead(200, { "Content-Type": "text/plain" });
    response.end("ok");
  });
  const proxy = createForwardProxy(proxySeen);
  const targetPort = await startServer(target);
  const proxyPort = await startServer(proxy);

  try {
    const targetUrl = `http://127.0.0.1:${targetPort}/`;
    const result = await testProxy(
      { proxyUrl: `http://127.0.0.1:${proxyPort}` },
      targetUrl
    );

    assert.equal(result.url, targetUrl);
    assert.equal(result.status, 200);
    assert.deepEqual(targetSeen, ["GET /"]);
    assert.ok(proxySeen[0].includes("://"));
    assert.ok(proxySeen[0].endsWith("/"));
  } finally {
    await stopServer(proxy);
    await stopServer(target);
  }
});

test("testProxy uses the configured API base URL by default", async () => {
  const targetSeen: string[] = [];
  const target = createServer((request, response) => {
    targetSeen.push(`${request.method} ${request.url}`);
    response.writeHead(200, { "Content-Type": "text/plain" });
    response.end("ok");
  });
  const proxy = createForwardProxy([]);
  const targetPort = await startServer(target);
  const proxyPort = await startServer(proxy);

  try {
    const result = await testProxy({
      proxyUrl: `http://127.0.0.1:${proxyPort}`,
      baseUrl: `http://127.0.0.1:${targetPort}/v1`,
    });

    assert.equal(
      result.url,
      `http://127.0.0.1:${targetPort}/v1/models`
    );
    assert.deepEqual(targetSeen, ["GET /v1/models"]);
  } finally {
    await stopServer(proxy);
    await stopServer(target);
  }
});

test("testProxy treats target 401 as a working proxy", async () => {
  const target = createServer((request, response) => {
    response.writeHead(401, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ error: { message: "unauthorized" } }));
  });
  const proxy = createForwardProxy([]);
  const targetPort = await startServer(target);
  const proxyPort = await startServer(proxy);

  try {
    const result = await testProxy(
      { proxyUrl: `http://127.0.0.1:${proxyPort}` },
      `http://127.0.0.1:${targetPort}/`
    );
    assert.equal(result.status, 401);
  } finally {
    await stopServer(proxy);
    await stopServer(target);
  }
});

test("testProxy requires a proxy URL", async () => {
  await assert.rejects(testProxy({ proxyUrl: "" }), /proxy URL/);
});

test("testProxy reports HTTP errors returned through the proxy", async () => {
  const target = createServer((request, response) => {
    response.writeHead(502, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ error: { message: "bad gateway" } }));
  });
  const proxySeen: string[] = [];
  const proxy = createForwardProxy(proxySeen);
  const targetPort = await startServer(target);
  const proxyPort = await startServer(proxy);

  try {
    await assert.rejects(
      testProxy(
        { proxyUrl: `http://127.0.0.1:${proxyPort}` },
        `http://127.0.0.1:${targetPort}/`
      ),
      /HTTP 502: bad gateway/
    );
  } finally {
    await stopServer(proxy);
    await stopServer(target);
  }
});
