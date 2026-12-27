import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { SKILLS_DATA } from "./skills-data.js";

// Skills live in skills/<name>/SKILL.md with simple frontmatter:
//   ---
//   name: website-making
//   description: What it does and when to use it.
//   ---
// Add a folder like that and it appears in the room automatically.
function defaultSkillsDir() {
  try {
    return fileURLToPath(new URL("../skills", import.meta.url));
  } catch {
    // Single-file .exe bundle: skills are embedded, folder may not exist.
    return join(process.cwd(), "skills");
  }
}
const DEFAULT_SKILLS_DIR = defaultSkillsDir();

export function parseSkill(id, text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const front = match?.[1] ?? "";
  const body = (match?.[2] ?? text).trim();
  const field = (name) =>
    front.match(new RegExp(`^${name}:\\s*(.+)$`, "m"))?.[1]?.trim() ?? "";
  return {
    id,
    name: field("name") || id,
    description: field("description"),
    title: body.match(/^#\s+(.+)$/m)?.[1]?.trim() || field("name") || id,
    text: body,
  };
}

export async function loadSkills(dir = DEFAULT_SKILLS_DIR) {
  if (SKILLS_DATA) return SKILLS_DATA;
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    const skills = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      try {
        const text = await readFile(join(dir, entry.name, "SKILL.md"), "utf8");
        skills.push(parseSkill(entry.name, text));
      } catch {
        // Folder without a SKILL.md is not a skill; skip it.
      }
    }
    // Website making first: it is this room's specialty.
    return skills.sort((a, b) =>
      a.id === "website-making" ? -1 : b.id === "website-making" ? 1 : a.id.localeCompare(b.id),
    );
  } catch {
    return [];
  }
}

export async function getSkill(id) {
  if (!id || id === "none") return null;
  const skills = await loadSkills();
  return skills.find((s) => s.id === id) ?? null;
}

/** Skill instructions for a prompt, capped so prompts stay manageable. */
export function skillPromptText(skill, maxChars = 8000) {
  if (!skill) return "";
  return skill.text.length > maxChars
    ? skill.text.slice(0, maxChars) + "\n…(skill shortened)"
    : skill.text;
}
