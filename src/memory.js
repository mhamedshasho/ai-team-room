import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { TEAM } from "./team.js";

// Shared team memory: every finished session is saved, so in the next
// session each teammate is told what every teammate did before.
// The memory file is local only (data/ is git-ignored) - it can contain
// your private tasks and answers, so it is never pushed to GitHub.
// Data lives next to where the app is run from (or AI_TEAM_ROOM_DATA_DIR),
// so the .exe keeps its memory in a data/ folder beside itself.
export const DATA_DIR =
  process.env.AI_TEAM_ROOM_DATA_DIR ?? join(process.cwd(), "data");
export const DEFAULT_MEMORY_PATH = join(DATA_DIR, "room-memory.json");

export function emptyMemory() {
  return { sessions: [] };
}

export async function loadMemory(path = DEFAULT_MEMORY_PATH) {
  try {
    const parsed = JSON.parse(await readFile(path, "utf8"));
    return Array.isArray(parsed.sessions) ? parsed : emptyMemory();
  } catch {
    return emptyMemory();
  }
}

export async function saveMemory(memory, path = DEFAULT_MEMORY_PATH) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(memory, null, 2) + "\n", "utf8");
}

export function recordSession(memory, result) {
  memory.sessions.push({
    task: result.task,
    at: new Date().toISOString(),
    transcript: result.transcript,
    final: result.final,
  });
  return memory;
}

function shorten(text, max = 280) {
  const clean = String(text).replace(/\s+/g, " ").trim();
  return clean.length > max ? clean.slice(0, max - 1) + "…" : clean;
}

/**
 * A short "who did what" brief, grouped by teammate.
 * This is put into every prompt, so each agent knows what the others did
 * in earlier sessions and does not repeat or contradict their work.
 */
export function summarizeMemory(memory, { maxSessions = 3 } = {}) {
  const sessions = (memory?.sessions ?? []).slice(-maxSessions);
  if (!sessions.length) {
    return "This is the team's first session together. Nobody has done anything yet.";
  }

  const lines = [`The team has finished ${memory.sessions.length} session(s) before. Recent work:`];
  for (const session of sessions) {
    lines.push(`\nTask: ${shorten(session.task, 160)}`);
    for (const agent of TEAM) {
      const theirs = session.transcript.filter((m) => m.agentId === agent.id);
      if (!theirs.length) continue;
      lines.push(
        `- ${agent.name} (${agent.role}) did: ${theirs.map((m) => shorten(m.text)).join(" | ")}`,
      );
    }
  }
  return lines.join("\n");
}

/** Per-teammate activity for the room's activity board. */
export function activityBoard(memory) {
  const sessions = memory?.sessions ?? [];
  return TEAM.map((agent) => {
    const messages = sessions.flatMap((s) =>
      s.transcript.filter((m) => m.agentId === agent.id),
    );
    const last = messages.at(-1);
    return {
      agentId: agent.id,
      name: agent.name,
      role: agent.role,
      contributions: messages.length,
      lastDid: last ? shorten(last.text, 180) : "Nothing yet",
      lastAt: last?.at ?? null,
    };
  });
}
