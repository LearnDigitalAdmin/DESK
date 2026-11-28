import { onTaskDispatched } from "firebase-functions/v2/tasks";
import { JOB_QUEUE } from "../jobQueue.js";
import type {
  CreateRequestIn, CreateRequestOut, ListRequestsIn, ListRequestsOut, UpdateRequestIn, UpdateRequestOut,
} from "../contract.js";
import { deskCallable } from "../connectors/common.js";
import { HP_SECRETS } from "../kernel/sms.js";
import { defaultRequestsDeps } from "./deps.js";
import { createRequest, listRequests, updateRequest } from "./handlers.js";
import { sweepRequests } from "./sweep.js";

const SWEEP_BUDGET_MS = 240_000;

/** Every 30 minutes (schedule: PAY functions/src/scheduler/registry.ts): pulls product outboxes, pushes the public config, retries write-backs. Idempotent end to end. */
export const jobDeskSweepRequests = onTaskDispatched(
  { ...JOB_QUEUE, timeoutSeconds: 300, memory: "256MiB" },
  async () => { await sweepRequests(defaultRequestsDeps(), SWEEP_BUDGET_MS); },
);

export const desk_listRequests = deskCallable<ListRequestsIn, ListRequestsOut>({}, (uid, data) => listRequests(uid, data));

export const desk_updateRequest = deskCallable<UpdateRequestIn, UpdateRequestOut>(
  { secrets: HP_SECRETS, timeoutSeconds: 90 },
  (uid, data) => updateRequest(defaultRequestsDeps(), uid, data),
);

export const desk_createRequest = deskCallable<CreateRequestIn, CreateRequestOut>(
  {}, (uid, data) => createRequest(defaultRequestsDeps(), uid, data),
);
