import { onTaskDispatched } from "firebase-functions/v2/tasks";
import { JOB_QUEUE } from "../jobQueue.js";
import * as logger from "firebase-functions/logger";
import { col, getConfig } from "../db.js";
import { paystackTransfers } from "../payouts/paystack.js";
import { AUTO_PAYOUT_KINDS, payEntry, type PayoutDeps } from "../payouts/payout.js";

import { monthOf, prevMonth } from "../network/pure.js";
import { closeMonth } from "./close.js";
import { BUNDLE_SECRETS } from "../kernel/secretsBundle.js";

const deps = (): PayoutDeps => ({ now: () => Date.now(), getConfig, transfers: paystackTransfers });

/** 04:00 Nairobi on the 2nd (schedule: PAY functions/src/scheduler/registry.ts): closes last month (incentives, margin governor, one payable row per agent). Safe to re-run. */
export const jobDeskCloseMonth = onTaskDispatched(
  { ...JOB_QUEUE, timeoutSeconds: 540, memory: "512MiB" },
  async () => { const r = await closeMonth(prevMonth(monthOf(Date.now())), Date.now()); logger.info("close month result", r); },
);

/**
 * 09:00 Nairobi every day (schedule: PAY functions/src/scheduler/registry.ts): pays payable `network` rows by Paystack transfer (M-PESA), oldest first, within the top desk's daily payout cap.
 * Rows the cap or a transient failure leaves behind are simply retried the next day. Bonus and support payouts stay manual.
 */
export const jobDeskAutoPayout = onTaskDispatched(
  { ...JOB_QUEUE, secrets: BUNDLE_SECRETS, timeoutSeconds: 540, memory: "256MiB" },
  async () => {
    const d = deps(); const cfg = await d.getConfig();
    const snap = await col("ledger").where("kind", "in", AUTO_PAYOUT_KINDS as string[]).where("status", "==", "payable").orderBy("createdAt").limit(100).get();
    let paid = 0, failed = 0;
    for (const row of snap.docs) {
      const r = await payEntry(d, row.id, cfg.topDesk.dailyPayoutCapMinor);
      if (r.status === "failed") { failed++; if (/payout limit/i.test(r.error ?? "")) break; } else paid++;
    }
    logger.info("auto payout run", { candidates: snap.size, paid, failed });
  },
);
