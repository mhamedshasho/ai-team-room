import { randomUUID } from "node:crypto";

// In-memory background jobs for the external task API (/api/v1/tasks).
// Jobs are intentionally simple: the room is a local app, and finished
// results are also saved to data/results and team memory.
export function createJobStore({ maxJobs = 100 } = {}) {
  const jobs = new Map();
  const order = [];

  function prune() {
    while (order.length > maxJobs) {
      const oldId = order.shift();
      const old = jobs.get(oldId);
      if (old?.subscribers) old.subscribers.clear();
      jobs.delete(oldId);
    }
  }

  function create({ task, options }) {
    const job = {
      id: randomUUID(),
      status: "queued",
      task,
      options,
      createdAt: new Date().toISOString(),
      startedAt: null,
      finishedAt: null,
      events: [],
      subscribers: new Set(),
      result: null,
      savedFile: null,
      error: null,
      missing: null,
    };
    jobs.set(job.id, job);
    order.push(job.id);
    prune();
    return job;
  }

  function get(id) {
    return jobs.get(id) ?? null;
  }

  function list() {
    return [...order].reverse().map((id) => jobs.get(id)).filter(Boolean);
  }

  function addEvent(job, event) {
    const enriched = {
      seq: job.events.length + 1,
      at: new Date().toISOString(),
      ...event,
    };
    job.events.push(enriched);
    for (const listener of job.subscribers) {
      try {
        listener(enriched);
      } catch {
        // A disconnected client must never stop the job.
      }
    }
    return enriched;
  }

  function subscribe(job, listener) {
    job.subscribers.add(listener);
    return () => job.subscribers.delete(listener);
  }

  function publicJob(job, { includeEvents = false, includeResult = false } = {}) {
    return {
      id: job.id,
      status: job.status,
      task: job.task,
      options: job.options,
      createdAt: job.createdAt,
      startedAt: job.startedAt,
      finishedAt: job.finishedAt,
      savedFile: job.savedFile,
      error: job.error,
      missing: job.missing,
      eventsCount: job.events.length,
      ...(includeResult && job.result ? { result: job.result } : {}),
      ...(includeEvents ? { events: job.events } : {}),
    };
  }

  function counts() {
    let queued = 0;
    let running = 0;
    for (const job of jobs.values()) {
      if (job.status === "queued") queued += 1;
      if (job.status === "running") running += 1;
    }
    return { queued, running, total: jobs.size };
  }

  return { create, get, list, addEvent, subscribe, publicJob, counts };
}
