import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { whoDidWhat } from "./team.js";

// Save finished work as a readable Markdown file, ready to share or to
// paste into a GitHub issue. Files go to data/results/ (git-ignored,
// because they can contain your private tasks and answers).
export const DEFAULT_RESULTS_DIR = join(
  process.env.AI_TEAM_ROOM_DATA_DIR ?? join(process.cwd(), "data"),
  "results",
);

export function resultMarkdown(result) {
  const lines = [
    `# ${result.task}`,
    "",
    `Finished: ${new Date().toISOString()}`,
    `Revision rounds: ${result.extraRounds ?? 0}`,
    "",
    "## Final answer",
    "",
    result.final,
    "",
    "## Who did what",
    "",
    whoDidWhat(result.transcript),
    "",
    "## Team discussion",
    "",
  ];
  for (const m of result.transcript) {
    lines.push(`### ${m.name} (${m.role})`, "", `_${m.step}_`, "", m.text, "");
  }
  return lines.join("\n");
}

function slug(task) {
  return (
    task
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "task"
  );
}

export async function saveResult(result, dir = DEFAULT_RESULTS_DIR) {
  await mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const fileName = `${stamp}-${slug(result.task)}.md`;
  const path = join(dir, fileName);
  await writeFile(path, resultMarkdown(result), "utf8");
  return { fileName, path };
}
