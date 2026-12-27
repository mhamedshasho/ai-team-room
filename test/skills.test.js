import test from "node:test";
import assert from "node:assert/strict";
import { loadSkills, getSkill, skillPromptText, parseSkill } from "../src/skills.js";
import { buildPrompt, agentById } from "../src/team.js";

test("all purpose skills load, website making first and detailed", async () => {
  const skills = await loadSkills();
  const ids = skills.map((s) => s.id);
  assert.equal(ids[0], "website-making");
  for (const id of ["coding", "debugging", "ui-ux-design", "research", "writing-content",
    "business-marketing", "data-analysis", "security", "testing-qa",
    "deployment-devops", "project-management"]) {
    assert.ok(ids.includes(id), `missing skill ${id}`);
  }
  const website = await getSkill("website-making");
  assert.match(website.text, /mobile-first/i);
  assert.match(website.text, /sitemap/i);
  assert.match(website.text, /APPROVED only if/);
  assert.ok(skills.every((s) => s.description && s.text.includes("## Workflow")));
});

test("the chosen skill is included in every teammate prompt", async () => {
  const skill = await getSkill("website-making");
  const prompt = buildPrompt({
    agent: agentById("chatgpt"),
    step: "Build the solution.",
    task: "Make a shop website",
    transcript: [],
    skillText: skillPromptText(skill),
  });
  assert.match(prompt, /SKILL TO FOLLOW FOR THIS TASK/);
  assert.match(prompt, /Website Making/);
  assert.equal(parseSkill("x", "---\nname: x\ndescription: d\n---\n# X\nBody").title, "X");
  assert.equal(await getSkill("none"), null);
});
