import { join } from "node:path";
import { existsSync } from "node:fs";
import { chromium } from "playwright-core";
import { ADAPTERS } from "./adapters.js";
import { TEAM, agentById } from "../team.js";

// "Connect once in Settings" mode (no API keys):
//
// 1. In Settings, the user clicks "Log in" for Claude, ChatGPT, Gemini, and
//    DeepSeek - once each. A real browser window (Edge/Chrome already on
//    the computer) opens that site and THE USER logs in there himself.
// 2. This app never asks for, sees, or stores passwords. The browser
//    profile in data/browser-profile/ only keeps the normal login cookies
//    those sites set, exactly like an everyday browser. Never share it.
// 3. After that, starting a task is automatic: the room opens each
//    teammate's tab in that same saved browser, types the message, waits
//    for the reply, and passes it to the next teammate. The user does not
//    open the four apps/sites one by one anymore.
// 4. Login lasts until the site expires the session or asks for a new
//    check (CAPTCHA / 2FA / free-plan limit). Then Settings shows
//    "needs login" for that teammate and one click reopens the login page.
//
// Honest limits: there is no official free API for this. A site can change
// its design, show a check, apply free-plan limits, or block automation.
// This code stops with a clear error instead of sneaking around checks.
// Always respect each site's terms and limits.

const DEFAULT_PROFILE_DIR =
  process.env.BROWSER_PROFILE_DIR ??
  join(process.env.AI_TEAM_ROOM_DATA_DIR ?? join(process.cwd(), "data"), "browser-profile");

