import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveApiKey, type SecretStore } from "../src/secrets";

function storeOf(entries: Record<string, string | null>): SecretStore {
  return {
    getSecret(id: string): string | null {
      return entries[id] ?? null;
    },
  };
}

test("resolveApiKey returns the secret value for a stored reference", () => {
  const store = storeOf({ "openrouter-key": "sk-or-v1-secret" });
  assert.equal(resolveApiKey("openrouter-key", store), "sk-or-v1-secret");
});

test("resolveApiKey falls back to the raw key when no secret matches", () => {
  const store = storeOf({});
  assert.equal(
    resolveApiKey("sk-or-v1-direct", store),
    "sk-or-v1-direct"
  );
});

test("resolveApiKey trims whitespace from raw keys", () => {
  assert.equal(resolveApiKey("  sk-or-v1-direct  "), "sk-or-v1-direct");
});

test("resolveApiKey returns an empty string for blank values", () => {
  assert.equal(resolveApiKey(""), "");
  assert.equal(resolveApiKey("   "), "");
  assert.equal(resolveApiKey(undefined), "");
});

test("resolveApiKey falls back to the raw key when the store throws", () => {
  const store: SecretStore = {
    getSecret() {
      throw new Error("boom");
    },
  };
  assert.equal(resolveApiKey("raw-key", store), "raw-key");
});
