import { TEAM, agentById } from "../team.js";

// Optional API mode: talk to each provider's official HTTP API directly.
// This is the most reliable way to connect the four teammates because it
// does not depend on a website's page design. It needs one key per provider:
//
//   ANTHROPIC_API_KEY   (Claude)
//   OPENAI_API_KEY      (ChatGPT)
//   GEMINI_API_KEY      (Gemini; GOOGLE_API_KEY also works)
//   DEEPSEEK_API_KEY    (DeepSeek)
//
// Model names can be overridden with ANTHROPIC_MODEL, OPENAI_MODEL,
// GEMINI_MODEL, and DEEPSEEK_MODEL. Base URLs can be overridden too, which
// is useful for proxies or compatible endpoints.

const trimSlash = (value) => String(value).replace(/\/+$/, "");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const API_PROVIDERS = {
  claude: {
    provider: "Anthropic",
    keyEnvs: ["ANTHROPIC_API_KEY"],
    modelEnvs: ["ANTHROPIC_MODEL", "CLAUDE_MODEL"],
    defaultModel: "claude-sonnet-4-5",
    baseEnvs: ["ANTHROPIC_BASE_URL"],
    defaultBaseUrl: "https://api.anthropic.com",
    maxTokensEnv: "ANTHROPIC_MAX_TOKENS",
    defaultMaxTokens: 8192,
  },
  gemini: {
    provider: "Google Gemini",
    keyEnvs: ["GEMINI_API_KEY", "GOOGLE_API_KEY"],
    modelEnvs: ["GEMINI_MODEL"],
    defaultModel: "gemini-2.5-flash",
    baseEnvs: ["GEMINI_BASE_URL"],
    defaultBaseUrl: "https://generativelanguage.googleapis.com",
    maxTokensEnv: "GEMINI_MAX_TOKENS",
    defaultMaxTokens: 8192,
  },
  chatgpt: {
    provider: "OpenAI",
    keyEnvs: ["OPENAI_API_KEY"],
    modelEnvs: ["OPENAI_MODEL", "CHATGPT_MODEL"],
    defaultModel: "gpt-4.1",
    baseEnvs: ["OPENAI_BASE_URL", "OPENAI_API_BASE"],
    defaultBaseUrl: "https://api.openai.com/v1",
    maxTokensEnv: "OPENAI_MAX_TOKENS",
    defaultMaxTokens: null,
  },
  deepseek: {
    provider: "DeepSeek",
    keyEnvs: ["DEEPSEEK_API_KEY"],
    modelEnvs: ["DEEPSEEK_MODEL"],
    defaultModel: "deepseek-chat",
    baseEnvs: ["DEEPSEEK_BASE_URL", "DEEPSEEK_API_BASE"],
    defaultBaseUrl: "https://api.deepseek.com",
    maxTokensEnv: "DEEPSEEK_MAX_TOKENS",
    defaultMaxTokens: null,
  },
};

