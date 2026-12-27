import { ADAPTERS } from "./adapters.js";

// Login mode (no API keys):
// - A real browser window opens on YOUR computer.
// - YOU log in to Claude / ChatGPT / Gemini / DeepSeek yourself.
// - This app never asks for, sees, or stores your passwords. The browser
//   profile folder (.browser-profile/, git-ignored) only keeps the normal
//   login cookies those sites set, like your everyday browser does.
// - The room then types each teammate's message into the right tab and
//   reads the reply back, so the four AIs can talk to each other.
//
// Honest limits: a site can change its design, show a login/CAPTCHA check,
// apply free-plan message limits, or block automation. If that happens this
// code stops with a clear error instead of trying to sneak around it.
// Always respect each site's terms and limits.
export async function createBrowserAsk({
  profileDir = ".browser-profile",
  loginWaitMs = Number(process.env.LOGIN_WAIT_MS ?? 120_000),
  responseTimeoutMs = Number(process.env.RESPONSE_TIMEOUT_MS ?? 180_000),
} = {}) {
  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    throw new Error(
      "Browser mode needs Playwright. Run: npm install && npx playwright install chromium",
    );
  }

  const context = await chromium.launchPersistentContext(profileDir, {
    headless: false,
    viewport: null,
  });
  const pages = new Map();

  async function pageFor(agent) {
    if (pages.has(agent.id)) return pages.get(agent.id);
    const adapter = ADAPTERS[agent.id];
    const page = await context.newPage();
    await page.goto(adapter.url, { waitUntil: "domcontentloaded" });
    pages.set(agent.id, page);
    return page;
  }

  async function firstVisible(page, selectors) {
    for (const selector of selectors) {
      const el = page.locator(selector).first();
      if (await el.isVisible().catch(() => false)) return el;
    }
    return null;
  }

  async function waitForInput(page, agent, adapter) {
    const deadline = Date.now() + loginWaitMs;
    while (Date.now() < deadline) {
      const input = await firstVisible(page, adapter.input);
      if (input) return input;
      // Give the user time to log in / pass any check in the open window.
      await page.waitForTimeout(2_000);
    }
    throw new Error(
      `Could not find the message box on ${agent.name}. ` +
        `Please log in in the browser window, open a new chat, then try again. ` +
        `If you are already logged in, the site design may have changed - update src/agents/adapters.js.`,
    );
  }

  async function lastResponseText(page, adapter) {
    for (const selector of adapter.response) {
      const items = page.locator(selector);
      const count = await items.count().catch(() => 0);
      if (count > 0) {
        const text = (await items.nth(count - 1).innerText().catch(() => "")).trim();
        if (text) return text;
      }
    }
    return "";
  }

  async function ask(agent, prompt) {
    const adapter = ADAPTERS[agent.id];
    const page = await pageFor(agent);
    await page.bringToFront();
    const input = await waitForInput(page, agent, adapter);
    const before = await lastResponseText(page, adapter);

    await input.click();
    await input.fill(prompt).catch(async () => {
      // contenteditable editors often reject fill(); typing works instead.
      await page.keyboard.insertText(prompt);
    });

    const send = await firstVisible(page, adapter.send);
    if (send) await send.click().catch(() => page.keyboard.press("Enter"));
    else await page.keyboard.press("Enter");

    // Wait until a new reply appears and stops growing (streaming finished).
    const deadline = Date.now() + responseTimeoutMs;
    let last = "";
    let stableRounds = 0;
    while (Date.now() < deadline) {
      await page.waitForTimeout(2_500);
      const text = await lastResponseText(page, adapter);
      if (text && text !== before && text === last) {
        stableRounds += 1;
        if (stableRounds >= 2) return text;
      } else {
        stableRounds = 0;
      }
      last = text;
    }
    throw new Error(
      `Timed out waiting for ${agent.name}. Check the browser tab - it may need login, ` +
        `have hit a free-plan limit, or the site design changed (see src/agents/adapters.js).`,
    );
  }

  ask.close = () => context.close();
  return ask;
}
