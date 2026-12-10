import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import {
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
  type AIConfig,
} from "../src/ai";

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

test("fetchModels supports a models array and adds OpenRouter headers", async () => {
  const seen: MockRequestUrlOptions[] = [];
  setRequestUrlHandler((options) => {
    seen.push(options);
    return jsonResponse(200, { models: ["model-z", "model-y"] });
  });

  const models = await fetchModels({
    ...baseConfig,
    provider: "openrouter",
  });

  assert.deepEqual(models, ["model-y", "model-z"]);
  assert.equal(seen[0].headers?.["HTTP-Referer"], "https://obsidian.md");
  assert.equal(seen[0].headers?.["X-Title"], "AI Spell Checker");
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

test("requests are routed through an HTTP proxy when configured", async () => {
  const seen: string[] = [];
  const server = createServer(
    (request: IncomingMessage, response: ServerResponse) => {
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
        if (
          request.method === "POST" &&
          url.endsWith("/chat/completions")
        ) {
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
    }
  );

  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve())
  );

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("failed to determine test server port");
  }

  try {
    setRequestUrlHandler(() => {
      throw new Error("requestUrl must not be used when a proxy is configured");
    });

    const config: AIConfig = {
      ...baseConfig,
      baseUrl: "http://api.invalid/v1",
      proxyUrl: `http://127.0.0.1:${address.port}`,
    };

    const models = await testConnection(config);
    assert.deepEqual(models, ["proxy-model"]);

    const corrected = await correctText(config, "текст");
    assert.equal(corrected, "fixed: текст");
    assert.ok(seen.some((entry) => entry.endsWith("/models")));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