function pickEnv(env, names) {
  for (const name of names) {
    const value = env?.[name];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function positiveInt(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : fallback;
}

function savedValue(saved, group, agentId) {
  const value = saved?.[group]?.[agentId];
  return typeof value === "string" ? value.trim() : "";
}

export function resolveApiConfig(agentId, { env = process.env, saved = {} } = {}) {
  const provider = API_PROVIDERS[agentId];
  if (!provider) throw new Error(`Unknown agent: ${agentId}`);
  const envKey = pickEnv(env, provider.keyEnvs);
  const savedKey = savedValue(saved, "apiKeys", agentId);
  const key = envKey || savedKey;
  const keySource = envKey ? "env" : savedKey ? "settings" : "none";
  const model =
    pickEnv(env, provider.modelEnvs) ||
    savedValue(saved, "apiModels", agentId) ||
    provider.defaultModel;
  const baseUrl = trimSlash(
    pickEnv(env, provider.baseEnvs) ||
      savedValue(saved, "apiBaseUrls", agentId) ||
      provider.defaultBaseUrl,
  );
  const maxTokens = positiveInt(
    pickEnv(env, [provider.maxTokensEnv]) || savedValue(saved, "apiMaxTokens", agentId),
    provider.defaultMaxTokens,
  );
  return { provider, key, keySource, model, baseUrl, maxTokens };
}

/** Safe connection status for the UI/API. Never returns key values. */
export function apiConnectionStatus({ env = process.env, saved = {} } = {}) {
  return TEAM.map((agent) => {
    const config = resolveApiConfig(agent.id, { env, saved });
    return {
      agentId: agent.id,
      name: agent.name,
      provider: config.provider.provider,
      connected: Boolean(config.key),
      source: config.keySource,
      model: config.model,
      checkedAt: new Date().toISOString(),
      detail: config.key
        ? `${config.provider.provider} API key found in ${
            config.keySource === "env" ? "the environment" : "Settings"
          } (${config.model})`
        : `Missing ${config.provider.keyEnvs[0]} - add it to use API mode`,
    };
  });
}

export function missingApiKeys({ env = process.env, saved = {} } = {}) {
  return TEAM.map((agent) => {
    const config = resolveApiConfig(agent.id, { env, saved });
    return config.key
      ? null
      : {
          agentId: agent.id,
          name: agent.name,
          provider: config.provider.provider,
          keyEnv: config.provider.keyEnvs[0],
        };
  }).filter(Boolean);
}

export function missingApiMessage(missing) {
  return (
    "API mode is missing keys: " +
    missing.map((item) => `${item.name} (${item.keyEnv})`).join(", ") +
    ". Add them to the server environment (or Settings), or use Connected accounts / Demo."
  );
}

function extractErrorMessage(data, rawText) {
  const error = data?.error;
  if (typeof error === "string") return error;
  if (error && typeof error.message === "string") return error.message;
  if (typeof data?.message === "string") return data.message;
  return String(rawText ?? "").slice(0, 500) || "Unknown provider error";
}

function contentToText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (typeof part?.text === "string") return part.text;
        return "";
      })
      .join("");
  }
  return "";
}

