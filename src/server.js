import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { TEAM, runTeam } from "./team.js";
import { createMockAsk } from "./agents/mock.js";
import { getConnectionManager } from "./agents/browser.js";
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

const PORT = Number(process.env.PORT ?? 4173);
// AGENT_MODE=mock    -> demo team, no login, works immediately
// AGENT_MODE=browser -> real Claude/ChatGPT/Gemini/DeepSeek tabs, you log in
// Manual relay is always available in the UI, whatever the mode.
const MODE = process.env.AGENT_MODE ?? "mock";

// mode: "connected" = the four accounts logged in once in Settings, then
// automatic. "demo" = simulated team. Manual relay is separate.
async function getAsk(mode) {
  const chosen = mode ?? (MODE === "browser" ? "connected" : "demo");
  if (chosen === "connected") {
    const manager = getConnectionManager();
    manager.beginSession();
    return (agent, prompt) => manager.ask(agent, prompt);
  }
  return createMockAsk();
}

let manualSession = null;

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  return JSON.parse(raw || "{}");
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

const server = createServer(async (req, res) => {
  try {
    if (req.url === "/" && req.method === "GET") {
      const html =
        PUBLIC_HTML ??
        (await readFile(new URL("../public/index.html", import.meta.url), "utf8"));
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(html);
    }

    if (req.url === "/api/team" && req.method === "GET") {
      return sendJson(res, 200, { mode: MODE, team: TEAM });
    }

    if (req.url === "/api/skills" && req.method === "GET") {
      const skills = await loadSkills();
      return sendJson(res, 200, {
        skills: skills.map(({ id, name, title, description }) => ({ id, name, title, description })),
      });
    }

    // Settings: connect each account once, then the team runs automatically.
    if (req.url === "/api/connections" && req.method === "GET") {
      return sendJson(res, 200, { connections: getConnectionManager().connectionStatus() });
    }
    const connectionMatch = req.url.match(/^\/api\/connections\/([a-z]+)\/(login|check)$/);
    if (connectionMatch && req.method === "POST") {
      const [, agentId, action] = connectionMatch;
      const manager = getConnectionManager();
      const result =
        action === "login" ? await manager.openLogin(agentId) : await manager.check(agentId);
      return sendJson(res, 200, { connection: result, connections: manager.connectionStatus() });
    }
    if (req.url === "/api/connections/check-all" && req.method === "POST") {
      const manager = getConnectionManager();
      await manager.checkAll();
      return sendJson(res, 200, { connections: manager.connectionStatus() });
    }

    // Shared memory: who did what in earlier sessions.
    if (req.url === "/api/memory" && req.method === "GET") {
      const memory = await loadMemory();
      return sendJson(res, 200, {
        sessions: memory.sessions.length,
        summary: summarizeMemory(memory),
        activity: activityBoard(memory),
      });
    }

    // Live room: one JSON line per teammate message, as it happens.
    if (req.url === "/api/run/stream" && req.method === "POST") {
      const { task, maxExtraRounds, skillId, mode } = await readJson(req);
      const skillText = skillPromptText(await getSkill(skillId));
      const memory = await loadMemory();
      res.writeHead(200, { "content-type": "application/x-ndjson" });
      const send = (event) => res.write(JSON.stringify(event) + "\n");
      try {
        if ((mode ?? (MODE === "browser" ? "connected" : "demo")) === "connected") {
          send({ type: "checking", text: "عم افحص تسجيل دخول الشباب…" });
          const manager = getConnectionManager();
          const results = await manager.checkAll();
          const missing = results.filter((r) => !r.connected);
          if (missing.length) {
            send({
              type: "needs-login",
              missing: missing.map((r) => ({ agentId: r.agentId, name: TEAM.find((a) => a.id === r.agentId)?.name })),
              text: "لسا في شباب بدن تسجيل دخول مرة وحدة: " +
                missing.map((r) => TEAM.find((a) => a.id === r.agentId)?.name).join("، ") +
                ". اضغط تسجيل الدخول عند كل واحد، سجّل دخولك، وبعدين اضغط Start مرة تانية. انت ما بتعمل شي تاني.",
            });
            return res.end();
          }
        }
        const ACKS = {
          claude: "OK boss 👍 I will plan it and manage the team. I am your full-stack developer too.",
          gemini: "OK boss 👍 I will research it and generate the photos.",
          chatgpt: "OK boss 👍 I will build it full-stack: frontend, backend, database.",
          deepseek: "OK boss 👍 I will review it hard.",
        };
        for (const agent of TEAM) {
          send({ type: "ack", agentId: agent.id, name: agent.name, role: agent.role, text: ACKS[agent.id] });
        }
        const result = await runTeam({
          task,
          ask: await getAsk(mode),
          memorySummary: summarizeMemory(memory),
          maxExtraRounds,
          skillText,
          onStep: (step) => send({ type: "working", ...step }),
          onMessage: (message) => send({ type: "message", message }),
        });
        const saved = await finishSession(result);
        send({ type: "done", result, ...saved });
      } catch (error) {
        send({ type: "error", error: error.message });
      }
      return res.end();
    }

    if (req.url === "/api/run" && req.method === "POST") {
      const { task, maxExtraRounds, skillId, mode } = await readJson(req);
      const skillText = skillPromptText(await getSkill(skillId));
      const memory = await loadMemory();
      const result = await runTeam({
        task,
        ask: await getAsk(mode),
        memorySummary: summarizeMemory(memory),
        maxExtraRounds,
        skillText,
      });
      const saved = await finishSession(result);
      return sendJson(res, 200, { ...result, ...saved });
    }

    // Manual relay: copy the prompt to a teammate's site, paste the reply back.
    if (req.url === "/api/manual/start" && req.method === "POST") {
      const { task, maxExtraRounds, skillId, mode } = await readJson(req);
      const skillText = skillPromptText(await getSkill(skillId));
      const memory = await loadMemory();
      manualSession = createManualSession(task, summarizeMemory(memory), { maxExtraRounds, skillText });
      return sendJson(res, 200, { next: nextManualStep(manualSession) });
    }

    if (req.url === "/api/manual/reply" && req.method === "POST") {
      if (!manualSession) throw new Error("Start a manual session first.");
      const { text } = await readJson(req);
      const outcome = submitManualReply(manualSession, text);
      if (outcome.done) {
        const saved = await finishSession(outcome.result);
        manualSession = null;
        return sendJson(res, 200, { ...outcome, ...saved });
      }
      return sendJson(res, 200, outcome);
    }

    return sendJson(res, 404, { error: "Not found" });
  } catch (error) {
    return sendJson(res, 500, { error: error.message });
  }
});

server.listen(PORT, process.env.HOST ?? "0.0.0.0", () => {
  console.log(`AI Team Room (${MODE} mode) at http://localhost:${PORT}`);
  console.log("Settings: log in to Claude, ChatGPT, Gemini, and DeepSeek once,");
  console.log("then choose Connected accounts and the team runs automatically.");
});
