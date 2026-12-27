// Entry point for the Windows .exe: start the room, then open it in the
// user's default browser. Close the console window to stop the room.
import { exec } from "node:child_process";

process.env.PORT ??= "4173";
process.env.HOST ??= "127.0.0.1";

async function main() {
  await import("./server.js");
  const url = `http://localhost:${process.env.PORT}`;
  console.log(`AI Team Room is running at ${url}`);
  console.log("Close this window to stop it. Your team memory is in the data folder next to the .exe.");
  if (!process.env.AI_TEAM_ROOM_NO_OPEN) {
    const command =
      process.platform === "win32"
        ? `start "" "${url}"`
        : process.platform === "darwin"
          ? `open "${url}"`
          : `xdg-open "${url}"`;
    setTimeout(() => exec(command), 600);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
