import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { TEAM, runTeam } from "./team.js";
import { createMockAsk } from "./agents/mock.js";
import { createBrowserAsk } from "./agents/browser.js";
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

let browserAsk = null;
async function getAsk() {
  if (MODE === "browser") {
    browserAsk ??= await createBrowserAsk();
    return browserAsk;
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
      const { task, maxExtraRounds, skillId } = await readJson(req);
      const skillText = skillPromptText(await getSkill(skillId));
      const memory = await loadMemory();
      res.writeHead(200, { "content-type": "application/x-ndjson" });
      const send = (event) => res.write(JSON.stringify(event) + "\n");
      try {
        const result = await runTeam({
          task,
          ask: await getAsk(),
          memorySummary: summarizeMemory(memory),
          maxExtraRounds,
          skillText,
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
      const { task, maxExtraRounds, skillId } = await readJson(req);
      const skillText = skillPromptText(await getSkill(skillId));
      const memory = await loadMemory();
      const result = await runTeam({
        task,
        ask: await getAsk(),
        memorySummary: summarizeMemory(memory),
        maxExtraRounds,
        skillText,
      });
      const saved = await finishSession(result);
      return sendJson(res, 200, { ...result, ...saved });
    }

    // Manual relay: copy the prompt to a teammate's site, paste the reply back.
    if (req.url === "/api/manual/start" && req.method === "POST") {
      const { task, maxExtraRounds, skillId } = await readJson(req);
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
  if (MODE === "mock") {
    console.log("Demo team only. For the real websites: AGENT_MODE=browser npm start");
    console.log("Or use Manual relay in the page: copy/paste with your own logins.");
  }
});
