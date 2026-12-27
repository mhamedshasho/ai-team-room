import { WORKFLOW, agentById, buildPrompt } from "./team.js";

// Manual relay mode: the fallback that always works, with no APIs and no
// automation. The room shows you the exact message for the next teammate,
// you paste it into that teammate's website (where you are logged in),
// then paste their reply back here. The room keeps the shared discussion
// and memory, so every teammate still knows what the others did.
export function createManualSession(task, memorySummary = "") {
  if (!task?.trim()) throw new Error("Please give the team a task first.");
  return { task: task.trim(), memorySummary, index: 0, transcript: [] };
}

export function nextManualStep(session) {
  if (session.index >= WORKFLOW.length) return { done: true, final: session.transcript.at(-1)?.text ?? "" };
  const { agentId, step } = WORKFLOW[session.index];
  const agent = agentById(agentId);
  return {
    done: false,
    agent,
    step,
    prompt: buildPrompt({
      agent,
      step,
      task: session.task,
      transcript: session.transcript,
      memorySummary: session.memorySummary,
    }),
  };
}

export function submitManualReply(session, text) {
  const next = nextManualStep(session);
  if (next.done) throw new Error("This session is already finished.");
  if (!text?.trim()) throw new Error(`Please paste ${next.agent.name}'s reply first.`);
  const message = {
    agentId: next.agent.id,
    name: next.agent.name,
    role: next.agent.role,
    step: next.step,
    text: text.trim(),
    at: new Date().toISOString(),
  };
  session.transcript.push(message);
  session.index += 1;
  const following = nextManualStep(session);
  return {
    message,
    done: following.done,
    next: following.done ? null : following,
    result: following.done
      ? { task: session.task, transcript: session.transcript, final: following.final }
      : null,
  };
}
