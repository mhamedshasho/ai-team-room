import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = await mkdtemp(join(tmpdir(), "ai-team-room-server-"));
process.env.AI_TEAM_ROOM_DATA_DIR = dataDir;
const { startRoomServer } = await import("../src/server.js");

after(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

async function waitForJob(baseUrl, id, { timeoutMs = 5000, headers = {} } = {}) {
  const deadline = Date.now() + timeoutMs;
  let job;
  while (Date.now() < deadline) {
    job = await fetch(`${baseUrl}/api/v1/tasks/${id}`, { headers }).then((res) => res.json());
    if (job.status === "completed" || job.status === "failed") return job;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`Timed out waiting for job ${id}; last status: ${job?.status}`);
}

function parseNdjson(text) {
  return text
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));
}

test("health and team endpoints expose the default demo mode", async () => {
  const room = await startRoomServer({
    port: 0,
    host: "127.0.0.1",
    mode: "mock",
    env: { ...process.env, AI_TEAM_ROOM_DATA_DIR: dataDir },
  });
  try {
    const health = await fetch(`${room.url}/api/health`).then((res) => res.json());
    assert.equal(health.ok, true);
    assert.equal(health.mode, "mock");
    assert.equal(health.defaultMode, "demo");
    const team = await fetch(`${room.url}/api/team`).then((res) => res.json());
    assert.equal(team.defaultMode, "demo");
    assert.deepEqual(
      team.team.map((agent) => agent.id),
      ["claude", "gemini", "chatgpt", "deepseek"],
    );
  } finally {
    await new Promise((resolve) => room.server.close(resolve));
  }
});

test("the live run stream sends team messages and a final result", async () => {
  const room = await startRoomServer({
    port: 0,
    host: "127.0.0.1",
    mode: "mock",
    env: { ...process.env, AI_TEAM_ROOM_DATA_DIR: dataDir },
  });
  try {
    const response = await fetch(`${room.url}/api/run/stream`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        task: "Plan a small shop website",
        maxExtraRounds: 0,
        skillId: "website-making",
      }),
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /application\/x-ndjson/);
    const events = parseNdjson(await response.text());
    assert.ok(events.some((event) => event.type === "ack"));
    assert.ok(events.some((event) => event.type === "message"));
    const done = events.find((event) => event.type === "done");
    assert.ok(done);
    assert.match(done.result.final, /Final answer/);
    assert.ok(done.savedFile.endsWith(".md"));
  } finally {
    await new Promise((resolve) => room.server.close(resolve));
  }
});

test("the external task API runs a job, replays events, and saves the result", async () => {
  const room = await startRoomServer({
    port: 0,
    host: "127.0.0.1",
    mode: "mock",
    env: { ...process.env, AI_TEAM_ROOM_DATA_DIR: dataDir },
  });
  try {
    const createdResponse = await fetch(`${room.url}/api/v1/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        task: "Build a small shop website",
        maxExtraRounds: 0,
        skillId: "website-making",
      }),
    });
    assert.equal(createdResponse.status, 202);
    const created = await createdResponse.json();
    assert.ok(created.id);
    assert.equal(created.status, "queued");
    assert.equal(created.statusUrl, `/api/v1/tasks/${created.id}`);
    assert.equal(created.eventsUrl, `/api/v1/tasks/${created.id}/events`);

    const job = await waitForJob(room.url, created.id);
    assert.equal(job.status, "completed");
    assert.equal(job.result.transcript.length, 10);
    assert.match(job.result.final, /Final answer/);
    assert.ok(job.savedFile.endsWith(".md"));

    const saved = await readFile(join(dataDir, "results", job.savedFile), "utf8");
    assert.match(saved, /# Build a small shop website/);
    assert.match(saved, /## Final answer/);

    const eventsResponse = await fetch(`${room.url}${created.eventsUrl}`);
    assert.equal(eventsResponse.status, 200);
    const events = parseNdjson(await eventsResponse.text());
    assert.ok(events.some((event) => event.type === "message"));
    assert.equal(events.at(-1).type, "done");
    assert.equal(events[0].seq, 1);

    const list = await fetch(`${room.url}/api/v1/tasks`).then((res) => res.json());
    assert.ok(list.tasks.some((item) => item.id === created.id));
  } finally {
    await new Promise((resolve) => room.server.close(resolve));
  }
});

test("ROOM_API_KEY protects the external API", async () => {
  const room = await startRoomServer({
    port: 0,
    host: "127.0.0.1",
    mode: "mock",
    apiKey: "test-room-key",
    env: { ...process.env, AI_TEAM_ROOM_DATA_DIR: dataDir },
  });
  try {
    const noKey = await fetch(`${room.url}/api/v1/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ task: "Should fail" }),
    });
    assert.equal(noKey.status, 401);

    const withKey = await fetch(`${room.url}/api/v1/tasks`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer test-room-key",
      },
      body: JSON.stringify({ task: "Should run", maxExtraRounds: 0 }),
    });
    assert.equal(withKey.status, 202);
    const created = await withKey.json();
    const job = await waitForJob(room.url, created.id, {
      headers: { authorization: "Bearer test-room-key" },
    });
    assert.equal(job.status, "completed");
  } finally {
    await new Promise((resolve) => room.server.close(resolve));
  }
});

