import test from "node:test";
import assert from "node:assert/strict";
import { createConnectionManager } from "../src/agents/browser.js";

test("settings connection status starts unchecked for all four teammates", () => {
  const manager = createConnectionManager({ profileDir: "/tmp/ai-team-room-test-profile" });
  const status = manager.connectionStatus();
  assert.deepEqual(status.map((s) => s.agentId), ["claude", "gemini", "chatgpt", "deepseek"]);
  assert.ok(status.every((s) => s.connected === null));
});
