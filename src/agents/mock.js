// Demo agents. No login, no API, no cost.
// Use these to test the room before connecting the real websites.
export function createMockAsk() {
  const calls = new Map();
  return async (agent, prompt) => {
    const callNumber = calls.get(agent.id) ?? 0;
    calls.set(agent.id, callNumber + 1);
    const task =
      prompt
        .split("THE USER'S TASK:\n")[1]
        ?.split(/\n\n(?:SKILL TO FOLLOW|WHAT EACH TEAMMATE)/)[0] ?? "";
    const replies = {
      claude: [
        `Plan for: "${task}". 1) Gemini checks the facts and options. 2) ChatGPT builds the first version. 3) DeepSeek reviews it. 4) I decide: approve, or send it back for revision.`,
        "APPROVED (demo): DeepSeek's points are small enough to fix in the final answer.",
        `Final answer (demo): the team planned, researched, built, reviewed, and approved "${task}". Connect the real websites to get a real result.`,
      ],
      gemini: [
        "Research (demo): here are the main options, the important facts, and what we are still unsure about.",
      ],
      chatgpt: [
        "Build (demo): here is the first complete version, following Claude's plan and Gemini's research.",
        "Revision (demo): here is the complete improved version, fixing what DeepSeek and Claude named.",
      ],
      deepseek: [
        "Review (demo): I found weak points to fix - missing cases, unclear steps, and one likely mistake.",
        "Re-review (demo): the important problems are fixed. Only small polish is left.",
      ],
    };
    const reply = replies[agent.id];
    if (Array.isArray(reply)) return reply[Math.min(callNumber, reply.length - 1)];
    return reply ?? `${agent.name} (demo) has finished.`;
  };
}
