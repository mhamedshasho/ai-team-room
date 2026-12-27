import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

// Optional local settings. The file lives in the same private data/ folder
// as team memory and browser cookies, is git-ignored, and is never sent to
// GitHub. Keys entered in the page are stored here; they are never returned
// to the browser, only their "configured / missing" status is.
export const SETTINGS_PATH = join(
  process.env.AI_TEAM_ROOM_DATA_DIR ?? join(process.cwd(), "data"),
  "settings.json",
);

export async function loadSettings(path = SETTINGS_PATH) {
  try {
    const parsed = JSON.parse(await readFile(path, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export async function saveSettings(settings, path = SETTINGS_PATH) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(settings, null, 2) + "\n", {
    encoding: "utf8",
    mode: 0o600,
  });
  try {
    await chmod(path, 0o600);
  } catch {
    // Some platforms (Windows) do not support POSIX chmod; the file is
    // still inside the local data folder.
  }
  return settings;
}