async function launchContext(chromium, profileDir) {
  const base = {
    // Visible window so the user can log in. BROWSER_HEADLESS=1 is only for
    // testing; use Chrome's own headless mode so no extra download is needed.
    headless: false,
    viewport: null,
    args: [
      "--start-maximized",
      ...(process.env.BROWSER_HEADLESS === "1" ? ["--headless=new"] : []),
    ],
  };
  // Prefer browsers already installed (Edge ships with Windows), so the
  // .exe does not need to download a whole Chromium.
  const attempts = [];
  if (process.env.CHROME_PATH) attempts.push({ executablePath: process.env.CHROME_PATH });
  if (process.env.BROWSER_CHANNEL) attempts.push({ channel: process.env.BROWSER_CHANNEL });
  // On Linux/macOS there are no Edge/Chrome channels in playwright-core, so
  // try the browsers usually already installed on the machine first.
  const systemBrowsers =
    process.platform === "darwin"
      ? [
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
          "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
          "/Applications/Chromium.app/Contents/MacOS/Chromium",
        ]
      : [
          "/usr/bin/chromium",
          "/usr/bin/chromium-browser",
          "/usr/bin/google-chrome",
          "/usr/bin/microsoft-edge",
          "/snap/bin/chromium",
        ];
  for (const executablePath of systemBrowsers) {
    if (existsSync(executablePath)) attempts.push({ executablePath });
  }
  attempts.push({ channel: "msedge" }, { channel: "chrome" }, {});
  let lastError;
  for (const attempt of attempts) {
    try {
      return await chromium.launchPersistentContext(profileDir, { ...base, ...attempt });
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(
    "Could not open Edge or Chrome for the connected accounts. " +
      "Please install Microsoft Edge or Google Chrome, then try again. " +
      `(${lastError?.message?.split("\n")[0] ?? "unknown error"})`,
  );
}

export function createConnectionManager({
  profileDir = DEFAULT_PROFILE_DIR,
  responseTimeoutMs = Number(process.env.RESPONSE_TIMEOUT_MS ?? 180_000),
} = {}) {
  let context = null;
  let launching = null;
  const pages = new Map();
  const status = new Map(
    TEAM.map((a) => [
      a.id,
      { agentId: a.id, connected: null, checkedAt: null, detail: "Not checked yet" },
    ]),
  );
  const startedInSession = new Set();

  async function ensureContext() {
    if (context) return context;
    launching ??= (async () => {
      context = await launchContext(chromium, profileDir);
      context.on("close", () => {
        context = null;
        pages.clear();
      });
      return context;
    })();
    try {
      return await launching;
    } finally {
      launching = null;
    }
  }

  async function firstVisible(page, selectors) {
    for (const selector of selectors) {
      const el = page.locator(selector).first();
      if (await el.isVisible().catch(() => false)) return el;
    }
    return null;
  }

  async function pageFor(agent, { navigate = false } = {}) {
    const ctx = await ensureContext();
    let page = pages.get(agent.id);
    if (!page || page.isClosed()) {
      page = ctx
        .pages()
        .find((p) => p.url().includes(new URL(ADAPTERS[agent.id].url).hostname));
      page ??= await ctx.newPage();
      pages.set(agent.id, page);
      navigate = true;
    }
    if (navigate) {
      await page.goto(ADAPTERS[agent.id].url, { waitUntil: "domcontentloaded" }).catch(() => {});
    }
    return page;
  }

  async function check(agentId, { open = false } = {}) {
    const agent = agentById(agentId);
    const page = await pageFor(agent, { navigate: open });
    if (open) await page.bringToFront().catch(() => {});
    await page.waitForTimeout(1_500);
    const input = await firstVisible(page, ADAPTERS[agent.id].input);
    const result = {
      agentId: agent.id,
      connected: Boolean(input),
      checkedAt: new Date().toISOString(),
      detail: input
        ? "Connected - message box found"
        : "Needs login - open the login page and sign in once",
      url: page.url(),
    };
    status.set(agent.id, result);
    return result;
  }

  /** Settings button: open this teammate's login page in the saved browser. */
  async function openLogin(agentId) {
    return check(agentId, { open: true });
  }

  async function checkAll() {
    const results = [];
    for (const agent of TEAM) results.push(await check(agent.id));
    return results;
  }

  function connectionStatus() {
    return TEAM.map((a) => status.get(a.id));
  }

  /** Call before each automatic run so each teammate starts a fresh chat. */
  function beginSession() {
    startedInSession.clear();
  }

  async function lastResponse(page, adapter) {
    for (const selector of adapter.response) {
      const items = page.locator(selector);
      const count = await items.count().catch(() => 0);
      if (count > 0) {
        const text = (await items.nth(count - 1).innerText().catch(() => "")).trim();
        if (text) return { text, count };
      }
    }
    return { text: "", count: 0 };
  }

  async function ask(agent, prompt) {
    const adapter = ADAPTERS[agent.id];
    const freshChat = !startedInSession.has(agent.id);
    const page = await pageFor(agent, { navigate: freshChat });
    startedInSession.add(agent.id);
    await page.bringToFront().catch(() => {});

    let input = await firstVisible(page, adapter.input);
    if (!input) {
      await page.waitForTimeout(3_000);
      input = await firstVisible(page, adapter.input);
    }
    if (!input) {
      status.set(agent.id, {
        agentId: agent.id,
        connected: false,
        checkedAt: new Date().toISOString(),
        detail: "Needs login",
        url: page.url(),
      });
      throw new Error(
        `${agent.name} is not connected yet. Open Settings, click Log in for ${agent.name}, ` +
          `sign in once in the browser window, then start the task again. ` +
          `(افتح الإعدادات وسجّل دخول ${agent.name} مرة وحدة، وبعدها بيشتغل لحاله)`,
      );
    }
    status.set(agent.id, {
      agentId: agent.id,
      connected: true,
      checkedAt: new Date().toISOString(),
      detail: "Connected",
      url: page.url(),
    });

    const before = await lastResponse(page, adapter);
    await input.click();
    await input.fill(prompt).catch(async () => {
      await page.keyboard.insertText(prompt);
    });
    const send = await firstVisible(page, adapter.send);
    if (send) await send.click().catch(() => page.keyboard.press("Enter"));
    else await page.keyboard.press("Enter");

    const deadline = Date.now() + responseTimeoutMs;
    let last = "";
    let stableRounds = 0;
    while (Date.now() < deadline) {
      await page.waitForTimeout(2_500);
      const { text, count } = await lastResponse(page, adapter);
      const isNew = text && (count > before.count || text !== before.text);
      if (isNew && text === last) {
        stableRounds += 1;
        if (stableRounds >= 2) return text;
      } else {
        stableRounds = 0;
      }
      last = text;
    }
    throw new Error(
      `Timed out waiting for ${agent.name}. Check its tab in the connected browser - ` +
        `it may need login, have hit a free-plan limit, or the site design changed ` +
        `(see src/agents/adapters.js).`,
    );
  }

  async function close() {
    await context?.close().catch(() => {});
    context = null;
    pages.clear();
  }

  return { ask, openLogin, check, checkAll, connectionStatus, beginSession, close };
}

let sharedManager = null;
export function getConnectionManager() {
  sharedManager ??= createConnectionManager();
  return sharedManager;
}

// Backwards-compatible helper.
export async function createBrowserAsk() {
  const manager = getConnectionManager();
  manager.beginSession();
  const ask = (agent, prompt) => manager.ask(agent, prompt);
  ask.close = () => manager.close();
  return ask;
}
