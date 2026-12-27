import test from "node:test";
import assert from "node:assert/strict";
import { parseDecision, runTeam } from "../src/team.js";
import { resultMarkdown } from "../src/output.js";
import { createManualSession, nextManualStep, submitManualReply } from "../src/manual.js";

test("the manager can send work back for a revision round", async () => {
  const decisions = ["REVISE\nFix the missing login case.", "APPROVED\nGood now."];
  const seen = [];
  const result = await runTeam({
    task: "Build a login page",
    maxExtraRounds: 2,
    ask: async (agent, prompt) => {
      seen.push(agent.id);
      if (prompt.includes("Decide as manager")) return decisions.shift();
      return `${agent.name} did their part.`;
    },
  });
  assert.deepEqual(seen, [
    "claude", "gemini", "chatgpt", "deepseek", // group discussion
    "claude", "chatgpt", "gemini", "deepseek", "claude", // assign, build, photos, review, decision
    "chatgpt", "deepseek", "claude", // revision round + decision
    "claude", // final
  ]);
  assert.equal(result.extraRounds, 1);
  assert.equal(result.decision, "approved");
});

test("revision rounds are capped, and unclear decisions stop safely", async () => {
  assert.equal(parseDecision("REVISE please"), "revise");
  assert.equal(parseDecision("Looks fine to me"), "approved");
  const result = await runTeam({
    task: "Build a login page",
    maxExtraRounds: 0,
    ask: async (agent, prompt) =>
      prompt.includes("Decide as manager") ? "REVISE\nStill weak." : `${agent.name} reply`,
  });
  assert.equal(result.extraRounds, 0);
  assert.equal(result.transcript.length, 10); // no loop, final answer still given
});

test("manual relay follows the manager's REVISE decision", () => {
  const session = createManualSession("Plan a logo", "", { maxExtraRounds: 1 });
  const names = [];
  let step = nextManualStep(session);
  while (!step.done) {
    names.push(step.agent.id);
    const reply =
      step.kind === "decision" && names.filter((n) => n === "claude").length === 3
        ? "REVISE\nMake it simpler."
        : step.kind === "decision"
          ? "APPROVED"
          : `${step.agent.name} did their part.`;
    const outcome = submitManualReply(session, reply);
    if (outcome.done) break;
    step = outcome.next;
  }
  assert.deepEqual(names, [
    "claude", "gemini", "chatgpt", "deepseek",
    "claude", "chatgpt", "gemini", "deepseek", "claude",
    "chatgpt", "deepseek", "claude", "claude",
  ]);
});

test("finished work saves as readable Markdown with who did what", async () => {
  const result = await runTeam({
    task: "Plan a logo",
    ask: async (agent, prompt) =>
      prompt.includes("Decide as manager") ? "APPROVED" : `${agent.name} reply`,
  });
  const md = resultMarkdown(result);
  assert.match(md, /# Plan a logo/);
  assert.match(md, /## Final answer/);
  assert.match(md, /DeepSeek \(Reviewer\) already did:/);
  assert.match(md, /### Gemini \(Researcher & Photo Generator\)/);
});
