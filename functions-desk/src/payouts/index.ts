import { onTaskDispatched } from "firebase-functions/v2/tasks";
import { JOB_QUEUE } from "../jobQueue.js";
import type { TopListPayablesIn, TopListPayablesOut, TopPayoutIn, TopPayoutOut } from "../contract.js";
import { getConfig } from "../db.js";

import { topCallable } from "../topdesk/callable.js";
import { paystackTransfers } from "./paystack.js";
import { topListPayables, topPayout, type PayoutDeps } from "./payout.js";
import { reconcilePayouts } from "./reconcile.js";
import { prepareSupportPayables } from "./support.js";
import { BUNDLE_SECRETS } from "../kernel/secretsBundle.js";

const deps = (): PayoutDeps => ({ now: () => Date.now(), getConfig, transfers: paystackTransfers });

export const desk_top_listPayables = topCallable<TopListPayablesIn, TopListPayablesOut>({}, (auth) => topListPayables(deps(), auth));

// Up to 50 sequential transfers, each with 2-3 Paystack calls.
export const desk_top_payout = topCallable<TopPayoutIn, TopPayoutOut>(
  { secrets: BUNDLE_SECRETS, timeoutSeconds: 300 }, (auth, data) => topPayout(deps(), auth, data));

/** Every 30 minutes (schedule: PAY functions/src/scheduler/registry.ts): settles `processing` payouts against Paystack Transfers verification. */
export const jobDeskReconcilePayouts = onTaskDispatched(
  { ...JOB_QUEUE, secrets: BUNDLE_SECRETS, timeoutSeconds: 300, memory: "256MiB" },
  async () => { await reconcilePayouts(deps()); },
);

/** 1st of the month 06:00 Nairobi (schedule: PAY functions/src/scheduler/registry.ts): one payable support row per desk for the previous month. Moves no money. */
export const jobDeskPrepareSupportPayables = onTaskDispatched(
  { ...JOB_QUEUE, timeoutSeconds: 540, memory: "512MiB" },
  async () => { await prepareSupportPayables({ now: () => Date.now(), getConfig }); },
);
