import type { DeskConfig } from "../config.js";
import { getConfig } from "../db.js";
import { sendSms } from "../kernel/sms.js";
import { randomOtp } from "../connectors/deps.js";
import type { DelegateRequest, Product } from "../contract.js";
import { callDelegate } from "../kernel/delegate.js";
import { bucketStore, type DocsStore } from "../docs/deps.js";

export interface TopDeps {
  now(): number;
  getConfig(): Promise<DeskConfig>;
  sendSms(phoneE164: string, message: string): Promise<void>;
  randomOtp(): string;
  store: Pick<DocsStore, "read">;
  /** Product delegate (PMS plan administration). Optional so existing test doubles keep compiling. */
  delegate?<T>(cfg: DeskConfig, product: Product, req: Omit<DelegateRequest, "requestId"> & { requestId?: string }): Promise<T>;
}
export const defaultTopDeps = (): TopDeps => ({ now: () => Date.now(), getConfig, sendSms, randomOtp, store: bucketStore, delegate: (cfg, product, req) => callDelegate(cfg, product, req) });
