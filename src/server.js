import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { timingSafeEqual } from "node:crypto";
import { TEAM, runTeam } from "./team.js";
import { createMockAsk } from "./agents/mock.js";
import {
  API_PROVIDERS,
  apiConnectionStatus,
  createApiAsk,
  missingApiKeys,
  missingApiMessage,
} from "./agents/api.js";
import {
  activityBoard,
  loadMemory,
  recordSession,
  saveMemory,
  summarizeMemory,
} from "./memory.js";
import { createManualSession, nextManualStep, submitManualReply } from "./manual.js";
import { saveResult } from "./output.js";
import { PUBLIC_HTML } from "./public-html.js";
import { getSkill, loadSkills, skillPromptText } from "./skills.js";
import { createJobStore } from "./jobs.js";
import { loadSettings, saveSettings } from "./settings.js";

// AGENT_MODE=mock|demo -> simulated team, no login, works immediately
// AGENT_MODE=browser   -> real Claude/ChatGPT/Gemini/DeepSeek tabs, you log in
// AGENT_MODE=api       -> direct official APIs using keys in the environment
// Manual relay is always available in the UI, whatever the mode.

function normalizeMode(value) {
  const mode = String(value ?? "").trim().toLowerCase();
  if (mode === "mock" || mode === "demo") return "demo";
  if (mode === "browser" || mode === "connected") return "connected";
  if (mode === "api") return "api";
  return null;
}

function defaultRunMode(serverMode) {
  if (serverMode === "connected") return "connected";
  if (serverMode === "api") return "api";
  return "demo";
}

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function sendJson(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(body));
}

async function readJson(req, { maxBytes = 1_000_000 } = {}) {
  let raw = "";
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > maxBytes) throw httpError(413, "Request body is too large.");
    raw += chunk;
  }
  if (!raw.trim()) return {};
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw httpError(400, "Invalid JSON body.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw httpError(400, "JSON body must be an object.");
  }
  return parsed;
}

function parseTask(value, { required = true } = {}) {
  const task = typeof value === "string" ? value.trim() : "";
  if (required && !task) throw httpError(400, "Please give the team a task first.");
  if (task.length > 50_000) throw httpError(400, "Task is too long (max 50,000 characters).");
  return task;
}

function parseRounds(value) {
  if (value === undefined || value === null || value === "") return 1;
  const number = Number(value);
  if (!Number.isFinite(number)) return 1;
  return Math.max(0, Math.min(3, Math.floor(number)));
}

function parseSkillId(value) {
  if (value === undefined || value === null || value === "") return "none";
  if (typeof value !== "string") throw httpError(400, "skillId must be a string.");
  return value;
}

const ACKS = {
  claude: "OK boss 👍 I will plan it and manage the team. I am your full-stack developer too.",
  gemini: "OK boss 👍 I will research it and generate the photos.",
  chatgpt: "OK boss 👍 I will build it full-stack: frontend, backend, database.",
  deepseek: "OK boss 👍 I will review it hard.",
};

