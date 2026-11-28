import { onTaskDispatched } from "firebase-functions/v2/tasks";
import { JOB_QUEUE } from "../jobQueue.js";
import { evaluateMilestones } from "./evaluate.js";

/** Daily 03:00 Nairobi (schedule: PAY functions/src/scheduler/registry.ts): one `payable` KES 2,000 bonus per new block of 10 retained paying chama/PMS accounts. Never pays anything out. */
export const jobDeskEvaluateMilestones = onTaskDispatched(
  { ...JOB_QUEUE, timeoutSeconds: 540, memory: "512MiB" },
  async () => { await evaluateMilestones(); },
);
