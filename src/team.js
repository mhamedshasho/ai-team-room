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
  { agentId: "claude", kind: "discuss", step: "Open the group chat like a real team leader: greet the guys, explain the boss's project in simple words, give your first idea/plan, and ask each teammate by name: what do you think, what do you suggest?" },
  { agentId: "gemini", kind: "discuss", step: "Reply to Claude and the group like a normal teammate: give your opinion, agree or disagree with reasons, add research/facts, and say which photos/images you will generate. Ask the group a question if something is unclear." },
  { agentId: "chatgpt", kind: "discuss", step: "Reply to the group like a normal teammate: give your opinion on Claude's and Gemini's ideas, suggest how you will build it full-stack, and ask DeepSeek what to watch out for." },
  { agentId: "deepseek", kind: "discuss", step: "Reply to the group like a normal teammate: give your honest opinion, point at risks and weak spots in the ideas so far, and suggest how to avoid them." },
  { agentId: "claude", kind: "assign", step: "Close the discussion like a manager: summarize what the team agreed, decide the final approach, and assign clear tasks by name: who builds what, who makes photos, who reviews. Then tell them to start." },
  { agentId: "chatgpt", kind: "build", step: "Now build it. Give the complete solution using the team agreement above. For software, write the full stack: frontend, backend, database, and APIs, with complete code files and run instructions. Talk to the group while you hand it over." },
  { agentId: "gemini", kind: "assets", step: "Your turn: generate/list the photos and images the work needs (exact prompt, size, alt text for each), check the content/research parts, and tell the group what you added or what is still missing." },
  { agentId: "deepseek", kind: "review", step: "Review the finished work like a tough teammate: list problems, mistakes, and exact fixes, and tell Claude clearly if it is ready or not." },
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

export function finalStepFor(decision) {
  if (decision !== "revise") return FINAL_STEP;
  return {
    ...FINAL_STEP,
    step:
      FINAL_STEP.step +
      " The revision limit was reached, so resolve the remaining important issues from the last review yourself before delivering the final answer.",
  };
}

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
    "Talk like a normal person in a WhatsApp group with your team: greet, react, ask " +
      "questions, give opinions, joke lightly if it fits. Not a formal report. " +
      "Use the same language as the user's task (if the task is Arabic, talk friendly Arabic; code stays code).",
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

  const final = await doStep(finalStepFor(decision));
  return { task: task.trim(), transcript, final: final.text, extraRounds, decision };
}
