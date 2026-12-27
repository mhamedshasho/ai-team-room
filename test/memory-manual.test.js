import test from "node:test";
import assert from "node:assert/strict";
import { runTeam } from "../src/team.js";
import { createMockAsk } from "../src/agents/mock.js";
import {
  activityBoard,
  emptyMemory,
  recordSession,
  summarizeMemory,
} from "../src/memory.js";
import { createManualSession, nextManualStep, submitManualReply } from "../src/manual.js";

test("shared memory tells each teammate what the others did", async () => {
  const memory = emptyMemory();
  const first = await runTeam({ task: "Build a shop app", ask: createMockAsk() });
  recordSession(memory, first);

  const summary = summarizeMemory(memory);
  assert.match(summary, /Claude \(Manager & Full-Stack Developer\) did:/);
  assert.match(summary, /Gemini \(Researcher & Photo Generator\) did:/);
  assert.match(summary, /ChatGPT \(Builder & Full-Stack Developer\) did:/);
  assert.match(summary, /DeepSeek \(Reviewer\) did:/);

  // The next session's prompts carry that memory.
  const prompts = [];
  await runTeam({
    task: "Improve the shop app",
    memorySummary: summary,
    ask: async (agent, prompt) => {
      prompts.push(prompt);
      return `${agent.name} reply`;
    },
  });
  assert.match(prompts[0], /WHAT EACH TEAMMATE DID IN EARLIER SESSIONS/);
  assert.match(prompts[0], /ChatGPT \(Builder & Full-Stack Developer\) did:/);
  assert.match(prompts[3], /WHO DID WHAT IN THIS SESSION SO FAR/);
  assert.match(prompts[3], /Gemini \(Researcher & Photo Generator\) already did:/);

  const board = activityBoard(memory);
  assert.equal(board.find((a) => a.agentId === "claude").contributions, 4);
  assert.equal(board.find((a) => a.agentId === "deepseek").contributions, 2);
});

test("manual relay walks the whole team and keeps the discussion", () => {
  const session = createManualSession("Plan a logo", "No earlier sessions.");
  const names = [];
  let step = nextManualStep(session);
  while (!step.done) {
    names.push(step.agent.id);
    assert.match(step.prompt, /Plan a logo/);
    const outcome = submitManualReply(session, `${step.agent.name} did their part.`);
    if (outcome.done) {
      assert.match(outcome.result.final, /Claude did their part/);
      break;
    }
    // The next teammate sees what the previous ones did.
    assert.match(outcome.next.prompt, /already did:/);
    step = outcome.next;
  }
  assert.deepEqual(names, ["claude", "gemini", "chatgpt", "deepseek", "claude", "chatgpt", "gemini", "deepseek", "claude", "claude"]);
});
