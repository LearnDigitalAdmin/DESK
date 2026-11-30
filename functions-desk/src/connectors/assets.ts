import { ASSET_WRITE_ACTIONS, type AssetWriteAction, type AssetWriteOut } from "../contract.js";
import { DeskError } from "../errors.js";
import { audit } from "../kernel/audit.js";
import { requireActiveAgent } from "../kernel/agents.js";
import type { Deps } from "./deps.js";
import { classifyEntityCode, lookupEntity } from "./entities.js";
import { record } from "./input.js";

const REQUEST_ID = /^[A-Za-z0-9_-]{8,80}$/;
const ID = /^[A-Za-z0-9_-]{1,60}$/;

/**
 * desk_assetWrite: DESK never writes users/{asset}/... itself any more. The signed-in desk agent must be ACTIVE and AUTHORISED by the
 * landlord (supportAgents, which only the account owner edits); the product then runs ITS rules via the apiVersion-2 delegate.
 * No customer OTP session here on purpose: these are the Plot Yangu agent's own working screens, and the authority is the landlord's grant.
 */
export async function assetWrite(deps: Deps, uid: string, raw: unknown): Promise<AssetWriteOut> {
  const d = record(raw);
  const action = d.action as AssetWriteAction;
  if (!(ASSET_WRITE_ACTIONS as readonly string[]).includes(action)) throw new DeskError("invalid_argument", "That action is not available");
  const requestId = typeof d.requestId === "string" ? d.requestId : "";
  if (!REQUEST_ID.test(requestId)) throw new DeskError("invalid_argument", "requestId is required");
  const payload = d.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new DeskError("invalid_argument", "payload is required");
  for (const k of ["officeId", "propertyId"] as const) if (d[k] !== undefined && (typeof d[k] !== "string" || !ID.test(d[k] as string))) throw new DeskError("invalid_argument", `${k} is not valid`);

  const { product, code } = classifyEntityCode(typeof d.entityCode === "string" ? d.entityCode : "");
  if (product !== "pms") throw new DeskError("invalid_argument", "Asset writes are for Plot Yangu accounts");
  const agent = await requireActiveAgent(uid);
  const cfg = await deps.getConfig();
  const { authorised } = await lookupEntity(deps, cfg, agent, product, code);
  if (!authorised) throw new DeskError("permission_denied", "This account has not authorised your desk");

  const result = await deps.delegate<unknown>(cfg, "pms", {
    action, entityCode: code, agentCode: agent.agentCode, requestId, apiVersion: 2,
    ...(typeof d.officeId === "string" ? { officeId: d.officeId } : {}), ...(typeof d.propertyId === "string" ? { propertyId: d.propertyId } : {}),
    payload: payload as Record<string, unknown>,
  });
  await audit({ action: "asset_write", agentId: uid, entityKey: `pms:${code}`, meta: { action, requestId } });
  return { result };
}
