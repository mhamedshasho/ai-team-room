import test from "node:test";
import assert from "node:assert/strict";
import {
  apiConnectionStatus,
  createApiAsk,
  missingApiKeys,
} from "../src/agents/api.js";

const ENV = {
  ANTHROPIC_API_KEY: "anthropic-test-key",
  OPENAI_API_KEY: "openai-test-key",
  GEMINI_API_KEY: "gemini-test-key",
  DEEPSEEK_API_KEY: "deepseek-test-key",
  API_RETRY_DELAY_MS: "1",
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("API status reports which provider keys are present without leaking keys", () => {
  const status = apiConnectionStatus({ env: { OPENAI_API_KEY: "super-secret" } });
  assert.equal(status.find((item) => item.agentId === "chatgpt").connected, true);
  assert.equal(status.find((item) => item.agentId === "claude").connected, false);
  assert.ok(!JSON.stringify(status).includes("super-secret"));

  const missing = missingApiKeys({ env: {} });
  assert.deepEqual(
    missing.map((item) => item.agentId),
    ["claude", "gemini", "chatgpt", "deepseek"],
  );
  assert.throws(
    () => createApiAsk({ env: {}, fetchImpl: async () => jsonResponse({}) }),
    /ANTHROPIC_API_KEY/,
  );
});

test("each provider receives the right request shape and reply is extracted", async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    if (url.includes("anthropic.com")) {
      return jsonResponse({ content: [{ type: "text", text: "Claude reply" }] });
    }
    if (url.includes("generativelanguage.googleapis.com")) {
      return jsonResponse({
        candidates: [{ content: { parts: [{ text: "Gemini reply" }] } }],
      });
    }
    if (url.includes("api.openai.com")) {
      return jsonResponse({ choices: [{ message: { content: "ChatGPT reply" } }] });
    }
    return jsonResponse({ choices: [{ message: { content: "DeepSeek reply" } }] });
  };
  const ask = createApiAsk({ env: ENV, fetchImpl });

  assert.equal(await ask("claude", "hello team"), "Claude reply");
  assert.equal(await ask("gemini", "hello team"), "Gemini reply");
  assert.equal(await ask("chatgpt", "hello team"), "ChatGPT reply");
  assert.equal(await ask("deepseek", "hello team"), "DeepSeek reply");

  assert.equal(calls[0].url, "https://api.anthropic.com/v1/messages");
  assert.equal(calls[0].options.headers["x-api-key"], "anthropic-test-key");
  assert.equal(calls[0].options.headers["anthropic-version"], "2023-06-01");
  assert.equal(calls[0].body.model, "claude-sonnet-4-5");
  assert.equal(calls[0].body.max_tokens, 8192);
  assert.equal(calls[0].body.messages[0].content, "hello team");

  assert.equal(
    calls[1].url,
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
  );
  assert.equal(calls[1].options.headers["x-goog-api-key"], "gemini-test-key");
  assert.equal(calls[1].body.contents[0].parts[0].text, "hello team");
  assert.equal(calls[1].body.generationConfig.maxOutputTokens, 8192);

  assert.equal(calls[2].url, "https://api.openai.com/v1/chat/completions");
  assert.equal(calls[2].options.headers.authorization, "Bearer openai-test-key");
  assert.equal(calls[2].body.model, "gpt-4.1");
  assert.equal(calls[2].body.messages[0].content, "hello team");

  assert.equal(calls[3].url, "https://api.deepseek.com/chat/completions");
  assert.equal(calls[3].options.headers.authorization, "Bearer deepseek-test-key");
  assert.equal(calls[3].body.model, "deepseek-chat");
});

test("custom base URLs, model names, and output limits are respected", async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    if (url.includes("/v1/messages")) {
      return jsonResponse({ content: [{ type: "text", text: "ok" }] });
    }
    if (url.includes("generateContent")) {
      return jsonResponse({
        candidates: [{ content: { parts: [{ text: "ok" }] } }],
      });
    }
    return jsonResponse({ choices: [{ message: { content: "ok" } }] });
  };
  const env = {
    ...ENV,
    ANTHROPIC_BASE_URL: "https://proxy.example/v1",
    ANTHROPIC_MODEL: "claude-custom",
    GEMINI_BASE_URL: "https://proxy.example/v1beta",
    GEMINI_MODEL: "gemini-custom",
    OPENAI_BASE_URL: "https://proxy.example/v1",
    OPENAI_MODEL: "gpt-custom",
    OPENAI_MAX_TOKENS: "1234",
    DEEPSEEK_BASE_URL: "https://proxy.example/v1",
    DEEPSEEK_MODEL: "deepseek-custom",
  };
  const ask = createApiAsk({ env, fetchImpl });
  await ask("claude", "x");
  await ask("gemini", "x");
  await ask("chatgpt", "x");
  await ask("deepseek", "x");

  assert.equal(calls[0].url, "https://proxy.example/v1/messages");
  assert.equal(calls[0].body.model, "claude-custom");
  assert.equal(calls[1].url, "https://proxy.example/v1beta/models/gemini-custom:generateContent");
  assert.equal(calls[2].url, "https://proxy.example/v1/chat/completions");
  assert.equal(calls[2].body.model, "gpt-custom");
  assert.equal(calls[2].body.max_completion_tokens, 1234);
  assert.equal(calls[3].url, "https://proxy.example/v1/chat/completions");
  assert.equal(calls[3].body.model, "deepseek-custom");
});

test("transient provider failures retry, but authentication errors do not", async () => {
  let calls = 0;
  const retryingAsk = createApiAsk({
    env: { ...ENV, API_MAX_RETRIES: "1", API_RETRY_DELAY_MS: "1" },
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) return jsonResponse({ error: { message: "busy" } }, 503);
      return jsonResponse({ choices: [{ message: { content: "after retry" } }] });
    },
  });
  assert.equal(await retryingAsk("deepseek", "x"), "after retry");
  assert.equal(calls, 2);

  let authCalls = 0;
  const authAsk = createApiAsk({
    env: { ...ENV, API_MAX_RETRIES: "2", API_RETRY_DELAY_MS: "1" },
    fetchImpl: async () => {
      authCalls += 1;
      return jsonResponse({ error: { message: "bad key" } }, 401);
    },
  });
  await assert.rejects(() => authAsk("chatgpt", "x"), /401.*bad key/);
  assert.equal(authCalls, 1);
});

test("an empty provider reply is treated as an error", async () => {
  const ask = createApiAsk({
    env: ENV,
    fetchImpl: async () => jsonResponse({ content: [] }),
  });
  await assert.rejects(() => ask("claude", "x"), /empty answer/);
});

test("saved settings can supply keys and models without environment variables", async () => {
  const calls = [];
  const saved = {
    apiKeys: { chatgpt: "saved-openai-key" },
    apiModels: { chatgpt: "gpt-saved" },
  };
  const env = { API_RETRY_DELAY_MS: "1" };
  const status = apiConnectionStatus({ env, saved });
  const chatgpt = status.find((item) => item.agentId === "chatgpt");
  assert.equal(chatgpt.connected, true);
  assert.equal(chatgpt.source, "settings");

  const ask = createApiAsk({
    env,
    saved,
    requireAll: false,
    fetchImpl: async (url, options) => {
      calls.push({ url, options, body: JSON.parse(options.body) });
      return jsonResponse({ choices: [{ message: { content: "saved reply" } }] });
    },
  });
  assert.equal(await ask("chatgpt", "hi"), "saved reply");
  assert.equal(calls[0].options.headers.authorization, "Bearer saved-openai-key");
  assert.equal(calls[0].body.model, "gpt-saved");
});
