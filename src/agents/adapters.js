// Website adapters for the login (no-API) mode.
//
// IMPORTANT: these chat websites change their page design often, so these
// selectors are best-effort starting points, not a guarantee. When a site
// changes, update its selectors here - that is the only file you should need
// to touch. Selectors are tried in order; the first visible one wins.
export const ADAPTERS = {
  claude: {
    url: "https://claude.ai/new",
    input: [
      'div[contenteditable="true"][data-testid="chat-input"]',
      'div[contenteditable="true"].ProseMirror',
      'div[contenteditable="true"]',
      "textarea",
    ],
    send: ['button[aria-label*="Send" i]', 'button[type="submit"]'],
    response: ['[data-testid="assistant-message"]', ".font-claude-message", "main"],
  },
  chatgpt: {
    url: "https://chatgpt.com/",
    input: ["#prompt-textarea", 'div[contenteditable="true"]', "textarea"],
    send: ['button[data-testid="send-button"]', 'button[aria-label*="Send" i]'],
    response: ['[data-message-author-role="assistant"]', "main"],
  },
  gemini: {
    url: "https://gemini.google.com/app",
    input: ['div[contenteditable="true"][role="textbox"]', 'div[contenteditable="true"]', "textarea"],
    send: ['button[aria-label*="Send" i]', 'button[type="submit"]'],
    response: ["message-content", ".model-response-text", "main"],
  },
  deepseek: {
    url: "https://chat.deepseek.com/",
    input: ["textarea", 'div[contenteditable="true"]'],
    send: ['button[type="submit"]', 'div[role="button"][aria-label*="Send" i]'],
    response: [".ds-markdown", "main"],
  },
};
