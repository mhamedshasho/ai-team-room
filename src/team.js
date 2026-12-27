export const TEAM = [
  {
    id: "claude",
    name: "Claude",
    role: "Manager & Architect",
    job: "Understand the task, make a clear plan, assign the work, and make the final decision.",
    site: "https://claude.ai/new",
  },
  {
    id: "gemini",
    name: "Gemini",
    role: "Researcher",
    job: "Bring facts, alternatives, and ideas the team might miss. Say clearly what is uncertain.",
    site: "https://gemini.google.com/app",
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    role: "Builder",
    job: "Build the main solution or code, following the manager's plan and the researcher's input.",
    site: "https://chatgpt.com/",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    role: "Reviewer",
    job: "Check the work hard: find mistakes, missing cases, and weak points, then suggest exact fixes.",
    site: "https://chat.deepseek.com/",
  },
];

// One full team round: plan -> research -> build -> review -> final answer.
export const WORKFLOW = [
  { agentId: "claude", step: "Plan the work for the team." },
  { agentId: "gemini", step: "Add research, facts, and alternatives for this plan." },
  { agentId: "chatgpt", step: "Build the solution using the plan and research above." },
  { agentId: "deepseek", step: "Review the solution. List problems and exact fixes." },
  {
    agentId: "claude",
    step: "Give the final answer for the user, using the review. Fix the problems, do not just repeat the draft.",
  },
];

export function agentById(id) {
  const agent = TEAM.find((a) => a.id === id);
  if (!agent) throw new Error(`Unknown agent: ${id}`);
  return agent;
}

/** Short "who did what" list for the current session. */
export function whoDidWhat(transcript) {
  if (!transcript.length) return "Nobody has spoken yet in this session.";
  return TEAM.map((agent) => {
    const theirs = transcript.filter((m) => m.agentId === agent.id);
    return theirs.length
      ? `- ${agent.name} (${agent.role}) already did: ${theirs.map((m) => m.step).join(" ")}`
      : `- ${agent.name} (${agent.role}) has not spoken yet.`;
  }).join("\n");
}

export function buildPrompt({ agent, step, task, transcript, memorySummary = "" }) {
  const history = transcript.length
    ? transcript.map((m) => `[${m.name} - ${m.role}]\n${m.text}`).join("\n\n")
    : "(You are the first to speak.)";

  return [
    `You are ${agent.name}, the ${agent.role} in a small AI team room.`,
    `Your job: ${agent.job}`,
    `Your teammates are: ${TEAM.filter((a) => a.id !== agent.id)
      .map((a) => `${a.name} (${a.role})`)
      .join(", ")}.`,
    "",
    `THE USER'S TASK:\n${task}`,
    "",
    `WHAT EACH TEAMMATE DID IN EARLIER SESSIONS (shared team memory):\n${
      memorySummary || "No earlier sessions are saved yet."
    }`,
    "",
    `WHO DID WHAT IN THIS SESSION SO FAR:\n${whoDidWhat(transcript)}`,
    "",
    `TEAM DISCUSSION SO FAR (full text):\n${history}`,
    "",
    `YOUR TURN: ${step}`,
    "Build on what your teammates already did - refer to them by name when you use, " +
      "agree with, or correct their work. Do not repeat work that is already done, " +
      "and do not contradict a teammate without saying why.",
    "Answer only as yourself. Be clear and practical. Do not pretend to be another teammate.",
  ].join("\n");
}

/**
 * Run one full team round.
 * `ask(agent, prompt)` must return that agent's reply as text.
 * `onMessage(message)` is called live, so a UI can show the room as it happens.
 */
export async function runTeam({ task, ask, onMessage = () => {}, memorySummary = "" }) {
  if (!task?.trim()) throw new Error("Please give the team a task first.");
  const transcript = [];

  for (const { agentId, step } of WORKFLOW) {
    const agent = agentById(agentId);
    const prompt = buildPrompt({ agent, step, task: task.trim(), transcript, memorySummary });
    const text = String(await ask(agent, prompt)).trim();
    if (!text) throw new Error(`${agent.name} returned an empty answer.`);
    const message = {
      agentId: agent.id,
      name: agent.name,
      role: agent.role,
      step,
      text,
      at: new Date().toISOString(),
    };
    transcript.push(message);
    onMessage(message);
  }

  return { task: task.trim(), transcript, final: transcript.at(-1).text };
}