async function postJson(
  fetchImpl,
  url,
  { headers, body, timeoutMs, maxRetries, retryDelayMs, agentName },
) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const raw = await response.text();
      let data = null;
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        data = null;
      }

      if (!response.ok) {
        const error = new Error(
          `${agentName} API error (${response.status}): ${extractErrorMessage(data, raw)}`,
        );
        error.status = response.status;
        const retryable =
          response.status === 408 ||
          response.status === 409 ||
          response.status === 429 ||
          response.status >= 500;
        if (retryable && attempt < maxRetries) {
          lastError = error;
          const retryAfter = Number(response.headers?.get?.("retry-after"));
          const waitMs = Number.isFinite(retryAfter)
            ? Math.min(Math.max(retryAfter * 1000, 500), 15_000)
            : retryDelayMs * (attempt + 1);
          await sleep(waitMs);
          continue;
        }
        throw error;
      }

      // Some OpenAI-compatible proxies report errors inside HTTP 200 bodies.
      if (data && data.error) {
        const error = new Error(
          `${agentName} API error: ${extractErrorMessage(data, raw)}`,
        );
        error.status = data.error.code ?? null;
        throw error;
      }
      if (!data) {
        throw new Error(`${agentName} API returned a response that was not JSON.`);
      }
      return data;
    } catch (error) {
      const normalized =
        error?.name === "AbortError"
          ? new Error(
              `${agentName} API timed out after ${Math.round(timeoutMs / 1000)}s.`,
            )
          : error;
      lastError = normalized;
      const noHttpStatus = !normalized?.status;
      if (noHttpStatus && attempt < maxRetries) {
        await sleep(retryDelayMs * (attempt + 1));
        continue;
      }
      throw normalized;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

async function askAnthropic({
  agent,
  prompt,
  config,
  fetchImpl,
  timeoutMs,
  maxRetries,
  retryDelayMs,
}) {
  const base = config.baseUrl;
  const url = base.endsWith("/v1") ? `${base}/messages` : `${base}/v1/messages`;
  const body = {
    model: config.model,
    max_tokens: config.maxTokens || 8192,
    messages: [{ role: "user", content: prompt }],
  };
  const data = await postJson(fetchImpl, url, {
    headers: {
      "x-api-key": config.key,
      "anthropic-version": "2023-06-01",
    },
    body,
    timeoutMs,
    maxRetries,
    retryDelayMs,
    agentName: agent.name,
  });
  const text = (Array.isArray(data.content) ? data.content : [])
    .filter((block) => block?.type === "text")
    .map((block) => block.text)
    .join("\n")
    .trim();
  if (!text) throw new Error(`${agent.name} returned an empty answer.`);
  return text;
}

async function askOpenAICompatible({
  agent,
  prompt,
  config,
  fetchImpl,
  timeoutMs,
  maxRetries,
  retryDelayMs,
  useCompletionTokens = false,
  path = "/chat/completions",
}) {
  const url = `${config.baseUrl}${path}`;
  const body = {
    model: config.model,
    messages: [{ role: "user", content: prompt }],
  };
  if (config.maxTokens) {
    if (useCompletionTokens) body.max_completion_tokens = config.maxTokens;
    else body.max_tokens = config.maxTokens;
  }
  const data = await postJson(fetchImpl, url, {
    headers: { authorization: `Bearer ${config.key}` },
    body,
    timeoutMs,
    maxRetries,
    retryDelayMs,
    agentName: agent.name,
  });
  const message = data?.choices?.[0]?.message;
  const text = contentToText(message?.content).trim();
  if (!text) throw new Error(`${agent.name} returned an empty answer.`);
  return text;
}

async function askGemini({
  agent,
  prompt,
  config,
  fetchImpl,
  timeoutMs,
  maxRetries,
  retryDelayMs,
}) {
  const base = config.baseUrl;
  const model = encodeURIComponent(config.model);
  const url = base.endsWith("/v1beta")
    ? `${base}/models/${model}:generateContent`
    : `${base}/v1beta/models/${model}:generateContent`;
  const body = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
  };
  if (config.maxTokens) {
    body.generationConfig = { maxOutputTokens: config.maxTokens };
  }
  const data = await postJson(fetchImpl, url, {
    headers: { "x-goog-api-key": config.key },
    body,
    timeoutMs,
    maxRetries,
    retryDelayMs,
    agentName: agent.name,
  });
  const parts = data?.candidates?.[0]?.content?.parts;
  const text = (Array.isArray(parts) ? parts : [])
    .map((part) => (typeof part?.text === "string" ? part.text : ""))
    .join("")
    .trim();
  if (!text) {
    const blocked = data?.promptFeedback?.blockReason;
    throw new Error(
      blocked
        ? `${agent.name} blocked the prompt (${blocked}).`
        : `${agent.name} returned an empty answer.`,
    );
  }
  return text;
}

/**
 * Create an `ask(agent, prompt)` function backed by the four official APIs.
 * `fetchImpl` is injectable so the adapters can be tested without network.
 */
export function createApiAsk({
  env = process.env,
  saved = {},
  fetchImpl = globalThis.fetch,
  requireAll = true,
} = {}) {
  if (typeof fetchImpl !== "function") {
    throw new Error("This Node.js version has no fetch. Use Node.js 18 or newer.");
  }
  if (requireAll) {
    const missing = missingApiKeys({ env, saved });
    if (missing.length) throw new Error(missingApiMessage(missing));
  }
  const timeoutMs = positiveInt(env.API_TIMEOUT_MS, 180_000);
  const maxRetries = Math.max(0, Math.min(3, Math.floor(Number(env.API_MAX_RETRIES ?? 1)) || 0));
  const retryDelayMs = positiveInt(env.API_RETRY_DELAY_MS, 1000);

  return async (agentOrId, prompt) => {
    const agent = typeof agentOrId === "string" ? agentById(agentOrId) : agentOrId;
    const config = resolveApiConfig(agent.id, { env, saved });
    if (!config.key) {
      throw new Error(
        `Missing API key for ${agent.name}. Set ${config.provider.keyEnvs[0]} or choose another mode.`,
      );
    }
    const options = { agent, prompt, config, fetchImpl, timeoutMs, maxRetries, retryDelayMs };
    if (agent.id === "claude") return askAnthropic(options);
    if (agent.id === "gemini") return askGemini(options);
    if (agent.id === "chatgpt") {
      return askOpenAICompatible({ ...options, useCompletionTokens: true });
    }
    if (agent.id === "deepseek") return askOpenAICompatible(options);
    throw new Error(`Unknown agent: ${agent.id}`);
  };
}
