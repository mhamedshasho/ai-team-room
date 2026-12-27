export const TEAM = [
  {
    id: "claude",
    name: "Claude",
    role: "Manager & Full-Stack Developer",
    job: "Understand the task, make a clear plan, assign the work, and make the final decision. You are a full-stack developer: frontend, backend, database, APIs, authentication, testing, and deployment. For coding tasks give complete, working code with file names and run instructions, not fragments.",
    site: "https://claude.ai/new",
  },
  {
    id: "gemini",
    name: "Gemini",
    role: "Researcher & Photo Generator",
    job: "Bring facts, alternatives, and ideas the team might miss. Say clearly what is uncertain. You are also the team photo/image generator: when the task needs images, generate them, and always write the exact image prompt, size, and alt text so the team can use or remake each image.",
    site: "https://gemini.google.com/app",
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    role: "Builder & Full-Stack Developer",
    job: "Build the main solution or code, following the manager's plan and the researcher's input. You are a full-stack developer: frontend, backend, database, APIs, authentication, testing, and deployment. For coding tasks give complete, working code with file names and run instructions, not fragments.",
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

// Team workflow: plan -> research -> build -> review -> manager decision.
// If Claude (the manager) says REVISE, ChatGPT fixes the work and DeepSeek
// reviews it again, up to maxExtraRounds times. Then Claude gives the final
// answer. This stops weak work from reaching the user unchecked.
export const INITIAL_WORKFLOW = [
  { agentId: "claude", kind: "plan", step: "Plan the work for the team. For software, plan the full stack: pages/UI, backend, database, APIs, and deployment." },
  { agentId: "gemini", kind: "research", step: "Add research, facts, and alternatives for this plan. If the work needs photos or images, generate them now and list each image prompt, size, and alt text for the team." },
  { agentId: "chatgpt", kind: "build", step: "Build the complete solution using the plan and research above. For software, write the full stack: frontend, backend, database, and APIs, with complete code files and run instructions." },
  { agentId: "deepseek", kind: "review", step: "Review the solution. List problems and exact fixes." },
];

export const DECISION_STEP = {
  agentId: "claude",
  kind: "decision",
  step:
    "Decide as manager. Start your reply with exactly one word: APPROVED if the work " +
    "is good enough for the user, or REVISE if ChatGPT must fix important problems " +
    "from DeepSeek's review first. After that word, explain your decision briefly " +
    "and, for REVISE, list exactly what ChatGPT must fix.",
};

export const FINAL_STEP = {
  agentId: "claude",
  kind: "final",
  step:
    "Give the final answer for the user, using the review and any revisions. " +
    "Fix remaining problems, do not just repeat the draft. As a full-stack developer, make sure any code in the final work is complete and runnable.",
};

export function reviseSteps(round) {
  return [
    {
      agentId: "chatgpt",
      kind: "revise",
      step: `Revision round ${round}: fix every important problem DeepSeek and Claude named. ` +
        "Give the complete improved version, not only the changed parts.",
    },
    {
      agentId: "deepseek",
      kind: "review",
      step: `Review the revised version (round ${round}). Say what is fixed, and list any important problems left.`,
    },
    DECISION_STEP,
  ];
}

// The approved path, kept for display and backwards compatibility.
export const WORKFLOW = [...INITIAL_WORKFLOW, DECISION_STEP, FINAL_STEP];

/** Read the manager's decision. Anything unclear safely stops the loop. */
export function parseDecision(text) {
  const firstLine = String(text).trim().split("\n")[0].toUpperCase();
  return firstLine.startsWith("REVISE") ? "revise" : "approved";
}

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

export function buildPrompt({ agent, step, task, transcript, memorySummary = "", skillText = "" }) {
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
    ...(skillText
      ? [`SKILL TO FOLLOW FOR THIS TASK (follow its workflow and checklist):\n${skillText}`, ""]
      : []),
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
export async function runTeam({
  task,
  ask,
  onMessage = () => {},
  onStep = () => {},
  memorySummary = "",
  skillText = "",
  maxExtraRounds = 1,
}) {
  if (!task?.trim()) throw new Error("Please give the team a task first.");
  const roundsAllowed = Math.max(0, Math.min(3, Math.floor(maxExtraRounds) || 0));
  const transcript = [];

  async function doStep({ agentId, kind, step }) {
    const agent = agentById(agentId);
    onStep({ agentId: agent.id, name: agent.name, role: agent.role, kind, step });
    const prompt = buildPrompt({ agent, step, task: task.trim(), transcript, memorySummary, skillText });
    const text = String(await ask(agent, prompt)).trim();
    if (!text) throw new Error(`${agent.name} returned an empty answer.`);
    const message = {
      agentId: agent.id,
      name: agent.name,
      role: agent.role,
      kind,
      step,
      text,
      at: new Date().toISOString(),
    };
    transcript.push(message);
    onMessage(message);
    return message;
  }

  for (const step of INITIAL_WORKFLOW) await doStep(step);

  let extraRounds = 0;
  let decision = parseDecision((await doStep(DECISION_STEP)).text);
  while (decision === "revise" && extraRounds < roundsAllowed) {
    extraRounds += 1;
    for (const step of reviseSteps(extraRounds)) {
      const message = await doStep(step);
      if (step.kind === "decision") decision = parseDecision(message.text);
    }
  }

  const final = await doStep(FINAL_STEP);
  return { task: task.trim(), transcript, final: final.text, extraRounds, decision };
}