export function createRoomServer({
  env = process.env,
  mode = env.AGENT_MODE ?? "mock",
  apiKey = env.ROOM_API_KEY ?? "",
  maxJobs = 100,
} = {}) {
  const rawMode = String(mode ?? "mock");
  const serverMode = normalizeMode(rawMode) ?? "demo";
  const apiKeyValue = String(apiKey ?? "").trim();
  const jobs = createJobStore({ maxJobs });
  let manualSession = null;
  let browserManagerInstance = null;
  let runChain = Promise.resolve();

  async function getBrowserManager() {
    if (!browserManagerInstance) {
      const browser = await import("./agents/browser.js");
      browserManagerInstance = browser.getConnectionManager();
    }
    return browserManagerInstance;
  }

  function withRunLock(task) {
    const next = runChain.then(task, task);
    runChain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async function finishSession(result) {
    const memory = await loadMemory();
    recordSession(memory, result);
    await saveMemory(memory);
    const savedFile = await saveResult(result);
    return {
      activity: activityBoard(memory),
      sessions: memory.sessions.length,
      savedFile: savedFile.fileName,
    };
  }

  function parseRunOptions(body) {
    const task = parseTask(body?.task);
    const maxExtraRounds = parseRounds(body?.maxExtraRounds);
    const skillId = parseSkillId(body?.skillId);
    let runMode = defaultRunMode(serverMode);
    if (body?.mode !== undefined && body?.mode !== null && body?.mode !== "") {
      const normalized = normalizeMode(body.mode);
      if (!normalized) {
        throw httpError(400, "Unknown mode. Use demo, connected, or api.");
      }
      runMode = normalized;
    }
    return { task, maxExtraRounds, skillId, mode: runMode };
  }

  async function resolveSkill(skillId) {
    if (!skillId || skillId === "none") return null;
    const skill = await getSkill(skillId);
    if (!skill) throw httpError(400, `Unknown skill: ${skillId}`);
    return skill;
  }

  async function getAsk(runMode) {
    if (runMode === "connected") {
      const manager = await getBrowserManager();
      manager.beginSession();
      return (agent, prompt) => manager.ask(agent, prompt);
    }
    if (runMode === "api") {
      const saved = await loadSettings();
      return createApiAsk({ env, saved });
    }
    return createMockAsk();
  }

  async function executeTeamRun({ options, send = () => {}, onStart = () => {} }) {
    return withRunLock(async () => {
      onStart();
      const { task, maxExtraRounds, skillId, mode: runMode } = options;
      const skill = await resolveSkill(skillId);
      const skillText = skillPromptText(skill);
      const memory = await loadMemory();

      if (runMode === "connected") {
        send({ type: "checking", text: "عم افحص تسجيل دخول الشباب…" });
        const manager = await getBrowserManager();
        const results = await manager.checkAll();
        const missing = results
          .filter((result) => !result.connected)
          .map((result) => ({
            agentId: result.agentId,
            name: TEAM.find((agent) => agent.id === result.agentId)?.name ?? result.agentId,
          }));
        if (missing.length) {
          const error = new Error(
            "لسا في شباب بدن تسجيل دخول مرة وحدة: " +
              missing.map((item) => item.name).join("، ") +
              ". اضغط تسجيل دخول عند كل واحد، سجّل دخولك، وبعدين اضغط Start مرة تانية. انت ما بتعمل شي تاني.",
          );
          error.code = "NEEDS_LOGIN";
          error.missing = missing;
          throw error;
        }
      } else if (runMode === "api") {
        send({ type: "checking", text: "عم افحص مفاتيح API…" });
        const saved = await loadSettings();
        const missing = missingApiKeys({ env, saved });
        if (missing.length) throw httpError(400, missingApiMessage(missing));
      }

      for (const agent of TEAM) {
        send({
          type: "ack",
          agentId: agent.id,
          name: agent.name,
          role: agent.role,
          text: ACKS[agent.id],
        });
      }

      const result = await runTeam({
        task,
        ask: await getAsk(runMode),
        memorySummary: summarizeMemory(memory),
        maxExtraRounds,
        skillText,
        onStep: (step) => send({ type: "working", ...step }),
        onMessage: (message) => send({ type: "message", message }),
      });
      const saved = await finishSession(result);
      return { result, ...saved };
    });
  }

  async function runJob(job) {
    try {
      const outcome = await executeTeamRun({
        options: { ...job.options, task: job.task },
        send: (event) => jobs.addEvent(job, event),
        onStart: () => {
          job.status = "running";
          job.startedAt = new Date().toISOString();
        },
      });
      job.result = outcome.result;
      job.savedFile = outcome.savedFile;
      job.status = "completed";
      job.finishedAt = new Date().toISOString();
      jobs.addEvent(job, {
        type: "done",
        result: outcome.result,
        activity: outcome.activity,
        sessions: outcome.sessions,
        savedFile: outcome.savedFile,
      });
    } catch (error) {
      job.status = "failed";
      job.finishedAt = new Date().toISOString();
      job.error = error.message;
      job.missing = error.missing ?? null;
      jobs.addEvent(job, {
        type: "error",
        error: error.message,
        ...(error.code === "NEEDS_LOGIN" ? { code: "NEEDS_LOGIN", missing: error.missing } : {}),
      });
    }
  }

  function scheduleJob(job) {
    runJob(job).catch(() => {
      // runJob catches and records its own errors; this is a final safety net.
    });
  }

  function authorized(req) {
    if (!apiKeyValue) return true;
    const header = String(req.headers.authorization ?? "");
    const bearer = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
    const supplied = bearer || String(req.headers["x-api-key"] ?? "").trim();
    if (!supplied) return false;
    const a = Buffer.from(supplied);
    const b = Buffer.from(apiKeyValue);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  function streamJobEvents(job, req, res) {
    res.writeHead(200, {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    });
    let closed = false;
    let unsubscribe = () => {};
    let heartbeat = null;
    const cleanup = () => {
      if (closed) return;
      closed = true;
      unsubscribe();
      if (heartbeat) clearInterval(heartbeat);
    };
    const write = (event) => {
      if (closed || res.writableEnded || res.destroyed) return;
      res.write(JSON.stringify(event) + "\n");
    };
    for (const event of job.events) write(event);
    if (job.status === "completed" || job.status === "failed") {
      res.end();
      return;
    }
    unsubscribe = jobs.subscribe(job, (event) => {
      write(event);
      if (event.type === "done" || event.type === "error") {
        cleanup();
        res.end();
      }
    });
    heartbeat = setInterval(() => write({ type: "ping", at: new Date().toISOString() }), 20_000);
    heartbeat.unref?.();
    req.on("close", cleanup);
    res.on("close", cleanup);
  }

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const path = url.pathname;

      if (path === "/favicon.ico" && req.method === "GET") {
        res.writeHead(204);
        return res.end();
      }

      if (path === "/" && req.method === "GET") {
        const html =
          PUBLIC_HTML ??
          (await readFile(new URL("../public/index.html", import.meta.url), "utf8"));
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        return res.end(html);
      }

      if (path === "/api/health" && req.method === "GET") {
        const saved = await loadSettings();
        return sendJson(res, 200, {
          ok: true,
          mode: rawMode,
          defaultMode: defaultRunMode(serverMode),
          apiReady: missingApiKeys({ env, saved }).length === 0,
          jobs: jobs.counts(),
          time: new Date().toISOString(),
        });
      }

      if (path === "/api/team" && req.method === "GET") {
        return sendJson(res, 200, {
          mode: rawMode,
          defaultMode: defaultRunMode(serverMode),
          team: TEAM,
        });
      }

      if (path === "/api/skills" && req.method === "GET") {
        const skills = await loadSkills();
        return sendJson(res, 200, {
          skills: skills.map(({ id, name, title, description }) => ({
            id,
            name,
            title,
            description,
          })),
        });
      }

      if (path === "/api/api-status" && req.method === "GET") {
        const saved = await loadSettings();
        const providers = apiConnectionStatus({ env, saved });
        return sendJson(res, 200, {
          providers,
          ready: providers.every((provider) => provider.connected),
        });
      }

      // Optional direct-API settings. Keys are saved locally and never sent back.
      if (path === "/api/settings/api" && req.method === "GET") {
        const saved = await loadSettings();
        const providers = apiConnectionStatus({ env, saved });
        return sendJson(res, 200, {
          providers,
          ready: providers.every((provider) => provider.connected),
        });
      }

      if (path === "/api/settings/api" && req.method === "POST") {
        const body = await readJson(req);
        const saved = await loadSettings();
        saved.apiKeys = { ...(saved.apiKeys ?? {}) };
        saved.apiModels = { ...(saved.apiModels ?? {}) };
        const known = new Set(Object.keys(API_PROVIDERS));

        if (body.keys !== undefined) {
          if (!body.keys || typeof body.keys !== "object" || Array.isArray(body.keys)) {
            throw httpError(400, "keys must be an object keyed by teammate id.");
          }
          for (const [agentId, value] of Object.entries(body.keys)) {
            if (!known.has(agentId)) continue;
            if (value === null) {
              delete saved.apiKeys[agentId];
            } else if (typeof value === "string" && value.trim()) {
              saved.apiKeys[agentId] = value.trim();
            }
          }
        }
        if (Array.isArray(body.clear)) {
          for (const agentId of body.clear) {
            if (known.has(agentId)) delete saved.apiKeys[agentId];
          }
        }
        if (body.models !== undefined) {
          if (!body.models || typeof body.models !== "object" || Array.isArray(body.models)) {
            throw httpError(400, "models must be an object keyed by teammate id.");
          }
          for (const [agentId, value] of Object.entries(body.models)) {
            if (!known.has(agentId)) continue;
            if (value === null || (typeof value === "string" && !value.trim())) {
              delete saved.apiModels[agentId];
            } else if (typeof value === "string") {
              saved.apiModels[agentId] = value.trim();
            }
          }
        }
        await saveSettings(saved);
        const providers = apiConnectionStatus({ env, saved });
        return sendJson(res, 200, {
          providers,
          ready: providers.every((provider) => provider.connected),
        });
      }

      // Settings: connect each account once, then the team runs automatically.
      if (path === "/api/connections" && req.method === "GET") {
        const manager = await getBrowserManager();
        return sendJson(res, 200, { connections: manager.connectionStatus() });
      }
      const connectionMatch = path.match(/^\/api\/connections\/([a-z]+)\/(login|check)$/);
      if (connectionMatch && req.method === "POST") {
        const [, agentId, action] = connectionMatch;
        const manager = await getBrowserManager();
        const result =
          action === "login" ? await manager.openLogin(agentId) : await manager.check(agentId);
        return sendJson(res, 200, {
          connection: result,
          connections: manager.connectionStatus(),
        });
      }
      if (path === "/api/connections/check-all" && req.method === "POST") {
        const manager = await getBrowserManager();
        await manager.checkAll();
        return sendJson(res, 200, { connections: manager.connectionStatus() });
      }

      // Shared memory: who did what in earlier sessions.
      if (path === "/api/memory" && req.method === "GET") {
        const memory = await loadMemory();
        return sendJson(res, 200, {
          sessions: memory.sessions.length,
          summary: summarizeMemory(memory),
          activity: activityBoard(memory),
        });
      }

      // External API: create a background team task.
      if (path === "/api/v1/tasks" && req.method === "POST") {
        if (!authorized(req)) {
          return sendJson(res, 401, {
            error: "Unauthorized. Send Authorization: Bearer <ROOM_API_KEY>.",
          });
        }
        const body = await readJson(req);
        const options = parseRunOptions(body);
        await resolveSkill(options.skillId);
        const job = jobs.create({
          task: options.task,
          options: {
            maxExtraRounds: options.maxExtraRounds,
            skillId: options.skillId,
            mode: options.mode,
          },
        });
        scheduleJob(job);
        return sendJson(res, 202, {
          ...jobs.publicJob(job),
          statusUrl: `/api/v1/tasks/${job.id}`,
          eventsUrl: `/api/v1/tasks/${job.id}/events`,
        });
      }

      if (path === "/api/v1/tasks" && req.method === "GET") {
        if (!authorized(req)) {
          return sendJson(res, 401, {
            error: "Unauthorized. Send Authorization: Bearer <ROOM_API_KEY>.",
          });
        }
        return sendJson(res, 200, { tasks: jobs.list().map((job) => jobs.publicJob(job)) });
      }

      const jobEventsMatch = path.match(/^\/api\/v1\/tasks\/([a-f0-9-]+)\/events$/i);
      if (jobEventsMatch && req.method === "GET") {
        if (!authorized(req)) {
          return sendJson(res, 401, {
            error: "Unauthorized. Send Authorization: Bearer <ROOM_API_KEY>.",
          });
        }
        const job = jobs.get(jobEventsMatch[1]);
        if (!job) return sendJson(res, 404, { error: "Task not found." });
        return streamJobEvents(job, req, res);
      }

      const jobMatch = path.match(/^\/api\/v1\/tasks\/([a-f0-9-]+)$/i);
      if (jobMatch && req.method === "GET") {
        if (!authorized(req)) {
          return sendJson(res, 401, {
            error: "Unauthorized. Send Authorization: Bearer <ROOM_API_KEY>.",
          });
        }
        const job = jobs.get(jobMatch[1]);
        if (!job) return sendJson(res, 404, { error: "Task not found." });
        return sendJson(
          res,
          200,
          jobs.publicJob(job, {
            includeEvents: true,
            includeResult: job.status === "completed",
          }),
        );
      }

      // Live room: one JSON line per teammate message, as it happens.
      if (path === "/api/run/stream" && req.method === "POST") {
        const body = await readJson(req);
        const options = parseRunOptions(body);
        await resolveSkill(options.skillId);
        res.writeHead(200, {
          "content-type": "application/x-ndjson; charset=utf-8",
          "cache-control": "no-cache, no-transform",
        });
        const send = (event) => {
          if (!res.writableEnded && !res.destroyed) res.write(JSON.stringify(event) + "\n");
        };
        try {
          const outcome = await executeTeamRun({ options, send });
          send({ type: "done", ...outcome });
        } catch (error) {
          if (error.code === "NEEDS_LOGIN") {
            send({ type: "needs-login", missing: error.missing, text: error.message });
          } else {
            send({ type: "error", error: error.message });
          }
        }
        res.end();
        return;
      }

      if (path === "/api/run" && req.method === "POST") {
        const body = await readJson(req);
        const options = parseRunOptions(body);
        await resolveSkill(options.skillId);
        const outcome = await executeTeamRun({ options });
        const { result, ...saved } = outcome;
        return sendJson(res, 200, { ...result, ...saved });
      }

      // Manual relay: copy the prompt to a teammate's site, paste the reply back.
      if (path === "/api/manual/start" && req.method === "POST") {
        const body = await readJson(req);
        const task = parseTask(body.task);
        const maxExtraRounds = parseRounds(body.maxExtraRounds);
        const skillId = parseSkillId(body.skillId);
        const skill = await resolveSkill(skillId);
        const skillText = skillPromptText(skill);
        const memory = await loadMemory();
        manualSession = createManualSession(task, summarizeMemory(memory), {
          maxExtraRounds,
          skillText,
        });
        return sendJson(res, 200, { next: nextManualStep(manualSession) });
      }

      if (path === "/api/manual/reply" && req.method === "POST") {
        if (!manualSession) throw httpError(400, "Start a manual session first.");
        const body = await readJson(req);
        if (typeof body.text !== "string") {
          throw httpError(400, "Reply text is required.");
        }
        const outcome = submitManualReply(manualSession, body.text);
        if (outcome.done) {
          const saved = await finishSession(outcome.result);
          manualSession = null;
          return sendJson(res, 200, { ...outcome, ...saved });
        }
        return sendJson(res, 200, outcome);
      }

      return sendJson(res, 404, { error: "Not found" });
    } catch (error) {
      const status = error.statusCode ?? (error.code === "NEEDS_LOGIN" ? 409 : 500);
      if (res.headersSent) {
        if (!res.writableEnded) res.end();
        return;
      }
      return sendJson(res, status, { error: error.message });
    }
  });

  return { server, jobs, mode: rawMode, serverMode, apiKey: apiKeyValue };
}

