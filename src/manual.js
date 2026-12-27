import {
  DECISION_STEP,
  INITIAL_WORKFLOW,
  agentById,
  buildPrompt,
  finalStepFor,
  parseDecision,
  reviseSteps,
} from "./team.js";

// Manual relay mode: the fallback that always works, with no APIs and no
// automation. The room shows you the exact message for the next teammate,
// you paste it into that teammate's website (where you are logged in),
// then paste their reply back here. The room keeps the shared discussion
// and memory, so every teammate still knows what the others did.
// The manager's APPROVED / REVISE decision works here too.
export function createManualSession(task, memorySummary = "", { maxExtraRounds = 1, skillText = "" } = {}) {
  if (!task?.trim()) throw new Error("Please give the team a task first.");
  return {
    task: task.trim(),
    memorySummary,
    skillText,
    maxExtraRounds: Math.max(0, Math.min(3, Math.floor(maxExtraRounds) || 0)),
    extraRounds: 0,
    decision: null,
    queue: [...INITIAL_WORKFLOW, DECISION_STEP],
    transcript: [],
  };
}

export function nextManualStep(session) {
  const current = session.queue[0];
  if (!current) {
    return { done: true, final: session.transcript.at(-1)?.text ?? "" };
  }
  const agent = agentById(current.agentId);
  return {
    done: false,
    agent,
    kind: current.kind,
    step: current.step,
    prompt: buildPrompt({
      agent,
      step: current.step,
      task: session.task,
      transcript: session.transcript,
      memorySummary: session.memorySummary,
      skillText: session.skillText,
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
    kind: next.kind,
    step: next.step,
    text: text.trim(),
    at: new Date().toISOString(),
  };
  session.transcript.push(message);
  session.queue.shift();

  if (next.kind === "decision") {
    const decision = parseDecision(message.text);
    session.decision = decision;
    if (decision === "revise" && session.extraRounds < session.maxExtraRounds) {
      session.extraRounds += 1;
      session.queue.push(...reviseSteps(session.extraRounds));
    } else {
      session.queue.push(finalStepFor(decision));
    }
  }

  const following = nextManualStep(session);
  return {
    message,
    done: following.done,
    next: following.done ? null : following,
    result: following.done
      ? {
          task: session.task,
          transcript: session.transcript,
          final: following.final,
          extraRounds: session.extraRounds,
          decision: session.decision,
        }
      : null,
  };
}
