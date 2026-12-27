import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { TEAM, runTeam } from "./team.js";
import { createMockAsk } from "./agents/mock.js";
import { createBrowserAsk } from "./agents/browser.js";

const PORT = Number(process.env.PORT ?? 4173);
// AGENT_MODE=mock    -> demo team, no login, works immediately
// AGENT_MODE=browser -> real Claude/ChatGPT/Gemini/DeepSeek tabs, you log in
const MODE = process.env.AGENT_MODE ?? "mock";

let browserAsk = null;
async function getAsk() {
  if (MODE === "browser") {
    browserAsk ??= await createBrowserAsk();
    return browserAsk;
  }
  return createMockAsk();
}

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

const server = createServer(async (req, res) => {
  try {
    if (req.url === "/" && req.method === "GET") {
      const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(html);
    }
    if (req.url === "/api/team" && req.method === "GET") {
      return sendJson(res, 200, { mode: MODE, team: TEAM });
    }
    if (req.url === "/api/run" && req.method === "POST") {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const { task } = JSON.parse(raw || "{}");
      const result = await runTeam({ task, ask: await getAsk() });
      return sendJson(res, 200, result);
    }
    return sendJson(res, 404, { error: "Not found" });
  } catch (error) {
    return sendJson(res, 500, { error: error.message });
  }
});

server.listen(PORT, () => {
  console.log(`AI Team Room (${MODE} mode) at http://localhost:${PORT}`);
  if (MODE === "mock") {
    console.log("Demo team only. For the real websites: AGENT_MODE=browser npm start");
  }
});
