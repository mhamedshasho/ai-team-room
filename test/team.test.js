import test from "node:test";
import assert from "node:assert/strict";
import { TEAM, buildPrompt, runTeam, agentById } from "../src/team.js";
import { createMockAsk } from "../src/agents/mock.js";

test("the team is Claude, Gemini, ChatGPT, and DeepSeek", () => {
  assert.deepEqual(
    TEAM.map((a) => a.id),
    ["claude", "gemini", "chatgpt", "deepseek"],
  );
});

test("a prompt tells the agent its role, the task, and the discussion", () => {
  const prompt = buildPrompt({
    agent: agentById("deepseek"),
    step: "Review it.",
    task: "Build a shop app",
    transcript: [{ name: "ChatGPT", role: "Builder", text: "Here is v1" }],
  });
  assert.match(prompt, /DeepSeek, the Reviewer/);
  assert.match(prompt, /Build a shop app/);
  assert.match(prompt, /Here is v1/);
});

test("one round runs group discussion -> assign -> build -> photos -> review -> decision -> final", async () => {
  const seen = [];
  const result = await runTeam({
    task: "Build a shop app",
    ask: createMockAsk(),
    onMessage: (m) => seen.push(m.agentId),
  });
  assert.deepEqual(seen, ["claude", "gemini", "chatgpt", "deepseek", "claude", "chatgpt", "gemini", "deepseek", "claude", "claude"]);
  assert.equal(result.transcript.length, 10);
  assert.match(result.final, /Final answer/);
});
