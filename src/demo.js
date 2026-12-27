import { runTeam } from "./team.js";
import { createMockAsk } from "./agents/mock.js";

const task = process.argv.slice(2).join(" ") || "Build a small to-do app for a shop";
const result = await runTeam({
  task,
  ask: createMockAsk(),
  onMessage: (m) => console.log(`\n${m.name} (${m.role}):\n${m.text}`),
});
console.log("\n--- FINAL ---\n" + result.final);
