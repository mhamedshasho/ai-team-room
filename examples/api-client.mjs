#!/usr/bin/env node
// Example client for AI Team Room's external task API.
//
// 1. Start the room (demo or API mode):
//      AGENT_MODE=api npm start
// 2. Run this client:
//      node examples/api-client.mjs "Build a landing page for a coffee shop"
//
// Environment:
//   ROOM_URL      default http://127.0.0.1:4173
//   ROOM_API_KEY  optional; needed only when the server sets ROOM_API_KEY
//   TEAM_MODE     optional: demo | api | connected (server default otherwise)
//   TEAM_SKILL    optional skill id, e.g. website-making
//   TEAM_ROUNDS   optional max revision rounds, 0-3

const roomUrl = String(process.env.ROOM_URL ?? "http://127.0.0.1:4173").replace(/\/+$/, "");
const apiKey = String(process.env.ROOM_API_KEY ?? "").trim();
const task = process.argv.slice(2).join(" ").trim();

if (!task) {
  console.error('Usage: node examples/api-client.mjs "Your task for the team"');
  process.exit(2);
}

const headers = { "content-type": "application/json" };
if (apiKey) headers.authorization = `Bearer ${apiKey}`;

const body = { task };
if (process.env.TEAM_MODE) body.mode = process.env.TEAM_MODE;
if (process.env.TEAM_SKILL) body.skillId = process.env.TEAM_SKILL;
if (process.env.TEAM_ROUNDS) body.maxExtraRounds = Number(process.env.TEAM_ROUNDS);

const createResponse = await fetch(`${roomUrl}/api/v1/tasks`, {
  method: "POST",
  headers,
  body: JSON.stringify(body),
});

const created = await createResponse.json().catch(() => ({}));
if (!createResponse.ok) {
  console.error(`Could not start the task (${createResponse.status}): ${created.error ?? "unknown error"}`);
  process.exit(1);
}

console.log(`Task started: ${created.id}`);
console.log(`Watch it live: ${roomUrl}${created.eventsUrl}\n`);

const eventHeaders = apiKey ? { authorization: `Bearer ${apiKey}` } : {};
const eventsResponse = await fetch(`${roomUrl}${created.eventsUrl}`, { headers: eventHeaders });
if (!eventsResponse.ok || !eventsResponse.body) {
  console.error(`Could not read task events (${eventsResponse.status}).`);
  process.exit(1);
}

const decoder = new TextDecoder();
let buffer = "";
let finalResult = null;
let failed = null;

for await (const chunk of eventsResponse.body) {
  buffer += decoder.decode(chunk, { stream: true });
  const lines = buffer.split("\n");
  buffer = lines.pop() ?? "";
  for (const line of lines) {
    if (!line.trim()) continue;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (event.type === "checking") {
      console.log(`… ${event.text}`);
    } else if (event.type === "working") {
      console.log(`\n[${event.name}] (${event.kind}) working…`);
    } else if (event.type === "message") {
      const message = event.message;
      console.log(`\n=== ${message.name} — ${message.kind} ===\n${message.text}`);
    } else if (event.type === "done") {
      finalResult = event.result;
    } else if (event.type === "error") {
      failed = event.error;
    }
  }
}

if (failed) {
  console.error(`\nThe team failed: ${failed}`);
  process.exit(1);
}
if (!finalResult) {
  console.error("\nThe stream ended without a final result.");
  process.exit(1);
}

console.log("\n================ FINAL WORK ================\n");
console.log(finalResult.final);
console.log(`\nDecision: ${finalResult.decision} · extra rounds: ${finalResult.extraRounds}`);