test("task API validates input and reports missing API keys clearly", async () => {
  const room = await startRoomServer({
    port: 0,
    host: "127.0.0.1",
    mode: "api",
    env: {
      ...process.env,
      AI_TEAM_ROOM_DATA_DIR: dataDir,
      ANTHROPIC_API_KEY: "",
      OPENAI_API_KEY: "",
      GEMINI_API_KEY: "",
      GOOGLE_API_KEY: "",
      DEEPSEEK_API_KEY: "",
    },
  });
  try {
    const missingTask = await fetch(`${room.url}/api/v1/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ task: "   " }),
    });
    assert.equal(missingTask.status, 400);

    const badMode = await fetch(`${room.url}/api/v1/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ task: "Do something", mode: "manual" }),
    });
    assert.equal(badMode.status, 400);

    const badSkill = await fetch(`${room.url}/api/v1/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ task: "Do something", skillId: "does-not-exist" }),
    });
    assert.equal(badSkill.status, 400);

    const missingKeys = await fetch(`${room.url}/api/run`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ task: "Do something" }),
    });
    assert.equal(missingKeys.status, 400);
    const error = await missingKeys.json();
    assert.match(error.error, /ANTHROPIC_API_KEY/);
    assert.match(error.error, /DEEPSEEK_API_KEY/);
  } finally {
    await new Promise((resolve) => room.server.close(resolve));
  }
});

test("API settings are saved locally, masked in responses, and can be cleared", async () => {
  const room = await startRoomServer({
    port: 0,
    host: "127.0.0.1",
    mode: "mock",
    env: {
      ...process.env,
      AI_TEAM_ROOM_DATA_DIR: dataDir,
      ANTHROPIC_API_KEY: "",
      OPENAI_API_KEY: "",
      GEMINI_API_KEY: "",
      GOOGLE_API_KEY: "",
      DEEPSEEK_API_KEY: "",
    },
  });
  try {
    const savedResponse = await fetch(`${room.url}/api/settings/api`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        keys: {
          claude: "fake-claude-key",
          chatgpt: "fake-openai-key",
          gemini: "fake-gemini-key",
          deepseek: "fake-deepseek-key",
        },
        models: { claude: "claude-custom-model" },
      }),
    });
    assert.equal(savedResponse.status, 200);
    const saved = await savedResponse.json();
    assert.equal(saved.ready, true);
    assert.ok(saved.providers.every((provider) => provider.connected));
    assert.ok(!JSON.stringify(saved).includes("fake-claude-key"));
    assert.equal(
      saved.providers.find((provider) => provider.agentId === "claude").model,
      "claude-custom-model",
    );

    const file = await readFile(join(dataDir, "settings.json"), "utf8");
    assert.match(file, /fake-claude-key/);

    const clearedResponse = await fetch(`${room.url}/api/settings/api`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        clear: ["claude"],
        models: { claude: null },
      }),
    });
    const cleared = await clearedResponse.json();
    const claude = cleared.providers.find((provider) => provider.agentId === "claude");
    assert.equal(claude.connected, false);
    assert.equal(claude.model, "claude-sonnet-4-5");
    assert.equal(cleared.ready, false);
  } finally {
    await new Promise((resolve) => room.server.close(resolve));
  }
});