export async function startRoomServer({
  port,
  host,
  env = process.env,
  ...options
} = {}) {
  const room = createRoomServer({ env, ...options });
  const listenPort = port ?? Number(env.PORT ?? 4173);
  const listenHost = host ?? env.HOST ?? "127.0.0.1";
  await new Promise((resolve, reject) => {
    const onError = (error) => {
      room.server.off("listening", onListening);
      reject(error);
    };
    const onListening = () => {
      room.server.off("error", onError);
      resolve();
    };
    room.server.once("error", onError);
    room.server.once("listening", onListening);
    room.server.listen(listenPort, listenHost);
  });
  const address = room.server.address();
  const actualPort = typeof address === "object" && address ? address.port : listenPort;
  const displayHost = listenHost === "0.0.0.0" || listenHost === "::" ? "localhost" : listenHost;
  return {
    ...room,
    host: listenHost,
    port: actualPort,
    url: `http://${displayHost}:${actualPort}`,
  };
}

const isDirectRun =
  typeof process.argv[1] === "string" && /(?:^|[\\/])server\.js$/.test(process.argv[1]);
if (isDirectRun) {
  startRoomServer()
    .then(({ url, mode }) => {
      console.log(`AI Team Room (${mode} mode) at ${url}`);
      console.log("Settings: log in to Claude, ChatGPT, Gemini, and DeepSeek once,");
      console.log("or set API keys and use API mode. See README.md for details.");
    })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
